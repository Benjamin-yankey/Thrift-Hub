import pg from "pg";
import type { QueryConfig } from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const { Client } = pg;
type QueryParams = QueryConfig["values"];

export type TransactionQuery = <T = unknown>(
  text: string,
  params?: QueryParams
) => Promise<T[]>;

export type TransactionQueryOne = <T = unknown>(
  text: string,
  params?: QueryParams
) => Promise<T | null>;

export async function getConnectionOptions(): Promise<{
  connectionString: string;
  ssl?: { rejectUnauthorized: boolean };
}> {
  const rawUrl = (process.env.DATABASE_URL || "").split("?")[0];

  // Local Next.js development runs through the Cloudflare adapter, which can
  // expose Wrangler's placeholder HYPERDRIVE connection. Prefer the configured
  // development database so local pages use the same schema as migrations.
  if (process.env.NODE_ENV === "development" && rawUrl) {
    return {
      connectionString: rawUrl,
      ssl: { rejectUnauthorized: false },
    };
  }

  try {
    const cfContext = await getCloudflareContext({ async: true });
    const env = cfContext?.env as {
      HYPERDRIVE?: { connectionString?: string };
    } | undefined;
    if (env?.HYPERDRIVE?.connectionString) {
      const connStr = env.HYPERDRIVE.connectionString;
      const isDirectAiven = connStr.includes("aivencloud.com");
      return {
        connectionString: connStr,
        ...(isDirectAiven ? { ssl: { rejectUnauthorized: false } } : {}),
      };
    }
  } catch {}

  return {
    connectionString: rawUrl,
    ssl: { rejectUnauthorized: false },
  };
}

export async function query<T = unknown>(
  text: string,
  params?: QueryParams
): Promise<T[]> {
  const options = await getConnectionOptions();
  const client = new Client(options);
  try {
    await client.connect();
    const res = await client.query(text, params);
    return res.rows as T[];
  } finally {
    try {
      await client.end();
    } catch {}
  }
}

export async function queryOne<T = unknown>(
  text: string,
  params?: QueryParams
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] || null;
}

export async function withTransaction<T>(
  work: (db: {
    query: TransactionQuery;
    queryOne: TransactionQueryOne;
  }) => Promise<T>
): Promise<T> {
  const options = await getConnectionOptions();
  const client = new Client(options);
  await client.connect();

  const transactionQuery: TransactionQuery = async <Row = unknown>(
    text: string,
    params?: QueryParams
  ) => {
    const result = await client.query(text, params);
    return result.rows as Row[];
  };
  const transactionQueryOne: TransactionQueryOne = async <Row = unknown>(
    text: string,
    params?: QueryParams
  ) => {
    const rows = await transactionQuery<Row>(text, params);
    return rows[0] ?? null;
  };

  try {
    await client.query("BEGIN");
    const result = await work({
      query: transactionQuery,
      queryOne: transactionQueryOne,
    });
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end().catch(() => {});
  }
}

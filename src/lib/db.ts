import pg from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const { Client } = pg;

export type TransactionQuery = <T = any>(
  text: string,
  params?: any[]
) => Promise<T[]>;

export type TransactionQueryOne = <T = any>(
  text: string,
  params?: any[]
) => Promise<T | null>;

export async function getConnectionOptions(): Promise<{
  connectionString: string;
  ssl?: { rejectUnauthorized: boolean };
}> {
  try {
    const cfContext = await getCloudflareContext({ async: true });
    const env = cfContext?.env as any;
    if (env?.HYPERDRIVE?.connectionString) {
      const connStr = env.HYPERDRIVE.connectionString;
      const isDirectAiven = connStr.includes("aivencloud.com");
      return {
        connectionString: connStr,
        ...(isDirectAiven ? { ssl: { rejectUnauthorized: false } } : {}),
      };
    }
  } catch {}

  const rawUrl = (process.env.DATABASE_URL || "").split("?")[0];

  return {
    connectionString: rawUrl,
    ssl: { rejectUnauthorized: false },
  };
}

export async function query<T = any>(
  text: string,
  params?: any[]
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

export async function queryOne<T = any>(
  text: string,
  params?: any[]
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

  const transactionQuery: TransactionQuery = async <Row = any>(
    text: string,
    params?: any[]
  ) => {
    const result = await client.query(text, params);
    return result.rows as Row[];
  };
  const transactionQueryOne: TransactionQueryOne = async <Row = any>(
    text: string,
    params?: any[]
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

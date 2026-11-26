import { readFile } from "node:fs/promises";
import pg from "pg";

const { Client } = pg;
const connectionString = (process.env.DATABASE_URL || "").split("?")[0];

if (!connectionString) {
  console.error("Set DATABASE_URL to the Aiven PostgreSQL connection string.");
  process.exit(1);
}

const migrationPath = new URL(
  "../supabase/migrations/0007_admin_commerce_tools.sql",
  import.meta.url
);
const migration = await readFile(migrationPath, "utf8");
const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query("BEGIN");
  await client.query(migration);
  await client.query("COMMIT");
  console.log("Business tools database migration applied.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Business tools database migration failed:", error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}

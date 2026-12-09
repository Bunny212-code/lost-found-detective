import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { loadEnv } from "../config/env.js";
import { createDbConnection, type DatabaseConnection } from "./client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

async function countAppliedMigrations(conn: DatabaseConnection): Promise<number> {
  try {
    const res = await conn.db.execute(
      sql`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`
    );
    const row = res.rows[0] as { count?: number } | undefined;
    return Number(row?.count ?? 0);
  } catch {
    return 0;
  }
}

export async function runMigrations(conn: DatabaseConnection): Promise<number> {
  const before = await countAppliedMigrations(conn);

  if (conn.driver === "neon") {
    await migrateNeon(conn.db as unknown as Parameters<typeof migrateNeon>[0], {
      migrationsFolder,
    });
  } else {
    await migratePg(conn.db, { migrationsFolder });
  }

  const after = await countAppliedMigrations(conn);
  return Math.max(0, after - before);
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const env = loadEnv();
  const conn = createDbConnection(env);
  try {
    const applied = await runMigrations(conn);
    console.log(`Migrations applied: ${applied}`);
  } finally {
    await conn.close();
  }
}

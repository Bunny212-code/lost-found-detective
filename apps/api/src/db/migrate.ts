import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { loadEnv } from "../config/env.js";
import { createDbConnection, type DatabaseConnection } from "./client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

export async function runMigrations(conn: DatabaseConnection): Promise<void> {
  if (conn.driver === "neon") {
    await migrateNeon(conn.db as unknown as Parameters<typeof migrateNeon>[0], {
      migrationsFolder,
    });
    return;
  }
  await migratePg(conn.db, { migrationsFolder });
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const env = loadEnv();
  const conn = createDbConnection(env);
  try {
    await runMigrations(conn);
    console.log(`Database migrations applied successfully (driver: ${conn.driver})`);
  } finally {
    await conn.close();
  }
}

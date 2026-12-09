import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import type { AppEnv } from "../config/env.js";
import * as schema from "./schema.js";

export type DbClient = ReturnType<typeof drizzlePg<typeof schema>>;

export interface DatabaseConnection {
  db: DbClient;
  driver: "pg" | "neon";
  checkHealth: () => Promise<boolean>;
  close: () => Promise<void>;
}

export function resolveDbDriver(env: Pick<AppEnv, "NODE_ENV" | "DB_DRIVER">): "pg" | "neon" {
  if (env.DB_DRIVER) {
    return env.DB_DRIVER;
  }
  return env.NODE_ENV === "production" ? "neon" : "pg";
}

/**
 * Creates a unified Drizzle DB client using either the standard `pg` driver locally
 * or the Neon-compatible `@neondatabase/serverless` driver in production.
 */
export function createDbConnection(
  env: Pick<AppEnv, "NODE_ENV" | "DB_DRIVER" | "DATABASE_URL">
): DatabaseConnection {
  const driver = resolveDbDriver(env);

  if (driver === "neon") {
    neonConfig.fetchConnectionCache = true;
    const pool = new NeonPool({ connectionString: env.DATABASE_URL });
    const db = drizzleNeon(pool, { schema }) as unknown as DbClient;
    return {
      db,
      driver,
      checkHealth: async () => {
        try {
          await db.execute(sql`SELECT 1`);
          return true;
        } catch {
          return false;
        }
      },
      close: async () => {
        await pool.end();
      },
    };
  }

  const pool = new PgPool({ connectionString: env.DATABASE_URL });
  const db = drizzlePg(pool, { schema });
  return {
    db,
    driver,
    checkHealth: async () => {
      try {
        await db.execute(sql`SELECT 1`);
        return true;
      } catch {
        return false;
      }
    },
    close: async () => {
      await pool.end();
    },
  };
}

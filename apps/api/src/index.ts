import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createDbConnection, runMigrations } from "./db/index.js";
import {
  createStorageService,
  DrizzleItemRepository,
  DrizzleUserRepository,
  seedStaffAccount,
} from "./services/index.js";

const env = loadEnv();
const dbConn = createDbConnection(env);

if (env.NODE_ENV === "production") {
  const applied = await runMigrations(dbConn);
  console.log(`Migrations applied: ${applied}`);
}

const userRepo = new DrizzleUserRepository(dbConn.db);
const itemRepo = new DrizzleItemRepository(dbConn.db);
const storage = createStorageService(env);

await seedStaffAccount(userRepo, env);

const app = createApp(env, {
  checkDbHealth: dbConn.checkHealth,
  userRepo,
  itemRepo,
  storage,
});

const server = app.listen(env.PORT, () => {
  console.log(`Lost & Found Detective API listening on port ${env.PORT}`);
});

const shutdown = async () => {
  server.close();
  await dbConn.close();
  process.exit(0);
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

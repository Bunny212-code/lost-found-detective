import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createDbConnection, runMigrations } from "./db/index.js";

const env = loadEnv();
const dbConn = createDbConnection(env);

if (env.NODE_ENV === "production") {
  const applied = await runMigrations(dbConn);
  console.log(`Migrations applied: ${applied}`);
}

const app = createApp(env, {
  checkDbHealth: dbConn.checkHealth,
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

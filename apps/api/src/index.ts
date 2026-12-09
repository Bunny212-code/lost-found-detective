import { runIntakeAgent } from "./agents/index.js";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createDbConnection, runMigrations } from "./db/index.js";
import { FakeLLMClient, GeminiLLMClient, type LLMClient } from "./llm/index.js";
import {
  createStorageService,
  DrizzleAgentLogRepository,
  DrizzleImageCacheRepository,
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
const agentLogs = new DrizzleAgentLogRepository(dbConn.db);
const imageCache = new DrizzleImageCacheRepository(dbConn.db);
const storage = createStorageService(env);

const llm: LLMClient = env.GEMINI_API_KEY
  ? new GeminiLLMClient({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      embedModel: env.GEMINI_EMBED_MODEL,
    })
  : new FakeLLMClient();

await seedStaffAccount(userRepo, env);

const triggerBackgroundPipeline = (itemId: string): void => {
  void runIntakeAgent(itemId, {
    llm,
    itemRepo,
    storage,
    imageCache,
    agentLogs,
  }).catch((err) => {
    console.error(
      `Background intake failed for item ${itemId}:`,
      err instanceof Error ? err.message : err
    );
  });
};

const app = createApp(env, {
  checkDbHealth: dbConn.checkHealth,
  userRepo,
  itemRepo,
  storage,
  onItemCreated: triggerBackgroundPipeline,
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

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pino from "pino";
import { pinoHttp } from "pino-http";
import type { AppEnv } from "./config/env.js";
import { createAuthRouter } from "./routes/auth.js";
import { createHealthRouter } from "./routes/health.js";
import { createItemsRouter } from "./routes/items.js";
import {
  InMemoryItemRepository,
  InMemoryUserRepository,
  LocalDiskStorageService,
  type ItemRepository,
  type StorageService,
  type UserRepository,
} from "./services/index.js";

export interface AppDeps {
  checkDbHealth: () => Promise<boolean>;
  userRepo?: UserRepository;
  itemRepo?: ItemRepository;
  storage?: StorageService;
  onItemCreated?: (itemId: string) => void;
}

export function createApp(env: AppEnv, deps: AppDeps) {
  const app = express();
  const logger = pino({
    level: env.LOG_LEVEL,
    redact: ["req.headers.authorization", "req.headers.cookie"],
  });

  const userRepo = deps.userRepo ?? new InMemoryUserRepository();
  const itemRepo = deps.itemRepo ?? new InMemoryItemRepository();
  const storage = deps.storage ?? new LocalDiskStorageService(env.UPLOAD_DIR);

  app.use(helmet());
  app.use(express.json({ limit: "2mb" }));

  if (env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: env.NODE_ENV === "test" ? 1000 : 300,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Root health check
  app.use(createHealthRouter({ checkDbHealth: deps.checkDbHealth, version: env.APP_VERSION }));

  // API namespace
  const apiRouter = express.Router();
  apiRouter.get("/ping", (_req, res) => {
    res.json({ ok: true });
  });
  apiRouter.use("/auth", createAuthRouter({ userRepo, env }));
  apiRouter.use(
    "/items",
    createItemsRouter({ itemRepo, storage, env, onItemCreated: deps.onItemCreated })
  );

  // Unknown routes under /api return JSON 404, never HTML
  apiRouter.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use("/api", apiRouter);

  // Serve built React app in production with SPA fallback for non-API routes
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDistDir = path.resolve(__dirname, "../../web/dist");
  if (env.NODE_ENV === "production" && fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get("/{*splat}", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path === "/health") {
        return next();
      }
      res.sendFile(path.join(webDistDir, "index.html"));
    });
  }

  return app;
}

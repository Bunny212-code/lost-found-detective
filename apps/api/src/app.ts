import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pino from "pino";
import { pinoHttp } from "pino-http";
import type { AppEnv } from "./config/env.js";
import { healthRouter } from "./routes/health.js";

export function createApp(env: AppEnv) {
  const app = express();
  const logger = pino({ level: env.LOG_LEVEL });

  app.use(helmet());
  app.use(express.json({ limit: "2mb" }));

  if (env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.use("/api", healthRouter);

  // Serve built React app in production (single service, single URL)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDistDir = path.resolve(__dirname, "../../web/dist");
  if (env.NODE_ENV === "production" && fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(webDistDir, "index.html"));
    });
  }

  return app;
}

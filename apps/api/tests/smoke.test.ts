import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HealthResponseSchema } from "@lost-found/shared";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { FakeLLMClient, withRetryBackoff } from "../src/llm/index.js";

describe("api smoke & health tests", () => {
  it("GET /health returns 200 and db: ok when DB check succeeds", async () => {
    const env = loadEnv({ NODE_ENV: "test", LOG_LEVEL: "silent", APP_VERSION: "0.1.0" });
    const app = createApp(env, { checkDbHealth: async () => true });

    const res = await request(app).get("/health").expect(200);
    const parsed = HealthResponseSchema.parse(res.body);
    expect(parsed.status).toBe("ok");
    expect(parsed.db).toBe("ok");
    expect(parsed.version).toBe("0.1.0");
    expect(parsed.uptime).toBeGreaterThanOrEqual(0);
  });

  it("GET /health returns 503 and db: down when DB check fails", async () => {
    const env = loadEnv({ NODE_ENV: "test", LOG_LEVEL: "silent", APP_VERSION: "0.1.0" });
    const app = createApp(env, { checkDbHealth: async () => false });

    const res = await request(app).get("/health").expect(503);
    const parsed = HealthResponseSchema.parse(res.body);
    expect(parsed.status).toBe("degraded");
    expect(parsed.db).toBe("down");
    expect(parsed.version).toBe("0.1.0");
  });

  it("FakeLLMClient validates JSON with Zod and returns embeddings", async () => {
    const client = new FakeLLMClient(16);
    client.enqueueJsonResponse({ category: "wallet" });

    const result = await client.generateJson({
      systemPrompt: "sys",
      userPrompt: "user",
      schema: z.object({ category: z.string() }),
    });

    expect(result.category).toBe("wallet");

    const vec = await client.embed("black leather wallet");
    expect(vec).toHaveLength(16);
  });

  it("withRetryBackoff retries 429 errors and resolves", async () => {
    let calls = 0;
    const result = await withRetryBackoff(
      async () => {
        calls += 1;
        if (calls < 3) {
          const err = new Error("Too Many Requests") as Error & { status: number };
          err.status = 429;
          throw err;
        }
        return "ok";
      },
      { maxRetries: 3, baseDelayMs: 1, sleep: async () => {} }
    );

    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });
});

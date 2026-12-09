import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HealthResponseSchema } from "@lost-found/shared";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { FakeLLMClient, withRetryBackoff } from "../src/llm/index.js";

describe("api smoke test", () => {
  it("GET /api/health returns ok", async () => {
    const env = loadEnv({ NODE_ENV: "test", LOG_LEVEL: "silent" });
    const app = createApp(env);

    const res = await request(app).get("/api/health").expect(200);
    const parsed = HealthResponseSchema.parse(res.body);
    expect(parsed.status).toBe("ok");
    expect(parsed.service).toBe("lost-and-found-api");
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

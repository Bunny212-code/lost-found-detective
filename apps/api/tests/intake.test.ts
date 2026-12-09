import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@lost-found/shared";
import { runIntakeAgent } from "../src/agents/intakeAgent.js";
import { FakeLLMClient } from "../src/llm/fake.js";
import { InMemoryAgentLogRepository } from "../src/services/agentLogService.js";
import { InMemoryImageCacheRepository } from "../src/services/cacheService.js";
import { InMemoryItemRepository } from "../src/services/itemService.js";
import { FakeStorageService } from "../src/services/storage.js";

const SAMPLE_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("IntakeAgent", () => {
  it("extracts fields, stores 768-dim embedding, and logs without hiddenDetails", async () => {
    const llm = new FakeLLMClient(EMBEDDING_DIMENSIONS);
    const itemRepo = new InMemoryItemRepository();
    const storage = new FakeStorageService();
    const imageCache = new InMemoryImageCacheRepository();
    const agentLogs = new InMemoryAgentLogRepository();

    const stored = await storage.save({
      extension: "png",
      mimeType: "image/png",
      buffer: SAMPLE_PNG,
    });
    const item = await itemRepo.create({
      type: "found",
      reporterId: "11111111-1111-4111-8111-111111111111",
      title: "Found Wallet",
      description: "Brown leather wallet near desk",
      photoRef: stored.key,
      category: null,
      locationText: "Main Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Security Desk",
    });

    llm.enqueueJsonResponse({
      title: "Brown Leather Wallet",
      category: "wallet",
      color: "brown",
      brand: "Fossil",
      distinguishingFeatures: ["scratched corner"],
      condition: "good",
      hiddenDetails: ["library card inside", "green sticker on inner flap"],
      isSensitive: true,
      sensitiveReason: "Contains ID card",
    });

    const res = await runIntakeAgent(item.id, { llm, itemRepo, storage, imageCache, agentLogs });
    expect(res.ok).toBe(true);
    expect(res.cached).toBe(false);

    const updated = await itemRepo.findById(item.id);
    expect(updated?.status).toBe("reported");
    expect(updated?.category).toBe("wallet");
    expect(updated?.isSensitive).toBe(true);
    expect(updated?.hiddenDetails).toEqual({
      detail_1: "library card inside",
      detail_2: "green sticker on inner flap",
    });
    expect(updated?.embedding).toHaveLength(EMBEDDING_DIMENSIONS);

    const logs = await agentLogs.listRecent();
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0])).not.toContain("green sticker on inner flap");
  });

  it("retries once on invalid model output then falls back gracefully", async () => {
    const llm = new FakeLLMClient(EMBEDDING_DIMENSIONS);
    const itemRepo = new InMemoryItemRepository();
    const storage = new FakeStorageService();
    const imageCache = new InMemoryImageCacheRepository();
    const agentLogs = new InMemoryAgentLogRepository();

    const item = await itemRepo.create({
      type: "lost",
      reporterId: "11111111-1111-4111-8111-111111111111",
      title: "Lost Phone",
      description: "Black smartphone",
      photoRef: null,
      category: null,
      locationText: "Cafeteria",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: null,
    });

    // Two invalid responses trigger retry once + graceful fallback
    llm.enqueueJsonResponse({ bad: "output" });
    llm.enqueueJsonResponse({ still: "bad" });

    const res = await runIntakeAgent(item.id, { llm, itemRepo, storage, imageCache, agentLogs });
    expect(res.ok).toBe(false);
    expect(res.needsReview).toBe(true);

    const updated = await itemRepo.findById(item.id);
    expect(updated?.status).toBe("reported");
    expect(updated?.needsReview).toBe(true);
  });

  it("uses SHA-256 image cache to skip model call and never leaks hiddenDetails across users", async () => {
    const llm = new FakeLLMClient(EMBEDDING_DIMENSIONS);
    const generateSpy = vi.spyOn(llm, "generateJson");
    const itemRepo = new InMemoryItemRepository();
    const storage = new FakeStorageService();
    const imageCache = new InMemoryImageCacheRepository();
    const agentLogs = new InMemoryAgentLogRepository();

    const stored1 = await storage.save({
      extension: "png",
      mimeType: "image/png",
      buffer: SAMPLE_PNG,
    });
    const stored2 = await storage.save({
      extension: "png",
      mimeType: "image/png",
      buffer: SAMPLE_PNG,
    });

    const foundItem = await itemRepo.create({
      type: "found",
      reporterId: "11111111-1111-4111-8111-111111111111",
      title: "Found Keys",
      description: "Keys with blue tag",
      photoRef: stored1.key,
      category: null,
      locationText: "Hall A",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Desk",
    });

    llm.enqueueJsonResponse({
      title: "Silver Keys",
      category: "keys",
      color: "silver",
      brand: null,
      distinguishingFeatures: ["blue tag"],
      condition: "good",
      hiddenDetails: ["engraved 402B"],
      isSensitive: false,
      sensitiveReason: null,
    });

    await runIntakeAgent(foundItem.id, { llm, itemRepo, storage, imageCache, agentLogs });
    expect(generateSpy).toHaveBeenCalledTimes(1);

    // Second item by another user with identical image bytes hits cache
    const lostItem = await itemRepo.create({
      type: "lost",
      reporterId: "22222222-2222-4222-8222-222222222222",
      title: "Lost Keys",
      description: "My keys",
      photoRef: stored2.key,
      category: null,
      locationText: "Hall A",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T09:00:00Z"),
      custodyLocation: null,
    });

    const second = await runIntakeAgent(lostItem.id, {
      llm,
      itemRepo,
      storage,
      imageCache,
      agentLogs,
    });
    expect(second.cached).toBe(true);
    expect(generateSpy).toHaveBeenCalledTimes(1);

    const updatedLost = await itemRepo.findById(lostItem.id);
    expect(updatedLost?.hiddenDetails).toBeNull();
  });
});

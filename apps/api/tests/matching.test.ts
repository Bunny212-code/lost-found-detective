import { describe, expect, it } from "vitest";
import { runMatchingAgent } from "../src/agents/matchingAgent.js";
import { loadEnv } from "../src/config/env.js";
import { FakeLLMClient } from "../src/llm/fake.js";
import { InMemoryAgentLogRepository } from "../src/services/agentLogService.js";
import { InMemoryItemRepository } from "../src/services/itemService.js";
import { InMemoryMatchRepository } from "../src/services/matchService.js";
import { InMemoryNotificationRepository } from "../src/services/notificationService.js";

describe("MatchingAgent", () => {
  it("applies thresholds, creates owner notification for proposed matches, and avoids duplicates", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      MATCH_THRESHOLD_HIGH: "75",
      MATCH_THRESHOLD_LOW: "40",
    });
    const llm = new FakeLLMClient();
    const itemRepo = new InMemoryItemRepository();
    const matchRepo = new InMemoryMatchRepository();
    const notifications = new InMemoryNotificationRepository();
    const agentLogs = new InMemoryAgentLogRepository();

    const lost = await itemRepo.create({
      type: "lost",
      status: "reported",
      reporterId: "11111111-1111-4111-8111-111111111111",
      title: "Lost Black Wallet",
      description: "Leather wallet",
      photoRef: null,
      category: "wallet",
      locationText: "Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T09:00:00Z"),
      custodyLocation: null,
    });

    const foundHigh = await itemRepo.create({
      type: "found",
      status: "reported",
      reporterId: "22222222-2222-4222-8222-222222222222",
      title: "Found Black Wallet",
      description: "Black leather wallet",
      photoRef: null,
      category: "wallet",
      locationText: "Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Desk",
    });

    const foundReview = await itemRepo.create({
      type: "found",
      status: "reported",
      reporterId: "22222222-2222-4222-8222-222222222222",
      title: "Found Brown Pouch",
      description: "Small pouch",
      photoRef: null,
      category: "wallet",
      locationText: "Gym",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T11:00:00Z"),
      custodyLocation: "Desk",
    });

    const foundTooEarly = await itemRepo.create({
      type: "found",
      status: "reported",
      reporterId: "22222222-2222-4222-8222-222222222222",
      title: "Found Earlier Wallet",
      description: "Found before lost time",
      photoRef: null,
      category: "wallet",
      locationText: "Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T07:00:00Z"),
      custodyLocation: "Desk",
    });

    llm.enqueueJsonResponse({
      matches: [
        {
          candidateId: foundHigh.id,
          score: 88,
          reasoning: "Same category, color, and location",
          matchedSignals: { image: 80, description: 90, time: 95, location: 90 },
        },
        {
          candidateId: foundReview.id,
          score: 55,
          reasoning: "Possible category match, different location",
          matchedSignals: { image: 50, description: 60, time: 70, location: 30 },
        },
        {
          candidateId: foundTooEarly.id,
          score: 95,
          reasoning: "Should be excluded by time rule",
          matchedSignals: { image: 95, description: 95, time: 0, location: 95 },
        },
      ],
    });

    const res = await runMatchingAgent(lost.id, {
      llm,
      itemRepo,
      matchRepo,
      notifications,
      agentLogs,
      env,
    });

    expect(res.proposed).toBe(1);
    expect(res.review).toBe(1);

    const allMatches = await matchRepo.listAll();
    expect(allMatches).toHaveLength(2);
    expect(allMatches.find((m) => m.foundItemId === foundTooEarly.id)).toBeUndefined();

    const ownerNotifs = await notifications.listForUser(lost.reporterId);
    expect(ownerNotifs).toHaveLength(1);

    // Re-running matching does not create duplicate pairs
    llm.enqueueJsonResponse({
      matches: [
        {
          candidateId: foundHigh.id,
          score: 88,
          reasoning: "Same",
          matchedSignals: { image: 80, description: 90, time: 95, location: 90 },
        },
      ],
    });
    await runMatchingAgent(lost.id, {
      llm,
      itemRepo,
      matchRepo,
      notifications,
      agentLogs,
      env,
    });
    expect(await matchRepo.listAll()).toHaveLength(2);
  });
});

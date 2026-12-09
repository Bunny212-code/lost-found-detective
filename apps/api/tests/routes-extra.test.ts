import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { FakeLLMClient } from "../src/llm/fake.js";
import { InMemoryAgentLogRepository } from "../src/services/agentLogService.js";
import { InMemoryUserRepository, seedStaffAccount } from "../src/services/authService.js";
import { InMemoryItemRepository } from "../src/services/itemService.js";
import { InMemoryMatchRepository } from "../src/services/matchService.js";
import { InMemoryNotificationRepository } from "../src/services/notificationService.js";
import { FakeStorageService } from "../src/services/storage.js";

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

function makeFullTestApp() {
  const env = loadEnv({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    JWT_SECRET: "test-jwt-secret-at-least-16-chars",
    STAFF_EMAIL: "staff@extra.test",
    STAFF_PASSWORD: "StaffPassword123!",
  });
  const llm = new FakeLLMClient();
  const userRepo = new InMemoryUserRepository();
  const itemRepo = new InMemoryItemRepository();
  const matchRepo = new InMemoryMatchRepository();
  const notifications = new InMemoryNotificationRepository();
  const agentLogs = new InMemoryAgentLogRepository();
  const storage = new FakeStorageService();

  const app = createApp(env, {
    checkDbHealth: async () => true,
    userRepo,
    itemRepo,
    matchRepo,
    notifications,
    agentLogs,
    storage,
    llm,
  });

  return { app, env, llm, userRepo, itemRepo, matchRepo, notifications, agentLogs };
}

describe("Additional API routes, privacy, and graceful agent failure", () => {
  it("accepts JPEG & WebP magic bytes, masks unverified found photos publicly, and serves /api/items/mine", async () => {
    const { app } = makeFullTestApp();

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "o@extra.test", password: "Password123!", name: "Owner", role: "owner" })
      .expect(201);
    const finderRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "f@extra.test", password: "Password123!", name: "Finder", role: "finder" })
      .expect(201);

    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .field({
        title: "Lost Camera",
        description: "Black mirrorless camera",
        locationText: "Auditorium",
        eventTime: "2026-12-09T09:00:00.000Z",
      })
      .attach("photo", VALID_JPEG, { filename: "cam.jpg", contentType: "image/jpeg" })
      .expect(201);

    const foundRes = await request(app)
      .post("/api/items/found")
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .field({
        title: "Found Headphones",
        description: "Over-ear wireless headphones",
        locationText: "Library",
        custodyLocation: "Desk 1",
        eventTime: "2026-12-09T10:00:00.000Z",
      })
      .attach("photo", VALID_WEBP, { filename: "hp.webp", contentType: "image/webp" })
      .expect(201);

    // Unverified non-sensitive found photo is hidden (null) from public view
    const publicRes = await request(app).get(`/api/items/${foundRes.body.id}`).expect(200);
    expect(publicRes.body.photoUrl).toBeNull();

    // /api/items/mine requires auth and returns only caller's items
    await request(app).get("/api/items/mine").expect(401);
    const mineRes = await request(app)
      .get("/api/items/mine")
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .expect(200);
    expect(mineRes.body.items).toHaveLength(1);
    expect(mineRes.body.items[0].photoUrl).toBeTruthy();
  });

  it("handles notifications list, mark-read isolation, and staff overview RBAC", async () => {
    const { app, env, userRepo, notifications, agentLogs } = makeFullTestApp();
    await seedStaffAccount(userRepo, env);

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "o2@extra.test", password: "Password123!", name: "Owner2", role: "owner" })
      .expect(201);
    const finderRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "f2@extra.test", password: "Password123!", name: "Finder2", role: "finder" })
      .expect(201);
    const staffRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@extra.test", password: "StaffPassword123!" })
      .expect(200);

    const notif = await notifications.create({
      recipientUserId: ownerRes.body.user.id,
      subject: "Match found",
      body: "Check your report",
    });

    await agentLogs.create({
      agentName: "intake",
      itemOrMatchId: "11111111-1111-4111-8111-111111111111",
      inputSummary: { type: "lost" },
      outputSummary: { category: "electronics" },
      durationMs: 120,
    });

    // Finder cannot mark owner's notification as read
    await request(app)
      .patch(`/api/notifications/${notif.id}/read`)
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .expect(404);

    // Owner lists and marks read
    const listRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(200);
    expect(listRes.body.notifications).toHaveLength(1);

    await request(app)
      .patch(`/api/notifications/${notif.id}/read`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(200);

    // Staff overview is staff-only
    await request(app)
      .get("/api/staff/overview")
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(403);

    const staffOverview = await request(app)
      .get("/api/staff/overview")
      .set("Authorization", `Bearer ${staffRes.body.token}`)
      .expect(200);
    expect(staffOverview.body.agentLogs).toHaveLength(1);
  });

  it("handles VerificationAgent invalid LLM output gracefully and logs to agent_logs", async () => {
    const { app, llm, itemRepo, matchRepo, agentLogs } = makeFullTestApp();

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "o3@extra.test", password: "Password123!", name: "Owner3", role: "owner" })
      .expect(201);

    const lost = await itemRepo.create({
      type: "lost",
      status: "matched",
      reporterId: ownerRes.body.user.id,
      title: "Lost Bag",
      description: "Black bag",
      photoRef: null,
      category: "bag",
      locationText: "Hall",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T09:00:00Z"),
      custodyLocation: null,
    });
    const found = await itemRepo.create({
      type: "found",
      status: "matched",
      reporterId: "22222222-2222-4222-8222-222222222222",
      title: "Found Bag",
      description: "Black bag",
      photoRef: null,
      category: "bag",
      locationText: "Hall",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Desk",
    });
    const match = await matchRepo.createIfNotExists({
      lostItemId: lost.id,
      foundItemId: found.id,
      score: 90,
      reasoning: "Match",
      matchedSignals: {},
      status: "proposed",
    });

    // Enqueue 2 invalid responses -> retry once, then return 502 gracefully + log failure
    llm.enqueueJsonResponse({ invalid: true });
    llm.enqueueJsonResponse({ stillInvalid: true });

    await request(app)
      .get(`/api/matches/${match!.id}/questions`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(502);

    const logs = await agentLogs.listRecent();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.outputSummary).toEqual({ error: "Model validation failed after retry" });
  });
});

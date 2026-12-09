import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { FakeLLMClient } from "../src/llm/fake.js";
import { InMemoryUserRepository, seedStaffAccount } from "../src/services/authService.js";
import { InMemoryItemRepository } from "../src/services/itemService.js";
import { InMemoryMatchRepository } from "../src/services/matchService.js";
import { InMemoryNotificationRepository } from "../src/services/notificationService.js";
import { InMemoryVerificationRepository } from "../src/services/verificationService.js";

function makeVerificationApp() {
  const env = loadEnv({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    JWT_SECRET: "test-jwt-secret-at-least-16-chars",
    STAFF_EMAIL: "staff@test.com",
    STAFF_PASSWORD: "StaffPassword123!",
  });
  const llm = new FakeLLMClient();
  const userRepo = new InMemoryUserRepository();
  const itemRepo = new InMemoryItemRepository();
  const matchRepo = new InMemoryMatchRepository();
  const verificationRepo = new InMemoryVerificationRepository();
  const notifications = new InMemoryNotificationRepository();

  const app = createApp(env, {
    checkDbHealth: async () => true,
    userRepo,
    itemRepo,
    matchRepo,
    verificationRepo,
    notifications,
    llm,
  });

  return { app, env, llm, userRepo, itemRepo, matchRepo, notifications };
}

describe("VerificationAgent & state transitions", () => {
  it("enforces owner-only questions, 3-attempt lock, and rejects invalid transitions", async () => {
    const { app, env, llm, userRepo, itemRepo, matchRepo } = makeVerificationApp();
    await seedStaffAccount(userRepo, env);

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "owner@v.com", password: "Password123!", name: "Owner", role: "owner" })
      .expect(201);
    const finderRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "finder@v.com", password: "Password123!", name: "Finder", role: "finder" })
      .expect(201);
    const staffRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@test.com", password: "StaffPassword123!" })
      .expect(200);

    const lost = await itemRepo.create({
      type: "lost",
      status: "matched",
      reporterId: ownerRes.body.user.id,
      title: "Lost Wallet",
      description: "Black wallet",
      photoRef: null,
      category: "wallet",
      locationText: "Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T09:00:00Z"),
      custodyLocation: null,
    });
    const found = await itemRepo.create({
      type: "found",
      status: "matched",
      reporterId: finderRes.body.user.id,
      title: "Found Wallet",
      description: "Black leather wallet",
      photoRef: null,
      category: "wallet",
      locationText: "Library",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Security Desk A",
    });

    const match = await matchRepo.createIfNotExists({
      lostItemId: lost.id,
      foundItemId: found.id,
      score: 88,
      reasoning: "Strong match",
      matchedSignals: { image: 80, description: 90, time: 90, location: 90 },
      status: "proposed",
    });

    // Finder cannot request questions
    await request(app)
      .get(`/api/matches/${match!.id}/questions`)
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .expect(403);

    // Staff cannot mark-returned before verified (invalid transition -> 409)
    await request(app)
      .post(`/api/matches/${match!.id}/mark-returned`)
      .set("Authorization", `Bearer ${staffRes.body.token}`)
      .expect(409);

    // Owner generates 3 questions
    llm.enqueueJsonResponse({
      questions: [
        { id: "q1", question: "What sticker is inside?" },
        { id: "q2", question: "What card brand is visible?" },
        { id: "q3", question: "What initials are engraved?" },
      ],
    });
    const qRes = await request(app)
      .get(`/api/matches/${match!.id}/questions`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(200);
    expect(qRes.body.questions).toHaveLength(3);

    // 3 failed attempts lock the claim
    for (let i = 1; i <= 3; i += 1) {
      llm.enqueueJsonResponse({
        passed: false,
        score: 20,
        reasoning: "Details do not match.",
      });
      const vRes = await request(app)
        .post(`/api/matches/${match!.id}/verify`)
        .set("Authorization", `Bearer ${ownerRes.body.token}`)
        .send({ answers: [{ id: "q1", answer: "wrong" }] })
        .expect(200);
      expect(vRes.body.attempts).toBe(i);
      expect(vRes.body.locked).toBe(i === 3);
    }

    // 4th attempt is rejected with 423 Locked
    await request(app)
      .post(`/api/matches/${match!.id}/verify`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .send({ answers: [{ id: "q1", answer: "retry" }] })
      .expect(423);
  });

  it("notifies owner & finder on pass and allows staff mark-returned", async () => {
    const { app, env, llm, userRepo, itemRepo, matchRepo, notifications } = makeVerificationApp();
    await seedStaffAccount(userRepo, env);

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "owner2@v.com", password: "Password123!", name: "Owner2", role: "owner" })
      .expect(201);
    const finderRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "finder2@v.com", password: "Password123!", name: "Finder2", role: "finder" })
      .expect(201);
    const staffRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@test.com", password: "StaffPassword123!" })
      .expect(200);

    const lost = await itemRepo.create({
      type: "lost",
      status: "matched",
      reporterId: ownerRes.body.user.id,
      title: "Lost Keys",
      description: "Keys",
      photoRef: null,
      category: "keys",
      locationText: "Gym",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T09:00:00Z"),
      custodyLocation: null,
    });
    const found = await itemRepo.create({
      type: "found",
      status: "matched",
      reporterId: finderRes.body.user.id,
      title: "Found Keys",
      description: "Keys",
      photoRef: null,
      category: "keys",
      locationText: "Gym",
      latitude: null,
      longitude: null,
      eventTime: new Date("2026-12-09T10:00:00Z"),
      custodyLocation: "Gym Front Desk",
    });
    const match = await matchRepo.createIfNotExists({
      lostItemId: lost.id,
      foundItemId: found.id,
      score: 92,
      reasoning: "Match",
      matchedSignals: { image: 90, description: 90, time: 90, location: 95 },
      status: "proposed",
    });

    llm.enqueueJsonResponse({
      questions: [
        { id: "q1", question: "Keychain color?" },
        { id: "q2", question: "How many keys?" },
        { id: "q3", question: "Any tag text?" },
      ],
    });
    await request(app)
      .get(`/api/matches/${match!.id}/questions`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(200);

    llm.enqueueJsonResponse({
      passed: true,
      score: 95,
      reasoning: "Accurate description of all details.",
    });
    const verifyRes = await request(app)
      .post(`/api/matches/${match!.id}/verify`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .send({ answers: [{ id: "q1", answer: "Red carabiner" }] })
      .expect(200);
    expect(verifyRes.body.passed).toBe(true);

    const ownerNotifs = await notifications.listForUser(ownerRes.body.user.id);
    const finderNotifs = await notifications.listForUser(finderRes.body.user.id);
    expect(ownerNotifs[0]?.body).toContain("Gym Front Desk");
    expect(finderNotifs).toHaveLength(1);

    // Non-staff cannot mark returned
    await request(app)
      .post(`/api/matches/${match!.id}/mark-returned`)
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .expect(403);

    // Staff marks returned
    await request(app)
      .post(`/api/matches/${match!.id}/mark-returned`)
      .set("Authorization", `Bearer ${staffRes.body.token}`)
      .expect(200);

    expect((await itemRepo.findById(lost.id))?.status).toBe("returned");
    expect((await itemRepo.findById(found.id))?.status).toBe("returned");
  });
});

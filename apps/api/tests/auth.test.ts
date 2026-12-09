import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { AuthResponseSchema } from "@lost-found/shared";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { InMemoryUserRepository, seedStaffAccount } from "../src/services/authService.js";
import { FakeStorageService } from "../src/services/storage.js";

function makeTestApp(envOverrides: Record<string, string> = {}) {
  const env = loadEnv({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    JWT_SECRET: "test-jwt-secret-at-least-16-chars",
    JWT_EXPIRES_IN: "1h",
    ...envOverrides,
  });
  const userRepo = new InMemoryUserRepository();
  const storage = new FakeStorageService();
  const app = createApp(env, {
    checkDbHealth: async () => true,
    userRepo,
    storage,
  });
  return { app, env, userRepo };
}

describe("Auth & Role Guards", () => {
  it("registers an owner, strips passwordHash, and rejects duplicate email", async () => {
    const { app } = makeTestApp();

    const res = await request(app)
      .post("/api/auth/register")
      .send({
        email: "alice@example.com",
        password: "Password123!",
        name: "Alice",
        role: "owner",
      })
      .expect(201);

    const parsed = AuthResponseSchema.parse(res.body);
    expect(parsed.user.email).toBe("alice@example.com");
    expect(parsed.user.role).toBe("owner");
    expect("passwordHash" in res.body.user).toBe(false);

    // Duplicate email returns 409
    await request(app)
      .post("/api/auth/register")
      .send({
        email: "alice@example.com",
        password: "Password123!",
        name: "Alice 2",
        role: "finder",
      })
      .expect(409);
  });

  it("blocks self-registration as staff", async () => {
    const { app } = makeTestApp();

    await request(app)
      .post("/api/auth/register")
      .send({
        email: "mallory@example.com",
        password: "Password123!",
        name: "Mallory",
        role: "staff",
      })
      .expect(400);
  });

  it("logs in with valid credentials and rejects wrong password", async () => {
    const { app } = makeTestApp();

    await request(app)
      .post("/api/auth/register")
      .send({
        email: "bob@example.com",
        password: "CorrectPassword123",
        name: "Bob",
        role: "finder",
      })
      .expect(201);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "bob@example.com", password: "CorrectPassword123" })
      .expect(200);

    const parsed = AuthResponseSchema.parse(loginRes.body);
    expect(parsed.token.length).toBeGreaterThan(10);
    expect("passwordHash" in loginRes.body.user).toBe(false);

    await request(app)
      .post("/api/auth/login")
      .send({ email: "bob@example.com", password: "WrongPassword" })
      .expect(401);
  });

  it("rejects expired JWT tokens", async () => {
    const { app, env } = makeTestApp();
    const expiredToken = jwt.sign(
      { sub: "11111111-1111-4111-8111-111111111111", role: "owner", email: "a@b.com" },
      env.JWT_SECRET,
      { expiresIn: -10 }
    );

    await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${expiredToken}`)
      .expect(401);
  });

  it("enforces role guards for owner, finder, and staff", async () => {
    const { app, env, userRepo } = makeTestApp({
      STAFF_EMAIL: "staff@example.com",
      STAFF_PASSWORD: "StaffSecretPassword123",
    });

    await seedStaffAccount(userRepo, env);

    const ownerReg = await request(app)
      .post("/api/auth/register")
      .send({ email: "o@example.com", password: "Password123!", name: "O", role: "owner" })
      .expect(201);

    const finderReg = await request(app)
      .post("/api/auth/register")
      .send({ email: "f@example.com", password: "Password123!", name: "F", role: "finder" })
      .expect(201);

    const staffLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@example.com", password: "StaffSecretPassword123" })
      .expect(200);

    // Owner cannot post found item; Finder can
    await request(app)
      .post("/api/items/found")
      .set("Authorization", `Bearer ${ownerReg.body.token}`)
      .send({})
      .expect(403);

    // Finder cannot post lost item; Owner can
    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${finderReg.body.token}`)
      .send({})
      .expect(403);

    // Staff can access staff-only route; owner/finder cannot
    await request(app)
      .get("/api/auth/staff-check")
      .set("Authorization", `Bearer ${ownerReg.body.token}`)
      .expect(403);

    await request(app)
      .get("/api/auth/staff-check")
      .set("Authorization", `Bearer ${staffLogin.body.token}`)
      .expect(200);
  });

  it("seeds staff account idempotently without duplicates", async () => {
    const userRepo = new InMemoryUserRepository();
    const env = loadEnv({
      NODE_ENV: "test",
      STAFF_EMAIL: "admin@lostfound.local",
      STAFF_PASSWORD: "SuperSecretStaffPassword",
    });

    await seedStaffAccount(userRepo, env);
    await seedStaffAccount(userRepo, env);

    const staffUser = await userRepo.findByEmail("admin@lostfound.local");
    expect(staffUser).not.toBeNull();
    expect(staffUser?.role).toBe("staff");
    expect(userRepo.count()).toBe(1);
  });
});

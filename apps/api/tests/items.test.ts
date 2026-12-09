import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  PrivateItemSchema,
  PublicItemListSchema,
  PublicItemSchema,
  SENSITIVE_PHOTO_PLACEHOLDER,
} from "@lost-found/shared";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { InMemoryUserRepository, seedStaffAccount } from "../src/services/authService.js";
import { InMemoryItemRepository } from "../src/services/itemService.js";
import { FakeStorageService } from "../src/services/storage.js";

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function setupTestEnv() {
  const env = loadEnv({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    JWT_SECRET: "test-jwt-secret-at-least-16-chars",
    STAFF_EMAIL: "staff@example.com",
    STAFF_PASSWORD: "StaffPassword123!",
    MAX_FILE_SIZE_MB: "1",
  });
  const userRepo = new InMemoryUserRepository();
  const itemRepo = new InMemoryItemRepository();
  const storage = new FakeStorageService();
  const app = createApp(env, {
    checkDbHealth: async () => true,
    userRepo,
    itemRepo,
    storage,
  });
  return { app, env, userRepo, itemRepo, storage };
}

describe("Upload validation & Item endpoints", () => {
  it("rejects empty, wrong-type, spoofed, and oversized uploads with 4xx", async () => {
    const { app } = setupTestEnv();
    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "o@test.com", password: "Password123!", name: "Owner", role: "owner" })
      .expect(201);
    const token = ownerRes.body.token as string;

    const baseFields = {
      title: "Lost Backpack",
      description: "Blue canvas backpack left in hall",
      locationText: "Science Hall",
      eventTime: "2026-12-09T10:00:00.000Z",
    };

    // Empty file
    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${token}`)
      .field(baseFields)
      .attach("photo", Buffer.alloc(0), { filename: "empty.png", contentType: "image/png" })
      .expect(400);

    // Wrong MIME type
    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${token}`)
      .field(baseFields)
      .attach("photo", Buffer.from("hello"), { filename: "note.txt", contentType: "text/plain" })
      .expect(400);

    // Spoofed MIME (image/png header with non-PNG bytes)
    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${token}`)
      .field(baseFields)
      .attach("photo", Buffer.from("not-really-a-png-file"), {
        filename: "fake.png",
        contentType: "image/png",
      })
      .expect(400);

    // Oversized (> 1 MB)
    const bigBuffer = Buffer.concat([VALID_PNG, Buffer.alloc(1024 * 1024 + 100)]);
    await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${token}`)
      .field(baseFields)
      .attach("photo", bigBuffer, { filename: "huge.png", contentType: "image/png" })
      .expect(413);
  });

  it("creates lost & found items, filters/paginates public list, and enforces public vs private schemas", async () => {
    const { app, env, userRepo, itemRepo } = setupTestEnv();
    await seedStaffAccount(userRepo, env);

    const ownerRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "owner@test.com", password: "Password123!", name: "Owner", role: "owner" })
      .expect(201);
    const finderRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "finder@test.com", password: "Password123!", name: "Finder", role: "finder" })
      .expect(201);
    const staffRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@example.com", password: "StaffPassword123!" })
      .expect(200);

    // Owner submits lost item with valid PNG
    const lostRes = await request(app)
      .post("/api/items/lost")
      .set("Authorization", `Bearer ${ownerRes.body.token}`)
      .field({
        title: "Lost Watch",
        description: "Silver wristwatch with leather strap",
        locationText: "Student Union",
        eventTime: "2026-12-09T09:00:00.000Z",
      })
      .attach("photo", VALID_PNG, { filename: "my-secret-filename.png", contentType: "image/png" })
      .expect(201);

    const lostPrivate = PrivateItemSchema.parse(lostRes.body);
    expect(lostPrivate.photoUrl).not.toContain("my-secret-filename");

    // Finder submits found item
    const foundRes = await request(app)
      .post("/api/items/found")
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .field({
        title: "Found Student ID",
        description: "University ID card near café",
        locationText: "Campus Cafe",
        custodyLocation: "Security Desk B",
        eventTime: "2026-12-09T11:00:00.000Z",
      })
      .attach("photo", VALID_PNG, { filename: "id.png", contentType: "image/png" })
      .expect(201);

    const foundId = foundRes.body.id as string;

    // Simulate Phase 3 Intake Agent marking item sensitive + adding hiddenDetails
    await itemRepo.markSensitiveForTest(foundId, { idNumber: "STU-8842" });

    // Public list filterable by type and paginated
    const listRes = await request(app).get("/api/items?type=found&page=1&limit=10").expect(200);
    const listParsed = PublicItemListSchema.parse(listRes.body);
    expect(listParsed.items).toHaveLength(1);
    expect(listParsed.items[0]!.photoUrl).toBe(SENSITIVE_PHOTO_PLACEHOLDER);
    expect("hiddenDetails" in listRes.body.items[0]).toBe(false);
    expect("reporterId" in listRes.body.items[0]).toBe(false);
    expect("custodyLocation" in listRes.body.items[0]).toBe(false);

    // Public GET /api/items/:id masks sensitive photo and omits hiddenDetails
    const publicDetail = await request(app).get(`/api/items/${foundId}`).expect(200);
    const publicParsed = PublicItemSchema.parse(publicDetail.body);
    expect(publicParsed.photoUrl).toBe(SENSITIVE_PHOTO_PLACEHOLDER);
    expect("hiddenDetails" in publicDetail.body).toBe(false);
    expect("custodyLocation" in publicDetail.body).toBe(false);

    // Private GET /api/items/:id for reporter and staff returns signed URL & hiddenDetails
    const finderDetail = await request(app)
      .get(`/api/items/${foundId}`)
      .set("Authorization", `Bearer ${finderRes.body.token}`)
      .expect(200);
    const finderParsed = PrivateItemSchema.parse(finderDetail.body);
    expect(finderParsed.hiddenDetails).toEqual({ idNumber: "STU-8842" });
    expect(finderParsed.custodyLocation).toBe("Security Desk B");
    expect(finderParsed.photoUrl).not.toBe(SENSITIVE_PHOTO_PLACEHOLDER);

    const staffDetail = await request(app)
      .get(`/api/items/${foundId}`)
      .set("Authorization", `Bearer ${staffRes.body.token}`)
      .expect(200);
    expect(PrivateItemSchema.parse(staffDetail.body).hiddenDetails).toEqual({
      idNumber: "STU-8842",
    });
  });

  it("returns JSON 404 for unknown /api routes", async () => {
    const { app } = setupTestEnv();
    const res = await request(app).get("/api/does-not-exist").expect(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toEqual({ error: "Not found" });
  });
});

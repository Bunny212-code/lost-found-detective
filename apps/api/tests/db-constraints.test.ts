import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import {
  createDbConnection,
  items,
  matches,
  runMigrations,
  users,
  verifications,
  type DatabaseConnection,
} from "../src/db/index.js";
import { DrizzleUserRepository, seedStaffAccount } from "../src/services/authService.js";

const shouldRunDbTests = process.env["RUN_DB_TESTS"] === "1";

describe.skipIf(!shouldRunDbTests)("Postgres DB constraints (integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    const env = loadEnv();
    conn = createDbConnection(env);
    await runMigrations(conn);
  });

  afterAll(async () => {
    if (conn) {
      await conn.close();
    }
  });

  it("enforces unique match pair, score 0..100, and verification attempts <= 3", async () => {
    const [owner] = await conn.db
      .insert(users)
      .values({
        email: `owner-${Date.now()}@example.com`,
        passwordHash: "hash",
        name: "Owner",
        role: "owner",
      })
      .returning();

    const [finder] = await conn.db
      .insert(users)
      .values({
        email: `finder-${Date.now()}@example.com`,
        passwordHash: "hash",
        name: "Finder",
        role: "finder",
      })
      .returning();

    const [lostItem] = await conn.db
      .insert(items)
      .values({
        type: "lost",
        reporterId: owner!.id,
        title: "Lost Keys",
        description: "Set of 3 keys",
        locationText: "Library",
        eventTime: new Date("2026-12-09T09:00:00Z"),
      })
      .returning();

    const [foundItem] = await conn.db
      .insert(items)
      .values({
        type: "found",
        reporterId: finder!.id,
        title: "Found Keys",
        description: "Keychain with 3 keys",
        locationText: "Library",
        eventTime: new Date("2026-12-09T10:00:00Z"),
      })
      .returning();

    // Score outside 0..100 is rejected
    await expect(
      conn.db.insert(matches).values({
        lostItemId: lostItem!.id,
        foundItemId: foundItem!.id,
        score: 105,
        reasoning: "Out of range",
        matchedSignals: {},
      })
    ).rejects.toThrow();

    await expect(
      conn.db.insert(matches).values({
        lostItemId: lostItem!.id,
        foundItemId: foundItem!.id,
        score: -1,
        reasoning: "Negative",
        matchedSignals: {},
      })
    ).rejects.toThrow();

    // Valid match succeeds
    const [match] = await conn.db
      .insert(matches)
      .values({
        lostItemId: lostItem!.id,
        foundItemId: foundItem!.id,
        score: 88,
        reasoning: "Strong match",
        matchedSignals: { text: 0.9 },
      })
      .returning();

    // Duplicate (lost_item_id, found_item_id) is rejected
    await expect(
      conn.db.insert(matches).values({
        lostItemId: lostItem!.id,
        foundItemId: foundItem!.id,
        score: 80,
        reasoning: "Duplicate",
        matchedSignals: {},
      })
    ).rejects.toThrow();

    // Verification attempts > 3 is rejected
    await expect(
      conn.db.insert(verifications).values({
        matchId: match!.id,
        questions: [{ id: "q1", question: "What keychain?" }],
        attempts: 4,
      })
    ).rejects.toThrow();

    // Cleanup test rows
    await conn.db.delete(users).where(eq(users.id, owner!.id));
    await conn.db.delete(users).where(eq(users.id, finder!.id));
  });

  it("seeds staff account idempotently in Postgres", async () => {
    const email = `staff-ci-${Date.now()}@example.com`;
    const userRepo = new DrizzleUserRepository(conn.db);
    await seedStaffAccount(userRepo, {
      STAFF_EMAIL: email,
      STAFF_PASSWORD: "StaffCiPassword123!",
    });
    await seedStaffAccount(userRepo, {
      STAFF_EMAIL: email,
      STAFF_PASSWORD: "StaffCiPassword123!",
    });

    const rows = await conn.db.select().from(users).where(eq(users.email, email));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.role).toBe("staff");

    await conn.db.delete(users).where(eq(users.email, email));
  });
});

import { describe, expect, it } from "vitest";
import {
  isAllowedTransition,
  PublicItemSchema,
  PublicUserSchema,
  VerificationChallengeSchema,
} from "../src/index.js";

describe("shared schemas smoke test", () => {
  it("strips private fields from PublicItemSchema", () => {
    const parsed = PublicItemSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      type: "found",
      status: "reported",
      title: "Black Wallet",
      description: "Leather wallet found near library",
      category: "wallet",
      attributes: { color: "black" },
      containsSensitivePii: true,
      imageUrl: null,
      locationName: "Main Library",
      occurredAt: "2026-12-09T10:00:00.000Z",
      createdAt: "2026-12-09T10:05:00.000Z",
      hiddenDetails: { cardLast4: "4242" },
      reporterEmail: "finder@example.com",
    });

    expect("hiddenDetails" in parsed).toBe(false);
    expect("reporterEmail" in parsed).toBe(false);
  });

  it("strips email and phone from PublicUserSchema", () => {
    const parsed = PublicUserSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Alice",
      role: "user",
      createdAt: "2026-12-09T10:00:00.000Z",
      email: "alice@example.com",
      phone: "+15551234567",
    });

    expect("email" in parsed).toBe(false);
    expect("phone" in parsed).toBe(false);
  });

  it("validates state machine transitions and verification challenge", () => {
    expect(isAllowedTransition("reported", "matched")).toBe(true);
    expect(isAllowedTransition("reported", "returned")).toBe(false);
    expect(isAllowedTransition("verifying", "locked")).toBe(true);

    const challenge = VerificationChallengeSchema.parse({
      verificationId: "22222222-2222-4222-8222-222222222222",
      matchId: "33333333-3333-4333-8333-333333333333",
      attempts: 1,
      maxAttempts: 3,
      status: "pending",
      questions: [{ id: "q1", question: "What sticker is on the inside flap?" }],
    });
    expect(challenge.questions).toHaveLength(1);
  });
});

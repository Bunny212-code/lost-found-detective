import { describe, expect, it } from "vitest";
import {
  EMBEDDING_DIMENSIONS,
  isAllowedTransition,
  PrivateItemSchema,
  PublicItemSchema,
  PublicUserSchema,
  RegisterRequestSchema,
  VerificationChallengeSchema,
} from "../src/index.js";

describe("shared schemas smoke & privacy tests", () => {
  it("exports EMBEDDING_DIMENSIONS as 768", () => {
    expect(EMBEDDING_DIMENSIONS).toBe(768);
  });

  it("rejects staff role in public RegisterRequestSchema", () => {
    expect(() =>
      RegisterRequestSchema.parse({
        email: "hacker@example.com",
        password: "password123",
        name: "Mallory",
        role: "staff",
      })
    ).toThrow();
  });

  it("strips hiddenDetails and all reporter contact fields from PublicItemSchema", () => {
    const parsed = PublicItemSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      type: "found",
      status: "reported",
      title: "Black Wallet",
      description: "Leather wallet found near library",
      category: "wallet",
      color: "black",
      brand: null,
      distinguishingFeatures: null,
      condition: "good",
      isSensitive: true,
      photoUrl: null,
      locationText: "Main Library",
      latitude: null,
      longitude: null,
      eventTime: "2026-12-09T10:00:00.000Z",
      createdAt: "2026-12-09T10:05:00.000Z",
      hiddenDetails: { cardLast4: "4242", idNumber: "STU-991" },
      email: "finder@example.com",
      phone: "+15551234567",
      reporterEmail: "finder@example.com",
      reporterPhone: "+15551234567",
      reporterContact: { email: "finder@example.com", phone: "+15551234567" },
      reporterId: "99999999-9999-4999-8999-999999999999",
      custodyLocation: "Security Desk",
      photoRef: "secret-key.png",
    });

    const keys = Object.keys(parsed);
    expect(keys).not.toContain("hiddenDetails");
    expect(keys).not.toContain("email");
    expect(keys).not.toContain("phone");
    expect(keys).not.toContain("reporterEmail");
    expect(keys).not.toContain("reporterPhone");
    expect(keys).not.toContain("reporterContact");
    expect(keys).not.toContain("reporterId");
    expect(keys).not.toContain("custodyLocation");
    expect(keys).not.toContain("photoRef");
  });

  it("allows hiddenDetails and custodyLocation in PrivateItemSchema", () => {
    const parsed = PrivateItemSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      reporterId: "99999999-9999-4999-8999-999999999999",
      type: "found",
      status: "reported",
      title: "Black Wallet",
      description: "Leather wallet found near library",
      category: "wallet",
      color: "black",
      brand: null,
      distinguishingFeatures: null,
      condition: "good",
      isSensitive: true,
      photoUrl: "https://signed.example/wallet.png",
      locationText: "Main Library",
      latitude: null,
      longitude: null,
      eventTime: "2026-12-09T10:00:00.000Z",
      custodyLocation: "Security Desk",
      hiddenDetails: { cardLast4: "4242" },
      createdAt: "2026-12-09T10:05:00.000Z",
    });

    expect(parsed.hiddenDetails).toEqual({ cardLast4: "4242" });
    expect(parsed.custodyLocation).toBe("Security Desk");
  });

  it("strips email and phone from PublicUserSchema", () => {
    const parsed = PublicUserSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Alice",
      role: "owner",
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
    expect(isAllowedTransition("verifying", "verified")).toBe(true);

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

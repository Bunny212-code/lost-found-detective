import { z } from "zod";

export const ItemTypeSchema = z.enum(["lost", "found"]);
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const ItemStatusSchema = z.enum([
  "analysing",
  "reported",
  "matched",
  "verifying",
  "verified",
  "returned",
]);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ConfidenceTierSchema = z.enum(["high", "medium", "low"]);
export type ConfidenceTier = z.infer<typeof ConfidenceTierSchema>;

export const MatchStatusSchema = z.enum([
  "proposed",
  "review",
  "verifying",
  "verified",
  "rejected",
  "returned",
]);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const VerificationStatusSchema = z.enum(["pending", "passed", "failed", "locked"]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const NotificationTypeSchema = z.enum([
  "match_found",
  "verification_required",
  "verification_passed",
  "verification_failed",
  "pickup_ready",
  "staff_escalation",
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const ALLOWED_ITEM_TRANSITIONS: Record<ItemStatus, readonly ItemStatus[]> = {
  analysing: ["reported"],
  reported: ["matched"],
  matched: ["verifying"],
  verifying: ["verified", "verifying"],
  verified: ["returned"],
  returned: [],
};

export function isAllowedTransition(from: ItemStatus, to: ItemStatus): boolean {
  return ALLOWED_ITEM_TRANSITIONS[from].includes(to);
}

export const ALLOWED_MATCH_TRANSITIONS: Record<MatchStatus, readonly MatchStatus[]> = {
  proposed: ["verifying", "rejected", "review"],
  review: ["proposed", "verifying", "rejected"],
  verifying: ["verified", "rejected"],
  verified: ["returned"],
  rejected: [],
  returned: [],
};

export function isAllowedMatchTransition(from: MatchStatus, to: MatchStatus): boolean {
  return ALLOWED_MATCH_TRANSITIONS[from].includes(to);
}

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  uptime: z.number().nonnegative(),
  db: z.enum(["ok", "down"]),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

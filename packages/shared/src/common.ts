import { z } from "zod";

export const ItemTypeSchema = z.enum(["lost", "found"]);
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const ItemStatusSchema = z.enum([
  "reported",
  "matched",
  "verifying",
  "verified",
  "returned",
  "locked",
]);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ConfidenceTierSchema = z.enum(["high", "medium", "low"]);
export type ConfidenceTier = z.infer<typeof ConfidenceTierSchema>;

export const MatchStatusSchema = z.enum(["pending", "verifying", "verified", "rejected", "locked"]);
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
  reported: ["matched"],
  matched: ["verifying"],
  verifying: ["verified", "verifying", "locked"],
  verified: ["returned"],
  returned: [],
  locked: ["verified", "reported"],
};

export function isAllowedTransition(from: ItemStatus, to: ItemStatus): boolean {
  return ALLOWED_ITEM_TRANSITIONS[from].includes(to);
}

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  uptime: z.number().nonnegative(),
  db: z.enum(["ok", "down"]),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

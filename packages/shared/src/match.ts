import { z } from "zod";
import { ConfidenceTierSchema, MatchStatusSchema } from "./common.js";
import { PublicItemSchema } from "./item.js";

export const SignalBreakdownSchema = z.object({
  textScore: z.number().min(0).max(1),
  visualScore: z.number().min(0).max(1),
  timeScore: z.number().min(0).max(1),
  locationScore: z.number().min(0).max(1),
});
export type SignalBreakdown = z.infer<typeof SignalBreakdownSchema>;

export const PublicMatchSchema = z.object({
  id: z.string().uuid(),
  lostItemId: z.string().uuid(),
  foundItemId: z.string().uuid(),
  score: z.number().min(0).max(1),
  confidenceTier: ConfidenceTierSchema,
  rationale: z.string(),
  signalBreakdown: SignalBreakdownSchema,
  status: MatchStatusSchema,
  createdAt: z.string(),
});
export type PublicMatch = z.infer<typeof PublicMatchSchema>;

export const PublicMatchDetailSchema = PublicMatchSchema.extend({
  lostItem: PublicItemSchema,
  foundItem: PublicItemSchema,
});
export type PublicMatchDetail = z.infer<typeof PublicMatchDetailSchema>;

export const PublicMatchListSchema = z.object({
  matches: z.array(PublicMatchSchema),
});
export type PublicMatchList = z.infer<typeof PublicMatchListSchema>;

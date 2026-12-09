import { z } from "zod";
import { ConfidenceTierSchema, ItemTypeSchema, NotificationTypeSchema } from "./common.js";
import { SignalBreakdownSchema } from "./match.js";
import { VerificationQuestionSchema } from "./verification.js";

export const IntakeInputSchema = z.object({
  itemId: z.string().uuid(),
  type: ItemTypeSchema,
  title: z.string(),
  description: z.string(),
  locationName: z.string(),
  occurredAt: z.string(),
  imageBase64: z.string().optional(),
  imageMimeType: z.string().optional(),
});
export type IntakeInput = z.infer<typeof IntakeInputSchema>;

export const IntakeOutputSchema = z.object({
  category: z.string().min(1),
  attributes: z.record(z.string()),
  hiddenDetails: z.record(z.string()),
  containsSensitivePii: z.boolean(),
  embeddingSummary: z.string().min(1),
});
export type IntakeOutput = z.infer<typeof IntakeOutputSchema>;

export const MatchingCandidateResultSchema = z.object({
  candidateId: z.string().uuid(),
  score: z.number().min(0).max(1),
  confidenceTier: ConfidenceTierSchema,
  rationale: z.string().min(1),
  signalBreakdown: SignalBreakdownSchema,
});

export const MatchingOutputSchema = z.object({
  matches: z.array(MatchingCandidateResultSchema),
});
export type MatchingOutput = z.infer<typeof MatchingOutputSchema>;

export const VerificationGenerateOutputSchema = z.object({
  questions: z.array(VerificationQuestionSchema).min(2).max(5),
});
export type VerificationGenerateOutput = z.infer<typeof VerificationGenerateOutputSchema>;

export const VerificationEvaluateOutputSchema = z.object({
  passed: z.boolean(),
  confidence: z.number().min(0).max(1),
  reasoning: z.string().min(1),
});
export type VerificationEvaluateOutput = z.infer<typeof VerificationEvaluateOutputSchema>;

export const NotificationAgentInputSchema = z.object({
  eventType: NotificationTypeSchema,
  recipientName: z.string(),
  itemTitle: z.string(),
  locationName: z.string(),
  extraContext: z.record(z.string()).optional(),
});
export type NotificationAgentInput = z.infer<typeof NotificationAgentInputSchema>;

export const NotificationAgentOutputSchema = z.object({
  title: z.string().min(1),
  message: z.string().min(1),
});
export type NotificationAgentOutput = z.infer<typeof NotificationAgentOutputSchema>;

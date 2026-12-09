import { z } from "zod";
import { ItemTypeSchema, NotificationTypeSchema } from "./common.js";
import { VerificationQuestionSchema } from "./verification.js";

export const IntakeInputSchema = z.object({
  itemId: z.string().uuid(),
  type: ItemTypeSchema,
  title: z.string(),
  description: z.string(),
  locationText: z.string(),
  eventTime: z.string(),
  imageBase64: z.string().optional(),
  imageMimeType: z.string().optional(),
});
export type IntakeInput = z.infer<typeof IntakeInputSchema>;

export const IntakeOutputSchema = z.object({
  title: z.string().min(1),
  category: z.string().min(1),
  color: z.string().min(1),
  brand: z.string().nullable(),
  distinguishingFeatures: z.array(z.string()),
  condition: z.string().min(1),
  hiddenDetails: z.array(z.string()).default([]),
  isSensitive: z.boolean(),
  sensitiveReason: z.string().nullable(),
});
export type IntakeOutput = z.infer<typeof IntakeOutputSchema>;

export const MatchingSignalsSchema = z.object({
  image: z.number().min(0).max(100),
  description: z.number().min(0).max(100),
  time: z.number().min(0).max(100),
  location: z.number().min(0).max(100),
});
export type MatchingSignals = z.infer<typeof MatchingSignalsSchema>;

export const MatchingCandidateResultSchema = z.object({
  candidateId: z.string().uuid(),
  score: z.number().min(0).max(100),
  reasoning: z.string().min(1),
  matchedSignals: MatchingSignalsSchema,
});

export const MatchingOutputSchema = z.object({
  matches: z.array(MatchingCandidateResultSchema),
});
export type MatchingOutput = z.infer<typeof MatchingOutputSchema>;

export const VerificationGenerateOutputSchema = z.object({
  questions: z.array(VerificationQuestionSchema).length(3),
});
export type VerificationGenerateOutput = z.infer<typeof VerificationGenerateOutputSchema>;

export const VerificationEvaluateOutputSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  reasoning: z.string().min(1),
});
export type VerificationEvaluateOutput = z.infer<typeof VerificationEvaluateOutputSchema>;

export const NotificationAgentInputSchema = z.object({
  eventType: NotificationTypeSchema,
  recipientName: z.string(),
  itemTitle: z.string(),
  locationText: z.string(),
  extraContext: z.record(z.string()).optional(),
});
export type NotificationAgentInput = z.infer<typeof NotificationAgentInputSchema>;

export const NotificationAgentOutputSchema = z.object({
  subject: z.string().min(1),
  body: z.string().min(1),
});
export type NotificationAgentOutput = z.infer<typeof NotificationAgentOutputSchema>;

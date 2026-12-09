import { z } from "zod";
import { VerificationStatusSchema } from "./common.js";

export const VerificationQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(5),
});
export type VerificationQuestion = z.infer<typeof VerificationQuestionSchema>;

export const VerificationAnswerSchema = z.object({
  id: z.string().min(1),
  answer: z.string().min(1).max(1000),
});
export type VerificationAnswer = z.infer<typeof VerificationAnswerSchema>;

export const VerificationChallengeSchema = z.object({
  verificationId: z.string().uuid(),
  matchId: z.string().uuid(),
  attempts: z.number().int().min(0),
  maxAttempts: z.number().int().positive(),
  status: VerificationStatusSchema,
  questions: z.array(VerificationQuestionSchema),
});
export type VerificationChallenge = z.infer<typeof VerificationChallengeSchema>;

export const SubmitVerificationRequestSchema = z.object({
  answers: z.array(VerificationAnswerSchema).min(1),
});
export type SubmitVerificationRequest = z.infer<typeof SubmitVerificationRequestSchema>;

export const VerificationResultSchema = z.object({
  verificationId: z.string().uuid(),
  matchId: z.string().uuid(),
  status: VerificationStatusSchema,
  attempts: z.number().int().min(0),
  flaggedForStaff: z.boolean(),
  reasoning: z.string(),
});
export type VerificationResult = z.infer<typeof VerificationResultSchema>;

export const FlaggedVerificationListSchema = z.object({
  flagged: z.array(VerificationResultSchema),
});
export type FlaggedVerificationList = z.infer<typeof FlaggedVerificationListSchema>;

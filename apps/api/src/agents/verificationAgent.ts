import {
  VerificationEvaluateOutputSchema,
  VerificationGenerateOutputSchema,
  type VerificationEvaluateOutput,
  type VerificationGenerateOutput,
} from "@lost-found/shared";
import type { LLMClient } from "../llm/client.js";
import { generateJsonWithFeedbackRetry } from "../llm/retry.js";
import {
  buildVerificationEvaluatePrompt,
  buildVerificationGeneratePrompt,
  VERIFICATION_EVALUATE_SYSTEM_PROMPT,
  VERIFICATION_GENERATE_SYSTEM_PROMPT,
} from "../prompts/verification.js";
import type { AgentLogRepository } from "../services/agentLogService.js";
import type { ItemRecord } from "../services/itemService.js";

export type VerificationAgentResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function generateVerificationQuestions(
  llm: LLMClient,
  lostItem: ItemRecord,
  foundItem: ItemRecord,
  agentLogs?: AgentLogRepository,
  matchId?: string
): Promise<VerificationAgentResult<VerificationGenerateOutput>> {
  const start = Date.now();
  const userPrompt = buildVerificationGeneratePrompt({
    lostTitle: lostItem.title,
    lostDescription: lostItem.description,
    foundTitle: foundItem.title,
    foundAttributes: {
      category: foundItem.category,
      color: foundItem.color,
      brand: foundItem.brand,
      condition: foundItem.condition,
      distinguishingFeatures: foundItem.distinguishingFeatures,
    },
    foundHiddenDetails: foundItem.hiddenDetails,
  });

  try {
    const data = await generateJsonWithFeedbackRetry<VerificationGenerateOutput>(llm, {
      systemPrompt: VERIFICATION_GENERATE_SYSTEM_PROMPT,
      userPrompt,
      schema: VerificationGenerateOutputSchema,
    });
    return { ok: true, data };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Question generation failed";
    if (agentLogs && matchId) {
      await agentLogs.create({
        agentName: "verification",
        itemOrMatchId: matchId,
        inputSummary: { action: "generate_questions" },
        outputSummary: { error: "Model validation failed after retry" },
        durationMs: Date.now() - start,
      });
    }
    return { ok: false, error: message };
  }
}

export async function evaluateVerificationAnswers(
  llm: LLMClient,
  questions: Array<{ id: string; question: string }>,
  answers: Array<{ id: string; answer: string }>,
  foundItem: ItemRecord,
  agentLogs?: AgentLogRepository,
  matchId?: string
): Promise<VerificationAgentResult<VerificationEvaluateOutput>> {
  const start = Date.now();
  const userPrompt = buildVerificationEvaluatePrompt({
    questions,
    answers,
    foundHiddenDetails: foundItem.hiddenDetails,
    foundAttributes: {
      category: foundItem.category,
      color: foundItem.color,
      brand: foundItem.brand,
      condition: foundItem.condition,
      distinguishingFeatures: foundItem.distinguishingFeatures,
    },
  });

  try {
    const data = await generateJsonWithFeedbackRetry<VerificationEvaluateOutput>(llm, {
      systemPrompt: VERIFICATION_EVALUATE_SYSTEM_PROMPT,
      userPrompt,
      schema: VerificationEvaluateOutputSchema,
    });
    return { ok: true, data };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Answer evaluation failed";
    if (agentLogs && matchId) {
      await agentLogs.create({
        agentName: "verification",
        itemOrMatchId: matchId,
        inputSummary: { action: "evaluate_answers" },
        outputSummary: { error: "Model validation failed after retry" },
        durationMs: Date.now() - start,
      });
    }
    return { ok: false, error: message };
  }
}

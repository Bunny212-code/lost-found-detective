import {
  VerificationEvaluateOutputSchema,
  VerificationGenerateOutputSchema,
  type VerificationEvaluateOutput,
  type VerificationGenerateOutput,
} from "@lost-found/shared";
import type { LLMClient } from "../llm/client.js";
import {
  buildVerificationEvaluatePrompt,
  buildVerificationGeneratePrompt,
  VERIFICATION_EVALUATE_SYSTEM_PROMPT,
  VERIFICATION_GENERATE_SYSTEM_PROMPT,
} from "../prompts/verification.js";
import type { ItemRecord } from "../services/itemService.js";

export async function generateVerificationQuestions(
  llm: LLMClient,
  lostItem: ItemRecord,
  foundItem: ItemRecord
): Promise<VerificationGenerateOutput> {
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
    return await llm.generateJson<VerificationGenerateOutput>({
      systemPrompt: VERIFICATION_GENERATE_SYSTEM_PROMPT,
      userPrompt,
      schema: VerificationGenerateOutputSchema,
    });
  } catch {
    return await llm.generateJson<VerificationGenerateOutput>({
      systemPrompt: VERIFICATION_GENERATE_SYSTEM_PROMPT,
      userPrompt: `${userPrompt}\n\nReturn strictly valid JSON with exactly 3 questions.`,
      schema: VerificationGenerateOutputSchema,
    });
  }
}

export async function evaluateVerificationAnswers(
  llm: LLMClient,
  questions: Array<{ id: string; question: string }>,
  answers: Array<{ id: string; answer: string }>,
  foundItem: ItemRecord
): Promise<VerificationEvaluateOutput> {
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
    return await llm.generateJson<VerificationEvaluateOutput>({
      systemPrompt: VERIFICATION_EVALUATE_SYSTEM_PROMPT,
      userPrompt,
      schema: VerificationEvaluateOutputSchema,
    });
  } catch {
    return await llm.generateJson<VerificationEvaluateOutput>({
      systemPrompt: VERIFICATION_EVALUATE_SYSTEM_PROMPT,
      userPrompt: `${userPrompt}\n\nReturn strictly valid JSON matching the schema.`,
      schema: VerificationEvaluateOutputSchema,
    });
  }
}

import { MatchingOutputSchema, type MatchingOutput } from "@lost-found/shared";
import type { AppEnv } from "../config/env.js";
import type { LLMClient } from "../llm/client.js";
import { buildMatchingUserPrompt, MATCHING_SYSTEM_PROMPT } from "../prompts/matching.js";
import type { AgentLogRepository } from "../services/agentLogService.js";
import type { ItemRepository } from "../services/itemService.js";
import type { MatchRepository } from "../services/matchService.js";
import type { NotificationRepository } from "../services/notificationService.js";

export interface MatchingAgentDeps {
  llm: LLMClient;
  itemRepo: ItemRepository;
  matchRepo: MatchRepository;
  notifications: NotificationRepository;
  agentLogs: AgentLogRepository;
  env: Pick<AppEnv, "MATCH_THRESHOLD_HIGH" | "MATCH_THRESHOLD_LOW">;
}

export async function runMatchingAgent(
  itemId: string,
  deps: MatchingAgentDeps
): Promise<{ evaluated: number; proposed: number; review: number }> {
  const start = Date.now();
  const source = await deps.itemRepo.findById(itemId);
  if (!source) {
    throw new Error(`MatchingAgent: item ${itemId} not found`);
  }

  // Stage 1: SQL/repo candidate retrieval (opposite type, category, time rule, vector + coords, top 5)
  const candidates = await deps.itemRepo.findMatchCandidates(source, 5);
  if (candidates.length === 0) {
    await deps.agentLogs.create({
      agentName: "matching",
      itemOrMatchId: source.id,
      inputSummary: { type: source.type, candidateCount: 0 },
      outputSummary: { proposed: 0, review: 0 },
      durationMs: Date.now() - start,
    });
    return { evaluated: 0, proposed: 0, review: 0 };
  }

  // Stage 2: ONE batched Gemini call
  const userPrompt = buildMatchingUserPrompt(source, candidates);
  const callModel = async (extraFeedback?: string): Promise<MatchingOutput> => {
    return deps.llm.generateJson<MatchingOutput>({
      systemPrompt: MATCHING_SYSTEM_PROMPT,
      userPrompt: extraFeedback ? `${userPrompt}\n\n${extraFeedback}` : userPrompt,
      schema: MatchingOutputSchema,
    });
  };

  let output: MatchingOutput | null = null;
  try {
    output = await callModel();
  } catch {
    try {
      output = await callModel(
        "Your previous response was invalid JSON. Return strictly valid JSON matching the schema."
      );
    } catch {
      await deps.agentLogs.create({
        agentName: "matching",
        itemOrMatchId: source.id,
        inputSummary: { type: source.type, candidateCount: candidates.length },
        outputSummary: { error: "Model validation failed after retry" },
        durationMs: Date.now() - start,
      });
      return { evaluated: candidates.length, proposed: 0, review: 0 };
    }
  }

  const candidateMap = new Map(candidates.map((c) => [c.id, c]));
  let proposed = 0;
  let review = 0;

  for (const result of output.matches) {
    const candidate = candidateMap.get(result.candidateId);
    if (!candidate) continue;

    if (result.score < deps.env.MATCH_THRESHOLD_LOW) {
      continue;
    }

    const lostItem = source.type === "lost" ? source : candidate;
    const foundItem = source.type === "found" ? source : candidate;

    // Enforce temporal plausibility rule: found cannot predate lost
    if (foundItem.eventTime.getTime() < lostItem.eventTime.getTime()) {
      continue;
    }

    const isProposed = result.score >= deps.env.MATCH_THRESHOLD_HIGH;
    const status = isProposed ? "proposed" : "review";

    const created = await deps.matchRepo.createIfNotExists({
      lostItemId: lostItem.id,
      foundItemId: foundItem.id,
      score: result.score,
      reasoning: result.reasoning,
      matchedSignals: result.matchedSignals,
      status,
    });

    if (!created) continue;

    if (isProposed) {
      proposed += 1;
      if (lostItem.status === "reported") {
        await deps.itemRepo.updateStatus(lostItem.id, "matched");
      }
      if (foundItem.status === "reported") {
        await deps.itemRepo.updateStatus(foundItem.id, "matched");
      }
      await deps.notifications.create({
        recipientUserId: lostItem.reporterId,
        matchId: created.id,
        subject: `Potential match found for "${lostItem.title}"`,
        body: `Our detective found a ${Math.round(result.score)}% match. Please answer the ownership verification questions to claim it.`,
      });
    } else {
      review += 1;
    }
  }

  await deps.agentLogs.create({
    agentName: "matching",
    itemOrMatchId: source.id,
    inputSummary: { type: source.type, candidateCount: candidates.length },
    outputSummary: { proposed, review },
    durationMs: Date.now() - start,
  });

  return { evaluated: candidates.length, proposed, review };
}

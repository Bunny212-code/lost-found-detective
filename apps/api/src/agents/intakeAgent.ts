import crypto from "node:crypto";
import { EMBEDDING_DIMENSIONS, IntakeOutputSchema, type IntakeOutput } from "@lost-found/shared";
import type { LLMClient } from "../llm/client.js";
import { buildIntakeUserPrompt, INTAKE_SYSTEM_PROMPT } from "../prompts/intake.js";
import type { AgentLogRepository } from "../services/agentLogService.js";
import type { CachedPublicAnalysis, ImageCacheRepository } from "../services/cacheService.js";
import type { ItemRecord, ItemRepository } from "../services/itemService.js";
import type { StorageService } from "../services/storage.js";

export interface IntakeAgentDeps {
  llm: LLMClient;
  itemRepo: ItemRepository;
  storage: StorageService;
  imageCache: ImageCacheRepository;
  agentLogs: AgentLogRepository;
}

function buildEmbeddingText(item: ItemRecord, analysis: CachedPublicAnalysis): string {
  return [
    `Type: ${item.type}`,
    `Title: ${analysis.title}`,
    `Category: ${analysis.category}`,
    `Color: ${analysis.color}`,
    analysis.brand ? `Brand: ${analysis.brand}` : "",
    `Condition: ${analysis.condition}`,
    analysis.distinguishingFeatures.length > 0
      ? `Features: ${analysis.distinguishingFeatures.join(", ")}`
      : "",
    `Description: ${item.description}`,
    `Location: ${item.locationText}`,
  ]
    .filter(Boolean)
    .join(" | ");
}

function toHiddenDetailsRecord(list: string[]): Record<string, string> | null {
  if (list.length === 0) return null;
  const record: Record<string, string> = {};
  list.forEach((detail, idx) => {
    record[`detail_${idx + 1}`] = detail;
  });
  return record;
}

export async function runIntakeAgent(
  itemId: string,
  deps: IntakeAgentDeps
): Promise<{ ok: boolean; cached: boolean; needsReview: boolean }> {
  const start = Date.now();
  const item = await deps.itemRepo.findById(itemId);
  if (!item) {
    throw new Error(`IntakeAgent: item ${itemId} not found`);
  }

  let imageBase64: string | undefined;
  let imageMimeType: string | undefined;
  let imageSha256: string | undefined;

  if (item.photoRef) {
    try {
      const bytes = await deps.storage.read(item.photoRef);
      imageSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      imageBase64 = bytes.toString("base64");
      imageMimeType = item.photoRef.endsWith(".png")
        ? "image/png"
        : item.photoRef.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg";
    } catch {
      // Proceed with text-only if storage read fails
    }
  }

  let cachedHit = false;
  let publicAnalysis: CachedPublicAnalysis | null = null;
  let hiddenDetailsList: string[] = [];

  // Cache stores ONLY public visual attributes by image SHA-256 (never hiddenDetails across users)
  if (imageSha256 && item.type === "lost") {
    const cached = await deps.imageCache.get(imageSha256);
    if (cached) {
      publicAnalysis = cached;
      cachedHit = true;
    }
  } else if (imageSha256 && item.type === "found") {
    const cached = await deps.imageCache.get(imageSha256);
    if (cached) {
      // Reuse public visual fields from cache; hiddenDetails is never shared across users
      publicAnalysis = cached;
      cachedHit = true;
    }
  }

  let needsReview = false;

  if (!publicAnalysis) {
    const userPrompt = buildIntakeUserPrompt({
      type: item.type,
      title: item.title,
      description: item.description,
      locationText: item.locationText,
      eventTime: item.eventTime.toISOString(),
    });

    const callModel = async (extraFeedback?: string): Promise<IntakeOutput> => {
      return deps.llm.generateJson<IntakeOutput>({
        systemPrompt: INTAKE_SYSTEM_PROMPT,
        userPrompt: extraFeedback ? `${userPrompt}\n\n${extraFeedback}` : userPrompt,
        schema: IntakeOutputSchema,
        image:
          imageBase64 && imageMimeType
            ? { base64: imageBase64, mimeType: imageMimeType }
            : undefined,
      });
    };

    let output: IntakeOutput | null = null;
    try {
      output = await callModel();
    } catch {
      // Retry once with corrective feedback per AGENTS.md
      try {
        output = await callModel(
          "Your previous output was invalid. Return strictly valid JSON matching the schema."
        );
      } catch {
        needsReview = true;
      }
    }

    if (output) {
      publicAnalysis = {
        title: output.title,
        category: output.category,
        color: output.color,
        brand: output.brand,
        distinguishingFeatures: output.distinguishingFeatures,
        condition: output.condition,
        isSensitive: output.isSensitive,
        sensitiveReason: output.sensitiveReason,
      };
      hiddenDetailsList = item.type === "found" ? output.hiddenDetails : [];

      if (imageSha256) {
        await deps.imageCache.set(imageSha256, publicAnalysis);
      }
    }
  }

  let embedding: number[] | null = null;
  if (publicAnalysis) {
    try {
      const vec = await deps.llm.embed(buildEmbeddingText(item, publicAnalysis));
      if (vec.length === EMBEDDING_DIMENSIONS) {
        embedding = vec;
      } else {
        needsReview = true;
      }
    } catch {
      needsReview = true;
    }
  }

  if (publicAnalysis) {
    await deps.itemRepo.updateIntakeResult(item.id, {
      status: "reported",
      title: publicAnalysis.title,
      category: publicAnalysis.category,
      color: publicAnalysis.color,
      brand: publicAnalysis.brand,
      distinguishingFeatures: publicAnalysis.distinguishingFeatures,
      condition: publicAnalysis.condition,
      hiddenDetails: toHiddenDetailsRecord(hiddenDetailsList),
      isSensitive: publicAnalysis.isSensitive,
      sensitiveReason: publicAnalysis.sensitiveReason,
      needsReview,
      embedding,
    });
  } else {
    // Model failed twice: keep user's report saved, transition to reported, flag for manual review
    await deps.itemRepo.updateIntakeResult(item.id, {
      status: "reported",
      needsReview: true,
    });
  }

  // Never log secrets, image bytes, or hiddenDetails in agent_logs
  await deps.agentLogs.create({
    agentName: "intake",
    itemOrMatchId: item.id,
    inputSummary: {
      type: item.type,
      hasPhoto: Boolean(item.photoRef),
      cachedHit,
    },
    outputSummary: {
      category: publicAnalysis?.category ?? null,
      isSensitive: publicAnalysis?.isSensitive ?? false,
      needsReview,
      hasEmbedding: embedding !== null,
    },
    durationMs: Date.now() - start,
  });

  return { ok: !needsReview, cached: cachedHit, needsReview };
}

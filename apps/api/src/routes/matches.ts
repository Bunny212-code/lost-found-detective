import { Router } from "express";
import { z } from "zod";
import {
  isAllowedMatchTransition,
  isAllowedTransition,
  SubmitVerificationRequestSchema,
} from "@lost-found/shared";
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from "../agents/verificationAgent.js";
import type { AppEnv } from "../config/env.js";
import type { LLMClient } from "../llm/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import type {
  AgentLogRepository,
  ItemRepository,
  MatchRepository,
  NotificationRepository,
  VerificationRepository,
} from "../services/index.js";

export interface MatchesRouterDeps {
  env: AppEnv;
  llm: LLMClient;
  itemRepo: ItemRepository;
  matchRepo: MatchRepository;
  verificationRepo: VerificationRepository;
  notifications: NotificationRepository;
  agentLogs: AgentLogRepository;
}

export function createMatchesRouter(deps: MatchesRouterDeps): Router {
  const router = Router();

  async function loadMatchWithItems(rawId: string) {
    const idParam = z.string().uuid().safeParse(rawId);
    if (!idParam.success) {
      return { ok: false as const, errorStatus: 400 as const, error: "Invalid match id" };
    }
    const match = await deps.matchRepo.findById(idParam.data);
    if (!match) {
      return { ok: false as const, errorStatus: 404 as const, error: "Match not found" };
    }
    const [lostItem, foundItem] = await Promise.all([
      deps.itemRepo.findById(match.lostItemId),
      deps.itemRepo.findById(match.foundItemId),
    ]);
    if (!lostItem || !foundItem) {
      return { ok: false as const, errorStatus: 404 as const, error: "Associated items not found" };
    }
    return { ok: true as const, match, lostItem, foundItem };
  }

  router.get("/", requireAuth(deps.env), async (req, res) => {
    const rawMatches =
      req.user!.role === "staff"
        ? await deps.matchRepo.listAll()
        : await deps.matchRepo.listForReporter(req.user!.id);

    const enriched = await Promise.all(
      rawMatches.map(async (m) => {
        const [lostItem, foundItem, verification] = await Promise.all([
          deps.itemRepo.findById(m.lostItemId),
          deps.itemRepo.findById(m.foundItemId),
          deps.verificationRepo.findByMatchId(m.id),
        ]);

        if (
          req.user!.role !== "staff" &&
          lostItem?.reporterId !== req.user!.id &&
          foundItem?.reporterId !== req.user!.id
        ) {
          return null;
        }

        return {
          id: m.id,
          lostItemId: m.lostItemId,
          foundItemId: m.foundItemId,
          lostTitle: lostItem?.title ?? "Lost item",
          foundTitle: foundItem?.title ?? "Found item",
          score: m.score,
          reasoning: m.reasoning,
          matchedSignals: m.matchedSignals,
          status: m.status,
          attempts: verification?.attempts ?? 0,
          maxAttempts: deps.env.MAX_VERIFICATION_ATTEMPTS,
          locked: verification?.locked ?? false,
          passed: verification?.passed ?? false,
          createdAt: m.createdAt.toISOString(),
        };
      })
    );

    res.json({ matches: enriched.filter((m) => m !== null) });
  });

  router.get("/:id/questions", requireAuth(deps.env), async (req, res) => {
    const loaded = await loadMatchWithItems(String(req.params.id ?? ""));
    if (!loaded.ok) {
      res.status(loaded.errorStatus).json({ error: loaded.error });
      return;
    }
    const { match, lostItem, foundItem } = loaded;

    if (lostItem.reporterId !== req.user!.id) {
      res
        .status(403)
        .json({ error: "Only the lost item's owner may request verification questions" });
      return;
    }

    let verification = await deps.verificationRepo.findByMatchId(match.id);
    if (!verification) {
      if (!isAllowedMatchTransition(match.status, "verifying")) {
        res.status(409).json({
          error: `Cannot start verification from match status '${match.status}'`,
        });
        return;
      }

      const start = Date.now();
      const generated = await generateVerificationQuestions(
        deps.llm,
        lostItem,
        foundItem,
        deps.agentLogs,
        match.id
      );
      if (!generated.ok) {
        res.status(502).json({
          error: "Verification question generation failed. Please try again.",
        });
        return;
      }

      verification = await deps.verificationRepo.create({
        matchId: match.id,
        questions: generated.data.questions,
      });

      await deps.matchRepo.updateStatus(match.id, "verifying");
      if (isAllowedTransition(lostItem.status, "verifying")) {
        await deps.itemRepo.updateStatus(lostItem.id, "verifying");
      }
      if (isAllowedTransition(foundItem.status, "verifying")) {
        await deps.itemRepo.updateStatus(foundItem.id, "verifying");
      }

      await deps.agentLogs.create({
        agentName: "verification",
        itemOrMatchId: match.id,
        inputSummary: { action: "generate_questions" },
        outputSummary: { questionCount: generated.data.questions.length },
        durationMs: Date.now() - start,
      });
    }

    res.json({
      verificationId: verification.id,
      matchId: match.id,
      attempts: verification.attempts,
      maxAttempts: deps.env.MAX_VERIFICATION_ATTEMPTS,
      locked: verification.locked,
      passed: verification.passed,
      questions: verification.questions,
    });
  });

  router.post("/:id/verify", requireAuth(deps.env), async (req, res) => {
    const bodyParsed = SubmitVerificationRequestSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({ error: "Validation failed", details: bodyParsed.error.flatten() });
      return;
    }

    const loaded = await loadMatchWithItems(String(req.params.id ?? ""));
    if (!loaded.ok) {
      res.status(loaded.errorStatus).json({ error: loaded.error });
      return;
    }
    const { match, lostItem, foundItem } = loaded;

    if (lostItem.reporterId !== req.user!.id) {
      res.status(403).json({ error: "Only the lost item's owner may submit verification answers" });
      return;
    }

    const verification = await deps.verificationRepo.findByMatchId(match.id);
    if (!verification) {
      res.status(409).json({ error: "Verification questions must be generated first" });
      return;
    }

    if (verification.locked || verification.attempts >= deps.env.MAX_VERIFICATION_ATTEMPTS) {
      res.status(423).json({ error: "Verification is locked after maximum failed attempts" });
      return;
    }

    if (verification.passed) {
      res.status(409).json({ error: "Verification has already passed" });
      return;
    }

    const start = Date.now();
    const evalResult = await evaluateVerificationAnswers(
      deps.llm,
      verification.questions,
      bodyParsed.data.answers,
      foundItem,
      deps.agentLogs,
      match.id
    );
    if (!evalResult.ok) {
      res.status(502).json({
        error: "Verification grading failed. Please try again.",
      });
      return;
    }
    const evaluation = evalResult.data;

    const nextAttempts = verification.attempts + 1;
    const shouldLock = !evaluation.passed && nextAttempts >= deps.env.MAX_VERIFICATION_ATTEMPTS;

    const updated = await deps.verificationRepo.recordAttempt(verification.id, {
      answers: bodyParsed.data.answers,
      gradeScore: evaluation.score,
      gradeReasoning: evaluation.reasoning,
      attempts: nextAttempts,
      passed: evaluation.passed,
      locked: shouldLock,
    });

    if (evaluation.passed) {
      if (isAllowedMatchTransition(match.status, "verified")) {
        await deps.matchRepo.updateStatus(match.id, "verified");
      }
      if (isAllowedTransition(lostItem.status, "verified")) {
        await deps.itemRepo.updateStatus(lostItem.id, "verified");
      }
      if (isAllowedTransition(foundItem.status, "verified")) {
        await deps.itemRepo.updateStatus(foundItem.id, "verified");
      }

      const pickupInfo = foundItem.custodyLocation
        ? `Custody location: ${foundItem.custodyLocation}.`
        : "Please coordinate pickup with campus lost & found staff.";

      await Promise.all([
        deps.notifications.create({
          recipientUserId: lostItem.reporterId,
          matchId: match.id,
          subject: `Ownership verified for "${lostItem.title}"`,
          body: `Your ownership has been verified! ${pickupInfo}`,
        }),
        deps.notifications.create({
          recipientUserId: foundItem.reporterId,
          matchId: match.id,
          subject: `Owner verified for "${foundItem.title}"`,
          body: `The rightful owner of the item you found has been verified and notified for pickup.`,
        }),
      ]);
    } else if (shouldLock) {
      if (isAllowedMatchTransition(match.status, "rejected")) {
        await deps.matchRepo.updateStatus(match.id, "rejected");
      }
    }

    // Check risk flag: user with >= 2 failed/locked claims across verifications
    const allVerifications = await deps.verificationRepo.listAll();
    const allMatches = await deps.matchRepo.listAll();
    const userMatchIds = new Set(
      allMatches.filter((m) => m.lostItemId === lostItem.id).map((m) => m.id)
    );
    const failedCount = allVerifications.filter(
      (v) => userMatchIds.has(v.matchId) && !v.passed && v.attempts >= 2
    ).length;
    const riskFlag = shouldLock || failedCount >= 2;

    await deps.agentLogs.create({
      agentName: "verification",
      itemOrMatchId: match.id,
      inputSummary: { action: "evaluate_answers", attempt: nextAttempts },
      outputSummary: {
        passed: evaluation.passed,
        score: evaluation.score,
        locked: shouldLock,
        riskFlag,
      },
      durationMs: Date.now() - start,
    });

    res.json({
      verificationId: updated.id,
      matchId: match.id,
      passed: updated.passed,
      locked: updated.locked,
      attempts: updated.attempts,
      remainingAttempts: Math.max(0, deps.env.MAX_VERIFICATION_ATTEMPTS - updated.attempts),
      score: updated.gradeScore,
      reasoning: updated.gradeReasoning,
      riskFlag,
    });
  });

  router.post(
    "/:id/mark-returned",
    requireAuth(deps.env),
    requireRole("staff"),
    async (req, res) => {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        res.status(400).json({ error: "Invalid match id" });
        return;
      }

      const match = await deps.matchRepo.findById(idParam.data);
      if (!match) {
        res.status(404).json({ error: "Match not found" });
        return;
      }

      if (!isAllowedMatchTransition(match.status, "returned")) {
        res.status(409).json({
          error: `Cannot mark returned from match status '${match.status}'`,
        });
        return;
      }

      const [lostItem, foundItem] = await Promise.all([
        deps.itemRepo.findById(match.lostItemId),
        deps.itemRepo.findById(match.foundItemId),
      ]);

      await deps.matchRepo.updateStatus(match.id, "returned");
      if (lostItem && isAllowedTransition(lostItem.status, "returned")) {
        await deps.itemRepo.updateStatus(lostItem.id, "returned");
      }
      if (foundItem && isAllowedTransition(foundItem.status, "returned")) {
        await deps.itemRepo.updateStatus(foundItem.id, "returned");
      }

      res.json({ ok: true, matchId: match.id, status: "returned" });
    }
  );

  return router;
}

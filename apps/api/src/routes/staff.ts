import { Router } from "express";
import type { AppEnv } from "../config/env.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import type {
  AgentLogRepository,
  ItemRepository,
  MatchRepository,
  VerificationRepository,
} from "../services/index.js";

export interface StaffRouterDeps {
  env: AppEnv;
  itemRepo: ItemRepository;
  matchRepo: MatchRepository;
  verificationRepo: VerificationRepository;
  agentLogs: AgentLogRepository;
}

export function createStaffRouter(deps: StaffRouterDeps): Router {
  const router = Router();

  router.get("/overview", requireAuth(deps.env), requireRole("staff"), async (_req, res) => {
    const [allMatches, allVerifications, logs, reviewItems] = await Promise.all([
      deps.matchRepo.listAll(),
      deps.verificationRepo.listAll(),
      deps.agentLogs.listRecent(50),
      deps.itemRepo.list({ page: 1, limit: 50 }),
    ]);

    const verifByMatch = new Map(allVerifications.map((v) => [v.matchId, v]));

    const matches = await Promise.all(
      allMatches.map(async (m) => {
        const [lostItem, foundItem] = await Promise.all([
          deps.itemRepo.findById(m.lostItemId),
          deps.itemRepo.findById(m.foundItemId),
        ]);
        const v = verifByMatch.get(m.id);
        return {
          id: m.id,
          lostItemId: m.lostItemId,
          foundItemId: m.foundItemId,
          lostTitle: lostItem?.title ?? "Lost item",
          foundTitle: foundItem?.title ?? "Found item",
          score: m.score,
          reasoning: m.reasoning,
          status: m.status,
          attempts: v?.attempts ?? 0,
          locked: v?.locked ?? false,
          passed: v?.passed ?? false,
          flagged: Boolean(v?.locked || m.status === "review"),
          createdAt: m.createdAt.toISOString(),
        };
      })
    );

    const flaggedItems = reviewItems.items
      .filter((i) => i.needsReview)
      .map((i) => ({
        id: i.id,
        type: i.type,
        title: i.title,
        status: i.status,
        needsReview: i.needsReview,
      }));

    res.json({
      matches,
      flaggedItems,
      agentLogs: logs.map((l) => ({
        id: l.id,
        agentName: l.agentName,
        itemOrMatchId: l.itemOrMatchId,
        inputSummary: l.inputSummary,
        outputSummary: l.outputSummary,
        durationMs: l.durationMs,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  });

  return router;
}

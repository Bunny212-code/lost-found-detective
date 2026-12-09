import { Router } from "express";
import { HealthResponseSchema } from "@lost-found/shared";

export interface HealthRouterDeps {
  checkDbHealth: () => Promise<boolean>;
  version: string;
}

export function createHealthRouter(deps: HealthRouterDeps): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    const dbOk = await deps.checkDbHealth();
    const payload = HealthResponseSchema.parse({
      status: dbOk ? "ok" : "degraded",
      uptime: Math.floor(process.uptime()),
      db: dbOk ? "ok" : "down",
      version: deps.version,
    });
    res.status(dbOk ? 200 : 503).json(payload);
  });

  return router;
}

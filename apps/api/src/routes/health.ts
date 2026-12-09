import { Router } from "express";
import { HealthResponseSchema } from "@lost-found/shared";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  const payload = HealthResponseSchema.parse({
    status: "ok",
    service: "lost-and-found-api",
    timestamp: new Date().toISOString(),
  });
  res.json(payload);
});

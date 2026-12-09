import { Router } from "express";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import type { NotificationRepository } from "../services/notificationService.js";

export function createNotificationsRouter(
  notifications: NotificationRepository,
  env: AppEnv
): Router {
  const router = Router();

  router.get("/", requireAuth(env), async (req, res) => {
    const list = await notifications.listForUser(req.user!.id);
    res.json({
      notifications: list.map((n) => ({
        id: n.id,
        matchId: n.matchId,
        subject: n.subject,
        body: n.body,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  });

  router.patch("/:id/read", requireAuth(env), async (req, res) => {
    const idParam = z.string().uuid().safeParse(req.params.id);
    if (!idParam.success) {
      res.status(400).json({ error: "Invalid notification id" });
      return;
    }

    const updated = await notifications.markRead(idParam.data, req.user!.id);
    if (!updated) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    res.json({
      id: updated.id,
      read: updated.read,
    });
  });

  return router;
}

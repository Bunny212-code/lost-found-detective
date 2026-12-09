import { Router } from "express";
import rateLimit from "express-rate-limit";
import { LoginRequestSchema, RegisterRequestSchema } from "@lost-found/shared";
import type { AppEnv } from "../config/env.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  AuthError,
  loginUser,
  registerUser,
  type UserRepository,
} from "../services/authService.js";

export interface AuthRouterDeps {
  userRepo: UserRepository;
  env: AppEnv;
}

export function createAuthRouter({ userRepo, env }: AuthRouterDeps): Router {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === "test" ? 100 : 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts. Please try again later." },
  });

  router.post("/register", async (req, res) => {
    const parsed = RegisterRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      return;
    }

    try {
      const result = await registerUser(userRepo, parsed.data, env);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  router.post("/login", loginLimiter, async (req, res) => {
    const parsed = LoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      return;
    }

    try {
      const result = await loginUser(userRepo, parsed.data, env);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  router.get("/me", requireAuth(env), async (req, res) => {
    const user = await userRepo.findById(req.user!.id);
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    });
  });

  router.get("/staff-check", requireAuth(env), requireRole("staff"), (_req, res) => {
    res.json({ ok: true, role: "staff" });
  });

  return router;
}

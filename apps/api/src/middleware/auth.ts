import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { UserRoleSchema, type UserRole } from "@lost-found/shared";
import type { AppEnv } from "../config/env.js";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function requireAuth(env: Pick<AppEnv, "JWT_SECRET">) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or invalid authorization header" });
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
      const role = UserRoleSchema.parse(payload["role"]);
      const sub = typeof payload.sub === "string" ? payload.sub : "";
      const email = typeof payload["email"] === "string" ? payload["email"] : "";
      if (!sub || !email) {
        res.status(401).json({ error: "Invalid token payload" });
        return;
      }
      req.user = { id: sub, role, email };
      next();
    } catch {
      res.status(401).json({ error: "Invalid or expired token" });
    }
  };
}

export function optionalAuth(env: Pick<AppEnv, "JWT_SECRET">) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      next();
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
      const role = UserRoleSchema.parse(payload["role"]);
      const sub = typeof payload.sub === "string" ? payload.sub : "";
      const email = typeof payload["email"] === "string" ? payload["email"] : "";
      if (sub && email) {
        req.user = { id: sub, role, email };
      }
    } catch {
      // Ignore invalid/expired token on optional auth routes
    }
    next();
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: "Forbidden: insufficient role permissions" });
      return;
    }
    next();
  };
}

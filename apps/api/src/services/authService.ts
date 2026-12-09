import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import {
  AuthResponseSchema,
  type AuthResponse,
  type AuthUser,
  type LoginRequest,
  type RegisterRequest,
  type UserRole,
} from "@lost-found/shared";
import type { AppEnv } from "../config/env.js";
import { users, type DbClient } from "../db/index.js";

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(input: {
    email: string;
    passwordHash: string;
    name: string;
    role: UserRole;
  }): Promise<UserRecord>;
}

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: DbClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const rows = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async create(input: {
    email: string;
    passwordHash: string;
    name: string;
    role: UserRole;
  }): Promise<UserRecord> {
    const [created] = await this.db
      .insert(users)
      .values({
        email: input.email.toLowerCase(),
        passwordHash: input.passwordHash,
        name: input.name,
        role: input.role,
      })
      .returning();
    if (!created) {
      throw new Error("Failed to insert user");
    }
    return created;
  }
}

export class InMemoryUserRepository implements UserRepository {
  private readonly store = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.toLowerCase();
    for (const user of this.store.values()) {
      if (user.email === normalized) return user;
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.store.get(id) ?? null;
  }

  async create(input: {
    email: string;
    passwordHash: string;
    name: string;
    role: UserRole;
  }): Promise<UserRecord> {
    const normalized = input.email.toLowerCase();
    if (await this.findByEmail(normalized)) {
      throw new Error("Duplicate email");
    }
    const record: UserRecord = {
      id: crypto.randomUUID(),
      email: normalized,
      passwordHash: input.passwordHash,
      name: input.name,
      role: input.role,
      createdAt: new Date(),
    };
    this.store.set(record.id, record);
    return record;
  }

  count(): number {
    return this.store.size;
  }
}

function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

function signToken(user: UserRecord, env: AppEnv): string {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export async function registerUser(
  repo: UserRepository,
  input: RegisterRequest,
  env: AppEnv
): Promise<AuthResponse> {
  const existing = await repo.findByEmail(input.email);
  if (existing) {
    throw new AuthError(409, "An account with this email already exists");
  }
  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await repo.create({
    email: input.email,
    passwordHash,
    name: input.name,
    role: input.role,
  });
  return AuthResponseSchema.parse({
    token: signToken(created, env),
    user: toAuthUser(created),
  });
}

export async function loginUser(
  repo: UserRepository,
  input: LoginRequest,
  env: AppEnv
): Promise<AuthResponse> {
  const user = await repo.findByEmail(input.email);
  if (!user) {
    throw new AuthError(401, "Invalid email or password");
  }
  const ok = await bcrypt.compare(input.password, user.passwordHash);
  if (!ok) {
    throw new AuthError(401, "Invalid email or password");
  }
  return AuthResponseSchema.parse({
    token: signToken(user, env),
    user: toAuthUser(user),
  });
}

/**
 * Idempotently seeds the single staff account from env vars without logging any credentials.
 */
export async function seedStaffAccount(
  repo: UserRepository,
  env: Pick<AppEnv, "STAFF_EMAIL" | "STAFF_PASSWORD">
): Promise<void> {
  if (!env.STAFF_EMAIL || !env.STAFF_PASSWORD) {
    return;
  }
  const existing = await repo.findByEmail(env.STAFF_EMAIL);
  if (existing) {
    return;
  }
  const passwordHash = await bcrypt.hash(env.STAFF_PASSWORD, 10);
  await repo.create({
    email: env.STAFF_EMAIL,
    passwordHash,
    name: "Staff Moderator",
    role: "staff",
  });
}

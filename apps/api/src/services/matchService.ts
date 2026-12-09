import crypto from "node:crypto";
import { and, desc, eq, or } from "drizzle-orm";
import type { MatchStatus } from "@lost-found/shared";
import { items, matches, type DbClient } from "../db/index.js";

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  score: number;
  reasoning: string;
  matchedSignals: Record<string, unknown>;
  status: MatchStatus;
  createdAt: Date;
}

export interface CreateMatchInput {
  lostItemId: string;
  foundItemId: string;
  score: number;
  reasoning: string;
  matchedSignals: Record<string, unknown>;
  status: MatchStatus;
}

export interface MatchRepository {
  createIfNotExists(input: CreateMatchInput): Promise<MatchRecord | null>;
  findById(id: string): Promise<MatchRecord | null>;
  listAll(): Promise<MatchRecord[]>;
  listForReporter(userId: string): Promise<MatchRecord[]>;
  updateStatus(id: string, status: MatchStatus): Promise<MatchRecord>;
}

export class DrizzleMatchRepository implements MatchRepository {
  constructor(private readonly db: DbClient) {}

  async createIfNotExists(input: CreateMatchInput): Promise<MatchRecord | null> {
    const [created] = await this.db
      .insert(matches)
      .values({
        lostItemId: input.lostItemId,
        foundItemId: input.foundItemId,
        score: Math.round(input.score),
        reasoning: input.reasoning,
        matchedSignals: input.matchedSignals,
        status: input.status,
      })
      .onConflictDoNothing({ target: [matches.lostItemId, matches.foundItemId] })
      .returning();

    return created ?? null;
  }

  async findById(id: string): Promise<MatchRecord | null> {
    const rows = await this.db.select().from(matches).where(eq(matches.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async listAll(): Promise<MatchRecord[]> {
    return this.db.select().from(matches).orderBy(desc(matches.createdAt));
  }

  async listForReporter(userId: string): Promise<MatchRecord[]> {
    const userItems = await this.db
      .select({ id: items.id })
      .from(items)
      .where(eq(items.reporterId, userId));
    const itemIds = new Set(userItems.map((r) => r.id));
    if (itemIds.size === 0) return [];

    const all = await this.db.select().from(matches).orderBy(desc(matches.createdAt));
    return all.filter((m) => itemIds.has(m.lostItemId) || itemIds.has(m.foundItemId));
  }

  async updateStatus(id: string, status: MatchStatus): Promise<MatchRecord> {
    const [updated] = await this.db
      .update(matches)
      .set({ status })
      .where(eq(matches.id, id))
      .returning();
    if (!updated) throw new Error(`Match ${id} not found`);
    return updated;
  }
}

export class InMemoryMatchRepository implements MatchRepository {
  private readonly store = new Map<string, MatchRecord>();

  async createIfNotExists(input: CreateMatchInput): Promise<MatchRecord | null> {
    for (const existing of this.store.values()) {
      if (existing.lostItemId === input.lostItemId && existing.foundItemId === input.foundItemId) {
        return null;
      }
    }
    const record: MatchRecord = {
      id: crypto.randomUUID(),
      lostItemId: input.lostItemId,
      foundItemId: input.foundItemId,
      score: Math.round(input.score),
      reasoning: input.reasoning,
      matchedSignals: input.matchedSignals,
      status: input.status,
      createdAt: new Date(),
    };
    this.store.set(record.id, record);
    return record;
  }

  async findById(id: string): Promise<MatchRecord | null> {
    return this.store.get(id) ?? null;
  }

  async listAll(): Promise<MatchRecord[]> {
    return Array.from(this.store.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  async listForReporter(_userId: string): Promise<MatchRecord[]> {
    return this.listAll();
  }

  async updateStatus(id: string, status: MatchStatus): Promise<MatchRecord> {
    const existing = this.store.get(id);
    if (!existing) throw new Error(`Match ${id} not found`);
    existing.status = status;
    return existing;
  }
}

export function unusedDrizzleHelperCheck() {
  return { and, or };
}

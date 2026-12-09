import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { verifications, type DbClient } from "../db/index.js";

export interface VerificationRecord {
  id: string;
  matchId: string;
  questions: Array<{ id: string; question: string }>;
  answers: Array<{ id: string; answer: string }> | null;
  gradeScore: number | null;
  gradeReasoning: string | null;
  attempts: number;
  passed: boolean;
  locked: boolean;
}

export interface VerificationRepository {
  findByMatchId(matchId: string): Promise<VerificationRecord | null>;
  create(input: {
    matchId: string;
    questions: Array<{ id: string; question: string }>;
  }): Promise<VerificationRecord>;
  recordAttempt(
    id: string,
    data: {
      answers: Array<{ id: string; answer: string }>;
      gradeScore: number;
      gradeReasoning: string;
      attempts: number;
      passed: boolean;
      locked: boolean;
    }
  ): Promise<VerificationRecord>;
  listAll(): Promise<VerificationRecord[]>;
}

export class DrizzleVerificationRepository implements VerificationRepository {
  constructor(private readonly db: DbClient) {}

  async findByMatchId(matchId: string): Promise<VerificationRecord | null> {
    const rows = await this.db
      .select()
      .from(verifications)
      .where(eq(verifications.matchId, matchId))
      .limit(1);
    return rows[0] ?? null;
  }

  async create(input: {
    matchId: string;
    questions: Array<{ id: string; question: string }>;
  }): Promise<VerificationRecord> {
    const [created] = await this.db
      .insert(verifications)
      .values({
        matchId: input.matchId,
        questions: input.questions,
      })
      .returning();
    if (!created) throw new Error("Failed to insert verification");
    return created;
  }

  async recordAttempt(
    id: string,
    data: {
      answers: Array<{ id: string; answer: string }>;
      gradeScore: number;
      gradeReasoning: string;
      attempts: number;
      passed: boolean;
      locked: boolean;
    }
  ): Promise<VerificationRecord> {
    const [updated] = await this.db
      .update(verifications)
      .set({
        answers: data.answers,
        gradeScore: Math.round(data.gradeScore),
        gradeReasoning: data.gradeReasoning,
        attempts: data.attempts,
        passed: data.passed,
        locked: data.locked,
      })
      .where(eq(verifications.id, id))
      .returning();
    if (!updated) throw new Error(`Verification ${id} not found`);
    return updated;
  }

  async listAll(): Promise<VerificationRecord[]> {
    return this.db.select().from(verifications);
  }
}

export class InMemoryVerificationRepository implements VerificationRepository {
  private readonly store = new Map<string, VerificationRecord>();

  async findByMatchId(matchId: string): Promise<VerificationRecord | null> {
    for (const v of this.store.values()) {
      if (v.matchId === matchId) return v;
    }
    return null;
  }

  async create(input: {
    matchId: string;
    questions: Array<{ id: string; question: string }>;
  }): Promise<VerificationRecord> {
    const record: VerificationRecord = {
      id: crypto.randomUUID(),
      matchId: input.matchId,
      questions: input.questions,
      answers: null,
      gradeScore: null,
      gradeReasoning: null,
      attempts: 0,
      passed: false,
      locked: false,
    };
    this.store.set(record.id, record);
    return record;
  }

  async recordAttempt(
    id: string,
    data: {
      answers: Array<{ id: string; answer: string }>;
      gradeScore: number;
      gradeReasoning: string;
      attempts: number;
      passed: boolean;
      locked: boolean;
    }
  ): Promise<VerificationRecord> {
    const existing = this.store.get(id);
    if (!existing) throw new Error(`Verification ${id} not found`);
    const updated: VerificationRecord = {
      ...existing,
      answers: data.answers,
      gradeScore: Math.round(data.gradeScore),
      gradeReasoning: data.gradeReasoning,
      attempts: data.attempts,
      passed: data.passed,
      locked: data.locked,
    };
    this.store.set(id, updated);
    return updated;
  }

  async listAll(): Promise<VerificationRecord[]> {
    return Array.from(this.store.values());
  }
}

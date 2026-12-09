import crypto from "node:crypto";
import { desc } from "drizzle-orm";
import { agentLogs, type DbClient } from "../db/index.js";

export interface AgentLogEntry {
  id: string;
  agentName: string;
  itemOrMatchId: string;
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  durationMs: number;
  createdAt: Date;
}

export interface CreateAgentLogInput {
  agentName: string;
  itemOrMatchId: string;
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  durationMs: number;
}

export interface AgentLogRepository {
  create(input: CreateAgentLogInput): Promise<AgentLogEntry>;
  listRecent(limit?: number): Promise<AgentLogEntry[]>;
}

export class DrizzleAgentLogRepository implements AgentLogRepository {
  constructor(private readonly db: DbClient) {}

  async create(input: CreateAgentLogInput): Promise<AgentLogEntry> {
    const [created] = await this.db
      .insert(agentLogs)
      .values({
        agentName: input.agentName,
        itemOrMatchId: input.itemOrMatchId,
        inputSummary: input.inputSummary,
        outputSummary: input.outputSummary,
        durationMs: input.durationMs,
      })
      .returning();
    if (!created) throw new Error("Failed to insert agent log");
    return created;
  }

  async listRecent(limit = 50): Promise<AgentLogEntry[]> {
    return this.db.select().from(agentLogs).orderBy(desc(agentLogs.createdAt)).limit(limit);
  }
}

export class InMemoryAgentLogRepository implements AgentLogRepository {
  private readonly logs: AgentLogEntry[] = [];

  async create(input: CreateAgentLogInput): Promise<AgentLogEntry> {
    const entry: AgentLogEntry = {
      id: crypto.randomUUID(),
      agentName: input.agentName,
      itemOrMatchId: input.itemOrMatchId,
      inputSummary: input.inputSummary,
      outputSummary: input.outputSummary,
      durationMs: input.durationMs,
      createdAt: new Date(),
    };
    this.logs.unshift(entry);
    return entry;
  }

  async listRecent(limit = 50): Promise<AgentLogEntry[]> {
    return this.logs.slice(0, limit);
  }
}

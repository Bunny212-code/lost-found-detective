import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { notifications, type DbClient } from "../db/index.js";

export interface NotificationRecord {
  id: string;
  recipientUserId: string;
  subject: string;
  body: string;
  read: boolean;
  matchId: string | null;
  createdAt: Date;
}

export interface CreateNotificationInput {
  recipientUserId: string;
  subject: string;
  body: string;
  matchId?: string | null;
}

export interface NotificationRepository {
  create(input: CreateNotificationInput): Promise<NotificationRecord>;
  listForUser(userId: string): Promise<NotificationRecord[]>;
  markRead(id: string, userId: string): Promise<NotificationRecord | null>;
}

export class DrizzleNotificationRepository implements NotificationRepository {
  constructor(private readonly db: DbClient) {}

  async create(input: CreateNotificationInput): Promise<NotificationRecord> {
    const [created] = await this.db
      .insert(notifications)
      .values({
        recipientUserId: input.recipientUserId,
        subject: input.subject,
        body: input.body,
        matchId: input.matchId ?? null,
      })
      .returning();
    if (!created) throw new Error("Failed to create notification");
    return created;
  }

  async listForUser(userId: string): Promise<NotificationRecord[]> {
    return this.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientUserId, userId))
      .orderBy(desc(notifications.createdAt));
  }

  async markRead(id: string, userId: string): Promise<NotificationRecord | null> {
    const [updated] = await this.db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.recipientUserId, userId)))
      .returning();
    return updated ?? null;
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private readonly store = new Map<string, NotificationRecord>();

  async create(input: CreateNotificationInput): Promise<NotificationRecord> {
    const record: NotificationRecord = {
      id: crypto.randomUUID(),
      recipientUserId: input.recipientUserId,
      subject: input.subject,
      body: input.body,
      read: false,
      matchId: input.matchId ?? null,
      createdAt: new Date(),
    };
    this.store.set(record.id, record);
    return record;
  }

  async listForUser(userId: string): Promise<NotificationRecord[]> {
    return Array.from(this.store.values())
      .filter((n) => n.recipientUserId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async markRead(id: string, userId: string): Promise<NotificationRecord | null> {
    const found = this.store.get(id);
    if (!found || found.recipientUserId !== userId) return null;
    found.read = true;
    return found;
  }
}

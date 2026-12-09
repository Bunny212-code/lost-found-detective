import crypto from "node:crypto";
import { and, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import {
  PrivateItemSchema,
  PublicItemSchema,
  SENSITIVE_PHOTO_PLACEHOLDER,
  type ItemStatus,
  type ItemType,
  type PrivateItem,
  type PublicItem,
} from "@lost-found/shared";
import { items, type DbClient } from "../db/index.js";
import type { StorageService } from "./storage.js";

export interface ItemRecord {
  id: string;
  type: ItemType;
  status: ItemStatus;
  reporterId: string;
  title: string;
  description: string;
  photoRef: string | null;
  category: string | null;
  color: string | null;
  brand: string | null;
  distinguishingFeatures: string[] | null;
  condition: string | null;
  hiddenDetails: Record<string, string> | null;
  isSensitive: boolean;
  sensitiveReason: string | null;
  needsReview: boolean;
  locationText: string;
  latitude: number | null;
  longitude: number | null;
  eventTime: Date;
  custodyLocation: string | null;
  embedding?: number[] | null;
  createdAt: Date;
}

export interface CreateItemInput {
  type: ItemType;
  status?: ItemStatus;
  reporterId: string;
  title: string;
  description: string;
  photoRef: string | null;
  category: string | null;
  locationText: string;
  latitude: number | null;
  longitude: number | null;
  eventTime: Date;
  custodyLocation: string | null;
}

export interface UpdateIntakeInput {
  status: ItemStatus;
  title?: string;
  category?: string;
  color?: string;
  brand?: string | null;
  distinguishingFeatures?: string[];
  condition?: string;
  hiddenDetails?: Record<string, string> | null;
  isSensitive?: boolean;
  sensitiveReason?: string | null;
  needsReview: boolean;
  embedding?: number[] | null;
}

export interface ListItemsFilter {
  type?: ItemType;
  status?: ItemStatus;
  reporterId?: string;
  page: number;
  limit: number;
}

export interface ItemRepository {
  create(input: CreateItemInput): Promise<ItemRecord>;
  findById(id: string): Promise<ItemRecord | null>;
  list(filter: ListItemsFilter): Promise<{ items: ItemRecord[]; total: number }>;
  updateIntakeResult(id: string, data: UpdateIntakeInput): Promise<ItemRecord>;
  updateStatus(id: string, status: ItemStatus): Promise<ItemRecord>;
  findMatchCandidates(source: ItemRecord, limit?: number): Promise<ItemRecord[]>;
}

export class DrizzleItemRepository implements ItemRepository {
  constructor(private readonly db: DbClient) {}

  async create(input: CreateItemInput): Promise<ItemRecord> {
    const [created] = await this.db
      .insert(items)
      .values({
        type: input.type,
        status: input.status ?? "analysing",
        reporterId: input.reporterId,
        title: input.title,
        description: input.description,
        photoRef: input.photoRef,
        category: input.category,
        locationText: input.locationText,
        latitude: input.latitude,
        longitude: input.longitude,
        eventTime: input.eventTime,
        custodyLocation: input.custodyLocation,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to insert item");
    }
    return created;
  }

  async findById(id: string): Promise<ItemRecord | null> {
    const rows = await this.db.select().from(items).where(eq(items.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async list(filter: ListItemsFilter): Promise<{ items: ItemRecord[]; total: number }> {
    const conditions = [];
    if (filter.type) conditions.push(eq(items.type, filter.type));
    if (filter.status) conditions.push(eq(items.status, filter.status));
    if (filter.reporterId) conditions.push(eq(items.reporterId, filter.reporterId));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (filter.page - 1) * filter.limit;

    const [rows, countRows] = await Promise.all([
      this.db
        .select()
        .from(items)
        .where(whereClause)
        .orderBy(desc(items.createdAt))
        .limit(filter.limit)
        .offset(offset),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(items)
        .where(whereClause),
    ]);

    return {
      items: rows,
      total: Number(countRows[0]?.count ?? 0),
    };
  }

  async updateIntakeResult(id: string, data: UpdateIntakeInput): Promise<ItemRecord> {
    const [updated] = await this.db
      .update(items)
      .set({
        status: data.status,
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.color !== undefined ? { color: data.color } : {}),
        ...(data.brand !== undefined ? { brand: data.brand } : {}),
        ...(data.distinguishingFeatures !== undefined
          ? { distinguishingFeatures: data.distinguishingFeatures }
          : {}),
        ...(data.condition !== undefined ? { condition: data.condition } : {}),
        ...(data.hiddenDetails !== undefined ? { hiddenDetails: data.hiddenDetails } : {}),
        ...(data.isSensitive !== undefined ? { isSensitive: data.isSensitive } : {}),
        ...(data.sensitiveReason !== undefined ? { sensitiveReason: data.sensitiveReason } : {}),
        needsReview: data.needsReview,
        ...(data.embedding !== undefined ? { embedding: data.embedding } : {}),
      })
      .where(eq(items.id, id))
      .returning();

    if (!updated) throw new Error(`Item ${id} not found`);
    return updated;
  }

  async updateStatus(id: string, status: ItemStatus): Promise<ItemRecord> {
    const [updated] = await this.db
      .update(items)
      .set({ status })
      .where(eq(items.id, id))
      .returning();
    if (!updated) throw new Error(`Item ${id} not found`);
    return updated;
  }

  async findMatchCandidates(source: ItemRecord, limit = 5): Promise<ItemRecord[]> {
    const oppositeType: ItemType = source.type === "lost" ? "found" : "lost";
    const timeCondition =
      source.type === "lost"
        ? gte(items.eventTime, source.eventTime)
        : lte(items.eventTime, source.eventTime);

    const categoryCondition = source.category
      ? sql`(${items.category} = ${source.category} OR ${items.category} IS NULL OR ${items.category} = 'other')`
      : sql`TRUE`;

    const hasEmbedding = Boolean(source.embedding && source.embedding.length > 0);
    const vecLiteral = hasEmbedding ? `[${source.embedding!.join(",")}]` : null;

    const orderClauses = [];
    if (vecLiteral) {
      orderClauses.push(
        sql`CASE WHEN ${items.embedding} IS NOT NULL THEN (${items.embedding} <=> ${vecLiteral}::vector) ELSE 1.0 END ASC`
      );
    }
    if (source.latitude !== null && source.longitude !== null) {
      orderClauses.push(
        sql`CASE WHEN ${items.latitude} IS NOT NULL AND ${items.longitude} IS NOT NULL THEN SQRT(POWER(${items.latitude} - ${source.latitude}, 2) + POWER(${items.longitude} - ${source.longitude}, 2)) ELSE 999 END ASC`
      );
    }
    orderClauses.push(desc(items.createdAt));

    const rows = await this.db
      .select()
      .from(items)
      .where(
        and(
          eq(items.type, oppositeType),
          ne(items.status, "returned"),
          ne(items.status, "verified"),
          ne(items.status, "verifying"),
          ne(items.status, "analysing"),
          timeCondition,
          categoryCondition
        )
      )
      .orderBy(...orderClauses)
      .limit(limit);

    return rows;
  }
}

export class InMemoryItemRepository implements ItemRepository {
  private readonly store = new Map<string, ItemRecord>();

  async create(input: CreateItemInput): Promise<ItemRecord> {
    const record: ItemRecord = {
      id: crypto.randomUUID(),
      type: input.type,
      status: input.status ?? "analysing",
      reporterId: input.reporterId,
      title: input.title,
      description: input.description,
      photoRef: input.photoRef,
      category: input.category,
      color: null,
      brand: null,
      distinguishingFeatures: null,
      condition: null,
      hiddenDetails: null,
      isSensitive: false,
      sensitiveReason: null,
      needsReview: false,
      locationText: input.locationText,
      latitude: input.latitude,
      longitude: input.longitude,
      eventTime: input.eventTime,
      custodyLocation: input.custodyLocation,
      embedding: null,
      createdAt: new Date(),
    };
    this.store.set(record.id, record);
    return record;
  }

  async findById(id: string): Promise<ItemRecord | null> {
    return this.store.get(id) ?? null;
  }

  async list(filter: ListItemsFilter): Promise<{ items: ItemRecord[]; total: number }> {
    const filtered = Array.from(this.store.values())
      .filter((item) => !filter.type || item.type === filter.type)
      .filter((item) => !filter.status || item.status === filter.status)
      .filter((item) => !filter.reporterId || item.reporterId === filter.reporterId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const offset = (filter.page - 1) * filter.limit;
    return {
      items: filtered.slice(offset, offset + filter.limit),
      total: filtered.length,
    };
  }

  async updateIntakeResult(id: string, data: UpdateIntakeInput): Promise<ItemRecord> {
    const existing = this.store.get(id);
    if (!existing) throw new Error(`Item ${id} not found`);
    const updated: ItemRecord = {
      ...existing,
      status: data.status,
      title: data.title ?? existing.title,
      category: data.category ?? existing.category,
      color: data.color ?? existing.color,
      brand: data.brand !== undefined ? data.brand : existing.brand,
      distinguishingFeatures: data.distinguishingFeatures ?? existing.distinguishingFeatures,
      condition: data.condition ?? existing.condition,
      hiddenDetails: data.hiddenDetails !== undefined ? data.hiddenDetails : existing.hiddenDetails,
      isSensitive: data.isSensitive ?? existing.isSensitive,
      sensitiveReason:
        data.sensitiveReason !== undefined ? data.sensitiveReason : existing.sensitiveReason,
      needsReview: data.needsReview,
      embedding: data.embedding !== undefined ? data.embedding : existing.embedding,
    };
    this.store.set(id, updated);
    return updated;
  }

  async updateStatus(id: string, status: ItemStatus): Promise<ItemRecord> {
    const existing = this.store.get(id);
    if (!existing) throw new Error(`Item ${id} not found`);
    existing.status = status;
    return existing;
  }

  async findMatchCandidates(source: ItemRecord, limit = 5): Promise<ItemRecord[]> {
    const oppositeType: ItemType = source.type === "lost" ? "found" : "lost";
    return Array.from(this.store.values())
      .filter((item) => item.type === oppositeType)
      .filter(
        (item) =>
          item.status !== "returned" &&
          item.status !== "verified" &&
          item.status !== "verifying" &&
          item.status !== "analysing"
      )
      .filter((item) =>
        source.type === "lost"
          ? item.eventTime.getTime() >= source.eventTime.getTime()
          : item.eventTime.getTime() <= source.eventTime.getTime()
      )
      .filter(
        (item) =>
          !source.category ||
          !item.category ||
          item.category === source.category ||
          item.category === "other"
      )
      .slice(0, limit);
  }

  async markSensitiveForTest(id: string, hiddenDetails: Record<string, string>): Promise<void> {
    const existing = this.store.get(id);
    if (existing) {
      existing.isSensitive = true;
      existing.hiddenDetails = hiddenDetails;
    }
  }
}

export async function toPublicItem(
  record: ItemRecord,
  storage: StorageService
): Promise<PublicItem> {
  const isUnverifiedFound =
    record.type === "found" && record.status !== "verified" && record.status !== "returned";

  let photoUrl: string | null = null;
  if (record.isSensitive) {
    photoUrl = SENSITIVE_PHOTO_PLACEHOLDER;
  } else if (record.photoRef && !isUnverifiedFound) {
    photoUrl = await storage.getSignedUrl(record.photoRef);
  }

  return PublicItemSchema.parse({
    id: record.id,
    type: record.type,
    status: record.status,
    title: record.title,
    description: record.description,
    category: record.category,
    color: record.color,
    brand: record.brand,
    distinguishingFeatures: record.distinguishingFeatures,
    condition: record.condition,
    isSensitive: record.isSensitive,
    needsReview: record.needsReview,
    photoUrl,
    locationText: record.locationText,
    latitude: record.latitude,
    longitude: record.longitude,
    eventTime: record.eventTime.toISOString(),
    createdAt: record.createdAt.toISOString(),
  });
}

export async function toPrivateItem(
  record: ItemRecord,
  storage: StorageService
): Promise<PrivateItem> {
  const photoUrl = record.photoRef ? await storage.getSignedUrl(record.photoRef) : null;

  return PrivateItemSchema.parse({
    id: record.id,
    reporterId: record.reporterId,
    type: record.type,
    status: record.status,
    title: record.title,
    description: record.description,
    category: record.category,
    color: record.color,
    brand: record.brand,
    distinguishingFeatures: record.distinguishingFeatures,
    condition: record.condition,
    isSensitive: record.isSensitive,
    needsReview: record.needsReview,
    photoUrl,
    locationText: record.locationText,
    latitude: record.latitude,
    longitude: record.longitude,
    eventTime: record.eventTime.toISOString(),
    custodyLocation: record.custodyLocation,
    hiddenDetails: record.hiddenDetails,
    sensitiveReason: record.sensitiveReason,
    createdAt: record.createdAt.toISOString(),
  });
}

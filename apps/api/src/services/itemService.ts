import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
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
  locationText: string;
  latitude: number | null;
  longitude: number | null;
  eventTime: Date;
  custodyLocation: string | null;
  createdAt: Date;
}

export interface CreateItemInput {
  type: ItemType;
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

export interface ListItemsFilter {
  type?: ItemType;
  status?: ItemStatus;
  page: number;
  limit: number;
}

export interface ItemRepository {
  create(input: CreateItemInput): Promise<ItemRecord>;
  findById(id: string): Promise<ItemRecord | null>;
  list(filter: ListItemsFilter): Promise<{ items: ItemRecord[]; total: number }>;
}

export class DrizzleItemRepository implements ItemRepository {
  constructor(private readonly db: DbClient) {}

  async create(input: CreateItemInput): Promise<ItemRecord> {
    const [created] = await this.db
      .insert(items)
      .values({
        type: input.type,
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
}

export class InMemoryItemRepository implements ItemRepository {
  private readonly store = new Map<string, ItemRecord>();

  async create(input: CreateItemInput): Promise<ItemRecord> {
    const record: ItemRecord = {
      id: crypto.randomUUID(),
      type: input.type,
      status: "reported",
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
      locationText: input.locationText,
      latitude: input.latitude,
      longitude: input.longitude,
      eventTime: input.eventTime,
      custodyLocation: input.custodyLocation,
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
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const offset = (filter.page - 1) * filter.limit;
    return {
      items: filtered.slice(offset, offset + filter.limit),
      total: filtered.length,
    };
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
  let photoUrl: string | null = null;
  if (record.isSensitive) {
    photoUrl = SENSITIVE_PHOTO_PLACEHOLDER;
  } else if (record.photoRef) {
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
    photoUrl,
    locationText: record.locationText,
    latitude: record.latitude,
    longitude: record.longitude,
    eventTime: record.eventTime.toISOString(),
    custodyLocation: record.custodyLocation,
    hiddenDetails: record.hiddenDetails,
    createdAt: record.createdAt.toISOString(),
  });
}

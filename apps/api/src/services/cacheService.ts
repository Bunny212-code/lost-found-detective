import { eq } from "drizzle-orm";
import { imageAnalysisCache, type DbClient } from "../db/index.js";

export interface CachedPublicAnalysis {
  title: string;
  category: string;
  color: string;
  brand: string | null;
  distinguishingFeatures: string[];
  condition: string;
  isSensitive: boolean;
  sensitiveReason: string | null;
}

export interface ImageCacheRepository {
  get(sha256: string): Promise<CachedPublicAnalysis | null>;
  set(sha256: string, analysis: CachedPublicAnalysis): Promise<void>;
}

export class DrizzleImageCacheRepository implements ImageCacheRepository {
  constructor(private readonly db: DbClient) {}

  async get(sha256: string): Promise<CachedPublicAnalysis | null> {
    const rows = await this.db
      .select()
      .from(imageAnalysisCache)
      .where(eq(imageAnalysisCache.sha256, sha256))
      .limit(1);
    const row = rows[0];
    return row ? (row.publicAnalysis as unknown as CachedPublicAnalysis) : null;
  }

  async set(sha256: string, analysis: CachedPublicAnalysis): Promise<void> {
    await this.db
      .insert(imageAnalysisCache)
      .values({
        sha256,
        publicAnalysis: analysis as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();
  }
}

export class InMemoryImageCacheRepository implements ImageCacheRepository {
  private readonly store = new Map<string, CachedPublicAnalysis>();

  async get(sha256: string): Promise<CachedPublicAnalysis | null> {
    return this.store.get(sha256) ?? null;
  }

  async set(sha256: string, analysis: CachedPublicAnalysis): Promise<void> {
    this.store.set(sha256, analysis);
  }
}

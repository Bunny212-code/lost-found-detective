import { EMBEDDING_DIMENSIONS } from "@lost-found/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["owner", "finder", "staff"]);
export const itemTypeEnum = pgEnum("item_type", ["lost", "found"]);
export const itemStatusEnum = pgEnum("item_status", [
  "analysing",
  "reported",
  "matched",
  "verifying",
  "verified",
  "returned",
]);
export const matchStatusEnum = pgEnum("match_status", [
  "proposed",
  "review",
  "verifying",
  "verified",
  "rejected",
  "returned",
]);
export const jobStatusEnum = pgEnum("job_status", ["queued", "processing", "completed", "failed"]);

export const schemaInfo = pgTable("schema_info", {
  id: serial("id").primaryKey(),
  version: text("version").notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: userRoleEnum("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const items = pgTable(
  "items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: itemTypeEnum("type").notNull(),
    status: itemStatusEnum("status").default("reported").notNull(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    photoRef: text("photo_ref"),
    category: text("category"),
    color: text("color"),
    brand: text("brand"),
    distinguishingFeatures: jsonb("distinguishing_features").$type<string[]>(),
    condition: text("condition"),
    hiddenDetails: jsonb("hidden_details").$type<Record<string, string>>(),
    isSensitive: boolean("is_sensitive").default(false).notNull(),
    sensitiveReason: text("sensitive_reason"),
    needsReview: boolean("needs_review").default(false).notNull(),
    locationText: text("location_text").notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    eventTime: timestamp("event_time", { withTimezone: true }).notNull(),
    custodyLocation: text("custody_location"),
    // Vector index plan (Phase 3): CREATE INDEX items_embedding_hnsw_idx ON items USING hnsw (embedding vector_cosine_ops);
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("items_type_status_idx").on(table.type, table.status),
    index("items_category_idx").on(table.category),
    index("items_reporter_idx").on(table.reporterId),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lostItemId: uuid("lost_item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    foundItemId: uuid("found_item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    reasoning: text("reasoning").notNull(),
    matchedSignals: jsonb("matched_signals").$type<Record<string, unknown>>().notNull(),
    status: matchStatusEnum("status").default("proposed").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("matches_lost_found_unique").on(table.lostItemId, table.foundItemId),
    check("matches_score_range", sql`${table.score} >= 0 AND ${table.score} <= 100`),
    index("matches_status_idx").on(table.status),
  ]
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    questions: jsonb("questions").$type<Array<{ id: string; question: string }>>().notNull(),
    answers: jsonb("answers").$type<Array<{ id: string; answer: string }>>(),
    gradeScore: integer("grade_score"),
    gradeReasoning: text("grade_reasoning"),
    attempts: integer("attempts").default(0).notNull(),
    passed: boolean("passed").default(false).notNull(),
    locked: boolean("locked").default(false).notNull(),
  },
  (table) => [
    check("verifications_attempts_max", sql`${table.attempts} >= 0 AND ${table.attempts} <= 3`),
  ]
);

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  recipientUserId: uuid("recipient_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  read: boolean("read").default(false).notNull(),
  matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const agentLogs = pgTable("agent_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  agentName: text("agent_name").notNull(),
  itemOrMatchId: uuid("item_or_match_id").notNull(),
  inputSummary: jsonb("input_summary").$type<Record<string, unknown>>().notNull(),
  outputSummary: jsonb("output_summary").$type<Record<string, unknown>>().notNull(),
  durationMs: integer("duration_ms").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: jobStatusEnum("status").default("queued").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lastError: text("last_error"),
  },
  (table) => [index("jobs_status_run_at_idx").on(table.status, table.runAt)]
);

export const imageAnalysisCache = pgTable("image_analysis_cache", {
  sha256: text("sha256").primaryKey(),
  publicAnalysis: jsonb("public_analysis").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

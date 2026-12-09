ALTER TYPE "public"."item_status" ADD VALUE 'analysing' BEFORE 'reported';--> statement-breakpoint
CREATE TABLE "image_analysis_cache" (
	"sha256" text PRIMARY KEY NOT NULL,
	"public_analysis" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "sensitive_reason" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "needs_review" boolean DEFAULT false NOT NULL;
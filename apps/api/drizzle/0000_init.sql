CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS "schema_info" (
	"id" serial PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);

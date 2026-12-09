import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  APP_VERSION: z.string().default("0.1.0"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@localhost:5432/lost_and_found"),
  DB_DRIVER: z.enum(["pg", "neon"]).optional(),
  JWT_SECRET: z.string().min(16).default("dev-only-secret-change-in-production"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  GEMINI_EMBED_MODEL: z.string().min(1).default("text-embedding-004"),
  MATCH_THRESHOLD_HIGH: z.coerce.number().min(0).max(1).default(0.82),
  MATCH_THRESHOLD_MEDIUM: z.coerce.number().min(0).max(1).default(0.65),
  MATCH_THRESHOLD_LOW: z.coerce.number().min(0).max(1).default(0.45),
  MAX_VERIFICATION_ATTEMPTS: z.coerce.number().int().positive().default(3),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  return EnvSchema.parse(raw);
}

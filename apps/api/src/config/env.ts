import { z } from "zod";

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    APP_VERSION: z.string().default("0.1.0"),
    DATABASE_URL: z
      .string()
      .min(1)
      .default("postgresql://postgres:postgres@localhost:5432/lost_and_found"),
    DB_DRIVER: z.enum(["pg", "neon"]).optional(),
    JWT_SECRET: z.string().min(16).default("dev-only-secret-change-in-production"),
    JWT_EXPIRES_IN: z.string().default("7d"),
    STAFF_EMAIL: z.string().email().optional(),
    STAFF_PASSWORD: z.string().min(8).optional(),
    STORAGE_DRIVER: z.enum(["local", "neon"]).default("local"),
    UPLOAD_DIR: z.string().default("./uploads"),
    MAX_FILE_SIZE_MB: z.coerce.number().positive().default(5),
    AWS_ENDPOINT_URL_S3: z.string().url().optional(),
    AWS_REGION: z.string().min(1).optional(),
    AWS_ACCESS_KEY_ID: z.string().min(1).optional(),
    AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    NEON_STORAGE_BUCKET: z.string().min(1).optional(),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().min(1).default("gemini-3.8-flash"),
    GEMINI_EMBED_MODEL: z.string().min(1).default("gemini-embedding-001"),
    MATCH_THRESHOLD_HIGH: z.coerce.number().min(0).max(100).default(75),
    MATCH_THRESHOLD_MEDIUM: z.coerce.number().min(0).max(100).default(60),
    MATCH_THRESHOLD_LOW: z.coerce.number().min(0).max(100).default(40),
    MAX_VERIFICATION_ATTEMPTS: z.coerce.number().int().positive().default(3),
  })
  .superRefine((val, ctx) => {
    if (val.STORAGE_DRIVER === "neon") {
      const requiredKeys = [
        "AWS_ENDPOINT_URL_S3",
        "AWS_REGION",
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "NEON_STORAGE_BUCKET",
      ] as const;
      for (const key of requiredKeys) {
        if (!val[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required when STORAGE_DRIVER=neon`,
          });
        }
      }
    }
    if ((val.STAFF_EMAIL && !val.STAFF_PASSWORD) || (!val.STAFF_EMAIL && val.STAFF_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["STAFF_EMAIL"],
        message: "Both STAFF_EMAIL and STAFF_PASSWORD must be provided together",
      });
    }
    if (
      val.NODE_ENV === "production" &&
      val.JWT_SECRET === "dev-only-secret-change-in-production"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_SECRET"],
        message: "JWT_SECRET must be set to a secure secret in production",
      });
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  return EnvSchema.parse(raw);
}

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LocalDiskStorageService } from "../src/services/storage.js";

describe("LocalDiskStorageService", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it("saves, reads, and deletes a file on local disk", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lf-storage-"));
    tempDirs.push(dir);

    const storage = new LocalDiskStorageService(dir);
    const buffer = Buffer.from("hello-image-bytes");

    const stored = await storage.save({
      extension: "png",
      mimeType: "image/png",
      buffer,
    });

    expect(stored.key).toMatch(/\.png$/);
    const loaded = await storage.read(stored.key);
    expect(loaded.equals(buffer)).toBe(true);
    const signedUrl = await storage.getSignedUrl(stored.key);
    expect(signedUrl).toContain(stored.key);

    await storage.delete(stored.key);
    await expect(storage.read(stored.key)).rejects.toThrow();
  });

  it("validates Neon storage env vars only when STORAGE_DRIVER=neon", async () => {
    const { loadEnv } = await import("../src/config/env.js");
    expect(() => loadEnv({ STORAGE_DRIVER: "local" })).not.toThrow();
    expect(() => loadEnv({ STORAGE_DRIVER: "neon" })).toThrow();
    expect(() =>
      loadEnv({
        STORAGE_DRIVER: "neon",
        AWS_ENDPOINT_URL_S3: "https://proj.storage.us-east-2.aws.neon.tech",
        AWS_REGION: "us-east-2",
        AWS_ACCESS_KEY_ID: "token-id",
        AWS_SECRET_ACCESS_KEY: "nsk_live_secret",
        NEON_STORAGE_BUCKET: "lost-found-bucket",
      })
    ).not.toThrow();
  });
});

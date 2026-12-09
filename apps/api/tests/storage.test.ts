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
      filename: "wallet.png",
      mimeType: "image/png",
      buffer,
    });

    expect(stored.key).toMatch(/wallet\.png$/);
    const loaded = await storage.read(stored.key);
    expect(loaded.equals(buffer)).toBe(true);

    await storage.delete(stored.key);
    await expect(storage.read(stored.key)).rejects.toThrow();
  });
});

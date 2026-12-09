import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export interface SaveFileInput {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

export interface StoredFile {
  key: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageService {
  save(input: SaveFileInput): Promise<StoredFile>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

export class LocalDiskStorageService implements StorageService {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    const safeKey = path.basename(key);
    return path.join(this.baseDir, safeKey);
  }

  async save(input: SaveFileInput): Promise<StoredFile> {
    await fs.mkdir(this.baseDir, { recursive: true });
    const sanitizedName = path.basename(input.filename).replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `${crypto.randomUUID()}-${sanitizedName}`;
    const targetPath = this.resolveSafePath(key);
    await fs.writeFile(targetPath, input.buffer);

    return {
      key,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.byteLength,
    };
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(this.resolveSafePath(key));
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolveSafePath(key), { force: true });
  }
}

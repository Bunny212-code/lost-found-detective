import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl as getS3SignedUrl } from "@aws-sdk/s3-request-presigner";
import type { AppEnv } from "../config/env.js";

export interface SaveFileInput {
  extension: string;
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
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}

function generateRandomKey(extension: string): string {
  const cleanExt = extension.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
  return `${crypto.randomUUID()}.${cleanExt}`;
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
    const key = generateRandomKey(input.extension);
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

  async getSignedUrl(key: string): Promise<string> {
    return `/api/items/media/${encodeURIComponent(path.basename(key))}`;
  }
}

export interface NeonStorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/**
 * Private S3-compatible object storage backed by Neon Object Storage.
 * Uses branch-scoped token_id / s3_secret_access_key with forcePathStyle: true.
 */
export class NeonObjectStorageService implements StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: NeonStorageConfig) {
    this.bucket = config.bucket;
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async save(input: SaveFileInput): Promise<StoredFile> {
    const key = `items/${generateRandomKey(input.extension)}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
      })
    );
    return {
      key,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.byteLength,
    };
  }

  async read(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) {
      throw new Error(`Object not found: ${key}`);
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  async getSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return getS3SignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }
}

export class FakeStorageService implements StorageService {
  private readonly files = new Map<string, { buffer: Buffer; mimeType: string }>();

  async save(input: SaveFileInput): Promise<StoredFile> {
    const key = generateRandomKey(input.extension);
    this.files.set(key, { buffer: Buffer.from(input.buffer), mimeType: input.mimeType });
    return {
      key,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.byteLength,
    };
  }

  async read(key: string): Promise<Buffer> {
    const found = this.files.get(key);
    if (!found) {
      throw new Error(`FakeStorageService: object not found (${key})`);
    }
    return found.buffer;
  }

  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }

  async getSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    return `https://fake-storage.local/${encodeURIComponent(key)}?expires=${expiresInSeconds}`;
  }
}

export function createStorageService(env: AppEnv): StorageService {
  if (env.STORAGE_DRIVER === "neon") {
    return new NeonObjectStorageService({
      endpoint: env.AWS_ENDPOINT_URL_S3!,
      region: env.AWS_REGION!,
      accessKeyId: env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
      bucket: env.NEON_STORAGE_BUCKET!,
    });
  }
  return new LocalDiskStorageService(env.UPLOAD_DIR);
}

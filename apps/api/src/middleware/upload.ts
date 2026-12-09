import type { NextFunction, Request, Response } from "express";
import multer from "multer";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface DetectedImageType {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
}

export function detectImageMagicBytes(buffer: Buffer): DetectedImageType | null {
  if (buffer.byteLength < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      validatedImage?: {
        buffer: Buffer;
        mimeType: "image/jpeg" | "image/png" | "image/webp";
        extension: "jpg" | "png" | "webp";
      };
    }
  }
}

export function parsePhotoUpload(maxFileSizeMb: number) {
  const maxBytes = Math.floor(maxFileSizeMb * 1024 * 1024);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(new Error("UNSUPPORTED_MIME"));
        return;
      }
      cb(null, true);
    },
  }).single("photo");

  return (req: Request, res: Response, next: NextFunction): void => {
    upload(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({
            error: `File exceeds maximum allowed size of ${maxFileSizeMb} MB`,
          });
          return;
        }
        if (err instanceof Error && err.message === "UNSUPPORTED_MIME") {
          res.status(400).json({
            error: "Unsupported file type. Only JPEG, PNG, and WebP images are allowed.",
          });
          return;
        }
        res.status(400).json({ error: "Invalid file upload" });
        return;
      }

      if (!req.file) {
        next();
        return;
      }

      if (req.file.size === 0 || req.file.buffer.byteLength === 0) {
        res.status(400).json({ error: "Uploaded file is empty" });
        return;
      }

      const detected = detectImageMagicBytes(req.file.buffer);
      if (!detected || detected.mimeType !== req.file.mimetype) {
        res.status(400).json({
          error: "File content does not match an allowed image format (JPEG, PNG, WebP)",
        });
        return;
      }

      req.validatedImage = {
        buffer: req.file.buffer,
        mimeType: detected.mimeType,
        extension: detected.extension,
      };
      next();
    });
  };
}

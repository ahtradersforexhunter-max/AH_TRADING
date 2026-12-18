import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';

export const SHARED_UPLOADS_DIR = path.resolve(
  process.env.AH_UPLOADS_DIR || path.resolve(process.cwd(), 'uploads')
);

export const ALLOWED_IMAGE_MIME: Record<string, { ext: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' }> = {
  'image/png': { ext: '.png', mimeType: 'image/png' },
  'image/jpeg': { ext: '.jpg', mimeType: 'image/jpeg' },
  'image/webp': { ext: '.webp', mimeType: 'image/webp' },
};

export function ensureUploadsDir(): void {
  if (!fs.existsSync(SHARED_UPLOADS_DIR)) {
    fs.mkdirSync(SHARED_UPLOADS_DIR, { recursive: true });
  }
}

export const strictImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureUploadsDir();
      cb(null, SHARED_UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const meta = ALLOWED_IMAGE_MIME[file.mimetype];
      const ext = meta ? meta.ext : '.bin';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPEG, and WEBP image files are allowed (max 5 MB).'));
    }
  },
});

export function verifyImageMagicBytes(filePath: string, expectedMime: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 8) return false;
    if (expectedMime === 'image/png') {
      return (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }
    if (expectedMime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (expectedMime === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } catch {
    return false;
  }
}

export function resolveSafeUploadFile(urlOrFilename: string): string | null {
  if (!urlOrFilename) return null;
  const cleanName = path.basename(urlOrFilename);
  if (!cleanName || cleanName === '.' || cleanName === '..') return null;
  const resolved = path.resolve(SHARED_UPLOADS_DIR, cleanName);
  if (!resolved.startsWith(SHARED_UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

export function safeDeleteUploadFile(urlOrFilename?: string): void {
  if (!urlOrFilename || !urlOrFilename.startsWith('/uploads/')) return;
  const resolved = resolveSafeUploadFile(urlOrFilename);
  if (resolved && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup failures
    }
  }
}

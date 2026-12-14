import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const PRIVATE_UPLOAD_ROOT = path.resolve(process.cwd(), '.private-uploads', 'driver-docs');
export const MAX_DRIVER_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

export type DriverDocType = 'profile_photo' | 'license' | 'rc' | 'insurance';

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function ensureUploadDir(): void {
  if (!fs.existsSync(PRIVATE_UPLOAD_ROOT)) {
    fs.mkdirSync(PRIVATE_UPLOAD_ROOT, { recursive: true });
  }
}

function detectMagicMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}

export interface IncomingDocPayload {
  fileName?: string;
  mimeType?: string;
  dataBase64?: string;
}

export interface SavedPrivateFile {
  storageKey: string;
  mimeType: string;
  originalName: string;
  sizeBytes: number;
}

export function savePrivateDriverDocument(
  docType: DriverDocType,
  payload: IncomingDocPayload
): SavedPrivateFile {
  if (!payload || typeof payload.dataBase64 !== 'string' || !payload.dataBase64.trim()) {
    throw new Error('Document file data is required');
  }

  let rawBase64 = payload.dataBase64.trim();
  let declaredMime = typeof payload.mimeType === 'string' ? payload.mimeType.trim().toLowerCase() : '';

  const dataUrlMatch = /^data:([^;]+);base64,(.+)$/i.exec(rawBase64);
  if (dataUrlMatch) {
    if (!declaredMime) declaredMime = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2];
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length) {
    throw new Error('Uploaded document is empty');
  }
  if (buffer.length > MAX_DRIVER_DOC_BYTES) {
    throw new Error('Document size exceeds the 5 MB limit');
  }

  const detectedMime = detectMagicMime(buffer);
  if (!detectedMime || !ALLOWED_MIME_EXT[detectedMime]) {
    throw new Error('Unsupported or invalid file format. Upload JPG, PNG, WebP, or PDF only.');
  }

  if (declaredMime && declaredMime !== detectedMime && !(declaredMime === 'image/jpg' && detectedMime === 'image/jpeg')) {
    throw new Error('File content does not match the declared file type');
  }

  if (docType === 'profile_photo' && detectedMime === 'application/pdf') {
    throw new Error('Profile photo must be an image (JPG, PNG, or WebP)');
  }

  ensureUploadDir();
  const ext = ALLOWED_MIME_EXT[detectedMime];
  const storageKey = `${docType}_${crypto.randomUUID()}.${ext}`;
  const targetPath = resolvePrivateDocPath(storageKey);

  fs.writeFileSync(targetPath, buffer, { mode: 0o600 });

  const safeOriginalName = path
    .basename(String(payload.fileName || `${docType}.${ext}`))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 100);

  return {
    storageKey,
    mimeType: detectedMime,
    originalName: safeOriginalName || `${docType}.${ext}`,
    sizeBytes: buffer.length,
  };
}

export function resolvePrivateDocPath(storageKey: string): string {
  const safeBase = path.basename(storageKey);
  if (!safeBase || safeBase !== storageKey || safeBase.includes('..')) {
    throw new Error('Invalid document storage key');
  }
  const resolved = path.resolve(PRIVATE_UPLOAD_ROOT, safeBase);
  if (!resolved.startsWith(PRIVATE_UPLOAD_ROOT + path.sep)) {
    throw new Error('Access outside private upload directory is forbidden');
  }
  return resolved;
}

export function deletePrivateDocIfExists(storageKey?: string | null): void {
  if (!storageKey) return;
  try {
    const filePath = resolvePrivateDocPath(storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failures
  }
}

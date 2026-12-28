import crypto from 'crypto';
import fs from 'fs';
import { promises as fsp } from 'fs';
import path from 'path';
import type { NextRequest } from 'next/server';

export const ADMIN_COOKIE_NAME = 'cf_admin_session';

const SAFE_IMAGE_FILENAME_REGEX = /^img_[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

function getSecretDataDir(): string {
  const customDir = process.env.CONFERENCE_FORMS_DATA_DIR?.trim();
  return customDir || path.join(process.cwd(), '.data');
}

function getSecretFilePath(): string {
  return path.join(getSecretDataDir(), '.session-secret');
}

const AUTHORIZED_STAKE_ROLES = new Set<string>(['estaca']);

export interface AdminSessionPayload {
  userId: string;
  role: string;
  stakeId?: string;
  canManage?: boolean;
  exp: number;
}

let cachedSecret: string | null = null;

function getSessionSecretSync(): string {
  if (process.env.CONFERENCE_FORMS_SECRET && process.env.CONFERENCE_FORMS_SECRET.length >= 16) {
    return process.env.CONFERENCE_FORMS_SECRET;
  }
  if (cachedSecret) return cachedSecret;

  try {
    const secretFile = getSecretFilePath();
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf-8').trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        return existing;
      }
    }
    fs.mkdirSync(getSecretDataDir(), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf-8', mode: 0o600 });
    cachedSecret = generated;
    return generated;
  } catch {
    // Fallback em memória caso sistema de arquivos não permita escrita do segredo
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

export async function getSessionSecret(): Promise<string> {
  if (process.env.CONFERENCE_FORMS_SECRET && process.env.CONFERENCE_FORMS_SECRET.length >= 16) {
    return process.env.CONFERENCE_FORMS_SECRET;
  }
  if (cachedSecret) return cachedSecret;

  try {
    const existing = await fsp.readFile(getSecretFilePath(), 'utf-8');
    const trimmed = existing.trim();
    if (trimmed.length >= 32) {
      cachedSecret = trimmed;
      return trimmed;
    }
  } catch {}

  try {
    await fsp.mkdir(getSecretDataDir(), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    await fsp.writeFile(getSecretFilePath(), generated, { encoding: 'utf-8', mode: 0o600 });
    cachedSecret = generated;
    return generated;
  } catch {
    return getSessionSecretSync();
  }
}

export function isAuthorizedStakeManagerRole(role?: string | null): boolean {
  return Boolean(role && AUTHORIZED_STAKE_ROLES.has(role));
}

export function createAdminSessionToken(
  payload: Omit<AdminSessionPayload, 'exp'>,
  secretOverride?: string
): string {
  const secret = secretOverride || getSessionSecretSync();
  const fullPayload: AdminSessionPayload = {
    ...payload,
    exp: Date.now() + 12 * 3600 * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(
  token?: string | null,
  secretOverride?: string
): { ok: boolean; payload?: AdminSessionPayload } {
  if (!token || typeof token !== 'string') return { ok: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false };

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return { ok: false };

  try {
    const secret = secretOverride || getSessionSecretSync();
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest('base64url');

    const providedBuf = Buffer.from(providedSig, 'utf-8');
    const expectedBuf = Buffer.from(expectedSig, 'utf-8');
    if (providedBuf.length !== expectedBuf.length) {
      return { ok: false };
    }
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return { ok: false };
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf-8')
    ) as AdminSessionPayload;

    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return { ok: false };
    }
    if (!isAuthorizedStakeManagerRole(parsed.role) || !parsed.userId) {
      return { ok: false };
    }

    return { ok: true, payload: parsed };
  } catch {
    return { ok: false };
  }
}

export function verifyAdminSessionCookie(
  request: NextRequest,
  options?: { requireManage?: boolean }
): { ok: boolean; payload?: AdminSessionPayload } {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const result = verifyAdminSessionToken(token);
  if (!result.ok || !result.payload) return { ok: false };
  if (options?.requireManage && result.payload.canManage === false) {
    return { ok: false };
  }
  return result;
}

// =========================================================================
// Rate Limiter em memória por IP + recurso
// =========================================================================

interface RateLimitBucketEntry {
  timestamps: number[];
  windowMs: number;
}

const rateLimitStore = new Map<string, RateLimitBucketEntry>();

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local';
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  now: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const cutoff = now - windowMs;
  const entry = rateLimitStore.get(bucketKey);
  const active = entry ? entry.timestamps.filter((ts) => ts > cutoff) : [];

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(bucketKey, { timestamps: active, windowMs });
    return { allowed: false, retryAfterSec };
  }

  active.push(now);
  rateLimitStore.set(bucketKey, { timestamps: active, windowMs });

  if (rateLimitStore.size > 1000) {
    for (const [k, bucket] of rateLimitStore.entries()) {
      const bucketCutoff = now - bucket.windowMs;
      const recent = bucket.timestamps.filter((ts) => ts > bucketCutoff);
      if (recent.length === 0) {
        rateLimitStore.delete(k);
      } else {
        bucket.timestamps = recent;
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests(): void {
  rateLimitStore.clear();
}

export function getRateLimitBucketCountForTests(): number {
  return rateLimitStore.size;
}

// =========================================================================
// Validação de imagens por magic bytes (bloqueia SVG / scripts disfarçados)
// =========================================================================

export const MAX_IMAGE_UPLOAD_BYTES = 1.5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 4096;
export const MAX_IMAGE_PIXELS = 12_000_000;

export function detectImageMimeFromBuffer(
  buf: Buffer
): { mime: string; ext: 'jpg' | 'png' | 'webp' } | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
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
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) return null;
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) return null;
    if (offset + 2 > buf.length) return null;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buf.length) return null;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (offset + 7 > buf.length) return null;
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }
    offset += segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType === 'VP8X') {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunkType === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunkType === 'VP8 ') {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  return null;
}

function hasUnsafeEmbeddedMarkup(buf: Buffer): boolean {
  const sample = buf.toString('latin1').toLowerCase();
  const unsafeScheme = ['java', 'script:'].join('');
  return (
    sample.includes('<svg') ||
    sample.includes('<script') ||
    sample.includes('<!doctype html') ||
    sample.includes(unsafeScheme)
  );
}

export function inspectAndValidateImageBuffer(
  buf: Buffer
):
  | { ok: true; mime: string; ext: 'jpg' | 'png' | 'webp'; width: number; height: number }
  | { ok: false; code: string; error: string } {
  if (!buf || buf.length < 12) {
    return {
      ok: false,
      code: 'IMAGE_INVALID',
      error: 'Arquivo inválido ou corrompido.',
    };
  }

  if (buf.length > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      code: 'IMAGE_TOO_LARGE',
      error: 'Imagem muito grande. O limite máximo é 1,5 MB.',
    };
  }

  // Rejeita explicitamente arquivos compactados e PDFs
  if (
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) ||
    (buf[0] === 0x1f && buf[1] === 0x8b) ||
    buf.subarray(0, 4).toString('ascii') === '%PDF'
  ) {
    return {
      ok: false,
      code: 'IMAGE_ARCHIVE_REJECTED',
      error: 'Arquivos compactados ou documentos não são permitidos.',
    };
  }

  const detected = detectImageMimeFromBuffer(buf);
  if (!detected) {
    return {
      ok: false,
      code: 'IMAGE_UNSUPPORTED_FORMAT',
      error: 'Arquivo inválido. Apenas imagens JPG, PNG ou WebP são aceitas.',
    };
  }

  const dims =
    detected.ext === 'png'
      ? parsePngDimensions(buf)
      : detected.ext === 'jpg'
        ? parseJpegDimensions(buf)
        : parseWebpDimensions(buf);

  if (!dims) {
    return {
      ok: false,
      code: 'IMAGE_INVALID_HEADER',
      error: 'Não foi possível validar as dimensões reais da imagem.',
    };
  }

  if (
    dims.width > MAX_IMAGE_DIMENSION ||
    dims.height > MAX_IMAGE_DIMENSION ||
    dims.width * dims.height > MAX_IMAGE_PIXELS
  ) {
    return {
      ok: false,
      code: 'IMAGE_DIMENSIONS_EXCEEDED',
      error: `Dimensões excedem o limite seguro (${MAX_IMAGE_DIMENSION}×${MAX_IMAGE_DIMENSION}px ou 12 MP).`,
    };
  }

  if (hasUnsafeEmbeddedMarkup(buf)) {
    return {
      ok: false,
      code: 'IMAGE_UNSAFE_EMBEDDED_CONTENT',
      error: 'Conteúdo potencialmente inseguro detectado no arquivo.',
    };
  }

  return {
    ok: true,
    mime: detected.mime,
    ext: detected.ext,
    width: dims.width,
    height: dims.height,
  };
}

export function isValidUploadedImageFilename(filename: string): boolean {
  if (!filename || typeof filename !== 'string') return false;
  const base = path.basename(filename);
  return base === filename && SAFE_IMAGE_FILENAME_REGEX.test(base);
}

export function mimeFromImageFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

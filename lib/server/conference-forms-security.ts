import crypto from 'crypto';
import fs from 'fs';
import { promises as fsp } from 'fs';
import path from 'path';
import type { NextRequest } from 'next/server';

export const ADMIN_COOKIE_NAME = 'cf_admin_session';

const DATA_DIR = path.join(process.cwd(), '.data');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const SAFE_IMAGE_FILENAME_REGEX = /^img_[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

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
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        return existing;
      }
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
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
    const existing = await fsp.readFile(SECRET_FILE, 'utf-8');
    const trimmed = existing.trim();
    if (trimmed.length >= 32) {
      cachedSecret = trimmed;
      return trimmed;
    }
  } catch {}

  try {
    await fsp.mkdir(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    await fsp.writeFile(SECRET_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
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

const rateLimitStore = new Map<string, number[]>();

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
  const existing = rateLimitStore.get(bucketKey) || [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(bucketKey, active);
    return { allowed: false, retryAfterSec };
  }

  active.push(now);
  rateLimitStore.set(bucketKey, active);

  if (rateLimitStore.size > 2000) {
    for (const [k, timestamps] of rateLimitStore.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        rateLimitStore.delete(k);
      } else {
        rateLimitStore.set(k, recent);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests(): void {
  rateLimitStore.clear();
}

// =========================================================================
// Validação de imagens por magic bytes (bloqueia SVG / scripts disfarçados)
// =========================================================================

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

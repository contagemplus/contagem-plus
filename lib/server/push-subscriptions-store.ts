import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  scope: 'unidade' | 'estaca';
  userId: string;
  unitId?: string;
  stakeId?: string;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertPushSubscriptionInput {
  subscription: {
    endpoint: string;
    expirationTime?: number | null;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  scope: 'unidade' | 'estaca';
  userId: string;
  unitId?: string;
  stakeId?: string;
  userAgent?: string;
}

const DEFAULT_STORE_PATH = path.join(process.cwd(), '.data', 'push-subscriptions.json');
const FALLBACK_TMP_STORE_PATH = path.join(os.tmpdir(), 'contagem-plus', 'push-subscriptions.json');

function isReadOnlyFsError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === 'EROFS' || code === 'EACCES';
}

function ensureStoreDirectory(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readAllSubscriptions(filePath: string): StoredPushSubscription[] {
  const candidates =
    filePath === DEFAULT_STORE_PATH ? [filePath, FALLBACK_TMP_STORE_PATH] : [filePath];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = fs.readFileSync(candidate, 'utf8');
      if (!raw.trim()) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredPushSubscription[]) : [];
    } catch {
      continue;
    }
  }
  return [];
}

function writeAllSubscriptions(filePath: string, items: StoredPushSubscription[]): void {
  try {
    ensureStoreDirectory(filePath);
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8');
  } catch (error) {
    if (filePath === DEFAULT_STORE_PATH && isReadOnlyFsError(error)) {
      ensureStoreDirectory(FALLBACK_TMP_STORE_PATH);
      fs.writeFileSync(FALLBACK_TMP_STORE_PATH, JSON.stringify(items, null, 2), 'utf8');
      return;
    }
    throw error;
  }
}

export function isWebPushServerConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  return Boolean(publicKey && privateKey);
}

export function listPushSubscriptions(
  filter?: { scope?: 'unidade' | 'estaca'; userId?: string; unitId?: string; stakeId?: string },
  filePath: string = DEFAULT_STORE_PATH
): StoredPushSubscription[] {
  const items = readAllSubscriptions(filePath);
  if (!filter) return items;

  return items.filter((item) => {
    if (filter.scope && item.scope !== filter.scope) return false;
    if (filter.userId && item.userId !== filter.userId) return false;
    if (filter.unitId && item.unitId !== filter.unitId) return false;
    if (filter.stakeId && item.stakeId !== filter.stakeId) return false;
    return true;
  });
}

export function upsertPushSubscription(
  input: UpsertPushSubscriptionInput,
  filePath: string = DEFAULT_STORE_PATH
): StoredPushSubscription {
  const items = readAllSubscriptions(filePath);
  const nowIso = new Date().toISOString();
  const existingIndex = items.findIndex((item) => item.endpoint === input.subscription.endpoint);
  const existing = existingIndex >= 0 ? items[existingIndex] : null;

  const saved: StoredPushSubscription = {
    endpoint: input.subscription.endpoint,
    expirationTime: input.subscription.expirationTime ?? null,
    keys: {
      p256dh: input.subscription.keys.p256dh,
      auth: input.subscription.keys.auth,
    },
    scope: input.scope,
    userId: input.userId,
    unitId: input.unitId,
    stakeId: input.stakeId,
    userAgent: input.userAgent,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (existingIndex >= 0) {
    items[existingIndex] = saved;
  } else {
    items.push(saved);
  }

  writeAllSubscriptions(filePath, items);
  return saved;
}

export function removePushSubscription(
  endpoint: string,
  filePath: string = DEFAULT_STORE_PATH
): boolean {
  const cleanEndpoint = endpoint.trim();
  if (!cleanEndpoint) return false;

  const items = readAllSubscriptions(filePath);
  const next = items.filter((item) => item.endpoint !== cleanEndpoint);
  if (next.length === items.length) {
    return false;
  }

  writeAllSubscriptions(filePath, next);
  return true;
}

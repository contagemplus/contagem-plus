import type {
  LogoutCleanupResult,
  OutboxItem,
  OutboxItemStatus,
  OutboxOperationType,
  StorageLike,
  SyncSummary,
} from './types';

export const OUTBOX_STORAGE_PREFIX = 'contagem_sync_outbox_v1:';
export const SYNC_LAST_AT_PREFIX = 'contagem_sync_last_at_v1:';
export const SYNC_UPDATED_EVENT = 'contagem:sync-updated';

const FORBIDDEN_SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'ministrationnotes',
  'ministration_notes',
  'token',
  'sessionsecret',
  'session_secret',
  'auth_user',
  'recoverylink',
  'recovery_link',
]);

function resolveStorage(explicit?: StorageLike): StorageLike | null {
  if (explicit) return explicit;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getOutboxStorageKey(userId: string): string {
  const safeUser = userId.trim();
  if (!safeUser) {
    throw new Error('userId é obrigatório para isolar a fila offline.');
  }
  return `${OUTBOX_STORAGE_PREFIX}${safeUser}`;
}

function getLastSyncedKey(userId: string): string {
  return `${SYNC_LAST_AT_PREFIX}${userId.trim()}`;
}

export function sanitizeOutboxPayload<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeOutboxPayload(item)) as unknown as T;
  }
  const output: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_SENSITIVE_KEYS.has(key.toLowerCase())) {
      continue;
    }
    output[key] = sanitizeOutboxPayload(val);
  }
  return output as T;
}

function emitSyncUpdated(userId: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SYNC_UPDATED_EVENT, { detail: { userId } }));
  }
}

function writeOutboxItems(
  userId: string,
  items: OutboxItem[],
  storage: StorageLike | null
): void {
  if (!storage) return;
  const key = getOutboxStorageKey(userId);
  if (items.length === 0) {
    storage.removeItem(key);
  } else {
    storage.setItem(key, JSON.stringify(items));
  }
  emitSyncUpdated(userId);
}

export function listOutboxItems(userId: string, explicitStorage?: StorageLike): OutboxItem[] {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return [];
  const raw = storage.getItem(getOutboxStorageKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OutboxItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        item.userId === userId.trim() &&
        typeof item.idempotencyKey === 'string'
    );
  } catch {
    return [];
  }
}

export function enqueueOutboxItem<T extends OutboxOperationType>(
  userId: string,
  item: Omit<OutboxItem<T>, 'userId' | 'status' | 'attempts' | 'createdAt' | 'updatedAt'> & {
    status?: OutboxItemStatus;
  },
  explicitStorage?: StorageLike
): OutboxItem<T> {
  const storage = resolveStorage(explicitStorage);
  const normalizedUserId = userId.trim();
  const now = new Date().toISOString();
  const existing = listOutboxItems(normalizedUserId, storage ?? undefined);

  const nextItem: OutboxItem<T> = {
    id: item.id,
    userId: normalizedUserId,
    operation: item.operation,
    idempotencyKey: item.idempotencyKey,
    payload: sanitizeOutboxPayload(item.payload),
    status: item.status ?? 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  existing.push(nextItem);
  writeOutboxItems(normalizedUserId, existing, storage);
  return nextItem;
}

export function updateOutboxItem(
  userId: string,
  itemId: string,
  patch: Partial<Pick<OutboxItem, 'status' | 'attempts' | 'lastError' | 'serverVersion' | 'lastAttemptAt' | 'payload' | 'idempotencyKey'>>,
  explicitStorage?: StorageLike
): OutboxItem | null {
  const storage = resolveStorage(explicitStorage);
  const items = listOutboxItems(userId, storage ?? undefined);
  const idx = items.findIndex((x) => x.id === itemId);
  if (idx === -1) return null;

  const updated: OutboxItem = {
    ...items[idx],
    ...patch,
    payload:
      patch.payload !== undefined ? sanitizeOutboxPayload(patch.payload) : items[idx].payload,
    updatedAt: new Date().toISOString(),
  };

  items[idx] = updated;
  writeOutboxItems(userId, items, storage);
  return updated;
}

export function removeOutboxItem(
  userId: string,
  itemId: string,
  explicitStorage?: StorageLike
): boolean {
  const storage = resolveStorage(explicitStorage);
  const items = listOutboxItems(userId, storage ?? undefined);
  const next = items.filter((x) => x.id !== itemId);
  if (next.length === items.length) return false;
  writeOutboxItems(userId, next, storage);
  return true;
}

export function setLastSyncedAt(
  userId: string,
  isoTimestamp: string,
  explicitStorage?: StorageLike
): void {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return;
  storage.setItem(getLastSyncedKey(userId), isoTimestamp);
}

export function getLastSyncedAt(userId: string, explicitStorage?: StorageLike): string | null {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return null;
  return storage.getItem(getLastSyncedKey(userId));
}

export function getSyncSummary(userId: string, explicitStorage?: StorageLike): SyncSummary {
  const items = listOutboxItems(userId, explicitStorage);
  let pendingCount = 0;
  let syncingCount = 0;
  let conflictCount = 0;
  let authRequiredCount = 0;
  let failedCount = 0;

  for (const item of items) {
    if (item.status === 'pending') pendingCount += 1;
    else if (item.status === 'syncing') syncingCount += 1;
    else if (item.status === 'conflict') conflictCount += 1;
    else if (item.status === 'auth_required') authRequiredCount += 1;
    else if (item.status === 'failed') failedCount += 1;
  }

  return {
    userId: userId.trim(),
    total: items.length,
    pendingCount,
    syncingCount,
    conflictCount,
    authRequiredCount,
    failedCount,
    lastSyncedAt: getLastSyncedAt(userId, explicitStorage),
  };
}

export function markAllAuthRequired(userId: string, explicitStorage?: StorageLike): number {
  const storage = resolveStorage(explicitStorage);
  const items = listOutboxItems(userId, storage ?? undefined);
  let updatedCount = 0;
  const now = new Date().toISOString();

  const next = items.map((item) => {
    if (item.status === 'pending' || item.status === 'syncing') {
      updatedCount += 1;
      return {
        ...item,
        status: 'auth_required' as OutboxItemStatus,
        lastError: 'Sessão encerrada ou expirada. Entre novamente com esta conta para sincronizar.',
        updatedAt: now,
      };
    }
    return item;
  });

  if (updatedCount > 0) {
    writeOutboxItems(userId, next, storage);
  }
  return updatedCount;
}

export function evaluateSafeLogoutCleanup(
  userId: string,
  explicitStorage?: StorageLike
): LogoutCleanupResult {
  const storage = resolveStorage(explicitStorage);
  const storageKey = getOutboxStorageKey(userId);
  const items = listOutboxItems(userId, storage ?? undefined);

  if (items.length === 0) {
    storage?.removeItem(storageKey);
    storage?.removeItem(getLastSyncedKey(userId));
    emitSyncUpdated(userId);
    return {
      cleared: true,
      preservedPendingCount: 0,
      storageKey,
    };
  }

  markAllAuthRequired(userId, storage ?? undefined);
  return {
    cleared: false,
    preservedPendingCount: items.length,
    storageKey,
  };
}

export function clearUserOutboxForce(userId: string, explicitStorage?: StorageLike): void {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return;
  storage.removeItem(getOutboxStorageKey(userId));
  emitSyncUpdated(userId);
}

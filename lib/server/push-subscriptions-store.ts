import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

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

export function getDefaultPushStorePath(): string {
  const customDir =
    process.env.PUSH_SUBSCRIPTIONS_DATA_DIR?.trim() ||
    process.env.CONFERENCE_FORMS_DATA_DIR?.trim();
  if (customDir) {
    return path.join(customDir, 'push-subscriptions.json');
  }
  return DEFAULT_STORE_PATH;
}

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

export class PushSubscriptionConflictError extends Error {
  readonly code: string;

  constructor(
    message = 'Este navegador já está vinculado a outra conta. Cancele as notificações na conta anterior ou limpe os dados do navegador.',
    code = 'PUSH_SUBSCRIPTION_CONFLICT'
  ) {
    super(message);
    this.name = 'PushSubscriptionConflictError';
    this.code = code;
  }
}

export interface PushSupabaseErrorLike {
  code?: string;
  message?: string;
}

export interface PushSupabaseQueryLike {
  select(
    columns: string,
    options?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }
  ): PushSupabaseQueryLike &
    PromiseLike<{
      data?: { updated_at?: string } | null;
      count?: number | null;
      error?: PushSupabaseErrorLike | null;
    }>;
  upsert(
    values: Record<string, unknown>,
    options?: { onConflict?: string }
  ): PushSupabaseQueryLike;
  delete(options?: { count?: 'exact' | 'planned' | 'estimated' }): PushSupabaseQueryLike;
  eq(
    column: string,
    value: string
  ): PushSupabaseQueryLike &
    PromiseLike<{
      data?: { updated_at?: string } | null;
      count?: number | null;
      error?: PushSupabaseErrorLike | null;
    }>;
  single(): Promise<{
    data?: { updated_at?: string } | null;
    error?: PushSupabaseErrorLike | null;
  }>;
}

export interface PushSupabaseClientLike {
  from(table: string): PushSupabaseQueryLike;
}

export interface PushStoreDeps {
  filePath?: string;
  supabaseClient?: PushSupabaseClientLike;
  useSupabase?: boolean;
}

async function resolvePersistentClient(
  deps?: PushStoreDeps
): Promise<PushSupabaseClientLike | null> {
  if (deps?.supabaseClient) {
    return deps.supabaseClient;
  }
  const shouldUseSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!shouldUseSupabase) {
    return null;
  }
  return (await createSupabaseServerClient()) as unknown as PushSupabaseClientLike;
}

export async function countUserPushSubscriptionsPersistent(
  userId: string,
  stakeId: string,
  deps?: PushStoreDeps
): Promise<number> {
  const client = await resolvePersistentClient(deps);
  if (client) {
    const { count, error } = await client
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('stake_id', stakeId);
    if (error) {
      throw new Error('Falha ao consultar inscrições push persistidas.');
    }
    return count ?? 0;
  }

  return listPushSubscriptions({ userId }, deps?.filePath).length;
}

export async function upsertPushSubscriptionPersistent(
  input: UpsertPushSubscriptionInput,
  deps?: PushStoreDeps
): Promise<{ updatedAt: string; storage: 'supabase' | 'local' }> {
  const client = await resolvePersistentClient(deps);
  if (client) {
    if (!input.stakeId) {
      throw new Error('Estaca obrigatória para persistência de inscrição push.');
    }
    const nowIso = new Date().toISOString();
    const { data, error } = await client
      .from('push_subscriptions')
      .upsert(
        {
          stake_id: input.stakeId,
          unit_id: input.unitId ?? null,
          user_id: input.userId,
          scope: input.scope,
          endpoint: input.subscription.endpoint,
          expiration_time: input.subscription.expirationTime ?? null,
          p256dh: input.subscription.keys.p256dh,
          auth_key: input.subscription.keys.auth,
          user_agent: input.userAgent ?? null,
          updated_at: nowIso,
        },
        { onConflict: 'endpoint' }
      )
      .select('updated_at')
      .single();

    if (error) {
      if (error.code === '42501' || error.code === '23505') {
        throw new PushSubscriptionConflictError(undefined, error.code);
      }
      throw new Error('Falha ao persistir inscrição push no banco.');
    }

    return {
      updatedAt: typeof data?.updated_at === 'string' ? data.updated_at : nowIso,
      storage: 'supabase',
    };
  }

  const saved = upsertPushSubscription(input, deps?.filePath);
  return {
    updatedAt: saved.updatedAt,
    storage: 'local',
  };
}

export async function removePushSubscriptionPersistent(
  endpoint: string,
  userId: string,
  stakeId: string,
  deps?: PushStoreDeps
): Promise<{ removed: boolean; forbidden?: boolean; storage: 'supabase' | 'local' }> {
  const cleanEndpoint = endpoint.trim();
  if (!cleanEndpoint) {
    return { removed: false, storage: 'local' };
  }

  const client = await resolvePersistentClient(deps);
  if (client) {
    const { count, error } = await client
      .from('push_subscriptions')
      .delete({ count: 'exact' })
      .eq('endpoint', cleanEndpoint)
      .eq('user_id', userId)
      .eq('stake_id', stakeId);
    if (error) {
      throw new Error('Falha ao remover inscrição push persistida.');
    }
    return {
      removed: (count ?? 0) > 0,
      storage: 'supabase',
    };
  }

  const existing = listPushSubscriptions(undefined, deps?.filePath).find(
    (s) => s.endpoint === cleanEndpoint
  );
  if (existing && existing.userId !== userId) {
    return {
      removed: false,
      forbidden: true,
      storage: 'local',
    };
  }

  const removed = removePushSubscription(cleanEndpoint, deps?.filePath);
  return {
    removed,
    storage: 'local',
  };
}

export function isWebPushServerConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  return Boolean(publicKey && privateKey);
}

export function listPushSubscriptions(
  filter?: { scope?: 'unidade' | 'estaca'; userId?: string; unitId?: string; stakeId?: string },
  filePath: string = getDefaultPushStorePath()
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
  filePath: string = getDefaultPushStorePath()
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
  filePath: string = getDefaultPushStorePath()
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

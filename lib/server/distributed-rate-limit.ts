import { checkRateLimit } from '@/lib/server/conference-forms-security';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  source: 'postgres' | 'memory';
}

export interface RateLimitBucketRow {
  bucket_key: string;
  count: number;
  window_reset_at: string;
}

export interface DistributedRateLimitStore {
  consumeBucket?(
    bucketKey: string,
    maxRequests: number,
    windowMs: number
  ): Promise<{ allowed: boolean; retryAfterSec: number }>;
  getBucket(bucketKey: string): Promise<RateLimitBucketRow | null>;
  upsertBucket(row: RateLimitBucketRow): Promise<void>;
  pruneExpiredBuckets?(cutoffIso: string): Promise<void>;
}

const RATE_LIMIT_PRUNE_INTERVAL_MS = 10 * 60 * 1000;
const RATE_LIMIT_RETENTION_GRACE_MS = 60 * 60 * 1000;
let lastRateLimitPruneAtMs = 0;

export function resetRateLimitPruneClockForTests(): void {
  lastRateLimitPruneAtMs = 0;
}

function maybePruneExpiredBuckets(store: DistributedRateLimitStore, nowMs: number): void {
  if (typeof store.pruneExpiredBuckets !== 'function') return;
  if (nowMs - lastRateLimitPruneAtMs < RATE_LIMIT_PRUNE_INTERVAL_MS) return;
  lastRateLimitPruneAtMs = nowMs;
  const cutoffIso = new Date(nowMs - RATE_LIMIT_RETENTION_GRACE_MS).toISOString();
  void store.pruneExpiredBuckets(cutoffIso).catch(() => {
    // Limpeza oportunista nunca deve impactar disponibilidade ou latência da requisição
  });
}

function createSupabaseRateLimitStore(): DistributedRateLimitStore | null {
  if (!isSupabaseBackendEnabled() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return null;
  }
  const admin = createSupabaseAdminClient();
  return {
    async consumeBucket(bucketKey: string, maxRequests: number, windowMs: number) {
      const { data, error } = await admin.rpc('consume_rate_limit_bucket', {
        p_bucket_key: bucketKey,
        p_max_requests: maxRequests,
        p_window_ms: windowMs,
      });
      if (error || !Array.isArray(data) || data.length === 0) {
        throw error ?? new Error('EMPTY_RATE_LIMIT_RPC_RESPONSE');
      }
      const row = data[0] as { allowed?: unknown; retry_after_sec?: unknown };
      return {
        allowed: Boolean(row.allowed),
        retryAfterSec: Math.max(0, Number(row.retry_after_sec ?? 0)),
      };
    },
    async getBucket(bucketKey: string) {
      const { data, error } = await admin
        .from('rate_limit_buckets')
        .select('bucket_key, count, window_reset_at')
        .eq('bucket_key', bucketKey)
        .maybeSingle();
      if (error || !data) return null;
      return data as RateLimitBucketRow;
    },
    async upsertBucket(row: RateLimitBucketRow) {
      const { error } = await admin
        .from('rate_limit_buckets')
        .upsert(row, { onConflict: 'bucket_key' });
      if (error) {
        throw error;
      }
    },
    async pruneExpiredBuckets(cutoffIso: string) {
      // Aproveita o índice rate_limit_buckets_window_reset_idx (03.04) para proteger 500 MB do Supabase Free ($0)
      await admin
        .from('rate_limit_buckets')
        .delete()
        .lt('window_reset_at', cutoffIso);
    },
  };
}

/**
 * Rate limiter distribuido 100% gratuito usando public.rate_limit_buckets no PostgreSQL
 * (sem depender de Redis/Upstash pago). Prioriza RPC atomica `consume_rate_limit_bucket`
 * (1 RTT, sem TOCTOU), agenda limpeza oportunista gratuita e degrada com seguranca.
 */
export async function checkDistributedRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  options?: {
    store?: DistributedRateLimitStore | null;
    now?: number;
  }
): Promise<RateLimitResult> {
  const nowMs = options?.now ?? Date.now();
  const store = options && 'store' in options ? options.store : createSupabaseRateLimitStore();

  if (store) {
    maybePruneExpiredBuckets(store, nowMs);

    if (typeof store.consumeBucket === 'function') {
      try {
        const result = await store.consumeBucket(bucketKey, maxRequests, windowMs);
        return { ...result, source: 'postgres' };
      } catch {
        // Fallback seguro para SELECT+UPSERT caso a RPC ainda nao esteja disponivel
      }
    }

    try {
      const existing = await store.getBucket(bucketKey);
      const existingResetMs = existing ? Date.parse(existing.window_reset_at) : 0;

      if (!existing || Number.isNaN(existingResetMs) || existingResetMs <= nowMs) {
        await store.upsertBucket({
          bucket_key: bucketKey,
          count: 1,
          window_reset_at: new Date(nowMs + windowMs).toISOString(),
        });
        return { allowed: true, retryAfterSec: 0, source: 'postgres' };
      }

      if (existing.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((existingResetMs - nowMs) / 1000));
        return { allowed: false, retryAfterSec, source: 'postgres' };
      }

      await store.upsertBucket({
        bucket_key: bucketKey,
        count: existing.count + 1,
        window_reset_at: existing.window_reset_at,
      });
      return { allowed: true, retryAfterSec: 0, source: 'postgres' };
    } catch {
      // Degrada para memoria local para nao causar indisponibilidade em falha transitoria
    }
  }

  const mem = checkRateLimit(bucketKey, maxRequests, windowMs, nowMs);
  return { ...mem, source: 'memory' };
}

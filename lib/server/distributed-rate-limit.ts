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
  getBucket(bucketKey: string): Promise<RateLimitBucketRow | null>;
  upsertBucket(row: RateLimitBucketRow): Promise<void>;
}

function createSupabaseRateLimitStore(): DistributedRateLimitStore | null {
  if (!isSupabaseBackendEnabled() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return null;
  }
  const admin = createSupabaseAdminClient();
  return {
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
  };
}

/**
 * Rate limiter distribuido 100% gratuito usando public.rate_limit_buckets no PostgreSQL
 * (sem depender de Redis/Upstash pago). Degrada com seguranca para memoria local quando
 * NEXT_PUBLIC_DATA_BACKEND !== 'supabase', SUPABASE_SERVICE_ROLE_KEY nao estiver
 * configurada ou houver falha transitoria de rede.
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

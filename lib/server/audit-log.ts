import { redactSensitiveText } from '@/lib/server/safe-logger';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SENSITIVE_AUDIT_KEY_REGEX =
  /(password|secret|token|authorization|cookie|email|phone|key|cpf|birth|ministration|pastoral|address|full_?name|member_?name)/i;

export interface AuditLogRow {
  stake_id: string;
  unit_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, string | number | boolean | null>;
}

export interface ServerAuditLogEntry {
  stakeId: string;
  unitId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface WriteServerAuditLogDeps {
  insert?: (row: AuditLogRow) => Promise<void>;
}

export type WriteServerAuditLogResult =
  | { written: true }
  | { written: false; reason: 'invalid_stake_id' | 'backend_disabled' | 'error' };

function isUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, string | number | boolean | null> {
  if (!metadata) return {};
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_AUDIT_KEY_REGEX.test(key)) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (typeof value === 'string') {
      clean[key] = redactSensitiveText(value);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      clean[key] = value;
    } else {
      clean[key] = redactSensitiveText(String(value));
    }
  }
  return clean;
}

export async function writeServerAuditLog(
  entry: ServerAuditLogEntry,
  deps?: WriteServerAuditLogDeps
): Promise<WriteServerAuditLogResult> {
  if (!isUuid(entry.stakeId)) {
    return { written: false, reason: 'invalid_stake_id' };
  }

  const row: AuditLogRow = {
    stake_id: entry.stakeId.trim(),
    unit_id: isUuid(entry.unitId) ? entry.unitId.trim() : null,
    actor_user_id: isUuid(entry.actorUserId) ? entry.actorUserId.trim() : null,
    action: redactSensitiveText(entry.action).slice(0, 120) || 'UNKNOWN_ACTION',
    entity_type: redactSensitiveText(entry.entityType).slice(0, 80) || 'unknown',
    entity_id: isUuid(entry.entityId) ? entry.entityId.trim() : null,
    metadata: sanitizeAuditMetadata(entry.metadata),
  };

  if (deps?.insert) {
    try {
      await deps.insert(row);
      return { written: true };
    } catch {
      return { written: false, reason: 'error' };
    }
  }

  if (!isSupabaseBackendEnabled() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return { written: false, reason: 'backend_disabled' };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('audit_logs').insert(row);
    if (error) {
      return { written: false, reason: 'error' };
    }
    return { written: true };
  } catch {
    return { written: false, reason: 'error' };
  }
}

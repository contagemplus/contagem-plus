import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { writeServerAuditLog } from '@/lib/server/audit-log';
import {
  assertServerUnitAccess,
  resolveServerCardAccess,
  resolveServerSession,
  type AuthGuardDeps,
  type VerifiedServerSession,
} from '@/lib/server/auth-guard';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { isCrossSiteOrMismatchedOrigin, isValidUuid } from '@/lib/server/leader-accounts';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import { RETROACTIVE_EXPIRATION_MS } from '@/lib/services/retroactive-attendance';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import type { RetroactivePermission } from '@/lib/types';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_REASON_LENGTH = 300;
const DEFAULT_REASON = 'Autorizado pela Estaca';

export interface RetroactivePermissionDbRow {
  id: string;
  stake_id: string;
  unit_id: string;
  created_by?: string | null;
  target_sunday: string;
  reason: string | null;
  status: 'active' | 'used' | 'expired' | 'revoked';
  expires_at: string;
  used_at: string | null;
  used_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PublicRetroactivePermissionDto {
  id: string;
  stakeId: string;
  unitId: string;
  unitName?: string;
  targetSunday: string;
  reason: string;
  status: 'active' | 'used' | 'expired' | 'revoked';
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
}

export interface RetroactivePermissionsStore {
  getUnitInStake: (unitId: string, stakeId: string) => Promise<{
    id: string;
    name: string;
    active: boolean;
  } | null>;
  listUnitsByStake: (stakeId: string) => Promise<Array<{ id: string; name: string }>>;
  listByStake: (stakeId: string) => Promise<RetroactivePermissionDbRow[]>;
  getByIdInStake: (id: string, stakeId: string) => Promise<RetroactivePermissionDbRow | null>;
  getByTokenHashInStake: (
    tokenHash: string,
    stakeId: string
  ) => Promise<RetroactivePermissionDbRow | null>;
  insertPermission: (row: {
    stake_id: string;
    unit_id: string;
    created_by: string;
    token_hash: string;
    target_sunday: string;
    reason: string;
    status: 'active';
    expires_at: string;
  }) => Promise<
    | { ok: true; row: RetroactivePermissionDbRow }
    | { ok: false; error: string }
  >;
  updateStatusInStake: (
    id: string,
    stakeId: string,
    status: 'revoked' | 'expired',
    expectedCurrentStatus?: 'active'
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  writeAuditLog: (entry: {
    stakeId: string;
    unitId: string;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
}

export interface RetroactivePermissionsDeps extends AuthGuardDeps {
  rateLimitChecker?: typeof checkDistributedRateLimit;
  store?: RetroactivePermissionsStore;
  nowDate?: () => Date;
  generateToken?: () => string;
}

export function hashRetroactiveToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

function generateRawRetroactiveToken(): string {
  return `ret_${crypto.randomBytes(24).toString('hex')}`;
}

export function normalizeTargetSunday(
  raw: unknown,
  now: Date
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Informe a data do domingo.' };
  }
  const trimmed = raw.trim();
  const match = ISO_DATE_REGEX.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Data inválida. Use o formato AAAA-MM-DD.' };
  }
  const [, yStr, mStr, dStr] = match;
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const candidate = new Date(year, month - 1, day, 12, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { ok: false, error: 'Data selecionada inexistente.' };
  }
  if (candidate.getDay() !== 0) {
    return { ok: false, error: 'A data selecionada precisa ser um domingo.' };
  }
  const todayMidday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  if (candidate.getTime() > todayMidday.getTime()) {
    return { ok: false, error: 'Não é possível gerar liberação retroativa para um domingo futuro.' };
  }
  return { ok: true, value: `${yStr}-${mStr}-${dStr}` };
}

function toEffectiveStatus(
  row: Pick<RetroactivePermissionDbRow, 'status' | 'expires_at'>,
  nowMs: number
): RetroactivePermission['status'] {
  if (row.status === 'active') {
    const expiresMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresMs) || nowMs >= expiresMs) {
      return 'expired';
    }
  }
  return row.status;
}

function toPublicDto(
  row: RetroactivePermissionDbRow,
  nowMs: number,
  unitName?: string
): PublicRetroactivePermissionDto {
  return {
    id: row.id,
    stakeId: row.stake_id,
    unitId: row.unit_id,
    ...(unitName ? { unitName } : {}),
    targetSunday: String(row.target_sunday).slice(0, 10),
    reason: row.reason || DEFAULT_REASON,
    status: toEffectiveStatus(row, nowMs),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    ...(row.used_at ? { usedAt: row.used_at } : {}),
  };
}

function createDefaultStore(): RetroactivePermissionsStore {
  const admin = createSupabaseAdminClient();
  const selectCols =
    'id, stake_id, unit_id, target_sunday, reason, status, expires_at, used_at, created_at';

  return {
    async getUnitInStake(unitId, stakeId) {
      const { data } = await admin
        .from('units')
        .select('id, name, active')
        .eq('id', unitId)
        .eq('stake_id', stakeId)
        .maybeSingle();
      if (!data) return null;
      return {
        id: String(data.id),
        name: String(data.name),
        active: data.active !== false,
      };
    },
    async listUnitsByStake(stakeId) {
      const { data } = await admin
        .from('units')
        .select('id, name')
        .eq('stake_id', stakeId);
      return (data || []).map((u) => ({ id: String(u.id), name: String(u.name) }));
    },
    async listByStake(stakeId) {
      const { data } = await admin
        .from('retroactive_permissions')
        .select(selectCols)
        .eq('stake_id', stakeId)
        .order('created_at', { ascending: false })
        .limit(100);
      return (data || []) as RetroactivePermissionDbRow[];
    },
    async getByIdInStake(id, stakeId) {
      const { data } = await admin
        .from('retroactive_permissions')
        .select(selectCols)
        .eq('id', id)
        .eq('stake_id', stakeId)
        .maybeSingle();
      return (data as RetroactivePermissionDbRow | null) ?? null;
    },
    async getByTokenHashInStake(tokenHash, stakeId) {
      const { data } = await admin
        .from('retroactive_permissions')
        .select(selectCols)
        .eq('stake_id', stakeId)
        .eq('token_hash', tokenHash)
        .maybeSingle();
      return (data as RetroactivePermissionDbRow | null) ?? null;
    },
    async insertPermission(row) {
      const { data, error } = await admin
        .from('retroactive_permissions')
        .insert(row)
        .select(selectCols)
        .single();
      if (error || !data) {
        return { ok: false, error: 'Não foi possível gravar a liberação retroativa no servidor.' };
      }
      return { ok: true, row: data as RetroactivePermissionDbRow };
    },
    async updateStatusInStake(id, stakeId, status, expectedCurrentStatus) {
      let query = admin
        .from('retroactive_permissions')
        .update({ status })
        .eq('id', id)
        .eq('stake_id', stakeId);
      if (expectedCurrentStatus) {
        query = query.eq('status', expectedCurrentStatus);
      }
      const { error } = await query;
      if (error) {
        return { ok: false, error: 'Não foi possível atualizar o status da liberação retroativa.' };
      }
      return { ok: true };
    },
    async writeAuditLog(entry) {
      await writeServerAuditLog({
        stakeId: entry.stakeId,
        unitId: entry.unitId,
        actorUserId: entry.actorUserId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata,
      });
    },
  };
}

async function authorizeRetroactiveManager(
  request: NextRequest,
  deps: RetroactivePermissionsDeps | undefined,
  requiredLevel: 'visualizar' | 'alterar',
  rateKey: string,
  maxRequests: number,
  checkOrigin = false
): Promise<{ ok: true; session: VerifiedServerSession } | { ok: false; response: NextResponse }> {
  if (checkOrigin && isCrossSiteOrMismatchedOrigin(request)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Origem não autorizada.' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Operação disponível somente com backend Supabase ativo.' },
        { status: 501, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const resolved = await resolveServerSession(request, deps);
  if (!resolved.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: resolved.error },
        { status: resolved.status, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (!resolveServerCardAccess(resolved.session, 'gestao', 'frequencia_retroativa', requiredLevel)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Você não tem permissão para gerenciar liberações de frequência retroativa.' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(
    `${rateKey}:${resolved.session.userId}:${ip}`,
    maxRequests,
    15 * 60 * 1000
  );
  if (!limit.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Muitas tentativas. Aguarde um instante e tente novamente.' },
        {
          status: 429,
          headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
        }
      ),
    };
  }

  return { ok: true, session: resolved.session };
}

export async function handleListRetroactivePermissions(
  request: NextRequest,
  deps?: RetroactivePermissionsDeps
): Promise<NextResponse> {
  const auth = await authorizeRetroactiveManager(request, deps, 'visualizar', 'retro-list', 60, false);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const store = deps?.store ?? createDefaultStore();
  const [rows, units] = await Promise.all([
    store.listByStake(session.stakeId),
    store.listUnitsByStake(session.stakeId),
  ]);
  const unitNameById = new Map(units.map((u) => [u.id, u.name]));
  const nowMs = (deps?.nowDate ?? (() => new Date()))().getTime();

  const permissions = rows.map((row) =>
    toPublicDto(row, nowMs, unitNameById.get(row.unit_id))
  );

  return NextResponse.json({ ok: true, permissions }, { headers: NO_STORE_HEADERS });
}

export async function handleCreateRetroactivePermission(
  request: NextRequest,
  deps?: RetroactivePermissionsDeps
): Promise<NextResponse> {
  const auth = await authorizeRetroactiveManager(request, deps, 'alterar', 'retro-create', 30, true);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;
  const unitId = typeof body.unitId === 'string' ? body.unitId.trim() : '';
  if (!isValidUuid(unitId)) {
    return NextResponse.json(
      { error: 'Selecione uma unidade válida.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const now = (deps?.nowDate ?? (() => new Date()))();
  const sundayCheck = normalizeTargetSunday(body.targetSunday, now);
  if (!sundayCheck.ok) {
    return NextResponse.json(
      { error: sundayCheck.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawReason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const reason = (rawReason || DEFAULT_REASON).slice(0, MAX_REASON_LENGTH);

  const store = deps?.store ?? createDefaultStore();
  const unit = await store.getUnitInStake(unitId, session.stakeId);
  if (!unit || !unit.active) {
    return NextResponse.json(
      { error: 'Unidade selecionada não encontrada ou inativa nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const rawToken = (deps?.generateToken ?? generateRawRetroactiveToken)();
  const tokenHash = hashRetroactiveToken(rawToken);
  const expiresAt = new Date(now.getTime() + RETROACTIVE_EXPIRATION_MS).toISOString();

  const insertRes = await store.insertPermission({
    stake_id: session.stakeId,
    unit_id: unit.id,
    created_by: session.userId,
    token_hash: tokenHash,
    target_sunday: sundayCheck.value,
    reason,
    status: 'active',
    expires_at: expiresAt,
  });

  if (!insertRes.ok) {
    return NextResponse.json(
      { error: insertRes.error },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  await store.writeAuditLog({
    stakeId: session.stakeId,
    unitId: unit.id,
    actorUserId: session.userId,
    action: 'RETROACTIVE_PERMISSION_CREATED',
    entityType: 'retroactive_permission',
    entityId: insertRes.row.id,
    metadata: {
      targetSunday: sundayCheck.value,
      expiresAt,
    },
  });

  const directPath = `/unidade/frequencia/nova?date=${sundayCheck.value}&retroativo=true&unitId=${encodeURIComponent(unit.id)}&token=${encodeURIComponent(rawToken)}`;

  return NextResponse.json(
    {
      ok: true,
      permission: toPublicDto(insertRes.row, now.getTime(), unit.name),
      token: rawToken,
      directPath,
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}

export async function handleRevokeRetroactivePermission(
  request: NextRequest,
  permissionId: string,
  deps?: RetroactivePermissionsDeps
): Promise<NextResponse> {
  const auth = await authorizeRetroactiveManager(request, deps, 'alterar', 'retro-revoke', 30, true);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isValidUuid(permissionId)) {
    return NextResponse.json(
      { error: 'Identificador de liberação inválido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 4 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  if (parsedBody.data.action !== 'revoke') {
    return NextResponse.json(
      { error: 'Ação não suportada.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const store = deps?.store ?? createDefaultStore();
  const existing = await store.getByIdInStake(permissionId, session.stakeId);
  if (!existing) {
    return NextResponse.json(
      { error: 'Liberação retroativa não encontrada nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }
  if (existing.status !== 'active') {
    return NextResponse.json(
      { error: 'Somente liberações ativas podem ser revogadas.' },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const upd = await store.updateStatusInStake(permissionId, session.stakeId, 'revoked', 'active');
  if (!upd.ok) {
    return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  await store.writeAuditLog({
    stakeId: session.stakeId,
    unitId: existing.unit_id,
    actorUserId: session.userId,
    action: 'RETROACTIVE_PERMISSION_REVOKED',
    entityType: 'retroactive_permission',
    entityId: existing.id,
    metadata: { targetSunday: String(existing.target_sunday).slice(0, 10) },
  });

  return NextResponse.json(
    { ok: true, id: existing.id, status: 'revoked' },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleValidateRetroactivePermission(
  request: NextRequest,
  deps?: RetroactivePermissionsDeps
): Promise<NextResponse> {
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { error: 'Validação via servidor disponível somente com backend Supabase ativo.' },
      { status: 501, headers: NO_STORE_HEADERS }
    );
  }

  const resolved = await resolveServerSession(request, deps);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: resolved.error },
      { status: resolved.status, headers: NO_STORE_HEADERS }
    );
  }
  const { session } = resolved;

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`retro-validate:${session.userId}:${ip}`, 60, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde um instante e tente novamente.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  const rawToken = request.nextUrl.searchParams.get('token')?.trim() || '';
  const queryUnitId = request.nextUrl.searchParams.get('unitId')?.trim() || '';
  const queryDate = request.nextUrl.searchParams.get('date')?.trim() || '';

  if (!rawToken) {
    return NextResponse.json(
      { valid: false, reason: 'missing_token' },
      { headers: NO_STORE_HEADERS }
    );
  }

  const store = deps?.store ?? createDefaultStore();
  const tokenHash = hashRetroactiveToken(rawToken);
  const row = await store.getByTokenHashInStake(tokenHash, session.stakeId);
  if (!row) {
    return NextResponse.json(
      { valid: false, reason: 'not_found' },
      { headers: NO_STORE_HEADERS }
    );
  }

  const access = assertServerUnitAccess(session, session.stakeId, row.unit_id, 'full');
  if (!access.ok) {
    return NextResponse.json(
      { valid: false, reason: 'forbidden' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const nowMs = (deps?.nowDate ?? (() => new Date()))().getTime();
  if (row.status === 'used') {
    return NextResponse.json(
      { valid: false, reason: 'used' },
      { headers: NO_STORE_HEADERS }
    );
  }
  if (row.status === 'revoked') {
    return NextResponse.json(
      { valid: false, reason: 'revoked' },
      { headers: NO_STORE_HEADERS }
    );
  }
  const effectiveStatus = toEffectiveStatus(row, nowMs);
  if (effectiveStatus === 'expired') {
    if (row.status === 'active') {
      await store
        .updateStatusInStake(row.id, session.stakeId, 'expired', 'active')
        .catch(() => undefined);
    }
    return NextResponse.json(
      { valid: false, reason: 'expired' },
      { headers: NO_STORE_HEADERS }
    );
  }

  const normalizedSunday = String(row.target_sunday).slice(0, 10);
  if (queryUnitId && row.unit_id !== queryUnitId) {
    return NextResponse.json(
      { valid: false, reason: 'unit_mismatch' },
      { headers: NO_STORE_HEADERS }
    );
  }
  if (queryDate && normalizedSunday !== queryDate) {
    return NextResponse.json(
      { valid: false, reason: 'date_mismatch' },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      valid: true,
      permission: toPublicDto(row, nowMs),
    },
    { headers: NO_STORE_HEADERS }
  );
}

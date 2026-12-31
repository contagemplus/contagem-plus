import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  STAKE_PRESIDENCY_CALLINGS,
  hasMissionaryHighCouncilResponsibility,
} from '@/lib/constants/account-management';
import { writeServerAuditLog } from '@/lib/server/audit-log';
import {
  isCrossSiteRequest,
  resolveServerCardAccess,
  resolveServerSession,
  type AuthGuardDeps,
  type VerifiedServerSession,
} from '@/lib/server/auth-guard';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import type {
  HighCouncilUnitsScope,
  ModuleCardAccessLevel,
  UnitAccessScope,
} from '@/lib/types';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const INVITE_TTL_MS = 2 * 60 * 60 * 1000;
const PENDING_EMAIL_DOMAIN = '@pending.contagem.invalid';
const ALLOWED_CARD_LEVELS = new Set<ModuleCardAccessLevel>([
  'alterar',
  'visualizar',
  'indisponivel',
]);

export interface LeaderProfileDbRow {
  id: string;
  stake_id: string;
  unit_id: string | null;
  member_id: string | null;
  username: string;
  email: string;
  role: 'estaca' | 'unidade';
  calling_title: string | null;
  access_mode: 'geral' | 'restrito';
  unit_access_scope: UnitAccessScope | null;
  unit_full_access: boolean;
  permissions_override: {
    modules?: {
      conselho?: Record<string, ModuleCardAccessLevel>;
      gestao?: Record<string, ModuleCardAccessLevel>;
    };
    highCouncilUnitScope?: HighCouncilUnitsScope;
    highCouncilMissionaryScope?: HighCouncilUnitsScope;
  } | null;
  status: 'pending' | 'active' | 'inactive';
  is_system_admin?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LeaderAccountsStore {
  getMemberInStake: (memberId: string, stakeId: string) => Promise<{
    id: string;
    fullName: string;
    unitId: string | null;
  } | null>;
  getUnitInStake: (unitId: string, stakeId: string) => Promise<{
    id: string;
    name: string;
  } | null>;
  listActiveUnitIdsInStake?: (stakeId: string) => Promise<string[]>;
  getStakeSumoProfileUnitId?: (stakeId: string, memberId: string) => Promise<string | null>;
  findProfileByMemberInStake: (memberId: string, stakeId: string) => Promise<{
    id: string;
    status: 'pending' | 'active' | 'inactive';
  } | null>;
  findProfileByUsernameInStake: (username: string, stakeId: string) => Promise<{
    id: string;
  } | null>;
  getProfileByIdInStake: (profileId: string, stakeId: string) => Promise<LeaderProfileDbRow | null>;
  createAuthUser: (params: {
    email: string;
    password: string;
  }) => Promise<{ ok: true; userId: string } | { ok: false; error: string }>;
  deleteAuthUser: (userId: string) => Promise<void>;
  setAuthUserBanned: (userId: string, banned: boolean) => Promise<void>;
  insertProfile: (row: {
    id: string;
    stake_id: string;
    unit_id: string | null;
    member_id: string;
    username: string;
    email: string;
    role: 'estaca' | 'unidade';
    calling_title: string;
    access_mode: 'geral' | 'restrito';
    unit_access_scope: UnitAccessScope | null;
    unit_full_access: boolean;
    permissions_override: LeaderProfileDbRow['permissions_override'];
    status: 'pending';
    is_system_admin: false;
  }) => Promise<{ ok: true; createdAt: string } | { ok: false; error: string }>;
  updateProfile: (
    profileId: string,
    stakeId: string,
    patch: Partial<{
      role: 'estaca' | 'unidade';
      unit_id: string | null;
      calling_title: string;
      access_mode: 'geral' | 'restrito';
      unit_access_scope: UnitAccessScope | null;
      unit_full_access: boolean;
      permissions_override: LeaderProfileDbRow['permissions_override'];
      status: 'pending' | 'active' | 'inactive';
    }>
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  replaceUserDelegations: (params: {
    userId: string;
    stakeId: string;
    unitIds: string[];
    grantedBy: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  cancelPendingInvites: (profileId: string, stakeId: string) => Promise<void>;
  insertInvite: (params: {
    stakeId: string;
    profileId: string;
    createdBy: string;
    tokenHash: string;
    expiresAt: string;
  }) => Promise<{ ok: true; id: string; createdAt: string } | { ok: false; error: string }>;
  upsertStakeSumoProfile?: (params: {
    stakeId: string;
    memberId: string;
    unitId: string | null;
    quorumType: 'unidade' | 'quorum_elderes';
    supportDateIso: string | null;
    responsibilities: string[];
    isAuditor: boolean;
    counselorTitle: string | null;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  deleteStakeSumoProfileByMember?: (params: {
    stakeId: string;
    memberId: string;
  }) => Promise<void>;
  syncUnitSumoCalling?: (params: {
    stakeId: string;
    memberId: string;
    memberName: string;
    memberUnitId: string | null;
    memberUnitName: string | null;
    targetUnitId: string | null;
    assignmentType: 'unidade' | 'quorum_elderes';
    supportDateIso: string | null;
  }) => Promise<void>;
  updateMemberPhone?: (params: {
    stakeId: string;
    memberId: string;
    phone: string;
  }) => Promise<void>;
  writeAuditLog: (entry: {
    stakeId: string;
    unitId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
}

export interface LeaderAccountsDeps extends AuthGuardDeps {
  rateLimitChecker?: typeof checkDistributedRateLimit;
  store?: LeaderAccountsStore;
  nowDate?: () => Date;
  generateToken?: () => string;
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isStakePresidencyOrSecretaryCalling(callingTitle: string): boolean {
  const normalized = callingTitle.trim().toLocaleLowerCase('pt-BR');
  return STAKE_PRESIDENCY_CALLINGS.some(
    (c) => c.trim().toLocaleLowerCase('pt-BR') === normalized
  );
}

export function hashInviteToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim(), 'utf8').digest('hex');
}

function generateRawInviteToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function buildPendingPlaceholderEmail(): string {
  return `pending.${crypto.randomUUID()}${PENDING_EMAIL_DOMAIN}`;
}

function generateUnusableRandomPassword(): string {
  return `${crypto.randomBytes(32).toString('base64url')}A1!`;
}

export function parseSupportDateToIso(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() === year && check.getMonth() === month - 1 && check.getDate() === day) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() === year && check.getMonth() === month - 1 && check.getDate() === day) {
      return `${y}-${m}-${d}`;
    }
  }
  return null;
}

export function sanitizeHighCouncilDetails(raw: unknown): {
  responsibleUnitId: string | null;
  assignmentType: 'unidade' | 'quorum_elderes';
  counselorTitle: string | null;
  responsibilities: string[];
  isAuditor: boolean;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      responsibleUnitId: null,
      assignmentType: 'unidade',
      counselorTitle: null,
      responsibilities: [],
      isAuditor: false,
    };
  }
  const obj = raw as Record<string, unknown>;
  const responsibleUnitId = isValidUuid(obj.responsibleUnitId) ? obj.responsibleUnitId.trim() : null;
  const assignmentType: 'unidade' | 'quorum_elderes' =
    obj.assignmentType === 'quorum_elderes' ? 'quorum_elderes' : 'unidade';
  const rawCounselor =
    typeof obj.responsibleCounselorTitle === 'string'
      ? obj.responsibleCounselorTitle.trim().slice(0, 120)
      : '';
  const responsibilities = Array.isArray(obj.responsibilities)
    ? Array.from(
        new Set(
          obj.responsibilities
            .map((r) => (typeof r === 'string' ? r.trim() : ''))
            .filter((r) => r.length > 0 && r.length <= 100)
        )
      ).slice(0, 40)
    : [];
  return {
    responsibleUnitId,
    assignmentType,
    counselorTitle: rawCounselor || null,
    responsibilities,
    isAuditor: Boolean(obj.isAuditor),
  };
}

export function isCrossSiteOrMismatchedOrigin(request: NextRequest): boolean {
  if (isCrossSiteRequest(request)) return true;
  const originHeader = request.headers.get('origin');
  if (!originHeader) return false;
  try {
    const incomingOrigin = new URL(originHeader).origin;
    const expectedOrigins = new Set<string>([request.nextUrl.origin]);
    const host = request.headers.get('host');
    if (host) {
      expectedOrigins.add(`${request.nextUrl.protocol}//${host}`);
    }
    const fwdHost = request.headers.get('x-forwarded-host');
    const fwdProto = request.headers.get('x-forwarded-proto') || request.nextUrl.protocol.replace(':', '');
    if (fwdHost) {
      expectedOrigins.add(`${fwdProto}://${fwdHost}`);
    }
    return !expectedOrigins.has(incomingOrigin);
  } catch {
    return true;
  }
}

function sanitizeCardLevelMap(raw: unknown): Record<string, ModuleCardAccessLevel> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, ModuleCardAccessLevel> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === 'string' && k.length > 0 && k.length <= 64 && ALLOWED_CARD_LEVELS.has(v as ModuleCardAccessLevel)) {
      clean[k] = v as ModuleCardAccessLevel;
    }
  }
  return clean;
}

function parseHighCouncilUnitsScope(value: unknown): HighCouncilUnitsScope | undefined {
  if (value === 'all_units' || value === 'assigned_unit') {
    return value;
  }
  return undefined;
}

function sanitizePermissionsOverride(
  rawModules: unknown,
  extras?: {
    highCouncilUnitScope?: HighCouncilUnitsScope;
    highCouncilMissionaryScope?: HighCouncilUnitsScope;
  }
): LeaderProfileDbRow['permissions_override'] {
  const hasModules = Boolean(
    rawModules && typeof rawModules === 'object' && !Array.isArray(rawModules)
  );
  const hasExtras = Boolean(
    extras?.highCouncilUnitScope || extras?.highCouncilMissionaryScope
  );
  if (!hasModules && !hasExtras) {
    return null;
  }
  const obj = hasModules ? (rawModules as Record<string, unknown>) : {};
  const conselho = sanitizeCardLevelMap(obj.conselho);
  const gestao = sanitizeCardLevelMap(obj.gestao);
  return {
    modules: { conselho, gestao },
    ...(extras?.highCouncilUnitScope
      ? { highCouncilUnitScope: extras.highCouncilUnitScope }
      : {}),
    ...(extras?.highCouncilMissionaryScope
      ? { highCouncilMissionaryScope: extras.highCouncilMissionaryScope }
      : {}),
  };
}

function createDefaultStore(): LeaderAccountsStore {
  const admin = createSupabaseAdminClient();
  return {
    async getMemberInStake(memberId, stakeId) {
      const { data } = await admin
        .from('members')
        .select('id, full_name, unit_id')
        .eq('id', memberId)
        .eq('stake_id', stakeId)
        .is('archived_at', null)
        .maybeSingle();
      if (!data) return null;
      return {
        id: String(data.id),
        fullName: String(data.full_name),
        unitId: data.unit_id ? String(data.unit_id) : null,
      };
    },
    async getUnitInStake(unitId, stakeId) {
      const { data } = await admin
        .from('units')
        .select('id, name')
        .eq('id', unitId)
        .eq('stake_id', stakeId)
        .maybeSingle();
      if (!data) return null;
      return { id: String(data.id), name: String(data.name) };
    },
    async listActiveUnitIdsInStake(stakeId) {
      const { data } = await admin
        .from('units')
        .select('id')
        .eq('stake_id', stakeId)
        .eq('active', true);
      return (data || []).map((row) => String(row.id));
    },
    async getStakeSumoProfileUnitId(stakeId, memberId) {
      const { data } = await admin
        .from('stake_sumo_profiles')
        .select('unit_id')
        .eq('stake_id', stakeId)
        .eq('member_id', memberId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return data?.unit_id ? String(data.unit_id) : null;
    },
    async findProfileByMemberInStake(memberId, stakeId) {
      const { data } = await admin
        .from('user_profiles')
        .select('id, status')
        .eq('stake_id', stakeId)
        .eq('member_id', memberId)
        .in('status', ['pending', 'active'])
        .maybeSingle();
      if (!data) return null;
      return {
        id: String(data.id),
        status: data.status as 'pending' | 'active' | 'inactive',
      };
    },
    async findProfileByUsernameInStake(username, stakeId) {
      const { data } = await admin
        .from('user_profiles')
        .select('id')
        .eq('stake_id', stakeId)
        .eq('username', username)
        .maybeSingle();
      if (!data) return null;
      return { id: String(data.id) };
    },
    async getProfileByIdInStake(profileId, stakeId) {
      const { data } = await admin
        .from('user_profiles')
        .select(
          'id, stake_id, unit_id, member_id, username, email, role, calling_title, access_mode, unit_access_scope, unit_full_access, permissions_override, status, is_system_admin, created_at, updated_at'
        )
        .eq('id', profileId)
        .eq('stake_id', stakeId)
        .maybeSingle();
      return (data as LeaderProfileDbRow | null) ?? null;
    },
    async createAuthUser(params) {
      const { data, error } = await admin.auth.admin.createUser({
        email: params.email,
        password: params.password,
        email_confirm: false,
      });
      if (error || !data?.user?.id) {
        return { ok: false, error: 'Não foi possível criar o acesso no servidor de autenticação.' };
      }
      return { ok: true, userId: data.user.id };
    },
    async deleteAuthUser(userId) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    },
    async setAuthUserBanned(userId, banned) {
      await admin.auth.admin.updateUserById(userId, {
        ban_duration: banned ? '876000h' : 'none',
      });
    },
    async insertProfile(row) {
      const { data, error } = await admin
        .from('user_profiles')
        .insert(row)
        .select('created_at')
        .single();
      if (error || !data) {
        return { ok: false, error: 'Não foi possível gravar o perfil do líder.' };
      }
      return { ok: true, createdAt: String(data.created_at || new Date().toISOString()) };
    },
    async updateProfile(profileId, stakeId, patch) {
      const { error } = await admin
        .from('user_profiles')
        .update(patch)
        .eq('id', profileId)
        .eq('stake_id', stakeId);
      if (error) {
        return { ok: false, error: 'Não foi possível atualizar o perfil da conta.' };
      }
      return { ok: true };
    },
    async replaceUserDelegations({ userId, stakeId, unitIds, grantedBy }) {
      const { error: delErr } = await admin
        .from('user_unit_delegations')
        .delete()
        .eq('user_id', userId)
        .eq('stake_id', stakeId);
      if (delErr) {
        return { ok: false, error: 'Não foi possível atualizar as delegações de unidade.' };
      }
      if (unitIds.length === 0) {
        return { ok: true };
      }
      const rows = Array.from(new Set(unitIds)).map((unitId) => ({
        user_id: userId,
        unit_id: unitId,
        stake_id: stakeId,
        granted_by: grantedBy,
      }));
      const { error: insErr } = await admin.from('user_unit_delegations').insert(rows);
      if (insErr) {
        return { ok: false, error: 'Não foi possível gravar as delegações de unidade.' };
      }
      return { ok: true };
    },
    async cancelPendingInvites(profileId, stakeId) {
      await admin
        .from('user_invites')
        .update({ status: 'Cancelado' })
        .eq('profile_id', profileId)
        .eq('stake_id', stakeId)
        .eq('status', 'Pendente');
    },
    async insertInvite({ stakeId, profileId, createdBy, tokenHash, expiresAt }) {
      const { data, error } = await admin
        .from('user_invites')
        .insert({
          stake_id: stakeId,
          profile_id: profileId,
          created_by: createdBy,
          token_hash: tokenHash,
          expires_at: expiresAt,
          status: 'Pendente',
        })
        .select('id, created_at')
        .single();
      if (error || !data) {
        return { ok: false, error: 'Não foi possível gerar o convite de ativação.' };
      }
      return {
        ok: true,
        id: String(data.id),
        createdAt: String(data.created_at || new Date().toISOString()),
      };
    },
    async upsertStakeSumoProfile({
      stakeId,
      memberId,
      unitId,
      quorumType,
      supportDateIso,
      responsibilities,
      isAuditor,
      counselorTitle,
    }) {
      const { data: existing } = await admin
        .from('stake_sumo_profiles')
        .select('id')
        .eq('stake_id', stakeId)
        .eq('member_id', memberId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const row = {
        stake_id: stakeId,
        member_id: memberId,
        unit_id: unitId,
        quorum_type: quorumType,
        support_date: supportDateIso,
        responsibilities,
        is_auditor: isAuditor,
        stake_leader_id: counselorTitle,
      };

      if (existing?.id) {
        const { error } = await admin
          .from('stake_sumo_profiles')
          .update(row)
          .eq('id', existing.id)
          .eq('stake_id', stakeId);
        if (error) {
          return { ok: false, error: 'Não foi possível atualizar os dados do Sumo Conselheiro.' };
        }
        return { ok: true };
      }

      const { error } = await admin.from('stake_sumo_profiles').insert(row);
      if (error) {
        return { ok: false, error: 'Não foi possível gravar os dados do Sumo Conselheiro.' };
      }
      return { ok: true };
    },
    async deleteStakeSumoProfileByMember({ stakeId, memberId }) {
      await admin
        .from('stake_sumo_profiles')
        .delete()
        .eq('stake_id', stakeId)
        .eq('member_id', memberId);
    },
    async syncUnitSumoCalling({
      stakeId,
      memberId,
      memberName,
      memberUnitId,
      memberUnitName,
      targetUnitId,
      assignmentType,
      supportDateIso,
    }) {
      const targetTitle = assignmentType === 'quorum_elderes' ? 'QUÓRUM DE ÉLDERES' : 'UNIDADE';

      // Limpa qualquer vaga anterior ocupada por este membro que não corresponda ao novo destino
      const { data: occupied } = await admin
        .from('unit_callings')
        .select('id, unit_id, title')
        .eq('stake_id', stakeId)
        .eq('scope', 'unit')
        .eq('organization', 'Membros do Sumo')
        .eq('member_id', memberId);

      for (const row of occupied || []) {
        const isSameTarget =
          Boolean(targetUnitId) &&
          String(row.unit_id) === targetUnitId &&
          String(row.title || '').trim().toUpperCase() === targetTitle;
        if (!isSameTarget) {
          await admin
            .from('unit_callings')
            .update({
              member_id: null,
              member_name: null,
              member_unit_id: null,
              member_unit_name: null,
              date_assigned: null,
            })
            .eq('id', row.id)
            .eq('stake_id', stakeId);
        }
      }

      if (!targetUnitId) return;

      const { data: targetRow } = await admin
        .from('unit_callings')
        .select('id')
        .eq('stake_id', stakeId)
        .eq('scope', 'unit')
        .eq('unit_id', targetUnitId)
        .eq('organization', 'Membros do Sumo')
        .eq('title', targetTitle)
        .limit(1)
        .maybeSingle();

      const payload = {
        member_id: memberId,
        member_name: memberName,
        member_unit_id: memberUnitId,
        member_unit_name: memberUnitName,
        date_assigned: supportDateIso,
        archived_at: null,
      };

      if (targetRow?.id) {
        await admin
          .from('unit_callings')
          .update(payload)
          .eq('id', targetRow.id)
          .eq('stake_id', stakeId);
      } else {
        await admin.from('unit_callings').insert({
          stake_id: stakeId,
          unit_id: targetUnitId,
          scope: 'unit',
          organization: 'Membros do Sumo',
          title: targetTitle,
          display_order: targetTitle === 'UNIDADE' ? 1 : 2,
          is_custom: false,
          same_as_bispo: false,
          ...payload,
        });
      }
    },
    async updateMemberPhone({ stakeId, memberId, phone }) {
      const cleaned = phone.trim();
      if (!cleaned) return;
      await admin
        .from('members')
        .update({ phone: cleaned })
        .eq('id', memberId)
        .eq('stake_id', stakeId);
    },
    async writeAuditLog(entry) {
      await writeServerAuditLog({
        stakeId: entry.stakeId,
        unitId: entry.unitId ?? undefined,
        actorUserId: entry.actorUserId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata,
      });
    },
  };
}

async function authorizeAccountsManager(
  request: NextRequest,
  deps: LeaderAccountsDeps | undefined,
  rateKey: string,
  maxRequests = 30
): Promise<
  | { ok: true; session: VerifiedServerSession }
  | { ok: false; response: NextResponse }
> {
  if (isCrossSiteOrMismatchedOrigin(request)) {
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

  if (!resolveServerCardAccess(resolved.session, 'gestao', 'gerenciamento_contas', 'alterar')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Você não tem permissão para gerenciar contas de líderes.' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`${rateKey}:${resolved.session.userId}:${ip}`, maxRequests, 15 * 60 * 1000);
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

export async function handleCreateLeaderAccount(
  request: NextRequest,
  deps?: LeaderAccountsDeps
): Promise<NextResponse> {
  const auth = await authorizeAccountsManager(request, deps, 'accounts-create', 30);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 32 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;

  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const accessArea = body.accessArea;
  const callingTitle = typeof body.callingTitle === 'string' ? body.callingTitle.trim() : '';
  const rawUnitId = typeof body.unitId === 'string' ? body.unitId.trim() : '';
  const rawUnitAccessScope = body.unitAccessScope;
  const hcDetails =
    body.highCouncilDetails && typeof body.highCouncilDetails === 'object'
      ? (body.highCouncilDetails as Record<string, unknown>)
      : null;
  const sanitizedHc = sanitizeHighCouncilDetails(hcDetails);
  const supportDateIso = parseSupportDateToIso(body.supportDate);
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';

  if (!isValidUuid(memberId)) {
    return NextResponse.json(
      { error: 'Selecione um membro válido da estaca.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (!USERNAME_REGEX.test(username)) {
    return NextResponse.json(
      { error: 'Nome de usuário inválido. Use de 3 a 40 caracteres (letras minúsculas, números, ponto, traço ou sublinhado).' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (accessArea !== 'estaca' && accessArea !== 'unidade') {
    return NextResponse.json(
      { error: 'Área de acesso inválida.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (!callingTitle || callingTitle.length < 2 || callingTitle.length > 120) {
    return NextResponse.json(
      { error: 'Informe um chamado válido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let unitId: string | null = null;
  let unitAccessScope: UnitAccessScope | null = null;
  if (accessArea === 'unidade') {
    if (!isValidUuid(rawUnitId)) {
      return NextResponse.json(
        { error: 'Selecione uma unidade válida.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    unitId = rawUnitId;
    unitAccessScope =
      rawUnitAccessScope === 'missionary_coordination' ? 'missionary_coordination' : 'full';
  }

  const responsibleUnitId =
    accessArea === 'estaca' &&
    callingTitle === 'Sumo Conselheiro'
      ? sanitizedHc.responsibleUnitId
      : null;

  const store = deps?.store ?? createDefaultStore();
  const member = await store.getMemberInStake(memberId, session.stakeId);
  if (!member) {
    return NextResponse.json(
      { error: 'Membro não encontrado nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const existingMemberProfile = await store.findProfileByMemberInStake(memberId, session.stakeId);
  if (existingMemberProfile) {
    return NextResponse.json(
      { error: 'Este membro já possui uma conta ativa ou pendente de ativação.' },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const existingUsername = await store.findProfileByUsernameInStake(username, session.stakeId);
  if (existingUsername) {
    return NextResponse.json(
      { error: `O usuário "${username}" já está em uso nesta estaca.` },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  if (unitId) {
    const unit = await store.getUnitInStake(unitId, session.stakeId);
    if (!unit) {
      return NextResponse.json(
        { error: 'Unidade selecionada não encontrada nesta estaca.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
  }
  if (responsibleUnitId) {
    const respUnit = await store.getUnitInStake(responsibleUnitId, session.stakeId);
    if (!respUnit) {
      return NextResponse.json(
        { error: 'Unidade de responsabilidade do Sumo Conselheiro não encontrada nesta estaca.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
  }

  const isStakeHighCouncil = accessArea === 'estaca' && callingTitle === 'Sumo Conselheiro';
  const requestedHcUnitScope = isStakeHighCouncil
    ? parseHighCouncilUnitsScope(body.highCouncilUnitScope) ?? 'assigned_unit'
    : undefined;
  const requestedHcMissionaryScope = isStakeHighCouncil
    ? requestedHcUnitScope === 'all_units'
      ? 'all_units'
      : parseHighCouncilUnitsScope(body.highCouncilMissionaryScope) ??
        (hasMissionaryHighCouncilResponsibility(sanitizedHc.responsibilities)
          ? 'all_units'
          : 'assigned_unit')
    : undefined;
  const initialPermissionsOverride: LeaderProfileDbRow['permissions_override'] =
    isStakeHighCouncil
      ? {
          modules: { conselho: {}, gestao: {} },
          highCouncilUnitScope: requestedHcUnitScope,
          highCouncilMissionaryScope: requestedHcMissionaryScope,
        }
      : null;

  const isStakeGeneral = accessArea === 'estaca' && isStakePresidencyOrSecretaryCalling(callingTitle);
  const accessMode: 'geral' | 'restrito' = isStakeGeneral ? 'geral' : 'restrito';
  const unitFullAccess =
    accessArea === 'unidade'
      ? unitAccessScope === 'full'
      : isStakeGeneral || isStakeHighCouncil;

  const authRes = await store.createAuthUser({
    email: buildPendingPlaceholderEmail(),
    password: generateUnusableRandomPassword(),
  });
  if (!authRes.ok) {
    return NextResponse.json({ error: authRes.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const profileRes = await store.insertProfile({
    id: authRes.userId,
    stake_id: session.stakeId,
    unit_id: unitId,
    member_id: member.id,
    username,
    email: buildPendingPlaceholderEmail(),
    role: accessArea,
    calling_title: callingTitle,
    access_mode: accessMode,
    unit_access_scope: unitAccessScope,
    unit_full_access: unitFullAccess,
    permissions_override: initialPermissionsOverride,
    status: 'pending',
    is_system_admin: false,
  });

  if (!profileRes.ok) {
    await store.deleteAuthUser(authRes.userId);
    return NextResponse.json({ error: profileRes.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const initialDelegatedUnitIds =
    isStakeHighCouncil && requestedHcUnitScope === 'all_units' && store.listActiveUnitIdsInStake
      ? await store.listActiveUnitIdsInStake(session.stakeId)
      : responsibleUnitId
        ? [responsibleUnitId]
        : [];
  if (initialDelegatedUnitIds.length > 0) {
    const delRes = await store.replaceUserDelegations({
      userId: authRes.userId,
      stakeId: session.stakeId,
      unitIds: initialDelegatedUnitIds,
      grantedBy: session.userId,
    });
    if (!delRes.ok) {
      await store.deleteAuthUser(authRes.userId);
      return NextResponse.json({ error: delRes.error }, { status: 500, headers: NO_STORE_HEADERS });
    }
  }

  if (rawPhone && store.updateMemberPhone) {
    await store
      .updateMemberPhone({
        stakeId: session.stakeId,
        memberId: member.id,
        phone: rawPhone,
      })
      .catch(() => undefined);
  }

  if (accessArea === 'estaca' && callingTitle === 'Sumo Conselheiro') {
    if (store.upsertStakeSumoProfile) {
      const sumoRes = await store.upsertStakeSumoProfile({
        stakeId: session.stakeId,
        memberId: member.id,
        unitId: responsibleUnitId,
        quorumType: sanitizedHc.assignmentType,
        supportDateIso,
        responsibilities: sanitizedHc.responsibilities,
        isAuditor: sanitizedHc.isAuditor,
        counselorTitle: sanitizedHc.counselorTitle,
      });
      if (!sumoRes.ok) {
        await store.deleteAuthUser(authRes.userId);
        return NextResponse.json({ error: sumoRes.error }, { status: 500, headers: NO_STORE_HEADERS });
      }
    }
    if (store.syncUnitSumoCalling) {
      const memberOriginUnit = member.unitId
        ? await store.getUnitInStake(member.unitId, session.stakeId)
        : null;
      await store
        .syncUnitSumoCalling({
          stakeId: session.stakeId,
          memberId: member.id,
          memberName: member.fullName,
          memberUnitId: member.unitId,
          memberUnitName: memberOriginUnit?.name || null,
          targetUnitId: responsibleUnitId,
          assignmentType: sanitizedHc.assignmentType,
          supportDateIso,
        })
        .catch(() => undefined);
    }
  }

  const now = (deps?.nowDate ?? (() => new Date()))();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString();
  const rawToken = (deps?.generateToken ?? generateRawInviteToken)();
  const tokenHash = hashInviteToken(rawToken);

  const inviteRes = await store.insertInvite({
    stakeId: session.stakeId,
    profileId: authRes.userId,
    createdBy: session.userId,
    tokenHash,
    expiresAt,
  });

  if (!inviteRes.ok) {
    await store.deleteAuthUser(authRes.userId);
    return NextResponse.json({ error: inviteRes.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  await store.writeAuditLog({
    stakeId: session.stakeId,
    unitId: unitId ?? responsibleUnitId,
    actorUserId: session.userId,
    action: 'ACCOUNT_CREATED_PENDING',
    entityType: 'user_profile',
    entityId: authRes.userId,
    metadata: {
      role: accessArea,
      accessMode,
      unitAccessScope,
      hasDelegation: Boolean(responsibleUnitId),
    },
  });

  return NextResponse.json(
    {
      ok: true,
      account: {
        id: authRes.userId,
        username,
        memberId: member.id,
        memberName: member.fullName,
        memberUnitId: member.unitId || '',
        callingTitle,
        accessArea,
        unitId: unitId ?? undefined,
        status: 'pending',
        accessMode,
        unitAccessScope: unitAccessScope ?? undefined,
        unitFullAccess,
        ...(requestedHcUnitScope ? { highCouncilUnitScope: requestedHcUnitScope } : {}),
        ...(requestedHcMissionaryScope
          ? { highCouncilMissionaryScope: requestedHcMissionaryScope }
          : {}),
        createdAt: profileRes.createdAt,
      },
      invite: {
        id: inviteRes.id,
        accountId: authRes.userId,
        username,
        memberName: member.fullName,
        token: rawToken,
        expiresAt,
        createdAt: inviteRes.createdAt,
        status: 'Pendente',
      },
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}

export async function handleUpdateLeaderAccount(
  request: NextRequest,
  accountId: string,
  deps?: LeaderAccountsDeps
): Promise<NextResponse> {
  const auth = await authorizeAccountsManager(request, deps, 'accounts-update', 40);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isValidUuid(accountId)) {
    return NextResponse.json(
      { error: 'Identificador de conta inválido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 32 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;
  const action = body.action;

  const store = deps?.store ?? createDefaultStore();
  const target = await store.getProfileByIdInStake(accountId, session.stakeId);
  // Protege conta superior oculta retornando 404 (nunca vaza existência).
  if (!target || target.is_system_admin === true) {
    return NextResponse.json(
      { error: 'Conta não encontrada nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (action === 'deactivate') {
    if (target.id === session.userId) {
      return NextResponse.json(
        { error: 'Não é possível desativar a sua própria conta conectada.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const upd = await store.updateProfile(target.id, session.stakeId, { status: 'inactive' });
    if (!upd.ok) {
      return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
    }
    await store.cancelPendingInvites(target.id, session.stakeId);
    await store.setAuthUserBanned(target.id, true);
    if (target.member_id) {
      if (store.deleteStakeSumoProfileByMember) {
        await store
          .deleteStakeSumoProfileByMember({ stakeId: session.stakeId, memberId: target.member_id })
          .catch(() => undefined);
      }
      if (store.syncUnitSumoCalling) {
        await store
          .syncUnitSumoCalling({
            stakeId: session.stakeId,
            memberId: target.member_id,
            memberName: '',
            memberUnitId: null,
            memberUnitName: null,
            targetUnitId: null,
            assignmentType: 'unidade',
            supportDateIso: null,
          })
          .catch(() => undefined);
      }
    }
    await store.writeAuditLog({
      stakeId: session.stakeId,
      unitId: target.unit_id,
      actorUserId: session.userId,
      action: 'ACCOUNT_DEACTIVATED',
      entityType: 'user_profile',
      entityId: target.id,
      metadata: { previousStatus: target.status },
    });
    return NextResponse.json({ ok: true, status: 'inactive' }, { headers: NO_STORE_HEADERS });
  }

  if (action === 'reactivate') {
    const nextStatus: 'pending' | 'active' = target.email.endsWith(PENDING_EMAIL_DOMAIN)
      ? 'pending'
      : 'active';
    const upd = await store.updateProfile(target.id, session.stakeId, { status: nextStatus });
    if (!upd.ok) {
      return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
    }
    await store.setAuthUserBanned(target.id, false);
    await store.writeAuditLog({
      stakeId: session.stakeId,
      unitId: target.unit_id,
      actorUserId: session.userId,
      action: 'ACCOUNT_REACTIVATED',
      entityType: 'user_profile',
      entityId: target.id,
      metadata: { nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE_HEADERS });
  }

  if (action === 'update_permissions') {
    const requestedMode = body.accessMode === 'geral' ? 'geral' : 'restrito';
    const rawUnitScope = body.unitAccessScope;
    const rawUnitFullAccess =
      typeof body.unitFullAccess === 'boolean' ? body.unitFullAccess : target.unit_full_access;
    const sanitizedOverride = sanitizePermissionsOverride(body.modules);

    if (target.id === session.userId) {
      if (requestedMode === 'restrito') {
        return NextResponse.json(
          { error: 'Não é possível restringir a sua própria conta conectada.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const selfAccountsLevel = sanitizedOverride?.modules?.gestao?.gerenciamento_contas;
      if (selfAccountsLevel && selfAccountsLevel !== 'alterar') {
        return NextResponse.json(
          { error: 'Não é possível remover sua própria permissão de alterar o Gerenciamento de Contas.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
    }

    if (target.role === 'unidade') {
      const unitScope: UnitAccessScope =
        rawUnitScope === 'missionary_coordination' ? 'missionary_coordination' : 'full';
      const upd = await store.updateProfile(target.id, session.stakeId, {
        access_mode: 'restrito',
        unit_access_scope: unitScope,
        unit_full_access: unitScope === 'full',
        permissions_override: null,
      });
      if (!upd.ok) {
        return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
      }
      await store.writeAuditLog({
        stakeId: session.stakeId,
        unitId: target.unit_id,
        actorUserId: session.userId,
        action: 'ACCOUNT_PERMISSIONS_UPDATED',
        entityType: 'user_profile',
        entityId: target.id,
        metadata: { role: 'unidade', unitAccessScope: unitScope },
      });
      return NextResponse.json(
        {
          ok: true,
          accessMode: 'restrito',
          unitAccessScope: unitScope,
          unitFullAccess: unitScope === 'full',
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const existingUnitScope = parseHighCouncilUnitsScope(
      target.permissions_override?.highCouncilUnitScope
    );
    const existingMissionaryScope = parseHighCouncilUnitsScope(
      target.permissions_override?.highCouncilMissionaryScope
    );
    const requestedHcUnitScope = parseHighCouncilUnitsScope(body.highCouncilUnitScope);
    const requestedHcMissionaryScope = parseHighCouncilUnitsScope(
      body.highCouncilMissionaryScope
    );
    const isTargetHighCouncil =
      (target.calling_title || '').toLowerCase().includes('sumo') ||
      Boolean(existingUnitScope || existingMissionaryScope || requestedHcUnitScope || requestedHcMissionaryScope);
    const nextHcUnitScope: HighCouncilUnitsScope | undefined =
      requestedMode === 'restrito' && isTargetHighCouncil
        ? requestedHcUnitScope ?? existingUnitScope ?? 'assigned_unit'
        : undefined;
    const nextHcMissionaryScope: HighCouncilUnitsScope | undefined =
      requestedMode === 'restrito' && isTargetHighCouncil
        ? nextHcUnitScope === 'all_units'
          ? 'all_units'
          : requestedHcMissionaryScope ?? existingMissionaryScope
        : undefined;
    const rawModulesPayload =
      body.modules !== undefined ? body.modules : target.permissions_override?.modules;
    const nextPermissionsOverride =
      requestedMode === 'geral'
        ? null
        : sanitizePermissionsOverride(rawModulesPayload, {
            highCouncilUnitScope: nextHcUnitScope,
            highCouncilMissionaryScope: nextHcMissionaryScope,
          });
    const nextUnitFullAccess =
      requestedMode === 'geral' || nextHcUnitScope === 'all_units' ? true : rawUnitFullAccess;

    const upd = await store.updateProfile(target.id, session.stakeId, {
      access_mode: requestedMode,
      unit_access_scope: null,
      unit_full_access: nextUnitFullAccess,
      permissions_override: nextPermissionsOverride,
    });
    if (!upd.ok) {
      return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
    }

    if (requestedMode === 'restrito' && requestedHcUnitScope) {
      if (requestedHcUnitScope === 'all_units' && store.listActiveUnitIdsInStake) {
        const allActiveIds = await store.listActiveUnitIdsInStake(session.stakeId);
        const delRes = await store.replaceUserDelegations({
          userId: target.id,
          stakeId: session.stakeId,
          unitIds: allActiveIds,
          grantedBy: session.userId,
        });
        if (!delRes.ok) {
          return NextResponse.json({ error: delRes.error }, { status: 500, headers: NO_STORE_HEADERS });
        }
      } else if (requestedHcUnitScope === 'assigned_unit') {
        const assignedUnitId =
          target.member_id && store.getStakeSumoProfileUnitId
            ? await store.getStakeSumoProfileUnitId(session.stakeId, target.member_id)
            : null;
        const delRes = await store.replaceUserDelegations({
          userId: target.id,
          stakeId: session.stakeId,
          unitIds: assignedUnitId ? [assignedUnitId] : [],
          grantedBy: session.userId,
        });
        if (!delRes.ok) {
          return NextResponse.json({ error: delRes.error }, { status: 500, headers: NO_STORE_HEADERS });
        }
      }
    }

    await store.writeAuditLog({
      stakeId: session.stakeId,
      unitId: null,
      actorUserId: session.userId,
      action: 'ACCOUNT_PERMISSIONS_UPDATED',
      entityType: 'user_profile',
      entityId: target.id,
      metadata: {
        role: 'estaca',
        accessMode: requestedMode,
        ...(nextHcUnitScope ? { highCouncilUnitScope: nextHcUnitScope } : {}),
        ...(nextHcMissionaryScope ? { highCouncilMissionaryScope: nextHcMissionaryScope } : {}),
      },
    });
    return NextResponse.json(
      {
        ok: true,
        accessMode: requestedMode,
        unitFullAccess: nextUnitFullAccess,
        ...(nextHcUnitScope ? { highCouncilUnitScope: nextHcUnitScope } : {}),
        ...(nextHcMissionaryScope ? { highCouncilMissionaryScope: nextHcMissionaryScope } : {}),
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (action === 'update_profile') {
    const accessArea = body.accessArea;
    const callingTitle = typeof body.callingTitle === 'string' ? body.callingTitle.trim() : '';
    const rawUnitId = typeof body.unitId === 'string' ? body.unitId.trim() : '';
    const rawUnitScope = body.unitAccessScope;
    const hcDetails =
      body.highCouncilDetails && typeof body.highCouncilDetails === 'object'
        ? (body.highCouncilDetails as Record<string, unknown>)
        : null;
    const sanitizedHc = sanitizeHighCouncilDetails(hcDetails);
    const supportDateIso = parseSupportDateToIso(body.supportDate);
    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (accessArea !== 'estaca' && accessArea !== 'unidade') {
      return NextResponse.json({ error: 'Área de acesso inválida.' }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (!callingTitle || callingTitle.length < 2 || callingTitle.length > 120) {
      return NextResponse.json({ error: 'Informe um chamado válido.' }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (target.id === session.userId && accessArea !== 'estaca') {
      return NextResponse.json(
        { error: 'Não é possível rebaixar a sua própria conta conectada para acesso de unidade.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (accessArea === 'unidade') {
      if (!isValidUuid(rawUnitId)) {
        return NextResponse.json({ error: 'Selecione uma unidade válida.' }, { status: 400, headers: NO_STORE_HEADERS });
      }
      const unit = await store.getUnitInStake(rawUnitId, session.stakeId);
      if (!unit) {
        return NextResponse.json(
          { error: 'Unidade selecionada não encontrada nesta estaca.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const unitScope: UnitAccessScope =
        rawUnitScope === 'missionary_coordination' ? 'missionary_coordination' : 'full';
      const upd = await store.updateProfile(target.id, session.stakeId, {
        role: 'unidade',
        unit_id: rawUnitId,
        calling_title: callingTitle,
        access_mode: 'restrito',
        unit_access_scope: unitScope,
        unit_full_access: unitScope === 'full',
        permissions_override: null,
      });
      if (!upd.ok) {
        return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
      }
      await store.replaceUserDelegations({
        userId: target.id,
        stakeId: session.stakeId,
        unitIds: [],
        grantedBy: session.userId,
      });
      if (target.member_id) {
        if (rawPhone && store.updateMemberPhone) {
          await store
            .updateMemberPhone({ stakeId: session.stakeId, memberId: target.member_id, phone: rawPhone })
            .catch(() => undefined);
        }
        if (store.deleteStakeSumoProfileByMember) {
          await store
            .deleteStakeSumoProfileByMember({ stakeId: session.stakeId, memberId: target.member_id })
            .catch(() => undefined);
        }
        if (store.syncUnitSumoCalling) {
          await store
            .syncUnitSumoCalling({
              stakeId: session.stakeId,
              memberId: target.member_id,
              memberName: '',
              memberUnitId: null,
              memberUnitName: null,
              targetUnitId: null,
              assignmentType: 'unidade',
              supportDateIso: null,
            })
            .catch(() => undefined);
        }
      }
      await store.writeAuditLog({
        stakeId: session.stakeId,
        unitId: rawUnitId,
        actorUserId: session.userId,
        action: 'ACCOUNT_UPDATED',
        entityType: 'user_profile',
        entityId: target.id,
        metadata: { role: 'unidade', unitAccessScope: unitScope },
      });
      return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    }

    const responsibleUnitId =
      callingTitle === 'Sumo Conselheiro'
        ? sanitizedHc.responsibleUnitId
        : null;
    if (responsibleUnitId) {
      const respUnit = await store.getUnitInStake(responsibleUnitId, session.stakeId);
      if (!respUnit) {
        return NextResponse.json(
          { error: 'Unidade de responsabilidade não encontrada nesta estaca.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
    }

    const nextAccessMode: 'geral' | 'restrito' =
      target.id === session.userId
        ? target.access_mode
        : target.role === 'estaca'
          ? target.access_mode
          : isStakePresidencyOrSecretaryCalling(callingTitle)
            ? 'geral'
            : 'restrito';
    const isTargetSumo = callingTitle === 'Sumo Conselheiro';
    const existingUnitScope =
      parseHighCouncilUnitsScope(target.permissions_override?.highCouncilUnitScope) ??
      'assigned_unit';
    const requestedMissionaryScope = parseHighCouncilUnitsScope(
      body.highCouncilMissionaryScope
    );
    const nextMissionaryScope: HighCouncilUnitsScope | undefined = isTargetSumo
      ? existingUnitScope === 'all_units'
        ? 'all_units'
        : requestedMissionaryScope ??
          (hasMissionaryHighCouncilResponsibility(sanitizedHc.responsibilities)
            ? 'all_units'
            : 'assigned_unit')
      : undefined;
    const nextUnitFullAccess =
      nextAccessMode === 'geral' ? true : isTargetSumo || target.unit_full_access;
    const nextPermissionsOverride: LeaderProfileDbRow['permissions_override'] =
      nextAccessMode === 'geral'
        ? null
        : isTargetSumo
          ? sanitizePermissionsOverride(target.permissions_override?.modules, {
              highCouncilUnitScope: existingUnitScope,
              highCouncilMissionaryScope: nextMissionaryScope,
            })
          : sanitizePermissionsOverride(target.permissions_override?.modules);

    const upd = await store.updateProfile(target.id, session.stakeId, {
      role: 'estaca',
      unit_id: null,
      calling_title: callingTitle,
      access_mode: nextAccessMode,
      unit_access_scope: null,
      unit_full_access: nextUnitFullAccess,
      permissions_override: nextPermissionsOverride,
    });
    if (!upd.ok) {
      return NextResponse.json({ error: upd.error }, { status: 500, headers: NO_STORE_HEADERS });
    }
    const nextDelegatedUnitIds =
      isTargetSumo && existingUnitScope === 'all_units' && store.listActiveUnitIdsInStake
        ? await store.listActiveUnitIdsInStake(session.stakeId)
        : responsibleUnitId
          ? [responsibleUnitId]
          : [];
    const delRes = await store.replaceUserDelegations({
      userId: target.id,
      stakeId: session.stakeId,
      unitIds: nextDelegatedUnitIds,
      grantedBy: session.userId,
    });
    if (!delRes.ok) {
      return NextResponse.json({ error: delRes.error }, { status: 500, headers: NO_STORE_HEADERS });
    }
    if (target.member_id) {
      if (rawPhone && store.updateMemberPhone) {
        await store
          .updateMemberPhone({ stakeId: session.stakeId, memberId: target.member_id, phone: rawPhone })
          .catch(() => undefined);
      }
      if (callingTitle === 'Sumo Conselheiro') {
        if (store.upsertStakeSumoProfile) {
          const sumoRes = await store.upsertStakeSumoProfile({
            stakeId: session.stakeId,
            memberId: target.member_id,
            unitId: responsibleUnitId,
            quorumType: sanitizedHc.assignmentType,
            supportDateIso,
            responsibilities: sanitizedHc.responsibilities,
            isAuditor: sanitizedHc.isAuditor,
            counselorTitle: sanitizedHc.counselorTitle,
          });
          if (!sumoRes.ok) {
            return NextResponse.json({ error: sumoRes.error }, { status: 500, headers: NO_STORE_HEADERS });
          }
        }
        if (store.syncUnitSumoCalling) {
          const member = await store.getMemberInStake(target.member_id, session.stakeId);
          const originUnit = member?.unitId
            ? await store.getUnitInStake(member.unitId, session.stakeId)
            : null;
          await store
            .syncUnitSumoCalling({
              stakeId: session.stakeId,
              memberId: target.member_id,
              memberName: member?.fullName || target.username,
              memberUnitId: member?.unitId || null,
              memberUnitName: originUnit?.name || null,
              targetUnitId: responsibleUnitId,
              assignmentType: sanitizedHc.assignmentType,
              supportDateIso,
            })
            .catch(() => undefined);
        }
      } else {
        if (store.deleteStakeSumoProfileByMember) {
          await store
            .deleteStakeSumoProfileByMember({ stakeId: session.stakeId, memberId: target.member_id })
            .catch(() => undefined);
        }
        if (store.syncUnitSumoCalling) {
          await store
            .syncUnitSumoCalling({
              stakeId: session.stakeId,
              memberId: target.member_id,
              memberName: '',
              memberUnitId: null,
              memberUnitName: null,
              targetUnitId: null,
              assignmentType: 'unidade',
              supportDateIso: null,
            })
            .catch(() => undefined);
        }
      }
    }
    await store.writeAuditLog({
      stakeId: session.stakeId,
      unitId: responsibleUnitId,
      actorUserId: session.userId,
      action: 'ACCOUNT_UPDATED',
      entityType: 'user_profile',
      entityId: target.id,
      metadata: { role: 'estaca', accessMode: nextAccessMode, hasDelegation: Boolean(responsibleUnitId) },
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { error: 'Ação não suportada.' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}

export async function handleRegenerateLeaderInvite(
  request: NextRequest,
  accountId: string,
  deps?: LeaderAccountsDeps
): Promise<NextResponse> {
  const auth = await authorizeAccountsManager(request, deps, 'accounts-invite-regen', 30);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isValidUuid(accountId)) {
    return NextResponse.json(
      { error: 'Identificador de conta inválido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const store = deps?.store ?? createDefaultStore();
  const target = await store.getProfileByIdInStake(accountId, session.stakeId);
  if (!target || target.is_system_admin === true) {
    return NextResponse.json(
      { error: 'Conta não encontrada nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }
  if (target.status !== 'pending') {
    return NextResponse.json(
      { error: 'Apenas contas pendentes de ativação podem receber novo convite.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const member = target.member_id
    ? await store.getMemberInStake(target.member_id, session.stakeId)
    : null;
  const memberName = member?.fullName || target.calling_title || target.username;

  await store.cancelPendingInvites(target.id, session.stakeId);

  const now = (deps?.nowDate ?? (() => new Date()))();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString();
  const rawToken = (deps?.generateToken ?? generateRawInviteToken)();
  const tokenHash = hashInviteToken(rawToken);

  const inviteRes = await store.insertInvite({
    stakeId: session.stakeId,
    profileId: target.id,
    createdBy: session.userId,
    tokenHash,
    expiresAt,
  });
  if (!inviteRes.ok) {
    return NextResponse.json({ error: inviteRes.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  await store.writeAuditLog({
    stakeId: session.stakeId,
    unitId: target.unit_id,
    actorUserId: session.userId,
    action: 'INVITE_REGENERATED',
    entityType: 'user_invite',
    entityId: inviteRes.id,
    metadata: { profileId: target.id },
  });

  return NextResponse.json(
    {
      ok: true,
      invite: {
        id: inviteRes.id,
        accountId: target.id,
        username: target.username,
        memberName,
        token: rawToken,
        expiresAt,
        createdAt: inviteRes.createdAt,
        status: 'Pendente',
      },
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}

export async function handleDeleteLeaderInvite(
  request: NextRequest,
  accountId: string,
  deps?: LeaderAccountsDeps
): Promise<NextResponse> {
  const auth = await authorizeAccountsManager(request, deps, 'accounts-invite-del', 30);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isValidUuid(accountId)) {
    return NextResponse.json(
      { error: 'Identificador de conta inválido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const store = deps?.store ?? createDefaultStore();
  const target = await store.getProfileByIdInStake(accountId, session.stakeId);
  if (!target || target.is_system_admin === true) {
    return NextResponse.json(
      { error: 'Conta não encontrada nesta estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (target.status === 'pending') {
    await store.deleteAuthUser(target.id);
    await store.writeAuditLog({
      stakeId: session.stakeId,
      unitId: target.unit_id,
      actorUserId: session.userId,
      action: 'PENDING_ACCOUNT_DELETED',
      entityType: 'user_profile',
      entityId: target.id,
      metadata: { reason: 'invite_deleted' },
    });
    return NextResponse.json({ ok: true, accountDeleted: true }, { headers: NO_STORE_HEADERS });
  }

  await store.cancelPendingInvites(target.id, session.stakeId);
  return NextResponse.json({ ok: true, accountDeleted: false }, { headers: NO_STORE_HEADERS });
}

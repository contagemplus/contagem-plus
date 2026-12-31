import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  verifyAdminSessionToken,
  ADMIN_COOKIE_NAME,
} from '@/lib/server/conference-forms-security';

export const LOCAL_SESSION_COOKIE_NAME = 'contagem_session';

export type ModuleName = 'conselho' | 'gestao';
export type CardAccessLevel = 'indisponivel' | 'visualizar' | 'alterar';
export type RequiredCardLevel = 'visualizar' | 'alterar';

export interface VerifiedServerSession {
  backend: 'supabase' | 'local';
  userId: string;
  username: string;
  email: string | null;
  role: 'estaca' | 'unidade';
  stakeId: string;
  unitId: string | null;
  accessMode: 'geral' | 'restrito';
  unitAccessScope: 'full' | 'missionary_coordination' | null;
  unitFullAccess: boolean;
  delegatedUnitIds: string[];
  permissionsOverride: {
    modules?: { conselho?: Record<string, string>; gestao?: Record<string, string> };
    highCouncilUnitScope?: 'assigned_unit' | 'all_units';
    highCouncilMissionaryScope?: 'assigned_unit' | 'all_units';
  } | null;
  status: 'active';
  aal?: 'aal1' | 'aal2' | null;
  memberId?: string | null;
  callingTitle?: string | null;
  isSystemAdmin?: boolean;
}

export interface LocalSignedSessionPayload {
  userId: string;
  username: string;
  email?: string | null;
  role: 'estaca' | 'unidade';
  stakeId: string;
  unitId?: string | null;
  accessMode?: 'geral' | 'restrito';
  unitAccessScope?: 'full' | 'missionary_coordination' | null;
  unitFullAccess?: boolean;
  delegatedUnitIds?: string[];
  rememberMe?: boolean;
  exp: number;
}

export interface AuthGuardDeps {
  useSupabase?: boolean;
  getSupabaseSession?: (request: NextRequest) => Promise<{
    userId: string;
    email: string | null;
    aal: 'aal1' | 'aal2' | null;
    profile: {
      stake_id: string;
      unit_id: string | null;
      username: string;
      email: string;
      role: 'estaca' | 'unidade';
      access_mode: 'geral' | 'restrito';
      unit_access_scope: 'full' | 'missionary_coordination' | null;
      unit_full_access: boolean;
      permissions_override: VerifiedServerSession['permissionsOverride'];
      status: 'pending' | 'active' | 'inactive';
      member_id?: string | null;
      calling_title?: string | null;
      is_system_admin?: boolean | null;
    } | null;
    delegatedUnitIds: string[];
  } | null>;
  secretOverride?: string;
  now?: number;
}

const CONSELHO_CARDS = new Set([
  'reuniao_sumo',
  'coordenacao_missionaria',
  'lideranca',
  'guia',
  'escalas',
  'conferencias',
  'conferencias_unidades',
  'mordomias',
]);

const GESTAO_CARDS = new Set([
  'frequencia_retroativa',
  'gerenciamento_contas',
  'unidades_estaca',
  'grupos_vinculados',
  'base_dados_backup',
]);

const LEVEL_RANK: Record<CardAccessLevel, number> = {
  indisponivel: 0,
  visualizar: 1,
  alterar: 2,
};

let cachedLocalAuthSecret: string | null = null;

function getLocalAuthSecret(secretOverride?: string): string {
  if (secretOverride) return secretOverride;
  const envSecret =
    process.env.SESSION_SIGNING_SECRET?.trim() ||
    process.env.CONFERENCE_FORMS_SECRET?.trim() ||
    '';
  if (envSecret.length >= 16) return envSecret;
  if (!cachedLocalAuthSecret) {
    cachedLocalAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedLocalAuthSecret;
}

export function cookieSecureFlag(request: NextRequest): boolean {
  return process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:';
}

export function isCrossSiteRequest(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  return Boolean(
    secFetchSite &&
      secFetchSite !== 'same-origin' &&
      secFetchSite !== 'same-site' &&
      secFetchSite !== 'none'
  );
}

export function createLocalSessionToken(
  payload: Omit<LocalSignedSessionPayload, 'exp'>,
  options?: { secretOverride?: string; now?: number }
): string {
  const now = options?.now ?? Date.now();
  const ttlMs = payload.rememberMe ? 7 * 24 * 3600 * 1000 : 12 * 3600 * 1000;
  const fullPayload: LocalSignedSessionPayload = {
    ...payload,
    exp: now + ttlMs,
  };
  const secret = getLocalAuthSecret(options?.secretOverride);
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyLocalSessionToken(
  token: string | null | undefined,
  options?: { secretOverride?: string; now?: number }
): { ok: true; payload: LocalSignedSessionPayload } | { ok: false } {
  if (!token || typeof token !== 'string') return { ok: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false };
  const [encoded, sig] = parts;
  if (!encoded || !sig) return { ok: false };

  try {
    const secret = getLocalAuthSecret(options?.secretOverride);
    const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expected, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false };
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as LocalSignedSessionPayload;

    const now = options?.now ?? Date.now();
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= now) {
      return { ok: false };
    }
    if (!parsed.userId || !parsed.username || !parsed.stakeId) {
      return { ok: false };
    }
    if (parsed.role !== 'estaca' && parsed.role !== 'unidade') {
      return { ok: false };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false };
  }
}

export function getEffectiveCardLevel(
  session: VerifiedServerSession,
  module: ModuleName,
  cardId: string
): CardAccessLevel {
  if (session.status !== 'active' || session.role !== 'estaca') {
    return 'indisponivel';
  }

  const override = session.permissionsOverride?.modules?.[module]?.[cardId];
  if (override === 'indisponivel' || override === 'visualizar' || override === 'alterar') {
    return override;
  }

  if (session.accessMode === 'geral') {
    if (
      (module === 'conselho' && CONSELHO_CARDS.has(cardId)) ||
      (module === 'gestao' && GESTAO_CARDS.has(cardId))
    ) {
      return 'alterar';
    }
    return 'indisponivel';
  }

  // Perfil restrito da estaca (Sumo Conselheiro) — fiel a _reversa_sdd/permissions.md
  if (module === 'conselho' && cardId === 'coordenacao_missionaria') {
    return 'alterar';
  }
  if (module === 'conselho' && CONSELHO_CARDS.has(cardId)) {
    return 'visualizar';
  }
  return 'indisponivel';
}

export function resolveServerCardAccess(
  session: VerifiedServerSession | null,
  module: ModuleName,
  cardId: string,
  requiredLevel: RequiredCardLevel
): boolean {
  if (!session) return false;
  const effective = getEffectiveCardLevel(session, module, cardId);
  return LEVEL_RANK[effective] >= LEVEL_RANK[requiredLevel];
}

export function assertServerUnitAccess(
  session: VerifiedServerSession | null,
  stakeId: string,
  unitId: string,
  requiredScope: 'full' | 'missionary_coordination' = 'full'
): { ok: true } | { ok: false; status: 401 | 403; error: string } {
  if (!session) {
    return { ok: false, status: 401, error: 'Autenticação necessária.' };
  }
  if (session.status !== 'active' || session.stakeId !== stakeId) {
    return { ok: false, status: 403, error: 'Acesso negado para esta estaca.' };
  }

  if (session.role === 'estaca' && session.accessMode === 'geral') {
    return { ok: true };
  }

  if (session.role === 'estaca' && session.accessMode === 'restrito') {
    if (
      session.unitFullAccess &&
      (session.permissionsOverride?.highCouncilUnitScope === 'all_units' ||
        session.delegatedUnitIds.includes(unitId))
    ) {
      return { ok: true };
    }
    if (
      requiredScope === 'missionary_coordination' &&
      session.permissionsOverride?.highCouncilMissionaryScope === 'all_units' &&
      resolveServerCardAccess(session, 'conselho', 'coordenacao_missionaria', 'visualizar')
    ) {
      return { ok: true };
    }
    return { ok: false, status: 403, error: 'Unidade não delegada a este perfil.' };
  }

  if (session.role === 'unidade' && session.unitId === unitId) {
    if (
      requiredScope === 'missionary_coordination' ||
      session.unitAccessScope === 'full'
    ) {
      return { ok: true };
    }
    return { ok: false, status: 403, error: 'Escopo restrito à coordenação missionária.' };
  }

  return { ok: false, status: 403, error: 'Acesso negado para esta unidade.' };
}

export function assertServerExportAccess(
  session: VerifiedServerSession | null,
  params: { scope: 'estaca' | 'unidade'; stakeId: string; unitId?: string }
): { ok: true } | { ok: false; status: 401 | 403; error: string } {
  if (!session) {
    return { ok: false, status: 401, error: 'Autenticação necessária para exportar dados.' };
  }
  if (session.status !== 'active' || session.stakeId !== params.stakeId) {
    return { ok: false, status: 403, error: 'Exportação negada para esta estaca.' };
  }

  if (params.scope === 'estaca') {
    if (session.role === 'estaca' && session.accessMode === 'geral') {
      return { ok: true };
    }
    // DEC-01 = A: Sumo Conselheiro só exporta unidade explicitamente delegada (ou todas se liberado)
    if (
      session.role === 'estaca' &&
      session.accessMode === 'restrito' &&
      params.unitId &&
      session.unitFullAccess &&
      (session.permissionsOverride?.highCouncilUnitScope === 'all_units' ||
        session.delegatedUnitIds.includes(params.unitId))
    ) {
      return { ok: true };
    }
    return {
      ok: false,
      status: 403,
      error: 'Exportação consolidada da estaca restrita à liderança geral ou unidades delegadas.',
    };
  }

  if (!params.unitId) {
    return { ok: false, status: 403, error: 'Identificador da unidade obrigatório.' };
  }
  return assertServerUnitAccess(session, params.stakeId, params.unitId, 'full');
}

export function evaluatePrivilegedMfaRequirement(session: VerifiedServerSession): {
  requiredForProduction: boolean;
  satisfied: boolean;
  recommendedMethod: 'totp' | 'optional';
} {
  if (session.role === 'estaca' && session.accessMode === 'geral') {
    return {
      requiredForProduction: true,
      satisfied: session.aal === 'aal2',
      recommendedMethod: 'totp',
    };
  }
  return {
    requiredForProduction: false,
    satisfied: true,
    recommendedMethod: 'optional',
  };
}

export type ResolveSessionResult =
  | { ok: true; session: VerifiedServerSession }
  | { ok: false; status: 401 | 403; error: string };

export async function loadSupabaseSessionWithClient(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<Awaited<ReturnType<NonNullable<AuthGuardDeps['getSupabaseSession']>>>> {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) {
    return null;
  }

  const user = userData.user;
  // Executa AAL, perfil e delegacoes em paralelo (reduz de 4 para 2 RTTs por requisicao)
  const [aalResult, profileResult, delegationsResult] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => ({ data: null })),
    supabase
      .from('user_profiles')
      .select(
        'stake_id, unit_id, member_id, calling_title, username, email, role, access_mode, unit_access_scope, unit_full_access, permissions_override, status, is_system_admin'
      )
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('user_unit_delegations')
      .select('unit_id, stake_id')
      .eq('user_id', user.id),
  ]);

  const aalData = aalResult?.data ?? null;
  const aal =
    aalData?.currentLevel === 'aal2'
      ? 'aal2'
      : aalData?.currentLevel === 'aal1'
        ? 'aal1'
        : null;

  const { data: profile, error: profErr } = profileResult;
  if (profErr || !profile) {
    return {
      userId: user.id,
      email: user.email || null,
      aal,
      profile: null,
      delegatedUnitIds: [],
    };
  }

  const delegations = delegationsResult?.data || [];
  const delegatedUnitIds = delegations
    .filter((d) => String(d.stake_id) === String(profile.stake_id))
    .map((d) => String(d.unit_id));

  return {
    userId: user.id,
    email: user.email || profile.email || null,
    aal,
    profile: profile as NonNullable<
      Awaited<ReturnType<NonNullable<AuthGuardDeps['getSupabaseSession']>>>
    >['profile'],
    delegatedUnitIds,
  };
}

async function loadDefaultSupabaseSession(): Promise<
  Awaited<ReturnType<NonNullable<AuthGuardDeps['getSupabaseSession']>>>
> {
  const supabase = await createSupabaseServerClient();
  return loadSupabaseSessionWithClient(supabase);
}

export async function resolveServerSession(
  request: NextRequest,
  deps?: AuthGuardDeps & { allowConferenceCookieFallback?: boolean }
): Promise<ResolveSessionResult> {
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();

  if (useSupabase) {
    const loader = deps?.getSupabaseSession ?? (() => loadDefaultSupabaseSession());
    const result = await loader(request);
    if (!result) {
      return { ok: false, status: 401, error: 'Sessão ausente ou expirada.' };
    }
    if (!result.profile) {
      return { ok: false, status: 403, error: 'Perfil de acesso não encontrado.' };
    }
    if (result.profile.status !== 'active') {
      return { ok: false, status: 403, error: 'Conta desativada ou pendente de ativação.' };
    }

    return {
      ok: true,
      session: {
        backend: 'supabase',
        userId: result.userId,
        username: result.profile.username,
        email: result.email || result.profile.email || null,
        role: result.profile.role,
        stakeId: result.profile.stake_id,
        unitId: result.profile.unit_id,
        accessMode: result.profile.access_mode,
        unitAccessScope: result.profile.unit_access_scope,
        unitFullAccess: Boolean(result.profile.unit_full_access),
        delegatedUnitIds: result.delegatedUnitIds,
        permissionsOverride: result.profile.permissions_override,
        status: 'active',
        aal: result.aal,
        memberId: result.profile.member_id ?? null,
        callingTitle: result.profile.calling_title ?? null,
        isSystemAdmin: Boolean(result.profile.is_system_admin),
      },
    };
  }

  // Modo local: aceita exclusivamente cookie HttpOnly assinado (contagem_session)
  const localCookie = request.cookies.get(LOCAL_SESSION_COOKIE_NAME)?.value;
  if (localCookie) {
    const verified = verifyLocalSessionToken(localCookie, {
      secretOverride: deps?.secretOverride,
      now: deps?.now,
    });
    if (verified.ok) {
      const p = verified.payload;
      return {
        ok: true,
        session: {
          backend: 'local',
          userId: p.userId,
          username: p.username,
          email: p.email ?? null,
          role: p.role,
          stakeId: p.stakeId,
          unitId: p.unitId ?? null,
          accessMode: p.accessMode ?? (p.role === 'estaca' ? 'geral' : 'restrito'),
          unitAccessScope: p.unitAccessScope ?? (p.role === 'unidade' ? 'full' : null),
          unitFullAccess: Boolean(p.unitFullAccess),
          delegatedUnitIds: p.delegatedUnitIds ?? [],
          permissionsOverride: null,
          status: 'active',
          aal: null,
        },
      };
    }
    return { ok: false, status: 401, error: 'Sessão local inválida ou expirada.' };
  }

  // Fallback opcional exclusivamente quando explicitamente solicitado (ex.: rotas /api/conference-forms)
  if (deps?.allowConferenceCookieFallback) {
    const cfToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const verifiedCf = verifyAdminSessionToken(cfToken);
    if (verifiedCf.ok && verifiedCf.payload) {
      return {
        ok: true,
        session: {
          backend: 'local',
          userId: verifiedCf.payload.userId,
          username: verifiedCf.payload.userId,
          email: null,
          role: 'estaca',
          stakeId: verifiedCf.payload.stakeId || 'estaca-contagem',
          unitId: null,
          accessMode: verifiedCf.payload.canManage === false ? 'restrito' : 'geral',
          unitAccessScope: null,
          unitFullAccess: false,
          delegatedUnitIds: [],
          permissionsOverride: null,
          status: 'active',
          aal: null,
        },
      };
    }
  }

  return { ok: false, status: 401, error: 'Autenticação necessária.' };
}

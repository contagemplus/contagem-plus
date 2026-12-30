import { NextRequest, NextResponse } from 'next/server';
import {
  isCrossSiteRequest,
  resolveServerSession,
} from '@/lib/server/auth-guard';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
};

const TOTP_CODE_REGEX = /^\d{6}$/;

export interface MfaFactorSummary {
  id: string;
  friendlyName: string;
  status: 'verified' | 'unverified';
  createdAt?: string;
}

export interface MfaClientAdapter {
  getUser: () => Promise<{ id: string } | null>;
  getAal: () => Promise<{ currentLevel: string | null; nextLevel: string | null }>;
  listTotpFactors: () => Promise<MfaFactorSummary[]>;
  enrollTotp: (friendlyName: string) => Promise<
    | { ok: true; factorId: string; qrCode: string; secret: string; uri: string }
    | { ok: false; error: string }
  >;
  challengeAndVerify: (params: { factorId: string; code: string }) => Promise<
    | { ok: true }
    | { ok: false; error: string }
  >;
  unenroll: (factorId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  loadUserProfile: (userId: string) => Promise<{
    id: string;
    stake_id: string;
    unit_id: string | null;
    username: string;
    email: string | null;
    role: 'estaca' | 'unidade';
    access_mode: 'geral' | 'restrito';
    unit_access_scope: 'full' | 'missionary_coordination' | null;
    unit_full_access: boolean;
    status: string;
  } | null>;
}

export interface MfaHandlerDeps {
  useSupabase?: boolean;
  adapter?: MfaClientAdapter;
  rateLimitChecker?: typeof checkDistributedRateLimit;
}

async function createSupabaseMfaAdapter(): Promise<MfaClientAdapter> {
  const supabase = await createSupabaseServerClient();

  return {
    getUser: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return null;
      return { id: data.user.id };
    },
    getAal: async () => {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      return {
        currentLevel: data?.currentLevel ?? null,
        nextLevel: data?.nextLevel ?? null,
      };
    },
    listTotpFactors: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error || !data?.totp) return [];
      return data.totp.map((f) => ({
        id: f.id,
        friendlyName: f.friendly_name || 'Aplicativo autenticador',
        status: f.status === 'verified' ? 'verified' : 'unverified',
        createdAt: f.created_at,
      }));
    },
    enrollTotp: async (friendlyName: string) => {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName,
      });
      if (error || !data?.id || !data.totp?.qr_code || !data.totp?.secret) {
        return {
          ok: false,
          error: error?.message || 'Não foi possível iniciar a configuração do TOTP.',
        };
      }
      return {
        ok: true,
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
        uri: data.totp.uri || '',
      };
    },
    challengeAndVerify: async ({ factorId, code }) => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code,
      });
      if (error) {
        return {
          ok: false,
          error: 'Código inválido ou expirado. Confira o relógio do celular e tente novamente.',
        };
      }
      return { ok: true };
    },
    unenroll: async (factorId: string) => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) {
        return {
          ok: false,
          error: error.message || 'Não foi possível remover o fator de autenticação.',
        };
      }
      return { ok: true };
    },
    loadUserProfile: async (userId: string) => {
      const { data } = await supabase
        .from('user_profiles')
        .select(
          'id, stake_id, unit_id, username, email, role, access_mode, unit_access_scope, unit_full_access, status'
        )
        .eq('id', userId)
        .maybeSingle();
      if (!data) return null;
      return data as Awaited<ReturnType<MfaClientAdapter['loadUserProfile']>>;
    },
  };
}

function unavailableInLocalModeResponse(): NextResponse {
  return NextResponse.json(
    { error: 'Autenticação em dois fatores (TOTP) está disponível apenas no modo Supabase.' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}

export async function handleMfaStatus(
  _request: NextRequest,
  deps?: MfaHandlerDeps
): Promise<NextResponse> {
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { ok: true, available: false, enabled: false, aal: { currentLevel: null, nextLevel: null }, factors: [] },
      { headers: NO_STORE_HEADERS }
    );
  }

  const adapter = deps?.adapter ?? (await createSupabaseMfaAdapter());
  const user = await adapter.getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Sessão inválida ou expirada.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const [aal, factors] = await Promise.all([adapter.getAal(), adapter.listTotpFactors()]);
  const verifiedFactors = factors.filter((f) => f.status === 'verified');

  return NextResponse.json(
    {
      ok: true,
      available: true,
      enabled: verifiedFactors.length > 0,
      aal,
      factors: verifiedFactors,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleMfaEnroll(
  request: NextRequest,
  deps?: MfaHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) return unavailableInLocalModeResponse();

  const adapter = deps?.adapter ?? (await createSupabaseMfaAdapter());
  const user = await adapter.getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Sessão inválida ou expirada.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-mfa-enroll:${ip}:${user.id}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde um instante e tente novamente.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  // Remove fatores TOTP não verificados anteriores para evitar conflito de friendlyName em tentativas repetidas
  const existing = await adapter.listTotpFactors();
  for (const factor of existing) {
    if (factor.status === 'unverified') {
      await adapter.unenroll(factor.id).catch(() => {});
    }
  }

  const label = `Contagem+ (${new Date().toISOString().slice(0, 10)})`;
  const enrolled = await adapter.enrollTotp(label);
  if (!enrolled.ok) {
    return NextResponse.json(
      { error: enrolled.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      factorId: enrolled.factorId,
      qrCode: enrolled.qrCode,
      secret: enrolled.secret,
      uri: enrolled.uri,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleMfaVerify(
  request: NextRequest,
  deps?: MfaHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) return unavailableInLocalModeResponse();

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 4 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }

  const factorId = typeof parsedBody.data.factorId === 'string' ? parsedBody.data.factorId.trim() : '';
  const rawCode = typeof parsedBody.data.code === 'string' ? parsedBody.data.code.replace(/\s+/g, '') : '';

  if (!factorId || !TOTP_CODE_REGEX.test(rawCode)) {
    return NextResponse.json(
      { error: 'Informe um código válido de 6 dígitos do aplicativo autenticador.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const adapter = deps?.adapter ?? (await createSupabaseMfaAdapter());
  const user = await adapter.getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Sessão inválida ou expirada. Faça login novamente.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-mfa-verify:${ip}:${user.id}`, 10, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas de código. Aguarde alguns minutos.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  const verified = await adapter.challengeAndVerify({ factorId, code: rawCode });
  if (!verified.ok) {
    return NextResponse.json(
      { error: verified.error },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const profile = await adapter.loadUserProfile(user.id);
  if (!profile || profile.status !== 'active') {
    return NextResponse.json(
      { error: 'Conta desativada ou pendente de ativação.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      aal: 'aal2',
      user: {
        id: profile.id,
        username: profile.username,
        email: profile.email,
        role: profile.role,
        stakeId: profile.stake_id,
        unitId: profile.unit_id,
        accessMode: profile.access_mode,
        unitAccessScope: profile.unit_access_scope,
        unitFullAccess: profile.unit_full_access,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleMfaUnenroll(
  request: NextRequest,
  deps?: MfaHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) return unavailableInLocalModeResponse();

  const resolved = deps?.adapter ? { ok: true as const } : await resolveServerSession(request);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: 'Sessão inválida ou expirada.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 4 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }

  const factorId = typeof parsedBody.data.factorId === 'string' ? parsedBody.data.factorId.trim() : '';
  if (!factorId) {
    return NextResponse.json(
      { error: 'Identificador do fator obrigatório.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const adapter = deps?.adapter ?? (await createSupabaseMfaAdapter());
  const user = await adapter.getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Sessão inválida ou expirada.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const removed = await adapter.unenroll(factorId);
  if (!removed.ok) {
    return NextResponse.json(
      { error: removed.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}

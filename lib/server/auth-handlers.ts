import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getClientIp,
  isAuthorizedStakeManagerRole,
} from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import {
  LOCAL_SESSION_COOKIE_NAME,
  type AuthGuardDeps,
  cookieSecureFlag,
  createLocalSessionToken,
  evaluatePrivilegedMfaRequirement,
  isCrossSiteRequest,
  resolveServerCardAccess,
  resolveServerSession,
} from '@/lib/server/auth-guard';
import { validatePasswordStrength } from '@/lib/security/password-policy';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_OTP_TYPES = new Set([
  'recovery',
  'invite',
  'magiclink',
  'email',
  'signup',
  'email_change',
] as const);

export type AllowedOtpType = 'recovery' | 'invite' | 'magiclink' | 'email' | 'signup' | 'email_change';

export interface AuthHandlerDeps extends AuthGuardDeps {
  signInWithPassword?: (credentials: { email: string; password: string }) => Promise<{
    ok: boolean;
    userId?: string;
    email?: string | null;
    error?: string;
  }>;
  signOutGlobal?: () => Promise<void>;
  checkMfaRequirement?: () => Promise<{ mfaRequired: boolean; factorId: string | null }>;
  lookupEmailByUsername?: (username: string) => Promise<string | null>;
  loadProfileByUserId?: (userId: string) => Promise<{
    id: string;
    stake_id: string;
    unit_id: string | null;
    username: string;
    email: string;
    role: 'estaca' | 'unidade';
    access_mode: 'geral' | 'restrito';
    unit_access_scope: 'full' | 'missionary_coordination' | null;
    unit_full_access: boolean;
    status: 'pending' | 'active' | 'inactive';
  } | null>;
  requestPasswordResetEmail?: (email: string, redirectTo: string) => Promise<void>;
  findRecoveryTarget?: (targetUserId: string, stakeId: string) => Promise<{
    id: string;
    email: string;
    status: 'pending' | 'active' | 'inactive';
    stake_id: string;
    is_system_admin?: boolean;
  } | null>;
  generateRecoveryLink?: (email: string, redirectTo: string) => Promise<string>;
  writeAuditLog?: (entry: {
    stake_id: string;
    actor_user_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
  inspectInvite?: (tokenHash: string) => Promise<{
    invite: {
      id: string;
      status: 'Pendente' | 'Utilizado' | 'Expirado' | 'Cancelado';
      expiresAt: string;
      createdAt: string;
    };
    account: {
      username: string;
      memberName: string;
      callingTitle: string;
      accessArea: 'estaca' | 'unidade';
      unitName: string | null;
      status: 'pending' | 'active' | 'inactive';
      unitAccessScope?: 'full' | 'missionary_coordination' | null;
      highCouncilDetails?: {
        responsibleUnitName?: string;
        assignmentType: 'unidade' | 'quorum_elderes';
        responsibilities: string[];
      } | null;
    };
  } | null>;
  acceptInvite?: (params: {
    tokenHash: string;
    email: string;
    password: string;
  }) => Promise<{ ok: true; username: string } | { ok: false; status: number; error: string }>;
  exchangeCodeForSession?: (code: string) => Promise<{ ok: boolean }>;
  verifyOtpTokenHash?: (params: {
    tokenHash: string;
    type: AllowedOtpType;
  }) => Promise<{ ok: boolean }>;
  recoveryUpdateAdapter?: {
    getCurrentUser: () => Promise<{ id: string; email?: string | null } | null>;
    verifyRecoveryTokenHash: (
      tokenHash: string
    ) => Promise<{ ok: boolean; userId?: string | null; email?: string | null }>;
    setRecoverySession: (tokens: {
      accessToken: string;
      refreshToken: string;
    }) => Promise<{ ok: boolean; userId?: string | null; email?: string | null }>;
    updatePassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
    signOutGlobal: () => Promise<void>;
  };
  enforcePrivilegedMfa?: boolean;
  rateLimitChecker?: typeof checkDistributedRateLimit;
}

export function sanitizeRelativeRedirectPath(
  rawNext: string | null | undefined,
  fallback = '/login'
): string {
  if (!rawNext || typeof rawNext !== 'string') return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\')) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  return trimmed;
}

export async function handleAuthCallback(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  const safeNext = sanitizeRelativeRedirectPath(request.nextUrl.searchParams.get('next'), '/login');
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.redirect(new URL(safeNext, request.nextUrl.origin), {
      headers: NO_STORE_HEADERS,
    });
  }

  const code = request.nextUrl.searchParams.get('code')?.trim() || '';
  const tokenHash = request.nextUrl.searchParams.get('token_hash')?.trim() || '';
  const rawType = request.nextUrl.searchParams.get('type')?.trim() || '';

  if (code) {
    const exchange =
      deps?.exchangeCodeForSession ??
      (async (authCode: string) => {
        const supabase = await createSupabaseServerClient();
        const { error } = await supabase.auth.exchangeCodeForSession(authCode);
        return { ok: !error };
      });
    const res = await exchange(code).catch(() => ({ ok: false }));
    if (res.ok) {
      return NextResponse.redirect(new URL(safeNext, request.nextUrl.origin), {
        headers: NO_STORE_HEADERS,
      });
    }
    return NextResponse.redirect(new URL('/login?auth_error=callback_failed', request.nextUrl.origin), {
      headers: NO_STORE_HEADERS,
    });
  }

  if (tokenHash && ALLOWED_OTP_TYPES.has(rawType as AllowedOtpType)) {
    const verify =
      deps?.verifyOtpTokenHash ??
      (async (params: { tokenHash: string; type: AllowedOtpType }) => {
        const supabase = await createSupabaseServerClient();
        const { error } = await supabase.auth.verifyOtp({
          token_hash: params.tokenHash,
          type: params.type,
        });
        return { ok: !error };
      });
    const res = await verify({ tokenHash, type: rawType as AllowedOtpType }).catch(() => ({ ok: false }));
    if (res.ok) {
      return NextResponse.redirect(new URL(safeNext, request.nextUrl.origin), {
        headers: NO_STORE_HEADERS,
      });
    }
  }

  return NextResponse.redirect(new URL('/login?auth_error=callback_failed', request.nextUrl.origin), {
    headers: NO_STORE_HEADERS,
  });
}

function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token.trim(), 'utf8').digest('hex');
}

function rateLimitResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: 'Muitas tentativas. Aguarde um instante e tente novamente.' },
    { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(retryAfterSec) } }
  );
}

export async function handleAuthLogin(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;

  const rawIdentifier =
    typeof body.username === 'string'
      ? body.username.trim().toLowerCase()
      : typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';
  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-login:${ip}:${rawIdentifier || 'anon'}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const rememberMe = body.rememberMe !== false;
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();

  if (useSupabase) {
    const password = typeof body.password === 'string' ? body.password : '';
    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: 'Informe usuário/e-mail e senha.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let email = rawIdentifier;
    if (!EMAIL_REGEX.test(email)) {
      const lookup =
        deps?.lookupEmailByUsername ??
        (async (uname: string) => {
          const admin = createSupabaseAdminClient();
          const { data } = await admin
            .from('user_profiles')
            .select('email')
            .eq('username', uname)
            .maybeSingle();
          return data?.email || null;
        });
      const resolved = await lookup(rawIdentifier);
      if (!resolved) {
        return NextResponse.json(
          { error: 'Credenciais inválidas.' },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }
      email = resolved.toLowerCase();
    }

    const signIn =
      deps?.signInWithPassword ??
      (async (creds: { email: string; password: string }) => {
        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase.auth.signInWithPassword(creds);
        if (error || !data.user) {
          return { ok: false, error: 'Credenciais inválidas.' };
        }
        return { ok: true, userId: data.user.id, email: data.user.email || null };
      });

    const authResult = await signIn({ email, password });
    if (!authResult.ok || !authResult.userId) {
      return NextResponse.json(
        { error: 'Credenciais inválidas.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const loadProfile =
      deps?.loadProfileByUserId ??
      (async (uid: string) => {
        const supabase = await createSupabaseServerClient();
        const { data } = await supabase
          .from('user_profiles')
          .select(
            'id, stake_id, unit_id, username, email, role, access_mode, unit_access_scope, unit_full_access, status'
          )
          .eq('id', uid)
          .maybeSingle();
        return data as Awaited<ReturnType<NonNullable<AuthHandlerDeps['loadProfileByUserId']>>>;
      });

    const profile = await loadProfile(authResult.userId);
    if (!profile || profile.status !== 'active') {
      const signOut =
        deps?.signOutGlobal ??
        (async () => {
          const supabase = await createSupabaseServerClient();
          await supabase.auth.signOut({ scope: 'global' });
        });
      await signOut().catch(() => { });
      return NextResponse.json(
        { error: 'Esta conta está desativada ou pendente de ativação.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (deps?.checkMfaRequirement || !deps?.signInWithPassword) {
      const checkMfa =
        deps?.checkMfaRequirement ??
        (async () => {
          const supabase = await createSupabaseServerClient();
          const [{ data: aal }, { data: factors }] = await Promise.all([
            supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
            supabase.auth.mfa.listFactors(),
          ]);
          const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
          if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2' && verifiedTotp?.id) {
            return { mfaRequired: true, factorId: verifiedTotp.id };
          }
          return { mfaRequired: false, factorId: null };
        });

      const mfaState = await checkMfa().catch(() => ({ mfaRequired: false, factorId: null }));
      if (mfaState.mfaRequired && mfaState.factorId) {
        return NextResponse.json(
          {
            ok: true,
            backend: 'supabase',
            rememberMe,
            mfaRequired: true,
            factorId: mfaState.factorId,
          },
          { headers: NO_STORE_HEADERS }
        );
      }
    }

    return NextResponse.json(
      {
        ok: true,
        backend: 'supabase',
        rememberMe,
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

  // Modo local: emite cookie HttpOnly assinado para proteção de APIs locais (sem confiar em status inativo)
  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const role = body.role;
  const stakeId = typeof body.stakeId === 'string' && body.stakeId.trim() ? body.stakeId.trim() : 'estaca-contagem';
  const unitId = typeof body.unitId === 'string' && body.unitId.trim() ? body.unitId.trim() : null;
  const status = typeof body.status === 'string' ? body.status : 'active';

  if (status === 'inactive') {
    return NextResponse.json(
      { error: 'Conta desativada.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (!userId || !username || (role !== 'estaca' && role !== 'unidade')) {
    return NextResponse.json(
      { error: 'Dados de sessão local incompletos.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const token = createLocalSessionToken(
    {
      userId,
      username,
      role,
      stakeId,
      unitId,
      accessMode: body.accessMode === 'restrito' ? 'restrito' : role === 'estaca' ? 'geral' : 'restrito',
      unitAccessScope:
        body.unitAccessScope === 'missionary_coordination'
          ? 'missionary_coordination'
          : role === 'unidade'
            ? 'full'
            : null,
      unitFullAccess: Boolean(body.unitFullAccess),
      delegatedUnitIds: Array.isArray(body.delegatedUnitIds)
        ? body.delegatedUnitIds.filter((x): x is string => typeof x === 'string')
        : [],
      rememberMe,
    },
    { secretOverride: deps?.secretOverride, now: deps?.now }
  );

  const response = NextResponse.json(
    { ok: true, backend: 'local', rememberMe },
    { headers: NO_STORE_HEADERS }
  );
  response.cookies.set({
    name: LOCAL_SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: cookieSecureFlag(request),
    maxAge: rememberMe ? 7 * 24 * 3600 : 12 * 3600,
  });
  return response;
}

export async function handleAuthLogout(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (useSupabase) {
    const signOut =
      deps?.signOutGlobal ??
      (async () => {
        const supabase = await createSupabaseServerClient();
        await supabase.auth.signOut({ scope: 'global' });
      });
    await signOut().catch(() => { });
  }

  const secure = cookieSecureFlag(request);
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  response.cookies.set({
    name: LOCAL_SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: 0,
  });
  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/conference-forms',
    secure,
    maxAge: 0,
  });
  return response;
}

export async function handleAuthMe(
  request: NextRequest,
  deps?: AuthGuardDeps
): Promise<NextResponse> {
  const resolved = await resolveServerSession(request, deps);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status, headers: NO_STORE_HEADERS });
  }

  let memberName: string | null = null;
  if (
    resolved.session.backend === 'supabase' &&
    resolved.session.memberId &&
    !resolved.session.isSystemAdmin &&
    (deps?.useSupabase ?? isSupabaseBackendEnabled())
  ) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: ownMember } = await admin
        .from('members')
        .select('full_name')
        .eq('id', resolved.session.memberId)
        .eq('stake_id', resolved.session.stakeId)
        .maybeSingle();
      if (ownMember?.full_name) {
        memberName = String(ownMember.full_name).trim() || null;
      }
    } catch {
      // Silencia indisponibilidade do client admin (ex.: testes sem env vars)
    }
  }

  // Nunca expõe a flag interna de conta superior oculta ao navegador.
  const { isSystemAdmin: _omitAdmin, ...publicSession } = resolved.session;
  void _omitAdmin;

  return NextResponse.json(
    {
      ok: true,
      session: {
        ...publicSession,
        ...(memberName ? { memberName } : {}),
      },
      mfa: evaluatePrivilegedMfaRequirement(resolved.session),
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleRecoveryRequest(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-recovery-req:${ip}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsedBody = await readBoundedJsonBody<{ email?: unknown }>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { error: 'Informe um endereço de e-mail válido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (useSupabase) {
    const redirectTo = `${request.nextUrl.origin}/auth/callback?next=/redefinir-senha`;
    const sendReset =
      deps?.requestPasswordResetEmail ??
      (async (targetEmail: string, targetRedirect: string) => {
        const supabase = await createSupabaseServerClient();
        await supabase.auth.resetPasswordForEmail(targetEmail, { redirectTo: targetRedirect });
      });
    // Resposta genérica anti-enumeração mesmo que o e-mail não exista
    await sendReset(email, redirectTo).catch(() => { });
  }

  return NextResponse.json(
    {
      ok: true,
      message:
        'Se o e-mail informado estiver associado a uma conta ativa, você receberá as instruções de redefinição em instantes.',
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleGenerateRecoveryLink(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-recovery-link:${ip}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const resolved = await resolveServerSession(request, deps);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status, headers: NO_STORE_HEADERS });
  }

  if (!resolveServerCardAccess(resolved.session, 'gestao', 'gerenciamento_contas', 'alterar')) {
    return NextResponse.json(
      { error: 'Apenas líderes autorizados podem gerar link de recuperação.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const requireMfa = deps?.enforcePrivilegedMfa ?? process.env.ENFORCE_PRIVILEGED_MFA === 'true';
  if (requireMfa && !evaluatePrivilegedMfaRequirement(resolved.session).satisfied) {
    return NextResponse.json(
      {
        error: 'Autenticação em dois fatores (MFA TOTP) obrigatória para esta ação.',
        code: 'MFA_REQUIRED',
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { error: 'Link assistido via Supabase Auth requer NEXT_PUBLIC_DATA_BACKEND=supabase.' },
      { status: 501, headers: NO_STORE_HEADERS }
    );
  }

  const parsedBody = await readBoundedJsonBody<{ targetUserId?: unknown }>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;

  const targetUserId = typeof body?.targetUserId === 'string' ? body.targetUserId.trim() : '';
  if (!targetUserId) {
    return NextResponse.json(
      { error: 'Identificador da conta alvo é obrigatório.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const findTarget =
    deps?.findRecoveryTarget ??
    (async (uid: string, stakeId: string) => {
      const admin = createSupabaseAdminClient();
      const { data } = await admin
        .from('user_profiles')
        .select('id, email, status, stake_id, is_system_admin')
        .eq('id', uid)
        .eq('stake_id', stakeId)
        .maybeSingle();
      return data as Awaited<ReturnType<NonNullable<AuthHandlerDeps['findRecoveryTarget']>>>;
    });

  const target = await findTarget(targetUserId, resolved.session.stakeId);
  if (!target || target.stake_id !== resolved.session.stakeId || target.is_system_admin) {
    return NextResponse.json(
      { error: 'Conta não encontrada no escopo da sua estaca.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }
  if (target.status !== 'active') {
    return NextResponse.json(
      { error: 'Não é possível gerar link de recuperação para conta inativa.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  if (!EMAIL_REGEX.test(target.email)) {
    return NextResponse.json(
      { error: 'A conta alvo não possui e-mail válido cadastrado.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const redirectTo = `${request.nextUrl.origin}/auth/callback?next=/redefinir-senha`;
  const genLink =
    deps?.generateRecoveryLink ??
    (async (targetEmail: string, targetRedirect: string) => {
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email: targetEmail,
        options: { redirectTo: targetRedirect },
      });
      if (error || !data?.properties) {
        throw new Error('Falha ao gerar link de recuperação.');
      }
      // Link de primeira parte com token_hash evita que pré-visualizações de WhatsApp/iMessage
      // consumam o token descartável antes de o usuário clicar em "Salvar nova senha".
      if (data.properties.hashed_token) {
        return `${request.nextUrl.origin}/redefinir-senha?token_hash=${encodeURIComponent(
          data.properties.hashed_token
        )}&type=recovery`;
      }
      if (!data.properties.action_link) {
        throw new Error('Falha ao gerar link de recuperação.');
      }
      return data.properties.action_link;
    });

  const recoveryUrl = await genLink(target.email, redirectTo);

  const audit =
    deps?.writeAuditLog ??
    (async (entry) => {
      const admin = createSupabaseAdminClient();
      await admin.from('audit_logs').insert(entry);
    });

  await audit({
    stake_id: resolved.session.stakeId,
    actor_user_id: resolved.session.userId,
    action: 'RECOVERY_LINK_GENERATED',
    entity_type: 'user_profile',
    entity_id: target.id,
    // Nunca registrar token, action_link completo ou senha no log de auditoria
    metadata: { delivery: 'leader_assisted', singleUse: true },
  });

  return NextResponse.json(
    { ok: true, recoveryUrl },
    { headers: NO_STORE_HEADERS }
  );
}

export async function handleInspectInvite(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-invite-inspect:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const token = request.nextUrl.searchParams.get('token')?.trim() || '';
  if (token.length < 16 || token.length > 200) {
    return NextResponse.json(
      { error: 'Convite não encontrado ou inválido.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { error: 'Inspeção via Supabase requer NEXT_PUBLIC_DATA_BACKEND=supabase.' },
      { status: 501, headers: NO_STORE_HEADERS }
    );
  }

  const tokenHash = hashTokenSha256(token);
  const inspect =
    deps?.inspectInvite ??
    (async (hash: string) => {
      const admin = createSupabaseAdminClient();
      const { data: invite } = await admin
        .from('user_invites')
        .select('id, profile_id, status, expires_at, created_at')
        .eq('token_hash', hash)
        .maybeSingle();

      if (!invite) return null;

      const { data: profile } = await admin
        .from('user_profiles')
        .select('id, stake_id, member_id, unit_id, username, calling_title, role, unit_access_scope, status, is_system_admin')
        .eq('id', invite.profile_id)
        .maybeSingle();

      if (!profile || profile.is_system_admin === true) return null;

      const isHighCouncilor =
        profile.role === 'estaca' &&
        profile.calling_title === 'Sumo Conselheiro' &&
        Boolean(profile.member_id);

      const [memberRes, unitRes, sumoRes] = await Promise.all([
        profile.member_id
          ? admin.from('members').select('full_name').eq('id', profile.member_id).maybeSingle()
          : Promise.resolve({ data: null }),
        profile.unit_id
          ? admin.from('units').select('name').eq('id', profile.unit_id).maybeSingle()
          : Promise.resolve({ data: null }),
        isHighCouncilor
          ? admin
              .from('stake_sumo_profiles')
              .select('unit_id, quorum_type, responsibilities')
              .eq('stake_id', profile.stake_id)
              .eq('member_id', profile.member_id)
              .order('updated_at', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      let responsibleUnitName: string | undefined;
      if (sumoRes.data?.unit_id) {
        const { data: respUnit } = await admin
          .from('units')
          .select('name')
          .eq('id', sumoRes.data.unit_id)
          .maybeSingle();
        if (respUnit?.name) {
          responsibleUnitName = String(respUnit.name);
        }
      }

      const highCouncilDetails = sumoRes.data
        ? {
            responsibleUnitName,
            assignmentType:
              sumoRes.data.quorum_type === 'quorum_elderes'
                ? ('quorum_elderes' as const)
                : ('unidade' as const),
            responsibilities: Array.isArray(sumoRes.data.responsibilities)
              ? sumoRes.data.responsibilities.filter((r): r is string => typeof r === 'string')
              : [],
          }
        : null;

      const unitAccessScope =
        profile.role === 'unidade' &&
        (profile.unit_access_scope === 'full' || profile.unit_access_scope === 'missionary_coordination')
          ? (profile.unit_access_scope as 'full' | 'missionary_coordination')
          : null;

      const rawStatus = invite.status as 'Pendente' | 'Utilizado' | 'Expirado' | 'Cancelado';
      const isExpired =
        rawStatus === 'Pendente' && new Date(invite.expires_at).getTime() <= Date.now();
      const effectiveStatus = isExpired ? 'Expirado' : rawStatus;

      return {
        invite: {
          id: String(invite.id),
          status: effectiveStatus,
          expiresAt: String(invite.expires_at),
          createdAt: String(invite.created_at),
        },
        account: {
          username: String(profile.username),
          memberName: String(memberRes.data?.full_name || profile.calling_title || profile.username),
          callingTitle: String(profile.calling_title || (profile.role === 'estaca' ? 'Líder da Estaca' : 'Líder da Unidade')),
          accessArea: profile.role === 'estaca' ? 'estaca' as const : 'unidade' as const,
          unitName: unitRes.data?.name ? String(unitRes.data.name) : null,
          status: profile.status as 'pending' | 'active' | 'inactive',
          unitAccessScope,
          highCouncilDetails,
        },
      };
    });

  const result = await inspect(tokenHash);
  if (!result) {
    return NextResponse.json(
      { error: 'Convite não encontrado ou inválido.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE_HEADERS });
}

export async function handleAcceptInvite(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-invite-accept:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsedBody = await readBoundedJsonBody<{ token?: unknown; email?: unknown; password?: unknown }>(
    request,
    16 * 1024
  );
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;

  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (token.length < 16) {
    return NextResponse.json({ error: 'Token de convite inválido.' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { error: 'É obrigatório informar um e-mail real válido para ativar a conta.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const passwordCheck = validatePasswordStrength(password, { email });
  if (!passwordCheck.ok) {
    return NextResponse.json(
      { error: passwordCheck.error, code: passwordCheck.code },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { error: 'Ativação via Supabase Auth requer NEXT_PUBLIC_DATA_BACKEND=supabase.' },
      { status: 501, headers: NO_STORE_HEADERS }
    );
  }

  const tokenHash = hashTokenSha256(token);
  const accept =
    deps?.acceptInvite ??
    (async (params) => {
      const admin = createSupabaseAdminClient();
      const { data: invite } = await admin
        .from('user_invites')
        .select('id, profile_id, status, expires_at')
        .eq('token_hash', params.tokenHash)
        .maybeSingle();

      if (!invite || invite.status !== 'Pendente' || new Date(invite.expires_at).getTime() <= Date.now()) {
        return { ok: false as const, status: 400, error: 'Convite inválido, utilizado ou expirado.' };
      }

      const { data: profile } = await admin
        .from('user_profiles')
        .select('id, stake_id, unit_id, username, status, is_system_admin')
        .eq('id', invite.profile_id)
        .maybeSingle();

      if (!profile || profile.status === 'inactive' || profile.is_system_admin === true) {
        return { ok: false as const, status: 403, error: 'Conta indisponível para ativação.' };
      }

      const usernamePwdCheck = validatePasswordStrength(params.password, {
        email: params.email,
        username: profile.username,
      });
      if (!usernamePwdCheck.ok) {
        return { ok: false as const, status: 400, error: usernamePwdCheck.error };
      }

      const { error: authErr } = await admin.auth.admin.updateUserById(profile.id, {
        email: params.email,
        password: params.password,
        email_confirm: true,
      });
      if (authErr) {
        const msg = String(authErr.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists') || msg.includes('duplicate')) {
          return {
            ok: false as const,
            status: 409,
            error: 'Este e-mail já está cadastrado em outra conta. Informe um e-mail diferente.',
          };
        }
        return { ok: false as const, status: 400, error: 'Não foi possível ativar as credenciais.' };
      }

      const [profileUpdate, inviteUpdate] = await Promise.all([
        admin
          .from('user_profiles')
          .update({ email: params.email, status: 'active' })
          .eq('id', profile.id),
        admin
          .from('user_invites')
          .update({ status: 'Utilizado', used_at: new Date().toISOString() })
          .eq('id', invite.id),
        Promise.resolve(
          admin.from('audit_logs').insert({
            stake_id: profile.stake_id,
            unit_id: profile.unit_id,
            actor_user_id: profile.id,
            action: 'INVITE_ACCEPTED',
            entity_type: 'user_profile',
            entity_id: profile.id,
            // Nunca registrar e-mail, senha ou token no log de auditoria
            metadata: { inviteId: invite.id, method: 'invite_token' },
          })
        ).catch(() => undefined),
      ]);

      if (profileUpdate.error || inviteUpdate.error) {
        return {
          ok: false as const,
          status: 500,
          error: 'Não foi possível concluir a ativação da conta.',
        };
      }

      return { ok: true as const, username: profile.username };
    });

  const outcome = await accept({ tokenHash, email, password });
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, username: outcome.username }, { headers: NO_STORE_HEADERS });
}

export async function handleConferenceSessionPost(
  request: NextRequest,
  deps?: AuthGuardDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`cf-session:${ip}`, 20, 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (useSupabase) {
    // Nunca confia em userId/role/stakeId/canManage enviados no body!
    const resolved = await resolveServerSession(request, deps);
    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status, headers: NO_STORE_HEADERS });
    }
    if (
      resolved.session.role !== 'estaca' ||
      !resolveServerCardAccess(resolved.session, 'conselho', 'conferencias', 'visualizar')
    ) {
      return NextResponse.json(
        { error: 'Sessão administrativa não autorizada.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const canManage = resolveServerCardAccess(resolved.session, 'conselho', 'conferencias', 'alterar');
    const token = createAdminSessionToken({
      userId: resolved.session.userId,
      role: resolved.session.role,
      stakeId: resolved.session.stakeId,
      canManage,
    });

    const response = NextResponse.json({ ok: true, canManage }, { headers: NO_STORE_HEADERS });
    response.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/conference-forms',
      secure: cookieSecureFlag(request),
      maxAge: 12 * 3600,
    });
    return response;
  }

  // Modo local compatível
  const parsedBody = await readBoundedJsonBody<{
    userId?: string;
    role?: string;
    stakeId?: string;
    canManage?: boolean;
  }>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  try {
    const body = parsedBody.data;

    if (!body?.userId || !isAuthorizedStakeManagerRole(body.role)) {
      return NextResponse.json(
        { error: 'Sessão administrativa não autorizada.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const token = createAdminSessionToken({
      userId: String(body.userId),
      role: String(body.role),
      stakeId: body.stakeId ? String(body.stakeId) : undefined,
      canManage: body.canManage !== false,
    });

    const response = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    response.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/conference-forms',
      secure: cookieSecureFlag(request),
      maxAge: 12 * 3600,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível iniciar a sessão.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}

export const RECOVERY_VERIFIED_COOKIE_NAME = 'contagem_recovery_verified';
const RECOVERY_VERIFIED_TTL_MS = 15 * 60 * 1000;
let cachedRecoverySecret: string | null = null;

function getRecoverySigningSecret(secretOverride?: string): string {
  if (secretOverride) return secretOverride;
  const envSecret =
    process.env.SESSION_SIGNING_SECRET?.trim() ||
    process.env.CONFERENCE_FORMS_SECRET?.trim() ||
    '';
  if (envSecret.length >= 16) return envSecret;
  if (!cachedRecoverySecret) {
    cachedRecoverySecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedRecoverySecret;
}

interface RecoveryVerifiedCookiePayload {
  tokenHashDigest: string;
  userId?: string | null;
  exp: number;
}

function signRecoveryVerifiedCookie(
  payload: Omit<RecoveryVerifiedCookiePayload, 'exp'>,
  secretOverride?: string
): string {
  const full: RecoveryVerifiedCookiePayload = {
    ...payload,
    exp: Date.now() + RECOVERY_VERIFIED_TTL_MS,
  };
  const secret = getRecoverySigningSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(full), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyRecoveryVerifiedCookie(
  token: string | null | undefined,
  secretOverride?: string
): RecoveryVerifiedCookiePayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const secret = getRecoverySigningSecret(secretOverride);
    const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expected, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as RecoveryVerifiedCookiePayload;
    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now() ||
      typeof parsed.tokenHashDigest !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Traduz mensagens de erro do Supabase Auth na redefinição de senha para português claro,
 * garantindo que nenhum erro em inglês seja exibido ao usuário final.
 */
export function translateSupabaseRecoveryError(rawMessage?: string | null): string {
  const norm = (rawMessage || '').trim().toLowerCase();
  if (!norm) {
    return 'Não foi possível atualizar a senha agora. Verifique os requisitos da nova senha e tente novamente.';
  }
  if (
    norm.includes('different from the old password') ||
    norm.includes('same_password') ||
    norm.includes('same password')
  ) {
    return 'A nova senha precisa ser diferente da sua senha atual. Escolha uma nova combinação.';
  }
  if (
    norm.includes('weak_password') ||
    norm.includes('password should') ||
    norm.includes('too weak') ||
    norm.includes('at least')
  ) {
    return 'A senha informada não atende aos requisitos mínimos de segurança. Use pelo menos 10 caracteres combinando letras, números e símbolos.';
  }
  if (
    norm.includes('rate limit') ||
    norm.includes('too many') ||
    norm.includes('security purposes') ||
    norm.includes('only request this after')
  ) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (norm.includes('reauthentication')) {
    return 'Por segurança, solicite um novo link de recuperação para concluir a troca de senha.';
  }
  if (
    norm.includes('session missing') ||
    norm.includes('not authenticated') ||
    norm.includes('jwt')
  ) {
    return 'Sua sessão de recuperação expirou. Solicite um novo link na tela de login ou à Presidência da Estaca.';
  }
  if (
    norm.includes('expired') ||
    norm.includes('invalid') ||
    norm.includes('otp') ||
    norm.includes('token')
  ) {
    return 'Este link de recuperação é inválido ou expirou. Solicite um novo link na tela de login ou à Presidência da Estaca.';
  }
  return 'Não foi possível atualizar a senha agora. Verifique os requisitos da nova senha e tente novamente.';
}

export async function handleRecoveryUpdatePassword(
  request: NextRequest,
  deps?: AuthHandlerDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return NextResponse.json(
      { error: 'Redefinição de senha via servidor está disponível apenas no modo Supabase.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`auth-recovery-update:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 8 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }

  const password = typeof parsedBody.data.password === 'string' ? parsedBody.data.password : '';
  const hasConfirmPassword = typeof parsedBody.data.confirmPassword === 'string';
  const confirmPassword = hasConfirmPassword ? (parsedBody.data.confirmPassword as string) : '';
  const tokenHash =
    typeof parsedBody.data.tokenHash === 'string' ? parsedBody.data.tokenHash.trim() : '';
  const accessToken =
    typeof parsedBody.data.accessToken === 'string' ? parsedBody.data.accessToken.trim() : '';
  const refreshToken =
    typeof parsedBody.data.refreshToken === 'string' ? parsedBody.data.refreshToken.trim() : '';

  // Valida formato e confirmação ANTES de consumir o token_hash descartável no Supabase Auth
  const pwdCheck = validatePasswordStrength(password);
  if (!pwdCheck.ok) {
    return NextResponse.json(
      { error: pwdCheck.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (hasConfirmPassword && password !== confirmPassword) {
    return NextResponse.json(
      { error: 'As senhas digitadas não coincidem.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const adapter =
    deps?.recoveryUpdateAdapter ??
    (await (async () => {
      const supabase = await createSupabaseServerClient();
      return {
        getCurrentUser: async () => {
          const { data, error } = await supabase.auth.getUser();
          if (error || !data.user) return null;
          return { id: data.user.id, email: data.user.email || null };
        },
        verifyRecoveryTokenHash: async (hash: string) => {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: hash,
            type: 'recovery',
          });
          if (error || !data.user) return { ok: false };
          return {
            ok: true,
            userId: data.user.id,
            email: data.user.email || null,
          };
        },
        setRecoverySession: async (tokens: { accessToken: string; refreshToken: string }) => {
          const { data, error } = await supabase.auth.setSession({
            access_token: tokens.accessToken,
            refresh_token: tokens.refreshToken,
          });
          if (error || !data.user) return { ok: false };
          return {
            ok: true,
            userId: data.user.id,
            email: data.user.email || null,
          };
        },
        updatePassword: async (newPassword: string) => {
          const { error } = await supabase.auth.updateUser({ password: newPassword });
          if (error) {
            return {
              ok: false,
              error: translateSupabaseRecoveryError(error.message),
            };
          }
          return { ok: true };
        },
        signOutGlobal: async () => {
          await supabase.auth.signOut({ scope: 'global' }).catch(() => {});
        },
      };
    })());

  let targetEmail: string | null | undefined = null;
  let verifiedUserId: string | null | undefined = null;
  let hasValidRecoveryProof = false;
  let establishedNewRecoverySession = false;
  const incomingTokenDigest = tokenHash ? hashTokenSha256(tokenHash) : '';

  if (tokenHash) {
    const verified = await adapter.verifyRecoveryTokenHash(tokenHash);
    if (verified.ok) {
      targetEmail = verified.email;
      verifiedUserId = verified.userId;
      hasValidRecoveryProof = true;
      establishedNewRecoverySession = true;
    } else {
      // Fallback seguro: somente reutiliza sessão já ativa se houver cookie assinado
      // emitido para o MESMO token_hash e o MESMO userId (evita risco cross-account).
      const recoveryCookie = verifyRecoveryVerifiedCookie(
        request.cookies.get(RECOVERY_VERIFIED_COOKIE_NAME)?.value,
        deps?.secretOverride
      );
      if (recoveryCookie && recoveryCookie.tokenHashDigest === incomingTokenDigest) {
        const current = await adapter.getCurrentUser();
        if (current && (!recoveryCookie.userId || current.id === recoveryCookie.userId)) {
          targetEmail = current.email;
          verifiedUserId = current.id;
          hasValidRecoveryProof = true;
        }
      }

      if (!hasValidRecoveryProof) {
        return NextResponse.json(
          {
            error:
              'Este link de recuperação é inválido ou expirou. Solicite um novo link na tela de login ou à Presidência da Estaca.',
          },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }
    }
  } else if (accessToken && refreshToken) {
    const sessionRes = await adapter.setRecoverySession({ accessToken, refreshToken });
    if (!sessionRes.ok) {
      return NextResponse.json(
        {
          error:
            'Este link de recuperação é inválido ou expirou. Solicite um novo link na tela de login ou à Presidência da Estaca.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
    targetEmail = sessionRes.email;
    verifiedUserId = sessionRes.userId;
    hasValidRecoveryProof = true;
    establishedNewRecoverySession = true;
  } else {
    const current = await adapter.getCurrentUser();
    if (current) {
      targetEmail = current.email;
      verifiedUserId = current.id;
      hasValidRecoveryProof = true;
    }
  }

  if (!hasValidRecoveryProof) {
    return NextResponse.json(
      {
        error:
          'Sessão de recuperação não encontrada ou expirada. Abra novamente o link recebido ou solicite um novo.',
      },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const buildErrorWithActiveSession = (message: string): NextResponse => {
    const res = NextResponse.json(
      {
        error: message,
        recoverySessionActive: true,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
    if (establishedNewRecoverySession && incomingTokenDigest) {
      res.cookies.set({
        name: RECOVERY_VERIFIED_COOKIE_NAME,
        value: signRecoveryVerifiedCookie(
          {
            tokenHashDigest: incomingTokenDigest,
            userId: verifiedUserId ?? null,
          },
          deps?.secretOverride
        ),
        httpOnly: true,
        sameSite: 'lax',
        path: '/api/auth/recovery/update-password',
        secure: cookieSecureFlag(request),
        maxAge: Math.floor(RECOVERY_VERIFIED_TTL_MS / 1000),
      });
    }
    return res;
  };

  const pwdCheckWithEmail = validatePasswordStrength(password, {
    email: targetEmail ?? null,
  });
  if (!pwdCheckWithEmail.ok) {
    return buildErrorWithActiveSession(pwdCheckWithEmail.error);
  }

  const updated = await adapter.updatePassword(password);
  if (!updated.ok) {
    return buildErrorWithActiveSession(translateSupabaseRecoveryError(updated.error));
  }

  await adapter.signOutGlobal().catch(() => {});

  const okRes = NextResponse.json(
    {
      ok: true,
      message: 'Senha redefinida com sucesso. Entre novamente com sua nova senha.',
    },
    { headers: NO_STORE_HEADERS }
  );
  okRes.cookies.set({
    name: RECOVERY_VERIFIED_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/auth/recovery/update-password',
    secure: cookieSecureFlag(request),
    maxAge: 0,
  });
  return okRes;
}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  LOCAL_SESSION_COOKIE_NAME,
  type VerifiedServerSession,
  assertServerExportAccess,
  assertServerUnitAccess,
  createLocalSessionToken,
  evaluatePrivilegedMfaRequirement,
  resolveServerCardAccess,
  resolveServerSession,
} from '@/lib/server/auth-guard';
import {
  handleAcceptInvite,
  handleAuthCallback,
  handleAuthLogin,
  handleAuthLogout,
  handleAuthMe,
  handleConferenceSessionPost,
  handleGenerateRecoveryLink,
  handleRecoveryRequest,
  sanitizeRelativeRedirectPath,
} from '@/lib/server/auth-handlers';
import { validatePasswordStrength } from '@/lib/security/password-policy';
import { resetRateLimitsForTests } from '@/lib/server/conference-forms-security';
import {
  DELETE as deletePushSub,
  GET as getPushSub,
  POST as postPushSub,
} from '@/app/api/notifications/push/subscribe/route';

const TEST_SECRET = 'synthetic-test-signing-secret-0204-minimum-32-chars';

const SESSIONS: Record<string, VerifiedServerSession> = {
  presA: {
    backend: 'supabase',
    userId: 'usr-pres-a',
    username: 'presidencia_a',
    email: 'presidencia-a@example.test',
    role: 'estaca',
    stakeId: 'stake-a',
    unitId: null,
    accessMode: 'geral',
    unitAccessScope: null,
    unitFullAccess: false,
    delegatedUnitIds: [],
    permissionsOverride: null,
    status: 'active',
    aal: 'aal1',
  },
  sumoA1: {
    backend: 'supabase',
    userId: 'usr-sumo-a1',
    username: 'sumo_a1',
    email: 'sumo-a1@example.test',
    role: 'estaca',
    stakeId: 'stake-a',
    unitId: null,
    accessMode: 'restrito',
    unitAccessScope: null,
    unitFullAccess: true,
    delegatedUnitIds: ['unit-a1'],
    permissionsOverride: null,
    status: 'active',
    aal: 'aal1',
  },
  liderA1: {
    backend: 'supabase',
    userId: 'usr-lider-a1',
    username: 'lider_a1',
    email: 'lider-a1@example.test',
    role: 'unidade',
    stakeId: 'stake-a',
    unitId: 'unit-a1',
    accessMode: 'restrito',
    unitAccessScope: 'full',
    unitFullAccess: false,
    delegatedUnitIds: [],
    permissionsOverride: null,
    status: 'active',
    aal: 'aal1',
  },
  missaoA1: {
    backend: 'supabase',
    userId: 'usr-missao-a1',
    username: 'missao_a1',
    email: 'missao-a1@example.test',
    role: 'unidade',
    stakeId: 'stake-a',
    unitId: 'unit-a1',
    accessMode: 'restrito',
    unitAccessScope: 'missionary_coordination',
    unitFullAccess: false,
    delegatedUnitIds: [],
    permissionsOverride: null,
    status: 'active',
    aal: 'aal1',
  },
};

function makeSupaDeps(
  session: VerifiedServerSession | null,
  status: 'active' | 'inactive' | 'pending' = 'active'
) {
  return {
    useSupabase: true,
    getSupabaseSession: async () =>
      session
        ? {
            userId: session.userId,
            email: session.email,
            aal: session.aal ?? 'aal1',
            profile: {
              stake_id: session.stakeId,
              unit_id: session.unitId,
              username: session.username,
              email: session.email || 'user@example.test',
              role: session.role,
              access_mode: session.accessMode,
              unit_access_scope: session.unitAccessScope,
              unit_full_access: session.unitFullAccess,
              permissions_override: session.permissionsOverride,
              status,
            },
            delegatedUnitIds: session.delegatedUnitIds,
          }
        : null,
  };
}

function makeSignedLocalCookie(userId = 'usr-local-01', role: 'estaca' | 'unidade' = 'unidade'): string {
  return createLocalSessionToken(
    {
      userId,
      username: 'synth_user',
      role,
      stakeId: 'stake-a',
      unitId: role === 'unidade' ? 'unit-a1' : null,
    },
    { secretOverride: TEST_SECRET }
  );
}

describe('02.04 — Autenticação e autorização server-side', () => {
  let isolatedDir = '';
  const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;

  before(() => {
    isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0204-'));
    process.env.CONFERENCE_FORMS_DATA_DIR = isolatedDir;
  });

  after(() => {
    if (prevDataDir === undefined) {
      delete process.env.CONFERENCE_FORMS_DATA_DIR;
    } else {
      process.env.CONFERENCE_FORMS_DATA_DIR = prevDataDir;
    }
    if (isolatedDir) {
      fs.rmSync(isolatedDir, { recursive: true, force: true });
    }
  });

  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it('1. bloqueia usuarios deslogados (401) em /api/auth/me, push/subscribe, recovery/generate-link e conference-forms/session', async () => {
    const reqMe = new NextRequest('http://127.0.0.1:3000/api/auth/me');
    const meRes = await handleAuthMe(reqMe, makeSupaDeps(null));
    assert.equal(meRes.status, 401);
    assert.equal(meRes.headers.get('cache-control'), 'no-store');

    const reqCf = new NextRequest('http://127.0.0.1:3000/api/conference-forms/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId: 'forged', role: 'estaca', canManage: true }),
    });
    const cfRes = await handleConferenceSessionPost(reqCf, makeSupaDeps(null));
    assert.equal(cfRes.status, 401);

    const reqLink = new NextRequest('http://127.0.0.1:3000/api/auth/recovery/generate-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
    });
    const linkRes = await handleGenerateRecoveryLink(reqLink, makeSupaDeps(null));
    assert.equal(linkRes.status, 401);

    const reqPushPost = new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const pushPostRes = await postPushSub(reqPushPost);
    assert.equal(pushPostRes.status, 401);

    const reqPushDel = new NextRequest(
      'http://127.0.0.1:3000/api/notifications/push/subscribe?endpoint=https://fcm.googleapis.com/test',
      { method: 'DELETE' }
    );
    const pushDelRes = await deletePushSub(reqPushDel);
    assert.equal(pushDelRes.status, 401);
  });

  it('2. anti-spoofing de cargo vindo do cliente em /api/conference-forms/session (modo supabase)', async () => {
    const forgedFromUnit = new NextRequest('http://127.0.0.1:3000/api/conference-forms/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId: 'usr-pres-a', role: 'estaca', canManage: true }),
    });
    const unitRes = await handleConferenceSessionPost(forgedFromUnit, makeSupaDeps(SESSIONS.liderA1));
    assert.equal(unitRes.status, 403, 'Conta de unidade nunca pode forjar role=estaca');

    const forgedManageFromSumo = new NextRequest('http://127.0.0.1:3000/api/conference-forms/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ role: 'estaca', canManage: true }),
    });
    const sumoRes = await handleConferenceSessionPost(forgedManageFromSumo, makeSupaDeps(SESSIONS.sumoA1));
    assert.equal(sumoRes.status, 200);
    const sumoJson = (await sumoRes.json()) as { canManage: boolean };
    assert.equal(sumoJson.canManage, false, 'Sumo Conselheiro padrao tem apenas visualizar em conferencias');
  });

  it('3. acesso entre alas, cross-stake, escopo missionario e DEC-01 em exportacoes', () => {
    assert.equal(assertServerUnitAccess(SESSIONS.liderA1, 'stake-a', 'unit-a1', 'full').ok, true);
    assert.equal(assertServerUnitAccess(SESSIONS.liderA1, 'stake-a', 'unit-a2', 'full').ok, false);
    assert.equal(assertServerUnitAccess(SESSIONS.liderA1, 'stake-b', 'unit-b1', 'full').ok, false);

    assert.equal(assertServerUnitAccess(SESSIONS.sumoA1, 'stake-a', 'unit-a1', 'full').ok, true);
    assert.equal(assertServerUnitAccess(SESSIONS.sumoA1, 'stake-a', 'unit-a2', 'full').ok, false);

    assert.equal(assertServerUnitAccess(SESSIONS.missaoA1, 'stake-a', 'unit-a1', 'missionary_coordination').ok, true);
    assert.equal(assertServerUnitAccess(SESSIONS.missaoA1, 'stake-a', 'unit-a1', 'full').ok, false);

    assert.equal(assertServerExportAccess(SESSIONS.presA, { scope: 'estaca', stakeId: 'stake-a' }).ok, true);
    assert.equal(assertServerExportAccess(SESSIONS.presA, { scope: 'estaca', stakeId: 'stake-b' }).ok, false);
    assert.equal(assertServerExportAccess(SESSIONS.sumoA1, { scope: 'estaca', stakeId: 'stake-a' }).ok, false);
    assert.equal(
      assertServerExportAccess(SESSIONS.sumoA1, { scope: 'estaca', stakeId: 'stake-a', unitId: 'unit-a1' }).ok,
      true
    );
    assert.equal(
      assertServerExportAccess(SESSIONS.sumoA1, { scope: 'estaca', stakeId: 'stake-a', unitId: 'unit-a2' }).ok,
      false
    );

    assert.equal(resolveServerCardAccess(SESSIONS.sumoA1, 'conselho', 'coordenacao_missionaria', 'alterar'), true);
    assert.equal(resolveServerCardAccess(SESSIONS.sumoA1, 'gestao', 'gerenciamento_contas', 'visualizar'), false);
    assert.equal(resolveServerCardAccess(SESSIONS.presA, 'gestao', 'gerenciamento_contas', 'alterar'), true);
  });

  it('4. conta desativada (403), sessao expirada (401), assinatura adulterada (401) e logout global', async () => {
    const req = new NextRequest('http://127.0.0.1:3000/api/auth/me');
    const inactiveRes = await resolveServerSession(req, makeSupaDeps(SESSIONS.liderA1, 'inactive'));
    assert.equal(inactiveRes.ok, false);
    if (!inactiveRes.ok) assert.equal(inactiveRes.status, 403);

    const expiredToken = createLocalSessionToken(
      { userId: 'usr-1', username: 'u1', role: 'unidade', stakeId: 'stake-a', unitId: 'unit-a1' },
      { secretOverride: TEST_SECRET, now: Date.now() - 24 * 3600 * 1000 }
    );
    const expiredReq = new NextRequest('http://127.0.0.1:3000/api/auth/me', {
      headers: { cookie: `${LOCAL_SESSION_COOKIE_NAME}=${expiredToken}` },
    });
    const expiredRes = await resolveServerSession(expiredReq, {
      useSupabase: false,
      secretOverride: TEST_SECRET,
    });
    assert.equal(expiredRes.ok, false);
    if (!expiredRes.ok) assert.equal(expiredRes.status, 401);

    const tamperedReq = new NextRequest('http://127.0.0.1:3000/api/auth/me', {
      headers: { cookie: `${LOCAL_SESSION_COOKIE_NAME}=${makeSignedLocalCookie()}x` },
    });
    const tamperedRes = await resolveServerSession(tamperedReq, {
      useSupabase: false,
      secretOverride: TEST_SECRET,
    });
    assert.equal(tamperedRes.ok, false);
    if (!tamperedRes.ok) assert.equal(tamperedRes.status, 401);

    let signedOut = false;
    const logoutReq = new NextRequest('http://127.0.0.1:3000/api/auth/logout', { method: 'POST' });
    const logoutRes = await handleAuthLogout(logoutReq, {
      useSupabase: true,
      signOutGlobal: async () => {
        signedOut = true;
      },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(signedOut, true);
    assert.equal(logoutRes.cookies.get(LOCAL_SESSION_COOKIE_NAME)?.maxAge, 0);
  });

  it('5. push/subscribe GET anonimo nao vaza contagem global e POST bloqueia outro userId (403)', async () => {
    const anonGet = await getPushSub(
      new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe')
    );
    assert.equal(anonGet.status, 200);
    const anonJson = (await anonGet.json()) as Record<string, unknown>;
    assert.equal('subscriptionsCount' in anonJson, false, 'GET anonimo nao deve expor subscriptionsCount');

    const localToken = createLocalSessionToken({
      userId: 'usr-real-owner',
      username: 'owner',
      role: 'unidade',
      stakeId: 'stake-a',
      unitId: 'unit-a1',
    });
    const spoofPost = new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${LOCAL_SESSION_COOKIE_NAME}=${localToken}`,
      },
      body: JSON.stringify({
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/synth',
          keys: { p256dh: 'synth_key', auth: 'synth_auth' },
        },
        scope: 'unidade',
        userId: 'usr-other-victim',
      }),
    });
    const spoofRes = await postPushSub(spoofPost);
    assert.equal(spoofRes.status, 403);
  });

  it('6. DEC-02 recuperacao (anti-enumeracao + link assistido auditado sem senha), convite e MFA', async () => {
    // 6.1 Autorrecuperacao anti-enumeracao + rate limit (5/15min)
    let status = 200;
    for (let i = 0; i < 6; i++) {
      const req = new NextRequest('http://127.0.0.1:3000/api/auth/recovery/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.10' },
        body: JSON.stringify({ email: 'inexistente@example.test' }),
      });
      const res = await handleRecoveryRequest(req, {
        useSupabase: true,
        requestPasswordResetEmail: async () => {},
      });
      status = res.status;
      if (i < 5) assert.equal(res.status, 200);
    }
    assert.equal(status, 429);

    // 6.2 Link assistido pelo lider (DEC-02 = A+): negado para unidade; permitido e auditado para presidencia
    const deniedLink = await handleGenerateRecoveryLink(
      new NextRequest('http://127.0.0.1:3000/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.20' },
        body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
      }),
      makeSupaDeps(SESSIONS.liderA1)
    );
    assert.equal(deniedLink.status, 403);

    const audits: Array<Record<string, unknown>> = [];
    const okLink = await handleGenerateRecoveryLink(
      new NextRequest('http://127.0.0.1:3000/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.21' },
        body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
      }),
      {
        ...makeSupaDeps(SESSIONS.presA),
        findRecoveryTarget: async () => ({
          id: 'usr-lider-a1',
          email: 'lider-a1@example.test',
          status: 'active',
          stake_id: 'stake-a',
        }),
        generateRecoveryLink: async () => 'https://example.test/auth/recovery?one-time=synth',
        writeAuditLog: async (entry) => {
          audits.push(entry);
        },
      }
    );
    assert.equal(okLink.status, 200);
    const linkJson = (await okLink.json()) as { recoveryUrl: string };
    assert.equal(linkJson.recoveryUrl, 'https://example.test/auth/recovery?one-time=synth');
    assert.equal(audits.length, 1);
    assert.equal('password' in (audits[0].metadata as Record<string, unknown>), false);
    assert.equal('recoveryUrl' in (audits[0].metadata as Record<string, unknown>), false);

    // 6.3 Aceite de convite exige e-mail real e senha >= 8 chars
    const badEmailInvite = await handleAcceptInvite(
      new NextRequest('http://127.0.0.1:3000/api/auth/invites/accept', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.30' },
        body: JSON.stringify({ token: 't'.repeat(24), email: 'sem-arroba', password: 'Password123!' }),
      }),
      { useSupabase: true }
    );
    assert.equal(badEmailInvite.status, 400);

    const shortPwdInvite = await handleAcceptInvite(
      new NextRequest('http://127.0.0.1:3000/api/auth/invites/accept', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.31' },
        body: JSON.stringify({ token: 't'.repeat(24), email: 'novo@example.test', password: '123' }),
      }),
      { useSupabase: true }
    );
    assert.equal(shortPwdInvite.status, 400);

    // 6.4 Rate limit de login (10/15min)
    let loginStatus = 200;
    for (let i = 0; i < 11; i++) {
      const loginReq = new NextRequest('http://127.0.0.1:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.40' },
        body: JSON.stringify({ username: 'synth_target', password: 'wrong' }),
      });
      const res = await handleAuthLogin(loginReq, {
        useSupabase: true,
        lookupEmailByUsername: async () => 'synth@example.test',
        signInWithPassword: async () => ({ ok: false }),
      });
      loginStatus = res.status;
    }
    assert.equal(loginStatus, 429);

    // 6.5 Avaliacao de MFA para cargos privilegiados
    assert.deepEqual(evaluatePrivilegedMfaRequirement(SESSIONS.presA), {
      requiredForProduction: true,
      satisfied: false,
      recommendedMethod: 'totp',
    });
    assert.deepEqual(
      evaluatePrivilegedMfaRequirement({ ...SESSIONS.presA, aal: 'aal2' }),
      {
        requiredForProduction: true,
        satisfied: true,
        recommendedMethod: 'totp',
      }
    );
    assert.equal(evaluatePrivilegedMfaRequirement(SESSIONS.liderA1).requiredForProduction, false);
    assert.equal(fs.existsSync(path.join(process.cwd(), 'proxy.ts')), true, 'Next.js 16 proxy.ts deve existir');
    assert.equal(fs.existsSync(path.join(process.cwd(), 'middleware.ts')), false, 'middleware.ts depreciado nao deve existir');
  });

  it('7. politica gratuita de senha forte compensa Leaked Password Protection (Supabase Free)', async () => {
    assert.equal(validatePasswordStrength('12345').ok, false);
    assert.equal(validatePasswordStrength('A1!'.repeat(45)).ok, false);
    assert.equal(validatePasswordStrength('abcdefghij').ok, false);
    assert.equal(validatePasswordStrength('1234567890').ok, false);
    assert.equal(validatePasswordStrength('aaaaaaaaaa').ok, false);
    assert.equal(validatePasswordStrength('Password123!').ok, false);
    assert.equal(validatePasswordStrength('Mudar12345!').ok, false);
    assert.equal(validatePasswordStrength('Contagem123!').ok, false);
    assert.equal(
      validatePasswordStrength('JoaoSilva2026!A', { email: 'joaosilva@example.test' }).ok,
      false
    );
    assert.equal(
      validatePasswordStrength('LiderAla2026!A', { username: 'liderala' }).ok,
      false
    );
    assert.equal(
      validatePasswordStrength('V3r1f!c4_Estaca#29', { email: 'joaosilva@example.test', username: 'liderala' }).ok,
      true
    );

    const weakInviteRes = await handleAcceptInvite(
      new NextRequest('http://127.0.0.1:3000/api/auth/invites/accept', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.55' },
        body: JSON.stringify({
          token: 't'.repeat(24),
          email: 'novo@example.test',
          password: 'Password123!',
        }),
      }),
      { useSupabase: true }
    );
    assert.equal(weakInviteRes.status, 400);
    const weakInviteJson = (await weakInviteRes.json()) as { code?: string };
    assert.equal(weakInviteJson.code, 'PASSWORD_COMMON_LEAKED');
  });

  it('8. callback PKCE/OTP (/auth/callback) compativel com Redirect URLs do Supabase e protegido contra Open Redirect', async () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'app/auth/callback/route.ts')), true);

    assert.equal(sanitizeRelativeRedirectPath('/estaca/dashboard'), '/estaca/dashboard');
    assert.equal(sanitizeRelativeRedirectPath('https://evil.test/phish'), '/login');
    assert.equal(sanitizeRelativeRedirectPath('//evil.test/phish'), '/login');
    assert.equal(sanitizeRelativeRedirectPath('/\\evil.test/phish'), '/login');
    assert.equal(sanitizeRelativeRedirectPath('/ok\r\nSet-Cookie: bad=1'), '/login');

    // PKCE ?code=...
    let receivedCode = '';
    const pkceRes = await handleAuthCallback(
      new NextRequest('https://preview.example.test/auth/callback?code=synth-code-123&next=/estaca'),
      {
        useSupabase: true,
        exchangeCodeForSession: async (code) => {
          receivedCode = code;
          return { ok: true };
        },
      }
    );
    assert.equal(receivedCode, 'synth-code-123');
    assert.equal(pkceRes.status, 307);
    assert.equal(pkceRes.headers.get('location'), 'https://preview.example.test/estaca');
    assert.equal(pkceRes.headers.get('cache-control'), 'no-store');

    // OTP ?token_hash=...&type=recovery
    let otpType = '';
    const otpRes = await handleAuthCallback(
      new NextRequest(
        'https://preview.example.test/auth/callback?token_hash=synth-hash&type=recovery&next=//evil.test'
      ),
      {
        useSupabase: true,
        verifyOtpTokenHash: async (params) => {
          otpType = params.type;
          return { ok: true };
        },
      }
    );
    assert.equal(otpType, 'recovery');
    assert.equal(otpRes.status, 307);
    assert.equal(otpRes.headers.get('location'), 'https://preview.example.test/login');

    // Tipo invalido ou parametros ausentes
    const badTypeRes = await handleAuthCallback(
      new NextRequest('https://preview.example.test/auth/callback?token_hash=synth-hash&type=admin_hack'),
      { useSupabase: true }
    );
    assert.equal(badTypeRes.headers.get('location'), 'https://preview.example.test/login?auth_error=callback_failed');

    // Recovery request e generate-link apontam para /auth/callback?next=/login
    let capturedReqRedirect = '';
    await handleRecoveryRequest(
      new NextRequest('https://preview.example.test/api/auth/recovery/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.88' },
        body: JSON.stringify({ email: 'synth@example.test' }),
      }),
      {
        useSupabase: true,
        requestPasswordResetEmail: async (_email, redirectTo) => {
          capturedReqRedirect = redirectTo;
        },
      }
    );
    assert.equal(capturedReqRedirect, 'https://preview.example.test/auth/callback?next=/redefinir-senha');

    let capturedGenRedirect = '';
    await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.89' },
        body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
      }),
      {
        ...makeSupaDeps(SESSIONS.presA),
        findRecoveryTarget: async () => ({
          id: 'usr-lider-a1',
          email: 'lider-a1@example.test',
          status: 'active',
          stake_id: 'stake-a',
        }),
        generateRecoveryLink: async (_email, redirectTo) => {
          capturedGenRedirect = redirectTo;
          return 'https://example.test/auth/recovery?one-time=synth';
        },
        writeAuditLog: async () => {},
      }
    );
    assert.equal(capturedGenRedirect, 'https://preview.example.test/auth/callback?next=/redefinir-senha');
  });
});

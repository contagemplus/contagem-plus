import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  RECOVERY_VERIFIED_COOKIE_NAME,
  handleRecoveryRequest,
  handleRecoveryUpdatePassword,
  translateSupabaseRecoveryError,
} from '@/lib/server/auth-handlers';

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });
const BLOCK_RATE = async () => ({ allowed: false, retryAfterSec: 60, source: 'memory' as const });

describe('Recuperação de senha end-to-end (Supabase)', () => {
  it('handleRecoveryRequest envia redirectTo para /auth/callback?next=/redefinir-senha', async () => {
    let capturedRedirect = '';
    const req = new NextRequest('https://contagem-plus.vercel.app/api/auth/recovery/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'lider@example.test' }),
    });

    const res = await handleRecoveryRequest(req, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      requestPasswordResetEmail: async (_email, redirectTo) => {
        capturedRedirect = redirectTo;
      },
    });

    assert.equal(res.status, 200);
    assert.equal(
      capturedRedirect,
      'https://contagem-plus.vercel.app/auth/callback?next=/redefinir-senha'
    );
  });

  it('handleRecoveryUpdatePassword bloqueia cross-site, rate limit e senha fraca', async () => {
    const crossReq = new NextRequest(
      'https://contagem-plus.vercel.app/api/auth/recovery/update-password',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'sec-fetch-site': 'cross-site',
        },
        body: JSON.stringify({ password: 'SenhaForte!2026', tokenHash: 'abc123' }),
      }
    );
    const crossRes = await handleRecoveryUpdatePassword(crossReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
    });
    assert.equal(crossRes.status, 403);

    const rateReq = new NextRequest(
      'https://contagem-plus.vercel.app/api/auth/recovery/update-password',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'SenhaForte!2026', tokenHash: 'abc123' }),
      }
    );
    const rateRes = await handleRecoveryUpdatePassword(rateReq, {
      useSupabase: true,
      rateLimitChecker: BLOCK_RATE,
    });
    assert.equal(rateRes.status, 429);

    const weakReq = new NextRequest(
      'https://contagem-plus.vercel.app/api/auth/recovery/update-password',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: '123', tokenHash: 'abc123' }),
      }
    );
    const weakRes = await handleRecoveryUpdatePassword(weakReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
    });
    assert.equal(weakRes.status, 400);
  });

  it('handleRecoveryUpdatePassword recusa sem sessão/token e atualiza com tokenHash válido encerrando sessões', async () => {
    let signedOut = false;
    let updatedPassword = '';

    const missingReq = new NextRequest(
      'https://contagem-plus.vercel.app/api/auth/recovery/update-password',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'NovaSenhaForte!2026' }),
      }
    );
    const missingRes = await handleRecoveryUpdatePassword(missingReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      recoveryUpdateAdapter: {
        getCurrentUser: async () => null,
        verifyRecoveryTokenHash: async () => ({ ok: false }),
        setRecoverySession: async () => ({ ok: false }),
        updatePassword: async () => ({ ok: true }),
        signOutGlobal: async () => {
          signedOut = true;
        },
      },
    });
    assert.equal(missingRes.status, 401);

    const okReq = new NextRequest(
      'https://contagem-plus.vercel.app/api/auth/recovery/update-password',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          password: 'NovaSenhaForte!2026',
          tokenHash: 'tok-valido-sintetico',
        }),
      }
    );
    const okRes = await handleRecoveryUpdatePassword(okReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      recoveryUpdateAdapter: {
        getCurrentUser: async () => null,
        verifyRecoveryTokenHash: async (hash) => ({
          ok: hash === 'tok-valido-sintetico',
          email: 'lider@example.test',
        }),
        setRecoverySession: async () => ({ ok: false }),
        updatePassword: async (pwd) => {
          updatedPassword = pwd;
          return { ok: true };
        },
        signOutGlobal: async () => {
          signedOut = true;
        },
      },
    });
    assert.equal(okRes.status, 200);
    assert.equal(updatedPassword, 'NovaSenhaForte!2026');
    assert.equal(signedOut, true);
    assert.equal(okRes.cookies.get(RECOVERY_VERIFIED_COOKIE_NAME)?.maxAge, 0);
  });

  it('translateSupabaseRecoveryError traduz erros do Supabase Auth sem vazar inglês', () => {
    assert.match(
      translateSupabaseRecoveryError('New password should be different from the old password.'),
      /diferente da sua senha atual/i
    );
    assert.match(
      translateSupabaseRecoveryError('Password should be at least 6 characters'),
      /requisitos mínimos de segurança/i
    );
    assert.match(
      translateSupabaseRecoveryError('Email link is invalid or has expired'),
      /inválido ou expirou/i
    );
    assert.match(
      translateSupabaseRecoveryError('Auth session missing!'),
      /sessão de recuperação expirou/i
    );
    assert.match(
      translateSupabaseRecoveryError('For security purposes, you can only request this after 45 seconds.'),
      /Muitas tentativas/i
    );
    const fallback = translateSupabaseRecoveryError('Some unexpected upstream english error');
    assert.match(fallback, /Não foi possível atualizar a senha/i);
    assert.doesNotMatch(fallback, /unexpected|upstream|english/i);
  });

  it('não consome tokenHash quando confirmPassword diverge e preserva sessão em erro após verifyOtp', async () => {
    const secret = 'test-recovery-secret-123456';
    let verifyCalls = 0;
    let tokenConsumed = false;
    let activeUser: { id: string; email: string } | null = null;
    let updatedPassword = '';

    // 1. Divergência de senhas é barrada ANTES de chamar verifyRecoveryTokenHash
    const mismatchRes = await handleRecoveryUpdatePassword(
      new NextRequest('https://contagem-plus.vercel.app/api/auth/recovery/update-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          password: 'NovaSenhaForte!2026',
          confirmPassword: 'OutraSenhaForte!2026',
          tokenHash: 'tok-preservado',
        }),
      }),
      {
        useSupabase: true,
        secretOverride: secret,
        rateLimitChecker: ALLOW_RATE,
        recoveryUpdateAdapter: {
          getCurrentUser: async () => activeUser,
          verifyRecoveryTokenHash: async () => {
            verifyCalls += 1;
            return { ok: true, userId: 'usr-rec-1', email: 'lider@example.test' };
          },
          setRecoverySession: async () => ({ ok: false }),
          updatePassword: async () => ({ ok: true }),
          signOutGlobal: async () => {},
        },
      }
    );
    assert.equal(mismatchRes.status, 400);
    assert.equal(verifyCalls, 0);
    assert.match(((await mismatchRes.json()) as { error: string }).error, /não coincidem/i);

    // 2. Tentativa com senha igual à anterior: consome token, retorna erro em pt-BR + cookie assinado + recoverySessionActive
    const firstAttemptRes = await handleRecoveryUpdatePassword(
      new NextRequest('https://contagem-plus.vercel.app/api/auth/recovery/update-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          password: 'SenhaAntiga!2026',
          confirmPassword: 'SenhaAntiga!2026',
          tokenHash: 'tok-uso-unico',
        }),
      }),
      {
        useSupabase: true,
        secretOverride: secret,
        rateLimitChecker: ALLOW_RATE,
        recoveryUpdateAdapter: {
          getCurrentUser: async () => activeUser,
          verifyRecoveryTokenHash: async () => {
            if (tokenConsumed) return { ok: false };
            tokenConsumed = true;
            activeUser = { id: 'usr-rec-1', email: 'lider@example.test' };
            return { ok: true, userId: 'usr-rec-1', email: 'lider@example.test' };
          },
          setRecoverySession: async () => ({ ok: false }),
          updatePassword: async () => ({
            ok: false,
            error: 'New password should be different from the old password.',
          }),
          signOutGlobal: async () => {},
        },
      }
    );
    assert.equal(firstAttemptRes.status, 400);
    const firstJson = (await firstAttemptRes.json()) as {
      error: string;
      recoverySessionActive?: boolean;
    };
    assert.equal(firstJson.recoverySessionActive, true);
    assert.match(firstJson.error, /diferente da sua senha atual/i);
    assert.doesNotMatch(firstJson.error, /different from the old password/i);
    const recoveryCookie = firstAttemptRes.cookies.get(RECOVERY_VERIFIED_COOKIE_NAME)?.value;
    assert.ok(recoveryCookie);

    // 3. Reenvio com o MESMO tokenHash já consumido + cookie assinado funciona para o mesmo userId
    const secondAttemptRes = await handleRecoveryUpdatePassword(
      new NextRequest('https://contagem-plus.vercel.app/api/auth/recovery/update-password', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${RECOVERY_VERIFIED_COOKIE_NAME}=${recoveryCookie}`,
        },
        body: JSON.stringify({
          password: 'NovaSenhaValida!2027',
          confirmPassword: 'NovaSenhaValida!2027',
          tokenHash: 'tok-uso-unico',
        }),
      }),
      {
        useSupabase: true,
        secretOverride: secret,
        rateLimitChecker: ALLOW_RATE,
        recoveryUpdateAdapter: {
          getCurrentUser: async () => activeUser,
          verifyRecoveryTokenHash: async () => ({ ok: false }),
          setRecoverySession: async () => ({ ok: false }),
          updatePassword: async (pwd) => {
            updatedPassword = pwd;
            return { ok: true };
          },
          signOutGlobal: async () => {
            activeUser = null;
          },
        },
      }
    );
    assert.equal(secondAttemptRes.status, 200);
    assert.equal(updatedPassword, 'NovaSenhaValida!2027');
    assert.equal(secondAttemptRes.cookies.get(RECOVERY_VERIFIED_COOKIE_NAME)?.maxAge, 0);
  });

  it('bloqueia risco cross-account quando admin logado envia tokenHash inválido sem cookie assinado', async () => {
    let updatedPassword = false;
    const res = await handleRecoveryUpdatePassword(
      new NextRequest('https://contagem-plus.vercel.app/api/auth/recovery/update-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          password: 'NovaSenhaForte!2027',
          confirmPassword: 'NovaSenhaForte!2027',
          tokenHash: 'tok-expirado-de-outro-lider',
        }),
      }),
      {
        useSupabase: true,
        secretOverride: 'test-recovery-secret-123456',
        rateLimitChecker: ALLOW_RATE,
        recoveryUpdateAdapter: {
          getCurrentUser: async () => ({ id: 'admin-logado', email: 'admin@example.test' }),
          verifyRecoveryTokenHash: async () => ({ ok: false }),
          setRecoverySession: async () => ({ ok: false }),
          updatePassword: async () => {
            updatedPassword = true;
            return { ok: true };
          },
          signOutGlobal: async () => {},
        },
      }
    );
    assert.equal(res.status, 401);
    assert.equal(updatedPassword, false);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  handleRecoveryRequest,
  handleRecoveryUpdatePassword,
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
  });
});

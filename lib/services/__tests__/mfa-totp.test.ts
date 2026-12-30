import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import { handleAuthLogin } from '@/lib/server/auth-handlers';
import {
  handleMfaEnroll,
  handleMfaStatus,
  handleMfaUnenroll,
  handleMfaVerify,
  type MfaClientAdapter,
} from '@/lib/server/mfa-handlers';

function createFakeAdapter(overrides?: Partial<MfaClientAdapter>): MfaClientAdapter {
  return {
    getUser: async () => ({ id: 'user-1' }),
    getAal: async () => ({ currentLevel: 'aal1', nextLevel: 'aal2' }),
    listTotpFactors: async () => [
      { id: 'factor-old', friendlyName: 'Old', status: 'unverified' },
      { id: 'factor-1', friendlyName: 'Contagem+', status: 'verified' },
    ],
    enrollTotp: async () => ({
      ok: true,
      factorId: 'factor-new',
      qrCode: 'data:image/svg+xml;utf8,<svg></svg>',
      secret: 'JBSWY3DPEHPK3PXP',
      uri: 'otpauth://totp/Contagem+:user@example.test?secret=JBSWY3DPEHPK3PXP',
    }),
    challengeAndVerify: async ({ code }) =>
      code === '123456'
        ? { ok: true }
        : { ok: false, error: 'Código inválido ou expirado.' },
    unenroll: async () => ({ ok: true }),
    loadUserProfile: async () => ({
      id: 'user-1',
      stake_id: 'stake-1',
      unit_id: null,
      username: 'lider_estaca',
      email: 'lider@example.test',
      role: 'estaca',
      access_mode: 'geral',
      unit_access_scope: null,
      unit_full_access: true,
      status: 'active',
    }),
    ...overrides,
  };
}

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });
const BLOCK_RATE = async () => ({ allowed: false, retryAfterSec: 120, source: 'memory' as const });

describe('MFA TOTP (handlers server-side)', () => {
  it('handleAuthLogin retorna mfaRequired sem expor perfil quando usuário tem TOTP verificado', async () => {
    const req = new NextRequest('https://contagem-plus.vercel.app/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://contagem-plus.vercel.app',
      },
      body: JSON.stringify({
        username: 'lider_estaca',
        password: 'SenhaForte!2026',
      }),
    });

    const res = await handleAuthLogin(req, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      lookupEmailByUsername: async () => 'lider@example.test',
      signInWithPassword: async () => ({
        ok: true,
        userId: 'user-1',
        email: 'lider@example.test',
      }),
      loadProfileByUserId: async () => ({
        id: 'user-1',
        stake_id: 'stake-1',
        unit_id: null,
        username: 'lider_estaca',
        email: 'lider@example.test',
        role: 'estaca',
        access_mode: 'geral',
        unit_access_scope: null,
        unit_full_access: true,
        status: 'active',
      }),
      checkMfaRequirement: async () => ({
        mfaRequired: true,
        factorId: 'factor-1',
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.mfaRequired, true);
    assert.equal(data.factorId, 'factor-1');
    assert.equal(data.user, undefined);
  });

  it('handleMfaStatus retorna apenas fatores verificados', async () => {
    const req = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa');
    const res = await handleMfaStatus(req, {
      useSupabase: true,
      adapter: createFakeAdapter(),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.enabled, true);
    assert.equal(data.factors.length, 1);
    assert.equal(data.factors[0].id, 'factor-1');
  });

  it('handleMfaEnroll limpa fatores não verificados anteriores e devolve QR Code', async () => {
    const removed: string[] = [];
    const req = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/enroll', {
      method: 'POST',
      headers: { origin: 'https://contagem-plus.vercel.app' },
    });
    const res = await handleMfaEnroll(req, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      adapter: createFakeAdapter({
        unenroll: async (id) => {
          removed.push(id);
          return { ok: true };
        },
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(removed, ['factor-old']);
    assert.equal(data.factorId, 'factor-new');
    assert.match(data.qrCode, /^data:image\/svg\+xml/);
  });

  it('handleMfaVerify valida formato, rate limit e promove sessão para aal2', async () => {
    const badReq = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/verify', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://contagem-plus.vercel.app',
      },
      body: JSON.stringify({ factorId: 'factor-1', code: '12' }),
    });
    const badRes = await handleMfaVerify(badReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      adapter: createFakeAdapter(),
    });
    assert.equal(badRes.status, 400);

    const rateReq = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/verify', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://contagem-plus.vercel.app',
      },
      body: JSON.stringify({ factorId: 'factor-1', code: '123456' }),
    });
    const rateRes = await handleMfaVerify(rateReq, {
      useSupabase: true,
      rateLimitChecker: BLOCK_RATE,
      adapter: createFakeAdapter(),
    });
    assert.equal(rateRes.status, 429);

    const okReq = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/verify', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://contagem-plus.vercel.app',
      },
      body: JSON.stringify({ factorId: 'factor-1', code: '123456' }),
    });
    const okRes = await handleMfaVerify(okReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      adapter: createFakeAdapter(),
    });
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.aal, 'aal2');
    assert.equal(okData.user.username, 'lider_estaca');
  });

  it('handleMfaUnenroll rejeita requisição sem sessão ou de outra origem', async () => {
    const crossReq = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/unenroll', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
        'sec-fetch-site': 'cross-site',
      },
      body: JSON.stringify({ factorId: 'factor-1' }),
    });
    const crossRes = await handleMfaUnenroll(crossReq, {
      useSupabase: true,
      adapter: createFakeAdapter(),
    });
    assert.equal(crossRes.status, 403);

    const unauthReq = new NextRequest('https://contagem-plus.vercel.app/api/auth/mfa/unenroll', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://contagem-plus.vercel.app',
      },
      body: JSON.stringify({ factorId: 'factor-1' }),
    });
    const unauthRes = await handleMfaUnenroll(unauthReq, {
      useSupabase: true,
      adapter: createFakeAdapter({ getUser: async () => null }),
    });
    assert.equal(unauthRes.status, 401);
  });
});

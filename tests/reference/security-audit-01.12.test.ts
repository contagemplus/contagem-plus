import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  LOCAL_SESSION_COOKIE_NAME,
  createLocalSessionToken,
} from '@/lib/server/auth-guard';
import {
  DELETE as deletePushSub,
  GET as getPushSub,
  POST as postPushSub,
} from '@/app/api/notifications/push/subscribe/route';

const ROOT = process.cwd();

describe('01.12 — Auditoria automatizada de segurança local e hardening', () => {
  let isolatedDir = '';
  const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;

  before(() => {
    isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0112-'));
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

  it('1. next.config.ts desativa X-Powered-By, remove picsum.photos e define cabeçalhos de segurança', () => {
    const cfg = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
    assert.match(cfg, /poweredByHeader:\s*false/);
    assert.equal(cfg.includes('picsum.photos'), false, 'picsum.photos não utilizado deve ser removido');
    assert.match(cfg, /X-Frame-Options/);
    assert.match(cfg, /SAMEORIGIN/);
    assert.match(cfg, /Permissions-Policy/);
    assert.match(cfg, /Cross-Origin-Opener-Policy/);
    assert.match(cfg, /Content-Security-Policy/);
    assert.match(cfg, /object-src 'none'/);
    assert.match(cfg, /frame-ancestors 'self'/);
    assert.match(cfg, /base-uri 'self'/);
    assert.match(cfg, /form-action 'self'/);
    assert.match(cfg, /const IS_DEV = process\.env\.NODE_ENV !== 'production';/);
    assert.match(cfg, /"script-src 'self' 'unsafe-inline'"/);
  });

  it('2. package.json não contém dependências vulneráveis não utilizadas removidas em 01.12', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    assert.equal('@google/genai' in allDeps, false);
    assert.equal('@hookform/resolvers' in allDeps, false);
    assert.equal('firebase-tools' in allDeps, false);
  });

  it('3. rota push/subscribe exige autenticacao, bloqueia SSRF, HTTP, cross-site, payloads excessivos e aplica no-store', async () => {
    const getRes = await getPushSub(new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe'));
    assert.equal(getRes.headers.get('cache-control'), 'no-store');
    const getJson = (await getRes.json()) as Record<string, unknown>;
    assert.equal('subscriptionsCount' in getJson, false, 'GET anonimo não deve expor contagem global');

    const unauthPost = await postPushSub(
      new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    assert.equal(unauthPost.status, 401);
    assert.equal(unauthPost.headers.get('cache-control'), 'no-store');

    const authCookie = `${LOCAL_SESSION_COOKIE_NAME}=${createLocalSessionToken({
      userId: 'usr_synth_0112',
      username: 'synth_0112',
      role: 'unidade',
      stakeId: 'estaca-contagem',
      unitId: 'unit_synth_0112',
    })}`;

    const crossSiteReq = new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'cross-site',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({}),
    });
    const crossSiteRes = await postPushSub(crossSiteReq);
    assert.equal(crossSiteRes.status, 403);
    assert.equal(crossSiteRes.headers.get('cache-control'), 'no-store');

    const blockedEndpoints = [
      'http://push.example.com/sub',
      'https://localhost/sub',
      'https://127.0.0.1/sub',
      'https://10.0.0.1/sub',
      'https://192.168.1.1/sub',
      'https://172.16.0.1/sub',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/sub',
      'https://internal.local/sub',
    ];

    for (let i = 0; i < blockedEndpoints.length; i++) {
      const req = new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie,
          'x-forwarded-for': `203.0.113.${20 + i}`,
        },
        body: JSON.stringify({
          subscription: {
            endpoint: blockedEndpoints[i],
            keys: { p256dh: 'synth_p256dh', auth: 'synth_auth' },
          },
          scope: 'unidade',
          userId: 'usr_synth_0112',
        }),
      });
      const res = await postPushSub(req);
      assert.equal(res.status, 400, `Endpoint inseguro deveria ser bloqueado: ${blockedEndpoints[i]}`);
      assert.equal(res.headers.get('cache-control'), 'no-store');
    }

    const oversizedReq = new NextRequest('http://127.0.0.1:3000/api/notifications/push/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: authCookie,
        'x-forwarded-for': '203.0.113.50',
      },
      body: JSON.stringify({
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/synth',
          keys: { p256dh: 'a'.repeat(300), auth: 'synth_auth' },
        },
        scope: 'unidade',
        userId: 'usr_synth_0112',
      }),
    });
    const oversizedRes = await postPushSub(oversizedReq);
    assert.equal(oversizedRes.status, 400);

    const delCrossSite = new NextRequest(
      'http://127.0.0.1:3000/api/notifications/push/subscribe?endpoint=https://fcm.googleapis.com/test',
      {
        method: 'DELETE',
        headers: { 'sec-fetch-site': 'cross-site' },
      }
    );
    const delRes = await deletePushSub(delCrossSite);
    assert.equal(delRes.status, 403);
    assert.equal(delRes.headers.get('cache-control'), 'no-store');
  });

  it('4. rotas de conference-forms aplicam Cache-Control: no-store e cookies seguros em session DELETE', () => {
    for (const rel of [
      'app/api/conference-forms/route.ts',
      'app/api/conference-forms/[token]/route.ts',
      'app/api/conference-forms/session/route.ts',
    ]) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(content, /Cache-Control':\s*'no-store'/, `${rel} deve definir Cache-Control: no-store`);
    }

    const sessionRoute = fs.readFileSync(
      path.join(ROOT, 'app/api/conference-forms/session/route.ts'),
      'utf8'
    );
    const secureOccurrences = sessionRoute.match(/secure:\s*process\.env\.NODE_ENV === 'production' && request\.nextUrl\.protocol === 'https:'/g) || [];
    assert.equal(secureOccurrences.length, 2, 'POST e DELETE devem alinhar atributo secure do cookie');
  });

  it('5. geração de tokens de convite e frequência retroativa usa CSPRNG sem Math.random()', () => {
    const retro = fs.readFileSync(path.join(ROOT, 'lib/services/retroactive-attendance.ts'), 'utf8');
    assert.match(retro, /getRandomValues/);
    assert.equal(/Math\.random\(\)/.test(retro), false, 'retroactive-attendance.ts não deve usar Math.random()');

    const acc = fs.readFileSync(path.join(ROOT, 'lib/services/account-management.ts'), 'utf8');
    const inviteFnMatch = acc.match(/export function generateInviteToken[\s\S]*?\n\}/);
    assert.ok(inviteFnMatch, 'generateInviteToken deve existir');
    assert.equal(
      /Math\.random\(\)/.test(inviteFnMatch[0]),
      false,
      'generateInviteToken não deve cair para Math.random()'
    );
  });
});

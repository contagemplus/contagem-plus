import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  DELETE as deleteConferenceForm,
  GET as getConferenceForms,
  POST as postConferenceForm,
} from '@/app/api/conference-forms/route';
import { POST as postConferenceUpload } from '@/app/api/conference-forms/upload/route';
import { POST as postPushSub } from '@/app/api/notifications/push/subscribe/route';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  resetRateLimitsForTests,
} from '@/lib/server/conference-forms-security';
import {
  LOCAL_SESSION_COOKIE_NAME,
  createLocalSessionToken,
  type VerifiedServerSession,
} from '@/lib/server/auth-guard';
import {
  handleAuthLogout,
  handleGenerateRecoveryLink,
} from '@/lib/server/auth-handlers';
import {
  checkDistributedRateLimit,
  type DistributedRateLimitStore,
  type RateLimitBucketRow,
} from '@/lib/server/distributed-rate-limit';
import {
  deleteServerForm,
  upsertServerForm,
} from '@/lib/server/conference-forms-store';
import type { ConferenceConfirmationForm } from '@/lib/types';

const TEST_CONFERENCE_ID = 'conf-audit-0302';
const TEST_FORM_ID = 'cform-audit-stake-b-0302';
const TEST_FORM_TOKEN = 'tok-audit-stake-b-0302-synth';

function makeAdminCookie(stakeId: string, canManage = true): string {
  const token = createAdminSessionToken({
    userId: `usr-admin-${stakeId}`,
    role: 'estaca',
    stakeId,
    canManage,
  });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

function makePresSession(aal: 'aal1' | 'aal2'): VerifiedServerSession {
  return {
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
    aal,
  };
}

function makeMemoryBucketStore(): DistributedRateLimitStore {
  const map = new Map<string, RateLimitBucketRow>();
  return {
    async getBucket(key) {
      return map.get(key) ?? null;
    },
    async upsertBucket(row) {
      map.set(row.bucket_key, { ...row });
    },
  };
}

describe('03.02 — Auditoria de segurança (IDOR, CSRF, rate limit Postgres, MFA TOTP e política de senha)', () => {
  let isolatedDir = '';
  const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;

  before(() => {
    isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0302-'));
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

  it('1. /api/conference-forms bloqueia IDOR cross-stake (GET/POST/DELETE) e CSRF cross-site', async () => {
    const formStakeB: ConferenceConfirmationForm = {
      id: TEST_FORM_ID,
      token: TEST_FORM_TOKEN,
      conferenceId: TEST_CONFERENCE_ID,
      conferenceTitle: 'Conferencia Sintetica B',
      stakeId: 'stake-b',
      stakeName: 'Estaca Sintetica B',
      title: 'Formulario Sintetico Estaca B',
      status: 'open',
      sessionIds: [],
      sessionsSnapshot: [],
      fields: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await upsertServerForm(formStakeB, 'stake-b');

      // GET como Estaca A nao enxerga formulario da Estaca B
      const getRes = await getConferenceForms(
        new NextRequest(
          `https://preview.example.test/api/conference-forms?conferenceId=${TEST_CONFERENCE_ID}`,
          { headers: { cookie: makeAdminCookie('stake-a') } }
        )
      );
      assert.equal(getRes.status, 200);
      const getJson = (await getRes.json()) as { forms: ConferenceConfirmationForm[] };
      assert.equal(getJson.forms.some((f) => f.id === TEST_FORM_ID), false);

      // POST tentando sobrescrever formulario da Estaca B usando sessao da Estaca A -> 403
      const postOverwriteRes = await postConferenceForm(
        new NextRequest('https://preview.example.test/api/conference-forms', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: makeAdminCookie('stake-a'),
          },
          body: JSON.stringify({ form: { ...formStakeB, stakeId: 'stake-a' } }),
        })
      );
      assert.equal(postOverwriteRes.status, 403);

      // POST enviando stakeId da Estaca B -> 403
      const postCrossStakeRes = await postConferenceForm(
        new NextRequest('https://preview.example.test/api/conference-forms', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: makeAdminCookie('stake-a'),
          },
          body: JSON.stringify({ form: { ...formStakeB, id: 'cform-new-b', token: 'tok-new-b' } }),
        })
      );
      assert.equal(postCrossStakeRes.status, 403);

      // DELETE tentando excluir formulario da Estaca B usando sessao da Estaca A -> 403
      const delRes = await deleteConferenceForm(
        new NextRequest(
          `https://preview.example.test/api/conference-forms?formId=${TEST_FORM_ID}`,
          {
            method: 'DELETE',
            headers: { cookie: makeAdminCookie('stake-a') },
          }
        )
      );
      assert.equal(delRes.status, 403);

      // CSRF cross-site -> 403
      const csrfRes = await deleteConferenceForm(
        new NextRequest(
          `https://preview.example.test/api/conference-forms?formId=${TEST_FORM_ID}`,
          {
            method: 'DELETE',
            headers: {
              cookie: makeAdminCookie('stake-b'),
              'sec-fetch-site': 'cross-site',
            },
          }
        )
      );
      assert.equal(csrfRes.status, 403);
    } finally {
      await deleteServerForm(TEST_FORM_ID, 'stake-b');
    }
  });

  it('2. /api/conference-forms/upload bloqueia CSRF cross-site e aplica rate limit (429)', async () => {
    const csrfUpload = await postConferenceUpload(
      new NextRequest('https://preview.example.test/api/conference-forms/upload', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'sec-fetch-site': 'cross-site',
          'x-forwarded-for': '203.0.113.10',
          cookie: makeAdminCookie('stake-a'),
        },
        body: JSON.stringify({ dataUrl: 'invalid' }),
      })
    );
    assert.equal(csrfUpload.status, 403);

    let lastStatus = 200;
    for (let i = 0; i < 21; i++) {
      const res = await postConferenceUpload(
        new NextRequest('https://preview.example.test/api/conference-forms/upload', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '203.0.113.11',
          },
          body: JSON.stringify({ dataUrl: 'invalid' }),
        })
      );
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  });

  it('3. /api/notifications/push/subscribe bloqueia stake/escopo/unidade forjados e aceita unidade propria', async () => {
    const unitCookie = createLocalSessionToken({
      userId: 'usr-unit-a1',
      username: 'lider_a1',
      role: 'unidade',
      stakeId: 'stake-a',
      unitId: 'unit-a1',
      unitAccessScope: 'full',
    });

    const baseSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/audit-0302-synth',
      keys: { p256dh: 'synth_p256dh_key', auth: 'synth_auth_key' },
    };

    const crossStakeRes = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'unidade', stakeId: 'stake-b', unitId: 'unit-a1' }),
      })
    );
    assert.equal(crossStakeRes.status, 403);

    const forgedStakeScopeRes = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'estaca' }),
      })
    );
    assert.equal(forgedStakeScopeRes.status, 403);

    const crossUnitRes = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'unidade', unitId: 'unit-a2' }),
      })
    );
    assert.equal(crossUnitRes.status, 403);

    const okRes = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'unidade', unitId: 'unit-a1' }),
      })
    );
    assert.equal(okRes.status, 200);
  });

  it('4. logout bloqueia CSRF cross-site e generate-link exige MFA aal2 quando enforcePrivilegedMfa=true', async () => {
    const csrfLogout = await handleAuthLogout(
      new NextRequest('https://preview.example.test/api/auth/logout', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site' },
      }),
      { useSupabase: true, signOutGlobal: async () => {} }
    );
    assert.equal(csrfLogout.status, 403);

    const makeDeps = (aal: 'aal1' | 'aal2') => ({
      useSupabase: true,
      enforcePrivilegedMfa: true,
      getSupabaseSession: async () => ({
        userId: 'usr-pres-a',
        email: 'presidencia-a@example.test',
        aal,
        profile: {
          stake_id: 'stake-a',
          unit_id: null,
          username: 'presidencia_a',
          email: 'presidencia-a@example.test',
          role: 'estaca' as const,
          access_mode: 'geral' as const,
          unit_access_scope: null,
          unit_full_access: false,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
      findRecoveryTarget: async () => ({
        id: 'usr-lider-a1',
        email: 'lider-a1@example.test',
        status: 'active' as const,
        stake_id: 'stake-a',
      }),
      generateRecoveryLink: async () => 'https://example.test/auth/recovery?one-time=synth',
      writeAuditLog: async () => {},
    });

    assert.equal(makePresSession('aal1').aal, 'aal1');
    const aal1Res = await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
        body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
      }),
      makeDeps('aal1')
    );
    assert.equal(aal1Res.status, 403);
    const aal1Json = (await aal1Res.json()) as { code?: string };
    assert.equal(aal1Json.code, 'MFA_REQUIRED');

    const aal2Res = await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.21' },
        body: JSON.stringify({ targetUserId: 'usr-lider-a1' }),
      }),
      makeDeps('aal2')
    );
    assert.equal(aal2Res.status, 200);
  });

  it('5. checkDistributedRateLimit persiste entre cold starts (Postgres adapter) e degrada para memoria', async () => {
    const sharedStore = makeMemoryBucketStore();
    const baseTime = 1_800_000_000_000;

    const r1 = await checkDistributedRateLimit('login:synth', 2, 60_000, {
      store: sharedStore,
      now: baseTime,
    });
    assert.equal(r1.allowed, true);
    assert.equal(r1.source, 'postgres');

    // Simula cold start limpando estado em memoria
    resetRateLimitsForTests();
    const r2 = await checkDistributedRateLimit('login:synth', 2, 60_000, {
      store: sharedStore,
      now: baseTime + 1000,
    });
    assert.equal(r2.allowed, true);
    assert.equal(r2.source, 'postgres');

    const r3 = await checkDistributedRateLimit('login:synth', 2, 60_000, {
      store: sharedStore,
      now: baseTime + 2000,
    });
    assert.equal(r3.allowed, false);
    assert.equal(r3.source, 'postgres');
    assert.ok(r3.retryAfterSec >= 1);

    // Fallback gratuito em memoria quando sem store/service_role
    const fallback = await checkDistributedRateLimit('fallback:synth', 1, 60_000, {
      store: null,
      now: baseTime,
    });
    assert.equal(fallback.allowed, true);
    assert.equal(fallback.source, 'memory');
  });

  it('6. paridade de senha forte na UI e ausencia de service_role em client components ou eval()', () => {
    const convitePage = fs.readFileSync(path.join(process.cwd(), 'app/convite/[token]/page.tsx'), 'utf8');
    const resetPage = fs.readFileSync(path.join(process.cwd(), 'app/redefinir-senha/[token]/page.tsx'), 'utf8');

    assert.equal(convitePage.includes('validatePasswordStrength'), true);
    assert.equal(convitePage.includes('trimmedPassword.length < 6'), false);
    assert.equal(resetPage.includes('validatePasswordStrength'), true);
    assert.equal(resetPage.includes('trimmedPassword.length < 6'), false);

    const scanDirs = ['app', 'components', 'lib'];
    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
          out.push(...walk(full));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          out.push(full);
        }
      }
      return out;
    };

    for (const rootDir of scanDirs) {
      for (const filePath of walk(path.join(process.cwd(), rootDir))) {
        const content = fs.readFileSync(filePath, 'utf8');
        if (/^\s*['"]use client['"]/m.test(content)) {
          assert.equal(
            content.includes('SUPABASE_SERVICE_ROLE_KEY'),
            false,
            `SUPABASE_SERVICE_ROLE_KEY nao pode aparecer em client component: ${filePath}`
          );
        }
        assert.equal(/\beval\s*\(/.test(content), false, `eval() encontrado em ${filePath}`);
      }
    }
  });
});

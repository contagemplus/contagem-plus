import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  DELETE as deletePushSub,
  POST as postPushSub,
} from '@/app/api/notifications/push/subscribe/route';
import {
  LOCAL_SESSION_COOKIE_NAME,
  createLocalSessionToken,
} from '@/lib/server/auth-guard';
import {
  PushSubscriptionConflictError,
  countUserPushSubscriptionsPersistent,
  removePushSubscriptionPersistent,
  upsertPushSubscriptionPersistent,
  type PushSupabaseClientLike,
  type PushSupabaseQueryLike,
} from '@/lib/server/push-subscriptions-store';
import {
  OfflineSyncEngine,
  enqueueOutboxItem,
  listOutboxItems,
  updateOutboxItem,
} from '@/lib/sync';
import type { StorageLike, SyncTransport } from '@/lib/sync';

const ROOT = process.cwd();

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('03.07 — PWA, design e validação mobile após integração', () => {
  it('1. public/sw.js bloqueia /auth/, sanitiza push e corrige pushsubscriptionchange sem userId/scope fixo', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');

    for (const forbidden of [
      '/api/',
      '/auth/',
      '/confirmar-presenca/',
      '/convite/',
      '/redefinir-senha/',
    ]) {
      assert.ok(sw.includes(`'${forbidden}'`), `sw.js deve bloquear ${forbidden}`);
    }

    assert.match(sw, /function sanitizeNotificationAssetPath\(/);
    assert.match(sw, /function sanitizeNotificationText\(/);
    assert.match(sw, /sanitizeNotificationText\(payload\.title,\s*120\)/);
    assert.match(sw, /sanitizeNotificationText\(payload\.body,\s*240\)/);
    assert.match(sw, /NOTIFICATION_THEME_ICONS/);
    assert.match(sw, /'\/icon-192\.png'/);
    assert.match(sw, /sanitizeNotificationAssetPath\(payload\.icon,\s*themeIcon\)/);
    assert.match(sw, /sanitizeNotificationAssetPath\(payload\.badge,\s*'\/icon-badge-96\.png'\)/);

    const subChangeMatch = sw.match(/addEventListener\('pushsubscriptionchange'[\s\S]*?\}\);/);
    assert.ok(subChangeMatch, 'Listener pushsubscriptionchange deve existir');
    const subChangeBlock = subChangeMatch[0];
    assert.equal(subChangeBlock.includes('sw-refresh'), false, 'Não deve enviar userId fictício sw-refresh');
    assert.equal(
      /scope:\s*'unidade'/.test(subChangeBlock),
      false,
      'Não deve fixar scope unidade em pushsubscriptionchange'
    );
    assert.match(subChangeBlock, /credentials:\s*'same-origin'/);
  });

  it('2. POST /api/notifications/push/subscribe aceita renovação sem scope derivando role da sessão e bloqueia forjados', async () => {
    const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;
    const isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0307-'));
    process.env.CONFERENCE_FORMS_DATA_DIR = isolatedDir;

    const unitCookie = createLocalSessionToken({
      userId: 'usr-unit-0307',
      username: 'lider_0307',
      role: 'unidade',
      stakeId: 'stake-0307',
      unitId: 'unit-0307',
      unitAccessScope: 'full',
    });
    const stakeCookie = createLocalSessionToken({
      userId: 'usr-stake-0307',
      username: 'estaca_0307',
      role: 'estaca',
      stakeId: 'stake-0307',
    });

    const unitEndpoint = 'https://fcm.googleapis.com/fcm/send/0307-unit-refresh-synth';
    const stakeEndpoint = 'https://fcm.googleapis.com/fcm/send/0307-stake-refresh-synth';

    const buildSub = (endpoint: string) => ({
      endpoint,
      keys: { p256dh: 'synth_p256dh_0307', auth: 'synth_auth_0307' },
    });

    try {
      const unitRes = await postPushSub(
        new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
            'x-forwarded-for': '203.0.113.71',
          },
          body: JSON.stringify({ subscription: buildSub(unitEndpoint) }),
        })
      );
      assert.equal(unitRes.status, 200);
      assert.equal(unitRes.headers.get('cache-control'), 'no-store');

      const stakeRes = await postPushSub(
        new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${LOCAL_SESSION_COOKIE_NAME}=${stakeCookie}`,
            'x-forwarded-for': '203.0.113.72',
          },
          body: JSON.stringify({ subscription: buildSub(stakeEndpoint) }),
        })
      );
      assert.equal(stakeRes.status, 200);

      const nullScopeRes = await postPushSub(
        new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
            'x-forwarded-for': '203.0.113.73',
          },
          body: JSON.stringify({ subscription: buildSub(unitEndpoint), scope: null }),
        })
      );
      assert.equal(nullScopeRes.status, 400);

      const forgedScopeRes = await postPushSub(
        new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
            'x-forwarded-for': '203.0.113.74',
          },
          body: JSON.stringify({ subscription: buildSub(unitEndpoint), scope: 'estaca' }),
        })
      );
      assert.equal(forgedScopeRes.status, 403);
    } finally {
      await deletePushSub(
        new NextRequest(
          `https://preview.example.test/api/notifications/push/subscribe?endpoint=${encodeURIComponent(unitEndpoint)}`,
          {
            method: 'DELETE',
            headers: {
              cookie: `${LOCAL_SESSION_COOKIE_NAME}=${unitCookie}`,
              'x-forwarded-for': '203.0.113.75',
            },
          }
        )
      );
      await deletePushSub(
        new NextRequest(
          `https://preview.example.test/api/notifications/push/subscribe?endpoint=${encodeURIComponent(stakeEndpoint)}`,
          {
            method: 'DELETE',
            headers: {
              cookie: `${LOCAL_SESSION_COOKIE_NAME}=${stakeCookie}`,
              'x-forwarded-for': '203.0.113.76',
            },
          }
        )
      );
      if (prevDataDir === undefined) {
        delete process.env.CONFERENCE_FORMS_DATA_DIR;
      } else {
        process.env.CONFERENCE_FORMS_DATA_DIR = prevDataDir;
      }
      fs.rmSync(isolatedDir, { recursive: true, force: true });
    }
  });

  it('3. auth-provider inclui /auth como rota pública, limpa push antes do logout remoto e mantém CLEAR_SHELL_CACHE', () => {
    const src = fs.readFileSync(path.join(ROOT, 'components', 'auth-provider.tsx'), 'utf8');

    assert.match(src, /PUBLIC_ROUTE_PREFIXES\s*=\s*\[[\s\S]*?'\/auth'/);
    assert.match(src, /evaluateSafeLogoutCleanup/);
    assert.match(src, /CLEAR_SHELL_CACHE/);
    assert.match(src, /syncPushSubscription\(\{[\s\S]*?enabled:\s*false[\s\S]*?\}\)/);
    assert.match(src, /\.finally\(finalizeRemoteLogout\)/);
  });

  it('4. OfflineSyncEngine reprocessa itens failed com includeFailed=true e PwaLifecycleBar exibe erro/feedback', async () => {
    const storage = createMemoryStorage();
    const calls: string[] = [];
    const transport: SyncTransport = {
      saveAttendanceSession: async (input) => {
        calls.push(input.sessionDate);
        return {
          sessionId: 'sess-0307',
          version: 2,
          recordsSaved: input.records.length,
          idempotentReplay: false,
        };
      },
      createMemberWithHistory: async () => 'mem-1',
    };

    const item = enqueueOutboxItem(
      'usr-0307',
      {
        id: 'item-failed-1',
        operation: 'save_attendance_session',
        idempotencyKey: 'idem-0307-1',
        payload: {
          unitId: 'unit-0307',
          stakeId: 'stake-0307',
          sessionDate: '2026-12-20',
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 0,
          numericCount: 10,
          records: [],
          expectedVersion: 1,
          idempotencyKey: 'idem-0307-1',
        },
      },
      storage
    );
    updateOutboxItem('usr-0307', item.id, { status: 'failed', lastError: 'Erro transitório' }, storage);

    const engine = new OfflineSyncEngine({ userId: 'usr-0307', transport, storage });
    const defaultFlush = await engine.flush({ includeAuthRequired: true });
    assert.equal(defaultFlush.processed, 0, 'Sem includeFailed, item failed não é reenviado automaticamente');
    assert.equal(listOutboxItems('usr-0307', storage).length, 1);

    const retryFlush = await engine.flush({ includeAuthRequired: true, includeFailed: true });
    assert.equal(retryFlush.processed, 1);
    assert.equal(retryFlush.synced, 1);
    assert.equal(calls.length, 1);
    assert.equal(listOutboxItems('usr-0307', storage).length, 0);

    const bar = fs.readFileSync(
      path.join(ROOT, 'components', 'layout', 'PwaLifecycleBar.tsx'),
      'utf8'
    );
    assert.match(bar, /syncSummary\.failedCount/);
    assert.match(bar, /bg-error-container/);
    assert.match(bar, /includeFailed:\s*true/);
    assert.match(bar, /Falha ao sincronizar/);
  });

  it('5. Privacidade de notificações: corpo nativo sem nomes/idades, permissão por gesto, guia iOS e cancelamento', () => {
    const unitRunner = fs.readFileSync(
      path.join(ROOT, 'components', 'unit', 'UnitNotificationsRunner.tsx'),
      'utf8'
    );
    assert.match(unitRunner, /safeNativeBirthdayBody/);
    assert.match(unitRunner, /Abra o Contagem\+ para visualizar\./);
    assert.equal(
      unitRunner.includes('requestPermission'),
      false,
      'UnitNotificationsRunner não pode solicitar permissão automaticamente'
    );

    const stakeNotifier = fs.readFileSync(
      path.join(ROOT, 'components', 'stake', 'StakeSundayCompletionNotifier.tsx'),
      'utf8'
    );
    assert.equal(
      stakeNotifier.includes('requestPermission'),
      false,
      'StakeSundayCompletionNotifier não pode solicitar permissão automaticamente'
    );

    for (const rel of [
      'app/(app)/unidade/notificacoes/page.tsx',
      'app/(app)/estaca/notificacoes/page.tsx',
    ]) {
      const page = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(page, /getActivePushSubscriptionStatus/, `${rel} deve consultar assinatura ativa`);
      assert.match(page, /Cancelar push neste dispositivo/, `${rel} deve oferecer cancelamento explícito`);
      assert.match(page, /requiresPwaInstallForPush/, `${rel} deve respeitar requisito iOS standalone`);
      assert.match(page, /Adicionar à Tela de Início/, `${rel} deve exibir orientação iOS`);
      assert.match(page, /requestNotificationPermissionAndSync/, `${rel} deve solicitar permissão por gesto`);
      assert.match(page, /min-h-\[44px\]/, `${rel} deve garantir alvos de toque >= 44px`);
    }
  });

  it('6. Metadados básicos com noindex/nofollow, robots.txt bloqueando indexação e zero rastreadores/SEO comercial', () => {
    const layout = fs.readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8');
    assert.match(layout, /<meta name="robots" content="noindex, nofollow" \/>/);
    assert.match(layout, /<meta name="theme-color" content="#FFFFFF" \/>/);
    assert.match(layout, /apple-touch-icon\.png/);
    assert.match(layout, /\/manifest\.json/);

    const robotsPath = path.join(ROOT, 'public', 'robots.txt');
    assert.ok(fs.existsSync(robotsPath), 'public/robots.txt deve existir');
    const robots = fs.readFileSync(robotsPath, 'utf8');
    assert.match(robots, /User-agent:\s*\*/i);
    assert.match(robots, /Disallow:\s*\//i);

    assert.equal(fs.existsSync(path.join(ROOT, 'app', 'sitemap.ts')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'app', 'sitemap.xml')), false);

    const pkg = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
    const forbiddenTokens = [
      'gtag',
      'googletagmanager',
      'fbevents',
      'hotjar',
      'clarity',
      'plausible',
      '@vercel/analytics',
      '@vercel/speed-insights',
      'application/ld+json',
    ];
    for (const token of forbiddenTokens) {
      assert.equal(layout.toLowerCase().includes(token), false, `layout.tsx não deve conter ${token}`);
      assert.equal(pkg.toLowerCase().includes(token), false, `package.json não deve conter ${token}`);
    }
  });

  it('7. push-subscriptions-store persiste via Supabase RLS, mapeia conflito 42501/23505 e remove por usuário/estaca', async () => {
    const captured: { table?: string; upsertValues?: Record<string, unknown>; eqs: Array<[string, string]> } = {
      eqs: [],
    };
    let nextUpsertResult: { data?: { updated_at?: string } | null; error?: { code?: string } | null } = {
      data: { updated_at: '2026-12-27T19:00:00.000Z' },
      error: null,
    };
    const nextCount = 2;
    let nextDeleteCount = 1;

    type FakeQueryResult = {
      data?: { updated_at?: string } | null;
      count?: number | null;
      error?: { code?: string; message?: string } | null;
    };

    const makeFakeClient = (): PushSupabaseClientLike => ({
      from(table: string): PushSupabaseQueryLike {
        captured.table = table;
        const filters: Array<[string, string]> = [];
        let mode: 'select' | 'upsert' | 'delete' = 'select';
        const query: PushSupabaseQueryLike & PromiseLike<FakeQueryResult> = {
          select() {
            if (mode !== 'upsert') mode = 'select';
            return query;
          },
          upsert(values) {
            mode = 'upsert';
            captured.upsertValues = values;
            return query;
          },
          delete() {
            mode = 'delete';
            return query;
          },
          eq(column, value) {
            filters.push([column, value]);
            captured.eqs.push([column, value]);
            return query;
          },
          async single() {
            return nextUpsertResult;
          },
          then<TResult1 = FakeQueryResult, TResult2 = never>(
            onfulfilled?: ((value: FakeQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
          ) {
            const payload: FakeQueryResult =
              mode === 'delete'
                ? { count: nextDeleteCount, error: null }
                : { count: nextCount, error: null };
            return Promise.resolve(payload).then(onfulfilled, onrejected);
          },
        };
        return query;
      },
    });

    const client = makeFakeClient();
    const count = await countUserPushSubscriptionsPersistent('usr-1', 'stake-1', { supabaseClient: client });
    assert.equal(count, 2);
    assert.equal(captured.table, 'push_subscriptions');

    const saved = await upsertPushSubscriptionPersistent(
      {
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/0307-persist-synth',
          keys: { p256dh: 'synth_p256dh', auth: 'synth_auth' },
        },
        scope: 'unidade',
        userId: 'usr-1',
        unitId: 'unit-1',
        stakeId: 'stake-1',
      },
      { supabaseClient: client }
    );
    assert.equal(saved.storage, 'supabase');
    assert.equal(saved.updatedAt, '2026-12-27T19:00:00.000Z');
    assert.equal(captured.upsertValues?.user_id, 'usr-1');
    assert.equal(captured.upsertValues?.stake_id, 'stake-1');
    assert.equal(captured.upsertValues?.auth_key, 'synth_auth');

    for (const code of ['42501', '23505']) {
      nextUpsertResult = { data: null, error: { code } };
      await assert.rejects(
        () =>
          upsertPushSubscriptionPersistent(
            {
              subscription: {
                endpoint: 'https://fcm.googleapis.com/fcm/send/0307-conflict-synth',
                keys: { p256dh: 'synth_p256dh', auth: 'synth_auth' },
              },
              scope: 'unidade',
              userId: 'usr-2',
              stakeId: 'stake-1',
            },
            { supabaseClient: client }
          ),
        PushSubscriptionConflictError
      );
    }

    captured.eqs = [];
    const removed = await removePushSubscriptionPersistent(
      'https://fcm.googleapis.com/fcm/send/0307-persist-synth',
      'usr-1',
      'stake-1',
      { supabaseClient: client }
    );
    assert.equal(removed.removed, true);
    assert.equal(removed.storage, 'supabase');
    assert.deepEqual(captured.eqs, [
      ['endpoint', 'https://fcm.googleapis.com/fcm/send/0307-persist-synth'],
      ['user_id', 'usr-1'],
      ['stake_id', 'stake-1'],
    ]);

    nextDeleteCount = 0;
    const removedNone = await removePushSubscriptionPersistent(
      'https://fcm.googleapis.com/fcm/send/0307-missing-synth',
      'usr-1',
      'stake-1',
      { supabaseClient: client }
    );
    assert.equal(removedNone.removed, false);

    const routeSrc = fs.readFileSync(
      path.join(ROOT, 'app', 'api', 'notifications', 'push', 'subscribe', 'route.ts'),
      'utf8'
    );
    assert.match(routeSrc, /upsertPushSubscriptionPersistent/);
    assert.match(routeSrc, /removePushSubscriptionPersistent/);
    assert.match(routeSrc, /countUserPushSubscriptionsPersistent/);
    assert.match(routeSrc, /status:\s*409/);
  });

  it('8. scripts/generate-vapid-keys.mjs gera pares P-256 base64url válidos sem dependências externas', async () => {
    const mod = (await import('../../scripts/generate-vapid-keys.mjs')) as {
      generateVapidKeyPair: () => { publicKey: string; privateKey: string };
    };
    const decodeBase64Url = (val: string) => {
      const padded = val + '='.repeat((4 - (val.length % 4)) % 4);
      return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    };

    const a = mod.generateVapidKeyPair();
    const b = mod.generateVapidKeyPair();

    assert.equal(/[+/=]/.test(a.publicKey), false, 'publicKey deve ser base64url sem padding');
    assert.equal(/[+/=]/.test(a.privateKey), false, 'privateKey deve ser base64url sem padding');

    const pubBuf = decodeBase64Url(a.publicKey);
    const privBuf = decodeBase64Url(a.privateKey);
    assert.equal(pubBuf.length, 65, 'publicKey P-256 descomprimida deve ter 65 bytes');
    assert.equal(pubBuf[0], 0x04, 'publicKey P-256 descomprimida deve iniciar com 0x04');
    assert.equal(privBuf.length, 32, 'privateKey P-256 deve ter 32 bytes');

    assert.notEqual(a.publicKey, b.publicKey);
    assert.notEqual(a.privateKey, b.privateKey);
  });
});

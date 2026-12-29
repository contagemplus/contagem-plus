import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  NOTIFICATION_THEME_ICONS,
  getPwaNotificationCapabilities,
  resolveNotificationThemeIcon,
  sanitizeNotificationUrl,
  showNativeNotification,
  syncPushSubscription,
  urlBase64ToUint8Array,
} from '../pwa-notifications';
import {
  isWebPushServerConfigured,
  listPushSubscriptions,
  removePushSubscription,
  upsertPushSubscription,
} from '../../server/push-subscriptions-store';

describe('Infraestrutura PWA e Web Push de Notificações', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalPublicVapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const originalPrivateVapid = process.env.VAPID_PRIVATE_KEY;

  afterEach(() => {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
    if (originalNavigator) {
      Object.defineProperty(globalThis, 'navigator', originalNavigator);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }

    if (originalPublicVapid === undefined) {
      delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    } else {
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = originalPublicVapid;
    }

    if (originalPrivateVapid === undefined) {
      delete process.env.VAPID_PRIVATE_KEY;
    } else {
      process.env.VAPID_PRIVATE_KEY = originalPrivateVapid;
    }
  });

  it('1. sanitizeNotificationUrl permite apenas rotas internas seguras', () => {
    assert.equal(sanitizeNotificationUrl('/unidade/frequencia'), '/unidade/frequencia');
    assert.equal(sanitizeNotificationUrl('/estaca/inicio'), '/estaca/inicio');
    assert.equal(sanitizeNotificationUrl('https://malicious.example.com'), '/');
    assert.equal(sanitizeNotificationUrl('//evil.com'), '/');
    assert.equal(sanitizeNotificationUrl(undefined), '/');
  });

  it('2. urlBase64ToUint8Array decodifica chave VAPID base64url corretamente', () => {
    // 65 bytes (chave P-256 não comprimida simulada)
    const sampleBytes = new Uint8Array(65);
    sampleBytes[0] = 0x04;
    for (let i = 1; i < 65; i++) sampleBytes[i] = i;
    const base64url = Buffer.from(sampleBytes)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    const decoded = urlBase64ToUint8Array(base64url);
    assert.equal(decoded.length, 65);
    assert.equal(decoded[0], 0x04);
    assert.equal(decoded[64], 64);
  });

  it('3. showNativeNotification prioriza ServiceWorker.showNotification (Android/PWA) e faz fallback no desktop', async () => {
    const swCalls: Array<{ title: string; options: Record<string, unknown> }> = [];
    const windowCalls: Array<{ title: string; options: Record<string, unknown> }> = [];

    class FakeNotification {
      static permission: NotificationPermission = 'granted';
      onclick: (() => void) | null = null;
      constructor(title: string, options: Record<string, unknown>) {
        windowCalls.push({ title, options });
      }
    }

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        Notification: FakeNotification,
        isSecureContext: true,
        location: { pathname: '/' },
        focus: () => undefined,
      },
    });

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent: 'Android Chrome',
        serviceWorker: {
          getRegistration: async () => ({
            showNotification: async (title: string, options: Record<string, unknown>) => {
              swCalls.push({ title, options });
            },
          }),
        },
      },
    });

    const swMode = await showNativeNotification({
      title: 'Aniversariantes do dia',
      body: 'Aniversariantes de hoje: Maria.',
      tag: 'bday-1',
      url: '/unidade/dashboard',
      theme: 'birthday',
    });

    assert.equal(swMode, 'service-worker');
    assert.equal(swCalls.length, 1);
    assert.equal(windowCalls.length, 0);
    assert.equal(swCalls[0].options.icon, '/icons/notifications/birthday.png');
    assert.equal(swCalls[0].options.badge, '/icon-badge-96.png');
    assert.deepEqual(swCalls[0].options.data, { url: '/unidade/dashboard' });

    // Sem theme explícito -> fallback para ícone padrão /icon-192.png (evita fallback cinza "C")
    await showNativeNotification({
      title: 'Notificação padrão',
      body: 'Sem tema definido.',
      tag: 'default-1',
    });
    assert.equal(swCalls[1].options.icon, '/icon-192.png');
    assert.equal(swCalls[1].options.badge, '/icon-badge-96.png');

    // Sem ServiceWorker registrado -> fallback para window.Notification (Desktop)
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent: 'Windows Desktop',
        serviceWorker: {
          getRegistration: async () => undefined,
        },
      },
    });

    const winMode = await showNativeNotification({
      title: 'Frequência concluída',
      body: 'Todas as unidades lançaram hoje.',
      tag: 'sun-1',
      url: '/estaca/inicio',
      theme: 'attendance_done',
    });

    assert.equal(winMode, 'window');
    assert.equal(windowCalls.length, 1);
    assert.equal(windowCalls[0].options.icon, '/icons/notifications/attendance-done.png');
    assert.equal(windowCalls[0].options.badge, '/icon-badge-96.png');

    // Permissão negada -> skipped
    FakeNotification.permission = 'denied';
    const skippedMode = await showNativeNotification({
      title: 'Teste',
      body: 'Não deve disparar',
    });
    assert.equal(skippedMode, 'skipped');
  });

  it('4. getPwaNotificationCapabilities e syncPushSubscription detectam HTTPS, PWA iOS e VAPID', async () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        isSecureContext: false,
        Notification: { permission: 'default' },
        matchMedia: () => ({ matches: false }),
      },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        platform: 'iPhone',
        maxTouchPoints: 5,
        serviceWorker: {},
      },
    });

    const caps = getPwaNotificationCapabilities();
    assert.equal(caps.isIOS, true);
    assert.equal(caps.isStandalonePwa, false);
    assert.equal(caps.requiresPwaInstallForPush, true);
    assert.equal(caps.isSecureContext, false);

    const httpsMissing = await syncPushSubscription({
      scope: 'unidade',
      userId: 'u1',
      unitId: 'u_barreiro',
      enabled: true,
    });
    assert.equal(httpsMissing.status, 'requires_https');
  });

  it('5. push-subscriptions-store gerencia CRUD de inscrições e detecção VAPID no servidor', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-push-test-'));
    const storeFile = path.join(tmpDir, 'push-subscriptions.json');

    try {
      delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      delete process.env.VAPID_PRIVATE_KEY;
      assert.equal(isWebPushServerConfigured(), false);

      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'pub-key';
      process.env.VAPID_PRIVATE_KEY = 'priv-key';
      assert.equal(isWebPushServerConfigured(), true);

      const saved1 = upsertPushSubscription(
        {
          subscription: {
            endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
            expirationTime: null,
            keys: { p256dh: 'p256-1', auth: 'auth-1' },
          },
          scope: 'unidade',
          userId: 'usr-1',
          unitId: 'u_barreiro',
        },
        storeFile
      );
      assert.equal(saved1.scope, 'unidade');
      assert.equal(listPushSubscriptions(undefined, storeFile).length, 1);

      // Upsert com mesmo endpoint atualiza registro sem duplicar
      upsertPushSubscription(
        {
          subscription: {
            endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
            expirationTime: 123456,
            keys: { p256dh: 'p256-2', auth: 'auth-2' },
          },
          scope: 'unidade',
          userId: 'usr-1',
          unitId: 'u_barreiro',
        },
        storeFile
      );
      const list = listPushSubscriptions({ unitId: 'u_barreiro' }, storeFile);
      assert.equal(list.length, 1);
      assert.equal(list[0].keys.p256dh, 'p256-2');

      assert.equal(
        removePushSubscription('https://fcm.googleapis.com/fcm/send/abc123', storeFile),
        true
      );
      assert.equal(listPushSubscriptions(undefined, storeFile).length, 0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('6. Service Worker, manifest, layout e notificadores contêm integrações PWA/Push completas', () => {
    const rootDir = process.cwd();
    const swSrc = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'public', 'manifest.json'), 'utf8')
    ) as Record<string, unknown>;
    const layoutSrc = fs.readFileSync(path.join(rootDir, 'app', 'layout.tsx'), 'utf8');
    const unitRunnerSrc = fs.readFileSync(
      path.join(rootDir, 'components', 'unit', 'UnitNotificationsRunner.tsx'),
      'utf8'
    );
    const stakeNotifierSrc = fs.readFileSync(
      path.join(rootDir, 'components', 'stake', 'StakeSundayCompletionNotifier.tsx'),
      'utf8'
    );

    assert.equal(manifest.id, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');

    assert.match(layoutSrc, /mobile-web-app-capable/);
    assert.match(layoutSrc, /apple-mobile-web-app-title/);

    assert.match(swSrc, /addEventListener\(['"]push['"]/);
    assert.match(swSrc, /addEventListener\(['"]notificationclick['"]/);
    assert.match(swSrc, /addEventListener\(['"]pushsubscriptionchange['"]/);
    assert.match(swSrc, /clients\.openWindow/);

    assert.match(unitRunnerSrc, /showNativeNotification/);
    assert.match(unitRunnerSrc, /syncPushSubscription/);
    assert.doesNotMatch(unitRunnerSrc, /new Notification\(/);

    assert.match(stakeNotifierSrc, /showNativeNotification/);
    assert.match(stakeNotifierSrc, /syncPushSubscription/);
    assert.doesNotMatch(stakeNotifierSrc, /new Notification\(/);

    // Garante que o ícone da barra de status (badge) é um PNG 96x96 RGBA com fundo transparente
    const badgePath = path.join(rootDir, 'public', 'icon-badge-96.png');
    assert.equal(fs.existsSync(badgePath), true, 'public/icon-badge-96.png deve existir');
    const badgeBuf = fs.readFileSync(badgePath);
    // Assinatura PNG + IHDR (width, height, bitDepth, colorType)
    assert.deepEqual(
      badgeBuf.subarray(0, 8),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    assert.equal(badgeBuf.readUInt32BE(16), 96, 'badge width deve ser 96');
    assert.equal(badgeBuf.readUInt32BE(20), 96, 'badge height deve ser 96');
    assert.equal(badgeBuf[25], 6, 'badge colorType deve ser 6 (RGBA com canal alpha)');
    assert.match(swSrc, /'\/icon-badge-96\.png'/);
    const icons = manifest.icons as Array<{ src: string; purpose?: string; sizes?: string }>;
    assert.ok(
      icons.some(
        (i) => i.src === '/icon-badge-96.png' && i.purpose === 'monochrome' && i.sizes === '96x96'
      ),
      'manifest.json deve declarar icon-badge-96.png como monochrome'
    );

    // Garante que todos os 6 ícones temáticos existem como PNG 192x192 RGBA e estão no precache do SW
    assert.equal(resolveNotificationThemeIcon(undefined), '/icon-192.png');
    for (const [theme, publicPath] of Object.entries(NOTIFICATION_THEME_ICONS)) {
      const diskPath = path.join(rootDir, 'public', publicPath.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Ícone temático ${theme} (${publicPath}) deve existir`);
      const buf = fs.readFileSync(diskPath);
      assert.deepEqual(
        buf.subarray(0, 8),
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      );
      assert.equal(buf.readUInt32BE(16), 192, `${publicPath} width deve ser 192`);
      assert.equal(buf.readUInt32BE(20), 192, `${publicPath} height deve ser 192`);
      assert.equal(buf[25], 6, `${publicPath} colorType deve ser 6 (RGBA)`);
      assert.ok(swSrc.includes(`'${publicPath}'`), `sw.js deve fazer precache de ${publicPath}`);
    }

    const stakeNotifPageSrc = fs.readFileSync(
      path.join(rootDir, 'app', '(app)', 'estaca', 'notificacoes', 'page.tsx'),
      'utf8'
    );
    const unitNotifPageSrc = fs.readFileSync(
      path.join(rootDir, 'app', '(app)', 'unidade', 'notificacoes', 'page.tsx'),
      'utf8'
    );
    assert.match(unitRunnerSrc, /'attendance_reminder'/);
    assert.match(unitRunnerSrc, /'attendance_pending'/);
    assert.match(unitRunnerSrc, /'birthday'/);
    assert.match(stakeNotifierSrc, /theme:\s*'attendance_done'/);
    assert.match(stakeNotifPageSrc, /theme:\s*'stake_bell'/);
    assert.match(unitNotifPageSrc, /theme:\s*'unit_bell'/);
  });
});

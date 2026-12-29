'use client';

export type NotificationScope = 'unidade' | 'estaca';

export type NotificationTheme =
  | 'birthday'
  | 'attendance_reminder'
  | 'attendance_pending'
  | 'attendance_done'
  | 'stake_bell'
  | 'unit_bell';

export const NOTIFICATION_THEME_ICONS: Record<NotificationTheme, string> = {
  birthday: '/icons/notifications/birthday.png',
  attendance_reminder: '/icons/notifications/attendance-reminder.png',
  attendance_pending: '/icons/notifications/attendance-pending.png',
  attendance_done: '/icons/notifications/attendance-done.png',
  stake_bell: '/icons/notifications/stake-bell.png',
  unit_bell: '/icons/notifications/unit-bell.png',
};

export function resolveNotificationThemeIcon(theme?: NotificationTheme): string {
  if (theme && theme in NOTIFICATION_THEME_ICONS) {
    return NOTIFICATION_THEME_ICONS[theme];
  }
  return '/icon-192.png';
}

export interface NativeNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  icon?: string;
  badge?: string;
  theme?: NotificationTheme;
  renotify?: boolean;
}

export interface PwaNotificationCapabilities {
  isSupported: boolean;
  isSecureContext: boolean;
  isStandalonePwa: boolean;
  isIOS: boolean;
  requiresPwaInstallForPush: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasVapidPublicKey: boolean;
  permission: NotificationPermission | 'unsupported';
}

export interface PushSyncContext {
  scope: NotificationScope;
  userId: string;
  unitId?: string;
  stakeId?: string;
  enabled: boolean;
}

export type PushSyncStatus =
  | 'subscribed'
  | 'unsubscribed'
  | 'awaiting_vapid'
  | 'requires_https'
  | 'requires_pwa'
  | 'denied'
  | 'unsupported'
  | 'error';

export interface PushSyncResult {
  status: PushSyncStatus;
  endpoint?: string;
}

const PUSH_CACHE_STORAGE_KEY = 'contagem_push_subscription_v1';

/**
 * Garante URL relativa da mesma origem para evitar redirecionamentos externos em notificações.
 */
export function sanitizeNotificationUrl(url?: string): string {
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
    return url;
  }
  return '/';
}

/**
 * Converte chave pública VAPID base64url em Uint8Array compatível com BufferSource para PushManager.subscribe.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const clean = base64String.trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');

  let rawData = '';
  if (typeof globalThis.atob === 'function') {
    rawData = globalThis.atob(base64);
  } else if (typeof Buffer !== 'undefined') {
    rawData = Buffer.from(base64, 'base64').toString('binary');
  }

  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getVapidPublicKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key ? key : null;
}

export function getPwaNotificationCapabilities(): PwaNotificationCapabilities {
  if (typeof window === 'undefined') {
    return {
      isSupported: false,
      isSecureContext: false,
      isStandalonePwa: false,
      isIOS: false,
      requiresPwaInstallForPush: false,
      hasServiceWorker: false,
      hasPushManager: false,
      hasVapidPublicKey: Boolean(getVapidPublicKey()),
      permission: 'unsupported',
    };
  }

  const hasNotification = 'Notification' in window;
  const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasPushManager = typeof window !== 'undefined' && 'PushManager' in window;
  const isSecure = Boolean(window.isSecureContext);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);

  const isStandaloneDisplayMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isNavigatorStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  const isStandalonePwa = isStandaloneDisplayMode || isNavigatorStandalone;

  const requiresPwaInstallForPush = isIOS && !isStandalonePwa;
  const permission: NotificationPermission | 'unsupported' = hasNotification
    ? window.Notification.permission
    : 'unsupported';

  return {
    isSupported: hasNotification,
    isSecureContext: isSecure,
    isStandalonePwa,
    isIOS,
    requiresPwaInstallForPush,
    hasServiceWorker,
    hasPushManager,
    hasVapidPublicKey: Boolean(getVapidPublicKey()),
    permission,
  };
}

/**
 * Exibe notificação nativa priorizando ServiceWorkerRegistration.showNotification
 * (obrigatório no Chrome Android e PWA instalado) e fazendo fallback para window.Notification no desktop.
 */
export async function showNativeNotification(
  payload: NativeNotificationPayload
): Promise<'service-worker' | 'window' | 'skipped'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'skipped';
  }
  if (window.Notification.permission !== 'granted') {
    return 'skipped';
  }

  const safeUrl = sanitizeNotificationUrl(payload.url);
  const icon = payload.icon || resolveNotificationThemeIcon(payload.theme);
  const badge = payload.badge || '/icon-badge-96.png';

  // Prioridade 1: Service Worker (Android Chrome, PWA Android/iOS e Desktop em produção)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        const swOptions: NotificationOptions & { renotify?: boolean } = {
          body: payload.body,
          tag: payload.tag,
          icon,
          badge,
          renotify: Boolean(payload.renotify),
          data: { url: safeUrl },
        };
        await registration.showNotification(payload.title, swOptions);
        return 'service-worker';
      }
    } catch {
      // Continua para fallback window.Notification caso SW não possa exibir agora
    }
  }

  // Prioridade 2: Construtor window.Notification (Desktop Chrome/Edge/Firefox sem SW ativo)
  try {
    const notification = new window.Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon,
      badge,
      data: { url: safeUrl },
    });

    notification.onclick = () => {
      try {
        window.focus();
        if (window.location.pathname !== safeUrl) {
          window.location.assign(safeUrl);
        }
      } catch {
        // Ignora erro de navegação/foco em ambientes restritos
      }
    };

    return 'window';
  } catch {
    return 'skipped';
  }
}

async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;

    if (typeof window !== 'undefined' && window.isSecureContext) {
      return await navigator.serviceWorker.register('/sw.js');
    }
  } catch {
    return null;
  }
  return null;
}

function readPushCacheEndpoint(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUSH_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { endpoint?: string };
    return typeof parsed.endpoint === 'string' ? parsed.endpoint : null;
  } catch {
    return null;
  }
}

function writePushCache(meta: { endpoint: string; scope: NotificationScope; userId: string }): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PUSH_CACHE_STORAGE_KEY,
      JSON.stringify({ ...meta, syncedAt: new Date().toISOString() })
    );
  } catch {
    // Ignora falha de storage
  }
}

function clearPushCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PUSH_CACHE_STORAGE_KEY);
  } catch {
    // Ignora falha de storage
  }
}

/**
 * Sincroniza a inscrição Web Push (VAPID) do navegador/PWA com o endpoint do servidor quando aplicável.
 * Em localhost/HTTP ou sem chave VAPID configurada, retorna status explícito sem gerar erro ao usuário.
 */
export async function syncPushSubscription(context: PushSyncContext): Promise<PushSyncResult> {
  const caps = getPwaNotificationCapabilities();

  if (!context.enabled) {
    try {
      if (caps.hasServiceWorker) {
        const reg = await navigator.serviceWorker.getRegistration();
        const existingSub = reg ? await reg.pushManager.getSubscription() : null;
        if (existingSub) {
          const endpoint = existingSub.endpoint;
          await existingSub.unsubscribe().catch(() => false);
          await fetch('/api/notifications/push/subscribe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint }),
          }).catch(() => undefined);
        }
      } else {
        const cachedEndpoint = readPushCacheEndpoint();
        if (cachedEndpoint) {
          await fetch('/api/notifications/push/subscribe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: cachedEndpoint }),
          }).catch(() => undefined);
        }
      }
    } catch {
      // Limpeza best-effort
    }
    clearPushCache();
    return { status: 'unsubscribed' };
  }

  if (!caps.isSupported) {
    return { status: 'unsupported' };
  }

  if (!caps.isSecureContext) {
    return { status: 'requires_https' };
  }

  if (caps.requiresPwaInstallForPush) {
    return { status: 'requires_pwa' };
  }

  if (!caps.hasServiceWorker || !caps.hasPushManager) {
    return { status: 'unsupported' };
  }

  if (caps.permission !== 'granted') {
    return { status: 'denied' };
  }

  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    return { status: 'awaiting_vapid' };
  }

  try {
    const registration = await ensureServiceWorkerRegistration();
    if (!registration || !registration.pushManager) {
      return { status: 'unsupported' };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { status: 'error' };
    }

    const response = await fetch('/api/notifications/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          expirationTime: subJson.expirationTime ?? null,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        },
        scope: context.scope,
        userId: context.userId,
        unitId: context.unitId,
        stakeId: context.stakeId,
      }),
    });

    if (!response.ok) {
      return { status: 'error' };
    }

    writePushCache({
      endpoint: subJson.endpoint,
      scope: context.scope,
      userId: context.userId,
    });

    return { status: 'subscribed', endpoint: subJson.endpoint };
  } catch {
    return { status: 'error' };
  }
}

export async function requestNotificationPermissionAndSync(
  context: Omit<PushSyncContext, 'enabled'> & { enabled?: boolean }
): Promise<{
  permission: NotificationPermission | 'unsupported';
  pushSync: PushSyncResult;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      pushSync: { status: 'unsupported' },
    };
  }

  const permission = await window.Notification.requestPermission();
  const pushSync = await syncPushSubscription({
    scope: context.scope,
    userId: context.userId,
    unitId: context.unitId,
    stakeId: context.stakeId,
    enabled: Boolean(context.enabled ?? true) && permission === 'granted',
  });

  return { permission, pushSync };
}

export async function getActivePushSubscriptionStatus(): Promise<{
  hasSubscription: boolean;
  endpoint?: string;
}> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { hasSubscription: false };
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = registration ? await registration.pushManager?.getSubscription() : null;
    if (sub) {
      return { hasSubscription: true, endpoint: sub.endpoint };
    }
  } catch {
    // Ignora falha ao consultar PushManager
  }
  return { hasSubscription: false };
}

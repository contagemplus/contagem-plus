export const NOTIFICATION_PREFS_STORAGE_PREFIX = 'contagem_plus_notification_prefs_v1_';
export const NOTIFICATION_PREFS_UPDATED_EVENT = 'contagem_plus_notification_prefs_updated';

export type ExistingNotificationId = 'stake_sunday_attendance_completion';

export interface ExistingNotificationMetadata {
  id: ExistingNotificationId;
  title: string;
  scope: 'estaca';
  scopeLabel: string;
  scheduleLabel: string;
  description: string;
  sourceComponent: string;
}

/**
 * Catálogo fiel das notificações atualmente implementadas no aplicativo.
 * Importante: espelha exclusivamente o que existe em produção.
 */
export const EXISTING_APP_NOTIFICATIONS: readonly ExistingNotificationMetadata[] = [
  {
    id: 'stake_sunday_attendance_completion',
    title: 'Conclusão da frequência de domingo',
    scope: 'estaca',
    scopeLabel: 'Base Estaca',
    scheduleLabel: 'Somente aos domingos',
    description:
      'Avisa os líderes da Estaca logados assim que todas as unidades ativas concluírem o lançamento da frequência de domingo, informando o valor total consolidado.',
    sourceComponent: 'StakeSundayCompletionNotifier',
  },
] as const;

export interface NotificationPreferences {
  enabled: boolean;
  items: {
    stakeSundayAttendanceCompletion: boolean;
  };
  channels: {
    inAppToast: boolean;
    browserNotification: boolean;
  };
  updatedAt: string | null;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  items: {
    stakeSundayAttendanceCompletion: true,
  },
  channels: {
    inAppToast: true,
    browserNotification: true,
  },
  updatedAt: null,
};

export interface NotificationPreferencesPatch {
  enabled?: boolean;
  items?: Partial<NotificationPreferences['items']>;
  channels?: Partial<NotificationPreferences['channels']>;
}

const memoryStorage = new Map<string, NotificationPreferences>();

function normalizeUserKey(userIdentifier?: string): string {
  const trimmed = (userIdentifier || 'estaca').trim();
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '_') || 'estaca';
}

export function getNotificationPreferencesStorageKey(userIdentifier?: string): string {
  return `${NOTIFICATION_PREFS_STORAGE_PREFIX}${normalizeUserKey(userIdentifier)}`;
}

function cloneDefaultPreferences(): NotificationPreferences {
  return {
    enabled: DEFAULT_NOTIFICATION_PREFERENCES.enabled,
    items: { ...DEFAULT_NOTIFICATION_PREFERENCES.items },
    channels: { ...DEFAULT_NOTIFICATION_PREFERENCES.channels },
    updatedAt: DEFAULT_NOTIFICATION_PREFERENCES.updatedAt,
  };
}

function mergeWithDefaults(raw: unknown): NotificationPreferences {
  const base = cloneDefaultPreferences();
  if (!raw || typeof raw !== 'object') return base;

  const candidate = raw as Partial<NotificationPreferences>;
  return {
    enabled: typeof candidate.enabled === 'boolean' ? candidate.enabled : base.enabled,
    items: {
      stakeSundayAttendanceCompletion:
        typeof candidate.items?.stakeSundayAttendanceCompletion === 'boolean'
          ? candidate.items.stakeSundayAttendanceCompletion
          : base.items.stakeSundayAttendanceCompletion,
    },
    channels: {
      inAppToast:
        typeof candidate.channels?.inAppToast === 'boolean'
          ? candidate.channels.inAppToast
          : base.channels.inAppToast,
      browserNotification:
        typeof candidate.channels?.browserNotification === 'boolean'
          ? candidate.channels.browserNotification
          : base.channels.browserNotification,
    },
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : null,
  };
}

function emitPreferencesUpdated(storageKey: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NOTIFICATION_PREFS_UPDATED_EVENT, {
        detail: { storageKey },
      })
    );
  }
}

export function getNotificationPreferences(userIdentifier?: string): NotificationPreferences {
  const storageKey = getNotificationPreferencesStorageKey(userIdentifier);

  if (typeof window === 'undefined') {
    const existing = memoryStorage.get(storageKey);
    return existing ? mergeWithDefaults(existing) : cloneDefaultPreferences();
  }

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return cloneDefaultPreferences();
    return mergeWithDefaults(JSON.parse(raw));
  } catch {
    return cloneDefaultPreferences();
  }
}

export function saveNotificationPreferences(
  patch: NotificationPreferencesPatch,
  userIdentifier?: string
): NotificationPreferences {
  const storageKey = getNotificationPreferencesStorageKey(userIdentifier);
  const current = getNotificationPreferences(userIdentifier);

  const next: NotificationPreferences = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    items: {
      stakeSundayAttendanceCompletion:
        typeof patch.items?.stakeSundayAttendanceCompletion === 'boolean'
          ? patch.items.stakeSundayAttendanceCompletion
          : current.items.stakeSundayAttendanceCompletion,
    },
    channels: {
      inAppToast:
        typeof patch.channels?.inAppToast === 'boolean'
          ? patch.channels.inAppToast
          : current.channels.inAppToast,
      browserNotification:
        typeof patch.channels?.browserNotification === 'boolean'
          ? patch.channels.browserNotification
          : current.channels.browserNotification,
    },
    updatedAt: new Date().toISOString(),
  };

  if (typeof window === 'undefined') {
    memoryStorage.set(storageKey, next);
  } else {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      memoryStorage.set(storageKey, next);
    }
    emitPreferencesUpdated(storageKey);
  }

  return next;
}

export function resetNotificationPreferences(userIdentifier?: string): NotificationPreferences {
  const storageKey = getNotificationPreferencesStorageKey(userIdentifier);
  const defaults = cloneDefaultPreferences();

  memoryStorage.delete(storageKey);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignora restrição de acesso ao storage
    }
    emitPreferencesUpdated(storageKey);
  }

  return defaults;
}

export function areNotificationPreferencesDefault(prefs: NotificationPreferences): boolean {
  return (
    prefs.enabled === DEFAULT_NOTIFICATION_PREFERENCES.enabled &&
    prefs.items.stakeSundayAttendanceCompletion ===
      DEFAULT_NOTIFICATION_PREFERENCES.items.stakeSundayAttendanceCompletion &&
    prefs.channels.inAppToast === DEFAULT_NOTIFICATION_PREFERENCES.channels.inAppToast &&
    prefs.channels.browserNotification ===
      DEFAULT_NOTIFICATION_PREFERENCES.channels.browserNotification
  );
}

export function resolveStakeSundayCompletionDelivery(prefs: NotificationPreferences): {
  shouldDeliver: boolean;
  deliverInAppToast: boolean;
  deliverBrowserNotification: boolean;
} {
  const isNotificationActive = prefs.enabled && prefs.items.stakeSundayAttendanceCompletion;
  const deliverInAppToast = isNotificationActive && prefs.channels.inAppToast;
  const deliverBrowserNotification = isNotificationActive && prefs.channels.browserNotification;

  return {
    shouldDeliver: deliverInAppToast || deliverBrowserNotification,
    deliverInAppToast,
    deliverBrowserNotification,
  };
}

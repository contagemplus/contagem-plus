import { UNIT_NOTIFICATION_PREFS_PREFIX } from '../storage/keys';

export interface UnitSacramentAttendanceNotificationPrefs {
  beforeMeetingEnabled: boolean;
  minutesBeforeMeeting: number;
  afterMeetingStartEnabled: boolean;
  minutesAfterMeetingStart: number;
}

export interface UnitDailyBirthdaysNotificationPrefs {
  enabled: boolean;
  /** Horário local no formato HH:mm (padrão 08:00) */
  time: string;
}

export interface UnitNotificationChannelsPrefs {
  inAppToast: boolean;
  browserNotification: boolean;
}

export interface UnitNotificationPreferences {
  enabled: boolean;
  sacramentAttendance: UnitSacramentAttendanceNotificationPrefs;
  dailyBirthdays: UnitDailyBirthdaysNotificationPrefs;
  channels: UnitNotificationChannelsPrefs;
  updatedAt: string;
}

export const UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX = UNIT_NOTIFICATION_PREFS_PREFIX;
export const UNIT_NOTIFICATION_PREFS_UPDATED_EVENT = 'contagem-unit-notification-prefs-updated';

export const MIN_NOTIFICATION_OFFSET_MINUTES = 1;
export const MAX_NOTIFICATION_OFFSET_MINUTES = 180;
export const DEFAULT_BEFORE_SACRAMENT_MINUTES = 30;
export const DEFAULT_AFTER_SACRAMENT_MINUTES = 20;
export const DEFAULT_DAILY_BIRTHDAY_TIME = '08:00';

const memoryStore = new Map<string, UnitNotificationPreferences>();

export function clampNotificationMinutes(
  value: unknown,
  fallback: number,
  min = MIN_NOTIFICATION_OFFSET_MINUTES,
  max = MAX_NOTIFICATION_OFFSET_MINUTES
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeNotificationTime(value: unknown, fallback = DEFAULT_DAILY_BIRTHDAY_TIME): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return fallback;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getDefaultUnitNotificationPreferences(): UnitNotificationPreferences {
  return {
    enabled: true,
    sacramentAttendance: {
      beforeMeetingEnabled: true,
      minutesBeforeMeeting: DEFAULT_BEFORE_SACRAMENT_MINUTES,
      afterMeetingStartEnabled: true,
      minutesAfterMeetingStart: DEFAULT_AFTER_SACRAMENT_MINUTES,
    },
    dailyBirthdays: {
      enabled: true,
      time: DEFAULT_DAILY_BIRTHDAY_TIME,
    },
    channels: {
      inAppToast: true,
      browserNotification: true,
    },
    updatedAt: new Date(0).toISOString(),
  };
}

function getStorageKey(unitId: string): string {
  return `${UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX}${unitId || 'default'}`;
}

export function normalizeUnitNotificationPreferences(
  raw?: Partial<UnitNotificationPreferences> | null
): UnitNotificationPreferences {
  const defaults = getDefaultUnitNotificationPreferences();
  if (!raw || typeof raw !== 'object') return defaults;

  const rawSacrament: Partial<UnitSacramentAttendanceNotificationPrefs> =
    raw.sacramentAttendance && typeof raw.sacramentAttendance === 'object'
      ? raw.sacramentAttendance
      : {};
  const rawBirthdays: Partial<UnitDailyBirthdaysNotificationPrefs> =
    raw.dailyBirthdays && typeof raw.dailyBirthdays === 'object'
      ? raw.dailyBirthdays
      : {};
  const rawChannels: Partial<UnitNotificationChannelsPrefs> =
    raw.channels && typeof raw.channels === 'object'
      ? raw.channels
      : {};

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
    sacramentAttendance: {
      beforeMeetingEnabled:
        typeof rawSacrament.beforeMeetingEnabled === 'boolean'
          ? rawSacrament.beforeMeetingEnabled
          : defaults.sacramentAttendance.beforeMeetingEnabled,
      minutesBeforeMeeting: clampNotificationMinutes(
        rawSacrament.minutesBeforeMeeting,
        defaults.sacramentAttendance.minutesBeforeMeeting
      ),
      afterMeetingStartEnabled:
        typeof rawSacrament.afterMeetingStartEnabled === 'boolean'
          ? rawSacrament.afterMeetingStartEnabled
          : defaults.sacramentAttendance.afterMeetingStartEnabled,
      minutesAfterMeetingStart: clampNotificationMinutes(
        rawSacrament.minutesAfterMeetingStart,
        defaults.sacramentAttendance.minutesAfterMeetingStart
      ),
    },
    dailyBirthdays: {
      enabled:
        typeof rawBirthdays.enabled === 'boolean'
          ? rawBirthdays.enabled
          : defaults.dailyBirthdays.enabled,
      time: normalizeNotificationTime(rawBirthdays.time, defaults.dailyBirthdays.time),
    },
    channels: {
      inAppToast:
        typeof rawChannels.inAppToast === 'boolean'
          ? rawChannels.inAppToast
          : defaults.channels.inAppToast,
      browserNotification:
        typeof rawChannels.browserNotification === 'boolean'
          ? rawChannels.browserNotification
          : defaults.channels.browserNotification,
    },
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : defaults.updatedAt,
  };
}

export function getUnitNotificationPreferences(unitId: string): UnitNotificationPreferences {
  const normalizedUnitId = unitId || 'default';
  if (typeof window === 'undefined') {
    return memoryStore.get(normalizedUnitId) ?? getDefaultUnitNotificationPreferences();
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(normalizedUnitId));
    if (!raw) return getDefaultUnitNotificationPreferences();
    const parsed = JSON.parse(raw) as Partial<UnitNotificationPreferences>;
    return normalizeUnitNotificationPreferences(parsed);
  } catch {
    return memoryStore.get(normalizedUnitId) ?? getDefaultUnitNotificationPreferences();
  }
}

export function saveUnitNotificationPreferences(
  unitId: string,
  preferences: Partial<UnitNotificationPreferences>
): UnitNotificationPreferences {
  const normalizedUnitId = unitId || 'default';
  const current = getUnitNotificationPreferences(normalizedUnitId);
  const merged = normalizeUnitNotificationPreferences({
    ...current,
    ...preferences,
    sacramentAttendance: {
      ...current.sacramentAttendance,
      ...(preferences.sacramentAttendance ?? {}),
    },
    dailyBirthdays: {
      ...current.dailyBirthdays,
      ...(preferences.dailyBirthdays ?? {}),
    },
    channels: {
      ...current.channels,
      ...(preferences.channels ?? {}),
    },
    updatedAt: new Date().toISOString(),
  });

  memoryStore.set(normalizedUnitId, merged);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStorageKey(normalizedUnitId), JSON.stringify(merged));
      window.dispatchEvent(
        new CustomEvent(UNIT_NOTIFICATION_PREFS_UPDATED_EVENT, {
          detail: { unitId: normalizedUnitId, preferences: merged },
        })
      );
    } catch {
      // Ignore storage quota or serialization errors safely
    }
  }

  return merged;
}

export function resetUnitNotificationPreferences(unitId: string): UnitNotificationPreferences {
  const defaults = {
    ...getDefaultUnitNotificationPreferences(),
    updatedAt: new Date().toISOString(),
  };
  const normalizedUnitId = unitId || 'default';
  memoryStore.set(normalizedUnitId, defaults);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStorageKey(normalizedUnitId), JSON.stringify(defaults));
      window.dispatchEvent(
        new CustomEvent(UNIT_NOTIFICATION_PREFS_UPDATED_EVENT, {
          detail: { unitId: normalizedUnitId, preferences: defaults },
        })
      );
    } catch {
      // Ignore storage errors safely
    }
  }

  return defaults;
}

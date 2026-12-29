'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { toast } from '@/components/design-system';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { db } from '@/lib/storage';
import {
  UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX,
  UNIT_NOTIFICATION_PREFS_UPDATED_EVENT,
  getUnitNotificationPreferences,
} from '@/lib/services/unit-notification-preferences';
import {
  showNativeNotification,
  syncPushSubscription,
  type NotificationTheme,
} from '@/lib/services/pwa-notifications';
import {
  canReceiveUnitNotifications,
  evaluateUnitDailyBirthdayNotification,
  evaluateUnitSacramentAttendanceReminders,
  resolveUnitNotificationDelivery,
} from '@/lib/services/unit-notifications';

const EVALUATE_INTERVAL_MS = 30_000;

/**
 * Executa os lembretes automáticos da base da Unidade:
 * 1. Lembrete aos domingos antes e após o início da Reunião Sacramental
 *    (suprimido em Conferência da Estaca ou Conferência Geral, ou após registro).
 * 2. Aniversariantes do dia da lista de chamada no horário configurado.
 *
 * Isolamento: líderes com acesso na base da Estaca nunca recebem notificações da unidade,
 * mesmo quando acessam a unidade pelo login da Estaca.
 */
export function UnitNotificationsRunner() {
  const { user } = useAuth();
  const dbVersion = useDbSubscribe();
  const [prefsVersion, setPrefsVersion] = useState(0);
  const [clockTick, setClockTick] = useState(0);
  const lastRawStorageRef = useRef<string | null>(null);
  const lastPushSyncSigRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastRawStorageRef.current = db.readRawSnapshot();

    const syncIfExternalChanged = () => {
      const { nextRaw } = db.syncIfExternalChanged(lastRawStorageRef.current);
      lastRawStorageRef.current = nextRaw;
      setClockTick((t) => t + 1);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncIfExternalChanged();
      }
    };

    const handlePrefsUpdated = () => {
      setPrefsVersion((v) => v + 1);
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key?.startsWith(UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX)) {
        setPrefsVersion((v) => v + 1);
      }
    };

    const intervalId = window.setInterval(() => {
      setClockTick((t) => t + 1);
    }, EVALUATE_INTERVAL_MS);

    window.addEventListener('focus', syncIfExternalChanged);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener(UNIT_NOTIFICATION_PREFS_UPDATED_EVENT, handlePrefsUpdated);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncIfExternalChanged);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener(UNIT_NOTIFICATION_PREFS_UPDATED_EVENT, handlePrefsUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    void dbVersion;
    void prefsVersion;
    void clockTick;
    if (typeof window === 'undefined') return;
    if (!user?.unitId || !canReceiveUnitNotifications(user)) return;

    const unitId = user.unitId;
    const prefs = getUnitNotificationPreferences(unitId);
    const delivery = resolveUnitNotificationDelivery(prefs);
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    const canDeliverBrowser =
      delivery.deliverBrowserNotification && permission === 'granted';

    const pushEnabled =
      prefs.enabled &&
      prefs.channels.browserNotification &&
      (prefs.sacramentAttendance.beforeMeetingEnabled ||
        prefs.sacramentAttendance.afterMeetingStartEnabled ||
        prefs.dailyBirthdays.enabled);
    const userId = user.id || user.username || unitId;
    const pushSig = `${userId}:${unitId}:${user.stakeId || ''}:${pushEnabled}:${permission}`;
    if (lastPushSyncSigRef.current !== pushSig && (permission === 'granted' || !pushEnabled)) {
      lastPushSyncSigRef.current = pushSig;
      void syncPushSubscription({
        scope: 'unidade',
        userId,
        unitId,
        stakeId: user.stakeId,
        enabled: pushEnabled,
      });
    }

    if (!delivery.deliverInAppToast && !canDeliverBrowser) {
      return;
    }

    const deliver = (
      storageKey: string,
      toastId: string,
      title: string,
      message: string,
      variant: 'warning' | 'info',
      url: string,
      theme: NotificationTheme,
      nativeBody?: string
    ) => {
      try {
        if (localStorage.getItem(storageKey)) {
          return;
        }
        localStorage.setItem(
          storageKey,
          JSON.stringify({ notifiedAt: new Date().toISOString() })
        );
      } catch {
        // Segue mesmo se storage não estiver acessível
      }

      if (delivery.deliverInAppToast) {
        if (variant === 'warning') {
          toast.warning(message, { id: toastId, duration: 10000 });
        } else {
          toast.info(message, { id: toastId, duration: 10000 });
        }
      }

      if (canDeliverBrowser) {
        void showNativeNotification({
          title,
          body: nativeBody ?? message,
          tag: storageKey,
          url,
          theme,
        });
      }
    };

    const now = new Date();

    const sacramentReminders = evaluateUnitSacramentAttendanceReminders({
      unitId,
      user,
      now,
      preferences: prefs,
    });

    for (const reminder of sacramentReminders) {
      if (!reminder.shouldNotify) continue;
      deliver(
        reminder.storageKey,
        `unit-sacrament-${reminder.phase}-${reminder.dateIso}`,
        reminder.title,
        reminder.message,
        'warning',
        '/unidade/frequencia',
        reminder.phase === 'before_meeting' ? 'attendance_reminder' : 'attendance_pending'
      );
    }

    const birthdayNotification = evaluateUnitDailyBirthdayNotification({
      unitId,
      user,
      now,
      preferences: prefs,
    });

    if (birthdayNotification.shouldNotify) {
      const count = birthdayNotification.birthdays.length;
      const safeNativeBirthdayBody =
        count === 1
          ? 'Há 1 aniversariante na lista de chamada hoje. Abra o Contagem+ para visualizar.'
          : `Há ${count} aniversariantes na lista de chamada hoje. Abra o Contagem+ para visualizar.`;
      deliver(
        birthdayNotification.storageKey,
        `unit-birthdays-${birthdayNotification.dateIso}`,
        birthdayNotification.title,
        birthdayNotification.message,
        'info',
        '/unidade/dashboard',
        'birthday',
        safeNativeBirthdayBody
      );
    }
  }, [user, dbVersion, prefsVersion, clockTick]);

  return null;
}

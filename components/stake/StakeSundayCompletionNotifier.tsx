'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { db } from '@/lib/storage';
import { toast } from '@/components/design-system';
import {
  evaluateStakeSundayCompletionNotification,
  getStakeSundayNotificationStorageKey,
} from '@/lib/services/stake-home';
import {
  showNativeNotification,
  syncPushSubscription,
} from '@/lib/services/pwa-notifications';
import {
  NOTIFICATION_PREFS_STORAGE_PREFIX,
  NOTIFICATION_PREFS_UPDATED_EVENT,
  getNotificationPreferences,
  resolveStakeSundayCompletionDelivery,
} from '@/lib/services/notification-preferences';

/**
 * Monitora os lançamentos dominicais das unidades da Estaca para líderes logados.
 * Atualiza o cache quando a aba volta ao foco e dispara notificação
 * SOMENTE aos domingos, assim que todas as unidades concluem o lançamento,
 * respeitando as preferências configuradas pelo líder.
 */
export function StakeSundayCompletionNotifier() {
  const { user } = useAuth();
  const { stake, units } = useStakeScope();
  const dbVersion = useDbSubscribe();
  const [prefsVersion, setPrefsVersion] = useState(0);
  const lastRawStorageRef = useRef<string | null>(null);
  const lastPushSyncSigRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastRawStorageRef.current = db.readRawSnapshot();

    const syncFromExternalStorageIfChanged = () => {
      const { nextRaw } = db.syncIfExternalChanged(lastRawStorageRef.current);
      lastRawStorageRef.current = nextRaw;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncFromExternalStorageIfChanged();
      }
    };

    const handlePrefsUpdated = () => {
      setPrefsVersion((v) => v + 1);
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key?.startsWith(NOTIFICATION_PREFS_STORAGE_PREFIX)) {
        setPrefsVersion((v) => v + 1);
      }
    };

    window.addEventListener('focus', syncFromExternalStorageIfChanged);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener(NOTIFICATION_PREFS_UPDATED_EVENT, handlePrefsUpdated);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('focus', syncFromExternalStorageIfChanged);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener(NOTIFICATION_PREFS_UPDATED_EVENT, handlePrefsUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    void dbVersion;
    void prefsVersion;
    if (typeof window === 'undefined') return;
    if (!stake?.id || !user || user.role !== 'estaca') return;

    lastRawStorageRef.current = db.readRawSnapshot();

    const evaluation = evaluateStakeSundayCompletionNotification(stake.id, {
      user,
      units,
    });

    const userIdentifier = user.id || user.username || 'estaca';
    const prefs = getNotificationPreferences(userIdentifier);
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    const pushEnabled =
      prefs.enabled &&
      prefs.items.stakeSundayAttendanceCompletion &&
      prefs.channels.browserNotification;
    const pushSig = `${userIdentifier}:${stake.id}:${pushEnabled}:${permission}`;
    if (lastPushSyncSigRef.current !== pushSig && (permission === 'granted' || !pushEnabled)) {
      lastPushSyncSigRef.current = pushSig;
      void syncPushSubscription({
        scope: 'estaca',
        userId: userIdentifier,
        stakeId: stake.id,
        enabled: pushEnabled,
      });
    }

    if (!evaluation.shouldNotify) return;

    const delivery = resolveStakeSundayCompletionDelivery(prefs);
    const canDeliverBrowser =
      delivery.deliverBrowserNotification && permission === 'granted';

    if (!delivery.deliverInAppToast && !canDeliverBrowser) {
      return;
    }

    const storageKey = getStakeSundayNotificationStorageKey(
      evaluation.stakeId,
      userIdentifier,
      evaluation.sundayDate
    );

    try {
      if (localStorage.getItem(storageKey)) {
        return;
      }

      localStorage.setItem(
        storageKey,
        JSON.stringify({
          notifiedAt: new Date().toISOString(),
          totalParticipation: evaluation.totalParticipation,
          totalUnitsCount: evaluation.totalUnitsCount,
        })
      );
    } catch {
      // Caso o storage falhe, continua exibindo apenas uma vez na sessão
    }

    if (delivery.deliverInAppToast) {
      toast.success(evaluation.message, {
        id: `sunday-completion-${evaluation.sundayDate}`,
        duration: 10000,
      });
    }

    if (canDeliverBrowser) {
      void showNativeNotification({
        title: evaluation.title,
        body: evaluation.message,
        tag: storageKey,
        url: '/estaca/inicio',
        theme: 'attendance_done',
      });
    }
  }, [stake?.id, units, user, dbVersion, prefsVersion]);

  return null;
}

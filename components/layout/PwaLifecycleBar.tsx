'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseRepositories } from '@/lib/repositories/supabase-repository';
import {
  OfflineSyncEngine,
  SYNC_UPDATED_EVENT,
  createRepositorySyncTransport,
  getSyncSummary,
  type SyncSummary,
} from '@/lib/sync';

const EMPTY_SYNC_SUMMARY: SyncSummary = {
  userId: '',
  total: 0,
  pendingCount: 0,
  syncingCount: 0,
  conflictCount: 0,
  authRequiredCount: 0,
  failedCount: 0,
  lastSyncedAt: null,
};

export function PwaLifecycleBar() {
  const { user } = useSafeAuth();
  const userId = user?.id;
  const [isOffline, setIsOffline] = useState(false);
  const [hasUpdateWaiting, setHasUpdateWaiting] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [syncSummary, setSyncSummary] = useState<SyncSummary>(EMPTY_SYNC_SUMMARY);
  const reloadingRef = useRef(false);

  const refreshSyncSummary = useCallback(() => {
    if (typeof window === 'undefined' || !userId) {
      setSyncSummary(EMPTY_SYNC_SUMMARY);
      return;
    }
    try {
      setSyncSummary(getSyncSummary(userId));
    } catch {
      setSyncSummary(EMPTY_SYNC_SUMMARY);
    }
  }, [userId]);

  const handleSyncNow = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !userId ||
      !isSupabaseBackendEnabled() ||
      !window.navigator.onLine
    ) {
      return;
    }
    setIsSyncingNow(true);
    try {
      const client = createSupabaseBrowserClient();
      const repos = createSupabaseRepositories(client);
      const engine = new OfflineSyncEngine({
        userId,
        transport: createRepositorySyncTransport(repos),
      });
      await engine.flush({ includeAuthRequired: true });
    } catch {
      // Erros são refletidos no estado do outbox sem descartar pendências
    } finally {
      setIsSyncingNow(false);
      refreshSyncSummary();
    }
  }, [userId, refreshSyncSummary]);

  useEffect(() => {
    refreshSyncSummary();
  }, [refreshSyncSummary]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOffline(!window.navigator.onLine);

    const handleOnline = () => {
      setIsOffline(false);
      if (userId && isSupabaseBackendEnabled()) {
        const current = getSyncSummary(userId);
        if (current.pendingCount > 0) {
          void handleSyncNow();
        }
      }
    };
    const handleOffline = () => setIsOffline(true);
    const handleUpdateAvailable = () => setHasUpdateWaiting(true);
    const handleSyncUpdated = () => refreshSyncSummary();

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('contagem:sw-update-available', handleUpdateAvailable);
    window.addEventListener(SYNC_UPDATED_EVENT, handleSyncUpdated);

    const handleControllerChange = () => {
      if (reloadingRef.current) return;
      if (isApplyingUpdate) {
        reloadingRef.current = true;
        window.location.reload();
      }
    };

    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.getRegistration().then(
        (registration) => {
          if (registration?.waiting && window.navigator.serviceWorker.controller) {
            setHasUpdateWaiting(true);
          }
        },
        () => {
          // Ignorar erro de consulta do SW em ambientes restritos
        }
      );
      window.navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('contagem:sw-update-available', handleUpdateAvailable);
      window.removeEventListener(SYNC_UPDATED_EVENT, handleSyncUpdated);
      if ('serviceWorker' in window.navigator) {
        window.navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [isApplyingUpdate, userId, refreshSyncSummary, handleSyncNow]);

  const handleApplyUpdate = useCallback(async () => {
    if (typeof window === 'undefined' || !('serviceWorker' in window.navigator)) return;
    setIsApplyingUpdate(true);

    try {
      const registration = await window.navigator.serviceWorker.getRegistration();
      if (registration?.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        return;
      }
      if (!reloadingRef.current) {
        reloadingRef.current = true;
        window.location.reload();
      }
    } catch {
      setIsApplyingUpdate(false);
    }
  }, []);

  const attentionCount =
    syncSummary.pendingCount + syncSummary.conflictCount + syncSummary.authRequiredCount;
  const hasSyncAlert = Boolean(userId) && attentionCount > 0;
  const needsWarningTone =
    syncSummary.conflictCount > 0 || syncSummary.authRequiredCount > 0;

  if (!isOffline && !hasUpdateWaiting && !hasSyncAlert) {
    return null;
  }

  return (
    <div className="shrink-0 w-full z-30">
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-offline-banner"
          className="w-full bg-warning-container text-on-warning-container border-b border-warning-border px-4 py-2"
        >
          <div className="max-w-5xl mx-auto flex items-center gap-2.5 text-xs sm:text-sm font-medium leading-snug">
            <span className="w-7 h-7 rounded-full bg-warning/15 text-on-warning-container flex items-center justify-center shrink-0" aria-hidden="true">
              <MaterialSymbol name="wifi_off" size={16} />
            </span>
            <span>
              Modo offline ativo — seus registros continuam salvos neste navegador. Recursos que dependem de internet ficam indisponíveis até reconectar.
            </span>
          </div>
        </div>
      )}

      {hasSyncAlert && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-sync-banner"
          className={`w-full border-b px-4 py-2 ${
            needsWarningTone
              ? 'bg-warning-container text-on-warning-container border-warning-border'
              : 'bg-info-container text-on-info-container border-info-border'
          }`}
        >
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-medium">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  needsWarningTone
                    ? 'bg-warning/15 text-on-warning-container'
                    : 'bg-info/15 text-on-info-container'
                }`}
                aria-hidden="true"
              >
                <MaterialSymbol
                  name={needsWarningTone ? 'sync_problem' : 'cloud_upload'}
                  size={16}
                />
              </span>
              <span>
                {syncSummary.conflictCount > 0
                  ? `${syncSummary.conflictCount} conflito(s) de sincronização aguardando revisão.`
                  : syncSummary.authRequiredCount > 0
                    ? `${syncSummary.authRequiredCount} alteração(ões) pendente(s) aguardando nova autenticação.`
                    : `${syncSummary.pendingCount} alteração(ões) aguardando sincronização.`}
              </span>
            </div>
            {!isOffline && isSupabaseBackendEnabled() && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncingNow}
                className="min-h-[44px] px-4 rounded-xl bg-primary text-on-primary text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {isSyncingNow ? 'Sincronizando...' : 'Sincronizar agora'}
              </button>
            )}
          </div>
        </div>
      )}

      {hasUpdateWaiting && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-update-banner"
          className="w-full bg-info-container text-on-info-container border-b border-info-border px-4 py-2"
        >
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-medium">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-info/15 text-on-info-container flex items-center justify-center shrink-0" aria-hidden="true">
                <MaterialSymbol name="system_update" size={16} />
              </span>
              <span>Nova versão disponível. Atualize quando terminar seu registro atual.</span>
            </div>
            <button
              type="button"
              onClick={handleApplyUpdate}
              disabled={isApplyingUpdate}
              className="min-h-[44px] px-4 rounded-xl bg-info text-on-info text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info focus-visible:ring-offset-2"
            >
              {isApplyingUpdate ? 'Atualizando...' : 'Atualizar versão'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

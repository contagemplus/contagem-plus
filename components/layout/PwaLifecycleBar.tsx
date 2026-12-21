'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialSymbol } from '@/components/design-system';

export function PwaLifecycleBar() {
  const [isOffline, setIsOffline] = useState(false);
  const [hasUpdateWaiting, setHasUpdateWaiting] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOffline(!window.navigator.onLine);

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleUpdateAvailable = () => setHasUpdateWaiting(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('contagem:sw-update-available', handleUpdateAvailable);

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
      if ('serviceWorker' in window.navigator) {
        window.navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [isApplyingUpdate]);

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

  if (!isOffline && !hasUpdateWaiting) {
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

'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { DEFAULT_LOADING_DELAY_MS } from './skeletons';

function RouteChangeWatcher({ onRouteSettled }: { onRouteSettled: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const key = `${pathname ?? ''}?${searchParams?.toString() ?? ''}`;
  const lastKeyRef = useRef(key);

  useEffect(() => {
    if (lastKeyRef.current !== key) {
      lastKeyRef.current = key;
      onRouteSettled();
    }
  }, [key, onRouteSettled]);

  return null;
}

/**
 * RouteTransitionBar — barra linear discreta no topo durante transições de rota.
 * Mostra ao usuário que a nova tela está carregando sem exibir spinner circular.
 */
export function RouteTransitionBar() {
  const [isNavigating, setIsNavigating] = useState(false);
  const [visible, setVisible] = useState(false);
  const showDelayRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const stopNavigation = React.useCallback(() => {
    if (showDelayRef.current !== null) {
      window.clearTimeout(showDelayRef.current);
      showDelayRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    setIsNavigating(false);
    setVisible(false);
  }, []);

  useEffect(() => {
    const startNavigation = () => {
      if (showDelayRef.current !== null) {
        window.clearTimeout(showDelayRef.current);
      }
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
      }

      setIsNavigating(true);
      // Evita piscar em navegações rápidas (< 1s)
      showDelayRef.current = window.setTimeout(() => {
        setVisible(true);
      }, DEFAULT_LOADING_DELAY_MS);

      // Segurança caso uma navegação seja abortada no meio
      safetyTimerRef.current = window.setTimeout(() => {
        stopNavigation();
      }, 6500);
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentUrl = new URL(window.location.href);
        if (
          nextUrl.pathname === currentUrl.pathname &&
          nextUrl.search === currentUrl.search
        ) {
          return;
        }
        startNavigation();
      } catch {
        // Ignora URLs inválidas
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      if (showDelayRef.current !== null) window.clearTimeout(showDelayRef.current);
      if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);
    };
  }, [stopNavigation]);

  return (
    <>
      <Suspense fallback={null}>
        <RouteChangeWatcher onRouteSettled={stopNavigation} />
      </Suspense>
      <div
        className={cn(
          't-route-bar-track',
          isNavigating && visible && 'is-active'
        )}
        aria-hidden={!visible}
      >
        <div className="t-route-bar-indeterminate" />
      </div>
    </>
  );
}

'use client';

import { useEffect, useRef } from 'react';

const SCROLL_CONTAINER_SELECTOR = '[data-app-scroll-container="true"]';

function getScrollContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(SCROLL_CONTAINER_SELECTOR);
}

/**
 * Reads a persisted filter/view value from sessionStorage safely.
 */
export function readSessionFilter<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Persists a filter/view value in sessionStorage safely.
 */
export function writeSessionFilter<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Saves and restores scroll position of the app scroll container (or window)
 * across route transitions using sessionStorage.
 */
export function useListScrollRestoration(storageKey: string, isReady = true): void {
  const scrollKey = `contagem_scroll:${storageKey}`;
  const hasRestoredRef = useRef(false);

  // Restore scroll position once data/UI is ready
  useEffect(() => {
    if (!isReady || hasRestoredRef.current || typeof window === 'undefined') return;
    hasRestoredRef.current = true;

    let savedTop = 0;
    try {
      const raw = window.sessionStorage.getItem(scrollKey);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          savedTop = parsed;
        }
      }
    } catch {
      return;
    }

    if (savedTop <= 0) return;

    const applyScroll = () => {
      const container = getScrollContainer();
      if (container) {
        container.scrollTop = savedTop;
      } else {
        window.scrollTo({ top: savedTop, behavior: 'auto' });
      }
    };

    // Wait for layout/paint of restored list items
    const raf1 = window.requestAnimationFrame(() => {
      applyScroll();
      window.requestAnimationFrame(applyScroll);
    });

    return () => window.cancelAnimationFrame(raf1);
  }, [isReady, scrollKey]);

  // Track scroll position continuously and persist on unmount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const container = getScrollContainer();
    const target: EventTarget = container ?? window;

    let lastTop = container ? container.scrollTop : window.scrollY;

    const persist = () => {
      try {
        window.sessionStorage.setItem(scrollKey, String(Math.max(0, Math.round(lastTop))));
      } catch {
        // Ignore storage errors
      }
    };

    const handleScroll = () => {
      lastTop = container ? container.scrollTop : window.scrollY;
      persist();
    };

    target.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      target.removeEventListener('scroll', handleScroll);
      persist();
    };
  }, [scrollKey]);
}

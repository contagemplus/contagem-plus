'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export const COMPACT_VIEWPORT_WIDTH = 768;
export const KEYBOARD_OPEN_THRESHOLD = 120;

export interface ViewportSnapshot {
  innerHeight: number;
  visualViewportHeight?: number | null;
  visualViewportScale?: number | null;
  virtualKeyboardHeight?: number | null;
  baselineHeight?: number | null;
}

export interface KeyboardMetrics {
  keyboardInset: number;
  scrollPaddingInset: number;
  isKeyboardOpen: boolean;
}

interface VirtualKeyboardLike extends EventTarget {
  boundingRect?: DOMRectReadOnly;
}

interface NavigatorWithVirtualKeyboard extends Navigator {
  virtualKeyboard?: VirtualKeyboardLike;
}

export function computeKeyboardMetrics(snapshot: ViewportSnapshot): KeyboardMetrics {
  const vkHeight = Math.max(0, Math.round(snapshot.virtualKeyboardHeight ?? 0));
  if (vkHeight >= KEYBOARD_OPEN_THRESHOLD) {
    return {
      keyboardInset: vkHeight,
      scrollPaddingInset: vkHeight,
      isKeyboardOpen: true,
    };
  }

  const scale = snapshot.visualViewportScale ?? 1;
  if (scale > 1.05) {
    return {
      keyboardInset: 0,
      scrollPaddingInset: 0,
      isKeyboardOpen: false,
    };
  }

  const vvHeight = snapshot.visualViewportHeight ?? snapshot.innerHeight;
  const visualInset = Math.max(0, Math.round(snapshot.innerHeight - vvHeight));
  if (visualInset >= KEYBOARD_OPEN_THRESHOLD) {
    return {
      keyboardInset: visualInset,
      scrollPaddingInset: visualInset,
      isKeyboardOpen: true,
    };
  }

  const baseline = snapshot.baselineHeight ?? snapshot.innerHeight;
  const baselineInset = Math.max(
    0,
    Math.round(baseline - Math.min(snapshot.innerHeight, vvHeight))
  );
  if (baselineInset >= KEYBOARD_OPEN_THRESHOLD) {
    return {
      keyboardInset: baselineInset,
      scrollPaddingInset: 0,
      isKeyboardOpen: true,
    };
  }

  return {
    keyboardInset: 0,
    scrollPaddingInset: 0,
    isKeyboardOpen: false,
  };
}

export function getKeyboardPaddingStyle(
  scrollPaddingInset: number
): React.CSSProperties | undefined {
  return scrollPaddingInset > 0
    ? { paddingBottom: `${scrollPaddingInset + 32}px` }
    : undefined;
}

function getPreferredScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return 'smooth';
}

function getFocusedEditableField(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return null;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return el;
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    if (!['checkbox', 'radio', 'hidden', 'submit', 'button'].includes(type)) {
      return el;
    }
  }
  return null;
}

/**
 * Garante no mobile que o campo focado permaneça visível acima do teclado virtual,
 * adicionando espaço inferior dinâmico enquanto o teclado estiver aberto e removendo-o
 * ao fechar o teclado sem forçar o retorno da página ao topo.
 */
export function useMobileKeyboardScroll() {
  const [scrollPaddingInset, setScrollPaddingInset] = useState(0);

  const activeFieldRef = useRef<HTMLElement | null>(null);
  const blurTimeoutRef = useRef<number | null>(null);
  const scrollTimersRef = useRef<number[]>([]);
  const baselineHeightRef = useRef<number | null>(null);
  const lastWidthRef = useRef<number | null>(null);
  const wasKeyboardOpenRef = useRef(false);

  const clearScrollTimers = useCallback(() => {
    scrollTimersRef.current.forEach((id) => window.clearTimeout(id));
    scrollTimersRef.current = [];
  }, []);

  const readCurrentMetrics = useCallback((): KeyboardMetrics => {
    if (typeof window === 'undefined') {
      return { keyboardInset: 0, scrollPaddingInset: 0, isKeyboardOpen: false };
    }

    const currentWidth = window.innerWidth;
    if (
      lastWidthRef.current === null ||
      Math.abs(currentWidth - lastWidthRef.current) > 40
    ) {
      lastWidthRef.current = currentWidth;
      baselineHeightRef.current = window.innerHeight;
    }

    const vv = window.visualViewport;
    const vk = (navigator as NavigatorWithVirtualKeyboard).virtualKeyboard;
    const vkHeight = vk?.boundingRect?.height ?? 0;

    if (
      baselineHeightRef.current === null ||
      (!wasKeyboardOpenRef.current && window.innerHeight > baselineHeightRef.current)
    ) {
      baselineHeightRef.current = window.innerHeight;
    }

    const metrics = computeKeyboardMetrics({
      innerHeight: window.innerHeight,
      visualViewportHeight: vv?.height ?? null,
      visualViewportScale: vv?.scale ?? 1,
      virtualKeyboardHeight: vkHeight,
      baselineHeight: baselineHeightRef.current,
    });

    if (!metrics.isKeyboardOpen) {
      baselineHeightRef.current = Math.max(
        baselineHeightRef.current ?? window.innerHeight,
        window.innerHeight
      );
    }

    return metrics;
  }, []);

  const scrollFieldIntoView = useCallback(
    (el: HTMLElement | null, force = false) => {
      if (typeof window === 'undefined' || !el) return;
      const metrics = readCurrentMetrics();

      if (window.innerWidth >= COMPACT_VIEWPORT_WIDTH && !metrics.isKeyboardOpen) {
        return;
      }
      if (!force && !metrics.isKeyboardOpen) {
        return;
      }

      const vv = window.visualViewport;
      const visibleHeight = vv ? vv.height : window.innerHeight;
      const viewportTop = vv ? vv.offsetTop : 0;
      const rect = el.getBoundingClientRect();
      const desiredTop = viewportTop + Math.max(56, Math.round(visibleHeight * 0.25));
      const deltaY = rect.top - desiredTop;

      if (Math.abs(deltaY) > 12) {
        window.scrollBy({ top: deltaY, behavior: getPreferredScrollBehavior() });
      }
    },
    [readCurrentMetrics]
  );

  const scheduleFieldScroll = useCallback(
    (el: HTMLElement | null, force = false) => {
      if (typeof window === 'undefined' || !el) return;
      clearScrollTimers();
      scrollTimersRef.current.push(
        window.setTimeout(() => scrollFieldIntoView(el, force), 80),
        window.setTimeout(() => scrollFieldIntoView(el, force), 280)
      );
    },
    [clearScrollTimers, scrollFieldIntoView]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncViewportState = () => {
      const metrics = readCurrentMetrics();

      if (metrics.isKeyboardOpen) {
        wasKeyboardOpenRef.current = true;
        setScrollPaddingInset(metrics.scrollPaddingInset);

        const target = activeFieldRef.current ?? getFocusedEditableField();
        if (target) {
          activeFieldRef.current = target;
          scrollFieldIntoView(target, true);
        }
      } else {
        setScrollPaddingInset(0);
        if (wasKeyboardOpenRef.current) {
          wasKeyboardOpenRef.current = false;
          clearScrollTimers();
        }
      }
    };

    syncViewportState();

    const vv = window.visualViewport;
    const vk = (navigator as NavigatorWithVirtualKeyboard).virtualKeyboard;

    window.addEventListener('resize', syncViewportState);
    vv?.addEventListener('resize', syncViewportState);
    vk?.addEventListener('geometrychange', syncViewportState);

    return () => {
      window.removeEventListener('resize', syncViewportState);
      vv?.removeEventListener('resize', syncViewportState);
      vk?.removeEventListener('geometrychange', syncViewportState);
      clearScrollTimers();
      if (blurTimeoutRef.current !== null) {
        window.clearTimeout(blurTimeoutRef.current);
      }
    };
  }, [clearScrollTimers, readCurrentMetrics, scrollFieldIntoView]);

  const handleFieldFocus = useCallback(
    (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (blurTimeoutRef.current !== null) {
        window.clearTimeout(blurTimeoutRef.current);
        blurTimeoutRef.current = null;
      }

      const target = e.currentTarget;
      activeFieldRef.current = target;

      if (typeof window === 'undefined') return;

      const metrics = readCurrentMetrics();
      if (metrics.isKeyboardOpen) {
        setScrollPaddingInset(metrics.scrollPaddingInset);
        scheduleFieldScroll(target, true);
      }
    },
    [readCurrentMetrics, scheduleFieldScroll]
  );

  const handleFieldBlur = useCallback(() => {
    if (typeof window === 'undefined') return;
    clearScrollTimers();
    if (blurTimeoutRef.current !== null) {
      window.clearTimeout(blurTimeoutRef.current);
    }

    blurTimeoutRef.current = window.setTimeout(() => {
      const activeEl = getFocusedEditableField();
      if (!activeEl) {
        activeFieldRef.current = null;
        const metrics = readCurrentMetrics();
        if (!metrics.isKeyboardOpen) {
          wasKeyboardOpenRef.current = false;
          setScrollPaddingInset(0);
        }
      }
    }, 180);
  }, [clearScrollTimers, readCurrentMetrics]);

  const containerStyle = getKeyboardPaddingStyle(scrollPaddingInset);

  return {
    containerStyle,
    handleFieldFocus,
    handleFieldBlur,
  };
}

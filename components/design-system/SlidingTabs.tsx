'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const useSafeLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * useSlidingIndicator (16-tabs-sliding) — calcula transform e width da pílula ativa.
 * No primeiro paint desabilita transição, força reflow e só anima trocas subsequentes.
 */
export function useSlidingIndicator(
  activeKey: string | number | null | undefined,
  containerRef: React.RefObject<HTMLElement | null>,
  itemSelector = '[data-tab-active="true"]'
) {
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const [pillNode, setPillNode] = useState<HTMLSpanElement | null>(null);
  const initializedRef = useRef(false);

  const pillCallbackRef = useCallback((node: HTMLSpanElement | null) => {
    pillRef.current = node;
    setPillNode(node);
  }, []);

  const syncPosition = useCallback(
    (animate: boolean): boolean => {
      const container = containerRef.current;
      const pill = pillRef.current;
      if (!container || !pill) return false;

      const activeEl = container.querySelector<HTMLElement>(itemSelector);
      if (!activeEl || activeEl.offsetWidth <= 0) {
        pill.style.opacity = '0';
        return false;
      }

      const x = activeEl.offsetLeft;
      const y = activeEl.offsetTop;
      const w = activeEl.offsetWidth;
      const h = activeEl.offsetHeight;

      if (!animate) {
        const prevTransition = pill.style.transition;
        pill.style.transition = 'none';
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        pill.style.width = `${w}px`;
        pill.style.height = `${h}px`;
        pill.style.opacity = '1';
        void pill.offsetWidth;
        pill.style.transition = prevTransition;
      } else {
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        pill.style.width = `${w}px`;
        pill.style.height = `${h}px`;
        pill.style.opacity = '1';
      }
      return true;
    },
    [containerRef, itemSelector]
  );

  useSafeLayoutEffect(() => {
    if (!pillNode) {
      initializedRef.current = false;
      return;
    }
    const shouldAnimate = initializedRef.current;
    if (syncPosition(shouldAnimate)) {
      initializedRef.current = true;
    }
  }, [activeKey, pillNode, syncPosition]);

  useEffect(() => {
    if (!pillNode) return;
    const container = containerRef.current;
    let cancelled = false;

    const handleFontsReady = () => {
      if (!cancelled) syncPosition(false);
    };
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(handleFontsReady);
    }

    let lastWidth = container?.clientWidth ?? 0;

    if (!container || typeof ResizeObserver === 'undefined') {
      const onResize = () => syncPosition(false);
      window.addEventListener('resize', onResize);
      return () => {
        cancelled = true;
        window.removeEventListener('resize', onResize);
      };
    }

    const observer = new ResizeObserver(() => {
      const currentWidth = container.clientWidth;
      if (currentWidth !== lastWidth) {
        lastWidth = currentWidth;
        syncPosition(false);
      }
    });
    observer.observe(container);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [containerRef, pillNode, syncPosition]);

  return pillCallbackRef;
}

export interface SlidingTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  href?: string;
}

interface SlidingTabsProps {
  items: SlidingTabItem[];
  activeId: string;
  onChange?: (id: string) => void;
  ariaLabel: string;
  variant?: 'pill' | 'underline';
  fullWidth?: boolean;
  className?: string;
}

/**
 * SlidingTabs (16-tabs-sliding) — controle segmentado / abas com indicador deslizante suave.
 * Suporta botões (callback onChange) e links (href) mantendo alvos táteis >= 44px de altura.
 */
export function SlidingTabs({
  items,
  activeId,
  onChange,
  ariaLabel,
  variant = 'pill',
  fullWidth = false,
  className,
}: SlidingTabsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useSlidingIndicator(activeId, containerRef);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <div
      ref={containerRef}
      role={onChange ? 'tablist' : 'navigation'}
      aria-label={ariaLabel}
      className={cn(
        't-tabs relative inline-flex items-center gap-1 p-1 rounded-2xl bg-surface-container border border-outline-variant/40',
        fullWidth && 'flex w-full',
        className
      )}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className={cn(
          't-tabs-pill pointer-events-none absolute top-0 left-0 z-0',
          variant === 'pill'
            ? 'rounded-xl bg-surface shadow-xs border border-outline-variant/40'
            : 'rounded-full bg-primary/10 border border-primary/25',
          !hasMounted && 'opacity-0'
        )}
      />

      {items.map((item, idx) => {
        const isActive = item.id === activeId;
        const sharedClassName = cn(
          't-tab relative z-10 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
          fullWidth && 'flex-1',
          isActive
            ? 'text-primary-hover'
            : 'text-on-surface-variant hover:text-on-surface'
        );

        const content = (
          <>
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge && <span className="shrink-0">{item.badge}</span>}
          </>
        );

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              data-tab-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'page' : undefined}
              className={sharedClassName}
            >
              {content}
            </Link>
          );
        }

        const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
          if (!onChange || items.length < 2) return;
          let targetIdx = -1;
          if (e.key === 'ArrowRight') {
            targetIdx = (idx + 1) % items.length;
          } else if (e.key === 'ArrowLeft') {
            targetIdx = (idx - 1 + items.length) % items.length;
          } else if (e.key === 'Home') {
            targetIdx = 0;
          } else if (e.key === 'End') {
            targetIdx = items.length - 1;
          }
          if (targetIdx < 0) return;
          e.preventDefault();
          onChange(items[targetIdx].id);
          const tabButtons = containerRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
          tabButtons?.[targetIdx]?.focus();
        };

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            data-tab-active={isActive ? 'true' : 'false'}
            onClick={() => onChange?.(item.id)}
            onKeyDown={handleTabKeyDown}
            className={sharedClassName}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

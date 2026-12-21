'use client';

import React, { useId, useState } from 'react';
import { cn } from '@/lib/utils';

interface AppAccordionProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  isOpen?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  headingLevel?: 'h2' | 'h3' | 'h4' | 'div';
}

/**
 * AppAccordion (21-accordion) — expansível sem medição em JS usando
 * grid-template-rows: 0fr -> 1fr e chevron simétrico (scaleY(-1)).
 * Nunca aplica padding no trilho .t-acc-panel — sempre dentro de .t-acc-panel-inner.
 */
export function AppAccordion({
  title,
  subtitle,
  leading,
  badge,
  defaultOpen = false,
  isOpen,
  onToggle,
  children,
  className,
  headerClassName,
  bodyClassName,
  headingLevel: Heading = 'h3',
}: AppAccordionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const controlled = typeof isOpen === 'boolean';
  const open = controlled ? isOpen : uncontrolledOpen;
  const panelId = useId();
  const buttonId = useId();

  const handleToggle = () => {
    const next = !open;
    if (!controlled) {
      setUncontrolledOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <div
      className={cn(
        't-acc rounded-2xl border border-outline-variant/60 bg-surface overflow-hidden',
        className
      )}
      data-open={open ? 'true' : 'false'}
    >
      <Heading className="m-0">
        <button
          id={buttonId}
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className={cn(
            'w-full min-h-[48px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-surface-container-low/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer',
            headerClassName
          )}
        >
          <span className="flex items-center gap-3 min-w-0 flex-1">
            {leading && <span className="shrink-0">{leading}</span>}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-on-surface leading-snug">
                {title}
              </span>
              {subtitle && (
                <span className="block text-xs text-on-surface-variant mt-0.5 leading-snug">
                  {subtitle}
                </span>
              )}
            </span>
          </span>

          <span className="flex items-center gap-2 shrink-0">
            {badge}
            <span className="t-acc-chevron text-on-surface-variant" aria-hidden="true">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 6.5L8 10.5L12 6.5" />
              </svg>
            </span>
          </span>
        </button>
      </Heading>

      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        className="t-acc-panel"
        aria-hidden={!open}
      >
        <div className="t-acc-panel-inner">
          <div className={cn('px-4 pb-4 pt-1 border-t border-outline-variant/40', bodyClassName)}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface BarListItem {
  key: string;
  label: React.ReactNode;
  value: number;
  displayValue?: React.ReactNode;
  sublabel?: React.ReactNode;
  trailing?: React.ReactNode;
  sparkline?: React.ReactNode;
  barColorClass?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

interface BarListProps {
  items: BarListItem[];
  maxValue?: number;
  className?: string;
  emptyText?: string;
}

/**
 * BarList (padrão Tremor adaptado ao Contagem+ MD3 + WCAG 2.2 AA)
 * - Linhas limpas sem card-dentro-de-card.
 * - Alvos de toque >= 44px quando clicáveis.
 * - Barra suave de fundo proporcional + números em tabular-nums.
 */
export function BarList({
  items,
  maxValue,
  className,
  emptyText = 'Nenhum item disponível.',
}: BarListProps) {
  if (items.length === 0) {
    return <p className="py-4 text-sm text-on-surface-variant text-center">{emptyText}</p>;
  }

  const resolvedMax = Math.max(
    1,
    maxValue ?? Math.max(...items.map((item) => Math.max(0, item.value)))
  );

  return (
    <ul className={cn('space-y-1.5', className)}>
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, (Math.max(0, item.value) / resolvedMax) * 100));
        const inner = (
          <div className="relative w-full min-h-[44px] rounded-xl overflow-hidden border border-surface-container/70 bg-surface-container-low/25 px-3 py-2 flex items-center justify-between gap-2.5">
            {item.value > 0 && (
              <div
                aria-hidden="true"
                className={cn(
                  'absolute inset-y-0 left-0 transition-[width] duration-300 pointer-events-none',
                  item.barColorClass || 'bg-primary-container/55'
                )}
                style={{ width: `${pct}%` }}
              />
            )}

            <div className="relative z-10 min-w-0 flex-1 text-left">
              <div className="text-sm font-semibold text-on-surface break-words leading-snug">
                {item.label}
              </div>
              {item.sublabel && (
                <div className="text-xs text-on-surface-variant mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                  {item.sublabel}
                </div>
              )}
            </div>

            <div className="relative z-10 flex items-center gap-2 shrink-0">
              {item.sparkline && <span className="shrink-0">{item.sparkline}</span>}
              {item.trailing && <span className="shrink-0">{item.trailing}</span>}
              <span className="text-sm font-bold tabular-nums text-on-surface min-w-[2.25rem] text-right">
                {item.displayValue ?? item.value}
              </span>
            </div>
          </div>
        );

        return (
          <li key={item.key}>
            {item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                aria-label={item.ariaLabel}
                className="block w-full text-left rounded-xl hover:brightness-[0.98] active:scale-[0.995] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 cursor-pointer"
              >
                {inner}
              </button>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

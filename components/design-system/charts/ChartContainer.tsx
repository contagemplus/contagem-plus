'use client';

import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export interface ChartSeriesConfig {
  label: string;
  color: string;
  dashed?: boolean;
}

export type ChartConfig = Record<string, ChartSeriesConfig>;

interface ChartContainerProps {
  config: ChartConfig;
  ariaLabel: string;
  summaryText?: string;
  heightClassName?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * ChartContainer (padrão Shadcn Charts adaptado ao Contagem+ MD3)
 * - Injeta variáveis CSS `--color-<key>` amarradas aos tokens semânticos.
 * - Reserva altura explícita (evita CLS).
 * - Fornece semântica acessível (`role="img"`, `aria-label`, `sr-only` summary).
 */
export function ChartContainer({
  config,
  ariaLabel,
  summaryText,
  heightClassName = 'h-56 sm:h-64',
  className,
  children,
}: ChartContainerProps) {
  const summaryId = useId();
  const cssVars: React.CSSProperties = {
    WebkitTapHighlightColor: 'transparent',
  };
  for (const [key, item] of Object.entries(config)) {
    (cssVars as Record<string, string>)[`--color-${key}`] = item.color;
  }

  return (
    <div
      style={cssVars}
      role="img"
      aria-label={ariaLabel}
      aria-describedby={summaryText ? summaryId : undefined}
      className={cn('w-full min-w-0 relative select-none outline-none', heightClassName, className)}
    >
      {summaryText && (
        <span id={summaryId} className="sr-only">
          {summaryText}
        </span>
      )}
      {children}
    </div>
  );
}

export interface ChartTooltipRow {
  label: string;
  value: React.ReactNode;
  color?: string;
  dashed?: boolean;
  muted?: boolean;
}

interface ChartTooltipCardProps {
  title: React.ReactNode;
  rows: ChartTooltipRow[];
  footer?: React.ReactNode;
}

export function ChartTooltipCard({ title, rows, footer }: ChartTooltipCardProps) {
  return (
    <div className="space-y-1.5 rounded-xl border border-surface-container bg-surface p-3 text-xs sm:text-sm text-on-surface shadow-floating max-w-[240px]">
      <p className="font-semibold text-on-surface leading-snug">{title}</p>
      <div className="space-y-1">
        {rows.map((row, idx) => (
          <div
            key={`${row.label}-${idx}`}
            className={cn(
              'flex items-center justify-between gap-3 tabular-nums',
              row.muted ? 'text-on-surface-variant' : 'text-on-surface font-medium'
            )}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {row.color && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'inline-block shrink-0',
                    row.dashed ? 'w-3 border-t-2 border-dashed' : 'size-2.5 rounded-full'
                  )}
                  style={
                    row.dashed
                      ? { borderColor: row.color }
                      : { backgroundColor: row.color }
                  }
                />
              )}
              <span className="truncate">{row.label}</span>
            </span>
            <span className="shrink-0 font-bold">{row.value}</span>
          </div>
        ))}
      </div>
      {footer && (
        <p className="pt-1 border-t border-outline-variant/40 text-xs text-on-surface-variant">
          {footer}
        </p>
      )}
    </div>
  );
}

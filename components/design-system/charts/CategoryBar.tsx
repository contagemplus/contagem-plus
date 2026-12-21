'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface CategoryBarSegment {
  key: string;
  label: string;
  value: number;
  colorClass: string;
}

interface CategoryBarProps {
  segments: CategoryBarSegment[];
  showLegend?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * CategoryBar (padrão Tremor adaptado ao MD3 Light)
 * Mostra composição proporcional 100% com contraste e legenda tabular.
 */
export function CategoryBar({
  segments,
  showLegend = true,
  ariaLabel,
  className,
}: CategoryBarProps) {
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);

  return (
    <div className={cn('space-y-2', className)}>
      <div
        role="img"
        aria-label={
          ariaLabel ||
          (total > 0
            ? segments
                .filter((s) => s.value > 0)
                .map((s) => `${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`)
                .join(', ')
            : 'Sem dados proporcionais')
        }
        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container flex gap-0.5"
      >
        {total > 0 &&
          segments.map((seg) => {
            if (seg.value <= 0) return null;
            const pct = (seg.value / total) * 100;
            return (
              <div
                key={seg.key}
                className={cn('h-full transition-[width] duration-300 first:rounded-l-full last:rounded-r-full', seg.colorClass)}
                style={{ width: `${pct}%` }}
                title={`${seg.label}: ${seg.value} (${Math.round(pct)}%)`}
              />
            );
          })}
      </div>

      {showLegend && total > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-on-surface-variant">
          {segments.map((seg) => {
            const pct = Math.round((seg.value / total) * 100);
            return (
              <span key={seg.key} className="inline-flex items-center gap-1.5 tabular-nums">
                <span
                  aria-hidden="true"
                  className={cn('size-2.5 rounded-full shrink-0', seg.colorClass)}
                />
                <span className="text-on-surface font-medium">{seg.label}:</span>
                <span className="font-semibold text-on-surface">{seg.value}</span>
                <span>({pct}%)</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

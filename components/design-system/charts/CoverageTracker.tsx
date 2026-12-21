'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import type { SundayStatusItem } from '@/lib/analytics/attendance-quality';

interface CoverageTrackerProps {
  days: SundayStatusItem[];
  onSelectDay?: (day: SundayStatusItem) => void;
  className?: string;
}

const shortDate = (date: string) => date.slice(5).split('-').reverse().join('/');
const fullDate = (date: string) => date.split('-').reverse().join('/');

function resolveDayState(day: SundayStatusItem): {
  label: string;
  blockClass: string;
  dotSymbol: string;
} {
  if (day.status === 'no_meeting') {
    return {
      label: 'Sem reunião',
      blockClass: 'bg-neutral-container border border-neutral-border text-on-neutral-container',
      dotSymbol: '–',
    };
  }
  if (day.status === 'not_recorded') {
    return {
      label: 'Não registrada',
      blockClass: 'bg-error-container border border-error text-on-error-container',
      dotSymbol: '!',
    };
  }
  if (day.pendingLocationNames.length > 0) {
    return {
      label: 'Registro parcial',
      blockClass: 'bg-warning-container border border-warning text-on-warning-container',
      dotSymbol: '◐',
    };
  }
  return {
    label: 'Registrada',
    blockClass: 'bg-success border border-success-deep/30 text-on-success',
    dotSymbol: '✓',
  };
}

/**
 * CoverageTracker (padrão Tremor Tracker adaptado ao MD3 + WCAG 2.2 AA)
 * Exibe cada domingo do período como bloco interativo (cor + símbolo),
 * com área de toque >= 44px de altura e leitura explícita do domingo selecionado.
 */
export function CoverageTracker({ days, onSelectDay, className }: CoverageTrackerProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  if (days.length === 0) {
    return (
      <p className="text-xs text-on-surface-variant">
        Sem domingos no histórico para compor o painel de cobertura.
      </p>
    );
  }

  const activeDay =
    days.find((d) => d.date === selectedDate) ??
    days.find((d) => d.status === 'not_recorded' || d.pendingLocationNames.length > 0) ??
    days[days.length - 1];

  return (
    <div className={cn('space-y-2.5', className)}>
      <div
        role="list"
        aria-label="Cobertura por domingo no período"
        className="flex flex-wrap items-center gap-1"
      >
        {days.map((day) => {
          const state = resolveDayState(day);
          const isSelected = activeDay?.date === day.date;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => {
                setSelectedDate(day.date);
                onSelectDay?.(day);
              }}
              aria-label={`${fullDate(day.date)}: ${state.label} (${day.recordedLocations}/${day.expectedLocations} locais)`}
              aria-pressed={isSelected}
              title={`${fullDate(day.date)} · ${state.label}`}
              className="min-h-[44px] min-w-[28px] px-0.5 flex flex-col items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer group"
            >
              <span
                className={cn(
                  'w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold transition-transform',
                  state.blockClass,
                  isSelected && 'ring-2 ring-primary ring-offset-1 scale-105'
                )}
              >
                <span aria-hidden="true">{state.dotSymbol}</span>
              </span>
              <span className="text-[11px] leading-tight text-on-surface-variant tabular-nums mt-0.5">
                {shortDate(day.date)}
              </span>
            </button>
          );
        })}
      </div>

      {activeDay && (
        <div
          aria-live="polite"
          className="rounded-xl bg-surface-container-low/60 border border-surface-container px-3 py-2 text-xs text-on-surface flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-semibold tabular-nums">
            {fullDate(activeDay.date)} · {resolveDayState(activeDay).label}
          </span>
          <span className="text-on-surface-variant tabular-nums">
            {activeDay.recordedLocations}/{activeDay.expectedLocations}{' '}
            {activeDay.expectedLocations === 1 ? 'local resolvido' : 'locais resolvidos'}
            {activeDay.pendingLocationNames.length > 0 &&
              ` · Pendente: ${activeDay.pendingLocationNames.join(', ')}`}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex size-4 items-center justify-center rounded bg-success text-[11px] leading-none font-bold text-on-success" aria-hidden="true">✓</span>
          Registrada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex size-4 items-center justify-center rounded bg-warning-container border border-warning text-[11px] leading-none font-bold text-on-warning-container" aria-hidden="true">◐</span>
          Parcial
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex size-4 items-center justify-center rounded bg-neutral-container border border-neutral-border text-[11px] leading-none font-bold text-on-neutral-container" aria-hidden="true">–</span>
          Sem reunião
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex size-4 items-center justify-center rounded bg-error-container border border-error text-[11px] leading-none font-bold text-on-error-container" aria-hidden="true">!</span>
          Pendente
        </span>
      </div>
    </div>
  );
}

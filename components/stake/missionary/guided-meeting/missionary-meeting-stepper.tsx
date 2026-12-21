'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSlidingIndicator } from '@/components/design-system';
import { cn } from '@/lib/utils';

export interface StepItem {
  id: string;
  number: number;
  label: string;
  shortLabel: string;
  icon: string;
  count?: number;
}

export const GUIDED_MEETING_STEPS: StepItem[] = [
  { id: 'info', number: 1, label: 'Informações', shortLabel: 'Info', icon: 'info' },
  { id: 'review', number: 2, label: 'Decisões Anteriores', shortLabel: 'Revisão', icon: 'history' },
  { id: 'friends', number: 3, label: 'Amigos da Igreja', shortLabel: 'Amigos', icon: 'person_search' },
  { id: 'converts', number: 4, label: 'Recém-Batizados', shortLabel: 'Batizados', icon: 'water_drop' },
  { id: 'returning', number: 5, label: 'Apoio e Retorno', shortLabel: 'Retorno', icon: 'favorite' },
  { id: 'topics', number: 6, label: 'Outros Assuntos', shortLabel: 'Pautas', icon: 'forum' },
  { id: 'summary', number: 7, label: 'Resumo e Conclusão', shortLabel: 'Resumo', icon: 'check_circle' },
];

export interface MissionaryMeetingStepperProps {
  currentStepId: string;
  onSelectStep: (stepId: string) => void;
  badgeCounts?: Partial<Record<string, number>>;
  visitedStepIds?: string[];
}

export function MissionaryMeetingStepper({
  currentStepId,
  onSelectStep,
  badgeCounts = {},
  visitedStepIds = [],
}: MissionaryMeetingStepperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const pillRef = useSlidingIndicator(currentStepId, containerRef);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Auto-centraliza a etapa ativa no scroll horizontal respeitando prefers-reduced-motion
  useEffect(() => {
    const activeBtn = buttonRefs.current.get(currentStepId);
    if (activeBtn) {
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      activeBtn.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [currentStepId]);

  return (
    <nav
      aria-label="Etapas da Reunião Guiada"
      className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-1.5 shadow-2xs"
    >
      <div
        ref={containerRef}
        className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth motion-reduce:scroll-auto py-0.5 px-0.5"
      >
        <span
          ref={pillRef}
          aria-hidden="true"
          className={cn(
            't-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-primary shadow-2xs ring-2 ring-primary/30',
            !hasMounted && 'opacity-0'
          )}
        />
        {GUIDED_MEETING_STEPS.map(step => {
          const isActive = step.id === currentStepId;
          const isVisited = visitedStepIds.includes(step.id);
          const count = badgeCounts[step.id];

          return (
            <button
              key={step.id}
              data-tab-active={isActive ? 'true' : 'false'}
              ref={el => {
                if (el) buttonRefs.current.set(step.id, el);
                else buttonRefs.current.delete(step.id);
              }}
              type="button"
              aria-current={isActive ? 'step' : undefined}
              onClick={() => onSelectStep(step.id)}
              className={cn(
                'relative z-10 flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                isActive
                  ? cn('text-on-primary font-bold', !hasMounted && 'bg-primary shadow-2xs ring-2 ring-primary/30')
                  : isVisited
                  ? 'bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container'
                  : 'bg-surface-container-lowest hover:bg-surface-container-low text-on-surface-variant border border-transparent'
              )}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isActive
                    ? 'bg-surface text-primary'
                    : isVisited
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-neutral-container text-on-neutral-container'
                }`}
              >
                {step.number}
              </span>

              {/* Rótulo adaptado: curto em telas pequenas, completo em telas maiores */}
              <span className="sm:hidden">{step.shortLabel}</span>
              <span className="hidden sm:inline">{step.label}</span>

              {count !== undefined && count > 0 && (
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full leading-tight ${
                    isActive
                      ? 'bg-surface text-primary'
                      : 'bg-primary-container text-on-primary-container'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

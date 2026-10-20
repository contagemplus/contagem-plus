'use client';

import React from 'react';
import { MaterialSymbol } from '@/components/design-system';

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
}

export function MissionaryMeetingStepper({
  currentStepId,
  onSelectStep,
  badgeCounts = {},
}: MissionaryMeetingStepperProps) {
  const currentIndex = GUIDED_MEETING_STEPS.findIndex(s => s.id === currentStepId);

  return (
    <nav
      aria-label="Etapas da Reunião Guiada"
      className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-2 shadow-2xs"
    >
      {/* Scroll horizontal suave no celular */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-0.5">
        {GUIDED_MEETING_STEPS.map((step, index) => {
          const isActive = step.id === currentStepId;
          const isCompleted = index < currentIndex;
          const count = badgeCounts[step.id];

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStep(step.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer select-none active:scale-95 ${
                isActive
                  ? 'bg-management text-white shadow-2xs font-bold'
                  : isCompleted
                  ? 'bg-primary/10 text-primary hover:bg-primary/15'
                  : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : isCompleted
                    ? 'bg-primary text-white'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {isCompleted ? (
                  <MaterialSymbol name="check" size={13} className="text-white" />
                ) : (
                  <span>{step.number}</span>
                )}
              </div>

              <span>{step.label}</span>

              {count !== undefined && count > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white text-management'
                      : 'bg-management/20 text-management'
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

'use client';

import React from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { MissionaryCoordinationAction } from '@/lib/types';

export interface ActionReviewUpdate {
  actionId: string;
  status: MissionaryCoordinationAction['status'];
  outcome?: MissionaryCoordinationAction['outcome'];
  notes?: string;
}

export interface MissionaryActionsReviewSectionProps {
  pendingActions: MissionaryCoordinationAction[];
  reviewUpdates: Record<string, ActionReviewUpdate>;
  onUpdateActionReview: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction>) => void;
}

export function MissionaryActionsReviewSection({
  pendingActions,
  reviewUpdates,
  onUpdateActionReview,
  onOpenCreateActionDialog,
}: MissionaryActionsReviewSectionProps) {
  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-5 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              2
            </span>
            <span>Revisão das Decisões Anteriores ({pendingActions.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Acompanhe o andamento das ações combinadas nas reuniões anteriores
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenCreateActionDialog()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-management/10 hover:bg-management/20 text-management border border-management/30 text-xs font-bold transition cursor-pointer"
        >
          <MaterialSymbol name="add" size={16} />
          <span>+ Nova ação avulsa</span>
        </button>
      </div>

      {pendingActions.length > 0 ? (
        <div className="space-y-3">
          {pendingActions.map(action => {
            const currentUpdate = reviewUpdates[action.id] || {
              actionId: action.id,
              status: action.status || 'planned',
              outcome: action.outcome,
              notes: action.notes,
            };

            const isDone = currentUpdate.status === 'completed';

            return (
              <div
                key={action.id}
                className={`p-3.5 sm:p-4 rounded-xl border transition-all space-y-3 ${
                  isDone
                    ? 'bg-emerald-500/5 border-emerald-500/30'
                    : currentUpdate.status === 'in_progress'
                    ? 'bg-primary/5 border-primary/30'
                    : currentUpdate.status === 'cancelled'
                    ? 'bg-surface-container-low/50 border-outline-variant/30 opacity-70'
                    : 'bg-surface-container-lowest border-outline-variant/30 shadow-2xs'
                }`}
              >
                {/* Linha 1: Título da ação e pessoa relacionada */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm sm:text-base text-on-surface">
                        {action.what}
                      </span>
                      {action.relatedPersonName && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                          <MaterialSymbol name="person" size={13} />
                          {action.relatedPersonName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
                        <MaterialSymbol name="account_circle" size={15} className="text-management" />
                        <span>Responsável: {action.who}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 font-medium text-on-surface-variant">
                        <MaterialSymbol name="event" size={15} className="text-management" />
                        <span>Prazo: {action.when}</span>
                      </span>

                      {action.how && (
                        <span className="inline-flex items-center gap-1 text-on-surface-variant/80">
                          <MaterialSymbol name="tips_and_updates" size={15} />
                          <span>{action.how}</span>
                        </span>
                      )}

                      {action.whoFollowsUp && (
                        <span className="inline-flex items-center gap-1 text-on-surface-variant/80">
                          <MaterialSymbol name="visibility" size={15} />
                          <span>Acompanha: {action.whoFollowsUp}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Linha 2: Respostas Rápidas de Situação */}
                <div className="space-y-1.5 pt-1 border-t border-outline-variant/15">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant block">
                    Situação Atual:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'completed', label: 'Realizada', color: 'emerald' },
                      { key: 'in_progress', label: 'Em andamento', color: 'blue' },
                      { key: 'not_completed', label: 'Não realizada', color: 'rose' },
                      { key: 'unverified', label: 'Não foi possível verificar', color: 'slate' },
                      { key: 'cancelled', label: 'Cancelada', color: 'gray' },
                    ].map(st => {
                      const isSelected = currentUpdate.status === st.key;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => {
                            onUpdateActionReview(action.id, {
                              actionId: action.id,
                              status: st.key as any,
                              outcome: st.key === 'completed' ? (currentUpdate.outcome || 'achieved') : undefined,
                            });
                          }}
                          className={`text-xs px-2.5 py-1.5 rounded-lg border font-semibold transition cursor-pointer select-none active:scale-95 ${
                            isSelected
                              ? st.color === 'emerald'
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs font-bold'
                                : st.color === 'blue'
                                ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                : st.color === 'rose'
                                ? 'bg-rose-600 text-white border-rose-600 shadow-2xs font-bold'
                                : 'bg-surface-container-high text-on-surface border-outline-variant shadow-2xs font-bold'
                              : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
                          }`}
                        >
                          {isSelected && '✓ '}
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-pergunta: Se realizada, qual foi o resultado/desfecho? */}
                {isDone && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5 animate-in fade-in duration-200">
                    <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 block">
                      Qual foi o desfecho da ação?
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { key: 'achieved', label: '🎯 Objetivo alcançado' },
                        { key: 'needs_follow_up', label: '⏳ Ainda precisa de acompanhamento' },
                        { key: 'change_approach', label: '🔄 Necessário mudar a abordagem' },
                      ].map(outc => (
                        <button
                          key={outc.key}
                          type="button"
                          onClick={() =>
                            onUpdateActionReview(action.id, {
                              outcome: outc.key as any,
                            })
                          }
                          className={`text-xs px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                            currentUpdate.outcome === outc.key
                              ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-2xs'
                              : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/40'
                          }`}
                        >
                          {outc.label}
                        </button>
                      ))}
                    </div>

                    {(currentUpdate.outcome === 'needs_follow_up' || currentUpdate.outcome === 'change_approach') && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCreateActionDialog({
                              what: currentUpdate.outcome === 'change_approach' ? `[Nova abordagem] ${action.what}` : action.what,
                              who: action.who,
                              relatedPersonName: action.relatedPersonName,
                              relatedCategory: action.relatedCategory,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer"
                        >
                          <MaterialSymbol name="add_task" size={15} />
                          <span>+ Criar nova ação de continuidade</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center p-6 bg-surface-container-low/50 rounded-xl border border-outline-variant/20 space-y-2">
          <MaterialSymbol name="task_alt" size={32} className="text-emerald-600 mx-auto" />
          <p className="text-sm font-bold text-on-surface">Nenhuma pendência anterior registrada</p>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            Todas as ações de reuniões passadas foram concluídas ou esta é a primeira coordenação missionária guiada da unidade.
          </p>
        </div>
      )}
    </Card>
  );
}

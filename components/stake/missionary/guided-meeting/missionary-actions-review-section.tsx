'use client';

import React, { useMemo } from 'react';
import { Card, Input, MaterialSymbol, StatusChip } from '@/components/design-system';
import type { MissionaryCoordinationAction, MissionaryGeneralTopics } from '@/lib/types';
import type { GuidedLastMeetingSummary } from '@/lib/services/missionary-guided-service';

export interface ActionReviewUpdate {
  actionId: string;
  status: MissionaryCoordinationAction['status'];
  outcome?: MissionaryCoordinationAction['outcome'];
  notes?: string;
  what?: string;
  who?: string;
  whoId?: string;
  when?: string;
}

export interface MissionaryActionsReviewSectionProps {
  lastMeetingSummary?: GuidedLastMeetingSummary | null;
  pendingActions: MissionaryCoordinationAction[];
  reviewUpdates: Record<string, ActionReviewUpdate>;
  generalTopics?: MissionaryGeneralTopics;
  onChangeGeneralTopics?: (topics: MissionaryGeneralTopics) => void;
  onUpdateActionReview: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction>) => void;
  onJumpToPerson?: (personId: string, category?: MissionaryCoordinationAction['relatedCategory']) => void;
  hasPastMeetings?: boolean;
}

export function MissionaryActionsReviewSection({
  lastMeetingSummary,
  pendingActions,
  reviewUpdates,
  generalTopics,
  onChangeGeneralTopics,
  onUpdateActionReview,
  onOpenCreateActionDialog,
  onJumpToPerson,
  hasPastMeetings = false,
}: MissionaryActionsReviewSectionProps) {
  // Separação em dois grupos: Ações para Executar e Resultados para Avaliar
  const { actionsToExecute, resultsToEvaluate } = useMemo(() => {
    const toExec: MissionaryCoordinationAction[] = [];
    const toEval: MissionaryCoordinationAction[] = [];

    for (const a of pendingActions) {
      const currentStatus = reviewUpdates[a.id]?.status || a.status;
      const currentOutcome = reviewUpdates[a.id]?.outcome || a.outcome;

      if (currentStatus === 'completed') {
        if (!currentOutcome || currentOutcome === 'unassessed') {
          toEval.push(a);
        } else {
          toExec.push(a);
        }
      } else {
        toExec.push(a);
      }
    }

    return { actionsToExecute: toExec, resultsToEvaluate: toEval };
  }, [pendingActions, reviewUpdates]);

  const reviewedCount = pendingActions.filter(a => reviewUpdates[a.id]?.status !== undefined).length;
  const allReviewed = pendingActions.length > 0 && reviewedCount === pendingActions.length;

  return (
    <div className="space-y-4">
      {/* BLOCO A: Resumo da Última Reunião */}
      {lastMeetingSummary ? (
        <Card className="p-4 sm:p-5 border border-primary/25 bg-surface-container-lowest rounded-2xl shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="history" size={16} />
              </span>
              <h3 className="text-sm sm:text-base font-bold text-on-surface">
                Resumo da Última Reunião
              </h3>
            </div>
            <StatusChip size="md" variant="neutral" label={lastMeetingSummary.displayDate} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25">
              <span className="text-on-surface-variant block text-xs font-medium">Designações planejadas</span>
              <span className="text-base font-bold text-on-surface">{lastMeetingSummary.actionsPlannedCount}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25">
              <span className="text-on-surface-variant block text-xs font-medium">Resultados a verificar</span>
              <span className="text-base font-bold text-primary">{lastMeetingSummary.resultsToVerifyCount}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25">
              <span className="text-on-surface-variant block text-xs font-medium">Conselho da Ala</span>
              <span className="text-xs font-bold text-on-surface truncate block" title={lastMeetingSummary.generalTopicsSummary?.wardCouncilMatters || 'Nenhum'}>
                {lastMeetingSummary.generalTopicsSummary?.wardCouncilMatters ? 'Encaminhado' : 'Sem pauta'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25">
              <span className="text-on-surface-variant block text-xs font-medium">Apoio da Estaca</span>
              <span className="text-xs font-bold text-on-surface truncate block" title={lastMeetingSummary.generalTopicsSummary?.stakeSupportNeeded || 'Nenhum'}>
                {lastMeetingSummary.generalTopicsSummary?.stakeSupportNeeded ? 'Solicitado' : 'Não necessário'}
              </span>
            </div>
          </div>

          {lastMeetingSummary.notes && (
            <div className="p-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/25 text-xs text-on-surface-variant">
              <strong className="text-on-surface font-semibold block mb-0.5">Anotações da última coordenação:</strong>
              <p className="line-clamp-2 leading-relaxed">{lastMeetingSummary.notes}</p>
            </div>
          )}

          {/* Fechamento de Encaminhamentos da Última Reunião (Conselho da Ala / Apoio da Estaca) */}
          {(lastMeetingSummary.generalTopicsSummary?.wardCouncilMatters ||
            lastMeetingSummary.generalTopicsSummary?.stakeSupportNeeded) && (
            <div className="space-y-2.5 pt-1">
              {lastMeetingSummary.generalTopicsSummary?.wardCouncilMatters && (
                <div className="p-3 rounded-xl bg-primary-container/60 border border-primary/25 text-on-primary-container space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs space-y-0.5 min-w-0">
                      <span className="font-bold uppercase tracking-wider block">
                        Pauta encaminhada ao Conselho da Ala
                      </span>
                      <p className="leading-relaxed">
                        {lastMeetingSummary.generalTopicsSummary.wardCouncilMatters}
                      </p>
                    </div>
                    {onChangeGeneralTopics && generalTopics && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {[
                          { key: 'resolvido', label: 'Resolvido' },
                          { key: 'manter', label: 'Manter' },
                        ].map(opt => {
                          const isSel = generalTopics.previousWardCouncilStatus === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              aria-pressed={isSel}
                              onClick={() =>
                                onChangeGeneralTopics({
                                  ...generalTopics,
                                  previousWardCouncilStatus: isSel
                                    ? undefined
                                    : (opt.key as 'resolvido' | 'manter'),
                                })
                              }
                              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                isSel
                                  ? opt.key === 'resolvido'
                                    ? 'bg-success text-on-success border-success'
                                    : 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container-low'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {lastMeetingSummary.generalTopicsSummary?.stakeSupportNeeded && (
                <div className="p-3 rounded-xl bg-warning-container/65 border border-warning-border text-on-warning-container space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs space-y-0.5 min-w-0">
                      <span className="font-bold uppercase tracking-wider block">
                        Apoio solicitado à Estaca na reunião anterior
                      </span>
                      <p className="leading-relaxed">
                        {lastMeetingSummary.generalTopicsSummary.stakeSupportNeeded}
                      </p>
                    </div>
                    {onChangeGeneralTopics && generalTopics && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {[
                          { key: 'resolvido', label: 'Atendido' },
                          { key: 'manter', label: 'Manter' },
                        ].map(opt => {
                          const isSel = generalTopics.previousStakeSupportStatus === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              aria-pressed={isSel}
                              onClick={() =>
                                onChangeGeneralTopics({
                                  ...generalTopics,
                                  previousStakeSupportStatus: isSel
                                    ? undefined
                                    : (opt.key as 'resolvido' | 'manter'),
                                })
                              }
                              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                isSel
                                  ? opt.key === 'resolvido'
                                    ? 'bg-success text-on-success border-success'
                                    : 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container-low'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      ) : null}

      {/* BLOCO B: Compromissos que precisam de revisão */}
      <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-5 rounded-2xl shadow-xs">
        <div className="pb-2 border-b border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
                2
              </span>
              <span>Revisão das Decisões Anteriores ({pendingActions.length})</span>
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Verifique a execução e avalie se as ações realmente ajudaram as pessoas
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenCreateActionDialog()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary-container hover:bg-primary-container/80 text-on-primary-container border border-primary/25 text-xs font-bold transition cursor-pointer select-none active:scale-95 w-full sm:w-auto shrink-0"
          >
            <MaterialSymbol name="add" size={18} />
            <span>Nova ação avulsa</span>
          </button>
        </div>

        {/* Indicador de Progresso */}
        {pendingActions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant px-1">
            <span>
              Progresso da revisão: <strong>{reviewedCount}</strong> de <strong>{pendingActions.length}</strong> verificadas
            </span>
            {allReviewed && (
              <StatusChip size="sm" variant="success" icon="check_circle" label="Todas revisadas nesta sessão" />
            )}
          </div>
        )}

        {/* Lista de Ações ou Estados Vazios Diferenciados */}
        {pendingActions.length > 0 ? (
          <div className="space-y-5">
            {/* 1. Resultados para Avaliar */}
            {resultsToEvaluate.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="verified" size={15} />
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold text-on-surface uppercase tracking-wider">
                    Resultados para Avaliar ({resultsToEvaluate.length})
                  </h3>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Ações já realizadas cujo resultado concreto precisa ser confirmado com os líderes
                </p>

                <div className="space-y-3">
                  {resultsToEvaluate.map(action => (
                    <ActionReviewCard
                      key={action.id}
                      action={action}
                      currentUpdate={
                        reviewUpdates[action.id] || {
                          actionId: action.id,
                          status: action.status || 'completed',
                          outcome: action.outcome,
                          notes: action.notes,
                        }
                      }
                      onUpdateActionReview={onUpdateActionReview}
                      onOpenEditDialog={onOpenCreateActionDialog}
                      onJumpToPerson={onJumpToPerson}
                      forceShowOutcome={true}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 2. Ações para Executar */}
            {actionsToExecute.length > 0 && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="pending_actions" size={15} />
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold text-on-surface uppercase tracking-wider">
                    Ações para Executar ({actionsToExecute.length})
                  </h3>
                </div>

                <div className="space-y-3">
                  {actionsToExecute.map(action => (
                    <ActionReviewCard
                      key={action.id}
                      action={action}
                      currentUpdate={
                        reviewUpdates[action.id] || {
                          actionId: action.id,
                          status: action.status || 'planned',
                          outcome: action.outcome,
                          notes: action.notes,
                        }
                      }
                      onUpdateActionReview={onUpdateActionReview}
                      onOpenEditDialog={onOpenCreateActionDialog}
                      onJumpToPerson={onJumpToPerson}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Estados Vazios Diferenciados */
          <div className="text-center p-6 bg-surface-container-low/50 rounded-2xl border border-outline-variant/25 space-y-3">
            {!hasPastMeetings ? (
              <>
                <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center mx-auto">
                  <MaterialSymbol name="flag" size={26} />
                </div>
                <p className="text-sm font-bold text-on-surface">Primeira Reunião Guiada da Unidade</p>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto leading-relaxed">
                  Esta é a primeira coordenação missionária guiada da unidade. As decisões e compromissos combinados hoje serão acompanhados aqui na próxima reunião semanal.
                </p>
              </>
            ) : lastMeetingSummary && lastMeetingSummary.actionsPlannedCount === 0 ? (
              <>
                <div className="w-12 h-12 rounded-full bg-neutral-container text-on-neutral-container flex items-center justify-center mx-auto">
                  <MaterialSymbol name="assignment_late" size={26} />
                </div>
                <p className="text-sm font-bold text-on-surface">Nenhuma designação registrada anteriormente</p>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto leading-relaxed">
                  A coordenação anterior foi concluída sem registrar designações formais com responsáveis e prazos. Você pode registrar novas ações a qualquer momento.
                </p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center mx-auto">
                  <MaterialSymbol name="task_alt" size={26} />
                </div>
                <p className="text-sm font-bold text-on-surface">Nenhuma pendência anterior no momento</p>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto leading-relaxed">
                  Todas as designações combinadas em reuniões passadas foram concluídas e avaliadas com sucesso. Parabéns pelo acompanhamento!
                </p>
              </>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onOpenCreateActionDialog()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-primary text-on-primary text-xs font-bold shadow-2xs hover:bg-primary-hover transition cursor-pointer active:scale-95"
              >
                <MaterialSymbol name="add" size={18} />
                <span>Registrar nova ação avulsa</span>
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

interface ActionReviewCardProps {
  action: MissionaryCoordinationAction;
  currentUpdate: ActionReviewUpdate;
  onUpdateActionReview: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onOpenEditDialog: (action: Partial<MissionaryCoordinationAction>) => void;
  onJumpToPerson?: (personId: string, category?: MissionaryCoordinationAction['relatedCategory']) => void;
  forceShowOutcome?: boolean;
}

function ActionReviewCard({
  action,
  currentUpdate,
  onUpdateActionReview,
  onOpenEditDialog,
  onJumpToPerson,
  forceShowOutcome = false,
}: ActionReviewCardProps) {
  const isDone = currentUpdate.status === 'completed' || forceShowOutcome;
  const isNotCompleted = currentUpdate.status === 'not_completed';
  const displayWhat = currentUpdate.what || action.what;
  const displayWho = currentUpdate.who || action.who;
  const displayWhen = currentUpdate.when || action.when;

  return (
    <div
      className={`p-3.5 sm:p-4 rounded-xl border transition-all space-y-3 ${
        isDone
          ? 'bg-success-container/35 border-success-border'
          : isNotCompleted
          ? 'bg-error-container/30 border-error-border'
          : currentUpdate.status === 'in_progress'
          ? 'bg-primary-container/40 border-primary/25'
          : currentUpdate.status === 'cancelled'
          ? 'bg-neutral-container/60 border-neutral-border opacity-80'
          : 'bg-surface border-outline-variant/40 shadow-2xs'
      }`}
    >
      {/* Linha 1: Título da ação, pessoa relacionada e atalho de edição */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-sm sm:text-base text-on-surface">
              {displayWhat}
            </span>
            {action.relatedPersonName && (
              <StatusChip size="sm" variant="primary" icon="person" label={action.relatedPersonName} />
            )}
            {isNotCompleted && (
              <StatusChip size="sm" variant="error" icon="priority_high" label="Prioridade na próxima etapa" />
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant pt-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
              <MaterialSymbol name="account_circle" size={16} className="text-primary shrink-0" />
              <span>Responsável: {displayWho}</span>
            </span>

            <span className="inline-flex items-center gap-1 font-medium text-on-surface-variant">
              <MaterialSymbol name="event" size={16} className="text-primary shrink-0" />
              <span>Prazo: {displayWhen}</span>
            </span>

            {action.how && (
              <span className="inline-flex items-center gap-1 text-on-surface-variant">
                <MaterialSymbol name="tips_and_updates" size={16} className="shrink-0" />
                <span>{action.how}</span>
              </span>
            )}

            {action.whoFollowsUp && (
              <span className="inline-flex items-center gap-1 text-on-surface-variant">
                <MaterialSymbol name="visibility" size={16} className="shrink-0" />
                <span>Acompanha: {action.whoFollowsUp}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onJumpToPerson && action.relatedPersonId && action.relatedCategory && action.relatedCategory !== 'geral' && (
            <button
              type="button"
              onClick={() => onJumpToPerson(action.relatedPersonId!, action.relatedCategory)}
              className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-xl bg-primary-container text-on-primary-container hover:bg-primary-container/80 text-xs font-bold transition cursor-pointer"
              title="Abrir ficha desta pessoa na reunião"
            >
              <MaterialSymbol name="open_in_new" size={15} />
              <span className="hidden sm:inline">Abrir ficha</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenEditDialog({
                ...action,
                what: displayWhat,
                who: displayWho,
                whoId: currentUpdate.whoId || action.whoId,
                when: displayWhen,
              })
            }
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition shrink-0 cursor-pointer"
            aria-label="Editar ou prorrogar esta designação"
            title="Editar ou prorrogar esta designação"
          >
            <MaterialSymbol name="edit" size={18} />
          </button>
        </div>
      </div>

      {/* Linha 2: Respostas Rápidas de Situação Atual */}
      <div className="space-y-2 pt-2 border-t border-outline-variant/20">
        <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
          Situação Atual:
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Situação atual de ${action.what}`}>
          {[
            { key: 'completed', label: 'Realizada', tone: 'success' },
            { key: 'in_progress', label: 'Em andamento', tone: 'info' },
            { key: 'not_completed', label: 'Não realizada', tone: 'error' },
            { key: 'unverified', label: 'Não foi possível verificar', tone: 'neutral' },
            { key: 'cancelled', label: 'Cancelada', tone: 'neutral' },
          ].map(st => {
            const isSelected = currentUpdate.status === st.key;
            const selectedClasses =
              st.tone === 'success'
                ? 'bg-success text-on-success border-success font-bold shadow-2xs'
                : st.tone === 'info'
                ? 'bg-primary text-on-primary border-primary font-bold shadow-2xs'
                : st.tone === 'error'
                ? 'bg-error text-on-error border-error font-bold shadow-2xs'
                : 'bg-neutral-container text-on-neutral-container border-outline font-bold shadow-2xs';

            return (
              <button
                key={st.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  if (isSelected) {
                    onUpdateActionReview(action.id, {
                      actionId: action.id,
                      status: 'planned',
                      outcome: undefined,
                    });
                  } else {
                    onUpdateActionReview(action.id, {
                      actionId: action.id,
                      status: st.key as any,
                      outcome: st.key === 'completed' ? (currentUpdate.outcome || 'achieved') : undefined,
                    });
                  }
                }}
                className={`inline-flex items-center gap-1.5 text-xs px-3.5 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${
                  isSelected
                    ? selectedClasses
                    : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                }`}
              >
                {isSelected && <MaterialSymbol name="check" size={16} className="shrink-0" />}
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-pergunta: Se não realizada, atalho rápido para reagendar / criar nova designação */}
      {isNotCompleted && (
        <div className="p-3 rounded-xl bg-error-container text-on-error-container border border-error-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs font-semibold">
            Esta ação aparecerá como prioridade na ficha da pessoa. Deseja reagendar agora?
          </span>
          <button
            type="button"
            onClick={() =>
              onOpenEditDialog({
                what: displayWhat,
                who: displayWho,
                whoId: currentUpdate.whoId || action.whoId,
                how: action.how,
                relatedPersonId: action.relatedPersonId,
                relatedPersonName: action.relatedPersonName,
                relatedCategory: action.relatedCategory,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-surface text-on-surface border border-error-border text-xs font-bold hover:bg-surface-container-low transition cursor-pointer active:scale-95 w-full sm:w-auto shrink-0"
          >
            <MaterialSymbol name="event_repeat" size={16} />
            <span>Reagendar / Nova designação</span>
          </button>
        </div>
      )}

      {/* Sub-pergunta: Se realizada, avaliação do resultado/desfecho */}
      {isDone && (
        <div className="p-3 rounded-xl bg-success-container text-on-success-container border border-success-border space-y-2.5">
          <span className="text-xs font-bold block">
            A ação ajudou a pessoa ou alcançou o objetivo?
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Desfecho da ação">
            {[
              { key: 'achieved', label: 'Sim, objetivo alcançado' },
              { key: 'needs_follow_up', label: 'Ajudou, mas precisa continuar' },
              { key: 'change_approach', label: 'Precisa mudar a abordagem' },
              { key: 'unassessed', label: 'Ainda não foi possível avaliar' },
            ].map(outc => {
              const isSelected = currentUpdate.outcome === outc.key;
              return (
                <button
                  key={outc.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    onUpdateActionReview(action.id, {
                      outcome: isSelected ? undefined : (outc.key as any),
                    })
                  }
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border transition cursor-pointer font-semibold select-none active:scale-95 ${
                    isSelected
                      ? 'bg-success text-on-success border-success font-bold shadow-2xs'
                      : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                  }`}
                >
                  {isSelected && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                  <span>{outc.label}</span>
                </button>
              );
            })}
          </div>

          {currentUpdate.outcome === 'needs_follow_up' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenEditDialog({
                    what: action.what,
                    who: action.who,
                    how: action.how,
                    relatedPersonId: action.relatedPersonId,
                    relatedPersonName: action.relatedPersonName,
                    relatedCategory: action.relatedCategory,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary text-xs font-bold shadow-2xs hover:bg-primary-hover transition cursor-pointer active:scale-95 w-full sm:w-auto"
              >
                <MaterialSymbol name="add_task" size={16} />
                <span>Criar ação de continuidade</span>
              </button>
            </div>
          )}

          {currentUpdate.outcome === 'change_approach' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenEditDialog({
                    what: `[Nova abordagem] ${action.what}`,
                    who: action.who,
                    relatedPersonId: action.relatedPersonId,
                    relatedPersonName: action.relatedPersonName,
                    relatedCategory: action.relatedCategory,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary text-xs font-bold shadow-2xs hover:bg-primary-hover transition cursor-pointer active:scale-95 w-full sm:w-auto"
              >
                <MaterialSymbol name="refresh" size={16} />
                <span>Criar nova abordagem</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Nota breve da revisão (opcional) */}
      {currentUpdate.status !== 'planned' && (
        <div className="pt-1">
          <Input
            label="Observação breve do acompanhamento (opcional)"
            placeholder="Ex.: Reagendar contato após viagem; família receptiva..."
            value={currentUpdate.notes || ''}
            onChange={e =>
              onUpdateActionReview(action.id, {
                notes: e.target.value,
              })
            }
          />
        </div>
      )}
    </div>
  );
}

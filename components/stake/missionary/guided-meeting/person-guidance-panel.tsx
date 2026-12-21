'use client';

import React, { useEffect, useState } from 'react';
import { Input, MaterialSymbol, StatusChip, TextArea } from '@/components/design-system';
import {
  formatBrazilianDate,
  getOneTimeMilestoneLock,
  parseMultiSelectAnswer,
  toggleMultiSelectAnswer,
  type GuidedEligiblePerson,
  type PersonHistoryTopicItem,
} from '@/lib/services/missionary-guided-service';
import type {
  MemberCovenantProgress,
  MemberWardFriend,
  MissionaryCoordinationAction,
  MissionaryPersonDiscussion,
} from '@/lib/types';
import { MissionaryPersonInfoCard } from './missionary-person-info-card';
import { PersonHistoryDropdown } from './person-history-dropdown';
import { WardFriendsPickerDialog, type WardFriendCandidate } from './ward-friends-picker-dialog';
import type { ActionReviewUpdate } from './missionary-actions-review-section';

export type PersonAwareText =
  | string
  | ((person: GuidedEligiblePerson, progress?: MemberCovenantProgress) => string);

export interface PersonGuidanceOptionObject {
  value: string;
  label: PersonAwareText;
  isCompleted?: boolean;
}

export interface ResolvedGuidanceOption {
  value: string;
  label: string;
  isCompleted?: boolean;
}

export type PersonGuidanceOption = string | PersonGuidanceOptionObject;

export interface PersonGuidanceQuestion {
  questionKey: string;
  subLabel?: PersonAwareText;
  prompt?: PersonAwareText;
  responsibleLabel?: PersonAwareText;
  milestoneField?: keyof MemberCovenantProgress;
  optionalTextField?: {
    field: keyof MemberCovenantProgress;
    label: PersonAwareText;
    placeholder?: PersonAwareText;
    showWhen?: (currentVal: string) => boolean;
  };
  visibleWhen?: (person: GuidedEligiblePerson, progress?: MemberCovenantProgress) => boolean;
  friendPickerTrigger?: (selectedAnswer: string) => boolean;
  allowMultiple?: boolean;
  exclusiveOptions?: string[];
  exclusiveGroups?: string[][];
  options: PersonGuidanceOption[];
  suggestionCondition?: (selectedAnswer: string, person: GuidedEligiblePerson) => {
    text: string;
    actionInitial: Partial<MissionaryCoordinationAction> & { topicKey?: string };
  } | null;
}

export interface PersonGuidanceTopic {
  key: string;
  title: PersonAwareText;
  icon: string;
  questions: PersonGuidanceQuestion[];
  visibleWhen?: (person: GuidedEligiblePerson, progress?: MemberCovenantProgress) => boolean;
}

export type GuidanceCategory = 'amigo' | 'novo_membro' | 'retornando';

export interface PersonGuidancePanelProps<TCategory extends GuidanceCategory = GuidanceCategory> {
  person: GuidedEligiblePerson;
  category: TCategory;
  topics: PersonGuidanceTopic[];
  discussion?: MissionaryPersonDiscussion;
  effectiveProgress?: MemberCovenantProgress;
  createdActions: MissionaryCoordinationAction[];
  pendingActionsForPerson?: MissionaryCoordinationAction[];
  reviewUpdates?: Record<string, ActionReviewUpdate>;
  onUpdateActionReview?: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onUpdateDiscussion: (
    personId: string,
    personName: string,
    category: TCategory,
    questionKey: string,
    answerValue: string
  ) => void;
  onUpdateMilestone?: (
    personId: string,
    personName: string,
    category: TCategory,
    field: keyof MemberCovenantProgress,
    value: string | undefined
  ) => void;
  onUpdatePersonNotes?: (
    personId: string,
    personName: string,
    category: TCategory,
    notes: string
  ) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction> & { topicKey?: string }) => void;
  onDeleteAction?: (actionId: string) => void;
  onViewPersonHistory?: (personId: string) => void;
  wardMembers?: WardFriendCandidate[];
  onUpdateWardFriends?: (
    personId: string,
    personName: string,
    category: TCategory,
    friends: MemberWardFriend[]
  ) => void;
  onNextPerson?: () => void;
  nextPersonName?: string;
  onRemoveHistoryItems?: (personId: string, items: PersonHistoryTopicItem[]) => void;
  extraTopSlot?: React.ReactNode;
}

function resolvePersonText(
  value: PersonAwareText | undefined,
  person: GuidedEligiblePerson,
  progress?: MemberCovenantProgress
): string {
  if (!value) return '';
  return typeof value === 'function' ? value(person, progress) : value;
}

function normalizeOption(
  opt: PersonGuidanceOption,
  person: GuidedEligiblePerson,
  progress?: MemberCovenantProgress
): ResolvedGuidanceOption {
  if (typeof opt === 'string') {
    return { value: opt, label: opt };
  }
  return {
    value: opt.value,
    label: resolvePersonText(opt.label, person, progress),
    isCompleted: opt.isCompleted,
  };
}

/**
 * Painel profundo compartilhado de acompanhamento por pessoa (Amigos, Recém-Batizados e Retorno).
 * Implementa acordeão não-exclusivo com targets mínimos de 44×44px, tokens MD3 semânticos,
 * marcos persistentes do Caminho do Convênio e revisão direta de pendências anteriores da pessoa.
 */
export function PersonGuidancePanel<TCategory extends GuidanceCategory = GuidanceCategory>({
  person,
  category,
  topics,
  discussion,
  effectiveProgress,
  createdActions,
  pendingActionsForPerson = [],
  reviewUpdates = {},
  onUpdateActionReview,
  onUpdateDiscussion,
  onUpdateMilestone,
  onUpdatePersonNotes,
  onOpenCreateActionDialog,
  onDeleteAction,
  onViewPersonHistory,
  wardMembers = [],
  onUpdateWardFriends,
  onNextPerson,
  nextPersonName,
  onRemoveHistoryItems,
  extraTopSlot,
}: PersonGuidancePanelProps<TCategory>) {
  const progress = effectiveProgress || person.covenantProgress || {};
  const [isFriendsPickerOpen, setIsFriendsPickerOpen] = useState(false);
  const [lockedNoticeQuestions, setLockedNoticeQuestions] = useState<Record<string, boolean>>({});

  const visibleTopics = topics
    .filter(t => !t.visibleWhen || t.visibleWhen(person, progress))
    .map(t => ({
      ...t,
      questions: t.questions.filter(q => !q.visibleWhen || q.visibleWhen(person, progress)),
    }))
    .filter(t => t.questions.length > 0);

  const pickDefaultOpenTopic = () => {
    const pendingTopic = visibleTopics.find(t =>
      t.questions.some(q => {
        if (!q.milestoneField) return false;
        const val = String((progress as Record<string, unknown>)[q.milestoneField] || '');
        const completedOpts = q.options
          .map(opt => normalizeOption(opt, person, progress))
          .filter(o => o.isCompleted)
          .map(o => o.value);
        return !completedOpts.includes(val);
      })
    );
    return pendingTopic?.key || visibleTopics[0]?.key;
  };

  const [openKeys, setOpenKeys] = useState<Set<string>>(() => {
    const defKey = pickDefaultOpenTopic();
    return new Set(defKey ? [defKey] : []);
  });

  // Ao trocar de pessoa, abre o primeiro tópico com marco pendente (ou o primeiro tópico)
  useEffect(() => {
    const defKey = pickDefaultOpenTopic();
    setOpenKeys(new Set(defKey ? [defKey] : []));
    setLockedNoticeQuestions({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.id]);

  const toggleTopic = (key: string) => {
    setOpenKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* Histórico resumido e recolhível logo abaixo do botão Nova Ação */}
      <PersonHistoryDropdown
        person={person}
        effectiveProgress={progress}
        onRemoveHistoryItems={onRemoveHistoryItems}
      />

      {/* Resumo de Marcos e Dados Existentes */}
      <MissionaryPersonInfoCard
        person={person}
        effectiveProgress={progress}
        onViewHistory={onViewPersonHistory}
      />

      {/* Slot opcional superior (ex.: meta batismal rápida para Amigos) */}
      {extraTopSlot}

      {/* Pendências anteriores desta pessoa (sincronizadas com a Etapa 2, com Não realizadas no topo) */}
      {pendingActionsForPerson.length > 0 && onUpdateActionReview && (() => {
        const sortedPending = [...pendingActionsForPerson].sort((a, b) => {
          const stA = reviewUpdates[a.id]?.status || a.status;
          const stB = reviewUpdates[b.id]?.status || b.status;
          const prioA = stA === 'not_completed' ? 1 : 0;
          const prioB = stB === 'not_completed' ? 1 : 0;
          return prioB - prioA;
        });
        const hasAnyNotCompleted = sortedPending.some(
          act => (reviewUpdates[act.id]?.status || act.status) === 'not_completed'
        );

        return (
          <div
            className={`p-3.5 rounded-xl border space-y-2.5 ${
              hasAnyNotCompleted
                ? 'bg-error-container/35 border-error-border'
                : 'bg-warning-container/45 border-warning-border'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className={`flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider ${
                  hasAnyNotCompleted ? 'text-on-error-container' : 'text-on-warning-container'
                }`}
              >
                <MaterialSymbol name={hasAnyNotCompleted ? 'priority_high' : 'history'} size={16} />
                <span>Compromissos anteriores ({sortedPending.length})</span>
              </div>
              <span
                className={`text-xs font-medium ${
                  hasAnyNotCompleted ? 'text-on-error-container' : 'text-on-warning-container'
                }`}
              >
                Sincronizado com a Revisão
              </span>
            </div>

            <div className="space-y-2">
              {sortedPending.map(act => {
                const currentUpdate = reviewUpdates[act.id] || {
                  actionId: act.id,
                  status: act.status,
                  outcome: act.outcome,
                  notes: act.notes,
                };
                const isDone = currentUpdate.status === 'completed';
                const isNotCompleted = currentUpdate.status === 'not_completed';
                const displayWhat = currentUpdate.what || act.what;
                const displayWho = currentUpdate.who || act.who;
                const displayWhen = currentUpdate.when || act.when;

                return (
                  <div
                    key={act.id}
                    className={`p-3 rounded-xl bg-surface border space-y-2 ${
                      isNotCompleted ? 'border-error-border' : 'border-outline-variant/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <span className="font-bold text-xs sm:text-sm text-on-surface block">
                          {displayWhat}
                        </span>
                        <span className="text-xs text-on-surface-variant block">
                          Resp.: {displayWho} · Prazo: {displayWhen}
                        </span>
                      </div>
                      {isNotCompleted && (
                        <StatusChip
                          size="sm"
                          variant="error"
                          icon="priority_high"
                          label="Prioridade · Não realizada"
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Status de ${displayWhat}`}>
                      {[
                        { key: 'completed', label: 'Realizada', tone: 'success' },
                        { key: 'in_progress', label: 'Em andamento', tone: 'info' },
                        { key: 'not_completed', label: 'Não realizada', tone: 'error' },
                      ].map(st => {
                        const isSel = currentUpdate.status === st.key;
                        const selStyle =
                          st.tone === 'success'
                            ? 'bg-success text-on-success border-success'
                            : st.tone === 'info'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-error text-on-error border-error';

                        return (
                          <button
                            key={st.key}
                            type="button"
                            aria-pressed={isSel}
                            onClick={() =>
                              onUpdateActionReview(act.id, {
                                actionId: act.id,
                                status: (isSel ? 'planned' : st.key) as MissionaryCoordinationAction['status'],
                                outcome:
                                  !isSel && st.key === 'completed'
                                    ? currentUpdate.outcome || 'achieved'
                                    : undefined,
                              })
                            }
                            className={`inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer select-none active:scale-95 ${
                              isSel
                                ? selStyle
                                : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant'
                            }`}
                          >
                            {isSel && <MaterialSymbol name="check" size={15} />}
                            <span>{st.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isNotCompleted && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCreateActionDialog({
                              what: displayWhat,
                              who: displayWho,
                              whoId: currentUpdate.whoId || act.whoId,
                              how: act.how,
                              relatedPersonId: person.id,
                              relatedPersonName: person.fullName,
                              relatedCategory: category,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-error-container text-on-error-container border border-error-border text-xs font-bold hover:bg-error-container/80 transition cursor-pointer active:scale-95 w-full sm:w-auto"
                        >
                          <MaterialSymbol name="event_repeat" size={16} />
                          <span>Reagendar / Criar nova designação</span>
                        </button>
                      </div>
                    )}

                    {isDone && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-outline-variant/20">
                        {[
                          { key: 'achieved', label: 'Ajudou' },
                          { key: 'needs_follow_up', label: 'Continuar' },
                          { key: 'change_approach', label: 'Mudar abordagem' },
                        ].map(outc => {
                          const isOutSel = currentUpdate.outcome === outc.key;
                          return (
                            <button
                              key={outc.key}
                              type="button"
                              aria-pressed={isOutSel}
                              onClick={() =>
                                onUpdateActionReview(act.id, {
                                  outcome: isOutSel
                                    ? undefined
                                    : (outc.key as MissionaryCoordinationAction['outcome']),
                                })
                              }
                              className={`inline-flex items-center gap-1 min-h-[44px] px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                isOutSel
                                  ? 'bg-success-container text-on-success-container border-success-border font-bold'
                                  : 'bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low'
                              }`}
                            >
                              <span>{outc.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Acordeões Não-Exclusivos (Permite comparar múltiplos assuntos ao mesmo tempo) */}
      <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant px-0.5">
        <span>Marcos persistentes ficam salvos no cadastro até você alterar</span>
        <span className="hidden sm:inline">Toque novamente para desmarcar</span>
      </div>
      <div className="rounded-xl border border-outline-variant/40 bg-surface divide-y divide-outline-variant/25 overflow-hidden">
        {visibleTopics.map(topic => {
          const isOpen = openKeys.has(topic.key);

          // Determina selo do cabeçalho do tópico (marco persistente ou resposta(s) da sessão)
          let topicBadge: { label: string; variant: 'success' | 'info' } | null = null;
          let topicSelectionCount = 0;
          let singleBadgeCandidate: { label: string; variant: 'success' | 'info' } | null = null;

          for (const q of topic.questions) {
            const opts = q.options.map(opt => normalizeOption(opt, person, progress));
            if (q.milestoneField) {
              const mVal = String((progress as Record<string, unknown>)[q.milestoneField] || '');
              const matched = opts.find(o => o.value === mVal);
              if (matched) {
                topicSelectionCount += 1;
                if (!singleBadgeCandidate) {
                  singleBadgeCandidate = {
                    label: matched.label,
                    variant: matched.isCompleted ? 'success' : 'info',
                  };
                }
              }
            } else {
              const aVal = discussion?.answers?.[q.questionKey];
              const parts = q.allowMultiple ? parseMultiSelectAnswer(aVal) : aVal?.trim() ? [aVal.trim()] : [];
              topicSelectionCount += parts.length;
              if (parts.length > 0 && !singleBadgeCandidate) {
                const matchedOpt = opts.find(o => o.value === parts[0]);
                singleBadgeCandidate = {
                  label: matchedOpt?.label || parts[0],
                  variant: matchedOpt?.isCompleted ? 'success' : 'info',
                };
              }
            }
          }

          if (topicSelectionCount > 1) {
            topicBadge = {
              label: `${topicSelectionCount} selecionadas`,
              variant: 'info',
            };
          } else if (singleBadgeCandidate) {
            topicBadge = singleBadgeCandidate;
          }

          return (
            <div key={topic.key}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleTopic(topic.key)}
                className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-surface-container-low transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
              >
                <MaterialSymbol
                  name="expand_more"
                  size={20}
                  className={`text-on-surface-variant shrink-0 transition-transform motion-reduce:transition-none ${
                    isOpen ? 'rotate-180 text-primary' : ''
                  }`}
                />
                <MaterialSymbol name={topic.icon} size={18} className="text-primary shrink-0" />
                <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm text-on-surface">
                    {resolvePersonText(topic.title, person, progress)}
                  </span>
                  {topicBadge && (
                    <StatusChip
                      size="sm"
                      variant={topicBadge.variant}
                      icon={topicBadge.variant === 'success' ? 'check_circle' : undefined}
                      label={topicBadge.label}
                    />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-3.5 pb-4 pt-2 space-y-3.5 bg-surface-container-low/30">
                  {topic.questions.map((q, qIdx) => {
                    const opts = q.options.map(opt => normalizeOption(opt, person, progress));
                    const isMulti = Boolean(q.allowMultiple && !q.milestoneField);
                    const milestoneLock = q.milestoneField
                      ? getOneTimeMilestoneLock(person.covenantProgress, q.milestoneField)
                      : { isLocked: false };
                    const selectedAnswer = q.milestoneField
                      ? String((progress as Record<string, unknown>)[q.milestoneField] || '')
                      : discussion?.answers?.[q.questionKey] || '';
                    const selectedValues = isMulti
                      ? parseMultiSelectAnswer(selectedAnswer)
                      : selectedAnswer
                        ? [selectedAnswer]
                        : [];

                    const suggestions: Array<{
                      text: string;
                      actionInitial: Partial<MissionaryCoordinationAction> & { topicKey?: string };
                    }> = [];
                    if (!milestoneLock.isLocked && q.suggestionCondition && selectedValues.length > 0) {
                      const seenSuggestions = new Set<string>();
                      for (const val of selectedValues) {
                        const cond = q.suggestionCondition(val, person);
                        if (!cond) continue;
                        const dedupeKey = (cond.actionInitial.what || cond.text).trim().toLowerCase();
                        if (!seenSuggestions.has(dedupeKey)) {
                          seenSuggestions.add(dedupeKey);
                          suggestions.push(cond);
                        }
                      }
                    }

                    const shouldShowFriendPicker = Boolean(
                      q.friendPickerTrigger &&
                        selectedValues.length > 0 &&
                        selectedValues.some(val => q.friendPickerTrigger!(val)) &&
                        onUpdateWardFriends
                    );

                    const showOptionalText =
                      q.optionalTextField &&
                      (!q.optionalTextField.showWhen || q.optionalTextField.showWhen(selectedAnswer));

                    const subLabelText = resolvePersonText(q.subLabel, person, progress);
                    const promptText = resolvePersonText(q.prompt, person, progress);
                    const responsibleText = resolvePersonText(q.responsibleLabel, person, progress);

                    return (
                      <div
                        key={q.questionKey}
                        className={`space-y-2.5 ${qIdx > 0 ? 'pt-3 border-t border-outline-variant/25' : ''}`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <div className="space-y-0.5">
                            {subLabelText && (
                              <span className="font-bold text-xs text-on-surface block">
                                {subLabelText}
                              </span>
                            )}
                            {promptText && (
                              <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                                {promptText}
                              </p>
                            )}
                            {isMulti && (
                              <span className="text-xs text-primary font-semibold block">
                                Pode marcar mais de uma opção
                              </span>
                            )}
                          </div>
                          {responsibleText && (
                            <span className="text-xs font-semibold text-on-primary-container bg-primary-container px-2.5 py-0.5 rounded-full w-fit shrink-0">
                              {responsibleText}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {opts.map(opt => {
                            const isSel = selectedValues.includes(opt.value);
                            const isLockedCompleted =
                              milestoneLock.isLocked && opt.value === milestoneLock.completedValue;
                            const selectedClasses = opt.isCompleted
                              ? 'bg-success text-on-success border-success shadow-2xs font-bold'
                              : 'bg-primary text-on-primary border-primary shadow-2xs font-bold';

                            const buttonStateClasses = milestoneLock.isLocked
                              ? isLockedCompleted
                                ? 'bg-success-container/75 text-on-success-container border-success-border/70 opacity-75 cursor-not-allowed font-semibold'
                                : 'bg-surface-container-low/60 text-on-surface-variant border-outline-variant/45 opacity-55 cursor-not-allowed'
                              : isSel
                                ? `${selectedClasses} cursor-pointer active:scale-95`
                                : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant cursor-pointer active:scale-95';

                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={isSel}
                                aria-disabled={milestoneLock.isLocked || undefined}
                                onClick={() => {
                                  if (milestoneLock.isLocked) {
                                    setLockedNoticeQuestions(prev => ({
                                      ...prev,
                                      [q.questionKey]: true,
                                    }));
                                    return;
                                  }
                                  if (q.milestoneField && onUpdateMilestone) {
                                    onUpdateMilestone(
                                      person.id,
                                      person.fullName,
                                      category,
                                      q.milestoneField,
                                      isSel ? '' : opt.value
                                    );
                                  } else if (isMulti) {
                                    const nextValue = toggleMultiSelectAnswer(selectedAnswer, opt.value, {
                                      exclusiveOptions: q.exclusiveOptions,
                                      exclusiveGroups: q.exclusiveGroups,
                                    });
                                    onUpdateDiscussion(
                                      person.id,
                                      person.fullName,
                                      category,
                                      q.questionKey,
                                      nextValue
                                    );
                                  } else {
                                    onUpdateDiscussion(
                                      person.id,
                                      person.fullName,
                                      category,
                                      q.questionKey,
                                      isSel ? '' : opt.value
                                    );
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold text-left transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${buttonStateClasses}`}
                              >
                                {milestoneLock.isLocked ? (
                                  isLockedCompleted && (
                                    <>
                                      <MaterialSymbol name="check_circle" size={16} className="shrink-0" />
                                      <MaterialSymbol name="lock" size={14} className="shrink-0 opacity-80" />
                                    </>
                                  )
                                ) : (
                                  isSel && (
                                    <MaterialSymbol
                                      name={opt.isCompleted ? 'check_circle' : 'check'}
                                      size={16}
                                      className="shrink-0"
                                    />
                                  )
                                )}
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {milestoneLock.isLocked && lockedNoticeQuestions[q.questionKey] && (
                          <p
                            role="status"
                            aria-live="polite"
                            className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant bg-surface-container-low border border-outline-variant/50 rounded-xl px-3 py-2"
                          >
                            <MaterialSymbol
                              name="lock"
                              size={15}
                              className="text-on-success-container shrink-0"
                            />
                            <span>
                              {milestoneLock.completedDate
                                ? `Já realizado em ${formatBrazilianDate(milestoneLock.completedDate)} — esta etapa é realizada apenas uma vez.`
                                : 'Já realizado anteriormente — esta etapa é realizada apenas uma vez.'}
                            </span>
                          </p>
                        )}

                        {showOptionalText && q.optionalTextField && onUpdateMilestone && (
                          <div className="pt-1">
                            <Input
                              label={resolvePersonText(q.optionalTextField.label, person, progress)}
                              placeholder={resolvePersonText(
                                q.optionalTextField.placeholder,
                                person,
                                progress
                              )}
                              value={String(
                                (progress as Record<string, unknown>)[q.optionalTextField.field] || ''
                              )}
                              onChange={e =>
                                onUpdateMilestone(
                                  person.id,
                                  person.fullName,
                                  category,
                                  q.optionalTextField!.field,
                                  e.target.value
                                )
                              }
                            />
                          </div>
                        )}

                        {shouldShowFriendPicker && (() => {
                            const selectedFriends = (progress.wardFriends || []).filter(
                              f => f && f.name && f.name.trim()
                            );
                            const namesLabel = selectedFriends.map(f => f.name.trim()).join(', ');
                            return (
                              <div className="p-3 rounded-xl bg-primary-container text-on-primary-container border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div className="flex items-start gap-2 min-w-0">
                                  <MaterialSymbol
                                    name={selectedFriends.length > 0 ? 'group' : 'person_add'}
                                    size={18}
                                    className="shrink-0 mt-0.5"
                                  />
                                  <div className="min-w-0 space-y-0.5">
                                    <span className="text-xs font-bold block leading-snug">
                                      {selectedFriends.length > 0
                                        ? `Amizade na Igreja: ${namesLabel}`
                                        : 'Vincule quem mantém amizade na ala para referência futura'}
                                    </span>
                                    {selectedFriends.length > 0 && (
                                      <span className="text-xs opacity-90 block leading-snug">
                                        Salvo no cadastro para futuras reuniões de coordenação.
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setIsFriendsPickerOpen(true)}
                                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs font-bold shrink-0 transition-colors cursor-pointer active:scale-95 w-full sm:w-auto"
                                >
                                  <MaterialSymbol
                                    name={selectedFriends.length > 0 ? 'edit' : 'person_search'}
                                    size={16}
                                  />
                                  <span>
                                    {selectedFriends.length > 0
                                      ? `Editar amizades (${selectedFriends.length})`
                                      : 'Selecionar amigos na ala'}
                                  </span>
                                </button>
                              </div>
                            );
                          })()}

                        {suggestions.map((suggestion, sIdx) => {
                          const targetWhat = (suggestion.actionInitial.what || '').trim().toLowerCase();
                          const alreadyCreated = Boolean(
                            targetWhat &&
                              createdActions.some(a => a.what.trim().toLowerCase() === targetWhat)
                          );
                          return (
                            <div
                              key={`${q.questionKey}-sug-${sIdx}`}
                              className="p-3 rounded-xl bg-primary-container text-on-primary-container border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <MaterialSymbol
                                  name={alreadyCreated ? 'check_circle' : 'lightbulb'}
                                  size={18}
                                  className="shrink-0 mt-0.5"
                                />
                                <span className="text-xs font-semibold leading-snug">
                                  {alreadyCreated
                                    ? 'Designação já criada para este acompanhamento nesta reunião'
                                    : suggestion.text}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenCreateActionDialog(suggestion.actionInitial)}
                                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors cursor-pointer active:scale-95 w-full sm:w-auto ${
                                  alreadyCreated
                                    ? 'bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low'
                                    : 'bg-primary text-on-primary hover:bg-primary-hover'
                                }`}
                              >
                                <MaterialSymbol name={alreadyCreated ? 'add' : 'add_task'} size={16} />
                                <span>{alreadyCreated ? 'Criar outra' : 'Criar designação'}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Observação Breve da Pessoa (Conectada e persistente entre reuniões) */}
      {onUpdatePersonNotes && (
        <div className="space-y-1.5">
          <TextArea
            label={`Observações para ${person.fullName.split(' ')[0]} (opcional)`}
            helperText={
              progress.coordinationNotes && discussion?.notes === undefined
                ? `Observação salva${
                    progress.coordinationNotesUpdatedAt
                      ? ` (${formatBrazilianDate(progress.coordinationNotesUpdatedAt)})`
                      : ''
                  } — mantida entre reuniões. Edite abaixo se desejar atualizar.`
                : 'Fica salva para futuras reuniões de coordenação — evite dados pessoais confidenciais.'
            }
            rows={2}
            placeholder="Ex.: Prefere contato à noite; convidado para atividade de sábado..."
            value={
              discussion?.notes !== undefined
                ? discussion.notes
                : progress.coordinationNotes || ''
            }
            onChange={e =>
              onUpdatePersonNotes(person.id, person.fullName, category, e.target.value)
            }
          />
        </div>
      )}

      {/* Designações registradas na sessão para esta pessoa (com Editar e Excluir) */}
      {createdActions.length > 0 && (
        <div className="pt-2 border-t border-outline-variant/25 space-y-2">
          <span className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Designações registradas hoje ({createdActions.length}):
          </span>
          <div className="space-y-2">
            {createdActions.map((act, i) => (
              <div
                key={act.id || i}
                className="bg-surface p-3 rounded-xl border border-outline-variant/40 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="font-bold text-on-surface block">{act.what}</span>
                  <span className="text-on-surface-variant font-medium block">
                    {act.who} · Prazo: {act.when}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenCreateActionDialog(act)}
                    className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors cursor-pointer"
                    aria-label={`Editar designação ${act.what}`}
                    title="Editar designação"
                  >
                    <MaterialSymbol name="edit" size={18} />
                  </button>
                  {onDeleteAction && act.id && (
                    <button
                      type="button"
                      onClick={() => onDeleteAction(act.id!)}
                      className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-error-container hover:bg-error-container transition-colors cursor-pointer"
                      aria-label={`Remover designação ${act.what}`}
                      title="Remover designação"
                    >
                      <MaterialSymbol name="delete" size={18} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {onNextPerson && (
        <div className="flex justify-end pt-2 border-t border-outline-variant/20">
          <button
            type="button"
            onClick={onNextPerson}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant text-xs font-bold transition cursor-pointer active:scale-95 w-full sm:w-auto"
          >
            <span>{nextPersonName ? `Próximo: ${nextPersonName.split(' ')[0]}` : 'Próxima pessoa'}</span>
            <MaterialSymbol name="arrow_forward" size={16} />
          </button>
        </div>
      )}

      {onUpdateWardFriends && (
        <WardFriendsPickerDialog
          isOpen={isFriendsPickerOpen}
          onClose={() => setIsFriendsPickerOpen(false)}
          personId={person.id}
          personName={person.fullName}
          selectedFriends={(progress.wardFriends || []).filter(f => f && f.name && f.name.trim())}
          wardMembers={wardMembers}
          onSave={friends => onUpdateWardFriends(person.id, person.fullName, category, friends)}
        />
      )}
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import {
  AppDialog,
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  TextArea,
  toast,
} from '@/components/design-system';
import {
  buildGuidedMeetingWhatsAppSummary,
  type GuidedEligiblePerson,
} from '@/lib/services/missionary-guided-service';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { formatLocalDate } from '@/lib/attendance-utils';
import type {
  MissionaryCoordinationAction,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
} from '@/lib/types';
import type { ActionReviewUpdate } from './missionary-actions-review-section';

export interface MissionarySummarySectionProps {
  unitName: string;
  meetingDate: string;
  meetingTime?: string;
  participants: MissionaryMeetingParticipant[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  eligiblePeople?: GuidedEligiblePerson[];
  reviewedActions: Record<string, ActionReviewUpdate>;
  pendingActionsList: MissionaryCoordinationAction[];
  newActions: Array<
    Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  >;
  generalTopics: MissionaryGeneralTopics;
  notes: string;
  onChangeNotes: (notes: string) => void;
  onSaveDraft: () => void;
  onFinalizeMeeting: () => void;
  onJumpToStep?: (stepId: string, personId?: string) => void;
  onEditAction?: (action: Partial<MissionaryCoordinationAction>) => void;
  onDeleteAction?: (actionId: string) => void;
  onOpenCreateAction?: () => void;
  isSaving: boolean;
  isEditingFinalized?: boolean;
}

export function MissionarySummarySection({
  unitName,
  meetingDate,
  meetingTime,
  participants,
  discussions,
  eligiblePeople,
  reviewedActions,
  newActions,
  generalTopics,
  notes,
  onChangeNotes,
  onSaveDraft,
  onFinalizeMeeting,
  onJumpToStep,
  onEditAction,
  onDeleteAction,
  onOpenCreateAction,
  isSaving,
  isEditingFinalized = false,
}: MissionarySummarySectionProps) {
  const [isConfirmFinalizeOpen, setIsConfirmFinalizeOpen] = useState(false);

  const presentParticipants = participants.filter(p => p.present);
  const discussedList = Object.values(discussions);

  const completedReviewedCount = Object.values(reviewedActions).filter(
    a => a.status === 'completed'
  ).length;

  const inProgressOrContinuingCount = Object.values(reviewedActions).filter(
    a => a.status === 'in_progress' || a.outcome === 'needs_follow_up' || a.outcome === 'change_approach'
  ).length;

  const handleCopySummary = async () => {
    try {
      const text = buildGuidedMeetingWhatsAppSummary({
        unitName,
        date: meetingDate || formatLocalDate(new Date()),
        discussions: discussedList,
        eligiblePeople,
        newActions,
        generalTopics,
        generalNotes: notes,
      });
      const copied = await copyToClipboard(text);
      if (copied) {
        toast.success('Plano de ação copiado para o WhatsApp!');
      } else {
        toast.error('Não foi possível copiar automaticamente.');
      }
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <Card className="p-4 sm:p-6 border border-primary/30 bg-surface-container-lowest space-y-6 rounded-2xl shadow-xs">
      {/* Cabeçalho */}
      <div className="pb-2 border-b border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              7
            </span>
            <span>Resumo e Conclusão da Reunião</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Conferência final das decisões combinadas antes de concluir ou salvar como rascunho
          </p>
        </div>

        <SecondaryButton
          iconLeft="content_copy"
          onClick={handleCopySummary}
          className="w-full sm:w-auto min-h-[44px] justify-center text-xs font-bold shrink-0"
        >
          Copiar plano para WhatsApp
        </SecondaryButton>
      </div>

      {/* Cartões de Indicadores Rápidos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
          <span className="text-xs text-on-surface-variant block font-medium">Líderes Presentes</span>
          <span className="text-xl font-bold text-on-surface tabular-nums">
            {presentParticipants.length}
          </span>
          <span className="text-xs text-on-surface-variant block mt-0.5">de {participants.length} convidados</span>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
          <span className="text-xs text-on-surface-variant block font-medium">Pessoas Abordadas</span>
          <span className="text-xl font-bold text-primary tabular-nums">
            {discussedList.length}
          </span>
          <span className="text-xs text-on-surface-variant block mt-0.5">com apontamentos</span>
        </div>

        <div className="p-3 rounded-xl bg-success-container/60 border border-success-border">
          <span className="text-xs text-on-success-container block font-semibold">Ações Concluídas</span>
          <span className="text-xl font-bold text-on-success-container tabular-nums">
            {completedReviewedCount}
          </span>
          <span className="text-xs text-on-success-container block mt-0.5">{inProgressOrContinuingCount} continuam</span>
        </div>

        <div className="p-3 rounded-xl bg-primary-container/60 border border-primary/25">
          <span className="text-xs text-on-primary-container block font-semibold">Novas Designações</span>
          <span className="text-xl font-bold text-on-primary-container tabular-nums">
            {newActions.length}
          </span>
          <span className="text-xs text-on-primary-container block mt-0.5">planejadas hoje</span>
        </div>
      </div>

      {/* Detalhes Estruturados com Atalhos para Correção Rápida */}
      <div className="space-y-4 text-xs sm:text-sm">
        {/* 1. Participantes Presentes */}
        <div className="p-3.5 rounded-xl bg-surface-container-low/50 border border-outline-variant/30 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <span className="font-bold text-on-surface uppercase tracking-wider text-xs">
              1. Participantes presentes ({presentParticipants.length}):
            </span>
            {onJumpToStep && (
              <button
                type="button"
                onClick={() => onJumpToStep('info')}
                className="inline-flex items-center min-h-[44px] px-2 -mx-2 text-xs text-primary hover:underline font-bold cursor-pointer w-fit"
              >
                Ajustar presença
              </button>
            )}
          </div>
          {presentParticipants.length > 0 ? (
            <p className="text-on-surface-variant leading-relaxed">
              {presentParticipants.map(p => `${p.name} (${p.callingTitle || 'Líder'})`).join(', ')}
            </p>
          ) : (
            <p className="text-on-surface-variant italic">Nenhum participante marcado como presente.</p>
          )}
        </div>

        {/* 2. Pessoas Abordadas */}
        <div className="p-3.5 rounded-xl bg-surface-container-low/50 border border-outline-variant/30 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-on-surface uppercase tracking-wider text-xs">
              2. Pessoas acompanhadas hoje ({discussedList.length}):
            </span>
          </div>
          {discussedList.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {discussedList.map(d => {
                const targetStep =
                  d.category === 'amigo' ? 'friends' : d.category === 'novo_membro' ? 'converts' : 'returning';

                return (
                  <button
                    key={d.personId}
                    type="button"
                    onClick={() => onJumpToStep && onJumpToStep(targetStep, d.personId)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-surface border border-outline-variant text-on-surface hover:border-primary transition cursor-pointer select-none"
                    title="Toque para abrir a ficha desta pessoa"
                  >
                    <span>{d.personName}</span>
                    <span className="text-primary font-bold">
                      · {d.category === 'amigo' ? 'Amigo' : d.category === 'novo_membro' ? 'Recém-batizado' : 'Apoio'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-on-surface-variant italic">Nenhuma pessoa específica recebeu apontamentos hoje.</p>
          )}
        </div>

        {/* 3. Novas Designações Planejadas (com Editar/Excluir) */}
        <div className="p-3.5 rounded-xl bg-surface-container-low/50 border border-outline-variant/30 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-on-surface uppercase tracking-wider text-xs">
              3. Novas designações combinadas ({newActions.length}):
            </span>
            {onOpenCreateAction && (
              <button
                type="button"
                onClick={onOpenCreateAction}
                className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold hover:bg-primary-container/80 transition cursor-pointer"
              >
                <MaterialSymbol name="add" size={16} />
                <span>Nova designação</span>
              </button>
            )}
          </div>
          {newActions.length > 0 ? (
            <div className="space-y-2">
              {newActions.map((act, idx) => (
                <div
                  key={act.id || idx}
                  className="p-3 rounded-xl bg-surface border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <span className="font-bold text-on-surface block">
                      {act.what}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-on-surface-variant font-medium">
                      <span className="text-on-surface font-semibold">{act.who}</span>
                      <span>Prazo: {act.when}</span>
                      {act.relatedPersonName && (
                        <span className="text-primary font-semibold">
                          Pessoa: {act.relatedPersonName}
                        </span>
                      )}
                    </div>
                  </div>
                  {(onEditAction || onDeleteAction) && (
                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      {onEditAction && (
                        <button
                          type="button"
                          onClick={() => onEditAction(act)}
                          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition cursor-pointer"
                          aria-label={`Editar designação ${act.what}`}
                          title="Editar designação"
                        >
                          <MaterialSymbol name="edit" size={18} />
                        </button>
                      )}
                      {onDeleteAction && act.id && (
                        <button
                          type="button"
                          onClick={() => onDeleteAction(act.id!)}
                          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-error-container hover:bg-error-container transition cursor-pointer"
                          aria-label={`Remover designação ${act.what}`}
                          title="Remover designação"
                        >
                          <MaterialSymbol name="delete" size={18} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-on-surface-variant italic">Nenhuma nova ação registrada nesta reunião.</p>
          )}
        </div>

        {/* 4. Encaminhamentos para Conselho da Ala ou Estaca */}
        {(generalTopics.wardCouncilMatters === 'sim' || generalTopics.stakeSupportNeeded === 'sim') && (
          <div className="p-3.5 rounded-xl bg-primary-container text-on-primary-container border border-primary/25 space-y-2">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
              <MaterialSymbol name="campaign" size={18} />
              <span>Encaminhamentos Identificados</span>
            </div>
            {generalTopics.wardCouncilMatters === 'sim' && (
              <p className="text-xs leading-relaxed">
                <strong className="font-semibold">Para o Conselho da Ala:</strong> {generalTopics.wardCouncilMattersDetail || 'Pauta administrativa a apresentar.'}
              </p>
            )}
            {generalTopics.stakeSupportNeeded === 'sim' && (
              <p className="text-xs leading-relaxed">
                <strong className="font-semibold">Apoio da Estaca:</strong> {generalTopics.stakeSupportNeededDetail || 'Necessidade de orientação ou treinamento.'}
              </p>
            )}
          </div>
        )}

        {/* 5. Anotações Gerais Opcionais */}
        <div className="space-y-2 pt-2 border-t border-outline-variant/20">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="font-bold text-on-surface text-xs uppercase tracking-wider block">
              Anotações gerais da reunião (opcional)
            </span>
            <StatusChip
              size="sm"
              variant="warning"
              icon="lock"
              label="Não inserir dados pessoais confidenciais"
            />
          </div>
          <TextArea
            rows={3}
            placeholder="Anotações gerais, pautas administrativas ou impressões do Espírito para o trabalho missionário da unidade..."
            value={notes}
            onChange={e => onChangeNotes(e.target.value)}
          />
        </div>
      </div>

      {/* Botões Principais de Conclusão */}
      <div className="pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-on-surface-variant text-center sm:text-left">
          As ações pendentes e continuadas serão preservadas para a próxima coordenação.
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
          {!isEditingFinalized && (
            <SecondaryButton
              onClick={onSaveDraft}
              disabled={isSaving}
              className="w-full sm:w-auto min-h-[44px] justify-center text-xs sm:text-sm font-semibold"
            >
              Salvar como rascunho
            </SecondaryButton>
          )}
          <PrimaryButton
            onClick={() => setIsConfirmFinalizeOpen(true)}
            disabled={isSaving}
            iconLeft="check_circle"
            className="w-full sm:w-auto min-h-[44px] justify-center text-xs sm:text-sm font-bold shadow-xs active:scale-95"
          >
            {isSaving
              ? 'Salvando...'
              : isEditingFinalized
                ? 'Salvar alterações'
                : 'Finalizar reunião'}
          </PrimaryButton>
        </div>
      </div>

      {/* Modal de Confirmação Segura ao Finalizar Reunião */}
      <AppDialog
        isOpen={isConfirmFinalizeOpen}
        onClose={() => setIsConfirmFinalizeOpen(false)}
        title="Finalizar Reunião de Coordenação?"
        className="max-w-md"
      >
        <div className="space-y-3.5 text-xs sm:text-sm pt-1">
          <p className="text-on-surface leading-relaxed">
            Ao finalizar a reunião:
          </p>
          <ul className="list-disc list-inside space-y-1 text-on-surface-variant text-xs">
            <li>O status desta semana será registrado como <strong>concluído</strong> no calendário da Estaca.</li>
            <li>As novas designações ({newActions.length}) serão adicionadas ao plano ativo.</li>
            <li>As ações pendentes e continuadas ficarão salvas para a próxima reunião.</li>
          </ul>

          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-3 border-t border-outline-variant/20">
            <SecondaryButton
              onClick={() => setIsConfirmFinalizeOpen(false)}
              className="w-full sm:w-auto text-xs min-h-[44px] justify-center"
            >
              Voltar e revisar
            </SecondaryButton>
            <PrimaryButton
              onClick={() => {
                setIsConfirmFinalizeOpen(false);
                onFinalizeMeeting();
              }}
              iconLeft="check"
              className="w-full sm:w-auto text-xs sm:text-sm font-bold min-h-[44px] justify-center shadow-xs"
            >
              Confirmar e Finalizar
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>
    </Card>
  );
}

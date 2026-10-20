'use client';

import React from 'react';
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  TextArea,
} from '@/components/design-system';
import type {
  MissionaryCoordinationAction,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
} from '@/lib/types';
import type { ActionReviewUpdate } from './missionary-actions-review-section';

export interface MissionarySummarySectionProps {
  participants: MissionaryMeetingParticipant[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  reviewedActions: Record<string, ActionReviewUpdate>;
  pendingActionsList: MissionaryCoordinationAction[];
  newActions: Array<Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'>>;
  generalTopics: MissionaryGeneralTopics;
  notes: string;
  onChangeNotes: (notes: string) => void;
  onSaveDraft: () => void;
  onFinalizeMeeting: () => void;
  isSaving: boolean;
}

export function MissionarySummarySection({
  participants,
  discussions,
  reviewedActions,
  pendingActionsList,
  newActions,
  generalTopics,
  notes,
  onChangeNotes,
  onSaveDraft,
  onFinalizeMeeting,
  isSaving,
}: MissionarySummarySectionProps) {
  const presentParticipants = participants.filter(p => p.present);
  const discussedList = Object.values(discussions);

  const completedReviewedCount = Object.values(reviewedActions).filter(
    a => a.status === 'completed'
  ).length;

  return (
    <Card className="p-4 sm:p-6 border border-management/30 bg-surface-container-lowest space-y-6 rounded-2xl shadow-xs">
      <div className="pb-2 border-b border-outline-variant/20">
        <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
            7
          </span>
          <span>Resumo das Designações e Conclusão</span>
        </h2>
        <p className="text-xs sm:text-sm text-on-surface-variant">
          Visão consolidada da reunião antes de finalizar ou salvar como rascunho
        </p>
      </div>

      {/* Painel de Estatísticas Resumidas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
          <span className="text-[11px] text-on-surface-variant block font-medium">Líderes Presentes</span>
          <span className="text-xl font-bold text-on-surface">
            {presentParticipants.length}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
          <span className="text-[11px] text-on-surface-variant block font-medium">Pessoas Abordadas</span>
          <span className="text-xl font-bold text-management">
            {discussedList.length}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
          <span className="text-[11px] text-on-surface-variant block font-medium">Ações Revisadas</span>
          <span className="text-xl font-bold text-emerald-600">
            {completedReviewedCount} concluída(s)
          </span>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
          <span className="text-[11px] text-on-surface-variant block font-medium">Novas Ações</span>
          <span className="text-xl font-bold text-primary">
            {newActions.length} criada(s)
          </span>
        </div>
      </div>

      {/* Detalhes do Resumo */}
      <div className="space-y-4 text-xs sm:text-sm">
        {/* 1. Participantes Presentes */}
        <div className="space-y-1">
          <span className="font-bold text-on-surface uppercase tracking-wider text-xs block">
            Participantes presentes:
          </span>
          {presentParticipants.length > 0 ? (
            <p className="text-on-surface-variant">
              {presentParticipants.map(p => `${p.name} (${p.callingTitle || 'Líder'})`).join(', ')}
            </p>
          ) : (
            <p className="text-on-surface-variant italic">Nenhum participante marcado como presente.</p>
          )}
        </div>

        {/* 2. Pessoas Abordadas */}
        <div className="space-y-1">
          <span className="font-bold text-on-surface uppercase tracking-wider text-xs block">
            Pessoas acompanhadas hoje ({discussedList.length}):
          </span>
          {discussedList.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {discussedList.map(d => (
                <span
                  key={d.personId}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-container border border-outline-variant/30 text-on-surface"
                >
                  {d.personName} ·{' '}
                  <span className="text-primary font-bold">
                    {d.category === 'amigo' ? 'Amigo' : d.category === 'novo_membro' ? 'Recém-batizado' : 'Apoio'}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-on-surface-variant italic">Nenhuma pessoa específica recebeu apontamentos hoje.</p>
          )}
        </div>

        {/* 3. Novas Ações Planejadas */}
        <div className="space-y-2">
          <span className="font-bold text-on-surface uppercase tracking-wider text-xs block">
            Novas designações planejadas ({newActions.length}):
          </span>
          {newActions.length > 0 ? (
            <div className="space-y-1.5">
              {newActions.map((act, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <span className="font-bold text-on-surface block sm:inline">
                      {act.what}
                    </span>
                    {act.relatedPersonName && (
                      <span className="text-primary font-semibold sm:ml-2">
                        [Pessoa: {act.relatedPersonName}]
                      </span>
                    )}
                  </div>
                  <div className="text-on-surface-variant font-medium shrink-0">
                    <span className="text-on-surface font-semibold">{act.who}</span> · Prazo: {act.when}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-on-surface-variant italic">Nenhuma nova ação adicionada nesta reunião.</p>
          )}
        </div>

        {/* 4. Encaminhamentos para Conselho da Ala ou Estaca */}
        {(generalTopics.wardCouncilMatters === 'sim' || generalTopics.stakeSupportNeeded === 'sim') && (
          <div className="p-3 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider">
              <MaterialSymbol name="campaign" size={17} />
              <span>Encaminhamentos Identificados</span>
            </div>
            {generalTopics.wardCouncilMatters === 'sim' && (
              <p className="text-xs">
                <strong>Para o Conselho da Ala:</strong> {generalTopics.wardCouncilMattersDetail || 'Pauta a apresentar.'}
              </p>
            )}
            {generalTopics.stakeSupportNeeded === 'sim' && (
              <p className="text-xs">
                <strong>Apoio da Estaca:</strong> {generalTopics.stakeSupportNeededDetail || 'Necessidade de orientação/treinamento.'}
              </p>
            )}
          </div>
        )}

        {/* 5. Campo Opcional de Anotações Gerais */}
        <div className="space-y-1.5 pt-2 border-t border-outline-variant/20">
          <div className="flex items-center justify-between">
            <label className="font-bold text-on-surface text-xs uppercase tracking-wider block">
              Anotações Gerais da Reunião (opcional)
            </label>
            <span className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
              <MaterialSymbol name="lock" size={13} />
              Não inserir dados pessoais confidenciais
            </span>
          </div>
          <TextArea
            rows={3}
            placeholder="Anotações gerais, pautas administrativas ou impressões do Espírito para o trabalho missionário da unidade..."
            value={notes}
            onChange={e => onChangeNotes(e.target.value)}
          />
        </div>
      </div>

      {/* Botões de Ação do Rodapé */}
      <div className="pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-on-surface-variant text-center sm:text-left">
          As ações pendentes continuarão salvas para a próxima coordenação.
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          <SecondaryButton
            onClick={onSaveDraft}
            disabled={isSaving}
            className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm font-semibold"
          >
            Salvar como rascunho
          </SecondaryButton>
          <PrimaryButton
            onClick={onFinalizeMeeting}
            disabled={isSaving}
            className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm font-bold shadow-xs"
          >
            {isSaving ? 'Salvando...' : 'Finalizar reunião'}
          </PrimaryButton>
        </div>
      </div>
    </Card>
  );
}

'use client';

import React from 'react';
import { Card, Input, MaterialSymbol } from '@/components/design-system';
import type { MissionaryCoordinationAction, MissionaryGeneralTopics } from '@/lib/types';

export interface MissionaryGeneralTopicsSectionProps {
  topics: MissionaryGeneralTopics;
  onChangeTopics: (topics: MissionaryGeneralTopics) => void;
  onOpenCreateActionDialog?: (initial?: Partial<MissionaryCoordinationAction> & { topicKey?: string }) => void;
}

export function MissionaryGeneralTopicsSection({
  topics,
  onChangeTopics,
  onOpenCreateActionDialog,
}: MissionaryGeneralTopicsSectionProps) {
  const updateField = (field: keyof MissionaryGeneralTopics, value: any) => {
    onChangeTopics({
      ...topics,
      [field]: value,
    });
  };

  const topicList: Array<{
    id: string;
    number: number;
    title: string;
    question: string;
    field: keyof MissionaryGeneralTopics;
    detailField?: keyof MissionaryGeneralTopics;
    detailPlaceholder?: string;
    hasNA?: boolean;
    actionPrompt?: {
      label: string;
      defaultWhat: string;
      defaultWho: string;
      topicKey: string;
    };
  }> = [
    {
      id: 'visiting',
      number: 1,
      title: 'Visitação e Convites (Convidar)',
      question: 'Existem oportunidades de convidar amigos e famílias para reuniões, lares ou atividades?',
      field: 'visitingOpportunities',
      detailField: 'visitingOpportunitiesDetail',
      detailPlaceholder: 'Famílias, vizinhos ou lares a visitar...',
      actionPrompt: {
        label: 'Planejar visita missionária conjunta',
        defaultWhat: 'Visita missionária conjunta na semana',
        defaultWho: 'Líder de Missão da Ala',
        topicKey: 'visitas',
      },
    },
    {
      id: 'youth',
      number: 2,
      title: 'Participação dos Jovens (Rapazes e Moças)',
      question: 'Existem oportunidades para envolver os jovens em amar, compartilhar e convidar?',
      field: 'youthInvolvement',
      detailField: 'youthInvolvementDetail',
      detailPlaceholder: 'Atividade ou ação de apoio com os jovens...',
      actionPrompt: {
        label: 'Planejar ação com os jovens',
        defaultWhat: 'Envolvimento dos jovens em ação missionária',
        defaultWho: 'Liderança dos Rapazes e Moças / Líder de Missão',
        topicKey: 'jovens',
      },
    },
    {
      id: 'wardCouncil',
      number: 3,
      title: 'Conselho da Ala',
      question: 'Existe algum assunto missionário que precisa ser encaminhado ao Conselho da Ala?',
      field: 'wardCouncilMatters',
      detailField: 'wardCouncilMattersDetail',
      detailPlaceholder: 'Pauta para apresentar no Conselho da Ala...',
      actionPrompt: {
        label: 'Encaminhar pauta para o Conselho da Ala',
        defaultWhat: 'Pauta missionária para o Conselho da Ala',
        defaultWho: 'Líder de Missão da Ala',
        topicKey: 'conselho_ala',
      },
    },
    {
      id: 'stakeSupport',
      number: 4,
      title: 'Apoio da Estaca',
      question: 'A unidade precisa de treinamento, instrução ou apoio da liderança da Estaca?',
      field: 'stakeSupportNeeded',
      detailField: 'stakeSupportNeededDetail',
      detailPlaceholder: 'Descreva a necessidade de apoio ou treinamento...',
      actionPrompt: {
        label: 'Solicitar apoio ao Sumo Conselheiro',
        defaultWhat: 'Solicitar apoio ao sumo conselheiro responsável',
        defaultWho: 'Sumo Conselheiro designado',
        topicKey: 'estaca',
      },
    },
  ];

  return (
    <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-6 rounded-2xl shadow-xs">
      {/* Cabeçalho */}
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              6
            </span>
            <span>Amar, Compartilhar, Convidar e Alinhamentos</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Esforços naturais de encontrar pessoas, envolvimento dos jovens, conselho da ala e apoio da estaca
          </p>
        </div>
      </div>

      <div className="space-y-3.5">
        {topicList.map(item => {
          const val = topics[item.field] as string | undefined;

          return (
            <div
              key={item.id}
              className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low/40 space-y-3 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <span className="text-xs font-bold text-primary uppercase tracking-wider block">
                    {item.number}. {item.title}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-on-surface leading-snug block">
                    {item.question}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 sm:pt-0" role="group" aria-label={item.title}>
                  {['sim', 'nao', ...(item.hasNA ? ['nao_se_aplica'] : [])].map(choice => {
                    const isSel = val === choice;
                    const choiceLabel =
                      choice === 'sim'
                        ? 'Sim'
                        : choice === 'nao'
                        ? 'Não'
                        : 'Não se aplica';

                    const selectedStyle =
                      choice === 'sim'
                        ? 'bg-primary text-on-primary border-primary shadow-2xs'
                        : 'bg-neutral-container text-on-neutral-container border-outline font-bold';

                    return (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={isSel}
                        onClick={() => updateField(item.field, isSel ? undefined : choice)}
                        className={`inline-flex items-center gap-1 text-xs px-3.5 py-2 min-h-[44px] rounded-xl border font-bold transition cursor-pointer select-none active:scale-95 ${
                          isSel
                            ? selectedStyle
                            : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                        }`}
                      >
                        {isSel && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                        <span>{choiceLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detalhe e Sugestão Contextual quando Sim */}
              {val === 'sim' && (
                <div className="pt-2.5 space-y-2.5 border-t border-outline-variant/20">
                  {item.detailField && (
                    <Input
                      placeholder={item.detailPlaceholder || 'Detalhes breves...'}
                      value={(topics[item.detailField] as string) || ''}
                      onChange={e => updateField(item.detailField!, e.target.value)}
                      className="text-xs sm:text-sm"
                    />
                  )}

                  {item.actionPrompt && onOpenCreateActionDialog && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs text-on-surface-variant font-medium">
                        Deseja registrar uma designação prática para este assunto?
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCreateActionDialog({
                            topicKey: item.actionPrompt?.topicKey,
                            what: item.actionPrompt?.defaultWhat,
                            who: item.actionPrompt?.defaultWho,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary text-xs font-bold shadow-2xs hover:bg-primary-hover transition cursor-pointer shrink-0 active:scale-95 w-full sm:w-auto"
                      >
                        <MaterialSymbol name="add_task" size={16} />
                        <span>{item.actionPrompt.label}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Iniciativa local dos 5 nomes para visitação (prática local opcional) */}
        <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low/40 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <span className="text-xs font-bold text-primary uppercase tracking-wider block">
                Prática Local Opcional
              </span>
              <span className="text-xs sm:text-sm font-semibold text-on-surface block">
                Iniciativa local dos 5 nomes para visitação
              </span>
              <span className="text-xs text-on-surface-variant">
                Utilizada conforme a realidade da unidade
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 sm:pt-0" role="group" aria-label="Status da iniciativa local dos 5 nomes">
              {[
                { key: 'em_andamento', label: 'Em andamento' },
                { key: 'pausada', label: 'Pausada' },
                { key: 'nao_utilizada', label: 'Não utilizada' },
              ].map(item => {
                const isSel = (topics.fiveNamesInitiative || 'nao_utilizada') === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => updateField('fiveNamesInitiative', item.key)}
                    className={`inline-flex items-center gap-1 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-bold transition cursor-pointer select-none active:scale-95 ${
                      isSel
                        ? 'bg-primary text-on-primary border-primary shadow-2xs'
                        : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                    }`}
                  >
                    {isSel && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

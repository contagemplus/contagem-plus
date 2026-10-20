'use client';

import React from 'react';
import { Card, Input, MaterialSymbol } from '@/components/design-system';
import type { MissionaryGeneralTopics } from '@/lib/types';

export interface MissionaryGeneralTopicsSectionProps {
  topics: MissionaryGeneralTopics;
  onChangeTopics: (topics: MissionaryGeneralTopics) => void;
}

export function MissionaryGeneralTopicsSection({
  topics,
  onChangeTopics,
}: MissionaryGeneralTopicsSectionProps) {
  const updateField = (field: keyof MissionaryGeneralTopics, value: any) => {
    onChangeTopics({
      ...topics,
      [field]: value,
    });
  };

  const questions: Array<{
    id: string;
    label: string;
    field: keyof MissionaryGeneralTopics;
    detailField?: keyof MissionaryGeneralTopics;
    detailPlaceholder?: string;
    hasNA?: boolean;
  }> = [
    {
      id: 'progressReport',
      label: 'O Relatório de Progresso no Caminho do Convênio foi consultado ou atualizado no aplicativo oficial?',
      field: 'progressReportUpdated',
      hasNA: true,
    },
    {
      id: 'referrals',
      label: 'Houve novas indicações de pessoas para os missionários ensinarem?',
      field: 'newReferrals',
      detailField: 'newReferralsDetail',
      detailPlaceholder: 'Quem indicou ou quem são as pessoas...',
    },
    {
      id: 'convertReferral',
      label: 'Algum membro recentemente batizado compartilhou oportunidade missionária?',
      field: 'convertReferral',
      detailField: 'convertReferralDetail',
      detailPlaceholder: 'Qual membro e oportunidade...',
    },
    {
      id: 'visiting',
      label: 'Existem oportunidades de visitação ou contato conjunto nesta semana?',
      field: 'visitingOpportunities',
      detailField: 'visitingOpportunitiesDetail',
      detailPlaceholder: 'Dias e lares a visitar...',
    },
    {
      id: 'youth',
      label: 'Houve participação ou oportunidades de envolvimento dos jovens da ala?',
      field: 'youthInvolvement',
      detailField: 'youthInvolvementDetail',
      detailPlaceholder: 'Ação com os jovens...',
    },
    {
      id: 'wardCouncil',
      label: 'Existem assuntos que precisam ser encaminhados ao Conselho da Ala?',
      field: 'wardCouncilMatters',
      detailField: 'wardCouncilMattersDetail',
      detailPlaceholder: 'Pauta para o Conselho da Ala...',
    },
    {
      id: 'stakeSupport',
      label: 'Alguma orientação, treinamento ou apoio da Estaca é necessário?',
      field: 'stakeSupportNeeded',
      detailField: 'stakeSupportNeededDetail',
      detailPlaceholder: 'Descreva a necessidade de apoio da liderança da Estaca...',
    },
  ];

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-6 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              6
            </span>
            <span>Outros Assuntos Missionários</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Pautas gerais, envolvimento dos jovens, conselho da ala e alinhamento com a estaca
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {questions.map(q => {
          const val = topics[q.field] as string | undefined;

          return (
            <div
              key={q.id}
              className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/20 bg-surface-container-low/40 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-on-surface leading-snug">
                  {q.label}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  {['sim', 'nao', ...(q.hasNA ? ['nao_se_aplica'] : [])].map(choice => {
                    const isSel = val === choice;
                    const choiceLabel =
                      choice === 'sim'
                        ? 'Sim'
                        : choice === 'nao'
                        ? 'Não'
                        : 'Não se aplica';

                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => updateField(q.field, choice)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-bold transition cursor-pointer select-none active:scale-95 ${
                          isSel
                            ? choice === 'sim'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                              : choice === 'nao'
                              ? 'bg-primary text-white border-primary shadow-2xs'
                              : 'bg-surface-container-high text-on-surface border-outline-variant'
                            : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                        }`}
                      >
                        {isSel && '✓ '}
                        {choiceLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campo adicional exibido progressivamente apenas se marcado Sim */}
              {val === 'sim' && q.detailField && (
                <div className="pt-1 animate-in fade-in duration-150">
                  <Input
                    placeholder={q.detailPlaceholder || 'Detalhes breves...'}
                    value={(topics[q.detailField] as string) || ''}
                    onChange={e => updateField(q.detailField!, e.target.value)}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Iniciativa local dos 5 nomes para visitação */}
        <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/20 bg-surface-container-low/40 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs sm:text-sm font-semibold text-on-surface block">
                Iniciativa local dos 5 nomes para visitação
              </span>
              <span className="text-[11px] text-on-surface-variant">
                Utilizada conforme a realidade da unidade (iniciativa local opcional)
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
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
                    onClick={() => updateField('fiveNamesInitiative', item.key)}
                    className={`text-xs px-2.5 py-1.5 rounded-lg border font-bold transition cursor-pointer select-none active:scale-95 ${
                      isSel
                        ? 'bg-management text-white border-management shadow-2xs'
                        : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                    }`}
                  >
                    {isSel && '✓ '}
                    {item.label}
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

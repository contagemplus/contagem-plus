'use client';

import React, { useState } from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { GuidedEligiblePerson } from '@/lib/services/missionary-guided-service';
import type { MissionaryCoordinationAction, MissionaryPersonDiscussion } from '@/lib/types';

export interface MissionaryRecentConvertsSectionProps {
  recentConverts: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  onUpdateDiscussion: (personId: string, personName: string, category: 'novo_membro', questionKey: string, answerValue: string) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction>) => void;
  createdActionsForPerson: Record<string, MissionaryCoordinationAction[]>;
}

export function MissionaryRecentConvertsSection({
  recentConverts,
  discussions,
  onUpdateDiscussion,
  onOpenCreateActionDialog,
  createdActionsForPerson,
}: MissionaryRecentConvertsSectionProps) {
  const [selectedConvertId, setSelectedConvertId] = useState<string | null>(null);

  const toggleSelectConvert = (id: string) => {
    setSelectedConvertId(prev => (prev === id ? null : id));
  };

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-5 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              4
            </span>
            <span>Membros Recentemente Batizados ({recentConverts.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Acompanhamento de novos membros (Manual Geral cap. 23 e Pregar Meu Evangelho cap. 13)
          </p>
        </div>
      </div>

      {recentConverts.length > 0 ? (
        <div className="space-y-3">
          {recentConverts.map(convert => {
            const isExpanded = selectedConvertId === convert.id;
            const currentDiscussion = discussions[convert.id];
            const hasDiscussed = Boolean(currentDiscussion);
            const actions = createdActionsForPerson[convert.id] || [];

            // Regra contextual para Sacerdócio Aarônico: apenas homens e sem prévia ordenação confirmada
            const isMaleEligibleForAaronic = convert.gender === 'M';

            return (
              <div
                key={convert.id}
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isExpanded
                    ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/60 shadow-xs'
                    : 'border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant/60'
                }`}
              >
                {/* Linha do Membro (Clicável para expandir) */}
                <div
                  onClick={() => toggleSelectConvert(convert.id)}
                  className="p-3.5 sm:p-4 cursor-pointer flex items-center justify-between gap-3 select-none hover:bg-surface-container-low/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                      <MaterialSymbol name="water_drop" size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                          {convert.fullName}
                        </span>
                        {hasDiscussed && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white shadow-2xs">
                            <MaterialSymbol name="check" size={12} />
                            Discutido
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-on-surface-variant mt-0.5">
                        <span className="font-semibold text-primary">
                          {convert.durationText || 'Recém-batizado'}
                        </span>
                        {convert.baptismDate && (
                          <span>Batismo: {convert.baptismDate}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <MaterialSymbol
                      name={isExpanded ? 'expand_less' : 'expand_more'}
                      size={22}
                      className="text-on-surface-variant transition-transform"
                    />
                  </div>
                </div>

                {/* Conteúdo Expandido Inline */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 pt-0 border-t border-outline-variant/15 space-y-4 text-xs sm:text-sm animate-in fade-in duration-150">
                    <div className="flex items-center justify-between gap-2 pt-3">
                      <span className="font-bold text-xs uppercase tracking-wider text-management">
                        Pontos de Acompanhamento (PME Cap. 13)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCreateActionDialog({
                            what: `Acompanhamento com ${convert.fullName}`,
                            relatedPersonId: convert.id,
                            relatedPersonName: convert.fullName,
                            relatedCategory: 'novo_membro',
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-management text-white hover:bg-management/90 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                      >
                        <MaterialSymbol name="add_task" size={15} />
                        <span>+ Criar ação para {convert.fullName.split(' ')[0]}</span>
                      </button>
                    </div>

                    {/* Perguntas Contextuais */}
                    <div className="space-y-3.5">
                      {/* 1. Frequência e Acolhimento */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          1. Frequência e acolhimento nas reuniões:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Assíduo na Sacramental', 'Frequência ocasional', 'Precisa de apoio/transporte', 'Ausente nas últimas semanas'].map(opt => {
                            const isSel = currentDiscussion?.answers['frequencia'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'frequencia', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Amizades na Igreja */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          2. Amizades e integração com os membros:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Bem integrado e com amigos', 'Fazendo amizades', 'Precisa de acolhimento da organização'].map(opt => {
                            const isSel = currentDiscussion?.answers['amizades'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'amizades', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 3. Ministradores */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          3. Designação e contato dos ministradores:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Ministradores ativos em contato', 'Designados mas sem contato recente', 'Aguardando designação pelo Quórum/Sociedade'].map(opt => {
                            const isSel = currentDiscussion?.answers['ministradores'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'ministradores', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4. Recomendação para o Templo */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          4. Entrevista para recomendação do templo (batismo vicário):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Recomendação ativa emitida', 'Entrevista agendada com bispado', 'Pendente alinhar com o bispado'].map(opt => {
                            const isSel = currentDiscussion?.answers['templo'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'templo', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 5. Sacerdócio Aarônico (Apenas homens) */}
                      {isMaleEligibleForAaronic && (
                        <div className="space-y-1.5 p-2.5 rounded-xl bg-surface-container border border-outline-variant/20">
                          <span className="font-semibold text-on-surface block text-xs">
                            5. Sacerdócio Aarônico (Conferição e ordenação):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {['Ordenado ao Sacerdócio', 'Entrevista com bispado agendada', 'Pendente entrevista com bispado', 'Não se aplica'].map(opt => {
                              const isSel = currentDiscussion?.answers['sacerdocio'] === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'sacerdocio', opt)}
                                  className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                    isSel
                                      ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                      : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                  }`}
                                >
                                  {isSel && '✓ '}
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 6. Lições Missionárias pós-batismo */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          6. Ensino das lições missionárias pós-batismo:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Lições concluídas', 'Em andamento com os missionários', 'Pausadas no momento', 'Coordenar com os missionários'].map(opt => {
                            const isSel = currentDiscussion?.answers['licoes_pos_batismo'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'licoes_pos_batismo', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 7. Chamados e Oportunidades de Serviço */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          7. Chamados e oportunidades de servir:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Chamado ativo e atuando', 'Oportunidade pontual atribuída', 'Sem chamado / Sugerir ao bispado'].map(opt => {
                            const isSel = currentDiscussion?.answers['chamados'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'chamados', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 8. Templo e História da Família */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          8. Templo e História da Família:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Conta FamilySearch ativa e árvore iniciada', 'Visita ao templo / batistério agendada', 'Pendente auxílio com consultor'].map(opt => {
                            const isSel = currentDiscussion?.answers['historia_familia'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(convert.id, convert.fullName, 'novo_membro', 'historia_familia', opt)}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer select-none active:scale-95 ${
                                  isSel
                                    ? 'bg-primary text-white border-primary shadow-2xs font-bold'
                                    : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant/30'
                                }`}
                              >
                                {isSel && '✓ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Ações combinadas hoje para este recém-batizado */}
                    {actions.length > 0 && (
                      <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                        <span className="text-xs font-bold text-on-surface block uppercase tracking-wider">
                          Ações combinadas hoje para {convert.fullName}:
                        </span>
                        <div className="space-y-1.5">
                          {actions.map((act, i) => (
                            <div
                              key={i}
                              className="bg-surface-container-lowest p-2.5 rounded-xl border border-outline-variant/20 flex items-center justify-between text-xs"
                            >
                              <span className="font-semibold text-on-surface">{act.what}</span>
                              <span className="text-on-surface-variant font-medium">
                                {act.who} · {act.when}
                              </span>
                            </div>
                          ))}
                        </div>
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
          <MaterialSymbol name="water_drop" size={32} className="text-on-surface-variant/40 mx-auto" />
          <p className="text-sm font-bold text-on-surface">Nenhum membro recém-batizado nos últimos 12 meses</p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Membros batizados há menos de 1 ano são listados automaticamente com base na data de batismo.
          </p>
        </div>
      )}
    </Card>
  );
}

'use client';

import React, { useState } from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { GuidedEligiblePerson } from '@/lib/services/missionary-guided-service';
import type { MissionaryCoordinationAction, MissionaryPersonDiscussion } from '@/lib/types';

export interface MissionaryReturningMembersSectionProps {
  returningMembers: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  onUpdateDiscussion: (personId: string, personName: string, category: 'retornando', questionKey: string, answerValue: string) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction>) => void;
  createdActionsForPerson: Record<string, MissionaryCoordinationAction[]>;
}

export function MissionaryReturningMembersSection({
  returningMembers,
  discussions,
  onUpdateDiscussion,
  onOpenCreateActionDialog,
  createdActionsForPerson,
}: MissionaryReturningMembersSectionProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const toggleSelectMember = (id: string) => {
    setSelectedMemberId(prev => (prev === id ? null : id));
  };

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-5 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              5
            </span>
            <span>Membros que Estão Retornando ou Precisam de Acompanhamento ({returningMembers.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Acolhimento respeitoso, apoio da ministração e convites sinceros
          </p>
        </div>
      </div>

      {returningMembers.length > 0 ? (
        <div className="space-y-3">
          {returningMembers.map(member => {
            const isExpanded = selectedMemberId === member.id;
            const currentDiscussion = discussions[member.id];
            const hasDiscussed = Boolean(currentDiscussion);
            const actions = createdActionsForPerson[member.id] || [];

            return (
              <div
                key={member.id}
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isExpanded
                    ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/60 shadow-xs'
                    : 'border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant/60'
                }`}
              >
                {/* Linha do Membro (Clicável) */}
                <div
                  onClick={() => toggleSelectMember(member.id)}
                  className="p-3.5 sm:p-4 cursor-pointer flex items-center justify-between gap-3 select-none hover:bg-surface-container-low/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400 flex items-center justify-center font-bold text-sm shrink-0">
                      <MaterialSymbol name="favorite" size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                          {member.fullName}
                        </span>
                        {hasDiscussed && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white shadow-2xs">
                            <MaterialSymbol name="check" size={12} />
                            Discutido
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-on-surface-variant truncate mt-0.5">
                        {member.attendanceNotes || 'Apoio e acolhimento'}
                      </p>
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
                        Apoio Pastoral e Acolhimento
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCreateActionDialog({
                            what: `Visita de amizade e apoio com ${member.fullName}`,
                            relatedPersonId: member.id,
                            relatedPersonName: member.fullName,
                            relatedCategory: 'retornando',
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-management text-white hover:bg-management/90 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                      >
                        <MaterialSymbol name="add_task" size={15} />
                        <span>+ Criar ação para {member.fullName.split(' ')[0]}</span>
                      </button>
                    </div>

                    <div className="space-y-3.5">
                      {/* 1. Acolhimento e amizades */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          1. Acolhimento e amizades na unidade:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Acolhido calorosamente', 'Amizades ativas', 'Necessita de reaproximação com a ala'].map(opt => {
                            const isSel = currentDiscussion?.answers['acolhimento'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'acolhimento', opt)}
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

                      {/* 2. Apoio da ministração */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          2. Apoio da ministração:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Ministradores em contato constante', 'Visita recente realizada', 'Coordenar visita com os ministradores'].map(opt => {
                            const isSel = currentDiscussion?.answers['ministracao'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'ministracao', opt)}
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

                      {/* 3. Convites para reuniões e atividades */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          3. Convites para reuniões e atividades:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Convidado para Sacramental', 'Convidado para atividade social', 'Aceitou convite', 'Sem contato recente'].map(opt => {
                            const isSel = currentDiscussion?.answers['convites'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'convites', opt)}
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

                      {/* 4. Contato respeitoso com a pessoa */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          4. Contato e receptividade da pessoa:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Contato positivo e receptivo', 'Prefere aproximação gradual', 'Aguardar momento oportuno'].map(opt => {
                            const isSel = currentDiscussion?.answers['contato'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'contato', opt)}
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

                      {/* 5. Oportunidades de participação e serviço */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          5. Oportunidades de participação e serviço:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Participando de tarefas na ala', 'Oportunidade pontual atribuída', 'Identificar oportunidade adequada'].map(opt => {
                            const isSel = currentDiscussion?.answers['servico'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'servico', opt)}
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

                      {/* 6. Possibilidade de apoio dos missionários */}
                      <div className="space-y-1.5">
                        <span className="font-semibold text-on-surface block text-xs">
                          6. Apoio dos missionários de tempo integral:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Visita conjunta com missionários agendada', 'Missionários disponíveis para visita', 'Apoio não necessário no momento'].map(opt => {
                            const isSel = currentDiscussion?.answers['apoio_missionarios'] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => onUpdateDiscussion(member.id, member.fullName, 'retornando', 'apoio_missionarios', opt)}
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

                    {/* Ações combinadas hoje para este membro */}
                    {actions.length > 0 && (
                      <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                        <span className="text-xs font-bold text-on-surface block uppercase tracking-wider">
                          Ações combinadas hoje para {member.fullName}:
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
          <MaterialSymbol name="favorite" size={32} className="text-on-surface-variant/40 mx-auto" />
          <p className="text-sm font-bold text-on-surface">Nenhum membro necessitando de acompanhamento prioritário</p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Quando membros retornando ou com queda de frequência forem identificados na unidade, serão listados aqui.
          </p>
        </div>
      )}
    </Card>
  );
}

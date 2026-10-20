'use client';

import React, { useState } from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { GuidedEligiblePerson } from '@/lib/services/missionary-guided-service';
import type { MissionaryCoordinationAction, MissionaryPersonDiscussion } from '@/lib/types';

export interface MissionaryFriendsSectionProps {
  friends: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  onUpdateDiscussion: (personId: string, personName: string, category: 'amigo', questionKey: string, answerValue: string) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction>) => void;
  createdActionsForPerson: Record<string, MissionaryCoordinationAction[]>;
}

export function MissionaryFriendsSection({
  friends,
  discussions,
  onUpdateDiscussion,
  onOpenCreateActionDialog,
  createdActionsForPerson,
}: MissionaryFriendsSectionProps) {
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(
    friends.length > 0 ? friends[0].id : null
  );

  const selectedFriend = friends.find(f => f.id === selectedFriendId) || null;
  const currentDiscussion = selectedFriend ? discussions[selectedFriend.id] : undefined;
  const friendActions = selectedFriend ? createdActionsForPerson[selectedFriend.id] || [] : [];

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-5 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              3
            </span>
            <span>Amigos da Igreja ({friends.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Pessoas que estão aprendendo sobre o Evangelho e sendo integradas na unidade
          </p>
        </div>
      </div>

      {friends.length > 0 ? (
        <div className="space-y-4">
          {/* Carrossel Horizontal de Cartões Compactos com Rolagem Lateral */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant block">
              Selecione uma pessoa para acompanhar (rolagem lateral):
            </span>
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5">
              {friends.map(friend => {
                const isSelected = friend.id === selectedFriendId;
                const hasDiscussed = Boolean(discussions[friend.id]);

                return (
                  <div
                    key={friend.id}
                    onClick={() => setSelectedFriendId(friend.id)}
                    className={`min-w-[190px] sm:min-w-[210px] p-3 rounded-2xl border transition-all cursor-pointer select-none active:scale-95 shrink-0 space-y-2 ${
                      isSelected
                        ? 'bg-primary/10 border-primary ring-2 ring-primary/30 shadow-xs'
                        : 'bg-surface-container-low hover:bg-surface-container border-outline-variant/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                        {friend.fullName.slice(0, 2).toUpperCase()}
                      </div>
                      {hasDiscussed && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white shadow-2xs">
                          <MaterialSymbol name="check" size={12} />
                          Discutido
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="font-bold text-sm text-on-surface truncate">
                        {friend.fullName}
                      </p>
                      {friend.friendInfo?.invitedByName ? (
                        <p className="text-[11px] text-on-surface-variant truncate">
                          Convidado por: {friend.friendInfo.invitedByName}
                        </p>
                      ) : (
                        <p className="text-[11px] text-on-surface-variant truncate">
                          Amigo da Igreja
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Área de Acompanhamento Expandida Logo Abaixo da Lista (Inline Accordion) */}
          {selectedFriend && (
            <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low/70 border border-primary/20 space-y-4 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm shrink-0">
                    <MaterialSymbol name="person" size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-on-surface">
                      {selectedFriend.fullName}
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      {selectedFriend.phone ? `Telefone: ${selectedFriend.phone}` : 'Sem telefone cadastrado'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpenCreateActionDialog({
                      what: `Visita e acolhimento com ${selectedFriend.fullName}`,
                      relatedPersonId: selectedFriend.id,
                      relatedPersonName: selectedFriend.fullName,
                      relatedCategory: 'amigo',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-management text-white hover:bg-management/90 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                >
                  <MaterialSymbol name="add_task" size={16} />
                  <span>+ Criar ação para {selectedFriend.fullName.split(' ')[0]}</span>
                </button>
              </div>

              {/* Orientações e Perguntas Rápidas com Chips de 1 Toque */}
              <div className="space-y-4 text-xs sm:text-sm">
                {/* 1. Participação nas reuniões e atividades */}
                <div className="space-y-1.5">
                  <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
                    1. Participação nas reuniões e atividades:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Frequente na Sacramental',
                      'Participa ocasionalmente',
                      'Não tem comparecido',
                      'Convidado para este domingo',
                    ].map(opt => {
                      const isSel = currentDiscussion?.answers['presenca'] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateDiscussion(selectedFriend.id, selectedFriend.fullName, 'amigo', 'presenca', opt)
                          }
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

                {/* 2. Amizades com membros da Igreja */}
                <div className="space-y-1.5">
                  <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
                    2. Amizades com membros da Igreja:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Vínculo forte com membros',
                      'Amizades em desenvolvimento',
                      'Precisa de novos amigos da mesma faixa etária',
                    ].map(opt => {
                      const isSel = currentDiscussion?.answers['amizades'] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateDiscussion(selectedFriend.id, selectedFriend.fullName, 'amigo', 'amizades', opt)
                          }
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

                {/* 3. Participação de membros nas lições missionárias */}
                <div className="space-y-1.5">
                  <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
                    3. Participação de membros nas lições missionárias:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Membro sempre presente nas lições',
                      'Sem membro presente nas últimas lições',
                      'Escalar membro para a próxima lição',
                    ].map(opt => {
                      const isSel = currentDiscussion?.answers['licoes_membro'] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateDiscussion(selectedFriend.id, selectedFriend.fullName, 'amigo', 'licoes_membro', opt)
                          }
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

                {/* 4. Convites e oportunidades de integração */}
                <div className="space-y-1.5">
                  <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
                    4. Convites e oportunidades de integração:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Convidar para Reunião Sacramental',
                      'Convidar para atividade social da ala',
                      'Jantar/almoço no lar de família de membros',
                      'Nenhum convite pendente',
                    ].map(opt => {
                      const isSel = currentDiscussion?.answers['convites'] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateDiscussion(selectedFriend.id, selectedFriend.fullName, 'amigo', 'convites', opt)
                          }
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

                {/* 5. Apoio necessário aos missionários */}
                <div className="space-y-1.5">
                  <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
                    5. Apoio necessário aos missionários:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Carona / Transporte para as reuniões',
                      'Almoço com membro antes/após ensino',
                      'Contato com familiares do amigo',
                      'Nenhum apoio no momento',
                    ].map(opt => {
                      const isSel = currentDiscussion?.answers['apoio_missionarios'] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateDiscussion(selectedFriend.id, selectedFriend.fullName, 'amigo', 'apoio_missionarios', opt)
                          }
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

              {/* Ações criadas nesta reunião para este amigo */}
              {friendActions.length > 0 && (
                <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                  <span className="text-xs font-bold text-on-surface block uppercase tracking-wider">
                    Ações combinadas hoje para {selectedFriend.fullName}:
                  </span>
                  <div className="space-y-1.5">
                    {friendActions.map((act, i) => (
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
      ) : (
        <div className="text-center p-6 bg-surface-container-low/50 rounded-xl border border-outline-variant/20 space-y-2">
          <MaterialSymbol name="person_search" size={32} className="text-on-surface-variant/40 mx-auto" />
          <p className="text-sm font-bold text-on-surface">Nenhum Amigo da Igreja registrado na unidade</p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Quando pessoas estiverem sendo ensinadas pelos missionários ou cadastradas como visitantes, aparecerão automaticamente aqui.
          </p>
        </div>
      )}
    </Card>
  );
}

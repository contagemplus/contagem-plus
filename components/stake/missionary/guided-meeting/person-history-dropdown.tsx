'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MaterialSymbol, StatusChip } from '@/components/design-system';
import type {
  GuidedEligiblePerson,
  PersonMissionaryHistory,
  PersonHistoryTopicItem,
} from '@/lib/services/missionary-guided-service';
import type { MemberCovenantProgress } from '@/lib/types';
import { PersonHistoryEditSheet } from './person-history-edit-sheet';

export interface PersonHistoryDropdownProps {
  person: GuidedEligiblePerson;
  effectiveProgress?: MemberCovenantProgress;
  onRemoveHistoryItems?: (personId: string, items: PersonHistoryTopicItem[]) => void;
}

/**
 * Dropdown recolhível posicionado no topo do painel da pessoa (abaixo de "Nova ação"),
 * resumindo tudo o que já foi realizado para ela por tópicos e respeitando o ciclo de vida (> 12 meses de batismo).
 */
export function PersonHistoryDropdown({
  person,
  effectiveProgress,
  onRemoveHistoryItems,
}: PersonHistoryDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);

  useEffect(() => {
    setIsOpen(false);
    setIsEditSheetOpen(false);
  }, [person.id]);

  const mergedHistory = useMemo<PersonMissionaryHistory>(() => {
    const base: PersonMissionaryHistory = person.personHistory || {
      stage:
        person.category === 'amigo'
          ? 'amigo'
          : (person.monthsSinceBaptism ?? 99) < 12
            ? 'recem_converso'
            : 'membro_retornando',
      totalItemsCount: 0,
      wardFriends: [],
      topics: [],
      archivedObsoleteCount: 0,
    };

    const liveFriends = (effectiveProgress?.wardFriends || base.wardFriends || []).filter(
      f => f && f.name && f.name.trim()
    );
    const liveFriendsLabel = liveFriends.map(f => f.name.trim()).join(', ');

    const clonedTopics = base.topics.map(t => ({ ...t, items: [...t.items] }));

    if (liveFriends.length > 0) {
      const friendItem: PersonHistoryTopicItem = {
        id: 'ward-friends-summary',
        kind: 'friend_link',
        label: `Amizade na Igreja: ${liveFriendsLabel}`,
        detail: 'Referência da unidade para acolhimento e contato',
        statusTone: 'success',
        removable: true,
        sourceRef: { isWardFriends: true },
      };
      const existingTopic = clonedTopics.find(t => t.key === 'amizades');
      if (existingTopic) {
        const idx = existingTopic.items.findIndex(i => i.id === 'ward-friends-summary');
        if (idx >= 0) existingTopic.items[idx] = friendItem;
        else existingTopic.items.unshift(friendItem);
      } else {
        clonedTopics.unshift({
          key: 'amizades',
          title:
            base.stage === 'membro_retornando'
              ? 'Acolhimento, Amizades na Ala e Reaproximação'
              : 'Amizades e Acolhimento',
          icon: base.stage === 'membro_retornando' ? 'volunteer_activism' : 'group',
          items: [friendItem],
        });
      }
    } else if (effectiveProgress && !effectiveProgress.wardFriends) {
      const existingTopic = clonedTopics.find(t => t.key === 'amizades');
      if (existingTopic) {
        existingTopic.items = existingTopic.items.filter(i => i.id !== 'ward-friends-summary');
      }
    }

    const filteredTopics = clonedTopics.filter(t => t.items.length > 0);
    const totalItemsCount = filteredTopics.reduce((acc, t) => acc + t.items.length, 0);

    return {
      ...base,
      wardFriends: liveFriends,
      topics: filteredTopics,
      totalItemsCount,
    };
  }, [person, effectiveProgress]);

  const firstName = person.fullName.trim().split(' ')[0] || person.fullName;
  const friendsText = mergedHistory.wardFriends.map(f => f.name.trim()).join(', ');
  const hasRemovableItems = useMemo(
    () =>
      mergedHistory.topics.some(t =>
        t.items.some(item => item.removable !== false && Boolean(item.sourceRef))
      ),
    [mergedHistory.topics]
  );

  return (
    <div className="rounded-xl border border-primary/25 bg-surface overflow-hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="history" size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-on-surface">
                Histórico realizado de {firstName}
              </span>
              <StatusChip
                size="sm"
                variant={mergedHistory.totalItemsCount > 0 ? 'primary' : 'neutral'}
                label={
                  mergedHistory.totalItemsCount > 0
                    ? `${mergedHistory.totalItemsCount} ${
                        mergedHistory.totalItemsCount === 1 ? 'registro' : 'registros'
                      }`
                    : 'Sem registros anteriores'
                }
              />
            </div>
            <p className="text-xs text-on-surface-variant truncate mt-0.5">
              {friendsText
                ? `Amizade na Igreja: ${friendsText}`
                : mergedHistory.totalItemsCount > 0
                  ? 'Toque para expandir o que já foi realizado por tópico'
                  : 'As ações realizadas e marcos aparecerão aqui nas próximas reuniões'}
            </p>
          </div>
        </div>

        <MaterialSymbol
          name="expand_more"
          size={20}
          className={`text-on-surface-variant shrink-0 transition-transform motion-reduce:transition-none ${
            isOpen ? 'rotate-180 text-primary' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-outline-variant/25 bg-surface-container-low/40 space-y-3">
          {mergedHistory.topics.length > 0 ? (
            <div className="space-y-2.5">
              {hasRemovableItems && onRemoveHistoryItems && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                  <span className="text-xs text-on-surface-variant">
                    Registrou algo por engano? Retire do histórico para corrigir ou desbloquear.
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditSheetOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-surface border border-outline-variant hover:bg-surface-container text-on-surface text-xs font-bold shrink-0 transition-colors cursor-pointer active:scale-95 w-full sm:w-auto"
                  >
                    <MaterialSymbol name="edit" size={16} />
                    <span>Realizar alterações</span>
                  </button>
                </div>
              )}

              {mergedHistory.topics.map(topic => (
                <div
                  key={topic.key}
                  className="rounded-xl bg-surface border border-outline-variant/30 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name={topic.icon} size={14} />
                    </div>
                    <h4 className="text-xs font-bold text-on-surface">{topic.title}</h4>
                  </div>

                  <ul className="space-y-1.5">
                    {topic.items.map(item => (
                      <li
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 text-xs pl-2 border-l-2 border-primary/30"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="font-semibold text-on-surface block leading-snug">
                            {item.label}
                          </span>
                          {item.detail && (
                            <span className="text-on-surface-variant block leading-snug">
                              {item.detail}
                            </span>
                          )}
                        </div>
                        {item.displayDate && (
                          <span className="text-on-surface-variant font-medium shrink-0 tabular-nums">
                            {item.displayDate}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              {mergedHistory.archivedObsoleteCount > 0 && (
                <p className="text-xs text-on-surface-variant leading-relaxed px-0.5">
                  Após 12 meses de batismo, itens iniciais da fase de recém-converso foram ocultados deste resumo para destacar apenas o acompanhamento atual.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Ainda não há ações realizadas, vínculos ou marcos salvos em reuniões anteriores para {firstName}.
            </p>
          )}
        </div>
      )}

      {onRemoveHistoryItems && (
        <PersonHistoryEditSheet
          isOpen={isEditSheetOpen}
          onClose={() => setIsEditSheetOpen(false)}
          personName={person.fullName}
          topics={mergedHistory.topics}
          onConfirmRemove={items => {
            setIsEditSheetOpen(false);
            onRemoveHistoryItems(person.id, items);
          }}
        />
      )}
    </div>
  );
}

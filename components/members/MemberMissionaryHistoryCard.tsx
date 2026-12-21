'use client';

import { useId, useState } from 'react';
import { MaterialSymbol, StatusChip } from '@/components/design-system';
import type {
  PersonHistoryTopicItem,
  PersonMissionaryHistory,
} from '@/lib/services/missionary-guided-service';

export interface MemberMissionaryHistoryCardProps {
  personName: string;
  history: PersonMissionaryHistory;
}

function getItemVisualMeta(item: PersonHistoryTopicItem): {
  icon: string;
  iconClassName: string;
} {
  if (item.kind === 'note') {
    return {
      icon: 'notes',
      iconClassName: 'text-primary',
    };
  }
  if (item.kind === 'friend_link') {
    return {
      icon: 'group',
      iconClassName: 'text-on-success-container',
    };
  }
  if (item.statusTone === 'success') {
    return {
      icon: 'check_circle',
      iconClassName: 'text-on-success-container',
    };
  }
  if (item.statusTone === 'warning') {
    return {
      icon: 'info',
      iconClassName: 'text-on-warning-container',
    };
  }
  return {
    icon: 'radio_button_checked',
    iconClassName: 'text-primary',
  };
}

/**
 * Card recolhível exibido na página "Ver histórico individual" logo abaixo do card "Mês anterior".
 * Mostra todo o progresso realizado pelo membro ou amigo (separado por tópicos, incluindo observações)
 * e retorna null quando não há registros, evitando espaços em branco.
 */
export function MemberMissionaryHistoryCard({
  personName,
  history,
}: MemberMissionaryHistoryCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const panelId = useId();

  if (!history || history.totalItemsCount === 0 || history.topics.length === 0) {
    return null;
  }

  const firstName = personName.trim().split(' ')[0] || personName;
  const friendsText = history.wardFriends
    .map(f => f.name?.trim())
    .filter(Boolean)
    .join(', ');

  return (
    <section
      aria-label="O que já foi realizado no acompanhamento"
      className="bg-surface rounded-2xl border border-primary/25 p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="checklist" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-on-surface leading-snug">
                O que já foi realizado
              </h2>
              <StatusChip
                size="sm"
                variant="primary"
                label={`${history.totalItemsCount} ${
                  history.totalItemsCount === 1 ? 'registro' : 'registros'
                }`}
              />
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-0.5 leading-snug">
              Jornada de {firstName} em {history.topics.length}{' '}
              {history.topics.length === 1 ? 'tópico registrado' : 'tópicos registrados'}
            </p>
          </div>
        </div>
      </div>

      {friendsText && (
        <div className="rounded-xl bg-success-container/60 border border-success-border/60 px-3 py-2 flex items-center gap-2 text-xs text-on-success-container">
          <MaterialSymbol name="group" size={16} className="shrink-0" />
          <span className="font-semibold leading-snug">
            Amizade na Igreja: {friendsText}
          </span>
        </div>
      )}

      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={() => setIsExpanded(prev => !prev)}
        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-primary-container/50 hover:bg-primary-container text-on-primary-container text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span>
          {isExpanded
            ? 'Ocultar o que foi realizado'
            : 'Ver o que foi realizado'}
        </span>
        <MaterialSymbol
          name="expand_more"
          size={20}
          className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
            isExpanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isExpanded && (
        <div id={panelId} className="space-y-3 pt-1">
          {history.topics.map(topic => (
            <div
              key={topic.key}
              className="rounded-xl bg-surface-container-low/70 border border-outline-variant/40 p-3 sm:p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name={topic.icon} size={15} />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-on-surface leading-snug">
                    {topic.title}
                  </h3>
                </div>
                <span className="text-xs font-semibold text-on-surface-variant tabular-nums shrink-0">
                  {topic.items.length}
                </span>
              </div>

              <ul className="space-y-2">
                {topic.items.map(item => {
                  const visual = getItemVisualMeta(item);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-2 rounded-lg bg-surface border border-outline-variant/25 px-3 py-2"
                    >
                      <MaterialSymbol
                        name={visual.icon}
                        size={16}
                        className={`${visual.iconClassName} shrink-0 mt-0.5`}
                      />
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1">
                        <div className="min-w-0 space-y-0.5">
                          <span
                            className={`text-xs sm:text-sm font-semibold text-on-surface block leading-snug ${
                              item.kind === 'note' ? 'whitespace-pre-wrap' : ''
                            }`}
                          >
                            {item.label}
                          </span>
                          {item.detail && (
                            <span className="text-xs text-on-surface-variant block leading-snug">
                              {item.detail}
                            </span>
                          )}
                        </div>
                        {item.displayDate && (
                          <span className="text-xs font-medium text-on-surface-variant tabular-nums shrink-0 sm:ml-2">
                            {item.displayDate}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

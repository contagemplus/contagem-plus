'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppBottomSheet,
  MaterialSymbol,
  SecondaryButton,
  StatusChip,
} from '@/components/design-system';
import {
  ONE_TIME_MILESTONE_COMPLETED_VALUES,
  type PersonHistoryTopicGroup,
  type PersonHistoryTopicItem,
} from '@/lib/services/missionary-guided-service';
import type { OneTimeCovenantMilestoneKey } from '@/lib/types';

export interface PersonHistoryEditSheetProps {
  isOpen: boolean;
  onClose: () => void;
  personName: string;
  topics: PersonHistoryTopicGroup[];
  onConfirmRemove: (items: PersonHistoryTopicItem[]) => void;
}

/**
 * Bottom sheet para correção do histórico realizado de um membro ou amigo da Igreja,
 * permitindo selecionar marcações equivocadas para retirar e desbloquear etapas únicas.
 */
export function PersonHistoryEditSheet({
  isOpen,
  onClose,
  personName,
  topics,
  onConfirmRemove,
}: PersonHistoryEditSheetProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set());
    }
  }, [isOpen]);

  const { removableTopics, allRemovableItems, hasNonRemovableCallings } = useMemo(() => {
    let foundActiveCalling = false;
    const flatItems: PersonHistoryTopicItem[] = [];
    const grouped: PersonHistoryTopicGroup[] = [];

    for (const topic of topics) {
      const eligible: PersonHistoryTopicItem[] = [];
      for (const item of topic.items) {
        if (item.id === 'active-callings' || item.removable === false) {
          if (item.id === 'active-callings') foundActiveCalling = true;
          continue;
        }
        if (item.sourceRef) {
          eligible.push(item);
        }
      }
      if (eligible.length > 0) {
        grouped.push({ ...topic, items: eligible });
        flatItems.push(...eligible);
      }
    }

    return {
      removableTopics: grouped,
      allRemovableItems: flatItems,
      hasNonRemovableCallings: foundActiveCalling,
    };
  }, [topics]);

  const firstName = personName.trim().split(' ')[0] || personName;

  const toggleItem = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirm = () => {
    const chosen = allRemovableItems.filter(item => selectedIds.has(item.id));
    if (chosen.length === 0) return;
    onConfirmRemove(chosen);
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Alterar histórico de ${firstName}`}
      subtitle="Selecione os registros marcados por engano que deseja retirar"
      actions={
        <div className="w-full flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <SecondaryButton
            onClick={onClose}
            className="w-full sm:w-auto text-xs min-h-[44px] justify-center"
          >
            Cancelar
          </SecondaryButton>
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={handleConfirm}
            className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-error text-on-error hover:bg-error/90 disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm font-bold transition cursor-pointer active:scale-95 shadow-2xs"
          >
            <MaterialSymbol name="delete_sweep" size={18} />
            <span>
              {selectedIds.size > 0
                ? `Retirar selecionados (${selectedIds.size})`
                : 'Retirar do histórico'}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        <div className="p-3 rounded-xl bg-warning-container/60 text-on-warning-container border border-warning-border flex items-start gap-2.5">
          <MaterialSymbol name="info" size={18} className="shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">
            Ao retirar uma etapa realizada uma única vez (como Conta da Igreja, Lições Pós-Batismo ou Sacerdócio), ela volta a ficar disponível para seleção na reunião.
          </p>
        </div>

        {removableTopics.length > 0 ? (
          <div className="space-y-3">
            {removableTopics.map(topic => (
              <div
                key={topic.key}
                className="rounded-xl border border-outline-variant/40 bg-surface-container-low/40 p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name={topic.icon} size={14} />
                  </span>
                  <h4 className="text-xs font-bold text-on-surface">{topic.title}</h4>
                </div>

                <div className="space-y-2">
                  {topic.items.map(item => {
                    const isSelected = selectedIds.has(item.id);
                    const isOneTimeUnlock = Boolean(
                      item.sourceRef?.milestoneField &&
                        ONE_TIME_MILESTONE_COMPLETED_VALUES[
                          item.sourceRef.milestoneField as OneTimeCovenantMilestoneKey
                        ]
                    );

                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleItem(item.id)}
                        className={`w-full min-h-[48px] p-3 rounded-xl border text-left transition-colors cursor-pointer select-none active:scale-[0.99] flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isSelected
                            ? 'bg-error-container/55 border-error-border text-on-error-container'
                            : 'bg-surface border-outline-variant/50 hover:bg-surface-container-low text-on-surface'
                        }`}
                      >
                        <MaterialSymbol
                          name={isSelected ? 'check_box' : 'check_box_outline_blank'}
                          size={20}
                          className={`shrink-0 mt-0.5 ${
                            isSelected ? 'text-on-error-container' : 'text-on-surface-variant'
                          }`}
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold leading-snug">{item.label}</span>
                            {isSelected && (
                              <span className="text-xs font-bold uppercase tracking-wider shrink-0">
                                Será removido
                              </span>
                            )}
                          </div>

                          {item.detail && (
                            <span className="text-xs opacity-90 block leading-snug">
                              {item.detail}
                            </span>
                          )}

                          {(item.displayDate || isOneTimeUnlock) && (
                            <div className="flex items-center gap-2 flex-wrap pt-0.5">
                              {item.displayDate && (
                                <span className="text-xs opacity-85 font-medium tabular-nums">
                                  Data: {item.displayDate}
                                </span>
                              )}
                              {isOneTimeUnlock && (
                                <StatusChip size="sm" variant="neutral" label="Desbloqueia etapa" />
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-on-surface-variant py-2">
            Não há registros editáveis disponíveis para remoção neste histórico.
          </p>
        )}

        {hasNonRemovableCallings && (
          <p className="text-xs text-on-surface-variant leading-relaxed px-1">
            Chamados ativos na ala são gerenciados diretamente na página de Chamados.
          </p>
        )}
      </div>
    </AppBottomSheet>
  );
}

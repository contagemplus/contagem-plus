import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import type {
  StakeHomeOperationalInsights,
  StakeUnitMetricCount,
} from '@/lib/services/stake-home';
import { cn } from '@/lib/utils';
import type { ActiveDetailSheet } from './types';

interface StakeFollowUpSectionProps {
  alerts: StakeHomeOperationalInsights['attendanceAlerts'];
  onOpenSheet: (sheet: ActiveDetailSheet) => void;
}

function formatUnitPreviewText(
  byUnit: StakeUnitMetricCount[],
  emptyLabel: string
): string {
  if (byUnit.length === 0) return emptyLabel;
  const preview = byUnit.slice(0, 3).map((item) => `${item.unitName} ${item.count}`);
  const remaining = byUnit.length - preview.length;
  if (remaining > 0) {
    preview.push(`+${remaining}`);
  }
  return preview.join(' · ');
}

export function StakeFollowUpSection({
  alerts,
  onOpenSheet,
}: StakeFollowUpSectionProps) {
  const cards = [
    {
      id: 'card-alerta-retornos',
      title: 'Retornos observados',
      windowHint: '4+ ausências',
      icon: 'waving_hand',
      iconContainerClass: 'bg-success-container text-on-success-container',
      hoverClass: 'hover:border-success-border',
      bucket: alerts.returnedRecent,
      emptyPreview: 'Nenhum retorno recente',
      sheetTitle: 'Retornos observados por unidade',
      sheetSubtitle: 'Membros que retornaram após 4 ou mais ausências consecutivas.',
      sheetEmpty: 'Nenhum retorno observado no recorte atual.',
    },
    {
      id: 'card-alerta-reducao',
      title: 'Redução de participação',
      windowHint: '4 últimas vs. 4 ant.',
      icon: 'trending_down',
      iconContainerClass: 'bg-info-container text-on-info-container',
      hoverClass: 'hover:border-info-border',
      bucket: alerts.dropRecent,
      emptyPreview: 'Sem redução relevante',
      sheetTitle: 'Redução de participação por unidade',
      sheetSubtitle: 'Comparação entre as últimas 4 reuniões concluídas e as 4 anteriores.',
      sheetEmpty: 'Nenhuma unidade com redução relevante observada.',
    },
    {
      id: 'card-alerta-sem-presenca',
      title: 'Sem presença recente',
      windowHint: '4 últimas reuniões',
      icon: 'person_off',
      iconContainerClass: 'bg-warning-container text-on-warning-container',
      hoverClass: 'hover:border-warning-border',
      bucket: alerts.noRecentPresence,
      emptyPreview: 'Sem ocorrências recentes',
      sheetTitle: 'Sem presença recente por unidade',
      sheetSubtitle:
        'Membros sem registro de presença nas últimas 4 reuniões concluídas de cada unidade.',
      sheetEmpty: 'Nenhuma unidade com membros sem presença recente.',
    },
  ] as const;

  return (
    <section className="space-y-3" id="section-acompanhamento-unidades">
      <h2 className="text-base sm:text-lg font-bold text-on-surface">
        Acompanhamento das unidades
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
        {cards.map((card) => {
          const { totalCount, affectedUnitsCount, byUnit } = card.bucket;
          const unitLabel = affectedUnitsCount === 1 ? 'unidade' : 'unidades';
          const previewText = formatUnitPreviewText(byUnit, card.emptyPreview);

          return (
            <button
              key={card.id}
              id={card.id}
              type="button"
              onClick={() =>
                onOpenSheet({
                  kind: 'alert',
                  title: card.sheetTitle,
                  subtitle: card.sheetSubtitle,
                  emptyMessage: card.sheetEmpty,
                  bucket: card.bucket,
                })
              }
              aria-label={`${card.title} (${card.windowHint}): ${
                totalCount === 0
                  ? card.emptyPreview
                  : `${totalCount} ${totalCount === 1 ? 'pessoa' : 'pessoas'} em ${affectedUnitsCount} ${unitLabel}`
              }. Tocar para detalhar por unidade.`}
              className={cn(
                'w-full text-left rounded-xl bg-surface border border-outline-variant/35 shadow-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 group transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.99]',
                card.hoverClass
              )}
            >
              {/* Linha 1: Ícone + Título + Chevron */}
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                      card.iconContainerClass
                    )}
                  >
                    <MaterialSymbol name={card.icon} size={18} aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-bold text-on-surface leading-snug">
                    {card.title}
                  </h3>
                </div>
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-outline shrink-0 group-hover:translate-x-0.5 transition-transform"
                />
              </div>

              {/* Linha 2: Número + Escopo e janela */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <p className="text-2xl font-bold text-on-surface tabular-nums leading-none">
                  {totalCount}
                  {totalCount > 0 && (
                    <span className="text-xs font-medium text-on-surface-variant ml-1.5">
                      em {affectedUnitsCount} {unitLabel}
                    </span>
                  )}
                </p>
                <span className="text-xs text-on-surface-variant">
                  {card.windowHint}
                </span>
              </div>

              {/* Linha 3: Prévia compacta por unidade */}
              <p className="text-xs text-on-surface-variant tabular-nums line-clamp-1">
                {previewText}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}

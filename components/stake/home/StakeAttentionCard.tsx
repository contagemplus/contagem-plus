import React from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol, StatusChip } from '@/components/design-system';
import type { StakeHomeOperationalInsights } from '@/lib/services/stake-home';
import type { ActiveDetailSheet } from './types';

interface StakeAttentionCardProps {
  radar: StakeHomeOperationalInsights['interventionRadar'] | undefined;
  onOpenSheet: (sheet: ActiveDetailSheet) => void;
}

export function StakeAttentionCard({ radar, onOpenSheet }: StakeAttentionCardProps) {
  return (
    <Card
      id="card-radar-unidades"
      className="p-4 sm:p-5 border border-outline-variant/40 bg-surface-container-lowest flex flex-col justify-between gap-3 h-full"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-on-surface">
            Pontos de atenção
          </h2>
          <Link
            href="/estaca/dados"
            className="inline-flex items-center min-h-[44px] -my-2 px-2.5 rounded-lg text-xs font-semibold text-management hover:bg-management/10 transition-colors shrink-0"
          >
            Indicadores
          </Link>
        </div>

        {radar ? (
          <div className="divide-y divide-outline-variant/25 -mx-4 sm:-mx-5 border-t border-outline-variant/20">
            <button
              type="button"
              onClick={() =>
                onOpenSheet({
                  kind: 'radar',
                  title: 'Retenção de novos membros (12 meses)',
                  subtitle: 'Novos membros sem presença recente por unidade.',
                  emptyMessage: 'Nenhum novo membro inativo nos últimos 12 meses.',
                  unitSuffix: 'inativo(s)',
                  items: radar.newMemberRetention.byUnit,
                  ctaHref: '/estaca/dados',
                  ctaLabel: 'Abrir Indicadores da Estaca',
                })
              }
              className="w-full min-h-[56px] flex items-center justify-between px-4 sm:px-5 py-3 text-left hover:bg-surface-container-low/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="min-w-0 pr-3">
                <p className="text-sm font-semibold text-on-surface">
                  Novos membros inativos
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  12 meses · {radar.newMemberRetention.totalBaptized} batizados ·{' '}
                  {radar.newMemberRetention.retentionRate}% retenção
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {radar.newMemberRetention.inactiveCount > 0 ? (
                  <StatusChip
                    variant="warning"
                    label={String(radar.newMemberRetention.inactiveCount)}
                  />
                ) : (
                  <span className="text-sm font-bold text-on-success-container tabular-nums">
                    0
                  </span>
                )}
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-on-surface-variant/60"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenSheet({
                  kind: 'radar',
                  title: 'Homens aguardando Sacerdócio Aarônico',
                  subtitle: 'Quantidade por unidade sem ordenação registrada.',
                  emptyMessage: 'Nenhuma unidade com pendência registrada.',
                  unitSuffix: 'aguardando',
                  items: radar.aaronicPriesthood.byUnit,
                  ctaHref: '/estaca/dados',
                  ctaLabel: 'Abrir Indicadores da Estaca',
                })
              }
              className="w-full min-h-[56px] flex items-center justify-between px-4 sm:px-5 py-3 text-left hover:bg-surface-container-low/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="min-w-0 pr-3">
                <p className="text-sm font-semibold text-on-surface">
                  Sem Sacerdócio Aarônico
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Atual · de {radar.aaronicPriesthood.totalMen} elegíveis
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-bold text-on-surface tabular-nums">
                  {radar.aaronicPriesthood.withoutPriesthoodCount}
                </span>
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-on-surface-variant/60"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenSheet({
                  kind: 'radar',
                  title: 'Chamados de liderança em aberto',
                  subtitle: 'Posições cadastradas ainda sem líder atribuído por unidade.',
                  emptyMessage: 'Nenhum chamado em aberto registrado nas unidades.',
                  unitSuffix: 'em aberto',
                  items: radar.unitCallings.byUnit,
                  ctaHref: '/estaca/dados',
                  ctaLabel: 'Abrir Indicadores da Estaca',
                })
              }
              className="w-full min-h-[56px] flex items-center justify-between px-4 sm:px-5 py-3 text-left hover:bg-surface-container-low/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="min-w-0 pr-3">
                <p className="text-sm font-semibold text-on-surface">
                  Chamados em aberto
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Atual · {radar.unitCallings.occupancyRate}% ocupados (
                  {radar.unitCallings.totalCallings - radar.unitCallings.vacantCallings}/
                  {radar.unitCallings.totalCallings})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-bold text-on-surface tabular-nums">
                  {radar.unitCallings.vacantCallings}
                </span>
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-on-surface-variant/60"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenSheet({
                  kind: 'missionary',
                  title: 'Coordenação Missionária pendente',
                  subtitle: `${radar.missionaryCoordination.periodLabel} · Unidades sem reunião concluída`,
                  items: radar.missionaryCoordination.pendingUnits,
                })
              }
              className="w-full min-h-[56px] flex items-center justify-between px-4 sm:px-5 py-3 text-left hover:bg-surface-container-low/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="min-w-0 pr-3">
                <p className="text-sm font-semibold text-on-surface">
                  Coordenação missionária
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  {radar.missionaryCoordination.periodLabel} ·{' '}
                  {radar.missionaryCoordination.completedCount}/
                  {radar.missionaryCoordination.totalUnitsCount} realizadas
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {radar.missionaryCoordination.pendingCount > 0 ? (
                  <StatusChip
                    variant="warning"
                    label={`${radar.missionaryCoordination.pendingCount} pend.`}
                  />
                ) : (
                  <span className="text-xs font-semibold text-on-success-container">
                    Em dia
                  </span>
                )}
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-on-surface-variant/60"
                />
              </div>
            </button>
          </div>
        ) : (
          <p className="text-xs text-on-surface-variant">
            Dados consolidados indisponíveis no momento.
          </p>
        )}
      </div>
    </Card>
  );
}

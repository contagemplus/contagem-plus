import React from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { StakeUnitFrequencyStatus } from '@/lib/services/stake-home';
import { cn } from '@/lib/utils';

interface StakeUnitsSectionProps {
  units: StakeUnitFrequencyStatus[];
  launchedUnitsCount: number;
  totalUnitsCount: number;
  pendingCount: number;
  unitFilter: 'all' | 'pending';
  onChangeFilter: (filter: 'all' | 'pending') => void;
}

export function StakeUnitsSection({
  units,
  launchedUnitsCount,
  totalUnitsCount,
  pendingCount,
  unitFilter,
  onChangeFilter,
}: StakeUnitsSectionProps) {
  const effectiveFilter = pendingCount === 0 ? 'all' : unitFilter;
  const displayedUnits =
    effectiveFilter === 'pending'
      ? units.filter((u) => u.status === 'pendente')
      : units;

  return (
    <Card
      id="grid-participacao-unidades"
      className="p-4 sm:p-5 border border-outline-variant/40 bg-surface-container-lowest flex flex-col justify-between gap-3 h-full"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Frequência das unidades
            </h2>
            <span className="text-xs font-semibold text-on-info-container bg-info-container px-2.5 py-0.5 rounded-full tabular-nums">
              {launchedUnitsCount}/{totalUnitsCount}
            </span>
          </div>

          {pendingCount > 0 && (
            <div
              className="inline-flex p-0.5 rounded-xl bg-surface-container-low border border-outline-variant/40 text-xs gap-1"
              role="group"
              aria-label="Filtrar unidades"
            >
              <button
                type="button"
                aria-pressed={effectiveFilter === 'all'}
                onClick={() => onChangeFilter('all')}
                className={cn(
                  'min-h-[44px] px-3 rounded-lg font-semibold transition-colors cursor-pointer',
                  effectiveFilter === 'all'
                    ? 'bg-surface text-management shadow-2xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                Todas
              </button>
              <button
                type="button"
                aria-pressed={effectiveFilter === 'pending'}
                onClick={() => onChangeFilter('pending')}
                className={cn(
                  'min-h-[44px] px-3 rounded-lg font-semibold transition-colors cursor-pointer',
                  effectiveFilter === 'pending'
                    ? 'bg-warning-container text-on-warning-container font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                Pendentes ({pendingCount})
              </button>
            </div>
          )}
        </div>

        {displayedUnits.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
            {displayedUnits.map((unit) => {
              const isLancado = unit.status === 'lancado';
              const isNoSacrament = isLancado && !unit.hasSacrament;

              return (
                <Link
                  key={unit.unitId}
                  href={`/estaca/inicio/unidades/${unit.unitId}`}
                  id={`participacao-unidade-${unit.unitId}`}
                  className={cn(
                    'rounded-xl p-3 border transition-colors flex flex-col justify-between min-h-[72px] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    isLancado
                      ? 'bg-surface border-outline-variant/30 hover:border-management/40 hover:bg-surface-container-low/60'
                      : 'bg-warning-container/70 border-warning-border hover:bg-warning-container'
                  )}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-xs font-semibold text-on-surface leading-snug line-clamp-1 group-hover:text-management transition-colors">
                      {unit.unitName}
                    </span>
                    <MaterialSymbol
                      name="chevron_right"
                      size={16}
                      aria-hidden="true"
                      className="text-on-surface-variant/60 shrink-0 group-hover:translate-x-0.5 transition-transform"
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    {isNoSacrament ? (
                      <span className="text-xs font-medium text-on-surface-variant">
                        Sem reunião
                      </span>
                    ) : isLancado ? (
                      <>
                        <span className="text-xl font-bold text-on-surface tracking-tight tabular-nums leading-none">
                          {unit.totalParticipation.toLocaleString('pt-BR')}
                        </span>
                        <MaterialSymbol
                          name="check_circle"
                          size={16}
                          aria-hidden="true"
                          className="text-on-success-container shrink-0"
                        />
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-on-warning-container">
                        <MaterialSymbol name="schedule" size={15} aria-hidden="true" />
                        <span>Pendente</span>
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="p-4 text-center text-xs text-on-surface-variant rounded-xl bg-surface-container-low">
            {effectiveFilter === 'pending'
              ? 'Todas as unidades lançaram este domingo.'
              : 'Nenhuma unidade ativa vinculada.'}
          </div>
        )}
      </div>
    </Card>
  );
}

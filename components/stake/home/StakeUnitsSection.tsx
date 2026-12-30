import React from 'react';
import Link from 'next/link';
import { Card, FilterChip, MaterialSymbol, StatusChip } from '@/components/design-system';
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
  const filteredUnits =
    effectiveFilter === 'pending'
      ? units.filter((u) => u.status === 'pendente')
      : units;

  // Ordenação orientada à ação e comparação:
  // 1) Pendentes no topo (alfabética)
  // 2) Lançadas com reunião (maior participação primeiro)
  // 3) Sem reunião (alfabética)
  const displayedUnits = [...filteredUnits].sort((a, b) => {
    const rank = (u: StakeUnitFrequencyStatus) => {
      if (u.status === 'pendente') return 0;
      if (u.hasSacrament) return 1;
      return 2;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    if (rank(a) === 1 && a.totalParticipation !== b.totalParticipation) {
      return b.totalParticipation - a.totalParticipation;
    }
    return a.unitName.localeCompare(b.unitName, 'pt-BR');
  });

  const maxUnitTotal = Math.max(
    1,
    ...units
      .filter((u) => u.status === 'lancado' && u.hasSacrament)
      .map((u) => u.totalParticipation)
  );

  return (
    <Card
      id="grid-participacao-unidades"
      className="p-4 sm:p-5 border border-outline-variant/35 bg-surface shadow-card flex flex-col justify-between gap-3 h-full"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Frequência das unidades
            </h2>
            <span className="text-xs font-semibold text-on-info-container bg-info-container px-2.5 py-0.5 rounded-full tabular-nums shrink-0">
              {launchedUnitsCount}/{totalUnitsCount}
            </span>
          </div>

          {pendingCount > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filtrar unidades"
            >
              <FilterChip
                label="Todas"
                isSelected={effectiveFilter === 'all'}
                onClick={() => onChangeFilter('all')}
              />
              <FilterChip
                label={`Pendentes (${pendingCount})`}
                isSelected={effectiveFilter === 'pending'}
                onClick={() => onChangeFilter('pending')}
              />
            </div>
          )}
        </div>

        {displayedUnits.length > 0 ? (
          <div className="divide-y divide-outline-variant/25 -mx-4 sm:-mx-5 border-t border-outline-variant/20">
            {displayedUnits.map((unit) => {
              const isLancado = unit.status === 'lancado';
              const isNoSacrament = isLancado && !unit.hasSacrament;
              const barWidthPct =
                isLancado && unit.hasSacrament && unit.totalParticipation > 0
                  ? Math.max(4, Math.round((unit.totalParticipation / maxUnitTotal) * 100))
                  : 0;
              const hasDelta =
                isLancado &&
                unit.hasSacrament &&
                typeof unit.delta === 'number' &&
                unit.delta !== 0;

              return (
                <Link
                  key={unit.unitId}
                  href={`/estaca/inicio/unidades/${unit.unitId}`}
                  id={`participacao-unidade-${unit.unitId}`}
                  className={cn(
                    'flex flex-col justify-center min-h-[52px] px-4 sm:px-5 py-3 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                    isLancado
                      ? 'hover:bg-surface-container-low/70'
                      : 'bg-warning-container/45 hover:bg-warning-container/75'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-on-surface leading-snug break-words min-w-0 group-hover:text-management transition-colors">
                      {unit.unitName}
                    </span>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {isNoSacrament ? (
                        <span className="text-xs font-medium text-on-surface-variant">
                          Sem reunião
                        </span>
                      ) : isLancado ? (
                        <>
                          {hasDelta && (
                            <span
                              className={cn(
                                'text-xs font-semibold tabular-nums',
                                unit.delta! > 0
                                  ? 'text-on-success-container'
                                  : 'text-on-error-container'
                              )}
                              aria-label={`Variação de ${
                                unit.delta! > 0 ? `+${unit.delta}` : unit.delta
                              } em relação ao domingo anterior`}
                            >
                              {unit.delta! > 0 ? `+${unit.delta}` : unit.delta}
                            </span>
                          )}
                          <span className="text-base font-bold text-on-surface tracking-tight tabular-nums min-w-[2.5ch] text-right">
                            {unit.totalParticipation.toLocaleString('pt-BR')}
                          </span>
                        </>
                      ) : (
                        <StatusChip
                          variant="warning"
                          icon="schedule"
                          label="Pendente"
                        />
                      )}
                      <MaterialSymbol
                        name="chevron_right"
                        size={18}
                        aria-hidden="true"
                        className="text-outline shrink-0 group-hover:translate-x-0.5 transition-transform"
                      />
                    </div>
                  </div>

                  {barWidthPct > 0 && (
                    <div
                      className="mt-1.5 h-1.5 w-full rounded-full bg-surface-container-low overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-management/75 transition-all duration-300"
                        style={{ width: `${barWidthPct}%` }}
                      />
                    </div>
                  )}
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

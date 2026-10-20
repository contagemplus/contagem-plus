import React from 'react';
import Link from 'next/link';
import { Card, EmptyState, MaterialSymbol, StatusChip, UnitIcon } from '@/components/design-system';
import type { ManagedUnitSummary } from '@/lib/services/stake-management';

interface ManagedUnitListProps {
  units: ManagedUnitSummary[];
  status: 'active' | 'inactive';
}

/** A lista apresenta um resultado já limitado à Estaca pelo serviço administrativo. */
export function ManagedUnitList({ units, status }: ManagedUnitListProps) {
  if (units.length === 0) {
    return (
      <EmptyState
        icon="location_on"
        title="Nenhuma unidade encontrada"
        description={status === 'active'
          ? 'Ajuste a busca ou cadastre uma unidade para começar.'
          : 'Não há unidades inativas para esta busca.'}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {units.map(({ unit, unitType, activeGroupCount }) => (
        <Card key={unit.id} className="border border-outline-variant/30">
          <Link
            href={'/estaca/gestao/unidades/' + encodeURIComponent(unit.id)}
            className="flex items-center gap-3 p-4 min-h-[104px] hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
            aria-label={'Ver detalhes de ' + unit.name}
          >
            <span className="w-11 h-11 shrink-0 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <UnitIcon size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-on-surface break-words block">{unit.name}</span>
              <span className="text-sm text-on-surface-variant block mt-1">
                {unitType === 'ala' ? 'Ala' : unitType === 'ramo' ? 'Ramo' : 'Tipo não cadastrado'}
                {' · '}
                {activeGroupCount} {activeGroupCount === 1 ? 'grupo vinculado ativo' : 'grupos vinculados ativos'}
              </span>
              <span className="mt-2 block">
                <StatusChip label={unit.active === false ? 'Inativa' : 'Ativa'} variant={unit.active === false ? 'neutral' : 'success'} />
              </span>
            </span>
            <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
          </Link>
        </Card>
      ))}
    </div>
  );
}

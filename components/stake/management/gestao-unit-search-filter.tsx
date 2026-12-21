'use client';

import React, { useEffect, useState } from 'react';
import { Card, FilterChip, Input, MaterialSymbol, RouteLoadingView } from '@/components/design-system';
import { useStakeScope } from './stake-scope-provider';
import { ManagedUnitList } from './managed-unit-list';
import { listManagedUnits } from '@/lib/services/stake-management';

export function GestaoUnitSearchFilter() {
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  useEffect(() => setMounted(true), []);

  const units = mounted ? listManagedUnits(stake.id, { search, status }) : [];

  return (
    <>
      <Card className="p-4 space-y-4 border border-outline-variant/30">
        <Input
          label="Buscar unidade"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          iconLeft={<MaterialSymbol name="search" size={20} />}
          placeholder="Buscar pelo nome"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status das unidades">
          <FilterChip
            label="Ativas"
            isSelected={status === 'active'}
            onClick={() => setStatus('active')}
          />
          <FilterChip
            label="Inativas"
            isSelected={status === 'inactive'}
            onClick={() => setStatus('inactive')}
          />
        </div>
      </Card>

      {mounted ? (
        <ManagedUnitList units={units} status={status} />
      ) : (
        <RouteLoadingView title="Carregando unidades..." variant="list" />
      )}
    </>
  );
}

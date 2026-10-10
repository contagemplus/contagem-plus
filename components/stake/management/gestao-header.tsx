'use client';

import React from 'react';
import { PageHeader } from '@/components/design-system';
import { useStakeScope } from './stake-scope-provider';
import { GestaoCreateUnitAction } from './gestao-create-unit-action';

export function GestaoHeader() {
  const { stake } = useStakeScope();

  return (
    <div>
      <p className="text-sm font-medium text-primary">{stake.name}</p>
      <PageHeader
        title="Gestão"
        description="Administração de unidades, grupos vinculados e acessos da Estaca."
        action={<GestaoCreateUnitAction />}
      />
    </div>
  );
}

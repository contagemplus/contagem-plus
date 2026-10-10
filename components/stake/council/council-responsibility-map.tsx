'use client';

import React from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import { getCouncilMemberResponsibilities } from '@/lib/services/stake-council-responsibilities';

export function CouncilResponsibilityMap() {
  const members = getCouncilMemberResponsibilities();

  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol icon="account_tree" />
        <div>
          <h2 className="font-semibold">Mapa de responsabilidades</h2>
          <p className="text-sm opacity-70">
            Visão geral das responsabilidades dos membros do Conselho.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {members.map((member) => (
          <div key={member.id} className="rounded-xl border p-3">
            <p className="font-medium">{member.name}</p>
            <p className="text-sm">Unidades: {member.assignedUnits.join(', ') || 'Não informado'}</p>
            <p className="text-sm">Mordomias: {member.responsibilities.join(', ') || 'Não informado'}</p>
            <p className="text-sm">Indicadores: {member.relatedIndicators.join(', ') || 'Não informado'}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

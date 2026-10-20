import React from 'react';
import { Card, MaterialSymbol, PrimaryButton, SecondaryButton, StatusChip, UnitIcon } from '@/components/design-system';
import type { ManagedUnitDetails } from '@/lib/services/stake-management';

interface ManagedUnitOverviewProps {
  details: ManagedUnitDetails;
  onEdit: () => void;
  onInactivate: () => void;
  onReactivate: () => void;
}

export function ManagedUnitOverview({ details, onEdit, onInactivate, onReactivate }: ManagedUnitOverviewProps) {
  const { unit, unitType, stake, profile } = details;
  const active = unit.active !== false;

  return (
    <Card className="p-4 sm:p-6 space-y-5 border border-outline-variant/30">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary">
          <UnitIcon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-on-surface break-words">{unit.name}</h1>
            <StatusChip label={active ? 'Ativa' : 'Inativa'} variant={active ? 'success' : 'neutral'} />
          </div>
          <p className="text-sm text-on-surface-variant mt-1">
            {unitType === 'ala' ? 'Ala' : unitType === 'ramo' ? 'Ramo' : 'Tipo não cadastrado'}
            {' · '}
            {stake.name}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-on-surface-variant">
        <div className="rounded-xl bg-surface-container-low p-3 flex items-start gap-2">
          <MaterialSymbol name="event" size={20} className="shrink-0 text-primary" />
          <span>Reunião principal: {profile?.sacramentMeeting.dayOfWeek || 'Não informado'}
            {profile?.sacramentMeeting.time ? ' · ' + profile.sacramentMeeting.time : ''}
          </span>
        </div>
        <div className="rounded-xl bg-surface-container-low p-3 flex items-start gap-2">
          <MaterialSymbol name="location_on" size={20} className="shrink-0 text-primary" />
          <span>Local: {profile?.sacramentMeeting.location || 'Não informado'}</span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        {active ? (
          <>
            <PrimaryButton iconLeft="edit" onClick={onEdit}>Editar unidade</PrimaryButton>
            <SecondaryButton onClick={onInactivate}>Inativar unidade</SecondaryButton>
          </>
        ) : (
          <PrimaryButton iconLeft="restart_alt" onClick={onReactivate}>Reativar unidade</PrimaryButton>
        )}
      </div>
    </Card>
  );
}

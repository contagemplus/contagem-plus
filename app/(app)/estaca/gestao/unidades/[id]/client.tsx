'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AppBottomSheet, ConfirmDialog, EmptyState, Input, PrimaryButton, RouteLoadingView, SecondaryButton, Select, toast, BackButton,
} from '@/components/design-system';
import { ManagedUnitOverview } from '@/components/stake/management/managed-unit-overview';
import { ManagedGroups } from '@/components/stake/management/managed-groups';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { GestaoModuleGuard } from '@/components/stake/management/gestao-module-guard';
import {
  getManagedUnitDetails, inactivateUnit, reactivateUnit, updateUnitFromAdministrativeForm,
  MISSIONARY_COORDINATION_WEEKDAYS, normalizeMissionaryWeekday,
  type ManagedUnitType,
} from '@/lib/services/stake-management';

interface UnitForm {
  name: string;
  unitType: ManagedUnitType | '';
  meetingTime: string;
  meetingLocation: string;
  missionaryCoordinationDay: string;
}

export default function ManagedUnitDetailClient({ unitId }: { unitId: string }) {
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);
  const [, refresh] = useState(0);
  const [editing, setEditing] = useState<UnitForm | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmInactivation, setConfirmInactivation] = useState(false);

  useEffect(() => setMounted(true), []);

  let details: ReturnType<typeof getManagedUnitDetails> | null = null;
  if (mounted) {
    try {
      details = getManagedUnitDetails(stake.id, unitId);
    } catch {
      // O serviço bloqueia unidades fora da Estaca; a tela não expõe dados alheios.
    }
  }

  const saveUnit = () => {
    if (!editing || isSaving) return;
    setIsSaving(true);
    try {
      updateUnitFromAdministrativeForm(stake.id, unitId, {
        name: editing.name,
        unitType: editing.unitType as ManagedUnitType,
        meetingTime: editing.meetingTime,
        meetingLocation: editing.meetingLocation,
        missionaryCoordinationDay: editing.missionaryCoordinationDay,
      });
      setEditing(null);
      refresh(value => value + 1);
      toast.success('Unidade atualizada.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a unidade.');
    } finally {
      setIsSaving(false);
    }
  };

  const closeUnit = () => {
    try {
      inactivateUnit(stake.id, unitId);
      setConfirmInactivation(false);
      refresh(value => value + 1);
      toast.success('Unidade inativada. Os registros foram preservados.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível inativar a unidade.');
    }
  };

  const restoreUnit = () => {
    try {
      reactivateUnit(stake.id, unitId);
      refresh(value => value + 1);
      toast.success('Unidade reativada.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível reativar a unidade.');
    }
  };

  return (
    <GestaoModuleGuard
      cardId="unidades_estaca"
      requiredLevel="edit"
      backHref="/estaca/gestao/unidades"
    >
      <div className="space-y-5">
      <BackButton href="/estaca/gestao/unidades" />
      {!mounted ? (
        <RouteLoadingView variant="detail" title="Carregando unidade..." />
      ) : !details ? (
        <EmptyState
          icon="search_off"
          title="Unidade não encontrada"
          description="Não foi possível encontrar esta unidade na Estaca."
          action={
            <Link
              href="/estaca/gestao/unidades"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl bg-surface-container text-on-surface text-sm font-medium hover:bg-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Voltar para Unidades
            </Link>
          }
        />
      ) : (
        <>
          <ManagedUnitOverview
            details={details}
            onEdit={() => setEditing({
              name: details.unit.name,
              unitType: details.unitType || '',
              meetingTime: details.profile?.sacramentMeeting.time || '',
              meetingLocation: details.profile?.sacramentMeeting.location || '',
              missionaryCoordinationDay: normalizeMissionaryWeekday(details.profile?.missionaryCoordination?.dayOfWeek),
            })}
            onInactivate={() => setConfirmInactivation(true)}
            onReactivate={restoreUnit}
          />
          <ManagedGroups
            stakeId={stake.id}
            unitId={unitId}
            unitActive={details.unit.active !== false}
            groups={details.groups}
            onChanged={() => refresh(value => value + 1)}
          />
        </>
      )}

      <AppBottomSheet
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title="Editar unidade"
        actions={
          <>
            <SecondaryButton onClick={() => setEditing(null)}>Cancelar</SecondaryButton>
            <PrimaryButton onClick={saveUnit} isLoading={isSaving}>Salvar unidade</PrimaryButton>
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            <Input label="Nome" required value={editing.name} onChange={event => setEditing({ ...editing, name: event.target.value })} />
            <Select
              label="Tipo de unidade"
              required
              value={editing.unitType}
              onChange={event => setEditing({ ...editing, unitType: event.target.value as ManagedUnitType })}
              options={[
                { value: '', label: 'Selecione Ala ou Ramo', disabled: true },
                { value: 'ala', label: 'Ala' },
                { value: 'ramo', label: 'Ramo' },
              ]}
            />
            <Input
              label="Horário da reunião principal"
              type="time"
              required
              helperText="Para unidades sem perfil cadastrado, informe o horário ao salvar."
              value={editing.meetingTime}
              onChange={event => setEditing({ ...editing, meetingTime: event.target.value })}
            />
            <Input
              label="Local da reunião principal (opcional)"
              value={editing.meetingLocation}
              onChange={event => setEditing({ ...editing, meetingLocation: event.target.value })}
            />
            <Select
              label="Dia da Coordenação Missionária"
              value={editing.missionaryCoordinationDay}
              onChange={event => setEditing({ ...editing, missionaryCoordinationDay: event.target.value })}
              options={[
                { value: '', label: 'Não definido' },
                ...MISSIONARY_COORDINATION_WEEKDAYS.map(day => ({ value: day, label: day })),
              ]}
            />
          </div>
        )}
      </AppBottomSheet>
      <ConfirmDialog
        isOpen={confirmInactivation}
        title="Inativar unidade?"
        description="Novas frequências e operações de grupos serão bloqueadas. Membros, grupos e registros anteriores serão preservados."
        confirmText="Inativar unidade"
        isDestructive
        onConfirm={closeUnit}
        onCancel={() => setConfirmInactivation(false)}
      />
    </div>
    </GestaoModuleGuard>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AppBottomSheet, Card, ConfirmDialog, Input, PrimaryButton, SecondaryButton, Select, toast,
} from '@/components/design-system';
import { ManagedUnitOverview } from '@/components/stake/management/managed-unit-overview';
import { ManagedGroups } from '@/components/stake/management/managed-groups';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  getManagedUnitDetails, inactivateUnit, reactivateUnit, updateUnitFromAdministrativeForm,
  type ManagedUnitType,
} from '@/lib/services/stake-management';

interface UnitForm {
  name: string;
  unitType: ManagedUnitType | '';
  meetingTime: string;
  meetingLocation: string;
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
    <div className="space-y-5">
      <Link
        href="/estaca/gestao"
        className="inline-flex items-center min-h-11 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Voltar para Gestão
      </Link>
      {mounted && !details ? (
        <Card className="p-6">
          <h1 className="text-xl font-semibold text-on-surface">Unidade indisponível</h1>
          <p className="text-sm text-on-surface-variant mt-2">Não foi possível encontrar esta unidade na Estaca.</p>
        </Card>
      ) : details ? (
        <>
          <ManagedUnitOverview
            details={details}
            onEdit={() => setEditing({
              name: details.unit.name,
              unitType: details.unitType || '',
              meetingTime: details.profile?.sacramentMeeting.time || '',
              meetingLocation: details.profile?.sacramentMeeting.location || '',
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
      ) : <p className="text-sm text-on-surface-variant">Carregando unidade...</p>}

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
  );
}

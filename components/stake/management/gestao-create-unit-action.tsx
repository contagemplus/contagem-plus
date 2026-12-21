'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AppBottomSheet,
  Input,
  PrimaryButton,
  SecondaryButton,
  Select,
  toast,
} from '@/components/design-system';
import { useStakeScope } from './stake-scope-provider';
import {
  createUnitFromAdministrativeForm,
  type ManagedUnitType,
} from '@/lib/services/stake-management';

export function GestaoCreateUnitAction() {
  const { stake } = useStakeScope();
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState<ManagedUnitType>('ala');
  const [meetingTime, setMeetingTime] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');

  const openCreate = () => {
    setName('');
    setUnitType('ala');
    setMeetingTime('');
    setMeetingLocation('');
    setIsCreating(true);
  };

  const saveUnit = () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const unit = createUnitFromAdministrativeForm(stake.id, {
        name,
        unitType,
        meetingTime,
        meetingLocation,
      });
      setIsCreating(false);
      toast.success('Unidade vinculada à Estaca.');
      router.push('/estaca/gestao/unidades/' + encodeURIComponent(unit.id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível adicionar a unidade.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PrimaryButton iconLeft="add" onClick={openCreate}>
        Adicionar unidade
      </PrimaryButton>

      <AppBottomSheet
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        title="Adicionar unidade"
        actions={
          <>
            <SecondaryButton onClick={() => setIsCreating(false)}>Cancelar</SecondaryButton>
            <PrimaryButton onClick={saveUnit} isLoading={isSaving}>
              Criar unidade
            </PrimaryButton>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-on-surface-variant">A unidade será vinculada a {stake.name}.</p>
          <Input
            label="Nome"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ala ou Ramo"
          />
          <Select
            label="Tipo de unidade"
            required
            value={unitType}
            onChange={(event) => setUnitType(event.target.value as ManagedUnitType)}
            options={[
              { value: 'ala', label: 'Ala' },
              { value: 'ramo', label: 'Ramo' },
            ]}
          />
          <Input
            label="Horário da reunião principal"
            helperText="Necessário para criar o perfil da unidade."
            type="time"
            required
            value={meetingTime}
            onChange={(event) => setMeetingTime(event.target.value)}
          />
          <Input
            label="Local da reunião principal (opcional)"
            value={meetingLocation}
            onChange={(event) => setMeetingLocation(event.target.value)}
          />
        </div>
      </AppBottomSheet>
    </>
  );
}

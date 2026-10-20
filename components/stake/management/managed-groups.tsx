'use client';

import React, { useState } from 'react';
import {
  AppBottomSheet, Card, ConfirmDialog, EmptyState, Input, MaterialSymbol,
  PrimaryButton, SecondaryButton, StatusChip, TextButton, toast,
} from '@/components/design-system';
import type { UnitGroup } from '@/lib/types';
import {
  createUnitGroup, inactivateUnitGroup, reactivateUnitGroup, updateUnitGroup,
} from '@/lib/services/stake-management';

interface ManagedGroupListProps {
  groups: UnitGroup[];
  unitActive: boolean;
  onEdit: (group: UnitGroup) => void;
  onInactivate: (group: UnitGroup) => void;
  onReactivate: (group: UnitGroup) => void;
}

export function ManagedGroupList({
  groups, unitActive, onEdit, onInactivate, onReactivate,
}: ManagedGroupListProps) {
  if (!groups.length) {
    return (
      <EmptyState
        icon="groups"
        title="Nenhum grupo vinculado"
        description="Os grupos são reuniões da unidade e compartilham sua lista de membros."
      />
    );
  }

  return (
    <div className="space-y-3">
      {groups.map(group => (
        <Card key={group.id} className="p-4 border border-outline-variant/30 space-y-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 shrink-0 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <MaterialSymbol name="groups" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-on-surface break-words">{group.name}</h3>
                <StatusChip
                  label={group.status === 'active' ? 'Ativo' : 'Encerrado'}
                  variant={group.status === 'active' ? 'success' : 'neutral'}
                />
              </div>
              <p className="mt-1 text-sm text-on-surface-variant">{group.dayOfWeek} · {group.time}</p>
              <p className="mt-1 text-sm text-on-surface-variant">
                Localização: {group.location || 'Não informada'}
              </p>
              {group.onlineUrl && (
                <p className="mt-1 text-sm text-on-surface-variant break-all">Reunião online: {group.onlineUrl}</p>
              )}
            </div>
          </div>
          {unitActive && (
            <div className="flex flex-wrap gap-1 justify-end">
              {group.status === 'active' ? (
                <>
                  <TextButton onClick={() => onEdit(group)}>Editar</TextButton>
                  <TextButton className="text-error" onClick={() => onInactivate(group)}>Encerrar</TextButton>
                </>
              ) : (
                <TextButton onClick={() => onReactivate(group)}>Reativar</TextButton>
              )}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

interface ManagedGroupsProps {
  stakeId: string;
  unitId: string;
  unitActive: boolean;
  groups: UnitGroup[];
  onChanged: () => void;
}

type GroupForm = {
  groupId?: string;
  name: string;
  dayOfWeek: string;
  time: string;
  location: string;
  onlineUrl: string;
};

export function ManagedGroups({ stakeId, unitId, unitActive, groups, onChanged }: ManagedGroupsProps) {
  const [form, setForm] = useState<GroupForm | null>(null);
  const [pendingInactivation, setPendingInactivation] = useState<UnitGroup | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const saveGroup = () => {
    if (!form || isSaving) return;
    setIsSaving(true);
    try {
      if (form.groupId) {
        updateUnitGroup(stakeId, unitId, form.groupId, form);
        toast.success('Grupo atualizado.');
      } else {
        const result = createUnitGroup(stakeId, unitId, form);
        toast.success(result.reactivated ? 'Grupo reativado com o mesmo histórico.' : 'Grupo vinculado adicionado.');
      }
      setForm(null);
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o grupo.');
    } finally {
      setIsSaving(false);
    }
  };

  const closeGroup = () => {
    if (!pendingInactivation) return;
    try {
      inactivateUnitGroup(stakeId, unitId, pendingInactivation.id);
      setPendingInactivation(null);
      onChanged();
      toast.success('Grupo encerrado. O histórico foi preservado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível encerrar o grupo.');
    }
  };

  const restoreGroup = (group: UnitGroup) => {
    try {
      reactivateUnitGroup(stakeId, unitId, group.id);
      onChanged();
      toast.success('Grupo reativado com o mesmo ID e histórico.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível reativar o grupo.');
    }
  };

  return (
    <section aria-label="Grupos vinculados" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-on-surface">Grupos vinculados</h2>
          <p className="text-sm text-on-surface-variant">Reuniões vinculadas à unidade responsável.</p>
        </div>
        {unitActive && (
          <SecondaryButton
            iconLeft="add"
            onClick={() => setForm({ name: '', dayOfWeek: 'Domingo', time: '', location: '', onlineUrl: '' })}
          >
            Adicionar grupo
          </SecondaryButton>
        )}
      </div>
      <ManagedGroupList
        groups={groups}
        unitActive={unitActive}
        onEdit={group => setForm({
          groupId: group.id,
          name: group.name,
          dayOfWeek: group.dayOfWeek,
          time: group.time,
          location: group.location,
          onlineUrl: group.onlineUrl || '',
        })}
        onInactivate={setPendingInactivation}
        onReactivate={restoreGroup}
      />

      <AppBottomSheet
        isOpen={form !== null}
        onClose={() => setForm(null)}
        title={form?.groupId ? 'Editar grupo vinculado' : 'Adicionar grupo vinculado'}
        actions={
          <>
            <SecondaryButton onClick={() => setForm(null)}>Cancelar</SecondaryButton>
            <PrimaryButton onClick={saveGroup} isLoading={isSaving}>Salvar grupo</PrimaryButton>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <Input label="Nome" required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Dia" required value={form.dayOfWeek} onChange={event => setForm({ ...form, dayOfWeek: event.target.value })} />
              <Input label="Horário" required type="time" value={form.time} onChange={event => setForm({ ...form, time: event.target.value })} />
            </div>
            <Input label="Localização" value={form.location} onChange={event => setForm({ ...form, location: event.target.value })} />
            <Input label="Link da reunião (opcional)" type="url" value={form.onlineUrl} onChange={event => setForm({ ...form, onlineUrl: event.target.value })} />
          </div>
        )}
      </AppBottomSheet>
      <ConfirmDialog
        isOpen={pendingInactivation !== null}
        title="Encerrar grupo vinculado?"
        description="Novos lançamentos serão bloqueados. O grupo, as designações antigas e todo o histórico continuarão disponíveis."
        confirmText="Encerrar grupo"
        isDestructive
        onConfirm={closeGroup}
        onCancel={() => setPendingInactivation(null)}
      />
    </section>
  );
}

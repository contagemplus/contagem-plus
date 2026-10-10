'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  AppBottomSheet, Card, Checkbox, ConfirmDialog, FilterChip, Input, MaterialSymbol,
  MetricCard, PrimaryButton, SecondaryButton, Select, StatusChip, TextArea, toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  StewardshipAssignmentList, formatStewardshipDate,
} from '@/components/stake/management/stewardship-assignment-list';
import {
  completeStakeAssignment, createStakeAssignment, getStakeStewardshipOverview,
  updateStakeAssignment, type StakeAssignmentDetails,
} from '@/lib/services/stake-assignments';

interface AssignmentForm {
  assignmentId?: string;
  memberId: string;
  title: string;
  responsibilityType: string;
  relatedUnitIds: string[];
  relatedOrganizationId: string;
  startDate: string;
  notes: string;
}

function newAssignmentForm(): AssignmentForm {
  return {
    memberId: '', title: '', responsibilityType: 'unidade', relatedUnitIds: [],
    relatedOrganizationId: '', startDate: new Date().toISOString().slice(0, 10), notes: '',
  };
}

export default function StakeStewardshipsPage() {
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey(k => k + 1);
  const [view, setView] = useState<'active' | 'history'>('active');
  const [form, setForm] = useState<AssignmentForm | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<StakeAssignmentDetails | null>(null);
  const [pendingCompletion, setPendingCompletion] = useState<StakeAssignmentDetails | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => setMounted(true), []);

  const overview = useMemo(() => {
    void refreshKey;
    return mounted ? getStakeStewardshipOverview(stake.id) : {
      activeAssignments: [], completedAssignments: [], members: [], units: [], organizations: [],
      metrics: {
        activeLeadersCount: 0, accompaniedUnitsCount: 0,
        accompaniedOrganizationsCount: 0, activeAssignmentsCount: 0,
      },
    };
  }, [mounted, stake.id, refreshKey]);

  const openEdit = (details: StakeAssignmentDetails) => {
    const { assignment } = details;
    setForm({
      assignmentId: assignment.id,
      memberId: assignment.memberId,
      title: assignment.title,
      responsibilityType: assignment.responsibilityType,
      relatedUnitIds: [...(assignment.relatedUnitIds || [])],
      relatedOrganizationId: assignment.relatedOrganizationId || '',
      startDate: assignment.startDate,
      notes: assignment.notes || '',
    });
  };

  const toggleUnit = (unitId: string, selected: boolean) => {
    if (!form) return;
    setForm({
      ...form,
      relatedUnitIds: selected
        ? [...form.relatedUnitIds, unitId]
        : form.relatedUnitIds.filter(id => id !== unitId),
    });
  };

  const saveAssignment = () => {
    if (!form || isSaving) return;
    setIsSaving(true);
    try {
      if (form.assignmentId) {
        updateStakeAssignment(stake.id, form.assignmentId, {
          title: form.title,
          responsibilityType: form.responsibilityType,
          relatedUnitIds: form.relatedUnitIds,
          relatedOrganizationId: form.relatedOrganizationId,
          notes: form.notes,
        });
        toast.success('Mordomia atualizada.');
      } else {
        createStakeAssignment(stake.id, {
          memberId: form.memberId,
          title: form.title,
          responsibilityType: form.responsibilityType,
          relatedUnitIds: form.relatedUnitIds,
          relatedOrganizationId: form.relatedOrganizationId || undefined,
          startDate: form.startDate,
          notes: form.notes,
        });
        toast.success('Mordomia cadastrada.');
      }
      setForm(null);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a mordomia.');
    } finally {
      setIsSaving(false);
    }
  };

  const completeAssignment = () => {
    if (!pendingCompletion) return;
    try {
      completeStakeAssignment(stake.id, pendingCompletion.assignment.id);
      setPendingCompletion(null);
      setSelectedDetails(null);
      refresh();
      toast.success('Mordomia concluída e preservada no histórico.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a mordomia.');
    }
  };

  const metrics = overview.metrics;
  const visibleAssignments = view === 'active'
    ? overview.activeAssignments
    : overview.completedAssignments;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="space-y-4">
        <Link
          href="/estaca/sumo"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MaterialSymbol name="arrow_back" size={19} />
          Voltar para Home do SUMO
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">{stake.name}</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-management">Mordomias e Acompanhamento</h1>
            <p className="text-sm sm:text-base text-on-surface-variant">
              Responsabilidades dos líderes e acompanhamento das unidades
            </p>
          </div>
          <PrimaryButton iconLeft="add" onClick={() => setForm(newAssignmentForm())}>Nova designação</PrimaryButton>
        </div>
      </header>

      <section aria-label="Resumo executivo das mordomias" className="space-y-3">
        <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-on-surface-variant">Resumo executivo</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <MetricCard label="Conselheiros com designações ativas" value={metrics.activeLeadersCount} icon="supervisor_account" description="Líderes com responsabilidades vigentes" />
          <MetricCard label="Unidades acompanhadas" value={metrics.accompaniedUnitsCount} icon="apartment" description="Unidades presentes nas designações" />
          <MetricCard label="Organizações acompanhadas" value={metrics.accompaniedOrganizationsCount} icon="groups" description="Organizações relacionadas" />
          <MetricCard label="Designações ativas" value={metrics.activeAssignmentsCount} icon="assignment_ind" description="Responsabilidades administrativas" />
        </div>
      </section>

      <section aria-label="Lista de mordomias" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">Mordomias</h2>
            <p className="text-sm text-on-surface-variant">Responsabilidades administrativas vinculadas à Estaca.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Status das mordomias">
            <FilterChip label={`Ativas (${overview.activeAssignments.length})`} isSelected={view === 'active'} onClick={() => setView('active')} />
            <FilterChip label={`Histórico (${overview.completedAssignments.length})`} isSelected={view === 'history'} onClick={() => setView('history')} />
          </div>
        </div>
        {mounted ? (
          <StewardshipAssignmentList
            assignments={visibleAssignments}
            historical={view === 'history'}
            onView={setSelectedDetails}
            onEdit={openEdit}
            onComplete={setPendingCompletion}
          />
        ) : (
          <Card className="p-5 text-sm text-on-surface-variant">Carregando mordomias...</Card>
        )}
      </section>

      {selectedDetails !== null && (
        <AppBottomSheet
          isOpen={selectedDetails !== null}
          onClose={() => setSelectedDetails(null)}
          title="Detalhe da mordomia"
          actions={selectedDetails?.assignment.status === 'active' ? (
            <>
              <SecondaryButton onClick={() => setSelectedDetails(null)}>Fechar</SecondaryButton>
              <PrimaryButton onClick={() => {
                const details = selectedDetails;
                setSelectedDetails(null);
                openEdit(details);
              }}>Editar</PrimaryButton>
            </>
          ) : <SecondaryButton onClick={() => setSelectedDetails(null)}>Fechar</SecondaryButton>}
        >
          {selectedDetails && (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-on-surface">{selectedDetails.assignment.title}</h3>
                  <StatusChip
                    label={selectedDetails.assignment.status === 'active' ? 'Ativa' : 'Concluída'}
                    variant={selectedDetails.assignment.status === 'active' ? 'success' : 'neutral'}
                  />
                </div>
                <p className="mt-2 font-medium text-on-surface">{selectedDetails.member.fullName}</p>
                <p className="text-sm text-on-surface-variant">
                  Unidade de origem: {selectedDetails.memberHomeUnit?.name || 'Não localizada'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <Card className="p-3 bg-surface-container-low">
                  <span className="text-on-surface-variant">Data de início</span>
                  <p className="font-semibold text-on-surface">{formatStewardshipDate(selectedDetails.assignment.startDate)}</p>
                </Card>
                <Card className="p-3 bg-surface-container-low">
                  <span className="text-on-surface-variant">Organização relacionada</span>
                  <p className="font-semibold text-on-surface">{selectedDetails.relatedOrganization?.name || 'Nenhuma organização vinculada'}</p>
                </Card>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Unidades acompanhadas</h4>
                <p className="mt-1 text-sm text-on-surface-variant">
                  {selectedDetails.relatedUnits.length > 0
                    ? selectedDetails.relatedUnits.map(unit => unit.name).join(', ')
                    : 'Nenhuma unidade vinculada'}
                </p>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Observações administrativas</h4>
                <p className="mt-1 whitespace-pre-line rounded-xl bg-surface-container-low p-3 text-sm text-on-surface-variant">
                  {selectedDetails.assignment.notes || 'Nenhuma observação cadastrada.'}
                </p>
              </div>
            </div>
          )}
        </AppBottomSheet>
      )}

      {form !== null && (
        <AppBottomSheet
          isOpen={form !== null}
          onClose={() => setForm(null)}
          title={form?.assignmentId ? 'Editar mordomia' : 'Nova designação'}
          actions={(
            <>
              <SecondaryButton onClick={() => setForm(null)}>Cancelar</SecondaryButton>
              <PrimaryButton onClick={saveAssignment} isLoading={isSaving}>Salvar</PrimaryButton>
            </>
          )}
        >
          {form && (
            <div className="space-y-4">
              <Select
                label="Responsável"
                required
                disabled={Boolean(form.assignmentId)}
                value={form.memberId}
                onChange={event => setForm({ ...form, memberId: event.target.value })}
                options={[
                  { value: '', label: 'Selecione um membro da Estaca' },
                  ...overview.members.map(member => ({
                    value: member.id, label: `${member.name} (${member.unitName})`,
                  })),
                ]}
              />
              <Input label="Responsabilidade" required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="Acompanhamento da Ala Barreiro" />
              <Select
                label="Tipo de responsabilidade"
                value={form.responsibilityType}
                onChange={event => setForm({ ...form, responsibilityType: event.target.value })}
                options={[
                  { value: 'unidade', label: 'Acompanhamento de unidade' },
                  { value: 'organizacao', label: 'Acompanhamento de organização' },
                  { value: 'projeto', label: 'Designação administrativa' },
                  { value: 'outro', label: 'Outra responsabilidade' },
                ]}
              />
              {!form.assignmentId && (
                <Input label="Data de início" type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} />
              )}
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-on-surface">Unidades acompanhadas</h4>
                {overview.units.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-outline-variant p-3">
                    {overview.units.map(unit => (
                      <Checkbox
                        key={unit.id}
                        label={unit.name}
                        checked={form.relatedUnitIds.includes(unit.id)}
                        onChange={event => toggleUnit(unit.id, event.target.checked)}
                      />
                    ))}
                  </div>
                ) : <p className="text-sm text-on-surface-variant">Nenhuma unidade vinculada</p>}
              </div>
              <Select
                label="Organização relacionada"
                value={form.relatedOrganizationId}
                onChange={event => setForm({ ...form, relatedOrganizationId: event.target.value })}
                options={[
                  { value: '', label: 'Nenhuma organização específica' },
                  ...overview.organizations.map(organization => ({ value: organization.id, label: organization.name })),
                ]}
              />
              <TextArea label="Observações administrativas" value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} />
            </div>
          )}
        </AppBottomSheet>
      )}

      {pendingCompletion !== null && (
        <ConfirmDialog
          isOpen={pendingCompletion !== null}
          title="Concluir mordomia?"
          description="A responsabilidade será encerrada e preservada no histórico administrativo. Nenhum registro será excluído."
          confirmText="Concluir mordomia"
          onConfirm={completeAssignment}
          onCancel={() => setPendingCompletion(null)}
        />
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  IconBadge,
  Input,
  Select,
  ConfirmDialog,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getStakeConferenceDetail,
  saveConferenceAssignment,
  deleteConferenceAssignment,
  saveStakeConferenceTransmission,
  STANDARD_CONFERENCE_RESPONSIBILITIES,
  canManageStakeConference,
} from '@/lib/services/stake-conferences';
import { getCouncilPotentialAttendees } from '@/lib/services/stake-council';
import { db } from '@/lib/storage';
import { cn } from '@/lib/utils';
import type { ConferenceAssignment, StakeConferenceTransmissionUnit, Unit } from '@/lib/types';

export default function ConferenceResponsibilitiesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  const { stake, units: stakeUnits } = useStakeScope();
  const { user } = useAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Modais
  const [addRespModalOpen, setAddRespModalOpen] = useState(false);
  const [newRespTitle, setNewRespTitle] = useState('');
  const [newRespNotes, setNewRespNotes] = useState('');

  // Atribuição de líderes
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [assignLeaderModalOpen, setAssignLeaderModalOpen] = useState(false);
  const [selectedLeaderMemberId, setSelectedLeaderMemberId] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = mounted ? canManageStakeConference(user) : true;

  const detail = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey]);

  const conference = detail?.conference;
  const assignments = detail?.assignments || [];
  const transmissions = detail?.transmissions || [];

  // Líderes disponíveis do Sumo Conselho e Presidência (sem cadastros duplicados)
  const potentialLeaders = useMemo(() => {
    if (!mounted || !stakeId) return [];
    return getCouncilPotentialAttendees(stakeId);
  }, [mounted, stakeId]);

  // Unidades ativas da estaca
  const activeUnits = useMemo(() => {
    if (stakeUnits && stakeUnits.length > 0) {
      return stakeUnits.filter((u) => u.active !== false);
    }
    return db.getUnits().filter((u) => u.active !== false);
  }, [stakeUnits]);

  // Mapa de transmissão por unitId
  const transmissionMap = useMemo(() => {
    const map = new Map<string, StakeConferenceTransmissionUnit>();
    transmissions.forEach((t) => map.set(t.unitId, t));
    return map;
  }, [transmissions]);

  // Adicionar nova responsabilidade personalizada
  const handleAddResponsibility = () => {
    if (!newRespTitle.trim()) {
      toast.error('Informe o nome da responsabilidade.');
      return;
    }
    try {
      saveConferenceAssignment({
        conferenceId,
        type: newRespTitle.trim(),
        notes: newRespNotes.trim(),
        leaderIds: [],
        leaderNames: [],
      });
      setNewRespTitle('');
      setNewRespNotes('');
      setAddRespModalOpen(false);
      toast.success('Responsabilidade adicionada com sucesso!');
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao adicionar responsabilidade.');
    }
  };

  // Excluir responsabilidade
  const handleDeleteResponsibility = (assignmentId: string) => {
    try {
      deleteConferenceAssignment(assignmentId);
      toast.success('Responsabilidade removida.');
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao remover responsabilidade.');
    }
  };

  // Abrir modal para vincular líder à responsabilidade
  const handleOpenAssignLeader = (assignmentId: string) => {
    setEditingAssignmentId(assignmentId);
    setSelectedLeaderMemberId(potentialLeaders[0]?.memberId || '');
    setAssignLeaderModalOpen(true);
  };

  // Confirmar adição de líder
  const handleConfirmAddLeader = () => {
    if (!editingAssignmentId || !selectedLeaderMemberId) return;
    const assignment = assignments.find((a) => a.id === editingAssignmentId);
    if (!assignment) return;

    const leaderObj = potentialLeaders.find((l) => l.memberId === selectedLeaderMemberId);
    if (!leaderObj) return;

    const currentLeaderIds = assignment.leaderIds || (assignment.leaderId ? [assignment.leaderId] : []);
    const currentLeaderNames = assignment.leaderNames || (assignment.leaderName ? [assignment.leaderName] : []);

    if (currentLeaderIds.includes(leaderObj.memberId)) {
      toast.error('Este líder já está designado para esta responsabilidade.');
      return;
    }

    try {
      saveConferenceAssignment({
        ...assignment,
        leaderIds: [...currentLeaderIds, leaderObj.memberId],
        leaderNames: [...currentLeaderNames, leaderObj.name],
      });
      toast.success(`${leaderObj.name} designado com sucesso!`);
      setAssignLeaderModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao salvar designação.');
    }
  };

  // Remover líder de uma responsabilidade
  const handleRemoveLeader = (assignment: ConferenceAssignment, leaderIndex: number) => {
    const currentLeaderIds = assignment.leaderIds || (assignment.leaderId ? [assignment.leaderId] : []);
    const currentLeaderNames = assignment.leaderNames || (assignment.leaderName ? [assignment.leaderName] : []);

    const updatedIds = currentLeaderIds.filter((_, idx) => idx !== leaderIndex);
    const updatedNames = currentLeaderNames.filter((_, idx) => idx !== leaderIndex);

    try {
      saveConferenceAssignment({
        ...assignment,
        leaderIds: updatedIds,
        leaderNames: updatedNames,
      });
      toast.success('Responsável removido da designação.');
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao atualizar designação.');
    }
  };

  // Alterar status de transmissão de uma unidade
  const handleToggleTransmission = (unitId: string, isTransmission: boolean) => {
    try {
      saveStakeConferenceTransmission({
        conferenceId,
        unitId,
        isTransmission,
      });
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao atualizar unidade.');
    }
  };

  // Definir líder responsável da transmissão
  const handleSetTransmissionLeader = (unitId: string, leaderMemberId: string) => {
    const leaderObj = potentialLeaders.find((l) => l.memberId === leaderMemberId);
    try {
      saveStakeConferenceTransmission({
        conferenceId,
        unitId,
        isTransmission: true,
        responsibleLeaderId: leaderMemberId || undefined,
        responsibleLeaderName: leaderObj?.name || undefined,
      });
      toast.success(`Responsável da transmissão atualizado para ${leaderObj?.name || 'nenhum'}.`);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao atualizar líder responsável.');
    }
  };

  if (!mounted || !conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <Card className="p-8 text-center text-on-surface-variant text-sm">
          Carregando responsabilidades...
        </Card>
      </div>
    );
  }

  // Contagens de transmissão
  const transmissionUnits = activeUnits.filter((u) => transmissionMap.get(u.id)?.isTransmission);
  const inPersonUnits = activeUnits.filter((u) => !transmissionMap.get(u.id)?.isTransmission);

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Topo da Página */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/20">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-management">
            {conference.title}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight mt-0.5">
            Responsabilidades e Designações
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Distribuição de tarefas do Sumo Conselho e acompanhamento das capelas em transmissão.
          </p>
        </div>

        {canManage && (
          <PrimaryButton
            type="button"
            onClick={() => setAddRespModalOpen(true)}
            iconLeft="add"
            className="text-xs sm:text-sm font-semibold shrink-0"
          >
            Nova responsabilidade
          </PrimaryButton>
        )}
      </header>

      {/* SEÇÃO 1: DESIGNAÇÕES DO SUMO CONSELHO */}
      <section className="space-y-3 pt-1">
        <div className="flex items-center gap-2.5">
          <IconBadge icon="assignment_ind" variant="management" size="sm" />
          <h2 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
            Designações do Sumo Conselho
          </h2>
        </div>

        {assignments.length === 0 ? (
          <Card className="p-8 text-center border-dashed border-outline-variant/40 space-y-3">
            <p className="font-semibold text-sm text-on-surface">Nenhuma responsabilidade configurada</p>
            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
              Adicione as responsabilidades necessárias para a organização da conferência.
            </p>
            {canManage && (
              <PrimaryButton type="button" onClick={() => setAddRespModalOpen(true)} iconLeft="add">
                Adicionar Responsabilidade
              </PrimaryButton>
            )}
          </Card>
        ) : (
          <div className="grid gap-3">
            {assignments.map((assignment) => {
              const leaderNames = assignment.leaderNames || (assignment.leaderName ? [assignment.leaderName] : []);

              return (
                <Card
                  key={assignment.id}
                  className="p-4 sm:p-5 bg-surface border border-outline-variant/30 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-bold text-base sm:text-lg text-on-surface">
                        {assignment.type}
                      </h3>
                      {assignment.notes && (
                        <p className="text-xs text-on-surface-variant">{assignment.notes}</p>
                      )}
                    </div>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeleteResponsibility(assignment.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant/70 hover:text-error hover:bg-error/10 transition-colors cursor-pointer shrink-0"
                        title="Remover responsabilidade"
                        aria-label="Remover responsabilidade"
                      >
                        <MaterialSymbol name="delete" size={18} />
                      </button>
                    )}
                  </div>

                  {/* Lista de Líderes Designados */}
                  <div className="pt-2 border-t border-outline-variant/15 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-on-surface-variant mr-1">
                      Responsáveis:
                    </span>

                    {leaderNames.length === 0 ? (
                      <span className="text-xs text-on-surface-variant italic">
                        Nenhum responsável designado ainda.
                      </span>
                    ) : (
                      leaderNames.map((name, idx) => (
                        <span
                          key={`${name}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-management/10 text-management border border-management/20"
                        >
                          <MaterialSymbol name="person" size={14} />
                          <span>{name}</span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLeader(assignment, idx)}
                              className="w-4 h-4 rounded-full flex items-center justify-center text-management hover:text-error hover:bg-error/10 transition-colors ml-0.5 cursor-pointer"
                              title="Remover líder"
                              aria-label="Remover líder"
                            >
                              <MaterialSymbol name="close" size={12} />
                            </button>
                          )}
                        </span>
                      ))
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleOpenAssignLeader(assignment.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors cursor-pointer border border-outline-variant/30"
                      >
                        <MaterialSymbol name="add" size={14} />
                        <span>Designar líder</span>
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* SEÇÃO 2: UNIDADES COM TRANSMISSÃO */}
      <section className="space-y-3 pt-4">
        <div className="flex items-center gap-2.5">
          <IconBadge icon="cast" variant="primary" size="sm" />
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
              Unidades e Transmissão da Sessão Geral
            </h2>
            <p className="text-xs text-on-surface-variant">
              Defina quais unidades assistirão presencialmente na sede e quais acompanharão por transmissão em suas próprias capelas.
            </p>
          </div>
        </div>

        {/* Resumo da Distribuição */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-xs text-on-surface-variant font-semibold">Presencial na Sede</span>
              <p className="text-lg font-extrabold text-on-surface tabular-nums">
                {inPersonUnits.length} {inPersonUnits.length === 1 ? 'unidade' : 'unidades'}
              </p>
            </div>
            <IconBadge icon="domain" variant="neutral" size="sm" />
          </div>

          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-xs text-purple-900 font-semibold">Por Transmissão</span>
              <p className="text-lg font-extrabold text-purple-900 tabular-nums">
                {transmissionUnits.length} {transmissionUnits.length === 1 ? 'capela' : 'capelas'}
              </p>
            </div>
            <IconBadge icon="tv" variant="purple" size="sm" />
          </div>
        </div>

        {/* Tabela de Unidades */}
        <Card className="divide-y divide-outline-variant/20 bg-surface border border-outline-variant/30 overflow-hidden">
          {activeUnits.map((u) => {
            const transInfo = transmissionMap.get(u.id);
            const isTransmission = transInfo?.isTransmission ?? false;

            return (
              <div
                key={u.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-lowest/50 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm sm:text-base text-on-surface">
                      {u.name}
                    </span>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide',
                        isTransmission
                          ? 'bg-purple-50 text-purple-900 border border-purple-200'
                          : 'bg-primary/10 text-primary border border-primary/20'
                      )}
                    >
                      {isTransmission ? 'Transmissão na Capela' : 'Presencial na Sede'}
                    </span>
                  </div>

                  {isTransmission && (
                    <div className="text-xs text-on-surface-variant flex items-center gap-1.5">
                      <MaterialSymbol name="person" size={15} className="text-management" />
                      <span>
                        Sumo Conselho responsável:{' '}
                        <strong>{transInfo?.responsibleLeaderName || 'Não designado'}</strong>
                      </span>
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
                    {/* Toggle de Modalidade */}
                    <div className="flex rounded-lg border border-outline-variant/30 p-0.5 bg-surface-container-low shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleTransmission(u.id, false)}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer',
                          !isTransmission
                            ? 'bg-primary/15 text-primary border border-primary/30 shadow-xs'
                            : 'text-on-surface-variant hover:text-on-surface'
                        )}
                      >
                        Sede
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTransmission(u.id, true)}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer',
                          isTransmission
                            ? 'bg-purple-100 text-purple-900 border border-purple-300 shadow-xs'
                            : 'text-on-surface-variant hover:text-on-surface'
                        )}
                      >
                        Transmissão
                      </button>
                    </div>

                    {/* Seletor de Líder do Sumo Conselho para Capela em Transmissão */}
                    {isTransmission && (
                      <div className="w-full sm:w-56">
                        <select
                          value={transInfo?.responsibleLeaderId || ''}
                          onChange={(e) => handleSetTransmissionLeader(u.id, e.target.value)}
                          className="w-full text-xs font-semibold p-1.5 rounded-lg border border-outline-variant/40 bg-surface text-on-surface focus:outline-none focus:border-management"
                        >
                          <option value="">Selecione o líder...</option>
                          {potentialLeaders.map((lead) => (
                            <option key={lead.memberId} value={lead.memberId}>
                              {lead.name} ({lead.callingTitle || 'Sumo Conselho'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      </section>

      {/* DIÁLOGO: NOVA RESPONSABILIDADE */}
      <AppDialog
        isOpen={addRespModalOpen}
        onClose={() => setAddRespModalOpen(false)}
        title="Nova Responsabilidade do Sumo Conselho"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <Input
            label="Nome da Responsabilidade"
            placeholder="Ex: Água e copos, Estacionamento, Recepção"
            value={newRespTitle}
            onChange={(e) => setNewRespTitle(e.target.value)}
          />

          <Input
            label="Orientações e Observações (Opcional)"
            placeholder="Ex: Chegar com 40 minutos de antecedência"
            value={newRespNotes}
            onChange={(e) => setNewRespNotes(e.target.value)}
          />

          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
              Sugestões Rápidas
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STANDARD_CONFERENCE_RESPONSIBILITIES.map((resp) => (
                <button
                  key={resp}
                  type="button"
                  onClick={() => setNewRespTitle(resp)}
                  className="px-2.5 py-1 rounded-full text-xs font-medium bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors cursor-pointer border border-outline-variant/30"
                >
                  {resp}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
            <SecondaryButton type="button" onClick={() => setAddRespModalOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="button" onClick={handleAddResponsibility}>
              Adicionar
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      {/* DIÁLOGO: DESIGNAR LÍDER EXISTENTE */}
      <AppDialog
        isOpen={assignLeaderModalOpen}
        onClose={() => setAssignLeaderModalOpen(false)}
        title="Designar Membro do Sumo Conselho"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs text-on-surface-variant">
            Selecione um dos líderes cadastrados da Estaca para assumir esta responsabilidade:
          </p>

          <Select
            label="Líder do Sumo Conselho / Presidência"
            value={selectedLeaderMemberId}
            onChange={(e) => setSelectedLeaderMemberId(e.target.value)}
            options={potentialLeaders.map((lead) => ({
              value: lead.memberId,
              label: `${lead.name} — ${lead.callingTitle || 'Líder da Estaca'}`,
            }))}
          />

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
            <SecondaryButton type="button" onClick={() => setAssignLeaderModalOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="button" onClick={handleConfirmAddLeader}>
              Designar Líder
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>
    </div>
  );
}

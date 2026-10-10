'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Card,
  MaterialSymbol,
  PageHeader,
  EmptyState,
  AppBottomSheet,
  ConfirmDialog,
  Input,
  Select,
  TextArea,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  getStakeLeadershipSummary,
  formatLeadershipDateDisplay,
  getStakeEligibleMembers,
  getStakeUnitsList,
  type StakeLeadershipSummary,
  type PresidencyCallingItem,
  type HighCouncilCallingItem,
  type LeadershipAssignmentItem,
  type StakeEligibleMemberOption,
  type StakeUnitOption,
} from '@/lib/services/stake-leadership';
import {
  listStakeOrganizations,
} from '@/lib/services/stake-organizations';
import {
  createStakeCalling,
  releaseStakeCalling,
} from '@/lib/services/stake-callings';
import {
  createStakeAssignment,
  completeStakeAssignment,
} from '@/lib/services/stake-assignments';
import type { StakeOrganization } from '@/lib/types';

export type StakeResponsibilityType = 'unidade' | 'organizacao' | 'projeto' | 'outro';

type LeadershipTabFilter = 'all' | 'presidency' | 'highCouncil' | 'assignments';

export default function StakeLeadershipPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);

  // Dados consolidados da liderança
  const [summary, setSummary] = useState<StakeLeadershipSummary>({
    presidency: [],
    highCouncil: [],
    assignments: [],
  });
  const [organizations, setOrganizations] = useState<StakeOrganization[]>([]);
  const [eligibleMembers, setEligibleMembers] = useState<StakeEligibleMemberOption[]>([]);
  const [stakeUnits, setStakeUnits] = useState<StakeUnitOption[]>([]);

  // Filtros e busca
  const [activeTab, setActiveTab] = useState<LeadershipTabFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Estados dos modais / bottom sheets
  const [isCallingSheetOpen, setIsCallingSheetOpen] = useState(false);
  const [callingOrgId, setCallingOrgId] = useState('');
  const [callingMemberId, setCallingMemberId] = useState('');
  const [callingTitle, setCallingTitle] = useState('');
  const [callingSustainedAt, setCallingSustainedAt] = useState('');
  const [callingNotes, setCallingNotes] = useState('');
  const [callingSubmitting, setCallingSubmitting] = useState(false);

  const [isAssignmentSheetOpen, setIsAssignmentSheetOpen] = useState(false);
  const [assignmentMemberId, setAssignmentMemberId] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentType, setAssignmentType] = useState<StakeResponsibilityType>('unidade');
  const [assignmentUnitId, setAssignmentUnitId] = useState('');
  const [assignmentOrgId, setAssignmentOrgId] = useState('');
  const [assignmentStartDate, setAssignmentStartDate] = useState('');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [assignmentSubmitting, setAssignmentSubmitting] = useState(false);

  // Estados de confirmação
  const [releaseDialogState, setReleaseDialogState] = useState<{
    isOpen: boolean;
    callingId: string;
    memberName: string;
    title: string;
  }>({
    isOpen: false,
    callingId: '',
    memberName: '',
    title: '',
  });

  const [completeAssignmentDialogState, setCompleteAssignmentDialogState] = useState<{
    isOpen: boolean;
    assignmentId: string;
    title: string;
  }>({
    isOpen: false,
    assignmentId: '',
    title: '',
  });

  // Carrega e atualiza o resumo completo de liderança
  const loadLeadershipData = useCallback(() => {
    if (!stake?.id) return;

    try {
      const data = getStakeLeadershipSummary(stake.id);
      setSummary(data);

      const orgs = listStakeOrganizations(stake.id, { status: 'active' });
      setOrganizations(orgs);

      const members = getStakeEligibleMembers(stake.id);
      setEligibleMembers(members);

      const units = getStakeUnitsList(stake.id);
      setStakeUnits(units);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao carregar dados da liderança da Estaca.');
    }
  }, [stake]);

  useEffect(() => {
    setMounted(true);
    loadLeadershipData();
  }, [loadLeadershipData]);

  // Abre bottom sheet para chamado com organização opcional pré-selecionada
  const handleOpenCallingSheet = (preferredOrgId?: string) => {
    const defaultOrg = preferredOrgId ||
      organizations.find(o => o.type === 'presidencia_estaca')?.id ||
      organizations[0]?.id ||
      '';

    setCallingOrgId(defaultOrg);
    setCallingMemberId('');
    setCallingTitle('');
    setCallingSustainedAt(new Date().toISOString().slice(0, 10));
    setCallingNotes('');
    setIsCallingSheetOpen(true);
  };

  // Abre bottom sheet para designação
  const handleOpenAssignmentSheet = () => {
    setAssignmentMemberId('');
    setAssignmentTitle('');
    setAssignmentType('unidade');
    setAssignmentUnitId(stakeUnits[0]?.id || '');
    setAssignmentOrgId('');
    setAssignmentStartDate(new Date().toISOString().slice(0, 10));
    setAssignmentNotes('');
    setIsAssignmentSheetOpen(true);
  };

  // Submissão de novo chamado
  const handleSaveCalling = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stake?.id) return;

    if (!callingOrgId) {
      toast.error('Selecione uma organização da Estaca.');
      return;
    }
    if (!callingMemberId) {
      toast.error('Selecione um membro para o chamado.');
      return;
    }
    if (!callingTitle.trim()) {
      toast.error('Informe o cargo ou título do chamado.');
      return;
    }

    try {
      setCallingSubmitting(true);
      createStakeCalling(stake.id, {
        organizationId: callingOrgId,
        memberId: callingMemberId,
        title: callingTitle.trim(),
        sustainedAt: callingSustainedAt || undefined,
        notes: callingNotes.trim() || undefined,
      });

      toast.success('Chamado registrado com sucesso.');
      setIsCallingSheetOpen(false);
      loadLeadershipData();
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível registrar o chamado.');
    } finally {
      setCallingSubmitting(false);
    }
  };

  // Confirmação de desobrigação de chamado
  const handleConfirmReleaseCalling = () => {
    if (!stake?.id || !releaseDialogState.callingId) return;

    try {
      releaseStakeCalling(stake.id, releaseDialogState.callingId, {
        releasedAt: new Date().toISOString(),
        notes: 'Desobrigado pela administração da Estaca',
      });
      toast.success(`Chamado de ${releaseDialogState.memberName} desobrigado com sucesso.`);
      setReleaseDialogState(prev => ({ ...prev, isOpen: false }));
      loadLeadershipData();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao desobrigar chamado.');
    }
  };

  // Submissão de nova designação
  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stake?.id) return;

    if (!assignmentMemberId) {
      toast.error('Selecione o membro responsável pela designação.');
      return;
    }
    if (!assignmentTitle.trim()) {
      toast.error('Informe o título da responsabilidade.');
      return;
    }

    try {
      setAssignmentSubmitting(true);
      createStakeAssignment(stake.id, {
        memberId: assignmentMemberId,
        title: assignmentTitle.trim(),
        responsibilityType: assignmentType,
        relatedUnitIds: assignmentUnitId ? [assignmentUnitId] : undefined,
        relatedOrganizationId: assignmentOrgId || undefined,
        startDate: assignmentStartDate || undefined,
        notes: assignmentNotes.trim() || undefined,
      });

      toast.success('Designação registrada com sucesso.');
      setIsAssignmentSheetOpen(false);
      loadLeadershipData();
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível registrar a designação.');
    } finally {
      setAssignmentSubmitting(false);
    }
  };

  // Confirmação de conclusão de designação
  const handleConfirmCompleteAssignment = () => {
    if (!stake?.id || !completeAssignmentDialogState.assignmentId) return;

    try {
      completeStakeAssignment(stake.id, completeAssignmentDialogState.assignmentId, {
        endDate: new Date().toISOString().slice(0, 10),
      });
      toast.success('Designação concluída com sucesso.');
      setCompleteAssignmentDialogState(prev => ({ ...prev, isOpen: false }));
      loadLeadershipData();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao concluir designação.');
    }
  };

  // IDs de organizações-chave para atalhos
  const presidencyOrg = useMemo(() => organizations.find(
    o => o.type === 'presidencia_estaca' || o.name.toLowerCase().includes('presid')
  ), [organizations]);
  const highCouncilOrg = useMemo(() => organizations.find(
    o => o.type === 'sumo_conselho' || o.name.toLowerCase().includes('sumo')
  ), [organizations]);

  // Filtro por busca
  const query = searchQuery.trim().toLowerCase();
  const filteredPresidency = useMemo(() => {
    if (!query) return summary.presidency;
    return summary.presidency.filter(
      p =>
        p.memberName.toLowerCase().includes(query) ||
        p.title.toLowerCase().includes(query) ||
        p.unitName.toLowerCase().includes(query)
    );
  }, [summary.presidency, query]);

  const filteredHighCouncil = useMemo(() => {
    if (!query) return summary.highCouncil;
    return summary.highCouncil.filter(
      h =>
        h.memberName.toLowerCase().includes(query) ||
        h.title.toLowerCase().includes(query) ||
        h.unitName.toLowerCase().includes(query)
    );
  }, [summary.highCouncil, query]);

  const filteredAssignments = useMemo(() => {
    if (!query) return summary.assignments;
    return summary.assignments.filter(
      a =>
        a.title.toLowerCase().includes(query) ||
        a.memberName.toLowerCase().includes(query) ||
        a.memberUnitName.toLowerCase().includes(query) ||
        a.unitAccompaniedDisplay.toLowerCase().includes(query) ||
        (a.organizationName && a.organizationName.toLowerCase().includes(query))
    );
  }, [summary.assignments, query]);

  if (!mounted) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Botão de retorno e Cabeçalho Institucional */}
      <header className="space-y-3">
        <button
          type="button"
          id="btn-back-to-sumo"
          onClick={() => router.push('/estaca/sumo')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors group cursor-pointer"
        >
          <MaterialSymbol
            name="arrow_back"
            size={18}
            className="group-hover:-translate-x-0.5 transition-transform"
          />
          <span>Voltar para SUMO</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs sm:text-sm font-medium text-primary uppercase tracking-wider">
              {stake.name}
            </p>
            <PageHeader
              title="Liderança da Estaca"
              description="Presidência da Estaca e Sumo Conselho"
            />
          </div>

          {/* Botões de Ação Rápida */}
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <SecondaryButton
              id="btn-open-new-assignment"
              onClick={handleOpenAssignmentSheet}
              className="text-xs sm:text-sm h-10 px-3 sm:px-4"
            >
              <MaterialSymbol name="task_alt" size={18} className="mr-1.5" />
              <span>Nova Designação</span>
            </SecondaryButton>

            <PrimaryButton
              id="btn-open-new-calling"
              onClick={() => handleOpenCallingSheet()}
              className="text-xs sm:text-sm h-10 px-3 sm:px-4"
            >
              <MaterialSymbol name="person_add" size={18} className="mr-1.5" />
              <span>Novo Chamado</span>
            </PrimaryButton>
          </div>
        </div>
      </header>

      {/* Barra de Filtros e Busca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 bg-surface-container-lowest rounded-2xl border border-outline-variant/30">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            type="button"
            id="tab-filter-all"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'all'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Visão Geral
          </button>

          <button
            type="button"
            id="tab-filter-presidency"
            onClick={() => setActiveTab('presidency')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'presidency'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Presidência ({summary.presidency.length})
          </button>

          <button
            type="button"
            id="tab-filter-high-council"
            onClick={() => setActiveTab('highCouncil')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'highCouncil'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Sumo Conselho ({summary.highCouncil.length})
          </button>

          <button
            type="button"
            id="tab-filter-assignments"
            onClick={() => setActiveTab('assignments')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'assignments'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Responsabilidades ({summary.assignments.length})
          </button>
        </div>

        {/* Campo de Busca Rápida */}
        <div className="w-full sm:w-64">
          <Input
            id="input-leadership-search"
            placeholder="Buscar por nome, cargo ou ala..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={18} />}
            className="h-9 text-xs"
          />
        </div>
      </div>

      {/* SEÇÃO 1: PRESIDÊNCIA DA ESTACA */}
      {(activeTab === 'all' || activeTab === 'presidency') && (
        <section aria-label="Presidência da Estaca" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary-container/50 text-primary flex items-center justify-center">
                <MaterialSymbol name="shield" size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-on-surface">
                    Presidência da Estaca
                  </h2>
                  <span className="text-[11px] font-semibold text-primary bg-primary-container/40 px-2 py-0.5 rounded-full">
                    {summary.presidency.length} ativo{summary.presidency.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Líderes com apoio eclesiástico ativo na Presidência
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCallingSheet(presidencyOrg?.id)}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span className="hidden sm:inline">Adicionar à Presidência</span>
            </button>
          </div>

          {filteredPresidency.length === 0 ? (
            <EmptyState
              icon="groups"
              title="Nenhum chamado ativo na Presidência"
              description="Não há chamados ativos registrados para a Presidência da Estaca no momento."
              action={
                <PrimaryButton
                  onClick={() => handleOpenCallingSheet(presidencyOrg?.id)}
                  className="text-xs h-9 px-4"
                >
                  <MaterialSymbol name="person_add" size={16} className="mr-1.5" />
                  <span>Cadastrar Líder</span>
                </PrimaryButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredPresidency.map(calling => (
                <Card
                  key={calling.id}
                  id={`presidency-card-${calling.id}`}
                  className="p-4 sm:p-5 border border-outline-variant/30 flex flex-col justify-between hover:border-primary/40 transition-all group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-primary bg-primary-container/40 px-2.5 py-1 rounded-lg border border-primary/20 leading-tight">
                        {calling.title}
                      </span>
                      <StatusChip label="Ativo" variant="success" className="text-[10px] py-0.5 px-2" />
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors">
                        {calling.memberName}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                        <MaterialSymbol name="apartment" size={16} className="text-primary/70 shrink-0" />
                        <span>Unidade de Origem: <strong>{calling.unitName}</strong></span>
                      </div>

                      {calling.sustainedAt && (
                        <div className="flex items-center gap-1.5 text-xs text-on-surface-variant/80">
                          <MaterialSymbol name="calendar_today" size={15} className="shrink-0" />
                          <span>Apoiado em: {formatLeadershipDateDisplay(calling.sustainedAt)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-outline-variant/20 flex items-center justify-between">
                    <span className="text-[11px] text-on-surface-variant/70">
                      Presidência da Estaca
                    </span>
                    <button
                      type="button"
                      id={`btn-release-presidency-${calling.id}`}
                      onClick={() =>
                        setReleaseDialogState({
                          isOpen: true,
                          callingId: calling.id,
                          memberName: calling.memberName,
                          title: calling.title,
                        })
                      }
                      className="text-xs font-semibold text-error hover:bg-error-container/40 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      Desobrigar
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SEÇÃO 2: SUMO CONSELHO */}
      {(activeTab === 'all' || activeTab === 'highCouncil') && (
        <section aria-label="Sumo Conselho" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-secondary-container/50 text-secondary flex items-center justify-center">
                <MaterialSymbol name="supervisor_account" size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-on-surface">
                    Sumo Conselho
                  </h2>
                  <span className="text-[11px] font-semibold text-secondary bg-secondary-container/40 px-2 py-0.5 rounded-full">
                    {summary.highCouncil.length} membro{summary.highCouncil.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Membros do Sumo Conselho da Estaca e suas unidades de origem
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCallingSheet(highCouncilOrg?.id)}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span className="hidden sm:inline">Adicionar Conselheiro</span>
            </button>
          </div>

          {filteredHighCouncil.length === 0 ? (
            <EmptyState
              icon="supervisor_account"
              title="Nenhum membro ativo no Sumo Conselho"
              description="Não há membros com chamado ativo registrados no Sumo Conselho no momento."
              action={
                <PrimaryButton
                  onClick={() => handleOpenCallingSheet(highCouncilOrg?.id)}
                  className="text-xs h-9 px-4"
                >
                  <MaterialSymbol name="person_add" size={16} className="mr-1.5" />
                  <span>Adicionar Conselheiro</span>
                </PrimaryButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredHighCouncil.map((counselor, idx) => (
                <Card
                  key={counselor.id}
                  id={`high-council-card-${counselor.id}`}
                  className="p-4 sm:p-5 border border-outline-variant/30 flex flex-col justify-between hover:border-secondary/40 transition-all group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-surface-container-high text-on-surface-variant text-[11px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-on-surface-variant">
                          {counselor.title}
                        </span>
                      </div>
                      <StatusChip label="Ativo" variant="success" className="text-[10px] py-0.5 px-2" />
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors">
                        {counselor.memberName}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                        <MaterialSymbol name="apartment" size={16} className="text-secondary/80 shrink-0" />
                        <span>Unidade de Origem: <strong>{counselor.unitName}</strong></span>
                      </div>

                      {counselor.sustainedAt && (
                        <div className="flex items-center gap-1.5 text-xs text-on-surface-variant/80">
                          <MaterialSymbol name="calendar_today" size={15} className="shrink-0" />
                          <span>Apoiado em: {formatLeadershipDateDisplay(counselor.sustainedAt)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-outline-variant/20 flex items-center justify-between">
                    <span className="text-[11px] text-on-surface-variant/70">
                      Sumo Conselho
                    </span>
                    <button
                      type="button"
                      id={`btn-release-high-council-${counselor.id}`}
                      onClick={() =>
                        setReleaseDialogState({
                          isOpen: true,
                          callingId: counselor.id,
                          memberName: counselor.memberName,
                          title: counselor.title,
                        })
                      }
                      className="text-xs font-semibold text-error hover:bg-error-container/40 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      Desobrigar
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SEÇÃO 3: RESPONSABILIDADES (DESIGNAÇÕES ADMINISTRATIVAS) */}
      {(activeTab === 'all' || activeTab === 'assignments') && (
        <section aria-label="Responsabilidades" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-tertiary-container/50 text-tertiary flex items-center justify-center">
                <MaterialSymbol name="task_alt" size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-on-surface">
                    Responsabilidades e Designações
                  </h2>
                  <span className="text-[11px] font-semibold text-tertiary bg-tertiary-container/40 px-2 py-0.5 rounded-full">
                    {summary.assignments.length} ativa{summary.assignments.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Acompanhamento de unidades, organizações e atribuições administrativas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenAssignmentSheet}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span className="hidden sm:inline">Nova Designação</span>
            </button>
          </div>

          {filteredAssignments.length === 0 ? (
            <EmptyState
              icon="assignment"
              title="Nenhuma responsabilidade ativa"
              description="Não há designações administrativas ou acompanhamentos registrados no momento."
              action={
                <PrimaryButton
                  onClick={handleOpenAssignmentSheet}
                  className="text-xs h-9 px-4"
                >
                  <MaterialSymbol name="add_task" size={16} className="mr-1.5" />
                  <span>Criar Designação</span>
                </PrimaryButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {filteredAssignments.map(assignment => (
                <Card
                  key={assignment.id}
                  id={`assignment-card-${assignment.id}`}
                  className="p-4 sm:p-5 border border-outline-variant/30 flex flex-col justify-between hover:border-tertiary/40 transition-all group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-tertiary bg-tertiary-container/30 px-2 py-0.5 rounded-md">
                          {assignment.responsibilityType}
                        </span>
                        <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors">
                          {assignment.title}
                        </h3>
                      </div>
                      <StatusChip label="Em andamento" variant="info" className="text-[10px] py-0.5 px-2" />
                    </div>

                    <div className="space-y-1.5 text-xs text-on-surface-variant pt-1">
                      {/* Responsável e Unidade */}
                      <div className="flex items-center gap-2">
                        <MaterialSymbol name="person" size={16} className="text-primary shrink-0" />
                        <span>
                          Responsável: <strong className="text-on-surface">{assignment.memberName}</strong>{' '}
                          <span className="text-on-surface-variant/80">({assignment.memberUnitName})</span>
                        </span>
                      </div>

                      {/* Unidade Acompanhada */}
                      <div className="flex items-center gap-2">
                        <MaterialSymbol name="apartment" size={16} className="text-tertiary shrink-0" />
                        <span>
                          Unidade Acompanhada: <strong className="text-on-surface">{assignment.unitAccompaniedDisplay}</strong>
                        </span>
                      </div>

                      {/* Organização Relacionada */}
                      {assignment.organizationName && (
                        <div className="flex items-center gap-2">
                          <MaterialSymbol name="corporate_fare" size={16} className="text-on-surface-variant shrink-0" />
                          <span>
                            Organização: <strong className="text-on-surface">{assignment.organizationName}</strong>
                          </span>
                        </div>
                      )}

                      {/* Data de Início */}
                      {assignment.startDate && (
                        <div className="flex items-center gap-2 text-on-surface-variant/80">
                          <MaterialSymbol name="calendar_today" size={15} className="shrink-0" />
                          <span>Início: {formatLeadershipDateDisplay(assignment.startDate)}</span>
                        </div>
                      )}

                      {/* Observações */}
                      {assignment.notes && (
                        <p className="mt-2 text-xs italic text-on-surface-variant/90 bg-surface-container-low p-2 rounded-lg border border-outline-variant/20">
                          &ldquo;{assignment.notes}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-outline-variant/20 flex items-center justify-between">
                    <span className="text-[11px] text-on-surface-variant/70">
                      Designação Administrativa
                    </span>
                    <button
                      type="button"
                      id={`btn-complete-assignment-${assignment.id}`}
                      onClick={() =>
                        setCompleteAssignmentDialogState({
                          isOpen: true,
                          assignmentId: assignment.id,
                          title: assignment.title,
                        })
                      }
                      className="text-xs font-semibold text-primary hover:bg-primary-container/40 px-2 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <MaterialSymbol name="check_circle" size={16} />
                      <span>Concluir</span>
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* BOTTOM SHEET: NOVO CHAMADO */}
      {isCallingSheetOpen && (
        <AppBottomSheet
          isOpen={isCallingSheetOpen}
          onClose={() => setIsCallingSheetOpen(false)}
          title="Novo Chamado da Estaca"
        >
          <form onSubmit={handleSaveCalling} className="space-y-4 pt-2">
            {/* Organização da Estaca */}
            <Select
              label="Organização da Estaca"
              id="select-calling-org"
              value={callingOrgId}
              onChange={e => setCallingOrgId(e.target.value)}
              required
              options={organizations.map(org => ({
                value: org.id,
                label: org.name,
              }))}
            />

            {/* Membro Elegível */}
            <Select
              label="Membro (referência existente)"
              id="select-calling-member"
              value={callingMemberId}
              onChange={e => setCallingMemberId(e.target.value)}
              required
              options={[
                { value: '', label: '-- Selecione um membro da Estaca --' },
                ...eligibleMembers.map(m => ({
                  value: m.id,
                  label: `${m.name} (${m.unitName})`,
                })),
              ]}
            />

            {/* Título do Chamado */}
            <Input
              label="Título / Cargo do Chamado"
              id="input-calling-title"
              placeholder="Ex: Presidente da Estaca, 1º Conselheiro, Membro do Sumo Conselho..."
              value={callingTitle}
              onChange={e => setCallingTitle(e.target.value)}
              required
            />

            {/* Data de Apoio */}
            <Input
              label="Data de Apoio"
              id="input-calling-sustained-date"
              type="date"
              value={callingSustainedAt}
              onChange={e => setCallingSustainedAt(e.target.value)}
            />

            {/* Anotações */}
            <TextArea
              label="Anotações / Deliberações (opcional)"
              id="textarea-calling-notes"
              placeholder="Ex: Aprovado pelo Sumo Conselho em reunião regular."
              value={callingNotes}
              onChange={e => setCallingNotes(e.target.value)}
              rows={2}
            />

            {/* Botões do Formulário */}
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-outline-variant/20">
              <SecondaryButton
                type="button"
                onClick={() => setIsCallingSheetOpen(false)}
                disabled={callingSubmitting}
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={callingSubmitting}>
                {callingSubmitting ? 'Salvando...' : 'Registrar Chamado'}
              </PrimaryButton>
            </div>
          </form>
        </AppBottomSheet>
      )}

      {/* BOTTOM SHEET: NOVA DESIGNAÇÃO */}
      {isAssignmentSheetOpen && (
        <AppBottomSheet
          isOpen={isAssignmentSheetOpen}
          onClose={() => setIsAssignmentSheetOpen(false)}
          title="Nova Designação de Responsabilidade"
        >
          <form onSubmit={handleSaveAssignment} className="space-y-4 pt-2">
            {/* Membro Responsável */}
            <Select
              label="Responsável (Membro da Estaca)"
              id="select-assignment-member"
              value={assignmentMemberId}
              onChange={e => setAssignmentMemberId(e.target.value)}
              required
              options={[
                { value: '', label: '-- Selecione o responsável --' },
                ...eligibleMembers.map(m => ({
                  value: m.id,
                  label: `${m.name} (${m.unitName})`,
                })),
              ]}
            />

            {/* Título da Designação */}
            <Input
              label="Título da Responsabilidade"
              id="input-assignment-title"
              placeholder="Ex: Acompanhamento da Ala Barreiro e Quórum de Élderes"
              value={assignmentTitle}
              onChange={e => setAssignmentTitle(e.target.value)}
              required
            />

            {/* Tipo de Responsabilidade */}
            <Select
              label="Tipo de Responsabilidade"
              id="select-assignment-type"
              value={assignmentType}
              onChange={e => setAssignmentType(e.target.value as StakeResponsibilityType)}
              required
              options={[
                { value: 'unidade', label: 'Acompanhamento de Unidade' },
                { value: 'organizacao', label: 'Acompanhamento de Organização' },
                { value: 'projeto', label: 'Projeto Administrativo Especial' },
                { value: 'outro', label: 'Outra Atribuição' },
              ]}
            />

            {/* Unidade Acompanhada */}
            <Select
              label="Unidade Acompanhada (opcional)"
              id="select-assignment-unit"
              value={assignmentUnitId}
              onChange={e => setAssignmentUnitId(e.target.value)}
              options={[
                { value: '', label: '-- Nenhuma unidade específica (Geral) --' },
                ...stakeUnits.map(u => ({
                  value: u.id,
                  label: u.name,
                })),
              ]}
            />

            {/* Organização Relacionada */}
            <Select
              label="Organização Relacionada (opcional)"
              id="select-assignment-org"
              value={assignmentOrgId}
              onChange={e => setAssignmentOrgId(e.target.value)}
              options={[
                { value: '', label: '-- Nenhuma organização específica --' },
                ...organizations.map(o => ({
                  value: o.id,
                  label: o.name,
                })),
              ]}
            />

            {/* Data de Início */}
            <Input
              label="Data de Início"
              id="input-assignment-start-date"
              type="date"
              value={assignmentStartDate}
              onChange={e => setAssignmentStartDate(e.target.value)}
            />

            {/* Anotações */}
            <TextArea
              label="Orientações e Diretrizes (opcional)"
              id="textarea-assignment-notes"
              placeholder="Ex: Visita mensal aos domingos e apoio ao treinamento de liderança."
              value={assignmentNotes}
              onChange={e => setAssignmentNotes(e.target.value)}
              rows={2}
            />

            {/* Botões do Formulário */}
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-outline-variant/20">
              <SecondaryButton
                type="button"
                onClick={() => setIsAssignmentSheetOpen(false)}
                disabled={assignmentSubmitting}
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={assignmentSubmitting}>
                {assignmentSubmitting ? 'Registrando...' : 'Registrar Designação'}
              </PrimaryButton>
            </div>
          </form>
        </AppBottomSheet>
      )}

      {/* CONFIRM DIALOG: DESOBRIGAR CHAMADO */}
      {releaseDialogState.isOpen && (
        <ConfirmDialog
          isOpen={releaseDialogState.isOpen}
          title="Desobrigar Chamado"
          description={`Deseja confirmar a desobrigação de ${releaseDialogState.memberName} do chamado "${releaseDialogState.title}"? O histórico institucional será devidamente preservado.`}
          confirmText="Desobrigar"
          cancelText="Voltar"
          isDestructive
          onConfirm={handleConfirmReleaseCalling}
          onCancel={() => setReleaseDialogState(prev => ({ ...prev, isOpen: false }))}
        />
      )}

      {/* CONFIRM DIALOG: CONCLUIR DESIGNAÇÃO */}
      {completeAssignmentDialogState.isOpen && (
        <ConfirmDialog
          isOpen={completeAssignmentDialogState.isOpen}
          title="Concluir Designação"
          description={`Deseja marcar a designação "${completeAssignmentDialogState.title}" como concluída? O registro continuará disponível para consulta no histórico.`}
          confirmText="Concluir"
          cancelText="Voltar"
          onConfirm={handleConfirmCompleteAssignment}
          onCancel={() => setCompleteAssignmentDialogState(prev => ({ ...prev, isOpen: false }))}
        />
      )}
    </div>
  );
}

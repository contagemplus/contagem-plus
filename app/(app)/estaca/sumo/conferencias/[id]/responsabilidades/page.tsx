'use client';

import React, { useEffect, useMemo, useState, use } from 'react';
import {
  BackButton,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  FilterChip,
  IconBadge,
  Input,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StatusChip,
  TextArea,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  STANDARD_CONFERENCE_RESPONSIBILITIES,
  canManageStakeConference,
  deleteConferenceAssignment,
  formatConferenceResponsibilitiesShareText,
  getStakeConferenceDetail,
  saveConferenceAssignment,
  saveStakeConferenceTransmission,
} from '@/lib/services/stake-conferences';
import {
  listConferenceResponses,
  syncConferenceFormsTransmissionUnits,
} from '@/lib/services/conference-confirmation-forms';
import { getCouncilPotentialAttendees } from '@/lib/services/stake-council';
import { getSyncedUnitSumoAssignments } from '@/lib/services/stake-leadership-callings';
import { db } from '@/lib/storage';
import { cn, copyToClipboard } from '@/lib/utils';
import {
  matchesNormalizedSearch,
  normalizeSearchString,
} from '@/lib/utils/member-search';
import type {
  ConferenceAssignment,
  StakeConferenceTransmissionUnit,
} from '@/lib/types';

type AssignmentFilter = 'all' | 'open' | 'assigned';
type TransmissionFilter = 'all' | 'sede' | 'transmission';

function getAssignmentLeaderList(assignment: ConferenceAssignment): {
  ids: string[];
  names: string[];
} {
  const ids =
    assignment.leaderIds && assignment.leaderIds.length > 0
      ? assignment.leaderIds
      : assignment.leaderId
      ? [assignment.leaderId]
      : [];
  const names =
    assignment.leaderNames && assignment.leaderNames.length > 0
      ? assignment.leaderNames
      : assignment.leaderName
      ? [assignment.leaderName]
      : [];
  return { ids, names };
}

export default function ConferenceResponsibilitiesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  const { stake, units: stakeUnits } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Filtros rápidos
  const [assignmentFilter, setAssignmentFilter] =
    useState<AssignmentFilter>('all');
  const [transmissionFilter, setTransmissionFilter] =
    useState<TransmissionFilter>('all');

  // Diálogo unificado Criar / Editar Responsabilidade
  const [respDialogOpen, setRespDialogOpen] = useState(false);
  const [respDialogMode, setRespDialogMode] = useState<'create' | 'edit'>(
    'create'
  );
  const [editingRespId, setEditingRespId] = useState<string | null>(null);
  const [respTitle, setRespTitle] = useState('');
  const [respNotes, setRespNotes] = useState('');

  // Diálogo de exclusão segura
  const [pendingDeleteAssignment, setPendingDeleteAssignment] =
    useState<ConferenceAssignment | null>(null);

  // Diálogo de designação múltipla de líderes
  const [assigningAssignmentId, setAssigningAssignmentId] = useState<
    string | null
  >(null);
  const [assignLeaderModalOpen, setAssignLeaderModalOpen] = useState(false);
  const [leaderSearchQuery, setLeaderSearchQuery] = useState('');
  const [selectedLeaderIds, setSelectedLeaderIds] = useState<string[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = useMemo(() => {
    void dbTick;
    return Boolean(user && canManageStakeConference(user, stakeId));
  }, [user, stakeId, dbTick]);

  const detail = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey, dbTick]);

  const conference = detail?.conference;
  const sessions = useMemo(() => detail?.sessions ?? [], [detail?.sessions]);
  const assignments = useMemo(
    () => detail?.assignments ?? [],
    [detail?.assignments]
  );
  const transmissions = useMemo(
    () => detail?.transmissions ?? [],
    [detail?.transmissions]
  );

  // Líderes disponíveis da Presidência da Estaca e Sumo Conselho
  const potentialLeaders = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !stakeId) return [];
    return getCouncilPotentialAttendees(stakeId);
  }, [mounted, stakeId, refreshKey, dbTick]);

  const potentialLeaderById = useMemo(
    () => new Map(potentialLeaders.map((l) => [l.memberId, l])),
    [potentialLeaders]
  );

  // Unidades ativas da estaca ordenadas alfabeticamente
  const activeUnits = useMemo(() => {
    void dbTick;
    const base =
      stakeUnits && stakeUnits.length > 0
        ? stakeUnits
        : db.getUnitsByStake(stakeId);
    return base
      .filter((u) => u.active !== false)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [stakeUnits, stakeId, dbTick]);

  // Mapa de transmissão por unitId
  const transmissionMap = useMemo(() => {
    const map = new Map<string, StakeConferenceTransmissionUnit>();
    transmissions.forEach((t) => map.set(t.unitId, t));
    return map;
  }, [transmissions]);

  // Integração com Confirmações de Presença (contagem prevista para Sessão Geral de domingo)
  const confirmedByUnitName = useMemo(() => {
    void refreshKey;
    void dbTick;
    const map = new Map<string, number>();
    if (!mounted || !conferenceId) return map;

    const responses = listConferenceResponses(conferenceId);
    if (responses.length === 0) return map;

    const generalSession = sessions.find((s) => s.type === 'general_session');
    const relevant = generalSession
      ? responses.filter(
          (r) =>
            r.selectedSessionIds.length === 0 ||
            r.selectedSessionIds.includes(generalSession.id)
        )
      : responses;

    for (const resp of relevant) {
      if (!resp.unitName) continue;
      const normUnit = normalizeSearchString(resp.unitName);
      if (!normUnit || normUnit === normalizeSearchString('Visitante / Outra unidade')) {
        continue;
      }
      map.set(normUnit, (map.get(normUnit) || 0) + 1);
    }

    return map;
  }, [mounted, conferenceId, sessions, refreshKey, dbTick]);

  // Integração com o Sumo Conselho designado para acompanhar cada unidade (VA/RT)
  const unitAdvisorMap = useMemo(() => {
    void dbTick;
    const map = new Map<string, { memberId?: string; memberName: string }>();
    if (!mounted || !stakeId) return map;

    for (const u of activeUnits) {
      const synced = getSyncedUnitSumoAssignments(u.id, stakeId);
      if (synced.unidade?.memberName) {
        map.set(u.id, {
          memberId: synced.unidade.memberId,
          memberName: synced.unidade.memberName,
        });
      }
    }
    return map;
  }, [mounted, stakeId, activeUnits, dbTick]);

  // Carga de trabalho atual por líder nesta conferência (designações + transmissões)
  const leaderWorkloadMap = useMemo(() => {
    const counts = new Map<string, number>();
    const addCount = (key?: string) => {
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    };

    for (const a of assignments) {
      const { ids, names } = getAssignmentLeaderList(a);
      if (ids.length > 0) {
        ids.forEach((id) => addCount(`id:${id}`));
      } else {
        names.forEach((name) => addCount(`name:${normalizeSearchString(name)}`));
      }
    }

    for (const t of transmissions) {
      if (!t.isTransmission) continue;
      if (t.responsibleLeaderId) {
        addCount(`id:${t.responsibleLeaderId}`);
      } else if (t.responsibleLeaderName) {
        addCount(`name:${normalizeSearchString(t.responsibleLeaderName)}`);
      }
    }

    return counts;
  }, [assignments, transmissions]);

  const getLeaderWorkload = (memberId: string, name: string) =>
    leaderWorkloadMap.get(`id:${memberId}`) ??
    leaderWorkloadMap.get(`name:${normalizeSearchString(name)}`) ??
    0;

  // Métricas operacionais
  const assignedCount = useMemo(
    () =>
      assignments.filter((a) => getAssignmentLeaderList(a).names.length > 0)
        .length,
    [assignments]
  );
  const pendingAssignmentsCount = Math.max(
    0,
    assignments.length - assignedCount
  );

  const transmissionUnits = useMemo(
    () => activeUnits.filter((u) => transmissionMap.get(u.id)?.isTransmission),
    [activeUnits, transmissionMap]
  );
  const inPersonUnits = useMemo(
    () => activeUnits.filter((u) => !transmissionMap.get(u.id)?.isTransmission),
    [activeUnits, transmissionMap]
  );

  const transmissionWithoutLeaderCount = useMemo(
    () =>
      transmissionUnits.filter(
        (u) => !transmissionMap.get(u.id)?.responsibleLeaderName
      ).length,
    [transmissionUnits, transmissionMap]
  );

  const inPersonConfirmedCount = useMemo(
    () =>
      inPersonUnits.reduce(
        (sum, u) =>
          sum + (confirmedByUnitName.get(normalizeSearchString(u.name)) || 0),
        0
      ),
    [inPersonUnits, confirmedByUnitName]
  );

  const transmissionConfirmedCount = useMemo(
    () =>
      transmissionUnits.reduce(
        (sum, u) =>
          sum + (confirmedByUnitName.get(normalizeSearchString(u.name)) || 0),
        0
      ),
    [transmissionUnits, confirmedByUnitName]
  );

  // Listas filtradas
  const existingAssignmentTitlesSet = useMemo(
    () => new Set(assignments.map((a) => normalizeSearchString(a.type))),
    [assignments]
  );

  const filteredAssignments = useMemo(() => {
    if (assignmentFilter === 'all') return assignments;
    return assignments.filter((a) => {
      const hasLeader = getAssignmentLeaderList(a).names.length > 0;
      return assignmentFilter === 'assigned' ? hasLeader : !hasLeader;
    });
  }, [assignments, assignmentFilter]);

  const filteredUnits = useMemo(() => {
    if (transmissionFilter === 'all') return activeUnits;
    return activeUnits.filter((u) => {
      const isTrans = transmissionMap.get(u.id)?.isTransmission ?? false;
      return transmissionFilter === 'transmission' ? isTrans : !isTrans;
    });
  }, [activeUnits, transmissionMap, transmissionFilter]);

  const assigningAssignment = useMemo(
    () => assignments.find((a) => a.id === assigningAssignmentId) || null,
    [assignments, assigningAssignmentId]
  );

  const assignedKeysForModal = useMemo(() => {
    if (!assigningAssignment) {
      return { ids: new Set<string>(), names: new Set<string>() };
    }
    const { ids, names } = getAssignmentLeaderList(assigningAssignment);
    return {
      ids: new Set(ids),
      names: new Set(names.map((n) => normalizeSearchString(n))),
    };
  }, [assigningAssignment]);

  const filteredModalLeaders = useMemo(() => {
    const q = leaderSearchQuery.trim();
    if (!q) return potentialLeaders;
    return potentialLeaders.filter((lead) =>
      matchesNormalizedSearch(
        `${lead.name} ${lead.callingTitle || ''} ${lead.unitName || ''}`,
        q
      )
    );
  }, [potentialLeaders, leaderSearchQuery]);

  // Ações de Responsabilidades
  const openCreateResponsibilityModal = () => {
    if (!canManage) return;
    setRespDialogMode('create');
    setEditingRespId(null);
    setRespTitle('');
    setRespNotes('');
    setRespDialogOpen(true);
  };

  const openEditResponsibilityModal = (assignment: ConferenceAssignment) => {
    if (!canManage) return;
    setRespDialogMode('edit');
    setEditingRespId(assignment.id);
    setRespTitle(assignment.type);
    setRespNotes(assignment.notes || '');
    setRespDialogOpen(true);
  };

  const handleSaveResponsibility = () => {
    if (!canManage) return;
    const cleanTitle = respTitle.trim();
    if (!cleanTitle) {
      toast.error('Informe o nome da responsabilidade.');
      return;
    }

    try {
      if (respDialogMode === 'edit' && editingRespId) {
        const existing = assignments.find((a) => a.id === editingRespId);
        if (!existing) return;
        saveConferenceAssignment({
          ...existing,
          type: cleanTitle,
          notes: respNotes.trim(),
        });
        toast.success('Responsabilidade atualizada com sucesso!');
      } else {
        saveConferenceAssignment({
          conferenceId,
          type: cleanTitle,
          notes: respNotes.trim(),
          leaderIds: [],
          leaderNames: [],
        });
        toast.success('Responsabilidade adicionada com sucesso!');
      }

      setRespDialogOpen(false);
      setEditingRespId(null);
      setRespTitle('');
      setRespNotes('');
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível salvar a responsabilidade.');
    }
  };

  const handleConfirmDeleteResponsibility = () => {
    if (!canManage || !pendingDeleteAssignment) return;
    try {
      deleteConferenceAssignment(pendingDeleteAssignment.id);
      toast.success(
        `Responsabilidade "${pendingDeleteAssignment.type}" removida.`
      );
      setPendingDeleteAssignment(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível remover a responsabilidade.');
    }
  };

  const handleOpenAssignLeader = (assignmentId: string) => {
    if (!canManage) return;
    setAssigningAssignmentId(assignmentId);
    setLeaderSearchQuery('');
    setSelectedLeaderIds([]);
    setAssignLeaderModalOpen(true);
  };

  const toggleModalLeaderSelection = (memberId: string) => {
    setSelectedLeaderIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleConfirmAddLeaders = () => {
    if (!canManage || !assigningAssignment || selectedLeaderIds.length === 0) {
      return;
    }
    const { ids: currentIds, names: currentNames } =
      getAssignmentLeaderList(assigningAssignment);

    const nextIds = [...currentIds];
    const nextNames = [...currentNames];
    const addedNames: string[] = [];

    for (const memberId of selectedLeaderIds) {
      const leaderObj = potentialLeaderById.get(memberId);
      if (!leaderObj) continue;
      if (
        nextIds.includes(leaderObj.memberId) ||
        nextNames.some(
          (n) =>
            normalizeSearchString(n) === normalizeSearchString(leaderObj.name)
        )
      ) {
        continue;
      }
      nextIds.push(leaderObj.memberId);
      nextNames.push(leaderObj.name);
      addedNames.push(leaderObj.name);
    }

    if (addedNames.length === 0) {
      toast.error('Os líderes selecionados já estão designados nesta função.');
      return;
    }

    try {
      saveConferenceAssignment({
        ...assigningAssignment,
        leaderIds: nextIds,
        leaderNames: nextNames,
      });
      toast.success(
        addedNames.length === 1
          ? `${addedNames[0]} designado com sucesso!`
          : `${addedNames.length} líderes designados com sucesso!`
      );
      setAssignLeaderModalOpen(false);
      setSelectedLeaderIds([]);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível salvar a designação.');
    }
  };

  const handleRemoveLeader = (
    assignment: ConferenceAssignment,
    leaderIndex: number
  ) => {
    if (!canManage) return;
    const { ids, names } = getAssignmentLeaderList(assignment);
    const removedName = names[leaderIndex] || 'Responsável';

    const updatedIds = ids.filter((_, idx) => idx !== leaderIndex);
    const updatedNames = names.filter((_, idx) => idx !== leaderIndex);

    try {
      saveConferenceAssignment({
        ...assignment,
        leaderIds: updatedIds,
        leaderNames: updatedNames,
      });
      toast.success(`${removedName} removido da designação.`);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível atualizar a designação.');
    }
  };

  // Ações de Transmissão
  const handleToggleTransmission = (
    unitId: string,
    nextIsTransmission: boolean
  ) => {
    if (!canManage) return;
    const currentStatus = transmissionMap.get(unitId)?.isTransmission ?? false;
    if (currentStatus === nextIsTransmission) return;

    try {
      saveStakeConferenceTransmission({
        conferenceId,
        unitId,
        isTransmission: nextIsTransmission,
      });
      syncConferenceFormsTransmissionUnits(conferenceId, user);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível atualizar a modalidade da unidade.');
    }
  };

  const handleSetTransmissionLeader = (
    unitId: string,
    leaderMemberId: string,
    explicitName?: string
  ) => {
    if (!canManage) return;
    const leaderObj = leaderMemberId
      ? potentialLeaderById.get(leaderMemberId)
      : undefined;
    const hasLeader = Boolean(leaderMemberId || explicitName);
    const resolvedName = hasLeader
      ? leaderObj?.name || explicitName
      : undefined;

    try {
      saveStakeConferenceTransmission({
        conferenceId,
        unitId,
        isTransmission: true,
        responsibleLeaderId: leaderMemberId || undefined,
        responsibleLeaderName: resolvedName,
      });
      toast.success(
        resolvedName
          ? `Responsável da transmissão definido: ${resolvedName}.`
          : 'Responsável da transmissão removido.'
      );
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Não foi possível atualizar o líder responsável.');
    }
  };

  const handleCopyShareScale = async () => {
    if (!conference) return;
    const text = formatConferenceResponsibilitiesShareText({
      conferenceTitle: conference.title,
      assignments,
      units: activeUnits.map((u) => ({ id: u.id, name: u.name })),
      transmissions,
    });
    const ok = await copyToClipboard(text);
    if (ok) {
      toast.success(
        'Escala copiada! Pronta para colar no WhatsApp da liderança.'
      );
    } else {
      toast.error('Não foi possível copiar a escala neste dispositivo.');
    }
  };

  if (!mounted) {
    return (
      <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto">
        <RouteLoadingView
          title="Carregando responsabilidades e transmissão..."
          variant="detail"
        />
      </div>
    );
  }

  if (!conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <EmptyState
          icon="event_busy"
          title="Conferência não encontrada"
          description="Não foi possível localizar esta conferência da Estaca."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Cabeçalho */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/40">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            Responsabilidades e Designações
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            {conference.title} · Organização do Sumo Conselho e transmissão da Sessão Geral.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <SecondaryButton
            type="button"
            onClick={handleCopyShareScale}
            iconLeft="content_copy"
            className="text-xs sm:text-sm font-semibold min-h-[44px]"
          >
            Copiar escala
          </SecondaryButton>

          {canManage && (
            <PrimaryButton
              type="button"
              onClick={openCreateResponsibilityModal}
              iconLeft="add"
              className="text-xs sm:text-sm font-semibold min-h-[44px]"
            >
              Nova responsabilidade
            </PrimaryButton>
          )}
        </div>
      </header>

      {/* Aviso discreto no modo somente leitura (Sumo Conselho) */}
      {!canManage && (
        <div
          role="status"
          className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border/70 text-xs font-medium"
        >
          <MaterialSymbol name="info" size={18} className="shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Visualização em modo consulta. Alterações nas designações e modalidades de transmissão são feitas pela Presidência da Estaca ou Secretários.
          </span>
        </div>
      )}

      {/* Resumo Operacional */}
      <section
        aria-label="Resumo operacional de responsabilidades e transmissão"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <Card className="p-4 bg-surface border border-outline-variant/40 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-on-surface-variant block">
              Designações do Sumo Conselho
            </span>
            <p className="text-xl font-extrabold text-on-surface tabular-nums">
              {assignedCount} de {assignments.length}
            </p>
            <div className="pt-0.5">
              <StatusChip
                variant={pendingAssignmentsCount > 0 ? 'warning' : 'success'}
                icon={
                  pendingAssignmentsCount > 0 ? 'schedule' : 'check_circle'
                }
                label={
                  pendingAssignmentsCount > 0
                    ? `${pendingAssignmentsCount} em aberto`
                    : 'Tudo designado'
                }
              />
            </div>
          </div>
          <IconBadge icon="assignment_ind" variant="management" size="md" />
        </Card>

        <Card className="p-4 bg-surface border border-outline-variant/40 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-on-surface-variant block">
              Presencial na Sede
            </span>
            <p className="text-xl font-extrabold text-on-surface tabular-nums">
              {inPersonUnits.length}{' '}
              {inPersonUnits.length === 1 ? 'unidade' : 'unidades'}
            </p>
            <p className="text-xs text-on-surface-variant">
              {inPersonConfirmedCount > 0
                ? `${inPersonConfirmedCount} confirmados para domingo`
                : 'Sessão Geral presencial'}
            </p>
          </div>
          <IconBadge icon="domain" variant="info" size="md" />
        </Card>

        <Card className="p-4 bg-surface border border-outline-variant/40 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-on-surface-variant block">
              Por Transmissão
            </span>
            <p className="text-xl font-extrabold text-on-surface tabular-nums">
              {transmissionUnits.length}{' '}
              {transmissionUnits.length === 1 ? 'capela' : 'capelas'}
            </p>
            {transmissionWithoutLeaderCount > 0 ? (
              <div className="pt-0.5">
                <StatusChip
                  variant="warning"
                  icon="person_alert"
                  label={`${transmissionWithoutLeaderCount} sem líder`}
                />
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">
                {transmissionConfirmedCount > 0
                  ? `${transmissionConfirmedCount} confirmados nas capelas`
                  : transmissionUnits.length > 0
                  ? 'Todas com líder designado'
                  : 'Nenhuma capela em transmissão'}
              </p>
            )}
          </div>
          <div className="w-10 h-10 rounded-full bg-friend-container text-on-friend-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="cast" size={22} />
          </div>
        </Card>
      </section>

      {/* SEÇÃO 1: DESIGNAÇÕES DO SUMO CONSELHO */}
      <section className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <IconBadge icon="assignment_ind" variant="management" size="sm" />
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
                Designações do Sumo Conselho
              </h2>
              <p className="text-xs text-on-surface-variant">
                Atribua um ou mais conselheiros para cada frente da conferência.
              </p>
            </div>
          </div>

          {assignments.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <FilterChip
                label={`Todas (${assignments.length})`}
                isSelected={assignmentFilter === 'all'}
                onClick={() => setAssignmentFilter('all')}
              />
              <FilterChip
                label={`Em aberto (${pendingAssignmentsCount})`}
                isSelected={assignmentFilter === 'open'}
                onClick={() => setAssignmentFilter('open')}
              />
              <FilterChip
                label={`Designadas (${assignedCount})`}
                isSelected={assignmentFilter === 'assigned'}
                onClick={() => setAssignmentFilter('assigned')}
              />
            </div>
          )}
        </div>

        {assignments.length === 0 ? (
          <EmptyState
            icon="assignment_add"
            title="Nenhuma responsabilidade configurada"
            description="Adicione as frentes de serviço necessárias para organizar a conferência."
            action={
              canManage ? (
                <PrimaryButton
                  type="button"
                  onClick={openCreateResponsibilityModal}
                  iconLeft="add"
                  className="min-h-[44px]"
                >
                  Adicionar responsabilidade
                </PrimaryButton>
              ) : undefined
            }
          />
        ) : filteredAssignments.length === 0 ? (
          <Card className="p-6 text-center bg-surface border border-outline-variant/40 space-y-2">
            <p className="text-sm font-semibold text-on-surface">
              Nenhuma responsabilidade neste filtro.
            </p>
            <button
              type="button"
              onClick={() => setAssignmentFilter('all')}
              className="min-h-[44px] px-4 rounded-full text-xs font-bold text-management hover:bg-management-container/60 transition-colors cursor-pointer"
            >
              Mostrar todas ({assignments.length})
            </button>
          </Card>
        ) : (
          <div className="grid gap-3">
            {filteredAssignments.map((assignment) => {
              const { names: leaderNames } = getAssignmentLeaderList(assignment);
              const isAssigned = leaderNames.length > 0;

              return (
                <Card
                  key={assignment.id}
                  className="p-4 sm:p-5 bg-surface border border-outline-variant/40 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base sm:text-lg text-on-surface">
                          {assignment.type}
                        </h3>
                        <StatusChip
                          variant={isAssigned ? 'success' : 'warning'}
                          icon={isAssigned ? 'check_circle' : 'schedule'}
                          label={isAssigned ? 'Designado' : 'Em aberto'}
                        />
                      </div>
                      {assignment.notes && (
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                          {assignment.notes}
                        </p>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-0.5 shrink-0 -mr-1.5 -mt-1.5">
                        <button
                          type="button"
                          onClick={() => openEditResponsibilityModal(assignment)}
                          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-management hover:bg-management-container/70 transition-colors cursor-pointer"
                          title="Editar responsabilidade"
                          aria-label={`Editar responsabilidade ${assignment.type}`}
                        >
                          <MaterialSymbol name="edit" size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteAssignment(assignment)}
                          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-error-container hover:bg-error-container transition-colors cursor-pointer"
                          title="Remover responsabilidade"
                          aria-label={`Remover responsabilidade ${assignment.type}`}
                        >
                          <MaterialSymbol name="delete" size={18} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lista de Líderes Designados */}
                  <div className="pt-2.5 border-t border-outline-variant/25 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-on-surface-variant mr-0.5">
                      Responsáveis:
                    </span>

                    {leaderNames.length === 0 ? (
                      <span className="text-xs text-on-surface-variant italic">
                        Nenhum líder designado ainda.
                      </span>
                    ) : (
                      leaderNames.map((name, idx) => (
                        <span
                          key={`${name}-${idx}`}
                          className="inline-flex items-center gap-1.5 pl-3 pr-1.5 min-h-[38px] rounded-full text-xs font-bold bg-info-container text-on-info-container border border-info-border/70"
                        >
                          <MaterialSymbol name="person" size={15} />
                          <span>{name}</span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLeader(assignment, idx)}
                              className="w-8 h-8 rounded-full flex items-center justify-center text-on-info-container hover:text-on-error-container hover:bg-error-container transition-colors cursor-pointer"
                              title={`Remover ${name}`}
                              aria-label={`Remover ${name} de ${assignment.type}`}
                            >
                              <MaterialSymbol name="close" size={15} />
                            </button>
                          )}
                        </span>
                      ))
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleOpenAssignLeader(assignment.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-xs font-bold bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors cursor-pointer border border-outline-variant/60"
                      >
                        <MaterialSymbol name="person_add" size={16} />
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

      {/* SEÇÃO 2: UNIDADES E TRANSMISSÃO DA SESSÃO GERAL */}
      <section className="space-y-3 pt-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-friend-container text-on-friend-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="cast" size={18} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
                Unidades e Transmissão da Sessão Geral
              </h2>
              <p className="text-xs text-on-surface-variant">
                Defina quais unidades participarão presencialmente na sede e quais acompanharão por transmissão em suas capelas.
              </p>
            </div>
          </div>

          {activeUnits.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <FilterChip
                label={`Todas (${activeUnits.length})`}
                isSelected={transmissionFilter === 'all'}
                onClick={() => setTransmissionFilter('all')}
              />
              <FilterChip
                label={`Sede (${inPersonUnits.length})`}
                isSelected={transmissionFilter === 'sede'}
                onClick={() => setTransmissionFilter('sede')}
              />
              <FilterChip
                label={`Transmissão (${transmissionUnits.length})`}
                isSelected={transmissionFilter === 'transmission'}
                onClick={() => setTransmissionFilter('transmission')}
              />
            </div>
          )}
        </div>

        <Card className="divide-y divide-outline-variant/25 bg-surface border border-outline-variant/40 overflow-hidden">
          {filteredUnits.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-on-surface">
                Nenhuma unidade encontrada neste filtro.
              </p>
              <button
                type="button"
                onClick={() => setTransmissionFilter('all')}
                className="min-h-[44px] px-4 rounded-full text-xs font-bold text-management hover:bg-management-container/60 transition-colors cursor-pointer"
              >
                Mostrar todas as unidades ({activeUnits.length})
              </button>
            </div>
          ) : (
            filteredUnits.map((u) => {
              const transInfo = transmissionMap.get(u.id);
              const isTransmission = transInfo?.isTransmission ?? false;
              const confirmedCount =
                confirmedByUnitName.get(normalizeSearchString(u.name)) || 0;
              const unitAdvisor = unitAdvisorMap.get(u.id);

              // Ordena conselheiro acompanhante da unidade no topo do seletor
              const orderedLeadersForUnit = unitAdvisor
                ? [
                    ...potentialLeaders.filter(
                      (l) =>
                        l.memberId === unitAdvisor.memberId ||
                        normalizeSearchString(l.name) ===
                          normalizeSearchString(unitAdvisor.memberName)
                    ),
                    ...potentialLeaders.filter(
                      (l) =>
                        l.memberId !== unitAdvisor.memberId &&
                        normalizeSearchString(l.name) !==
                          normalizeSearchString(unitAdvisor.memberName)
                    ),
                  ]
                : potentialLeaders;

              return (
                <div
                  key={u.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-surface-container-low/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-on-surface">
                        {u.name}
                      </span>

                      <StatusChip
                        variant={isTransmission ? 'friend' : 'info'}
                        icon={isTransmission ? 'cast' : 'domain'}
                        label={
                          isTransmission
                            ? 'Transmissão na Capela'
                            : 'Presencial na Sede'
                        }
                      />

                      {confirmedCount > 0 && (
                        <StatusChip
                          variant="neutral"
                          icon="how_to_reg"
                          label={`${confirmedCount} conf.`}
                        />
                      )}
                    </div>

                    {isTransmission && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span className="inline-flex items-center gap-1.5">
                          <MaterialSymbol
                            name="person"
                            size={15}
                            className="text-management shrink-0"
                          />
                          <span>
                            Sumo Conselho responsável:{' '}
                            <strong className="text-on-surface">
                              {transInfo?.responsibleLeaderName ||
                                'Não designado'}
                            </strong>
                          </span>
                        </span>

                        {!transInfo?.responsibleLeaderName && (
                          <>
                            <StatusChip
                              variant="warning"
                              label="Sem líder"
                            />
                            {canManage && unitAdvisor && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetTransmissionLeader(
                                    u.id,
                                    unitAdvisor.memberId ||
                                      potentialLeaders.find(
                                        (l) =>
                                          normalizeSearchString(l.name) ===
                                          normalizeSearchString(
                                            unitAdvisor.memberName
                                          )
                                      )?.memberId ||
                                      '',
                                    unitAdvisor.memberName
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-full text-xs font-semibold bg-info-container text-on-info-container hover:bg-info-container/80 border border-info-border/70 transition-colors cursor-pointer"
                              >
                                <MaterialSymbol name="auto_awesome" size={14} />
                                <span>Usar {unitAdvisor.memberName}</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
                      {/* Toggle acessível de Modalidade */}
                      <div
                        role="group"
                        aria-label={`Modalidade da ${u.name}`}
                        className="grid grid-cols-2 w-full sm:w-auto rounded-xl border border-outline-variant/50 p-1 bg-surface-container-low shrink-0 gap-1"
                      >
                        <button
                          type="button"
                          aria-pressed={!isTransmission}
                          onClick={() => handleToggleTransmission(u.id, false)}
                          className={cn(
                            'px-3.5 min-h-[44px] rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                            !isTransmission
                              ? 'bg-info-container text-on-info-container border border-info-border shadow-2xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          )}
                        >
                          <MaterialSymbol name="domain" size={15} />
                          <span>Sede</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={isTransmission}
                          onClick={() => handleToggleTransmission(u.id, true)}
                          className={cn(
                            'px-3.5 min-h-[44px] rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                            isTransmission
                              ? 'bg-friend-container text-on-friend-container border border-friend/30 shadow-2xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          )}
                        >
                          <MaterialSymbol name="cast" size={15} />
                          <span>Transmissão</span>
                        </button>
                      </div>

                      {/* Seletor oficial MD3 para líder da capela em transmissão */}
                      {isTransmission && (
                        <div className="w-full sm:w-64">
                          <Select
                            aria-label={`Sumo Conselho responsável pela transmissão na ${u.name}`}
                            value={transInfo?.responsibleLeaderId || ''}
                            onChange={(e) =>
                              handleSetTransmissionLeader(u.id, e.target.value)
                            }
                            options={[
                              { value: '', label: 'Selecione o líder...' },
                              ...orderedLeadersForUnit.map((lead) => {
                                const isUnitAdvisor =
                                  unitAdvisor &&
                                  (lead.memberId === unitAdvisor.memberId ||
                                    normalizeSearchString(lead.name) ===
                                      normalizeSearchString(
                                        unitAdvisor.memberName
                                      ));
                                const workload = getLeaderWorkload(
                                  lead.memberId,
                                  lead.name
                                );
                                return {
                                  value: lead.memberId,
                                  label: `${isUnitAdvisor ? '★ ' : ''}${lead.name} (${
                                    lead.callingTitle || 'Sumo Conselho'
                                  })${workload > 0 ? ` · ${workload} desig.` : ''}`,
                                };
                              }),
                            ]}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </Card>
      </section>

      {/* DIÁLOGOS DE GERENCIAMENTO */}
      {canManage && (
        <>
          {/* Criar / Editar Responsabilidade */}
          <AppDialog
            isOpen={respDialogOpen}
            onClose={() => setRespDialogOpen(false)}
            title={
              respDialogMode === 'edit'
                ? 'Editar Responsabilidade'
                : 'Nova Responsabilidade do Sumo Conselho'
            }
            className="max-w-md"
          >
            <div className="space-y-4 pt-2">
              <Input
                label="Nome da Responsabilidade"
                placeholder="Ex: Água e copos, Estacionamento, Recepção"
                value={respTitle}
                onChange={(e) => setRespTitle(e.target.value)}
              />

              <TextArea
                label="Orientações e Observações (Opcional)"
                placeholder="Ex: Chegar com 40 minutos de antecedência"
                rows={3}
                value={respNotes}
                onChange={(e) => setRespNotes(e.target.value)}
              />

              {respDialogMode === 'create' && (
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                    Sugestões Rápidas
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {STANDARD_CONFERENCE_RESPONSIBILITIES.map((resp) => {
                      const alreadyAdded = existingAssignmentTitlesSet.has(
                        normalizeSearchString(resp)
                      );
                      return (
                        <button
                          key={resp}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => setRespTitle(resp)}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-xs font-semibold transition-colors border text-left',
                            alreadyAdded
                              ? 'bg-neutral-container text-on-neutral-container border-neutral-border/70 opacity-65 cursor-not-allowed'
                              : normalizeSearchString(respTitle) ===
                                normalizeSearchString(resp)
                              ? 'bg-primary-container text-on-primary-container border-primary/35 cursor-pointer'
                              : 'bg-surface-container-low text-on-surface hover:bg-surface-container border-outline-variant/50 cursor-pointer'
                          )}
                        >
                          {alreadyAdded && (
                            <MaterialSymbol name="check" size={14} />
                          )}
                          <span>{resp}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/30">
                <SecondaryButton
                  type="button"
                  onClick={() => setRespDialogOpen(false)}
                  className="min-h-[44px]"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  onClick={handleSaveResponsibility}
                  className="min-h-[44px]"
                >
                  {respDialogMode === 'edit' ? 'Salvar alterações' : 'Adicionar'}
                </PrimaryButton>
              </div>
            </div>
          </AppDialog>

          {/* Designar Um ou Mais Líderes */}
          <AppDialog
            isOpen={assignLeaderModalOpen}
            onClose={() => setAssignLeaderModalOpen(false)}
            title="Designar Líderes da Estaca"
            className="max-w-lg"
          >
            <div className="space-y-4 pt-2">
              {assigningAssignment && (
                <div className="px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border/70 text-xs">
                  Função selecionada:{' '}
                  <strong className="font-bold">
                    {assigningAssignment.type}
                  </strong>
                </div>
              )}

              {potentialLeaders.length === 0 ? (
                <EmptyState
                  icon="group_off"
                  title="Nenhum líder disponível"
                  description="Cadastre os membros do Sumo Conselho e da Presidência da Estaca para poder designá-los aqui."
                />
              ) : (
                <>
                  <Input
                    label="Buscar líder"
                    placeholder="Digite nome, chamado ou ala..."
                    value={leaderSearchQuery}
                    onChange={(e) => setLeaderSearchQuery(e.target.value)}
                    iconLeft="search"
                  />

                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {filteredModalLeaders.length === 0 ? (
                      <p className="text-xs text-on-surface-variant text-center py-6">
                        Nenhum líder encontrado para &ldquo;{leaderSearchQuery}&rdquo;.
                      </p>
                    ) : (
                      filteredModalLeaders.map((lead) => {
                        const alreadyAssigned =
                          assignedKeysForModal.ids.has(lead.memberId) ||
                          assignedKeysForModal.names.has(
                            normalizeSearchString(lead.name)
                          );
                        const isChecked = selectedLeaderIds.includes(
                          lead.memberId
                        );
                        const workload = getLeaderWorkload(
                          lead.memberId,
                          lead.name
                        );

                        return (
                          <div
                            key={lead.memberId}
                            className={cn(
                              'p-3 rounded-xl border transition-colors flex items-center justify-between gap-2.5 min-h-[52px]',
                              alreadyAssigned
                                ? 'bg-surface-container-low/70 border-outline-variant/30'
                                : isChecked
                                ? 'bg-primary-container/35 border-primary/40'
                                : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low/50'
                            )}
                          >
                            <Checkbox
                              checked={alreadyAssigned || isChecked}
                              disabled={alreadyAssigned}
                              onChange={() =>
                                toggleModalLeaderSelection(lead.memberId)
                              }
                              label={lead.name}
                              description={`${
                                lead.callingTitle || 'Líder da Estaca'
                              }${lead.unitName ? ` · ${lead.unitName}` : ''}`}
                            />

                            <div className="shrink-0">
                              {alreadyAssigned ? (
                                <StatusChip
                                  variant="success"
                                  label="Já designado"
                                />
                              ) : (
                                <StatusChip
                                  variant={workload > 0 ? 'info' : 'neutral'}
                                  label={`${workload} ${
                                    workload === 1
                                      ? 'designação'
                                      : 'designações'
                                  }`}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/30">
                <SecondaryButton
                  type="button"
                  onClick={() => setAssignLeaderModalOpen(false)}
                  className="min-h-[44px]"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  disabled={selectedLeaderIds.length === 0}
                  onClick={handleConfirmAddLeaders}
                  className="min-h-[44px]"
                >
                  {selectedLeaderIds.length > 1
                    ? `Designar ${selectedLeaderIds.length} líderes`
                    : 'Designar líder'}
                </PrimaryButton>
              </div>
            </div>
          </AppDialog>

          {/* Confirmação Segura de Exclusão */}
          <ConfirmDialog
            isOpen={Boolean(pendingDeleteAssignment)}
            title="Remover responsabilidade?"
            description={
              pendingDeleteAssignment
                ? `A função "${pendingDeleteAssignment.type}" e os vínculos dos líderes designados para ela serão removidos desta conferência.`
                : ''
            }
            confirmText="Remover"
            cancelText="Cancelar"
            isDestructive
            onCancel={() => setPendingDeleteAssignment(null)}
            onConfirm={handleConfirmDeleteResponsibility}
          />
        </>
      )}
    </div>
  );
}

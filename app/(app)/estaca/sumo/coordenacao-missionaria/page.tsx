'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  ConfirmDialog,
  ContactActionButton,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  AppDialog,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  getMissionaryCoordinationMonthlyDashboard,
  getUserMissionaryPermissions,
  saveBatchMissionaryMonthStatuses,
  deleteMissionaryCoordinationMeeting,
  listMissionaryCoordinationMeetings,
  MONTH_NAMES,
  formatWeekdayDate,
  type UnitMissionaryMonthRow,
  type MissionaryCoordinationWeekStatus,
  type MissionaryWeekConflict,
} from '@/lib/services/stake-mission-coordination';
import {
  getMissionaryQualityMetrics,
  discardGuidedMeetingDraft,
} from '@/lib/services/missionary-guided-service';
import { MissionaryStatusIndicator } from '@/components/stake/management/missionary-status-indicator';
import { MissionaryPlanningQualityCard } from '@/components/stake/missionary/missionary-planning-quality-card';
import { copyToClipboard } from '@/lib/utils/clipboard';

export default function MissionCoordinationPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [draftToDiscardId, setDraftToDiscardId] = useState<string | null>(null);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  // Estados dos Cards Expansíveis (Dropdown / Accordion)
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isControlOpen, setIsControlOpen] = useState(true);

  // Estados de Edição do Controle Mensal
  const [isEditingControl, setIsEditingControl] = useState(false);
  const [editedStatuses, setEditedStatuses] = useState<
    Record<string, Record<string, MissionaryCoordinationWeekStatus>>
  >({});
  const [conflictWarningDialog, setConflictWarningDialog] = useState<MissionaryWeekConflict[] | null>(null);

  // Modal de Detalhes da Programação da Unidade
  const [selectedUnitDetails, setSelectedUnitDetails] = useState<UnitMissionaryMonthRow | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refresh = () => setRefreshKey(v => v + 1);

  // Permissões
  const permissions = useMemo(() => {
    if (!mounted || !stake?.id) return { canViewAll: true, canEditAll: true, editableUnitIds: [] };
    return getUserMissionaryPermissions(user || null, stake.id);
  }, [mounted, stake?.id, user]);

  // Dashboard Mensal
  const dashboard = useMemo(() => {
    if (!mounted || !stake?.id) {
      return {
        year: selectedYear,
        month: selectedMonth,
        monthName: MONTH_NAMES[selectedMonth - 1] || '',
        weeks: [],
        units: [],
        totalCompleted: 0,
        totalNotCompleted: 0,
        totalNotInformed: 0,
        allMeetings: [],
      };
    }
    void refreshKey;
    void dbTick;
    return getMissionaryCoordinationMonthlyDashboard(stake.id, selectedYear, selectedMonth, user);
  }, [mounted, stake?.id, selectedYear, selectedMonth, user, refreshKey, dbTick]);

  // Unidades editáveis pelo usuário logado
  const editableUnits = useMemo(() => {
    return dashboard.units.filter(u => u.canEdit);
  }, [dashboard.units]);

  // Reuniões filtradas no histórico conforme permissão
  const meetingsHistory = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !stake?.id) return [];
    return listMissionaryCoordinationMeetings(stake.id, user);
  }, [mounted, stake?.id, user, refreshKey, dbTick]);

  // Rascunhos em aberto somente das unidades editáveis pelo usuário logado
  const openDrafts = useMemo(() => {
    const editableIds = new Set(editableUnits.map(u => u.unitId));
    return meetingsHistory.filter(m => m.isDraft && editableIds.has(m.unitId));
  }, [meetingsHistory, editableUnits]);

  // Indicadores de Qualidade e Acompanhamento
  const qualityMetrics = useMemo(() => {
    if (!mounted || !stake?.id) return null;
    void refreshKey;
    void dbTick;
    return getMissionaryQualityMetrics(stake.id, selectedYear, selectedMonth, user);
  }, [mounted, stake?.id, selectedYear, selectedMonth, user, refreshKey, dbTick]);

  // Inicializa estado de edição ao clicar em "Editar" no controle mensal
  const handleStartEditControl = () => {
    const initialMap: Record<string, Record<string, MissionaryCoordinationWeekStatus>> = {};

    for (const unit of dashboard.units) {
      const unitMap: Record<string, MissionaryCoordinationWeekStatus> = {
        week1: unit.week1,
        week2: unit.week2,
        week3: unit.week3,
        week4: unit.week4,
      };
      if (unit.week5) unitMap.week5 = unit.week5;
      if (unit.week6) unitMap.week6 = unit.week6;
      if (unit.weekStatuses) {
        for (const [k, v] of Object.entries(unit.weekStatuses)) {
          unitMap[`week${k}`] = v;
        }
      }
      initialMap[unit.unitId] = unitMap;
    }

    setEditedStatuses(initialMap);
    setIsEditingControl(true);
  };

  const handleToggleWeekStatus = (unitId: string, weekKey: string) => {
    setEditedStatuses(prev => {
      const currentUnit = prev[unitId] || {};
      const currentVal = currentUnit[weekKey] || 'not_informed';
      // Ciclo: not_informed -> completed -> not_completed -> not_applicable -> not_informed
      let nextVal: MissionaryCoordinationWeekStatus = 'completed';
      if (currentVal === 'completed') nextVal = 'not_completed';
      else if (currentVal === 'not_completed') nextVal = 'not_applicable';
      else if (currentVal === 'not_applicable') nextVal = 'not_informed';
      else if (currentVal === 'not_informed') nextVal = 'completed';

      return {
        ...prev,
        [unitId]: {
          ...currentUnit,
          [weekKey]: nextVal,
        },
      };
    });
  };

  const handleSaveControl = () => {
    if (!stake?.id) return;
    try {
      const res = saveBatchMissionaryMonthStatuses(stake.id, selectedYear, selectedMonth, editedStatuses, user);
      if (res.conflicts && res.conflicts.length > 0) {
        setConflictWarningDialog(res.conflicts);
        toast.warning(
          `${res.conflicts.length} divergência(s) detectada(s): semanas com reunião registrada marcadas como não realizadas.`
        );
      } else {
        toast.success('Controle mensal atualizado com sucesso.');
      }
      setIsEditingControl(false);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar controle.');
    }
  };

  const handleDiscardDraft = (meetingId: string) => {
    setDraftToDiscardId(meetingId);
  };

  const confirmDiscardDraft = () => {
    if (!stake?.id || !draftToDiscardId) return;
    try {
      discardGuidedMeetingDraft(stake.id, draftToDiscardId, user);
      setDraftToDiscardId(null);
      toast.success('Rascunho descartado com sucesso.');
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao descartar rascunho.');
    }
  };

  // Opções para seletor de mês
  const monthOptions = MONTH_NAMES.map((name, idx) => ({
    value: String(idx + 1),
    label: name,
  }));

  const currentYearOptions = [
    { value: String(now.getFullYear() - 1), label: String(now.getFullYear() - 1) },
    { value: String(now.getFullYear()), label: String(now.getFullYear()) },
    { value: String(now.getFullYear() + 1), label: String(now.getFullYear() + 1) },
  ];

  return (
    <div className="space-y-6 sm:space-y-8" id="mission-coordination-container">
      {/* 1. Cabeçalho da Página com Voltar */}
      <header className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-management">
            Coordenação Missionária
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant">
            Acompanhamento mensal das reuniões de coordenação missionária das unidades
          </p>
        </div>
      </header>

      {/* Ação Principal em Destaque (1 toque no mobile) */}
      {editableUnits.length > 0 && (
        <section aria-label="Iniciar Coordenação Missionária Guiada">
          <div className="p-4 sm:p-5 rounded-2xl border border-management/25 bg-surface-container-lowest shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-management-container text-on-management-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="assignment" size={22} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-on-surface">
                  Coordenação Missionária Guiada
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Revise decisões anteriores, acompanhe marcos e registre designações em reunião
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              {openDrafts.length > 0 && (
                <SecondaryButton
                  iconLeft="add"
                  onClick={() =>
                    router.push(
                      editableUnits.length === 1
                        ? `/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${editableUnits[0].unitId}&mode=new`
                        : `/estaca/sumo/coordenacao-missionaria/reuniao?mode=new`
                    )
                  }
                  className="min-h-[44px] px-4 justify-center text-xs font-bold"
                >
                  Nova reunião
                </SecondaryButton>
              )}
              <PrimaryButton
                iconLeft={openDrafts.length > 0 ? 'play_arrow' : 'assignment'}
                onClick={() =>
                  router.push(
                    openDrafts.length > 0
                      ? `/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${openDrafts[0].unitId}&meetingId=${openDrafts[0].id}`
                      : editableUnits.length === 1
                        ? `/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${editableUnits[0].unitId}`
                        : `/estaca/sumo/coordenacao-missionaria/reuniao`
                  )
                }
                className="w-full sm:w-auto px-5 min-h-[44px] justify-center text-xs sm:text-sm font-bold shadow-xs active:scale-95 cursor-pointer"
              >
                {openDrafts.length > 0 ? 'Continuar rascunho' : '+ Iniciar reunião guiada'}
              </PrimaryButton>
            </div>
          </div>
        </section>
      )}

      {/* 2. PRIMEIRO CARD: Programação das Reuniões (Expansível como Dropdown / Accordion) */}
      <section aria-label="Programação das Reuniões">
        <Card
          data-open={isScheduleOpen ? 'true' : 'false'}
          className="t-acc border border-management/20 bg-surface-container-lowest rounded-2xl overflow-hidden transition-colors shadow-2xs"
        >
          {/* Cabeçalho Clicável do Dropdown */}
          <button
            type="button"
            onClick={() => setIsScheduleOpen(prev => !prev)}
            className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low/50 transition cursor-pointer select-none"
            aria-expanded={isScheduleOpen}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-management-container text-on-management-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="schedule" size={22} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Programação das Reuniões
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                  {isScheduleOpen
                    ? 'Horários padrões e formato das coordenações missionárias das unidades'
                    : 'Toque para consultar dias, horários e links das unidades'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold text-management shrink-0">
              <span className="hidden sm:inline">{isScheduleOpen ? 'Recolher' : 'Expandir'}</span>
              <span className="t-acc-chevron text-on-surface-variant" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 6.5L8 10.5L12 6.5" />
                </svg>
              </span>
            </div>
          </button>

          {/* Conteúdo Expansível (21-accordion: 0fr -> 1fr) */}
          <div className="t-acc-panel" aria-hidden={!isScheduleOpen}>
            <div className="t-acc-panel-inner">
              <div className="p-4 sm:p-6 pt-0 border-t border-outline-variant/15 space-y-4">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant/20 text-on-surface-variant text-xs sm:text-sm uppercase tracking-wider font-bold">
                      <th className="py-3 px-3 sm:px-4">Unidade</th>
                      <th className="py-3 px-3 sm:px-4">Dia</th>
                      <th className="py-3 px-3 sm:px-4">Horário</th>
                      <th className="py-3 px-2 sm:px-4 text-right sr-only">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                    {dashboard.units.map(unit => {
                      const scheduleDay = unit.schedule?.dayOfWeek;
                      const scheduleTime = unit.schedule?.time;
                      const isOnline = Boolean(unit.schedule?.onlineUrl);

                      return (
                        <tr
                          key={unit.unitId}
                          onClick={() => setSelectedUnitDetails(unit)}
                          className="hover:bg-surface-container-low/70 cursor-pointer transition-colors group"
                          title="Toque para ver programação, link de transmissão e WhatsApp do líder"
                        >
                          <td className="py-3.5 px-3 sm:px-4 font-bold text-sm sm:text-base text-on-surface">
                            <div className="flex items-center gap-2">
                              <span className="group-hover:text-management transition-colors">
                                {unit.unitName}
                              </span>
                              {isOnline && (
                                <span
                                  className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-info-container text-on-info-container border border-info-border shrink-0"
                                  title="Possui link de reunião online"
                                >
                                  <MaterialSymbol name="videocam" size={13} />
                                  Online
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 sm:px-4 text-sm sm:text-base font-medium">
                            {scheduleDay ? (
                              <span className="text-on-surface">{scheduleDay}</span>
                            ) : (
                              <span className="text-xs sm:text-sm text-on-surface-variant/70 italic">Sem informações</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 sm:px-4 text-sm sm:text-base font-semibold">
                            {scheduleTime ? (
                              <span className="inline-flex items-center gap-1.5 text-on-surface">
                                <MaterialSymbol name="schedule" size={16} className="text-management/80 shrink-0" />
                                <span>{scheduleTime}</span>
                              </span>
                            ) : (
                              <span className="text-xs sm:text-sm text-on-surface-variant/70 italic">Não informado</span>
                            )}
                          </td>
                          <td className="py-3.5 px-2 sm:px-4 text-right">
                            <MaterialSymbol
                              name="chevron_right"
                              size={20}
                              className="text-on-surface-variant/50 group-hover:text-management group-hover:translate-x-0.5 transition-all inline-block"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs text-on-surface-variant">
                <span>Toque em qualquer unidade para consultar local, link de transmissão e WhatsApp do líder</span>
              </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* 3. SEGUNDO CARD: Controle da Coordenação Missionária (Expansível como Dropdown / Accordion) */}
      <section aria-label="Controle da Coordenação Missionária">
        <Card
          data-open={isControlOpen ? 'true' : 'false'}
          className="t-acc border border-management/20 bg-surface-container-lowest rounded-2xl overflow-hidden transition-colors shadow-2xs"
        >
          {/* Cabeçalho Clicável do Dropdown */}
          <button
            type="button"
            onClick={() => setIsControlOpen(prev => !prev)}
            className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low/50 transition cursor-pointer select-none"
            aria-expanded={isControlOpen}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-management-container text-on-management-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="checklist_rtl" size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold text-on-surface">
                    Controle da Coordenação Missionária
                  </h2>
                  {isEditingControl && (
                    <StatusChip size="sm" variant="warning" label="Modo Edição" />
                  )}
                </div>
                {!isControlOpen ? (
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                    Toque para visualizar ou editar as semanas de cada unidade
                  </p>
                ) : isEditingControl ? (
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                    Toque nos círculos para alternar o status das semanas
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold text-management shrink-0">
              <span className="hidden sm:inline">{isControlOpen ? 'Recolher' : 'Expandir'}</span>
              <span className="t-acc-chevron text-on-surface-variant" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 6.5L8 10.5L12 6.5" />
                </svg>
              </span>
            </div>
          </button>

          {/* Conteúdo Expansível (21-accordion: 0fr -> 1fr) */}
          <div className="t-acc-panel" aria-hidden={!isControlOpen}>
            <div className="t-acc-panel-inner">
              <div className="p-4 sm:p-6 pt-0 border-t border-outline-variant/15 space-y-4">
              {/* Filtro: [Mês] [Ano] e Botão Editar / Cancelar / Salvar */}
              <div className="space-y-3 pt-3">
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
                  <div className="w-full sm:w-40">
                    <Select
                      value={String(selectedMonth)}
                      onChange={e => setSelectedMonth(Number(e.target.value))}
                      options={monthOptions}
                    />
                  </div>
                  <div className="w-full sm:w-32">
                    <Select
                      value={String(selectedYear)}
                      onChange={e => setSelectedYear(Number(e.target.value))}
                      options={currentYearOptions}
                    />
                  </div>
                </div>

                {/* Botão Editar / Salvar / Cancelar */}
                {!isEditingControl && editableUnits.length > 0 && (
                  <div className="pt-0.5">
                    <SecondaryButton
                      iconLeft="edit"
                      onClick={handleStartEditControl}
                      className="w-full sm:w-auto text-xs sm:text-sm px-4 min-h-11 font-semibold justify-center shadow-2xs"
                    >
                      Editar controle mensal
                    </SecondaryButton>
                  </div>
                )}

                {isEditingControl && (
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <SecondaryButton
                      onClick={() => setIsEditingControl(false)}
                      className="flex-1 sm:flex-initial text-xs sm:text-sm px-4 min-h-11 justify-center"
                    >
                      Cancelar
                    </SecondaryButton>
                    <PrimaryButton
                      onClick={handleSaveControl}
                      className="flex-1 sm:flex-initial text-xs sm:text-sm px-5 min-h-11 font-bold justify-center"
                    >
                      Salvar alterações
                    </PrimaryButton>
                  </div>
                )}
              </div>

              {/* Tabela de Círculos Dinâmica: Unidade | 1 | 2 | 3 | 4 | 5? | 6? */}
              <div className="w-full overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant/20 text-on-surface-variant font-semibold">
                      <th className="py-2.5 pr-2 sm:pr-3 text-xs sm:text-sm uppercase tracking-wider font-bold">Unidade</th>
                      {dashboard.weeks.map(week => (
                        <th
                          key={week.weekNumber}
                          className="py-2.5 px-1.5 sm:px-2.5 text-center w-12 sm:w-16 font-bold text-xs sm:text-sm"
                          title={week.label}
                        >
                          {week.weekNumber}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                    {dashboard.units.map(unit => {
                      const stateUnit = isEditingControl ? editedStatuses[unit.unitId] || {} : {};
                      const canEditThisRow = isEditingControl && unit.canEdit;

                      return (
                        <tr
                          key={unit.unitId}
                          className={`transition-colors ${
                            canEditThisRow
                              ? 'bg-primary/5 hover:bg-primary/10'
                              : 'hover:bg-surface-container-low/40'
                          }`}
                        >
                          <td className="py-3 pr-2 font-semibold text-xs sm:text-base text-on-surface">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate">{unit.unitName}</span>
                                {unit.conflicts && unit.conflicts.length > 0 && (
                                  <span
                                    className="inline-flex items-center text-warning shrink-0"
                                    title={`${unit.conflicts.length} divergência: semana com reunião registrada marcada como não realizada.`}
                                  >
                                    <MaterialSymbol name="warning" size={15} />
                                  </span>
                                )}
                                {isEditingControl && !unit.canEdit && (
                                  <span
                                    className="text-on-surface-variant/40 shrink-0"
                                    title="Unidade sob responsabilidade de outro conselheiro"
                                  >
                                    <MaterialSymbol name="lock" size={14} />
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-normal text-on-surface-variant block leading-tight mt-0.5">
                                {unit.schedule?.dayOfWeek || 'Dia não definido'}
                              </span>
                            </div>
                          </td>
                          {dashboard.weeks.map(week => {
                            const weekKey = `week${week.weekNumber}`;
                            const currentStatus = isEditingControl
                              ? (stateUnit[weekKey] || (unit.weekStatuses ? unit.weekStatuses[week.weekNumber] : (unit as any)[weekKey]) || 'not_informed')
                              : (unit.weekStatuses ? unit.weekStatuses[week.weekNumber] : (unit as any)[weekKey]) || 'not_informed';

                            const isWeekApplicable = unit.weekApplicable?.[week.weekNumber] !== false;
                            const isLockedNotApplicable = !isWeekApplicable && currentStatus === 'not_applicable';
                            const unitWeekDateIso = unit.weekDates?.[week.weekNumber];
                            const weekDateHint = unitWeekDateIso
                              ? formatWeekdayDate(unitWeekDateIso)
                              : week.compactLabel;
                            const cellTitle = isLockedNotApplicable
                              ? `Não aplicável: ${unit.schedule?.dayOfWeek || 'sem dia habitual'} não ocorre em ${week.compactLabel}`
                              : `${week.shortLabel} (${weekDateHint})`;

                            const hasConflict = unit.conflicts?.some(c => c.weekNumber === week.weekNumber);

                            return (
                              <td key={week.weekNumber} className="py-3 px-1 sm:px-2 text-center">
                                <div className="relative flex justify-center items-center min-h-[44px]">
                                  <MissionaryStatusIndicator
                                    status={currentStatus}
                                    size="lg"
                                    interactive={canEditThisRow && !isLockedNotApplicable}
                                    disabled={isEditingControl && (!unit.canEdit || isLockedNotApplicable)}
                                    title={cellTitle}
                                    onClick={() => handleToggleWeekStatus(unit.unitId, weekKey)}
                                  />
                                  {hasConflict && (
                                    <span
                                      className="absolute -top-1 -right-1 w-4 h-4 bg-warning-container text-on-warning-container border border-warning-border rounded-full flex items-center justify-center text-xs font-bold shadow-xs"
                                      title={`Aviso: Existe reunião registrada nesta semana (${week.compactLabel}), mas o indicador foi marcado como Não realizada. A ata da reunião está preservada.`}
                                    >
                                      !
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Legenda dos círculos e Período das Semanas */}
              <div className="pt-2.5 border-t border-outline-variant/20 space-y-3">
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-success inline-block shadow-2xs" />
                    <span>Realizada</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-error inline-block shadow-2xs" />
                    <span>Não realizada</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-surface-container-high border border-outline-variant/60 inline-block" />
                    <span>Não informado</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-surface-container border border-outline-variant/40 inline-flex items-center justify-center text-xs text-on-surface-variant font-bold leading-none">
                      -
                    </span>
                    <span>Não aplicável</span>
                  </span>
                </div>

                {dashboard.weeks.length > 0 && (
                  <div className="pt-2 border-t border-outline-variant/15 space-y-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <span className="text-xs font-bold text-on-surface block">Períodos do mês</span>
                      <span className="text-xs text-on-surface-variant">
                        {dashboard.weeks.length === 5
                          ? '5ª semana exibida porque há unidade com reunião prevista nos dias finais do mês.'
                          : '4 semanas exibidas conforme os dias de reunião cadastrados nas unidades.'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5">
                      {dashboard.weeks.map(w => (
                        <div
                          key={w.weekNumber}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low/80 border border-outline-variant/25 flex items-center justify-between sm:justify-start gap-2 text-xs"
                        >
                          <span className="font-semibold text-on-surface">Semana {w.weekNumber}</span>
                          <span className="text-on-surface-variant font-mono text-xs">
                            {w.compactLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Card de Acesso ao Guia de Coordenação Missionária */}
      <section aria-label="Guia de Coordenação Missionária">
        <Link
          href="/estaca/sumo/coordenacao-missionaria/guia"
          className="block no-underline group p-4 sm:p-5 rounded-2xl border border-management/30 hover:border-management bg-surface-container-lowest/80 hover:bg-surface-container-lowest transition-all shadow-2xs hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          id="btn-access-missionary-guide"
        >
          <div className="flex items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-full bg-management/15 text-management flex items-center justify-center shrink-0 group-hover:bg-management/25 transition-colors">
                <MaterialSymbol name="menu_book" size={24} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-on-surface truncate group-hover:text-management transition-colors">
                    Guia de Coordenação Missionária
                  </h2>
                </div>
                <p className="text-xs text-on-surface-variant line-clamp-2 mt-0.5 leading-relaxed">
                  Responsabilidades dos sumos conselheiros, orientações para as reuniões e acompanhamento das alas.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0 text-on-surface-variant group-hover:text-management transition-colors">
              <span className="hidden sm:inline text-xs font-semibold">Consultar</span>
              <MaterialSymbol name="chevron_right" size={20} />
            </div>
          </div>
        </Link>
      </section>

      {/* Banner de Rascunho(s) em Andamento */}
      {openDrafts.length > 0 && (
        <div className="space-y-2.5">
          {openDrafts.map(draft => {
            const draftUnitName =
              dashboard.units.find(u => u.unitId === draft.unitId)?.unitName || 'Unidade';
            return (
              <div
                key={draft.id}
                className="p-4 rounded-2xl bg-management/10 text-on-surface border border-management/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-management/20 flex items-center justify-center shrink-0 text-management">
                    <MaterialSymbol name="edit_document" size={20} />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-on-surface">
                      Reunião em rascunho — {draftUnitName}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {formatWeekdayDate(draft.date) || draft.date.split('-').reverse().join('/')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDiscardDraft(draft.id)}
                    className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-xl border border-error-border bg-error-container/60 text-on-error-container hover:bg-error-container font-bold text-xs transition cursor-pointer select-none"
                  >
                    Descartar
                  </button>
                  <Link
                    href={`/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${draft.unitId}&meetingId=${draft.id}`}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-management text-on-management font-bold text-xs no-underline hover:bg-management-hover transition shadow-2xs"
                  >
                    <MaterialSymbol name="play_arrow" size={16} />
                    <span>Continuar reunião</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ação principal já posicionada no topo da página */}

      {/* 4. BLOCO: Acompanhamento e Qualidade do Planejamento (Painel de Tomada de Decisão) */}
      {qualityMetrics && (
        <MissionaryPlanningQualityCard
          metrics={qualityMetrics}
          monthName={MONTH_NAMES[selectedMonth - 1] || ''}
        />
      )}

      {/* 5. BLOCO: Histórico de Reuniões (Navega para a página dedicada da reunião) */}
      <section aria-label="Histórico de Reuniões" className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Histórico de Reuniões</h2>
          <p className="text-xs text-on-surface-variant">
            {permissions.canEditAll
              ? 'Todas as reuniões cadastradas nas unidades da Estaca — toque em qualquer reunião para ver a ata completa e editar'
              : 'Reuniões cadastradas nas unidades sob sua responsabilidade — toque em qualquer reunião para ver a ata completa e editar'}
          </p>
        </div>

        {meetingsHistory.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {meetingsHistory.map(m => {
              const unit = dashboard.units.find(u => u.unitId === m.unitId);
              const unitName = unit?.unitName || 'Unidade';
              const displayDate = formatWeekdayDate(m.date) || m.date.split('-').reverse().join('/');
              const participantsCount = m.participants?.filter(p => p.present).length || 0;
              const peopleDiscussedCount = m.discussions?.length || 0;
              const newActionsCount = m.newActionItemIds?.length || 0;

              return (
                <Link
                  key={m.id}
                  href={`/estaca/sumo/coordenacao-missionaria/reuniao/${m.id}`}
                  className="no-underline p-4 border border-outline-variant/30 hover:border-management/50 bg-surface-container-lowest flex flex-col justify-between gap-3 cursor-pointer transition-all shadow-2xs hover:shadow-xs rounded-2xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-on-surface text-base group-hover:text-management transition-colors">
                          {unitName}
                        </h3>
                        <p className="text-xs text-on-surface-variant">
                          {m.weekNumber}ª semana do mês
                        </p>
                      </div>
                      {m.isDraft && (
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          <StatusChip size="sm" variant="warning" label="Rascunho" />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                        <MaterialSymbol name="calendar_today" size={14} className="text-management" />
                        <span>{displayDate}</span>
                      </span>
                      {m.time && (
                        <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                          <MaterialSymbol name="schedule" size={14} className="text-management" />
                          <span>{m.time}</span>
                        </span>
                      )}
                    </div>

                    {/* Resumo do Conteúdo da Ata */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {participantsCount > 0 && (
                        <StatusChip
                          size="sm"
                          variant="neutral"
                          label={`${participantsCount} ${participantsCount === 1 ? 'presente' : 'presentes'}`}
                        />
                      )}
                      {peopleDiscussedCount > 0 && (
                        <StatusChip
                          size="sm"
                          variant="info"
                          label={`${peopleDiscussedCount} ${peopleDiscussedCount === 1 ? 'pessoa acompanhada' : 'pessoas acompanhadas'}`}
                        />
                      )}
                      {newActionsCount > 0 && (
                        <StatusChip
                          size="sm"
                          variant="success"
                          label={`${newActionsCount} ${newActionsCount === 1 ? 'meta definida' : 'metas definidas'}`}
                        />
                      )}
                    </div>

                    {m.notes && (
                      <p className="text-xs text-on-surface-variant bg-surface-container-low p-2 rounded-lg line-clamp-2 italic">
                        &quot;{m.notes}&quot;
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs">
                    <span className="text-xs text-on-surface-variant">
                      Lançado por: {m.createdBy || 'Liderança'}
                    </span>
                    <span className="font-semibold text-management flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      Ver ata e decisões →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <Card className="p-6 border border-outline-variant/30 bg-surface-container-lowest text-center space-y-2 rounded-2xl">
            <MaterialSymbol name="event_busy" size={32} className="text-on-surface-variant/40 mx-auto" />
            <p className="text-sm font-semibold text-on-surface">Nenhuma reunião registrada</p>
            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
              Utilize o botão acima &quot;+ Iniciar reunião guiada&quot; para conduzir e registrar as reuniões de coordenação missionária realizadas pelas unidades.
            </p>
          </Card>
        )}
      </section>

      {/* MODAL: Detalhes da Programação da Unidade (buscados do Perfil da Unidade) */}
      {selectedUnitDetails && (
        <AppDialog
          isOpen={selectedUnitDetails !== null}
          onClose={() => setSelectedUnitDetails(null)}
          title={`Coordenação Missionária — ${selectedUnitDetails.unitName}`}
          className="max-w-md"
        >
          <div className="space-y-4 pt-2 text-xs sm:text-sm">
            {/* Informações de Data, Horário e Formato */}
            <div className="bg-surface-container-low p-3.5 sm:p-4 rounded-xl border border-outline-variant/20 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-management block">
                Padrão e Programação da Unidade
              </span>

              {selectedUnitDetails.schedule &&
              (selectedUnitDetails.schedule.dayOfWeek ||
                selectedUnitDetails.schedule.time ||
                selectedUnitDetails.schedule.location ||
                selectedUnitDetails.schedule.onlineUrl) ? (
                <>
                  <div className="grid grid-cols-2 gap-3 text-on-surface">
                    <div>
                      <span className="text-xs text-on-surface-variant block">Dia da semana</span>
                      <span className="font-semibold text-sm sm:text-base">
                        {selectedUnitDetails.schedule.dayOfWeek || (
                          <span className="text-xs text-on-surface-variant/70 italic">Sem informações</span>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-on-surface-variant block">Horário</span>
                      <span className="font-semibold text-sm sm:text-base">
                        {selectedUnitDetails.schedule.time || (
                          <span className="text-xs text-on-surface-variant/70 italic">Sem informações</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Formato Presencial ou Online com Link Clicável */}
                  <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                    <span className="text-xs text-on-surface-variant block font-medium">Formato e Local / Link</span>
                    {selectedUnitDetails.schedule.onlineUrl ? (
                      <div className="p-3 bg-primary/10 rounded-xl border border-primary/20 space-y-2">
                        <div className="flex items-center gap-1.5 font-bold text-primary text-xs sm:text-sm">
                          <MaterialSymbol name="videocam" size={18} />
                          <span>Reunião Online</span>
                        </div>
                        <p className="text-xs break-all text-on-surface font-mono">
                          {selectedUnitDetails.schedule.onlineUrl}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={selectedUnitDetails.schedule.onlineUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-on-primary font-semibold text-xs no-underline transition shadow-2xs active:scale-95"
                          >
                            <MaterialSymbol name="open_in_new" size={16} />
                            <span>Acessar reunião online</span>
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              const copied = await copyToClipboard(
                                selectedUnitDetails.schedule!.onlineUrl!
                              );
                              if (copied) {
                                toast.success('Link copiado!');
                              } else {
                                toast.error('Não foi possível copiar o link.');
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs transition border border-outline-variant/30 cursor-pointer active:scale-95"
                          >
                            <MaterialSymbol name="content_copy" size={15} />
                            <span>Copiar link</span>
                          </button>
                        </div>
                      </div>
                    ) : selectedUnitDetails.schedule.location ? (
                      <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/20 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-on-surface text-xs sm:text-sm">
                          <MaterialSymbol name="location_on" size={18} className="text-management" />
                          <span>Reunião Presencial</span>
                        </div>
                        <p className="text-xs sm:text-sm text-on-surface">
                          {selectedUnitDetails.schedule.location}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-on-surface-variant/70 italic">
                        Sem informações de local ou link cadastradas.
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-3 rounded-lg bg-surface-container text-xs text-on-surface-variant italic">
                  Sem informações de programação cadastradas no Perfil da Unidade.
                </div>
              )}
            </div>

            {/* Líder da Obra Missionária da Unidade + WhatsApp */}
            <div className="bg-surface-container-lowest p-3.5 sm:p-4 rounded-xl border border-outline-variant/30 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-management block">
                Líder da Obra Missionária
              </span>
              {selectedUnitDetails.leader ? (
                <div className="space-y-3">
                  <div>
                    <p className="font-bold text-on-surface text-sm sm:text-base">
                      {selectedUnitDetails.leader.name}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {selectedUnitDetails.leader.title}
                    </p>
                    {selectedUnitDetails.leader.phone ? (
                      <p className="text-xs text-on-surface-variant font-mono mt-0.5">
                        {selectedUnitDetails.leader.phone}
                      </p>
                    ) : (
                      <p className="text-xs text-on-surface-variant/70 italic mt-0.5">
                        Telefone não cadastrado
                      </p>
                    )}
                  </div>

                  {selectedUnitDetails.leader.cleanPhone ? (
                    <ContactActionButton
                      phone={selectedUnitDetails.leader.phone}
                      whatsappText={`Olá ${selectedUnitDetails.leader.name}, graças pelo zelo na coordenação missionária da ${selectedUnitDetails.unitName}.`}
                      label="Enviar mensagem WhatsApp"
                      className="w-full rounded-xl min-h-[44px] py-2.5 px-4 text-xs sm:text-sm font-bold"
                    />
                  ) : (
                    <div className="p-2.5 rounded-lg bg-surface-container-low text-xs text-on-surface-variant italic">
                      Botão WhatsApp indisponível: telefone válido não cadastrado.
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-surface-container-low text-xs text-on-surface-variant italic">
                  Sem informações cadastradas: Líder da Obra Missionária não cadastrado no Perfil da Unidade.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <SecondaryButton
                onClick={() => setSelectedUnitDetails(null)}
                className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm"
              >
                Fechar
              </SecondaryButton>
            </div>
          </div>
        </AppDialog>
      )}

      {/* Diálogo de Aviso de Divergência de Indicadores */}
      {conflictWarningDialog && (
        <AppDialog
          isOpen={Boolean(conflictWarningDialog)}
          onClose={() => setConflictWarningDialog(null)}
          title="Aviso de Divergência de Indicadores"
          className="max-w-md"
        >
          <div className="space-y-3.5 pt-2">
            <div className="p-3 rounded-xl bg-warning-container border border-warning-border text-on-warning-container text-xs sm:text-sm">
              <p className="font-semibold mb-1">
                Atenção: semanas marcadas como &quot;Não realizada&quot; possuem reuniões com ata!
              </p>
              <p className="text-xs opacity-90">
                A marcação manual foi registrada, mas as atas e o histórico das reuniões foram <strong>integralmente preservados</strong>.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Divergências identificadas:
              </span>
              <ul className="space-y-1.5 text-xs bg-surface-container-low p-3 rounded-xl border border-outline-variant/30 max-h-48 overflow-y-auto">
                {conflictWarningDialog.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-on-surface">
                    <MaterialSymbol name="warning" size={16} className="text-warning shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-on-surface">{c.unitName}</strong> — {c.weekLabel} (data: {c.meetingDate})
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end pt-2">
              <PrimaryButton
                onClick={() => setConflictWarningDialog(null)}
                className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm font-bold"
              >
                Entendido
              </PrimaryButton>
            </div>
          </div>
        </AppDialog>
      )}

      <ConfirmDialog
        isOpen={draftToDiscardId !== null}
        title="Descartar este rascunho?"
        description="As ações temporárias criadas neste rascunho serão removidas. Reuniões e designações de semanas anteriores permanecerão intactas."
        confirmText="Confirmar e descartar"
        cancelText="Cancelar"
        isDestructive
        onConfirm={confirmDiscardDraft}
        onCancel={() => setDraftToDiscardId(null)}
      />
    </div>
  );
}

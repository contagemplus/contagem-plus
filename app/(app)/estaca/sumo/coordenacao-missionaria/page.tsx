'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Input,
  TextArea,
  Select,
  AppDialog,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getMissionaryCoordinationMonthlyDashboard,
  getUserMissionaryPermissions,
  saveBatchMissionaryMonthStatuses,
  createMissionaryCoordinationMeeting,
  deleteMissionaryCoordinationMeeting,
  listMissionaryCoordinationMeetings,
  MONTH_NAMES,
  formatWeekdayDate,
  type UnitMissionaryMonthRow,
  type MissionaryCoordinationWeekStatus,
} from '@/lib/services/stake-mission-coordination';
import { getMissionaryQualityMetrics } from '@/lib/services/missionary-guided-service';
import type { MissionaryCoordinationMeeting } from '@/lib/types';
import { MissionaryStatusIndicator } from '@/components/stake/management/missionary-status-indicator';

export default function MissionCoordinationPage() {
  const { stake } = useStakeScope();
  const { user } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  // Estados de Edição do Controle Mensal
  const [isEditingControl, setIsEditingControl] = useState(false);
  const [editedStatuses, setEditedStatuses] = useState<
    Record<
      string,
      {
        week1: MissionaryCoordinationWeekStatus;
        week2: MissionaryCoordinationWeekStatus;
        week3: MissionaryCoordinationWeekStatus;
        week4: MissionaryCoordinationWeekStatus;
      }
    >
  >({});

  // Estados de Modais
  const [selectedUnitDetails, setSelectedUnitDetails] = useState<UnitMissionaryMonthRow | null>(null);
  const [selectedMeetingDetails, setSelectedMeetingDetails] = useState<MissionaryCoordinationMeeting | null>(null);
  const [isLaunchModalOpen, setIsLaunchModalOpen] = useState(false);

  // Formulário de Lançamento de Reunião
  const [launchUnitId, setLaunchUnitId] = useState('');
  const [launchDate, setLaunchDate] = useState(new Date().toISOString().slice(0, 10));
  const [launchTime, setLaunchTime] = useState('19:30');
  const [launchFormat, setLaunchFormat] = useState<'presencial' | 'online'>('presencial');
  const [launchLocationOrLink, setLaunchLocationOrLink] = useState('');
  const [launchNotes, setLaunchNotes] = useState('');
  const [isSavingLaunch, setIsSavingLaunch] = useState(false);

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
    return getMissionaryCoordinationMonthlyDashboard(stake.id, selectedYear, selectedMonth, user);
  }, [mounted, stake?.id, selectedYear, selectedMonth, user, refreshKey]);

  // Unidades editáveis pelo usuário logado
  const editableUnits = useMemo(() => {
    return dashboard.units.filter(u => u.canEdit);
  }, [dashboard.units]);

  // Reuniões filtradas no histórico conforme permissão
  const meetingsHistory = useMemo(() => {
    void refreshKey;
    if (!mounted || !stake?.id) return [];
    return listMissionaryCoordinationMeetings(stake.id, user);
  }, [mounted, stake?.id, user, refreshKey]);

  // Rascunhos em aberto das unidades editáveis
  const openDrafts = useMemo(() => {
    return meetingsHistory.filter(m => m.isDraft);
  }, [meetingsHistory]);

  // Indicadores de Qualidade e Acompanhamento
  const qualityMetrics = useMemo(() => {
    if (!mounted || !stake?.id) return null;
    void refreshKey;
    return getMissionaryQualityMetrics(stake.id, selectedYear, selectedMonth, user);
  }, [mounted, stake?.id, selectedYear, selectedMonth, user, refreshKey]);

  // Inicializa estado de edição ao clicar em "Editar" no controle mensal
  const handleStartEditControl = () => {
    const initialMap: Record<
      string,
      {
        week1: MissionaryCoordinationWeekStatus;
        week2: MissionaryCoordinationWeekStatus;
        week3: MissionaryCoordinationWeekStatus;
        week4: MissionaryCoordinationWeekStatus;
      }
    > = {};

    for (const unit of dashboard.units) {
      initialMap[unit.unitId] = {
        week1: unit.week1,
        week2: unit.week2,
        week3: unit.week3,
        week4: unit.week4,
      };
    }

    setEditedStatuses(initialMap);
    setIsEditingControl(true);
  };

  const handleToggleWeekStatus = (unitId: string, week: 'week1' | 'week2' | 'week3' | 'week4') => {
    setEditedStatuses(prev => {
      const currentUnit = prev[unitId] || {
        week1: 'not_informed',
        week2: 'not_informed',
        week3: 'not_informed',
        week4: 'not_informed',
      };
      const currentVal = currentUnit[week];
      // Ciclo: not_informed -> completed -> not_completed -> not_informed
      let nextVal: MissionaryCoordinationWeekStatus = 'completed';
      if (currentVal === 'completed') nextVal = 'not_completed';
      else if (currentVal === 'not_completed') nextVal = 'not_informed';

      return {
        ...prev,
        [unitId]: {
          ...currentUnit,
          [week]: nextVal,
        },
      };
    });
  };

  const handleSaveControl = () => {
    if (!stake?.id) return;
    try {
      saveBatchMissionaryMonthStatuses(stake.id, selectedYear, selectedMonth, editedStatuses, user);
      toast.success('Controle mensal atualizado com sucesso.');
      setIsEditingControl(false);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar controle.');
    }
  };

  // Abrir Modal de Lançamento
  const handleOpenLaunchModal = () => {
    if (editableUnits.length === 1) {
      setLaunchUnitId(editableUnits[0].unitId);
      const sched = editableUnits[0].schedule;
      if (sched?.time) setLaunchTime(sched.time);
      if (sched?.location) {
        setLaunchFormat('presencial');
        setLaunchLocationOrLink(sched.location);
      } else if (sched?.onlineUrl) {
        setLaunchFormat('online');
        setLaunchLocationOrLink(sched.onlineUrl);
      }
    } else {
      setLaunchUnitId(editableUnits[0]?.unitId || '');
    }
    setLaunchDate(new Date().toISOString().slice(0, 10));
    setLaunchNotes('');
    setIsLaunchModalOpen(true);
  };

  const handleUnitSelectInModal = (uId: string) => {
    setLaunchUnitId(uId);
    const unitRow = dashboard.units.find(u => u.unitId === uId);
    if (unitRow?.schedule) {
      if (unitRow.schedule.time) setLaunchTime(unitRow.schedule.time);
      if (unitRow.schedule.onlineUrl) {
        setLaunchFormat('online');
        setLaunchLocationOrLink(unitRow.schedule.onlineUrl);
      } else if (unitRow.schedule.location) {
        setLaunchFormat('presencial');
        setLaunchLocationOrLink(unitRow.schedule.location);
      }
    }
  };

  const handleSaveMeetingLaunch = () => {
    if (!stake?.id || !launchUnitId) {
      toast.error('Selecione uma unidade.');
      return;
    }
    setIsSavingLaunch(true);
    try {
      createMissionaryCoordinationMeeting(
        {
          stakeId: stake.id,
          unitId: launchUnitId,
          date: launchDate,
          time: launchTime,
          format: launchFormat,
          location: launchFormat === 'presencial' ? launchLocationOrLink : undefined,
          onlineLink: launchFormat === 'online' ? launchLocationOrLink : undefined,
          notes: launchNotes,
          authorId: user?.id,
          authorName: user?.username,
        },
        user
      );
      toast.success('Reunião de coordenação lançada com sucesso.');
      setIsLaunchModalOpen(false);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao lançar reunião.');
    } finally {
      setIsSavingLaunch(false);
    }
  };

  const handleDeleteMeeting = (meetingId: string) => {
    if (!stake?.id) return;
    if (!confirm('Deseja excluir o registro desta reunião?')) return;
    try {
      deleteMissionaryCoordinationMeeting(stake.id, meetingId, user);
      toast.success('Registro excluído.');
      setSelectedMeetingDetails(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir.');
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

      {/* 2. PRIMEIRO CARD: Programação das Reuniões (Informativo da programação padrão das unidades) */}
      <section aria-label="Programação das Reuniões">
        <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4 rounded-2xl">
          <div className="pb-2 border-b border-outline-variant/20">
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Programação das Reuniões
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Horários padrões das coordenações missionárias das unidades
            </p>
          </div>

          {/* Tabela intuitiva com fontes ampliadas: UNIDADE | DIA | HORÁRIO (coluna formato removida) */}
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
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-management/10 text-management border border-management/20 shrink-0"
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
        </Card>
      </section>

      {/* 3. SEGUNDO CARD: Controle da Coordenação Missionária */}
      <section aria-label="Controle da Coordenação Missionária">
        <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4 rounded-2xl">
          {/* Título sem botão lateral para nunca quebrar em telas móveis */}
          <div className="pb-2 border-b border-outline-variant/20">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Controle da Coordenação Missionária
              </h2>
              {isEditingControl && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-800 border border-amber-500/30">
                  Modo Edição
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              {isEditingControl
                ? 'Clique nos círculos para alternar o status das semanas'
                : 'Acompanhamento mensal das 4 semanas'}
            </p>
          </div>

          {/* Filtro: [Mês] [Ano] e Botão Editar / Cancelar / Salvar RIGOROSAMENTE ABAIXO do filtro */}
          <div className="space-y-3">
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

            {/* Botão Editar / Salvar / Cancelar rigorosamente ABAIXO do filtro */}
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

          {/* Tabela de Círculos: Unidade | 1 | 2 | 3 | 4 */}
          <div className="w-full overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/20 text-on-surface-variant font-semibold">
                  <th className="py-2.5 pr-3 text-xs sm:text-sm uppercase tracking-wider font-bold">Unidade</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center w-14 sm:w-20 font-bold text-xs sm:text-sm">1</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center w-14 sm:w-20 font-bold text-xs sm:text-sm">2</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center w-14 sm:w-20 font-bold text-xs sm:text-sm">3</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center w-14 sm:w-20 font-bold text-xs sm:text-sm">4</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10">
                {dashboard.units.map(unit => {
                  const stateWeeks = isEditingControl
                    ? editedStatuses[unit.unitId] || {
                        week1: unit.week1,
                        week2: unit.week2,
                        week3: unit.week3,
                        week4: unit.week4,
                      }
                    : {
                        week1: unit.week1,
                        week2: unit.week2,
                        week3: unit.week3,
                        week4: unit.week4,
                      };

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
                      <td className="py-3 pr-3 font-semibold text-sm sm:text-base text-on-surface">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate">{unit.unitName}</span>
                          {isEditingControl && !unit.canEdit && (
                            <span
                              className="text-on-surface-variant/40"
                              title="Unidade sob responsabilidade de outro conselheiro"
                            >
                              <MaterialSymbol name="lock" size={14} />
                            </span>
                          )}
                        </div>
                      </td>
                      {(['week1', 'week2', 'week3', 'week4'] as const).map(w => (
                        <td key={w} className="py-3 px-2 sm:px-3 text-center">
                          <div className="flex justify-center items-center min-h-[44px]">
                            <MissionaryStatusIndicator
                              status={stateWeeks[w]}
                              size="lg"
                              interactive={canEditThisRow}
                              disabled={isEditingControl && !unit.canEdit}
                              onClick={() => handleToggleWeekStatus(unit.unitId, w)}
                            />
                          </div>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Legenda dos círculos */}
          <div className="pt-2 border-t border-outline-variant/20 flex flex-wrap items-center gap-4 text-xs text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
              <span>Realizada</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
              <span>Não realizada</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-surface-container-high border border-outline-variant/60 inline-block" />
              <span>Não informado (estado inicial)</span>
            </span>
          </div>
        </Card>
      </section>

      {/* Banner de Rascunho em Andamento */}
      {openDrafts.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0 text-amber-900 dark:text-amber-200">
              <MaterialSymbol name="edit_document" size={20} />
            </div>
            <div>
              <p className="font-bold text-sm">
                Existe uma reunião em rascunho em andamento
              </p>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                {openDrafts.map(d => dashboard.units.find(u => u.unitId === d.unitId)?.unitName || 'Unidade').join(', ')}
              </p>
            </div>
          </div>

          <Link
            href={`/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${openDrafts[0].unitId}&meetingId=${openDrafts[0].id}`}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-management text-white font-bold text-xs no-underline hover:bg-management/90 transition shadow-2xs"
          >
            <MaterialSymbol name="play_arrow" size={16} />
            <span>Continuar reunião</span>
          </Link>
        </div>
      )}

      {/* Botões de Ação para Iniciar Reunião Guiada */}
      {editableUnits.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1 pb-1">
          <Link
            href={
              editableUnits.length === 1
                ? `/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${editableUnits[0].unitId}`
                : `/estaca/sumo/coordenacao-missionaria/reuniao`
            }
            className="w-full sm:w-auto no-underline"
          >
            <PrimaryButton
              iconLeft="assignment"
              className="w-full sm:w-auto px-8 py-3.5 justify-center text-sm font-bold shadow-xs active:scale-95 cursor-pointer"
            >
              + Iniciar reunião guiada
            </PrimaryButton>
          </Link>

          <SecondaryButton
            iconLeft="schedule"
            onClick={handleOpenLaunchModal}
            className="w-full sm:w-auto px-5 py-3.5 justify-center text-xs sm:text-sm font-semibold"
            title="Lançar apenas data e presença sem guiar a pauta"
          >
            Lançamento rápido
          </SecondaryButton>
        </div>
      )}

      {/* 4. BLOCO: Indicadores de Acompanhamento e Qualidade (Sumo Conselheiro e Liderança) */}
      {qualityMetrics && (
        <section aria-label="Indicadores de Qualidade e Acompanhamento">
          <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4 rounded-2xl">
            <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
                  <MaterialSymbol name="insights" size={20} className="text-management" />
                  <span>Acompanhamento e Qualidade do Planejamento</span>
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  Avaliação da continuidade das ações e apoio da Estaca às unidades
                </p>
              </div>
            </div>

            {/* Painel de Indicadores de Ações */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[11px] text-on-surface-variant block font-medium">Ações Planejadas</span>
                <span className="text-xl font-bold text-on-surface">
                  {qualityMetrics.totalPlannedActions}
                </span>
                <span className="text-[10px] text-on-surface-variant block mt-0.5">Total de designações</span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-[11px] text-emerald-900 dark:text-emerald-300 block font-medium">Realizadas</span>
                <span className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                  {qualityMetrics.totalCompletedActions}
                </span>
                <span className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 block mt-0.5">
                  {qualityMetrics.achievedOutcomeCount} com objetivo alcançado
                </span>
              </div>

              <div className="p-3 rounded-xl bg-primary/10 border border-primary/20">
                <span className="text-[11px] text-primary block font-medium">Pendências Ativas</span>
                <span className="text-xl font-bold text-primary">
                  {qualityMetrics.totalPendingActions}
                </span>
                <span className="text-[10px] text-on-surface-variant block mt-0.5">Ações para próxima reunião</span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[11px] text-on-surface-variant block font-medium">Precisam de Ajustes</span>
                <span className="text-xl font-bold text-management">
                  {qualityMetrics.needsAdjustmentCount}
                </span>
                <span className="text-[10px] text-on-surface-variant block mt-0.5">Mudança de abordagem</span>
              </div>
            </div>

            {/* Necessidades de Apoio da Estaca */}
            {qualityMetrics.unitSupportNeeds.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider">
                  <MaterialSymbol name="support_agent" size={17} />
                  <span>Necessidades de Apoio da Estaca Sinalizadas pelas Unidades</span>
                </div>
                <div className="space-y-1.5">
                  {qualityMetrics.unitSupportNeeds.map((item, idx) => (
                    <div key={idx} className="text-xs bg-white/40 dark:bg-black/20 p-2 rounded-lg">
                      <span className="font-bold text-on-surface">{item.unitName}: </span>
                      <span>{item.notes || item.need}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* 4. BLOCO: Histórico de Reuniões */}
      <section aria-label="Histórico de Reuniões" className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Histórico de Reuniões</h2>
          <p className="text-xs text-on-surface-variant">
            {permissions.canEditAll
              ? 'Todas as reuniões cadastradas nas unidades da Estaca'
              : 'Reuniões cadastradas nas unidades sob sua responsabilidade'}
          </p>
        </div>

        {meetingsHistory.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {meetingsHistory.map(m => {
              const unit = dashboard.units.find(u => u.unitId === m.unitId);
              const unitName = unit?.unitName || 'Unidade';
              const displayDate = formatWeekdayDate(m.date) || m.date.split('-').reverse().join('/');

              return (
                <Card
                  key={m.id}
                  isClickable
                  onClick={() => setSelectedMeetingDetails(m)}
                  className="p-4 border border-outline-variant/30 hover:border-management/40 bg-surface-container-lowest flex flex-col justify-between gap-3 cursor-pointer group"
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
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          m.format === 'online'
                            ? 'bg-management/10 text-management border-management/20'
                            : 'bg-surface-container text-on-surface-variant border-outline-variant/30'
                        }`}
                      >
                        {m.format === 'online' ? 'Online' : 'Presencial'}
                      </span>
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

                    {m.notes && (
                      <p className="text-xs text-on-surface-variant bg-surface-container-low p-2 rounded-lg line-clamp-2 italic">
                        &quot;{m.notes}&quot;
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-on-surface-variant">
                      Lançado por: {m.createdBy || 'Liderança'}
                    </span>
                    <span className="font-semibold text-management flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      Ver detalhes →
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="p-6 border border-outline-variant/30 bg-surface-container-lowest text-center space-y-2">
            <MaterialSymbol name="event_busy" size={32} className="text-on-surface-variant/40 mx-auto" />
            <p className="text-sm font-semibold text-on-surface">Nenhuma reunião registrada</p>
            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
              Utilize o botão acima &quot;+ Lançar reunião&quot; para registrar as reuniões de coordenação missionária realizadas pelas unidades.
            </p>
          </Card>
        )}
      </section>

      {/* MODAL 1: Detalhes da Reunião da Unidade (buscados do Perfil da Unidade) */}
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
                      <span className="text-[11px] text-on-surface-variant block">Dia da semana</span>
                      <span className="font-semibold text-sm sm:text-base">
                        {selectedUnitDetails.schedule.dayOfWeek || (
                          <span className="text-xs text-on-surface-variant/70 italic">Sem informações</span>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-on-surface-variant block">Horário</span>
                      <span className="font-semibold text-sm sm:text-base">
                        {selectedUnitDetails.schedule.time || (
                          <span className="text-xs text-on-surface-variant/70 italic">Sem informações</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Formato Presencial ou Online com Link Clicável */}
                  <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                    <span className="text-[11px] text-on-surface-variant block font-medium">Formato e Local / Link</span>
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
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-semibold text-xs no-underline transition shadow-2xs active:scale-95"
                          >
                            <MaterialSymbol name="open_in_new" size={16} />
                            <span>Acessar reunião online</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(selectedUnitDetails.schedule!.onlineUrl!);
                              toast.success('Link copiado!');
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
                    <a
                      href={`https://wa.me/55${selectedUnitDetails.leader.cleanPhone}?text=Ol%C3%A1%20${encodeURIComponent(
                        selectedUnitDetails.leader.name
                      )},%20gra%C3%A7as%20pelo%20zelo%20na%20coordena%C3%A7%C3%A3o%20mission%C3%A1ria%20da%20${encodeURIComponent(
                        selectedUnitDetails.unitName
                      )}.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full min-h-11 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition shadow-2xs no-underline active:scale-95 cursor-pointer"
                    >
                      <MaterialSymbol name="chat" size={18} />
                      <span>Enviar mensagem WhatsApp</span>
                    </a>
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

      {/* MODAL 2: Detalhes de Reunião Específica do Histórico */}
      {selectedMeetingDetails && (
        <AppDialog
          isOpen={selectedMeetingDetails !== null}
          onClose={() => setSelectedMeetingDetails(null)}
          title="Detalhes da Reunião de Coordenação"
          className="max-w-md"
        >
          <div className="space-y-4 pt-2 text-xs sm:text-sm">
            <div className="bg-surface-container-low p-3.5 sm:p-4 rounded-xl border border-outline-variant/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-on-surface text-base sm:text-lg">
                  {dashboard.units.find(u => u.unitId === selectedMeetingDetails.unitId)?.unitName}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    selectedMeetingDetails.format === 'online'
                      ? 'bg-management/10 text-management border-management/20'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant/30'
                  }`}
                >
                  {selectedMeetingDetails.format === 'online' ? 'Online' : 'Presencial'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-on-surface pt-1">
                <div>
                  <span className="text-[11px] text-on-surface-variant block">Data</span>
                  <span className="font-semibold text-sm">
                    {formatWeekdayDate(selectedMeetingDetails.date)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-on-surface-variant block">Horário</span>
                  <span className="font-semibold text-sm">{selectedMeetingDetails.time || '—'}</span>
                </div>
              </div>

              {selectedMeetingDetails.format === 'online' && selectedMeetingDetails.onlineLink ? (
                <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                  <span className="text-[11px] text-on-surface-variant block font-medium">Link da transmissão:</span>
                  <p className="text-xs break-all text-on-surface font-mono">
                    {selectedMeetingDetails.onlineLink}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={selectedMeetingDetails.onlineLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-semibold text-xs no-underline transition shadow-2xs"
                    >
                      <MaterialSymbol name="open_in_new" size={16} />
                      <span>Acessar reunião online</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(selectedMeetingDetails.onlineLink!);
                        toast.success('Link copiado!');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs transition border border-outline-variant/30 cursor-pointer"
                    >
                      <MaterialSymbol name="content_copy" size={15} />
                      <span>Copiar link</span>
                    </button>
                  </div>
                </div>
              ) : selectedMeetingDetails.location ? (
                <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                  <span className="text-[11px] text-on-surface-variant block font-medium">Local:</span>
                  <p className="text-xs sm:text-sm text-on-surface font-medium">
                    {selectedMeetingDetails.location}
                  </p>
                </div>
              ) : null}

              {selectedMeetingDetails.isDraft && (
                <div className="p-3 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Esta reunião está salva como rascunho.</span>
                  <Link
                    href={`/estaca/sumo/coordenacao-missionaria/reuniao?unitId=${selectedMeetingDetails.unitId}&meetingId=${selectedMeetingDetails.id}`}
                    className="px-3 py-1.5 rounded-lg bg-management text-white text-xs font-bold no-underline hover:bg-management/90 shadow-2xs"
                  >
                    Continuar reunião
                  </Link>
                </div>
              )}

              {/* Participantes Presentes */}
              {selectedMeetingDetails.participants && selectedMeetingDetails.participants.length > 0 && (
                <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                  <span className="text-[11px] font-bold text-on-surface-variant block uppercase tracking-wider">
                    Participantes Presentes:
                  </span>
                  <p className="text-xs text-on-surface font-medium">
                    {selectedMeetingDetails.participants.filter(p => p.present).map(p => p.name).join(', ') || 'Nenhum marcado'}
                  </p>
                </div>
              )}

              {/* Pessoas Abordadas */}
              {selectedMeetingDetails.discussions && selectedMeetingDetails.discussions.length > 0 && (
                <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                  <span className="text-[11px] font-bold text-on-surface-variant block uppercase tracking-wider">
                    Pessoas Acompanhadas ({selectedMeetingDetails.discussions.length}):
                  </span>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {selectedMeetingDetails.discussions.map(d => (
                      <span key={d.personId} className="px-2 py-0.5 rounded-md text-[11px] bg-surface-container border border-outline-variant/30 text-on-surface font-semibold">
                        {d.personName}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedMeetingDetails.notes && (
                <div className="pt-2 border-t border-outline-variant/20">
                  <span className="text-[11px] text-on-surface-variant block">Observações:</span>
                  <p className="text-xs text-on-surface mt-0.5 whitespace-pre-line bg-surface-container-lowest p-2.5 rounded-lg border border-outline-variant/20">
                    {selectedMeetingDetails.notes}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-outline-variant/20 text-[11px] text-on-surface-variant flex justify-between">
                <span>Registrado por: {selectedMeetingDetails.createdBy}</span>
                <span>{selectedMeetingDetails.weekNumber}ª semana</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 gap-2">
              {editableUnits.some(u => u.unitId === selectedMeetingDetails.unitId) ? (
                <button
                  type="button"
                  onClick={() => handleDeleteMeeting(selectedMeetingDetails.id)}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-2 min-h-11 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                >
                  Excluir registro
                </button>
              ) : (
                <div />
              )}
              <SecondaryButton
                onClick={() => setSelectedMeetingDetails(null)}
                className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm"
              >
                Fechar
              </SecondaryButton>
            </div>
          </div>
        </AppDialog>
      )}

      {/* MODAL 3: Formulário de Lançamento de Reunião */}
      {isLaunchModalOpen && (
        <AppDialog
          isOpen={isLaunchModalOpen}
          onClose={() => setIsLaunchModalOpen(false)}
          title="Lançar Reunião de Coordenação"
          className="max-w-md"
        >
          <div className="space-y-4 pt-2">
            <p className="text-xs text-on-surface-variant">
              Ao registrar a reunião realizada, o indicador da respectiva semana será automaticamente atualizado como &quot;Realizada&quot;.
            </p>

            {/* Unidade */}
            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Unidade *
              </label>
              <Select
                value={launchUnitId}
                onChange={e => handleUnitSelectInModal(e.target.value)}
                options={editableUnits.map(u => ({
                  value: u.unitId,
                  label: u.unitName,
                }))}
              />
            </div>

            {/* Data e Horário */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Data *
                </label>
                <Input
                  type="date"
                  value={launchDate}
                  onChange={e => setLaunchDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Horário
                </label>
                <Input
                  type="time"
                  value={launchTime}
                  onChange={e => setLaunchTime(e.target.value)}
                />
              </div>
            </div>

            {/* Formato */}
            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Formato da Reunião
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLaunchFormat('presencial')}
                  className={`min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 ${
                    launchFormat === 'presencial'
                      ? 'bg-management/10 border-management text-management'
                      : 'border-outline-variant/40 text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <MaterialSymbol name="location_on" size={16} />
                  Presencial
                </button>
                <button
                  type="button"
                  onClick={() => setLaunchFormat('online')}
                  className={`min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 ${
                    launchFormat === 'online'
                      ? 'bg-management/10 border-management text-management'
                      : 'border-outline-variant/40 text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <MaterialSymbol name="videocam" size={16} />
                  Online
                </button>
              </div>
            </div>

            {/* Local ou Link */}
            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                {launchFormat === 'presencial' ? 'Local da reunião' : 'Link de transmissão (Zoom, Meet, etc.)'}
              </label>
              <Input
                placeholder={
                  launchFormat === 'presencial'
                    ? 'Ex: Sala do Bispado ou Capela'
                    : 'https://zoom.us/...'
                }
                value={launchLocationOrLink}
                onChange={e => setLaunchLocationOrLink(e.target.value)}
              />
            </div>

            {/* Observações */}
            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Observações e pautas
              </label>
              <TextArea
                rows={3}
                placeholder="Principais decisões, batismos marcados ou temas abordados..."
                value={launchNotes}
                onChange={e => setLaunchNotes(e.target.value)}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <SecondaryButton
                onClick={() => setIsLaunchModalOpen(false)}
                disabled={isSavingLaunch}
                className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm"
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton
                onClick={handleSaveMeetingLaunch}
                disabled={isSavingLaunch || !launchUnitId}
                className="w-full sm:w-auto min-h-11 justify-center text-xs sm:text-sm font-bold"
              >
                {isSavingLaunch ? 'Salvando...' : 'Confirmar Lançamento'}
              </PrimaryButton>
            </div>
          </div>
        </AppDialog>
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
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
      {/* 1. Cabeçalho da Página com Voltar (Sem botão superior de lançar reunião) */}
      <header className="space-y-3">
        <Link
          href="/estaca/sumo"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-semibold text-management hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MaterialSymbol name="arrow_back" size={19} />
          Voltar
        </Link>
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
        <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4">
          <div className="pb-2 border-b border-outline-variant/20">
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Programação das Reuniões
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Horários padrões das coordenações missionárias das unidades
            </p>
          </div>

          {/* Tabela informativa de visualização: UNIDADE | DIA | HORÁRIO | FORMATO */}
          <div className="w-full overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/20 text-on-surface-variant text-[11px] sm:text-xs uppercase tracking-wider font-semibold">
                  <th className="py-2.5 px-3">UNIDADE</th>
                  <th className="py-2.5 px-3">DIA</th>
                  <th className="py-2.5 px-3">HORÁRIO</th>
                  <th className="py-2.5 px-3 text-right">FORMATO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10">
                {dashboard.units.map(unit => {
                  const scheduleDay = unit.schedule?.dayOfWeek || 'Domingo';
                  const scheduleTime = unit.schedule?.time || '19:30';
                  const isOnline = Boolean(unit.schedule?.onlineUrl && !unit.schedule?.location);
                  const formatText = isOnline ? 'Online' : 'Presencial';

                  return (
                    <tr
                      key={unit.unitId}
                      onClick={() => setSelectedUnitDetails(unit)}
                      className="hover:bg-surface-container-low/60 cursor-pointer transition-colors group"
                      title="Toque para ver dia, horário, formato, local/link e contato do líder"
                    >
                      <td className="py-3 px-3 font-semibold text-on-surface">
                        <span className="group-hover:text-management transition-colors">
                          {unit.unitName}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-on-surface-variant font-medium">
                        {scheduleDay}
                      </td>
                      <td className="py-3 px-3 text-on-surface-variant font-medium">
                        {scheduleTime}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                            isOnline
                              ? 'bg-management/10 text-management border-management/20'
                              : 'bg-surface-container text-on-surface-variant border-outline-variant/30'
                          }`}
                        >
                          <MaterialSymbol name={isOnline ? 'videocam' : 'location_on'} size={13} />
                          {formatText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-outline-variant/20 text-xs text-on-surface-variant">
            <span>Toque em qualquer unidade para consultar local, link e WhatsApp do líder</span>
          </div>
        </Card>
      </section>

      {/* 3. SEGUNDO CARD: Controle da Coordenação Missionária */}
      <section aria-label="Controle da Coordenação Missionária">
        <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4">
          {/* Ordem: Título e no canto superior Pílula Modo Edição */}
          <div className="flex items-start justify-between gap-3 pb-2 border-b border-outline-variant/20">
            <div>
              <div className="flex items-center gap-2">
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

            {!isEditingControl && editableUnits.length > 0 && (
              <SecondaryButton
                iconLeft="edit"
                onClick={handleStartEditControl}
                className="text-xs px-3 min-h-9"
              >
                Editar
              </SecondaryButton>
            )}
          </div>

          {/* Filtro: [Mês] [Ano] e Botões Cancelar/Salvar ABAIXO do filtro */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <Select
                  value={String(selectedMonth)}
                  onChange={e => setSelectedMonth(Number(e.target.value))}
                  options={monthOptions}
                />
              </div>
              <div className="w-28">
                <Select
                  value={String(selectedYear)}
                  onChange={e => setSelectedYear(Number(e.target.value))}
                  options={currentYearOptions}
                />
              </div>
            </div>

            {/* Botões Cancelar e Salvar rigorosamente ABAIXO dos filtros */}
            {isEditingControl && (
              <div className="flex items-center gap-2 pt-1">
                <SecondaryButton
                  onClick={() => setIsEditingControl(false)}
                  className="text-xs px-4 min-h-9"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  onClick={handleSaveControl}
                  className="text-xs px-5 min-h-9 font-bold"
                >
                  Salvar
                </PrimaryButton>
              </div>
            )}
          </div>

          {/* Tabela de Círculos: Unidade | 1 | 2 | 3 | 4 */}
          <div className="w-full overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/20 text-on-surface-variant font-semibold">
                  <th className="py-2.5 pr-3">Unidade</th>
                  <th className="py-2.5 px-3 text-center w-14 sm:w-20 font-bold">1</th>
                  <th className="py-2.5 px-3 text-center w-14 sm:w-20 font-bold">2</th>
                  <th className="py-2.5 px-3 text-center w-14 sm:w-20 font-bold">3</th>
                  <th className="py-2.5 px-3 text-center w-14 sm:w-20 font-bold">4</th>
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
                      <td className="py-3 pr-3 font-medium text-on-surface">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate">{unit.unitName}</span>
                          {isEditingControl && !unit.canEdit && (
                            <span
                              className="text-on-surface-variant/40"
                              title="Unidade sob responsabilidade de outro conselheiro"
                            >
                              <MaterialSymbol name="lock" size={13} />
                            </span>
                          )}
                        </div>
                      </td>
                      {(['week1', 'week2', 'week3', 'week4'] as const).map(w => (
                        <td key={w} className="py-3 px-3 text-center">
                          <div className="flex justify-center">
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

      {/* Botão Único para Lançar Reunião (posicionado antes do Histórico de Reuniões) */}
      {editableUnits.length > 0 && (
        <div className="flex justify-center pt-1 pb-1">
          <PrimaryButton
            onClick={handleOpenLaunchModal}
            className="w-full sm:w-auto px-8 py-3 justify-center text-sm font-bold shadow-xs"
          >
            + Lançar reunião
          </PrimaryButton>
        </div>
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
            <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/20 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-management block">
                Padrão e Programação da Unidade
              </span>
              <div className="grid grid-cols-2 gap-2 text-on-surface">
                <div>
                  <span className="text-[11px] text-on-surface-variant block">Dia da semana</span>
                  <span className="font-semibold">
                    {selectedUnitDetails.schedule?.dayOfWeek || 'Domingo'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-on-surface-variant block">Horário</span>
                  <span className="font-semibold">
                    {selectedUnitDetails.schedule?.time || 'Não informado'}
                  </span>
                </div>
              </div>

              {/* Formato Presencial ou Online */}
              <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                <span className="text-[11px] text-on-surface-variant block">Formato e Local</span>
                {selectedUnitDetails.schedule?.onlineUrl ? (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-management">
                      <MaterialSymbol name="videocam" size={15} />
                      Reunião Online
                    </span>
                    <p className="text-xs break-all text-on-surface">
                      <a
                        href={selectedUnitDetails.schedule.onlineUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline font-medium"
                      >
                        {selectedUnitDetails.schedule.onlineUrl}
                      </a>
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
                      <MaterialSymbol name="location_on" size={15} className="text-management" />
                      Reunião Presencial
                    </span>
                    <p className="text-xs text-on-surface">
                      {selectedUnitDetails.schedule?.location || 'Capela da Unidade'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Líder da Obra Missionária da Unidade + WhatsApp */}
            <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-outline-variant/30 space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-management block">
                Líder da Obra Missionária
              </span>
              {selectedUnitDetails.leader ? (
                <div className="space-y-2">
                  <div>
                    <p className="font-bold text-on-surface text-sm sm:text-base">
                      {selectedUnitDetails.leader.name}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {selectedUnitDetails.leader.title}
                    </p>
                    {selectedUnitDetails.leader.phone && (
                      <p className="text-xs text-on-surface-variant font-mono mt-0.5">
                        {selectedUnitDetails.leader.phone}
                      </p>
                    )}
                  </div>

                  {selectedUnitDetails.leader.cleanPhone && (
                    <a
                      href={`https://wa.me/55${selectedUnitDetails.leader.cleanPhone}?text=Ol%C3%A1%20${encodeURIComponent(
                        selectedUnitDetails.leader.name
                      )},%20gra%C3%A7as%20pelo%20zelo%20na%20coordena%C3%A7%C3%A3o%20mission%C3%A1ria%20da%20${encodeURIComponent(
                        selectedUnitDetails.unitName
                      )}.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition shadow-xs no-underline"
                    >
                      <MaterialSymbol name="chat" size={16} />
                      Enviar mensagem WhatsApp
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant italic">
                  Líder da Obra Missionária não cadastrado no Perfil da Unidade.
                </p>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <SecondaryButton onClick={() => setSelectedUnitDetails(null)} className="w-full sm:w-auto justify-center">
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
            <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-on-surface text-base">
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
                  <span className="font-semibold">
                    {formatWeekdayDate(selectedMeetingDetails.date)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-on-surface-variant block">Horário</span>
                  <span className="font-semibold">{selectedMeetingDetails.time || '—'}</span>
                </div>
              </div>

              {(selectedMeetingDetails.location || selectedMeetingDetails.onlineLink) && (
                <div className="pt-2 border-t border-outline-variant/20">
                  <span className="text-[11px] text-on-surface-variant block">
                    {selectedMeetingDetails.format === 'online' ? 'Link da transmissão:' : 'Local:'}
                  </span>
                  <p className="text-xs break-all text-on-surface font-medium mt-0.5">
                    {selectedMeetingDetails.onlineLink ? (
                      <a
                        href={selectedMeetingDetails.onlineLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {selectedMeetingDetails.onlineLink}
                      </a>
                    ) : (
                      selectedMeetingDetails.location
                    )}
                  </p>
                </div>
              )}

              {selectedMeetingDetails.notes && (
                <div className="pt-2 border-t border-outline-variant/20">
                  <span className="text-[11px] text-on-surface-variant block">Observações:</span>
                  <p className="text-xs text-on-surface mt-0.5 whitespace-pre-line bg-surface-container-lowest p-2 rounded-lg border border-outline-variant/20">
                    {selectedMeetingDetails.notes}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-outline-variant/20 text-[11px] text-on-surface-variant flex justify-between">
                <span>Registrado por: {selectedMeetingDetails.createdBy}</span>
                <span>{selectedMeetingDetails.weekNumber}ª semana</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {editableUnits.some(u => u.unitId === selectedMeetingDetails.unitId) ? (
                <button
                  type="button"
                  onClick={() => handleDeleteMeeting(selectedMeetingDetails.id)}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                >
                  Excluir registro
                </button>
              ) : (
                <div />
              )}
              <SecondaryButton onClick={() => setSelectedMeetingDetails(null)}>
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
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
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
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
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

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <SecondaryButton
                onClick={() => setIsLaunchModalOpen(false)}
                disabled={isSavingLaunch}
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton
                onClick={handleSaveMeetingLaunch}
                disabled={isSavingLaunch || !launchUnitId}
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

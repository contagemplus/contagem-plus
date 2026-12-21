"use client";

import dynamic from 'next/dynamic';
import { PageHeader } from '@/components/design-system/navigation/PageHeader';
import { PrimaryButton, SecondaryButton } from '@/components/design-system/buttons';
import { Select } from '@/components/design-system/forms/Select';
import { EmptyState } from '@/components/design-system/EmptyState';
import { MetricCard } from '@/components/design-system/cards/MetricCard';
import { Card } from '@/components/design-system/cards/Card';
import { FadeIn, SlideUp } from '@/components/design-system/motion-components';

import { ListSection } from '@/components/design-system/lists/ListSection';

import { MaterialSymbol, StatusChip, WardIcon } from '@/components/design-system';
import {
  getUnitConferenceLabel,
  getUnitConferencesForUnit,
  getUpcomingUnitConference,
} from '@/lib/services/unit-conferences';
import { format, parseISO } from 'date-fns';

import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  readSessionFilter,
  writeSessionFilter,
  useListScrollRestoration,
} from '@/lib/hooks/useListScrollRestoration';
import { useEffect, useState, useMemo, useCallback } from 'react';

import Link from 'next/link';
import { ptBR } from 'date-fns/locale';
import { AttendanceSession } from '@/lib/types';
import { cn } from '@/lib/utils';

import { getNearestAvailableSunday } from '@/lib/attendance-utils';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { evaluateNewFrequencyFlow, NewFrequencyAction, MeetingFrequencyOption } from '@/lib/attendance-new-flow';

const FrequencyLaunchDialog = dynamic(
  () => import('@/components/attendance/FrequencyLaunchDialog').then(m => m.FrequencyLaunchDialog),
  { ssr: false }
);

import {
  getCompletedSessions,
  getTotalParticipationCount,
  isNoMeeting,
  isCompleted,
  isStakeConferenceSession,
} from '@/lib/analytics/core';

const calculateAverages = (sessions: AttendanceSession[], targetMonthKey: string) => {
  // Group by month
  const monthlyData: Record<string, { total: number; count: number }> = {};
  
  const completedSessions = getCompletedSessions(sessions);
  if (completedSessions.length === 0) {
    return null;
  }

  const unitId = completedSessions[0]?.unitId;
  const members = unitId ? db.getMembers(unitId) : [];
  
  completedSessions.forEach(session => {
    const monthKey = session.sessionDate.substring(0, 7); // yyyy-MM
    if (!monthlyData[monthKey]) {
      monthlyData[monthKey] = { total: 0, count: 0 };
    }
    const records = db.getRecordsForSession(session.id);
    const membersAtDate = unitId ? db.getMembersForUnitAtDate(unitId, session.sessionDate) : [];
    const total = getTotalParticipationCount(session, records, membersAtDate);
    
    monthlyData[monthKey].total += total;
    monthlyData[monthKey].count += 1;
  });

  const targetData = monthlyData[targetMonthKey];
  
  // 3. Exact previous calendar month
  const [targetYear, targetMonth] = targetMonthKey.split('-').map(Number);
  let prevYear = targetYear;
  let prevMonth = targetMonth - 1;
  if (prevMonth === 0) {
    prevMonth = 12;
    prevYear -= 1;
  }
  const previousMonthKey = `${prevYear}-${prevMonth.toString().padStart(2, '0')}`;
  const previousData = monthlyData[previousMonthKey] || null;

  const targetAvg = targetData && targetData.count > 0 ? Math.round(targetData.total / targetData.count) : 0;
  const previousAvg = previousData && previousData.count > 0 ? Math.round(previousData.total / previousData.count) : 0;
  
  let growth = 0;
  let hasGrowth = false;
  if (previousAvg > 0 && targetAvg > 0) {
    growth = Math.round(((targetAvg - previousAvg) / previousAvg) * 100);
    hasGrowth = true;
  }

  // Formatting month name
  const monthDate = new Date(targetYear, targetMonth - 1);
  const monthName = format(monthDate, 'MMMM', { locale: ptBR });
  const formattedMonthName = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return {
    monthName: formattedMonthName,
    currentAvg: targetAvg,
    previousAvg,
    growth,
    hasGrowth,
    hasData: !!(targetData && targetData.count > 0),
    hasPrevious: !!(previousData && previousData.count > 0)
  };
};

export default function FrequenciaList() {
  const { user } = useAuth();
  const [actionFlow, setActionFlow] = useState<NewFrequencyAction | null>(null);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(() =>
    readSessionFilter<string | null>('contagem_filter:frequencia:groupId', null)
  );
  const unitId = user?.unitId;
  const dbTick = useDbSubscribe();

  const unit = useMemo(() => {
    void dbTick;
    return unitId ? db.getUnit(unitId) : undefined;
  }, [unitId, dbTick]);

  const unitConferencesMap = useMemo(() => {
    void dbTick;
    const map = new Map<string, ReturnType<typeof getUnitConferencesForUnit>[number]>();
    if (!unitId) return map;
    for (const conf of getUnitConferencesForUnit(unitId)) {
      map.set(conf.conference.date, conf);
    }
    return map;
  }, [unitId, dbTick]);

  const upcomingUnitConference = useMemo(() => {
    void dbTick;
    if (!unitId) return null;
    return getUpcomingUnitConference(unitId, format(new Date(), 'yyyy-MM-dd'), 30);
  }, [unitId, dbTick]);

  const unitConferenceLabel = getUnitConferenceLabel(unit?.name);

  const availableGroups = useMemo(() => {
    void dbTick;
    if (!unitId) return [];
    const groups = db.getGroupsForUnit(unitId, true);
    return groups.filter(g => g.status === 'active' || db.getGroupSessions(g.id).length > 0);
  }, [unitId, dbTick]);

  const currentMeetingName = useMemo(() => {
    void dbTick;
    if (!selectedGroupId) {
      return unit?.name || 'Reunião Principal';
    }
    const group = db.getGroup(selectedGroupId);
    return group?.name || 'Grupo Vinculado';
  }, [selectedGroupId, unit?.name, dbTick]);

  const selectedGroup = useMemo(() => {
    void dbTick;
    return selectedGroupId ? db.getGroup(selectedGroupId) : undefined;
  }, [selectedGroupId, dbTick]);
  const canLaunchFrequency = !selectedGroupId || selectedGroup?.status === 'active';

  const handleNewFrequencyGuard = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!unitId) return;
    if (!canLaunchFrequency) {
      toast.error('Este grupo está encerrado e não aceita novos lançamentos.');
      return;
    }
    // Passa selectedGroupId (null para Reunião Principal / Ala, ou string com o groupId selecionado)
    const flow = evaluateNewFrequencyFlow(unitId, selectedGroupId);
    if (flow.type === 'navigate') {
      const url = flow.groupId 
        ? `/unidade/frequencia/nova?groupId=${flow.groupId}&date=${flow.date}`
        : `/unidade/frequencia/nova?isMain=true&date=${flow.date}`;
      router.push(url);
    } else {
      setActionFlow(flow);
    }
  };

  const handleSelectMeeting = (meeting: MeetingFrequencyOption, date: string) => {
    setActionFlow(null);
    if (meeting.isMain || !meeting.groupId) {
      router.push(`/unidade/frequencia/nova?isMain=true&date=${date}`);
    } else {
      router.push(`/unidade/frequencia/nova?groupId=${meeting.groupId}&date=${date}`);
    }
  };

  const handleAlreadyExistsEdit = (id: string, d: string) => {
    setActionFlow(null);
    router.push(`/unidade/frequencia/${id}`);
  };

  const handleRegisterPrevious = (prevDate: string, prevAction: 'edit' | 'new', prevId?: string, flowGroupId?: string) => {
    setActionFlow(null);
    if (prevAction === 'edit' && prevId) {
      router.push(`/unidade/frequencia/${prevId}`);
    } else {
      const effectiveGroupId = flowGroupId || actionFlow?.groupId || selectedGroupId || undefined;
      const url = effectiveGroupId
        ? `/unidade/frequencia/nova?groupId=${effectiveGroupId}&date=${prevDate}`
        : `/unidade/frequencia/nova?isMain=true&date=${prevDate}`;
      router.push(url);
    }
  };

  const formatBrDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy');
    } catch {
      return dateStr;
    }
  };

  const router = useRouter();
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  
  const [selectedMonth, setSelectedMonth] = useState(() =>
    readSessionFilter<string>('contagem_filter:frequencia:month', format(new Date(), 'MM'))
  );
  const [selectedYear, setSelectedYear] = useState(() =>
    readSessionFilter<string>('contagem_filter:frequencia:year', format(new Date(), 'yyyy'))
  );

  useEffect(() => {
    writeSessionFilter('contagem_filter:frequencia:groupId', selectedGroupId);
  }, [selectedGroupId]);

  useEffect(() => {
    writeSessionFilter('contagem_filter:frequencia:month', selectedMonth);
  }, [selectedMonth]);

  useEffect(() => {
    writeSessionFilter('contagem_filter:frequencia:year', selectedYear);
  }, [selectedYear]);

  useListScrollRestoration('unidade-frequencia', mounted && Boolean(user?.unitId));

  // Modals state
  const handleNewClick = handleNewFrequencyGuard;

  useEffect(() => {
    if (unitId) {
      const meetingSessions = selectedGroupId 
        ? db.getGroupSessions(selectedGroupId) 
        : db.getSessions(unitId);
      const sorted = [...meetingSessions].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
      setSessions(sorted);
    }
  }, [unitId, selectedGroupId, dbTick]);

  const targetMonthKey = `${selectedYear}-${selectedMonth}`;
  const averages = useMemo(() => calculateAverages(sessions, targetMonthKey), [sessions, targetMonthKey]);
  
  const filteredSessions = useMemo(() => {
    return sessions.filter(session => session.sessionDate.startsWith(targetMonthKey));
  }, [sessions, targetMonthKey]);


  // Generate lists for year and month selects
  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const ySet = new Set<string>();
    ySet.add(currentYear.toString());
    sessions.forEach(s => {
      const d = s.sessionDate;
      if (d && d.length >= 4) {
        ySet.add(d.substring(0, 4));
      }
    });
    return Array.from(ySet).sort((a, b) => b.localeCompare(a));
  }, [sessions, currentYear]);
  
  const months = [
    { value: '01', label: 'Janeiro' },
    { value: '02', label: 'Fevereiro' },
    { value: '03', label: 'Março' },
    { value: '04', label: 'Abril' },
    { value: '05', label: 'Maio' },
    { value: '06', label: 'Junho' },
    { value: '07', label: 'Julho' },
    { value: '08', label: 'Agosto' },
    { value: '09', label: 'Setembro' },
    { value: '10', label: 'Outubro' },
    { value: '11', label: 'Novembro' },
    { value: '12', label: 'Dezembro' }
  ];

  if (!mounted || !user?.unitId) {
    return null;
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      <FadeIn>
        <PageHeader
          title={availableGroups.length > 0 ? "Histórico de Frequência" : "Frequência"}
          description="Histórico de reuniões sacramentais"
          action={
            <PrimaryButton
              onClick={handleNewClick}
              disabled={!canLaunchFrequency}
              className="rounded-xl shadow-xs font-semibold"
              iconLeft="add"
            >
              Lançar frequência
            </PrimaryButton>
          }
        />
      </FadeIn>

      <SlideUp delay={0.1} className="space-y-4">
        {!selectedGroupId && upcomingUnitConference && (
          <div
            role="status"
            id="unit-frequency-conference-notice"
            className="p-3.5 rounded-2xl bg-info-container text-on-info-container border border-info-border flex items-start gap-3 text-xs"
          >
            <MaterialSymbol name="event_available" size={20} className="shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-sm">
                {unitConferenceLabel} · {upcomingUnitConference.fullDisplayDate} ({upcomingUnitConference.meetingTime})
              </p>
              <p className="leading-relaxed">
                O registro de frequência da unidade continua disponível normalmente neste domingo.
                {upcomingUnitConference.conference.notes
                  ? ` ${upcomingUnitConference.conference.notes}`
                  : ''}
              </p>
            </div>
          </div>
        )}

        {averages && averages.hasData && (
          <MetricCard
            icon="bar_chart"
            label={`Média de ${averages.monthName}`}
            value={averages.currentAvg}
            description={averages.hasPrevious ? `em relação a ${averages.previousAvg} no mês anterior` : 'Sem dados suficientes para comparação'}
            trend={averages.hasPrevious ? (averages.growth > 0 ? 'up' : averages.growth < 0 ? 'down' : 'neutral') : undefined}
            trendValue={averages.hasPrevious && averages.hasGrowth ? `${Math.abs(averages.growth)}%` : (averages.hasPrevious ? '0%' : undefined)}
          />
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3 items-center">
          <div className="flex-1 min-w-0">
            <Select
              aria-label="Mês"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              options={months}
              className="bg-surface-container-lowest/80 border-outline-variant/30 font-medium"
            />
          </div>
          <div className="w-full sm:w-36">
            <Select
              aria-label="Ano"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              options={years.map(y => ({ value: y, label: y }))}
              className="bg-surface-container-lowest/80 border-outline-variant/30 font-medium"
            />
          </div>
        </div>

        {availableGroups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5" id="meeting-history-selector" role="group" aria-label="Filtrar por reunião">
            <button
              type="button"
              id="btn-history-main-meeting"
              aria-pressed={selectedGroupId === null}
              onClick={() => setSelectedGroupId(null)}
              className={cn(
                "min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-[background-color,color,border-color,transform] duration-150 flex items-center gap-2 select-none shrink-0 cursor-pointer border active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                selectedGroupId === null
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/30 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <WardIcon
                size={16}
                className={selectedGroupId === null ? "text-on-primary" : "text-primary"}
              />
              <span>{unit?.name || "Reunião Principal"}</span>
            </button>

            {availableGroups.map((group) => {
              const isSelected = selectedGroupId === group.id;
              const isInactive = group.status === 'inactive';
              return (
                <button
                  key={group.id}
                  type="button"
                  id={`btn-history-group-${group.id}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedGroupId(group.id)}
                  className={cn(
                    "min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-[background-color,color,border-color,transform] duration-150 flex items-center gap-2 select-none shrink-0 cursor-pointer border active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isSelected
                      ? "bg-primary text-on-primary border-primary shadow-xs"
                      : "bg-surface text-on-surface-variant border-outline-variant/30 hover:bg-surface-container-low hover:text-on-surface"
                  )}
                >
                  <MaterialSymbol
                    name="groups"
                    size={18}
                    className={isSelected ? "text-on-primary" : "text-primary"}
                  />
                  <span>{group.name}</span>
                  {isInactive && (
                    <span
                      className={cn(
                        "text-xs px-2 py-0.5 rounded-full font-semibold",
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-neutral-container text-on-neutral-container"
                      )}
                    >
                      Encerrado
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </SlideUp>

      <SlideUp delay={0.2} className="space-y-4">

        {filteredSessions.length === 0 ? (
          <EmptyState
            icon="calendar_month"
            title={`Nenhuma frequência em ${format(new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1, 1), "MMMM", { locale: ptBR })}`}
            description="Quando uma reunião for registrada, ela aparecerá aqui."
            action={
              <SecondaryButton onClick={() => {
                let m = parseInt(selectedMonth) - 1;
                let y = parseInt(selectedYear);
                if (m < 1) {
                  m = 12;
                  y -= 1;
                }
                setSelectedMonth(m.toString().padStart(2, '0'));
                setSelectedYear(y.toString());
              }}>
                Visualizar mês anterior
              </SecondaryButton>
            }
          />
        ) : (
          <ListSection title="Reuniões">
            <div className="flex flex-col gap-2.5">
              {filteredSessions.map(session => {
                const records = db.getRecordsForSession(session.id);
                const isNoMeetingForSession = isNoMeeting(session);
                const isCompletedSession = isCompleted(session);
                const isConferenceSession = isCompletedSession && isStakeConferenceSession(session);
                
                const online = session.onlineCount || 0;
                const visitors = session.visitorsCount || 0;
                const numeric = session.numericCount || 0;
                const present = isCompletedSession ? records.filter(r => r.present).length : 0;
                
                const total = isCompletedSession 
                  ? getTotalParticipationCount(session, records, db.getMembersForUnitAtDate(session.unitId, session.sessionDate)) 
                  : 0;
                const dateStr = format(parseISO(session.sessionDate), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
                const conferenceSubtitle =
                  numeric > 0 && online > 0
                    ? `${numeric} presencial · ${online} transmissão`
                    : online > 0
                    ? `${online} em transmissão · Conferência da Estaca`
                    : 'Contagem geral · Conferência da Estaca';
                
                return (
                  <Link
                    key={session.id}
                    href={`/unidade/frequencia/${session.id}/detalhes`}
                    className={cn(
                      "group block p-3.5 sm:p-4 rounded-2xl bg-surface border border-outline-variant/25 shadow-xs",
                      "hover:bg-surface-container-lowest hover:border-primary/30 hover:shadow-sm",
                      "active:scale-[0.99] transition-[background-color,border-color,box-shadow,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    )}
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={cn(
                          "w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0",
                          isConferenceSession
                            ? "bg-attention-container text-on-attention-container"
                            : isCompletedSession
                            ? "bg-primary-container text-on-primary-container"
                            : isNoMeetingForSession
                            ? "bg-error-container text-on-error-container"
                            : "bg-neutral-container text-on-neutral-container"
                        )}
                      >
                        <MaterialSymbol
                          name={
                            isConferenceSession
                              ? 'campaign'
                              : isCompletedSession
                              ? 'calendar_month'
                              : isNoMeetingForSession
                              ? 'event_busy'
                              : 'edit_calendar'
                          }
                          size={22}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="text-xs font-medium text-on-surface-variant">
                            {dateStr}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                            {isConferenceSession && (
                              <StatusChip
                                size="sm"
                                variant="attention"
                                icon="campaign"
                                label="Conferência da Estaca"
                              />
                            )}
                            {!selectedGroupId && !isConferenceSession && unitConferencesMap.has(session.sessionDate) && (
                              <StatusChip
                                size="sm"
                                variant="info"
                                icon="event_available"
                                label={unitConferenceLabel}
                              />
                            )}
                            {isNoMeetingForSession && (
                              <StatusChip
                                size="sm"
                                variant="error"
                                label="Sem reunião"
                              />
                            )}
                          </div>
                        </div>

                        {isCompletedSession ? (
                          <div className="mt-0.5">
                            <div className="text-sm sm:text-base font-semibold text-on-surface tracking-tight tabular-nums">
                              {total} participantes
                            </div>
                            <div className="text-xs text-on-surface-variant mt-0.5 leading-snug break-words tabular-nums">
                              {isConferenceSession && present === 0
                                ? conferenceSubtitle
                                : `${present} membros · ${visitors} ${visitors === 1 ? 'amigo da igreja' : 'amigos da igreja'}${online > 0 ? ` · ${online} transmissão` : ''}`}
                            </div>
                          </div>
                        ) : isNoMeetingForSession ? (
                          <div className="text-xs text-on-surface-variant mt-1 leading-snug break-words">
                            {session.justificationReason ? session.justificationReason : 'Sem justificativa detalhada'}
                          </div>
                        ) : (
                          <div className="text-xs font-medium text-on-surface-variant mt-1">
                            Frequência não registrada
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 text-on-surface-variant group-hover:text-primary transition-colors">
                        <MaterialSymbol name="chevron_right" size={22} />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </ListSection>
        )}
      </SlideUp>

      {actionFlow && (
        <FrequencyLaunchDialog
          actionFlow={actionFlow}
          onClose={() => setActionFlow(null)}
          onSelectMeeting={handleSelectMeeting}
          onEditExisting={handleAlreadyExistsEdit}
          onRegisterPrevious={handleRegisterPrevious}
          formatBrDate={formatBrDate}
        />
      )}
    </div>
  );
}

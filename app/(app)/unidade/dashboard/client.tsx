"use client";

import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { isCompleted, isNoMeeting } from '@/lib/analytics/core';
import { DashboardService } from '@/lib/services/dashboard';
import { useEffect, useState, useMemo, useCallback } from 'react';
import React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { format, parseISO, isSunday, startOfDay, previousSunday, nextSunday } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// Design System
import { MaterialSymbol } from '@/components/design-system';
import { 
  Card, InsightCard,
  PrimaryButton, SecondaryButton,
  MemberListItem, AppBottomSheet,
  StatusChip, ContactActionButton,
  SectionHeader,
  FadeIn, SlideUp, EmptyState, SkeletonPage
} from '@/components/design-system';

// Utils and types
import { getBirthdaysForWeek, getBirthdaysForMonth, parseMemberBirthData, calculateAge } from '@/lib/utils';
import { resolveHomeGreetingHeader } from '@/lib/utils/home-greeting';
import { Member } from '@/lib/types';
import { groupPresentMembersByFamily } from '@/lib/services/families';
import { evaluateNewFrequencyFlow, NewFrequencyAction, MeetingFrequencyOption } from '@/lib/attendance-new-flow';

const FrequencyLaunchDialog = dynamic(
  () => import('@/components/attendance/FrequencyLaunchDialog').then(m => m.FrequencyLaunchDialog),
  { ssr: false }
);

const AtaLaunchDialog = dynamic(
  () => import('@/components/unit/AtaLaunchDialog').then(m => m.AtaLaunchDialog),
  { ssr: false }
);

import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord } from '@/lib/types';
import {
  getUnitConferenceForDate,
  getUnitConferenceLabel,
  getUpcomingUnitConference,
} from '@/lib/services/unit-conferences';

function getMemberBirthday(m: Member): Date {
  const parsed = parseMemberBirthData(m);
  if (parsed.month && parsed.day) {
    return new Date(new Date().getFullYear(), parsed.month - 1, parsed.day);
  }
  return new Date(new Date().getFullYear(), 0, 1);
}

export default function UnidadeDashboardClient() {
  const { user } = useAuth();
  const router = useRouter();
  const [actionFlow, setActionFlow] = useState<NewFrequencyAction | null>(null);

  const handleNewFrequencyGuard = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!user?.unitId) return;
    const flow = evaluateNewFrequencyFlow(user.unitId);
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

  const handleAlreadyExistsEdit = (id: string) => {
    setActionFlow(null);
    router.push(`/unidade/frequencia/${id}`);
  };

  const handleRegisterPrevious = (prevDate: string, prevAction: 'edit' | 'new', prevId?: string, flowGroupId?: string) => {
    setActionFlow(null);
    if (prevAction === 'edit' && prevId) {
      router.push(`/unidade/frequencia/${prevId}`);
    } else {
      const effectiveGroupId = flowGroupId || actionFlow?.groupId || undefined;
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

  const [data, setData] = useState<any>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [isBottomSheetOpen, setIsBottomSheetOpen] = useState(false);
  const [isMainCardSheetOpen, setIsMainCardSheetOpen] = useState(false);
  const [isReturnedSheetOpen, setIsReturnedSheetOpen] = useState(false);
  const [isDropSheetOpen, setIsDropSheetOpen] = useState(false);
  const [isNoRecentSheetOpen, setIsNoRecentSheetOpen] = useState(false);
  const [isListaSheetOpen, setIsListaSheetOpen] = useState(false);
  const [birthdayFilter, setBirthdayFilter] = useState<'week' | 'month'>('week');
  const [selectedMonthOffset, setSelectedMonthOffset] = useState<number>(0);
  const [mainCardState, setMainCardState] = useState<any>(null);
  
  const [nextSundayDateStr, setNextSundayDateStr] = useState<string>('');
  const [nextSundayAta, setNextSundayAta] = useState<SacramentalMeetingRecord | null>(null);
  const [isAtaLaunchOpen, setIsAtaLaunchOpen] = useState(false);

  const dbTick = useDbSubscribe();

  const greetingHeader = useMemo(() => {
    void dbTick;
    return resolveHomeGreetingHeader({
      user,
      stakeId: user?.stakeId,
      mounted: true,
    });
  }, [user, dbTick]);

  const activeGroups = user?.unitId ? db.getActiveGroupsForUnit(user.unitId) : [];
  const currentUnit = user?.unitId ? db.getUnit(user.unitId) : null;

  const nextSundayUnitConference = useMemo(() => {
    void dbTick;
    if (!user?.unitId || !nextSundayDateStr) return null;
    return getUnitConferenceForDate(user.unitId, nextSundayDateStr);
  }, [user?.unitId, nextSundayDateStr, dbTick]);

  const upcomingUnitConference = useMemo(() => {
    void dbTick;
    if (!user?.unitId) return null;
    const todayIso = format(new Date(), 'yyyy-MM-dd');
    return getUpcomingUnitConference(user.unitId, todayIso, 30);
  }, [user?.unitId, dbTick]);

  const unitConferenceLabel = getUnitConferenceLabel(currentUnit?.name);

  const handleRegistrarAtaClick = () => {
    if (activeGroups.length > 0) {
      setIsAtaLaunchOpen(true);
    } else {
      router.push('/unidade/atas/nova');
    }
  };

  useEffect(() => {
    if (user && user.unitId) {
      const dashboardData = DashboardService.getUnitDashboardData(user.unitId);
      const unitMembers = db.getMembers(user.unitId);
      setMembers(unitMembers);
      setData(dashboardData);

      // Main Card Logic
      const now = new Date();
      const targetSundayDate = isSunday(now) ? startOfDay(now) : previousSunday(now);
      const targetSundayStr = format(targetSundayDate, 'yyyy-MM-dd');
      
      const upcomingSundayDate = isSunday(now) ? startOfDay(now) : nextSunday(now);
      const upcomingSundayStr = format(upcomingSundayDate, 'yyyy-MM-dd');
      setNextSundayDateStr(upcomingSundayStr);
      
      const ata = SacramentalMinutesService.getByDate(user.unitId, upcomingSundayStr);
      setNextSundayAta(ata || null);

      const allSessions = db.getSessions(user.unitId).sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
      
      let currentState: any = { type: 'state4', dateStr: targetSundayStr, session: null, previousSession: null };
      
      if (allSessions.length === 0) {
        currentState = { type: 'state4', dateStr: targetSundayStr, session: null, previousSession: null };
      } else {
        const targetSession = allSessions.find(s => s.sessionDate === targetSundayStr);
        if (!targetSession) {
          const previousSession = allSessions.find(s => s.sessionDate < targetSundayStr && isCompleted(s));
          currentState = { type: 'state2', dateStr: targetSundayStr, session: null, previousSession: previousSession || null };
        } else if (isNoMeeting(targetSession)) {
          const previousSession = allSessions.find(s => s.sessionDate < targetSundayStr && isCompleted(s));
          currentState = { type: 'state3', dateStr: targetSundayStr, session: targetSession, previousSession: previousSession || null };
        } else if (isCompleted(targetSession)) {
          currentState = { type: 'state1', dateStr: targetSundayStr, session: targetSession, previousSession: null };
        } else {
          const previousSession = allSessions.find(s => s.sessionDate < targetSundayStr && isCompleted(s));
          currentState = { type: 'state2', dateStr: targetSundayStr, session: targetSession, previousSession: previousSession || null };
        }
      }
      setMainCardState(currentState);
    }
  }, [user, dbTick]);

  const sortBirthdays = useCallback((a: Member, b: Member) => {
    const today = startOfDay(new Date());
    const bDateA = getMemberBirthday(a);
    const bDateB = getMemberBirthday(b);

    const getDiffDays = (bDate: Date) => {
      let target = new Date(today.getFullYear(), bDate.getMonth(), bDate.getDate());
      let diffTime = target.getTime() - today.getTime();
      if (diffTime < 0) {
        target = new Date(today.getFullYear() + 1, bDate.getMonth(), bDate.getDate());
        diffTime = target.getTime() - today.getTime();
      }
      return Math.round(diffTime / (1000 * 60 * 60 * 24));
    };

    const diffA = getDiffDays(bDateA);
    const diffB = getDiffDays(bDateB);

    if (diffA !== diffB) return diffA - diffB;
    const aRoster = a.participatesInAttendance ? 1 : 0;
    const bRoster = b.participatesInAttendance ? 1 : 0;
    if (aRoster !== bRoster) return bRoster - aRoster;
    return a.fullName.localeCompare(b.fullName, 'pt-BR');
  }, []);

  const birthdaysThisWeek = useMemo(() => {
    return getBirthdaysForWeek(members).sort(sortBirthdays);
  }, [members, sortBirthdays]);

  const birthdaysThisMonth = useMemo(() => {
    const referenceMonthDate = new Date();
    referenceMonthDate.setMonth(referenceMonthDate.getMonth() + selectedMonthOffset);
    return getBirthdaysForMonth(members, referenceMonthDate).sort(sortBirthdays);
  }, [members, selectedMonthOffset, sortBirthdays]);

  const displayBirthdays = birthdayFilter === 'week' ? birthdaysThisWeek : birthdaysThisMonth;

  const allBirthdaysSorted = useMemo(() => {
    return members.filter(m => getMemberBirthday(m).getFullYear() !== 1970).sort(sortBirthdays);
  }, [members, sortBirthdays]);

  const dashboardBirthdays = useMemo(() => {
    return allBirthdaysSorted.slice(0, 3);
  }, [allBirthdaysSorted]);
  
  const upcomingThisWeek = useMemo(() => {
    return birthdaysThisWeek.filter(m => {
      const bDate = getMemberBirthday(m);
      const thisYearBDate = new Date(new Date().getFullYear(), bDate.getMonth(), bDate.getDate());
      return thisYearBDate >= startOfDay(new Date());
    });
  }, [birthdaysThisWeek]);

  const hiddenCount = upcomingThisWeek.length > 3 ? upcomingThisWeek.length - 3 : 0;

  if (!data || !mainCardState) {
    return <SkeletonPage />;
  }

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* Topo: Cabeçalho minimalista personalizado */}
        <FadeIn delay={0.05}>
          <header className="flex flex-col pt-0.5" id="unit-home-header">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface leading-tight">
              {greetingHeader.title}
            </h1>
            {greetingHeader.subtitle && (
              <p className="text-xs font-medium text-on-surface-variant leading-snug mt-0.5 break-words">
                {greetingHeader.subtitle}
              </p>
            )}
          </header>
        </FadeIn>

        {/* Aviso Automático de Conferência da Unidade (não bloqueia frequência) */}
        {upcomingUnitConference && (
          <SlideUp delay={0.08}>
            <div
              role="status"
              id="unit-conference-upcoming-banner"
              className="p-4 rounded-2xl bg-info-container text-on-info-container border border-info-border flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-full bg-surface text-on-info-container flex items-center justify-center shrink-0 border border-info-border/70">
                <MaterialSymbol name="event_available" size={22} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold">
                    {unitConferenceLabel} · {upcomingUnitConference.fullDisplayDate}
                  </p>
                  {upcomingUnitConference.conference.date === nextSundayDateStr && (
                    <StatusChip size="sm" variant="primary" label="Próximo domingo" />
                  )}
                </div>
                <p className="text-xs leading-relaxed">
                  Horário: <strong>{upcomingUnitConference.meetingTime}</strong>
                  {upcomingUnitConference.conference.notes
                    ? ` · ${upcomingUnitConference.conference.notes}`
                    : ''}
                  . A reunião sacramental e o registro de frequência acontecem normalmente na unidade.
                </p>
              </div>
            </div>
          </SlideUp>
        )}

        {/* 1. Alerta Prioritário: Frequência Pendente */}
        {mainCardState.type === 'state2' && (
          <SlideUp delay={0.1}>
            <InsightCard
              intent="warning"
              icon="calendar_month"
              title={`Frequência pendente (${formatBrDate(mainCardState.dateStr)})`}
              description="A reunião deste domingo ainda não foi registrada no sistema."
              action={
                <PrimaryButton className="w-full justify-center" onClick={handleNewFrequencyGuard}>
                  Registrar agora
                </PrimaryButton>
              }
            />
          </SlideUp>
        )}
        
        {mainCardState.type === 'state4' && (
          <SlideUp delay={0.1}>
            <InsightCard
              intent="info"
              icon="calendar_month"
              title="Nenhuma frequência"
              description="Você ainda não registrou nenhuma frequência."
              action={
                <PrimaryButton className="w-full justify-center" onClick={handleNewFrequencyGuard}>
                  Registrar primeira frequência
                </PrimaryButton>
              }
            />
          </SlideUp>
        )}

        {/* 2. Grid Responsivo: Reunião Anterior e Próxima Ata (2 Colunas no Desktop) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          
          {/* Card: Participação Total (Última Reunião) */}
          {data.lastSession && (
            <SlideUp delay={0.2} className="h-full">
              <Card 
                isClickable 
                onClick={() => setIsMainCardSheetOpen(true)}
                className="h-full flex flex-col justify-between p-5 md:p-6 group hover:border-primary/40 transition-colors"
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-on-primary-container bg-primary-container px-2.5 py-0.5 rounded-full inline-block">
                        Última reunião
                      </span>
                      <h3 className="text-lg font-bold text-on-surface">Participação total</h3>
                      <p className="text-xs text-on-surface-variant font-medium">
                        {format(parseISO(data.lastSession.date), "dd 'de' MMMM", { locale: ptBR })}
                      </p>
                    </div>
                    <div className="w-11 h-11 rounded-full bg-primary-container flex items-center justify-center shrink-0 text-on-primary-container shadow-xs">
                      <MaterialSymbol name="event_available" size={24} />
                    </div>
                  </div>

                  <div className="my-2 flex items-baseline gap-2">
                    <span className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight">
                      {data.lastSession.total}
                    </span>
                    <span className="text-xs text-on-surface-variant font-medium">
                      presentes na reunião sacramental
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-outline-variant/30">
                  <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
                    <div className="bg-surface-container-low/60 rounded-xl p-2.5 border border-outline-variant/20">
                      <span className="text-base sm:text-lg font-bold text-on-surface block leading-tight">
                        {data.lastSession.membersPresent}
                      </span>
                      <span className="text-[11px] text-on-surface-variant font-medium">Membros</span>
                    </div>
                    <div className="bg-surface-container-low/60 rounded-xl p-2.5 border border-outline-variant/20">
                      <span className="text-base sm:text-lg font-bold text-on-surface block leading-tight">
                        {data.lastSession.visitors}
                      </span>
                      <span className="text-[11px] text-on-surface-variant font-medium">Visitantes</span>
                    </div>
                    <div className="bg-surface-container-low/60 rounded-xl p-2.5 border border-outline-variant/20">
                      <span className="text-base sm:text-lg font-bold text-on-surface block leading-tight">
                        {data.lastSession.online > 0 ? data.lastSession.online : 0}
                      </span>
                      <span className="text-[11px] text-on-surface-variant font-medium">Transmissão</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-primary">
                    <span>Ver detalhes da contagem</span>
                    <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Card>
            </SlideUp>
          )}

          {/* Card: Ata Sacramental */}
          <SlideUp delay={0.25} className="h-full">
            <Card className="h-full flex flex-col justify-between p-5 md:p-6">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-on-primary-container bg-primary-container px-2.5 py-0.5 rounded-full inline-block">
                        Próximo domingo
                      </span>
                      {nextSundayUnitConference && (
                        <StatusChip
                          size="sm"
                          variant="info"
                          icon="event_available"
                          label={unitConferenceLabel}
                        />
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-on-surface">Ata Sacramental</h3>
                    <p className="text-xs text-on-surface-variant font-medium">
                      {nextSundayDateStr ? format(parseISO(nextSundayDateStr.includes('T') ? nextSundayDateStr : `${nextSundayDateStr}T12:00:00`), "dd 'de' MMMM", { locale: ptBR }) : 'Próximo domingo'}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-full bg-primary-container flex items-center justify-center shrink-0 text-on-primary-container shadow-xs">
                    <MaterialSymbol name="menu_book" size={24} />
                  </div>
                </div>

                <div className="my-2">
                  {nextSundayAta ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-success-deep bg-success-container/60 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                          <MaterialSymbol name="check_circle" size={16} />
                          Ata registrada
                        </span>
                        {nextSundayAta.isFastAndTestimony && (
                          <StatusChip size="sm" variant="warning" label="Jejum e Testemunho" />
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div className="bg-surface-container-low p-2.5 rounded-xl border border-outline-variant/20">
                          <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Presidida por</span>
                          <span className="text-on-surface font-semibold truncate block mt-0.5">{nextSundayAta.presidedBy || 'A definir'}</span>
                        </div>
                        <div className="bg-surface-container-low p-2.5 rounded-xl border border-outline-variant/20">
                          <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Dirigida por</span>
                          <span className="text-on-surface font-semibold truncate block mt-0.5">{nextSundayAta.conductedBy || 'A definir'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-on-surface-variant px-1 pt-0.5">
                        <span className="flex items-center gap-1.5 truncate">
                          <MaterialSymbol name="music_note" size={16} className="text-primary shrink-0" />
                          <span className="truncate">
                            {nextSundayAta.openingHymn ? (nextSundayAta.openingHymnNumber ? `Hino ${nextSundayAta.openingHymnNumber}` : nextSundayAta.openingHymn) : 'Hino a definir'}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 font-medium shrink-0 ml-2">
                          <MaterialSymbol name="record_voice_over" size={16} className="text-primary" />
                          {nextSundayAta.isFastAndTestimony ? 'Testemunhos' : `${nextSundayAta.messages?.length || 0} discursos`}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface-container-low/70 border border-outline-variant/30 rounded-xl p-3.5 flex items-center gap-3 text-on-surface-variant">
                      <MaterialSymbol name="edit_note" size={22} className="shrink-0 text-primary" />
                      <span className="text-xs sm:text-sm text-on-surface-variant leading-snug">
                        Não há ata registrada para o próximo domingo.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-outline-variant/20 flex flex-col sm:flex-row gap-2.5">
                {nextSundayAta ? (
                  <PrimaryButton 
                    className="w-full sm:flex-1 justify-center" 
                    onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}`)} 
                    iconLeft="visibility"
                  >
                    Ver ata
                  </PrimaryButton>
                ) : (
                  <PrimaryButton 
                    className="w-full sm:flex-1 justify-center" 
                    onClick={handleRegistrarAtaClick} 
                    iconLeft="add"
                  >
                    Registrar ata
                  </PrimaryButton>
                )}
                <SecondaryButton 
                  className="w-full sm:flex-1 justify-center" 
                  onClick={() => router.push('/unidade/atas')} 
                  iconLeft="list"
                >
                  Ver atas
                </SecondaryButton>
              </div>
            </Card>
          </SlideUp>
        </div>

        {/* 3. Seção: Acompanhamento da Unidade (Grid 3 Colunas no Desktop) */}
        <section className="mt-3">
          <FadeIn delay={0.3}>
            <SectionHeader 
              title="Acompanhamento da unidade" 
              description="Identifique pessoas que retornaram ou necessitam de ministração e apoio."
            />
          </FadeIn>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-3">
            {/* Card 1: Retornos Observados */}
            <SlideUp delay={0.35}>
              <Card
                isClickable
                onClick={() => setIsReturnedSheetOpen(true)}
                className="p-4 sm:p-5 flex flex-col justify-between h-full group hover:border-success/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0 shadow-xs">
                      <MaterialSymbol name="waving_hand" size={22} />
                    </div>
                    <span className="text-xs font-bold text-success-deep bg-success-container/80 px-2.5 py-1 rounded-full">
                      {data.alerts.returnedRecent} {data.alerts.returnedRecent === 1 ? 'pessoa' : 'pessoas'}
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-on-surface mb-1">
                    Retornos observados
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-snug">
                    Pessoas que retornaram após 4 ou mais ausências consecutivas.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-success-deep">
                  <span>Toque para ver lista</span>
                  <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            </SlideUp>

            {/* Card 2: Redução de Participação */}
            <SlideUp delay={0.4}>
              <Card
                isClickable
                onClick={() => setIsDropSheetOpen(true)}
                className="p-4 sm:p-5 flex flex-col justify-between h-full group hover:border-info/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0 shadow-xs">
                      <MaterialSymbol name="trending_down" size={22} />
                    </div>
                    <span className="text-xs font-bold text-info-deep bg-info-container/80 px-2.5 py-1 rounded-full">
                      {data.alerts.dropRecent} {data.alerts.dropRecent === 1 ? 'pessoa' : 'pessoas'}
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-on-surface mb-1">
                    Redução de participação
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-snug">
                    Comparação entre as últimas 4 reuniões concluídas e as 4 anteriores.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-info-deep">
                  <span>Toque para ver lista</span>
                  <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            </SlideUp>

            {/* Card 3: Sem Presença Recente */}
            <SlideUp delay={0.45}>
              <Card
                isClickable
                onClick={() => setIsNoRecentSheetOpen(true)}
                className="p-4 sm:p-5 flex flex-col justify-between h-full group hover:border-attention/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="w-10 h-10 rounded-full bg-attention-container text-on-attention-container flex items-center justify-center shrink-0 shadow-xs">
                      <MaterialSymbol name="person_off" size={22} />
                    </div>
                    <span className="text-xs font-bold text-attention-deep bg-attention-container/80 px-2.5 py-1 rounded-full">
                      {data.alerts.noRecentPresence} {data.alerts.noRecentPresence === 1 ? 'pessoa' : 'pessoas'}
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-on-surface mb-1">
                    Sem presença recente
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-snug">
                    Pessoas sem registro de presença nas últimas 4 reuniões concluídas.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-attention-deep">
                  <span>Toque para ver lista</span>
                  <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            </SlideUp>
          </div>
        </section>

        {/* 4. Seção: Próximos Aniversariantes */}
        <section className="mt-3">
          <FadeIn delay={0.5}>
            <div className="flex items-center justify-between mb-2">
              <SectionHeader title="Próximos aniversariantes" />
              <button 
                type="button"
                onClick={() => setIsBottomSheetOpen(true)}
                className="text-xs font-bold text-primary hover:underline flex items-center gap-1 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-2 py-1"
              >
                Ver todos
                <MaterialSymbol name="arrow_forward" size={16} />
              </button>
            </div>
          </FadeIn>

          <SlideUp delay={0.55}>
            <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
              {dashboardBirthdays.length > 0 ? (
                dashboardBirthdays.map((m) => {
                  const bDate = getMemberBirthday(m);
                  const today = new Date();
                  const tomorrow = new Date(today);
                  tomorrow.setDate(today.getDate() + 1);
                  const isToday = bDate.getDate() === today.getDate() && bDate.getMonth() === today.getMonth();
                  const isTomorrow = bDate.getDate() === tomorrow.getDate() && bDate.getMonth() === tomorrow.getMonth();
                  const displayDate = isToday ? 'Hoje' : (isTomorrow ? 'Amanhã' : format(bDate, "dd/MM"));
                  const age = calculateAge(m);
                  const firstName = m.fullName.split(' ')[0];

                  return (
                    <MemberListItem
                      key={m.id}
                      isGrouped={true}
                      showChevron={true}
                      name={m.fullName}
                      subtitle={age ? `${age} anos` : undefined}
                      chips={
                        isToday ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-primary text-on-primary shadow-xs">
                            <MaterialSymbol name="cake" size={14} />
                            Hoje
                          </span>
                        ) : (
                          <StatusChip 
                            label={displayDate} 
                            variant={isTomorrow ? "info" : "neutral"} 
                          />
                        )
                      }
                      onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                      actions={
                        <ContactActionButton 
                          phone={m.phone}
                          whatsappText={`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`} 
                        />
                      }
                    />
                  );
                })
              ) : (
                <div className="p-6 text-center text-xs text-on-surface-variant font-medium">
                  Nenhum aniversariante próximo.
                </div>
              )}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setIsBottomSheetOpen(true)}
                  className="w-full py-3 px-4 text-center text-xs font-bold text-primary hover:bg-surface-container-low transition-colors flex items-center justify-center gap-1"
                >
                  +{hiddenCount} {hiddenCount === 1 ? 'outro aniversariante' : 'outros aniversariantes'} nesta semana
                </button>
              )}
            </div>
          </SlideUp>
        </section>

      </div>

      {/* ============================================================== */}
      {/* BOTTOM SHEETS PADRONIZADOS (DESIGN SYSTEM APP-FIRST V2)       */}
      {/* ============================================================== */}
      
      {/* 1. Bottom Sheet: Aniversariantes */}
      {isBottomSheetOpen && (
        <AppBottomSheet 
          isOpen={isBottomSheetOpen} 
          onClose={() => setIsBottomSheetOpen(false)} 
          title="Aniversariantes"
          subtitle={birthdayFilter === 'week' ? "Comemorações desta semana" : "Comemorações do mês"}
        >
          <div className="space-y-4">
            {/* Segmented Pill Control */}
            <div className="flex p-1 bg-surface-container-low rounded-xl border border-outline-variant/30 self-start text-xs font-semibold w-fit">
              <button
                type="button"
                onClick={() => { setBirthdayFilter('week'); setSelectedMonthOffset(0); }}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  birthdayFilter === 'week' 
                    ? "bg-surface text-primary shadow-xs font-bold" 
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Esta semana
              </button>
              <button
                type="button"
                onClick={() => setBirthdayFilter('month')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  birthdayFilter === 'month' 
                    ? "bg-surface text-primary shadow-xs font-bold" 
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Este mês
              </button>
            </div>

            {/* Seletor de Mês */}
            {birthdayFilter === 'month' && (
              <div className="flex justify-center py-1">
                <div className="inline-flex items-center justify-between bg-surface border border-outline-variant/60 rounded-full py-1 px-2 h-[42px] w-full max-w-[320px] shadow-xs">
                  <button 
                    type="button" 
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none text-xs font-bold" 
                    onClick={() => setSelectedMonthOffset(prev => prev - 1)} 
                    disabled={selectedMonthOffset <= 0}
                  >
                    <MaterialSymbol name="chevron_left" size={18} />
                    <span>Anterior</span>
                  </button>
                  <span className="text-sm font-bold px-2 capitalize select-none text-on-surface text-center flex-1">
                    {format(new Date(new Date().getFullYear(), new Date().getMonth() + selectedMonthOffset, 1), "MMMM", { locale: ptBR })}
                  </span>
                  <button 
                    type="button" 
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none text-xs font-bold" 
                    onClick={() => setSelectedMonthOffset(prev => prev + 1)} 
                    disabled={selectedMonthOffset >= 3}
                  >
                    <span>Próximo</span>
                    <MaterialSymbol name="chevron_right" size={18} />
                  </button>
                </div>
              </div>
            )}
            
            {/* Grouped Inset List */}
            {displayBirthdays.length > 0 ? (
              <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
                {displayBirthdays.map((m, index) => {
                  const bDate = getMemberBirthday(m);
                  const thisYearBDate = new Date(new Date().getFullYear(), bDate.getMonth(), bDate.getDate());
                  const isPast = thisYearBDate < startOfDay(new Date());
                  
                  const prevM = index > 0 ? displayBirthdays[index - 1] : null;
                  const prevBDate = prevM ? getMemberBirthday(prevM) : null;
                  const prevThisYearBDate = prevBDate ? new Date(new Date().getFullYear(), prevBDate.getMonth(), prevBDate.getDate()) : null;
                  const prevIsPast = prevThisYearBDate ? prevThisYearBDate < startOfDay(new Date()) : false;

                  const showPastHeader = isPast && !prevIsPast && index > 0;
                  const isToday = bDate.getDate() === new Date().getDate() && bDate.getMonth() === new Date().getMonth();
                  const displayDate = isToday ? 'Hoje' : format(bDate, "dd/MM");
                  const age = calculateAge(m);
                  const firstName = m.fullName.split(' ')[0];

                  return (
                    <React.Fragment key={m.id}>
                      {showPastHeader && (
                        <div className="bg-surface-container-low px-4 py-2 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                          Já comemorados este mês
                        </div>
                      )}
                      <MemberListItem
                        isGrouped={true}
                        showChevron={true}
                        name={m.fullName}
                        subtitle={age ? `${age} anos` : undefined}
                        chips={
                          isToday ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-primary text-on-primary">
                              <MaterialSymbol name="cake" size={14} />
                              Hoje
                            </span>
                          ) : (
                            <StatusChip variant={isPast ? "neutral" : "info"} label={displayDate} />
                          )
                        }
                        onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                        actions={
                          <ContactActionButton 
                            phone={m.phone} 
                            whatsappText={`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`} 
                          />
                        }
                      />
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <div className="py-8">
                <EmptyState 
                  icon="cake"
                  title="Sem aniversariantes"
                  description="Nenhuma pessoa faz aniversário neste período."
                />
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {/* 2. Bottom Sheet: Detalhes da Reunião */}
      {isMainCardSheetOpen && (
        <AppBottomSheet 
          isOpen={isMainCardSheetOpen} 
          onClose={() => setIsMainCardSheetOpen(false)} 
          title="Detalhes da Reunião"
          subtitle={data.lastSession ? format(parseISO(data.lastSession.date), "dd 'de' MMMM, yyyy", { locale: ptBR }) : undefined}
        >
          <div>
            {data.lastSession ? (
              <div className="space-y-4">
                {/* Resumo Consolidado */}
                <div className="bg-surface-container-low p-4 sm:p-5 rounded-2xl border border-outline-variant/30 flex items-center justify-between">
                  <div>
                    <span className="text-xs uppercase font-bold text-on-surface-variant block tracking-wider">
                      Participação Consolidada
                    </span>
                    <span className="text-3xl font-extrabold text-primary block mt-0.5">
                      {data.lastSession.total} presentes
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="event_available" size={26} />
                  </div>
                </div>

                {data.lastSession.noSacrament ? (
                  <div className="bg-warning-container text-on-warning-container border border-warning-border rounded-2xl p-4 flex items-start gap-3">
                    <MaterialSymbol name="event_busy" size={22} className="shrink-0 mt-0.5 text-on-warning-container" />
                    <div>
                      <h4 className="text-sm font-bold">Sem reunião sacramental</h4>
                      <p className="text-xs mt-0.5">Foi registrado que não houve reunião sacramental nesta data.</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-surface rounded-2xl p-4 border border-outline-variant/30 flex flex-col shadow-xs">
                      <div className="flex items-center justify-between text-on-surface-variant mb-1">
                        <span className="text-xs font-semibold">Membros</span>
                        <MaterialSymbol name="people" size={18} className="text-primary" />
                      </div>
                      <span className="text-2xl font-extrabold text-on-surface">{data.lastSession.membersPresent}</span>
                      <span className="text-[11px] text-on-surface-variant mt-0.5">Na lista nominal</span>
                    </div>

                    <div className="bg-surface rounded-2xl p-4 border border-outline-variant/30 flex flex-col shadow-xs">
                      <div className="flex items-center justify-between text-on-surface-variant mb-1">
                        <span className="text-xs font-semibold">Visitantes</span>
                        <MaterialSymbol name="person_add" size={18} className="text-primary" />
                      </div>
                      <span className="text-2xl font-extrabold text-on-surface">{data.lastSession.visitors}</span>
                      <span className="text-[11px] text-on-surface-variant mt-0.5">Participantes avulsos</span>
                    </div>

                    <div className="bg-surface rounded-2xl p-4 border border-outline-variant/30 flex flex-col shadow-xs">
                      <div className="flex items-center justify-between text-on-surface-variant mb-1">
                        <span className="text-xs font-semibold">Transmissão</span>
                        <MaterialSymbol name="videocam" size={18} className="text-primary" />
                      </div>
                      <span className="text-2xl font-extrabold text-on-surface">{data.lastSession.online || 0}</span>
                      <span className="text-[11px] text-on-surface-variant mt-0.5">Participação online</span>
                    </div>

                    <div className="bg-surface rounded-2xl p-4 border border-outline-variant/30 flex flex-col shadow-xs">
                      <div className="flex items-center justify-between text-on-surface-variant mb-1">
                        <span className="text-xs font-semibold">Contagem Manual</span>
                        <MaterialSymbol name="pin" size={18} className="text-primary" />
                      </div>
                      <span className="text-2xl font-extrabold text-on-surface">{data.lastSession.numeric || 0}</span>
                      <span className="text-[11px] text-on-surface-variant mt-0.5">Registro numérico</span>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-3">
                  <SecondaryButton 
                    className="w-full sm:flex-1 justify-center" 
                    onClick={() => setIsListaSheetOpen(true)} 
                    iconLeft="assignment"
                  >
                    Ver lista de membros
                  </SecondaryButton>
                  <PrimaryButton 
                    className="w-full sm:flex-1 justify-center" 
                    onClick={() => router.push(`/unidade/frequencia/${data.lastSession.id}`)} 
                    iconLeft="edit"
                  >
                    Editar frequência
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <div className="py-8">
                <EmptyState 
                  icon="event_busy"
                  title="Nenhuma frequência"
                  description="Nenhum registro encontrado para esta unidade."
                  action={
                    <PrimaryButton className="w-full justify-center" onClick={handleNewFrequencyGuard} iconLeft="checklist">
                      Registrar frequência agora
                    </PrimaryButton>
                  }
                />
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {/* 3. Bottom Sheet: Retornos Observados */}
      {isReturnedSheetOpen && (
        <AppBottomSheet 
          isOpen={isReturnedSheetOpen} 
          onClose={() => setIsReturnedSheetOpen(false)} 
          title="Retornos observados"
          subtitle="Pessoas que retornaram após 4 ou mais ausências consecutivas."
        >
          <div>
            {data.alerts.returnedRecentMembers && data.alerts.returnedRecentMembers.length > 0 ? (
              <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
                {data.alerts.returnedRecentMembers.map((m: any) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <MemberListItem
                      key={m.id}
                      isGrouped={true}
                      showChevron={true}
                      name={m.fullName}
                      subtitle={
                        <div className="flex flex-col gap-0.5 mt-0.5">
                          <span className="text-xs font-semibold text-success-deep flex items-center gap-1">
                            <MaterialSymbol name="check_circle" size={14} className="shrink-0" />
                            Faltou {m.priorAbsences || 0} {m.priorAbsences === 1 ? 'domingo consecutivo' : 'domingos consecutivos'} antes de retornar
                          </span>
                          <span className="text-[12px] text-on-surface-variant font-medium">
                            {m.lastPresenceDate ? `Última presença: ${format(parseISO(m.lastPresenceDate), 'dd/MM/yyyy')}` : 'Presença confirmada no último domingo'}
                          </span>
                        </div>
                      }
                      onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                      actions={
                        <ContactActionButton 
                          phone={m.phone} 
                          whatsappText={`Olá, ${firstName}! Foi muito bom ver você conosco no domingo. Esperamos que tenha se sentido bem-vindo. Como você está?`} 
                        />
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="py-8">
                <EmptyState 
                  icon="group" 
                  title="Nenhum retorno recente" 
                  description="Não há pessoas com este padrão de presença no momento." 
                />
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {/* 4. Bottom Sheet: Redução de Participação */}
      {isDropSheetOpen && (
        <AppBottomSheet 
          isOpen={isDropSheetOpen} 
          onClose={() => setIsDropSheetOpen(false)} 
          title="Redução de participação"
          subtitle="Comparação entre as últimas 4 reuniões concluídas e as 4 anteriores."
        >
          <div>
            {data.alerts.dropRecentMembers && data.alerts.dropRecentMembers.length > 0 ? (
              <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
                {data.alerts.dropRecentMembers.map((m: any) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <MemberListItem
                      key={m.id}
                      isGrouped={true}
                      showChevron={true}
                      name={m.fullName}
                      subtitle={
                        <div className="flex flex-col gap-1 mt-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-attention-deep bg-attention-container px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                              <MaterialSymbol name="trending_down" size={14} />
                              Queda de presença
                            </span>
                            <span className="text-xs font-medium text-on-surface-variant">
                              Anterior: <strong className="text-on-surface">{m.antesPresentes}/{m.antesSize}</strong> → Atual: <strong className="text-attention-deep">{m.agoraPresentes}/{m.agoraSize}</strong>
                            </span>
                          </div>
                          <span className="text-[12px] text-on-surface-variant">
                            Necessita atenção e acompanhamento fraterno
                          </span>
                        </div>
                      }
                      onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                      actions={
                        <ContactActionButton 
                          phone={m.phone} 
                          whatsappText={`Olá, ${firstName}! Como você está? Sentimos sua falta nas últimas reuniões e queríamos saber como você está. Podemos ajudar em algo?`} 
                        />
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="py-8">
                <EmptyState 
                  icon="group" 
                  title="Nenhuma redução identificada" 
                  description="A participação dos membros tem se mantido constante no período avaliado." 
                />
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {/* 5. Bottom Sheet: Sem Presença Recente */}
      {isNoRecentSheetOpen && (
        <AppBottomSheet 
          isOpen={isNoRecentSheetOpen} 
          onClose={() => setIsNoRecentSheetOpen(false)} 
          title="Sem presença recente"
          subtitle="Pessoas sem registro de presença nas últimas 4 reuniões concluídas."
        >
          <div>
            {data.alerts.noRecentPresenceMembers && data.alerts.noRecentPresenceMembers.length > 0 ? (
              <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
                {data.alerts.noRecentPresenceMembers.map((m: any) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <MemberListItem
                      key={m.id}
                      isGrouped={true}
                      showChevron={true}
                      name={m.fullName}
                      subtitle={
                        <div className="flex flex-col gap-0.5 mt-0.5">
                          <span className="text-xs font-semibold text-attention-deep flex items-center gap-1">
                            <MaterialSymbol name="person_off" size={14} className="shrink-0" />
                            Sem presença há {m.consecutiveAbsences} reuniões
                          </span>
                          <span className="text-[12px] text-on-surface-variant font-medium">
                            {m.lastPresenceDate ? `Última participação: ${format(parseISO(m.lastPresenceDate), 'dd/MM/yyyy')}` : 'Nunca houve presença registrada'}
                          </span>
                        </div>
                      }
                      onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                      actions={
                        <ContactActionButton 
                          phone={m.phone} 
                          whatsappText={`Olá, ${firstName}! Como você está? Sentimos sua falta nas últimas reuniões e queríamos saber como você está. Podemos ajudar em algo?`} 
                        />
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="py-8">
                <EmptyState 
                  icon="group" 
                  title="Nenhuma ausência recente" 
                  description="Todos os membros da lista possuem presença recente registrada." 
                />
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {/* 6. Bottom Sheet: Lista de Membros Presentes */}
      {isListaSheetOpen && (
        <AppBottomSheet 
          isOpen={isListaSheetOpen} 
          onClose={() => setIsListaSheetOpen(false)} 
          title="Membros Presentes"
          subtitle={data.lastSession ? `${format(parseISO(data.lastSession.date), "dd 'de' MMMM", { locale: ptBR })}` : undefined}
        >
          <div>
            {(() => {
              if (!user?.unitId || !data.lastSession) {
                return (
                  <div className="py-8">
                    <EmptyState 
                      icon="event_busy" 
                      title="Não disponível" 
                      description="Não foi possível carregar a lista de frequência desta reunião." 
                    />
                  </div>
                );
              }
              const consolidated = db.getConsolidatedAttendanceForDate(
                user.unitId,
                data.lastSession.date
              );
              const presentIds = new Set(consolidated.uniquePresentMemberIds);
              const presentMembers = members.filter(m => presentIds.has(m.id)).sort((a,b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
              
              if (presentMembers.length === 0) {
                return (
                  <div className="py-8">
                    <EmptyState 
                      icon="group_off" 
                      title="Nenhum membro nominal" 
                      description="Não foram registrados membros nominais presentes nesta reunião." 
                    />
                  </div>
                );
              }

              const unitFamilies = db.getVisibleFamilies(user.unitId);
              const { familyGroups, individualMembers } = groupPresentMembersByFamily(
                presentMembers,
                unitFamilies,
                members
              );
              
              return (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-on-surface-variant px-1">
                    {presentMembers.length} {presentMembers.length === 1 ? 'membro identificado' : 'membros identificados'}
                    {familyGroups.length > 0 && ` · ${familyGroups.length} ${familyGroups.length === 1 ? 'família' : 'famílias'}`}
                  </div>

                  {familyGroups.length > 0 && (
                    <div className="space-y-3">
                      {familyGroups.map((group) => (
                        <div
                          key={group.family.id}
                          className="bg-surface rounded-2xl border border-surface-container/60 shadow-card overflow-hidden"
                        >
                          <div className="px-3.5 sm:px-4 py-2.5 bg-surface-container-low/60 border-b border-surface-container/50 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                            <h3 className="text-sm sm:text-[15px] font-bold text-primary truncate">
                              {group.displayName}
                            </h3>
                            <span className="text-xs font-medium text-on-surface-variant shrink-0">
                              {group.members.length} {group.members.length === 1 ? 'presente' : 'presentes'} · {group.absentCount} {group.absentCount === 1 ? 'ausente' : 'ausentes'}
                            </span>
                          </div>
                          <div className="divide-y divide-surface-container/40">
                            {group.members.map((m) => (
                              <MemberListItem
                                key={m.id}
                                isGrouped={true}
                                showChevron={true}
                                name={m.fullName}
                                onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                                actions={
                                  <ContactActionButton phone={m.phone} />
                                }
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {individualMembers.length > 0 && (
                    <div className="space-y-2">
                      {familyGroups.length > 0 && (
                        <div className="text-xs font-semibold text-on-surface-variant px-1 pt-1">
                          Demais membros ({individualMembers.length})
                        </div>
                      )}
                      <div className="bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
                        {individualMembers.map((m) => (
                          <MemberListItem
                            key={m.id}
                            isGrouped={true}
                            showChevron={true}
                            name={m.fullName}
                            onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                            actions={
                              <ContactActionButton phone={m.phone} />
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </AppBottomSheet>
      )}

      {/* Diálogos modais de suporte */}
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

      {isAtaLaunchOpen && (
        <AtaLaunchDialog
          isOpen={isAtaLaunchOpen}
          onClose={() => setIsAtaLaunchOpen(false)}
          unitName={currentUnit?.name || 'Reunião Principal'}
          groups={activeGroups}
          onSelect={(groupId) => {
            if (groupId) {
              router.push(`/unidade/atas/nova?groupId=${groupId}`);
            } else {
              router.push('/unidade/atas/nova');
            }
          }}
        />
      )}
    </>
  );
}

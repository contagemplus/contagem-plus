"use client";

import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { getTotalParticipationCount, isCompleted, isNoMeeting } from '@/lib/analytics/core';
import { DashboardService } from '@/lib/services/dashboard';
import { useEffect, useState, useMemo, useCallback } from 'react';
import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, parseISO, isSunday, startOfDay, previousSunday, nextSunday } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// Design System
import { MaterialSymbol } from '@/components/design-system';
import { 
  Card, InsightCard, SectionCard,
  PrimaryButton, SecondaryButton, TextButton,
  MemberListItem, AppBottomSheet, AppDialog,
  StatusChip, FilterChip, ContactActionButton,
  PageHeader, SectionHeader,
  FadeIn, SlideUp, EmptyState, SkeletonPage
} from '@/components/design-system';
import { AnimatePresence, motion } from 'motion/react';

// Utils and types
import { getBirthdaysForWeek, getBirthdaysForMonth, normalizeBrazilWhatsAppNumber, parseMemberBirthData, calculateAge } from '@/lib/utils';
import { Member } from '@/lib/types';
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
        : `/unidade/frequencia/nova?date=${flow.date}`;
      router.push(url);
    } else {
      setActionFlow(flow);
    }
  };

  const handleSelectMeeting = (meeting: MeetingFrequencyOption, date: string) => {
    setActionFlow(null);
    if (meeting.isMain || !meeting.groupId) {
      router.push(`/unidade/frequencia/nova?date=${date}`);
    } else {
      router.push(`/unidade/frequencia/nova?groupId=${meeting.groupId}&date=${date}`);
    }
  };

  const handleAlreadyExistsEdit = (id: string, d: string) => {
    setActionFlow(null);
    router.push(`/unidade/frequencia/${id}`);
  };

  const handleRegisterPrevious = (prevDate: string, prevAction: 'edit' | 'new', prevId?: string) => {
    setActionFlow(null);
    if (prevAction === 'edit' && prevId) {
      router.push(`/unidade/frequencia/${prevId}`);
    } else {
      router.push(`/unidade/frequencia/nova?date=${prevDate}`);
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
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  
  const [nextSundayDateStr, setNextSundayDateStr] = useState<string>('');
  const [nextSundayAta, setNextSundayAta] = useState<SacramentalMeetingRecord | null>(null);
  const [isAtaLaunchOpen, setIsAtaLaunchOpen] = useState(false);

  const dbTick = useDbSubscribe();

  const activeGroups = user?.unitId ? db.getActiveGroupsForUnit(user.unitId) : [];
  const currentUnit = user?.unitId ? db.getUnit(user.unitId) : null;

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
      <div className="flex flex-col gap-4">
        <FadeIn delay={0.1}>
          <PageHeader 
            title="Visão Geral" 
            description="Acompanhe o engajamento e as reuniões da unidade." 
          />
        </FadeIn>

        {/* 1. Alertas de Frequência Pendente */}
        {mainCardState.type === 'state2' && (
          <SlideUp delay={0.2}>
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
          <SlideUp delay={0.2}>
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

        {/* 2. CARD 1: Visão da última reunião */}
        {data.lastSession && (
          <SlideUp delay={0.3}>
            <Card isClickable onClick={() => setIsMainCardSheetOpen(true)}>
              <div className="p-5 md:p-6">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <span className="typography-display text-primary">{data.lastSession.total}</span>
                    <h3 className="typography-title text-on-surface">Participação total</h3>
                    <p className="typography-body text-on-surface-variant">Última reunião: {format(parseISO(data.lastSession.date), "dd 'de' MMMM", { locale: ptBR })}</p>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="event_available" size={24} className="text-on-primary-container" />
                  </div>
                </div>
                
                <div className="grid grid-cols-3 gap-2 md:gap-4 pt-4 border-t border-outline-variant/30">
                  <div className="flex flex-col">
                    <span className="typography-headline text-on-surface">{data.lastSession.membersPresent}</span>
                    <span className="typography-caption text-on-surface-variant">Membros</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="typography-headline text-on-surface">{data.lastSession.visitors}</span>
                    <span className="typography-caption text-on-surface-variant">Visitantes</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="typography-headline text-on-surface">{data.lastSession.online > 0 ? data.lastSession.online : 0}</span>
                    <span className="typography-caption text-on-surface-variant">Transmissão</span>
                  </div>
                </div>
              </div>
            </Card>
          </SlideUp>
        )}

        {/* 2.5. CARD: Ata Sacramental */}
        <SlideUp delay={0.35}>
          <Card>
            <div className="p-5 md:p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="typography-title text-on-surface">Ata Sacramental</h3>
                  <p className="typography-body text-on-surface-variant text-xs">
                    Próxima reunião: {nextSundayDateStr ? format(parseISO(nextSundayDateStr.includes('T') ? nextSundayDateStr : `${nextSundayDateStr}T12:00:00`), "dd 'de' MMMM", { locale: ptBR }) : 'Próximo domingo'}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="menu_book" size={24} className="text-on-primary-container" />
                </div>
              </div>
              
              <div className="mb-6">
                {nextSundayAta ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-success flex items-center gap-1">
                        <MaterialSymbol name="check_circle" size={16} />
                        Ata registrada
                      </span>
                      {nextSundayAta.isFastAndTestimony && (
                        <span className="text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-900 border border-amber-500/20 px-2 py-0.5 rounded-full">
                          Jejum e Testemunho
                        </span>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div className="bg-surface-container-low p-2.5 rounded-xl border border-outline-variant/20">
                        <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Presidida por</span>
                        <span className="text-on-surface font-semibold truncate block">{nextSundayAta.presidedBy || 'A definir'}</span>
                      </div>
                      <div className="bg-surface-container-low p-2.5 rounded-xl border border-outline-variant/20">
                        <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Dirigida por</span>
                        <span className="text-on-surface font-semibold truncate block">{nextSundayAta.conductedBy || 'A definir'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-on-surface-variant px-1 pt-0.5">
                      <span className="flex items-center gap-1.5 truncate">
                        <MaterialSymbol name="music_note" size={14} className="text-primary" />
                        {nextSundayAta.openingHymn ? (nextSundayAta.openingHymnNumber ? `Hino ${nextSundayAta.openingHymnNumber}` : nextSundayAta.openingHymn) : 'Hino a definir'}
                      </span>
                      <span className="flex items-center gap-1.5 font-medium shrink-0">
                        <MaterialSymbol name="record_voice_over" size={14} className="text-primary" />
                        {nextSundayAta.isFastAndTestimony ? 'Testemunhos' : `${nextSundayAta.messages?.length || 0} discursos`}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 py-1 text-on-surface-variant">
                    <MaterialSymbol name="info" size={20} className="shrink-0 text-on-surface-variant" />
                    <span className="typography-body text-sm text-on-surface-variant">Não há ata registrada para o próximo domingo</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {nextSundayAta ? (
                  <PrimaryButton className="w-full sm:flex-1" onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}`)} iconLeft="visibility">
                    Ver ata
                  </PrimaryButton>
                ) : (
                  <PrimaryButton className="w-full sm:flex-1" onClick={handleRegistrarAtaClick} iconLeft="add">
                    Registrar ata
                  </PrimaryButton>
                )}
                <SecondaryButton className="w-full sm:flex-1" onClick={() => router.push('/unidade/atas')} iconLeft="list">
                  Ver atas sacramentais
                </SecondaryButton>
              </div>
            </div>
          </Card>
        </SlideUp>

        {/* 3. CARD 2: Acompanhamento da unidade */}
        <section className="mt-8">
          <FadeIn delay={0.4}>
            <SectionHeader title="Acompanhamento da unidade" />
          </FadeIn>
          
          <div className="space-y-3">
            <SlideUp delay={0.5}>
              <InsightCard
                isClickable
                onClick={() => setIsReturnedSheetOpen(true)}
                intent="success"
                icon="waving_hand"
                title="Retornos observados"
                description="Pessoas que retornaram após 4 ou mais ausências consecutivas."
                action={<p className="typography-caption font-medium text-on-surface-variant">{data.alerts.returnedRecent} {data.alerts.returnedRecent === 1 ? 'pessoa identificada' : 'pessoas identificadas'}</p>}
              />
            </SlideUp>

            <SlideUp delay={0.6}>
              <InsightCard
                isClickable
                onClick={() => setIsDropSheetOpen(true)}
                intent="info"
                icon="trending_down"
                title="Redução de participação"
                description="Comparação entre as últimas 4 reuniões concluídas e as 4 reuniões anteriores."
                action={<p className="typography-caption font-medium text-on-surface-variant">{data.alerts.dropRecent} {data.alerts.dropRecent === 1 ? 'pessoa identificada' : 'pessoas identificadas'}</p>}
              />
            </SlideUp>

            <SlideUp delay={0.7}>
              <InsightCard
                isClickable
                onClick={() => setIsNoRecentSheetOpen(true)}
                intent="warning"
                icon="person_off"
                title="Sem presença recente"
                description="Pessoas sem registro de presença nas últimas 4 reuniões concluídas em que estavam na lista de frequência."
                action={<p className="typography-caption font-medium text-on-surface-variant">{data.alerts.noRecentPresence} {data.alerts.noRecentPresence === 1 ? 'pessoa identificada' : 'pessoas identificadas'}</p>}
              />
            </SlideUp>
          </div>
        </section>

        {/* 4. Aniversariantes */}
        <section className="mt-8">
          <FadeIn delay={0.8}>
            <SectionHeader title="Próximos aniversariantes" />
          </FadeIn>
          <SlideUp delay={0.9}>
            <Card isClickable onClick={() => setIsBottomSheetOpen(true)}>
              <div className="p-4 md:p-6">
                <div className="space-y-1 mb-2">
                  {dashboardBirthdays.length > 0 ? (
                    dashboardBirthdays.map(m => {
                      const bDate = getMemberBirthday(m);
                      const today = new Date();
                      const tomorrow = new Date(today);
                      tomorrow.setDate(today.getDate() + 1);
                      const isToday = bDate.getDate() === today.getDate() && bDate.getMonth() === today.getMonth();
                      const isTomorrow = bDate.getDate() === tomorrow.getDate() && bDate.getMonth() === tomorrow.getMonth();
                      const displayDate = isToday ? 'Hoje' : (isTomorrow ? 'Amanhã' : format(bDate, "dd/MM"));

                      return (
                        <div key={m.id} className="flex justify-between items-center py-1.5 border-b border-outline-variant/30 last:border-0">
                           <span className="typography-body font-medium text-on-surface truncate pr-2 flex-1">{m.fullName}</span>
                           <div className="shrink-0 flex justify-center min-w-[70px]">
                             <StatusChip label={displayDate} variant={isToday ? "info" : "neutral"} className="w-full justify-center" />
                           </div>
                        </div>
                      );
                    })
                  ) : (
                     <p className="typography-body text-on-surface-variant">Nenhum aniversariante.</p>
                  )}
                </div>
                {hiddenCount > 0 && (
                  <p className="typography-caption text-on-surface-variant text-center mt-3">+{hiddenCount} nesta semana</p>
                )}
              </div>
            </Card>
          </SlideUp>
        </section>

      </div>

      {/* Sheets ============================================== */}
      
      {/* Bottom Sheet de Aniversariantes */}
      {isBottomSheetOpen && (
        <AppBottomSheet isOpen={isBottomSheetOpen} onClose={() => setIsBottomSheetOpen(false)} title="Aniversariantes">
        <div className="mb-2">
          
          <div className="flex gap-2 mb-4">
            <FilterChip 
              isSelected={birthdayFilter === 'week'} 
              onClick={() => { setBirthdayFilter('week'); setSelectedMonthOffset(0); }}
              label="Esta semana"
            />
            <FilterChip 
              isSelected={birthdayFilter === 'month'} 
              onClick={() => setBirthdayFilter('month')}
              label="Este mês"
            />
          </div>

          {birthdayFilter === 'month' && (
            <div className="flex justify-center mb-6">
              <div className="inline-flex items-center justify-between bg-surface border border-outline-variant rounded-full py-1 px-2 h-[40px] w-full max-w-[320px]">
                <button type="button" className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none" onClick={() => setSelectedMonthOffset(prev => prev - 1)} disabled={selectedMonthOffset <= 0}>
                  <MaterialSymbol name="chevron_left" size={18} />
                  <span className="text-sm font-medium select-none">Anterior</span>
                </button>
                <span className="text-sm font-medium px-2 capitalize select-none text-on-surface text-center flex-1">
                  {format(new Date(new Date().getFullYear(), new Date().getMonth() + selectedMonthOffset, 1), "MMMM", { locale: ptBR })}
                </span>
                <button type="button" className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none" onClick={() => setSelectedMonthOffset(prev => prev + 1)} disabled={selectedMonthOffset >= 3}>
                  <span className="text-sm font-medium select-none">Próximo</span>
                  <MaterialSymbol name="chevron_right" size={18} />
                </button>
              </div>
            </div>
          )}
          
          <div className="space-y-1">
            {displayBirthdays.length > 0 ? (
              displayBirthdays.map((m, index) => {
                const bDate = getMemberBirthday(m);
                const thisYearBDate = new Date(new Date().getFullYear(), bDate.getMonth(), bDate.getDate());
                const isPast = thisYearBDate < startOfDay(new Date());
                
                const prevM = index > 0 ? displayBirthdays[index - 1] : null;
                const prevBDate = prevM ? getMemberBirthday(prevM) : null;
                const prevThisYearBDate = prevBDate ? new Date(new Date().getFullYear(), prevBDate.getMonth(), prevBDate.getDate()) : null;
                const prevIsPast = prevThisYearBDate ? prevThisYearBDate < startOfDay(new Date()) : false;

                const showDivider = isPast && !prevIsPast && index > 0;

                const isToday = bDate.getDate() === new Date().getDate() && bDate.getMonth() === new Date().getMonth();
                const displayDate = isToday ? 'Hoje' : format(bDate, "dd/MM");
                const age = calculateAge(m);
                
                const firstName = m.fullName.split(' ')[0];
                const message = encodeURIComponent(`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`);

                return (
                  <React.Fragment key={m.id}>
                    {showDivider && <hr className="my-4 border-outline-variant/30" />}
                    <SlideUp delay={index * 0.05}>
                      <MemberListItem
                        name={m.fullName}
                        subtitle={age ? `${age} anos` : undefined}
                        chips={isToday ? <StatusChip variant="info" label="Hoje" /> : <StatusChip variant="neutral" label={displayDate} />}
                        onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                        actions={
                          <ContactActionButton 
                            phone={m.phone} 
                            whatsappText={`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`} 
                          />
                        }
                      />
                    </SlideUp>
                  </React.Fragment>
                );
              })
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
        </div>
      </AppBottomSheet>
      )}

      {/* Main Card Sheet */}
      {isMainCardSheetOpen && (
        <AppBottomSheet isOpen={isMainCardSheetOpen} onClose={() => setIsMainCardSheetOpen(false)} title="Detalhes da Reunião">
        <div className="mb-2">
          
          {data.lastSession ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-surface-container-low p-4 rounded-xl border border-outline-variant/30">
                <span className="typography-label text-on-surface">Data</span>
                <div className="flex items-center gap-3">
                  <span className="typography-label text-primary">{format(parseISO(data.lastSession.date), "dd 'de' MMMM, yyyy", { locale: ptBR })}</span>
                </div>
              </div>
              
              {data.lastSession.noSacrament ? (
                <InsightCard
                  intent="warning"
                  icon="event_busy"
                  title="Sem reunião sacramental"
                  description="Foi registrado que não houve reunião sacramental nesta data."
                />
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/30 flex flex-col items-center">
                    <span className="typography-headline text-on-surface">{data.lastSession.membersPresent}</span>
                    <span className="typography-caption text-on-surface-variant uppercase mt-1">Membros identificados</span>
                  </div>
                  <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/30 flex flex-col items-center">
                    <span className="typography-headline text-on-surface">{data.lastSession.visitors}</span>
                    <span className="typography-caption text-on-surface-variant uppercase mt-1">Visitantes</span>
                  </div>
                  <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/30 flex flex-col items-center">
                    <span className="typography-headline text-on-surface">{data.lastSession.online || 0}</span>
                    <span className="typography-caption text-on-surface-variant uppercase mt-1">Transmissão</span>
                  </div>
                  <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/30 flex flex-col items-center">
                    <span className="typography-headline text-on-surface">{data.lastSession.numeric || 0}</span>
                    <span className="typography-caption text-on-surface-variant uppercase mt-1">Manual</span>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 mt-4">
                <SecondaryButton className="w-full sm:flex-1" onClick={() => setIsListaSheetOpen(true)} iconLeft="assignment">
                  Ver lista
                </SecondaryButton>
                <PrimaryButton className="w-full sm:flex-1" onClick={() => router.push(`/unidade/frequencia/${data.lastSession.id}`)} iconLeft="edit">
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

      {/* Participacao Sheet */}

      {/* 1. Sheet: Retornos observados */}
      {isReturnedSheetOpen && (
        <AppBottomSheet isOpen={isReturnedSheetOpen} onClose={() => setIsReturnedSheetOpen(false)} title="Retornos observados">
        <div className="flex flex-col w-full">
          <p className="typography-body text-on-surface-variant mb-6">
            Pessoas que retornaram após 4 ou mais ausências consecutivas.
          </p>
          <div className="space-y-1">
            {data.alerts.returnedRecentMembers ? (
              data.alerts.returnedRecentMembers.length > 0 ? (
                data.alerts.returnedRecentMembers.map((m: any, index: number) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <SlideUp delay={index * 0.05} key={m.id}>
                      <MemberListItem
                        name={m.fullName}
                        subtitle={m.lastPresenceDate ? `Última participação: ${format(parseISO(m.lastPresenceDate), 'dd/MM/yyyy')}` : 'Nunca houve presença registrada'}
                        chips={<StatusChip variant="neutral" label={`Faltou ${m.priorAbsences || 0} ${m.priorAbsences === 1 ? 'domingo consecutivo' : 'domingos consecutivos'} antes de retornar`} />}
                        onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                        actions={
                          <ContactActionButton 
                            phone={m.phone} 
                            whatsappText={`Olá, ${firstName}! Foi muito bom ver você conosco no domingo. Esperamos que tenha se sentido bem-vindo. Como você está?`} 
                          />
                        }
                      />
                    </SlideUp>
                  );
                })
              ) : (
                <div className="py-8">
                  <EmptyState icon="group" title="Nenhuma pessoa" description="Não há pessoas com este perfil de participação no momento." />
                </div>
              )
            ) : null}
          </div>
        </div>
      </AppBottomSheet>
      )}

      {/* 2. Sheet: Redução de participação */}
      {isDropSheetOpen && (
        <AppBottomSheet isOpen={isDropSheetOpen} onClose={() => setIsDropSheetOpen(false)} title="Redução de participação">
        <div className="flex flex-col w-full">
          <p className="typography-body text-on-surface-variant mb-6">
            Comparação entre as últimas 4 reuniões concluídas e as 4 reuniões anteriores.
          </p>
          <div className="space-y-1">
            {data.alerts.dropRecentMembers ? (
              data.alerts.dropRecentMembers.length > 0 ? (
                data.alerts.dropRecentMembers.map((m: any, index: number) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <SlideUp delay={index * 0.05} key={m.id}>
                      <MemberListItem
                        name={m.fullName}
                        subtitle={
                          <div className="flex flex-col gap-0.5 mt-0.5">
                            <span className="text-on-surface-variant font-medium text-sm">Participação anterior: {m.antesPresentes} de {m.antesSize} reuniões</span>
                            <span className="text-attention font-medium text-sm">Participação atual: {m.agoraPresentes} de {m.agoraSize} reuniões</span>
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
                    </SlideUp>
                  );
                })
              ) : (
                <div className="py-8">
                  <EmptyState icon="group" title="Nenhuma pessoa" description="Não há pessoas com este perfil de participação no momento." />
                </div>
              )
            ) : null}
          </div>
        </div>
      </AppBottomSheet>
      )}

      {/* 3. Sheet: Sem presença recente */}
      {isNoRecentSheetOpen && (
        <AppBottomSheet isOpen={isNoRecentSheetOpen} onClose={() => setIsNoRecentSheetOpen(false)} title="Sem presença recente">
        <div className="flex flex-col w-full">
          <p className="typography-body text-on-surface-variant mb-6">
            Pessoas sem registro de presença nas últimas 4 reuniões concluídas em que estavam na lista de frequência.
          </p>
          <div className="space-y-1">
            {data.alerts.noRecentPresenceMembers ? (
              data.alerts.noRecentPresenceMembers.length > 0 ? (
                data.alerts.noRecentPresenceMembers.map((m: any, index: number) => {
                  const firstName = m.fullName.split(' ')[0];
                  return (
                    <SlideUp delay={index * 0.05} key={m.id}>
                      <MemberListItem
                        name={m.fullName}
                        subtitle={
                          <div className="flex flex-col gap-0.5 mt-0.5">
                            <span className="text-attention font-medium text-sm">Sem presença há {m.consecutiveAbsences} reuniões</span>
                            <span className="text-on-surface-variant text-xs">{m.lastPresenceDate ? `Última participação: ${format(parseISO(m.lastPresenceDate), 'dd/MM/yyyy')}` : 'Nunca houve presença registrada'}</span>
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
                    </SlideUp>
                  );
                })
              ) : (
                <div className="py-8">
                  <EmptyState icon="group" title="Nenhuma pessoa" description="Não há pessoas com este perfil de participação no momento." />
                </div>
              )
            ) : null}
          </div>
        </div>
      </AppBottomSheet>
      )}

      {/* Bottom Sheet da Lista da Reunião */}
      {isListaSheetOpen && (
        <AppBottomSheet isOpen={isListaSheetOpen} onClose={() => setIsListaSheetOpen(false)} title="Membros Presentes">
        <div>
          <div className="space-y-1">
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
              const presentMembers = members.filter(m => presentIds.has(m.id)).sort((a,b) => a.fullName.localeCompare(b.fullName));
              
              if (presentMembers.length === 0) {
                return (
                  <div className="py-8">
                    <EmptyState 
                      icon="group_off" 
                      title="Nenhum presente" 
                      description="Nenhum membro nominal presente registrado nesta reunião." 
                    />
                  </div>
                );
              }
              
              return presentMembers.map((m, index) => {
                return (
                  <SlideUp delay={index * 0.05} key={m.id}>
                    <MemberListItem
                      name={m.fullName}
                      onClick={() => router.push(`/unidade/membros/${m.id}/historico`)}
                      actions={
                        <ContactActionButton phone={m.phone} />
                      }
                    />
                  </SlideUp>
                );
              });
            })()}
          </div>
        </div>
      </AppBottomSheet>
      )}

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

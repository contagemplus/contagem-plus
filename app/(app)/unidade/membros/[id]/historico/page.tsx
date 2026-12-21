"use client";

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import {
  format,
  parseISO,
  subMonths,
  isAfter,
  getYear,
  getMonth,
  startOfYear,
  differenceInCalendarWeeks,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

import { useAuth } from '@/components/auth-provider';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';
import { db } from '@/lib/storage';
import { AttendanceSession, Member } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  MaterialSymbol,
  StatusChip,
  Select,
  SlidingTabs,
  SubpageHeader,
} from '@/components/design-system';
import { SecondaryButton } from '@/components/design-system/buttons/SecondaryButton';
import { MemberSacramentalParticipationInfo } from '@/components/members/MemberSacramentalParticipationInfo';
import { MemberMissionaryHistoryCard } from '@/components/members/MemberMissionaryHistoryCard';
import { isCompleted, isNoMeeting } from '@/lib/analytics/core';
import { calculateMemberRecentSummary } from '@/lib/analytics/member-attendance';
import {
  getMemberAttendanceHistory,
  getMemberAttendanceTimeline,
  getMemberAttendanceSummary,
  getComprehensiveMemberAttendanceHistory,
  getComprehensiveMemberAttendanceTimeline,
  MemberUnitAttendanceHistoryItem,
  MemberUnitAttendanceTimelineItem,
  MemberUnitAttendanceSummary,
} from '@/lib/analytics/member-unit-attendance';
import { calculateMemberStatus } from '@/lib/analytics/member-status';
import {
  getMemberFullMissionaryHistory,
  PersonMissionaryHistory,
} from '@/lib/services/missionary-guided-service';

type Period = '3m' | '6m' | '1y' | 'all';

const PERIOD_OPTIONS: { id: Period; label: string }[] = [
  { id: '3m', label: 'Últimos 3 meses' },
  { id: '6m', label: 'Últimos 6 meses' },
  { id: '1y', label: 'Último ano' },
  { id: 'all', label: 'Todo o histórico' },
];

export default function HistoricoMembroPage() {
  const { user } = useAuth();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const queryUnitId = searchParams?.get('unitId');
  const returnUrl = searchParams?.get('returnUrl');

  const [member, setMember] = useState<Member | null>(null);
  const [timeline, setTimeline] = useState<MemberUnitAttendanceTimelineItem[]>([]);
  const [historyItems, setHistoryItems] = useState<MemberUnitAttendanceHistoryItem[]>([]);
  const [unitSummary, setUnitSummary] = useState<MemberUnitAttendanceSummary | null>(null);
  const [fullMissionaryHistory, setFullMissionaryHistory] = useState<PersonMissionaryHistory | null>(null);
  const [period, setPeriod] = useState<Period>('3m');
  const [visibleMonthsCount, setVisibleMonthsCount] = useState(6);

  useEffect(() => {
    if (params?.id) {
      const memberId = params.id as string;
      const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);
      const isStakeAreaUser = user?.role === 'estaca';
      const targetUnitId = isStakeAreaUser ? (queryUnitId || user?.unitId) : user?.unitId;
      const m = isStakeAreaUser
        ? ((targetUnitId ? db.getMemberForUnit(memberId, targetUnitId) : undefined) || db.getMember(memberId))
        : (targetUnitId ? db.getMemberForUnit(memberId, targetUnitId) : undefined);
      if (m) {
        const effectiveUnitId = targetUnitId || m.unitId;
        setMember(m);
        setTimeline(getComprehensiveMemberAttendanceTimeline(m));
        setHistoryItems(getComprehensiveMemberAttendanceHistory(m));
        if (effectiveUnitId) {
          setUnitSummary(getMemberAttendanceSummary(effectiveUnitId, m.id));
        }
        setFullMissionaryHistory(getMemberFullMissionaryHistory(m, effectiveUnitId));
      } else {
        const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);
        if (isMissionaryOnly) {
          const safeReturnUrl =
            returnUrl && returnUrl.startsWith('/unidade/membros/missao') ? returnUrl : undefined;
          router.replace(safeReturnUrl || '/unidade/membros/missao');
          return;
        }
        const isStakeUser = user?.role === 'estaca' || returnUrl?.includes('/estaca/');
        const fallback = isStakeUser ? '/estaca/sumo/coordenacao-missionaria/reuniao' : '/unidade/membros';
        router.replace(returnUrl || fallback);
      }
    }
  }, [user, params, queryUnitId, returnUrl, router]);

  // Compute stats and grouped lists
  const {
    metrics,
    groupedByMonth,
    unitSections,
    hasMultipleUnits,
    hasMoreMonths,
    totalMonthsCount,
    annualSummary,
    previousMonthSummary,
  } = useMemo(() => {
    if (!member) {
      return {
        metrics: null,
        groupedByMonth: [],
        unitSections: [],
        hasMultipleUnits: false,
        hasMoreMonths: false,
        totalMonthsCount: 0,
        annualSummary: null,
        previousMonthSummary: null,
      };
    }

    const now = new Date();
    const globalTimeline = timeline;

    // ----------------------------------------------------------------------
    // 1. Resumo do Ano Atual (Reuniões Sacramentais Elegíveis Realizadas)
    // ----------------------------------------------------------------------
    const currentYear = getYear(now);
    const startOfCurrentYear = startOfYear(now);
    const sundaysPassed = Math.max(1, differenceInCalendarWeeks(now, startOfCurrentYear) + 1);

    let annualEligibleCount = 0;
    let annualPresentCount = 0;

    globalTimeline.forEach((item) => {
      const sessionDate = parseISO(item.session.sessionDate);
      if (getYear(sessionDate) === currentYear && isCompleted(item.session)) {
        annualEligibleCount++;
        if (item.present) {
          annualPresentCount++;
        }
      }
    });

    const annualPercentage =
      annualEligibleCount > 0
        ? Math.round((annualPresentCount / annualEligibleCount) * 100)
        : null;

    const annualSummary = {
      year: currentYear,
      sundaysPassed,
      eligibleCount: annualEligibleCount,
      presentCount: annualPresentCount,
      percentage: annualPercentage,
    };

    // ----------------------------------------------------------------------
    // 2. Resumo do Mês Anterior Fechado
    // ----------------------------------------------------------------------
    const lastMonth = subMonths(now, 1);
    const lastMonthTargetMonth = getMonth(lastMonth);
    const lastMonthTargetYear = getYear(lastMonth);
    const rawMonthName = format(lastMonth, 'MMMM', { locale: ptBR });
    const capitalizedMonthName =
      rawMonthName.charAt(0).toUpperCase() + rawMonthName.slice(1);

    let previousMonthEligible = 0;
    let previousMonthPresent = 0;

    globalTimeline.forEach((item) => {
      const sessionDate = parseISO(item.session.sessionDate);
      if (
        getYear(sessionDate) === lastMonthTargetYear &&
        getMonth(sessionDate) === lastMonthTargetMonth &&
        isCompleted(item.session)
      ) {
        previousMonthEligible++;
        if (item.present) {
          previousMonthPresent++;
        }
      }
    });

    const previousMonthPercentage =
      previousMonthEligible > 0
        ? Math.round((previousMonthPresent / previousMonthEligible) * 100)
        : null;

    const previousMonthSummary = {
      monthName: capitalizedMonthName,
      eligibleCount: previousMonthEligible,
      presentCount: previousMonthPresent,
      percentage: previousMonthPercentage,
      hasAttendedAtLeastOnce: previousMonthPresent > 0,
    };

    // ----------------------------------------------------------------------
    // 3. Resumo Recente e Filtro do Período Selecionado
    // ----------------------------------------------------------------------
    const globalSummary = calculateMemberRecentSummary(globalTimeline);

    let cutoffDate: Date | null = null;
    if (period === '3m') cutoffDate = subMonths(now, 3);
    else if (period === '6m') cutoffDate = subMonths(now, 6);
    else if (period === '1y') cutoffDate = subMonths(now, 12);

    const filteredHistoryItems = historyItems.filter((item) => {
      if (!cutoffDate) return true;
      return isAfter(parseISO(item.date), cutoffDate);
    });

    const periodTimeline = globalTimeline.filter((item) => {
      if (!cutoffDate) return true;
      return isAfter(parseISO(item.session.sessionDate), cutoffDate);
    });

    const eligibleCount = periodTimeline.length;
    const presentCount = periodTimeline.filter((item) => item.present).length;
    const hasBase = eligibleCount > 0;
    const percentage = hasBase ? Math.round((presentCount / eligibleCount) * 100) : null;
    const percentageText = hasBase ? `${percentage}%` : 'Sem base';

    // ----------------------------------------------------------------------
    // 4. Agrupamento Mensal e por Unidade da Linha do Tempo
    // ----------------------------------------------------------------------
    interface MonthGroup {
      monthKey: string;
      label: string;
      validCount: number;
      presentCount: number;
      sessions: {
        session: AttendanceSession;
        present: boolean;
        isEligible: boolean;
        meetingName: string;
        isMainMeeting: boolean;
        groupId?: string;
        unitId?: string;
        unitName?: string;
      }[];
    }

    interface UnitHistorySection {
      unitId: string;
      unitName: string;
      isCurrent: boolean;
      validCount: number;
      presentCount: number;
      monthGroups: MonthGroup[];
    }

    const unitsMap = new Map<string, UnitHistorySection>();
    const groups: MonthGroup[] = [];

    filteredHistoryItems.forEach((item) => {
      const uId = item.unitId || member.unitId;
      const uName = item.unitName || db.getUnit(uId)?.name || 'Unidade';
      const isCurrent = uId === member.unitId;

      if (!unitsMap.has(uId)) {
        unitsMap.set(uId, {
          unitId: uId,
          unitName: uName,
          isCurrent,
          validCount: 0,
          presentCount: 0,
          monthGroups: [],
        });
      }
      const unitSec = unitsMap.get(uId)!;

      const s = item.session;
      const date = parseISO(s.sessionDate);
      const monthKey = format(date, 'yyyy-MM');
      const label = format(date, "MMMM 'de' yyyy", { locale: ptBR });

      let group = groups.find((g) => g.monthKey === monthKey);
      if (!group) {
        group = {
          monthKey,
          label: label.charAt(0).toUpperCase() + label.slice(1),
          validCount: 0,
          presentCount: 0,
          sessions: [],
        };
        groups.push(group);
      }

      let unitMonthGroup = unitSec.monthGroups.find((g) => g.monthKey === monthKey);
      if (!unitMonthGroup) {
        unitMonthGroup = {
          monthKey,
          label: label.charAt(0).toUpperCase() + label.slice(1),
          validCount: 0,
          presentCount: 0,
          sessions: [],
        };
        unitSec.monthGroups.push(unitMonthGroup);
      }

      const sessionItem = {
        session: s,
        present: item.present,
        isEligible: item.isEligible,
        meetingName: item.meetingName,
        isMainMeeting: item.isMainMeeting,
        groupId: item.groupId,
        unitId: uId,
        unitName: uName,
      };

      group.sessions.push(sessionItem);
      unitMonthGroup.sessions.push(sessionItem);

      if (item.isEligible && isCompleted(s)) {
        group.validCount++;
        unitSec.validCount++;
        unitMonthGroup.validCount++;
        if (item.present) {
          group.presentCount++;
          unitSec.presentCount++;
          unitMonthGroup.presentCount++;
        }
      }
    });

    // Ordenar grupos de meses decrescente (mais recente primeiro)
    groups.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    groups.forEach((g) => {
      g.sessions.sort((a, b) =>
        b.session.sessionDate.localeCompare(a.session.sessionDate)
      );
    });

    const unitSections = Array.from(unitsMap.values());
    unitSections.sort((a, b) => (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0));
    unitSections.forEach((sec) => {
      sec.monthGroups.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
      sec.monthGroups.forEach((mg) => {
        mg.sessions.sort((a, b) => b.session.sessionDate.localeCompare(a.session.sessionDate));
      });
    });

    const hasMultipleUnits = unitSections.length > 1;

    const totalMonthsCount = groups.length;
    let visibleGroups = groups;
    let more = false;

    if (period === 'all') {
      if (groups.length > visibleMonthsCount) {
        more = true;
        visibleGroups = groups.slice(0, visibleMonthsCount);
      }
    }

    return {
      metrics: {
        presentCount,
        eligibleCount,
        percentage,
        percentageText,
        hasBase,
        currentStreak: globalSummary.currentPresenceStreak,
        meetingsSinceLastPresence: globalSummary.meetingsSinceLastPresence,
        lastPresenceDate: globalSummary.lastPresenceDate,
      },
      groupedByMonth: visibleGroups,
      unitSections,
      hasMultipleUnits,
      hasMoreMonths: more,
      totalMonthsCount,
      annualSummary,
      previousMonthSummary,
    };
  }, [member, timeline, historyItems, period, visibleMonthsCount]);

  if (!member || !metrics) return null;

  const isNewMember = calculateMemberStatus(member) === 'novo_membro';
  const activeAssignedGroup = member?.assignedGroupId
    ? db.getActiveAssignedGroup(member)
    : undefined;

  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);
  const isStakeUser = user?.role === 'estaca';
  const hasStakeReturnUrl = Boolean(returnUrl && returnUrl.includes('/estaca/'));
  const isFromStake = isStakeUser || hasStakeReturnUrl;
  const safeMissionaryReturnUrl =
    returnUrl && returnUrl.startsWith('/unidade/membros/missao') ? returnUrl : undefined;

  const effectiveBackHref = isMissionaryOnly
    ? (safeMissionaryReturnUrl || '/unidade/membros/missao')
    : (isStakeUser && returnUrl && !returnUrl.includes('/estaca/'))
    ? '/estaca/sumo/coordenacao-missionaria/reuniao'
    : (returnUrl || (isFromStake ? '/estaca/sumo/coordenacao-missionaria/reuniao' : '/unidade/membros'));

  const backLabel = (isFromStake || isMissionaryOnly)
    ? 'Voltar para a coordenação missionária'
    : 'Voltar para a lista de membros';

  return (
    <div className="space-y-5 max-w-3xl mx-auto pb-16 px-3 sm:px-4">
      {/* 1. Navegação de Topo Padronizada */}
      <SubpageHeader
        title={member.fullName}
        subtitle="Histórico individual de frequência"
        backHref={effectiveBackHref}
        onBack={() => router.push(effectiveBackHref)}
        backLabel={backLabel}
        badge={
          <div className="flex items-center gap-1.5 flex-wrap">
            {activeAssignedGroup && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-container-high text-on-surface border border-outline-variant/60 shrink-0">
                <MaterialSymbol name="person" size={14} className="text-on-surface-variant" />
                <span>{activeAssignedGroup.name.replace(/^Grupo\s+/i, '')}</span>
              </span>
            )}
            {member.isFriendOfChurch && (
              <StatusChip label="Amigo da Igreja" variant="friend" icon="favorite" className="shrink-0 text-xs" />
            )}
            {isNewMember && (
              <StatusChip label="Novo Membro" variant="new-member" icon="star" className="shrink-0 text-xs" />
            )}
          </div>
        }
      />

      {/* 2 e 3. Resumo do Ano e Mês Anterior em Grade Harmoniosa */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Resumo do Ano */}
        <div className="bg-surface rounded-2xl border border-surface-container p-4.5 sm:p-5 shadow-xs flex flex-col justify-between space-y-2.5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-on-surface">
              <MaterialSymbol name="calendar_month" size={20} className="text-primary" />
              <span>Resumo de {annualSummary?.year}</span>
            </div>

            <p className="text-base text-on-surface leading-snug">
              Esteve presente em{' '}
              <strong className="font-extrabold text-on-surface">
                {annualSummary?.presentCount || 0}{' '}
                {annualSummary?.presentCount === 1 ? 'reunião sacramental' : 'reuniões sacramentais'}
              </strong>{' '}
              neste ano.
            </p>

            <p className="text-sm text-on-surface-variant font-medium">
              {annualSummary?.presentCount || 0} de {annualSummary?.eligibleCount || 0} reuniões elegíveis
            </p>
          </div>

          <div className="pt-2 border-t border-surface-container mt-2">
            <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
              {annualSummary?.sundaysPassed || 0} domingos transcorridos no ano.
            </span>
          </div>
        </div>

        {/* Mês Anterior */}
        <div className="bg-surface rounded-2xl border border-surface-container p-4.5 sm:p-5 shadow-xs flex flex-col justify-between space-y-2.5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-on-surface">
              <MaterialSymbol name="history" size={20} className="text-primary" />
              <span>Mês anterior ({previousMonthSummary?.monthName})</span>
            </div>

            <p className="text-base text-on-surface leading-snug">
              {previousMonthSummary && previousMonthSummary.hasAttendedAtLeastOnce ? (
                <>
                  Esteve presente em{' '}
                  <strong className="font-extrabold text-on-surface">
                    {previousMonthSummary.presentCount} de {previousMonthSummary.eligibleCount}{' '}
                    {previousMonthSummary.eligibleCount === 1 ? 'reunião' : 'reuniões'}
                  </strong>{' '}
                  no mês ({previousMonthSummary.percentage}%).
                </>
              ) : previousMonthSummary && previousMonthSummary.eligibleCount > 0 ? (
                'Não participou de reunião elegível no mês.'
              ) : (
                'Não houve reunião elegível no mês anterior.'
              )}
            </p>
          </div>

          <div className="pt-2 border-t border-surface-container mt-2">
            <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
              {previousMonthSummary && previousMonthSummary.eligibleCount > 0
                ? `${previousMonthSummary.eligibleCount} reuniões realizadas no período.`
                : 'Sem base para o mês.'}
            </span>
          </div>
        </div>
      </div>

      {fullMissionaryHistory && fullMissionaryHistory.totalItemsCount > 0 && (
        <MemberMissionaryHistoryCard
          personName={member.fullName}
          history={fullMissionaryHistory}
        />
      )}

      <div className="border-t border-surface-container pt-1" />

      {/* 4. Constância no Período */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-base sm:text-lg font-bold text-on-surface">
            Constância no período
          </h2>

          {/* Seletor de Período com Tabs Sliding (16-tabs-sliding) */}
          <SlidingTabs
            ariaLabel="Período de constância"
            activeId={period}
            onChange={(id) => {
              setPeriod(id as Period);
              setVisibleMonthsCount(6);
            }}
            items={PERIOD_OPTIONS.map((opt) => ({
              id: opt.id,
              label: opt.label,
            }))}
            className="w-full sm:w-auto overflow-x-auto no-scrollbar rounded-full bg-surface-container-low [&_.t-tabs-pill]:rounded-full [&_.t-tab]:rounded-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {/* Card Porcentagem */}
          <div className="bg-surface rounded-2xl border border-surface-container p-4.5 sm:p-5 shadow-xs">
            <div className="text-3xl sm:text-4xl font-black text-primary tracking-tight">
              {metrics.percentageText}
            </div>
            <div className="text-sm sm:text-base text-on-surface-variant font-medium mt-1.5 leading-snug">
              {metrics.presentCount} de {metrics.eligibleCount} reuniões elegíveis
            </div>
          </div>

          {/* Card Sequência Atual */}
          <div className="bg-surface rounded-2xl border border-surface-container p-4.5 sm:p-5 shadow-xs">
            <div className="text-lg sm:text-xl font-bold text-on-surface tracking-tight leading-snug">
              {metrics.currentStreak > 0
                ? `${metrics.currentStreak} ${metrics.currentStreak === 1 ? 'reunião seguida' : 'reuniões seguidas'}`
                : metrics.meetingsSinceLastPresence !== null && metrics.meetingsSinceLastPresence > 0
                ? `${metrics.meetingsSinceLastPresence} ${metrics.meetingsSinceLastPresence === 1 ? 'domingo sem presença' : 'domingos sem presença'}`
                : '0 reuniões seguidas'}
            </div>
            <div className="text-sm sm:text-base text-on-surface-variant font-medium mt-1.5 leading-snug">
              {metrics.meetingsSinceLastPresence !== null && metrics.meetingsSinceLastPresence > 0 && metrics.currentStreak === 0
                ? 'Ausências recentes'
                : 'Sequência atual'}
            </div>
          </div>
        </div>

        {/* Linha de auxílio / última presença */}
        <div className="flex items-center gap-2 text-sm sm:text-base text-on-surface-variant font-medium pt-1">
          {metrics.lastPresenceDate ? (
            <>
              <MaterialSymbol name="history" size={18} className="text-primary shrink-0" />
              <span>
                Última presença:{' '}
                <strong className="text-on-surface font-semibold">
                  {format(parseISO(metrics.lastPresenceDate), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </strong>
              </span>
            </>
          ) : (
            <>
              <MaterialSymbol name="radio_button_unchecked" size={17} className="text-primary shrink-0" />
              <span>Sem presença registrada na base disponível</span>
            </>
          )}
        </div>

        <MemberSacramentalParticipationInfo
          unitId={queryUnitId || user?.unitId || member.unitId}
          member={member}
          variant="inline"
        />
      </div>

      {/* 5. Lista de Linha do Tempo Mensal */}
      <div className="space-y-5 pt-3">
        {groupedByMonth.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-surface-container p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant mx-auto">
              <MaterialSymbol name="event_busy" size={28} />
            </div>
            <p className="text-base sm:text-lg font-bold text-on-surface">
              Nenhum registro encontrado no período selecionado.
            </p>
            <p className="text-sm text-on-surface-variant max-w-sm mx-auto">
              Tente selecionar um período mais abrangente como &quot;Último ano&quot; ou &quot;Todo o histórico&quot;.
            </p>
          </div>
        ) : hasMultipleUnits ? (
          unitSections.map((sec) => (
            <div key={sec.unitId} className="space-y-4 pt-4 first:pt-0">
              <div className="flex items-center justify-between pb-2 border-b border-surface-border">
                <div className="flex items-center gap-2">
                  <MaterialSymbol
                    name={sec.isCurrent ? "domain" : "history"}
                    size={22}
                    className="text-primary"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-base sm:text-lg font-bold text-on-surface">
                      {sec.unitName}
                    </span>
                    <span className={cn(
                      "text-xs px-2.5 py-0.5 rounded-full font-semibold",
                      sec.isCurrent
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "bg-surface-container-high text-on-surface-variant border border-surface-border"
                    )}>
                      {sec.isCurrent ? "Unidade atual" : "Unidade anterior"}
                    </span>
                  </div>
                </div>
                <span className="text-xs sm:text-sm font-semibold text-on-surface-variant">
                  {sec.presentCount}/{sec.validCount} reuniões
                </span>
              </div>

              {sec.monthGroups.map((group) => {
                const monthYearTitle = group.label.toUpperCase().replace(' DE ', ' ');

                return (
                  <div key={`${sec.unitId}_${group.monthKey}`} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-sm sm:text-base font-bold text-on-surface-variant tracking-wider">
                        {monthYearTitle}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-on-surface-variant">
                        {group.presentCount}/{group.validCount}
                      </span>
                    </div>

                    <div className="bg-surface rounded-2xl border border-surface-container overflow-hidden divide-y divide-surface-container shadow-xs">
                      {group.sessions.map((item) => {
                        const dateObj = parseISO(item.session.sessionDate);
                        const fullDateStr = format(dateObj, 'dd/MM/yyyy');

                        let iconNode = null;
                        let statusText = '';
                        let statusClass = 'text-on-surface-variant font-medium';

                        if (!isCompleted(item.session)) {
                          if (isNoMeeting(item.session)) {
                            iconNode = (
                              <div className="w-5 h-5 rounded-full bg-slate-400 text-white flex items-center justify-center shrink-0">
                                <MaterialSymbol name="remove" size={13} />
                              </div>
                            );
                            statusText = item.session.justificationReason
                              ? `Sem reunião: ${item.session.justificationReason}`
                              : 'Sem reunião';
                            statusClass = 'text-on-surface-variant font-medium';
                          } else {
                            iconNode = (
                              <div className="w-5 h-5 rounded-full bg-amber-400 text-white flex items-center justify-center shrink-0">
                                <MaterialSymbol name="priority_high" size={13} />
                              </div>
                            );
                            statusText = 'Frequência não registrada';
                            statusClass = 'text-amber-900 font-semibold';
                          }
                        } else if (!item.isEligible) {
                          iconNode = (
                            <div className="w-5 h-5 rounded-full bg-slate-300 text-slate-600 flex items-center justify-center shrink-0">
                              <MaterialSymbol name="remove" size={13} />
                            </div>
                          );
                          statusText = 'Não estava na lista de frequência';
                          statusClass = 'text-on-surface-variant font-medium';
                        } else if (item.present) {
                          iconNode = (
                            <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                              <MaterialSymbol name="check" size={13} />
                            </div>
                          );
                          statusText = 'Presente';
                          statusClass = 'font-bold text-emerald-800';
                        } else {
                          iconNode = (
                            <div className="w-5 h-5 rounded-full bg-rose-400 text-white flex items-center justify-center shrink-0">
                              <MaterialSymbol name="remove" size={13} />
                            </div>
                          );
                          statusText = 'Não participou';
                          statusClass = 'font-bold text-rose-800';
                        }

                        return (
                          <div
                            key={item.session.id}
                            className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center gap-3.5 text-base sm:text-lg hover:bg-surface-container-low/40 transition-colors"
                          >
                            {iconNode}

                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="font-bold text-on-surface">
                                {fullDateStr}
                              </span>
                              <span className="text-on-surface-variant font-medium">—</span>
                              <span className={statusClass}>
                                {statusText}
                              </span>
                              {item.groupId && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs sm:text-sm font-semibold bg-surface-container text-on-surface">
                                  {item.meetingName || 'Grupo'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        ) : (
          groupedByMonth.map((group) => {
            const monthYearTitle = group.label.toUpperCase().replace(' DE ', ' ');

            return (
              <div key={group.monthKey} className="space-y-2">
                {/* Cabeçalho do Mês: SETEMBRO 2026                 0/2 */}
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm sm:text-base font-bold text-on-surface-variant tracking-wider">
                    {monthYearTitle}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-on-surface-variant">
                    {group.presentCount}/{group.validCount}
                  </span>
                </div>

                {/* Linhas de Reuniões */}
                <div className="bg-surface rounded-2xl border border-surface-container overflow-hidden divide-y divide-surface-container shadow-xs">
                  {group.sessions.map((item) => {
                    const dateObj = parseISO(item.session.sessionDate);
                    const fullDateStr = format(dateObj, 'dd/MM/yyyy');

                    let iconNode = null;
                    let statusText = '';
                    let statusClass = 'text-on-surface-variant font-medium';

                    if (!isCompleted(item.session)) {
                      if (isNoMeeting(item.session)) {
                        iconNode = (
                          <div className="w-5 h-5 rounded-full bg-slate-400 text-white flex items-center justify-center shrink-0">
                            <MaterialSymbol name="remove" size={13} />
                          </div>
                        );
                        statusText = item.session.justificationReason
                          ? `Sem reunião: ${item.session.justificationReason}`
                          : 'Sem reunião';
                        statusClass = 'text-on-surface-variant font-medium';
                      } else {
                        iconNode = (
                          <div className="w-5 h-5 rounded-full bg-amber-400 text-white flex items-center justify-center shrink-0">
                            <MaterialSymbol name="priority_high" size={13} />
                          </div>
                        );
                        statusText = 'Frequência não registrada';
                        statusClass = 'text-amber-900 font-semibold';
                      }
                    } else if (!item.isEligible) {
                      iconNode = (
                        <div className="w-5 h-5 rounded-full bg-slate-300 text-slate-600 flex items-center justify-center shrink-0">
                          <MaterialSymbol name="remove" size={13} />
                        </div>
                      );
                      statusText = 'Não estava na lista de frequência';
                      statusClass = 'text-on-surface-variant font-medium';
                    } else if (item.present) {
                      iconNode = (
                        <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                          <MaterialSymbol name="check" size={13} />
                        </div>
                      );
                      statusText = 'Presente';
                      statusClass = 'font-bold text-emerald-800';
                    } else {
                      iconNode = (
                        <div className="w-5 h-5 rounded-full bg-rose-400 text-white flex items-center justify-center shrink-0">
                          <MaterialSymbol name="remove" size={13} />
                        </div>
                      );
                      statusText = 'Não participou';
                      statusClass = 'font-bold text-rose-800';
                    }

                    return (
                      <div
                        key={item.session.id}
                        className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center gap-3.5 text-base sm:text-lg hover:bg-surface-container-low/40 transition-colors"
                      >
                        {iconNode}

                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-bold text-on-surface">
                            {fullDateStr}
                          </span>
                          <span className="text-on-surface-variant font-medium">—</span>
                          <span className={statusClass}>
                            {statusText}
                          </span>
                          {item.groupId && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs sm:text-sm font-semibold bg-surface-container text-on-surface">
                              {item.meetingName || 'Grupo'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 6. Carregar Mais Meses (Modo 'all') */}
      {hasMoreMonths && (
        <div className="pt-2 text-center space-y-2">
          <SecondaryButton
            className="w-full text-primary font-semibold py-3.5 text-base"
            onClick={() => setVisibleMonthsCount((prev) => prev + 6)}
          >
            <div className="flex items-center justify-center gap-2">
              <MaterialSymbol name="expand_more" size={20} />
              <span>
                Ver registros anteriores (exibindo {groupedByMonth.length} de {totalMonthsCount} meses)
              </span>
            </div>
          </SecondaryButton>
        </div>
      )}
    </div>
  );
}

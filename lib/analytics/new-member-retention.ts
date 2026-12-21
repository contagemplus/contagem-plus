import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '@/lib/types';
import { isCompleted } from '@/lib/analytics/core';
import { calculateConsolidatedAttendanceForDate, ConsolidatedDateResult } from '@/lib/analytics/consolidated-attendance';
import { db } from '@/lib/storage';
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  getActivityMeetingsWindowForUnit,
  sanitizeActivityMeetingsWindow,
} from '@/lib/services/stake-system-settings';
import { addMonths, endOfMonth, format, parseISO, subMonths } from 'date-fns';
import { getEligibleIdsByDate } from './attendance-eligibility';
import { parseBaptismDateForCalculations } from './member-status';

export interface NewMemberRetentionPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface MemberMeetingHistoryItem {
  date: string;
  present: boolean;
  isBeforeBaptism: boolean;
  isEligiblePostBaptism: boolean;
  sessionId?: string;
  meetingName?: string;
}

export interface NewMemberAttendanceDetail {
  memberId: string;
  member: Member;
  fullName: string;
  baptismDate: string;
  cohort: string; // YYYY-MM
  cohortLabel: string; // Ex: "Mar/2026"
  cohortMonthName: string; // Ex: "Março de 2026"
  
  // Status de atividade
  isActive: boolean;
  /** Alias em português */
  ativo: boolean;

  // Métricas de frequência
  attendedMeetingsCount: number;
  eligibleMeetingsCount: number;
  observedEligibleMeetingsCount?: number;
  attendancePercentage: number | null;

  // Última presença registrada após o batismo
  lastPresenceDate: string | null;
  /** Alias em português */
  ultimaPresenca: string | null;
  lastPresence: {
    date: string;
    sessionId?: string;
    meetingName?: string;
  } | null;

  // Histórico detalhado reunião a reunião considerada
  history: MemberMeetingHistoryItem[];
}

export interface CohortFollowUp {
  offset: number;
  month: string;
  mature: boolean;
  observedMembers: number;
  attendees: number;
}

export interface MonthlyCohortSummary {
  cohort: string; // "2026-03"
  label: string;  // "Mar/2026"
  monthName: string; // "Março de 2026"
  year: number;
  month: number;
  
  totalBaptized: number;
  activeCount: number;
  inactiveCount: number;
  retentionRate: number; // 0 a 100 (%)
  
  memberIds: string[];
  members: NewMemberAttendanceDetail[];
  followUp?: CohortFollowUp[];
  extendedFollowUp?: CohortFollowUp[];

  // Aliases em português
  totalBatizados: number;
  ativos: number;
  inativos: number;
  percentualRetencao: number;
}

export interface ConsideredMeetingsInfo {
  count: number;
  dates: string[];
  sessions: AttendanceSession[];
}

export interface NewMemberRetentionResult {
  // Totalizadores principais
  totalBaptized: number;
  totalBatizados: number;

  activeCount: number;
  ativos: number;

  inactiveCount: number;
  inativos: number;

  retentionRate: number; // 0 a 100
  percentualRetencao: number;

  // Reuniões consideradas para o cálculo de atividade
  consideredMeetings: ConsideredMeetingsInfo;
  reunioesConsideradas: ConsideredMeetingsInfo;
  /** Quantidade configurada de domingos/reuniões sacramentais considerada (padrão: 12) */
  activityMeetingsWindow?: number;

  // Lista nominal completa de membros novos
  nominalList: NewMemberAttendanceDetail[];
  listaNominal: NewMemberAttendanceDetail[];

  // Última presença observada no grupo (mais recente entre todos ou null)
  lastPresenceDate: string | null;
  ultimaPresenca: string | null;

  // Coortes mensais (agrupamento por mês de batismo)
  monthlyCohorts: MonthlyCohortSummary[];
  coortesMensais: MonthlyCohortSummary[];

  // Período analisado
  period: NewMemberRetentionPeriod;
}

export interface CalculateNewMemberRetentionParams {
  unitId?: string;
  members: readonly Member[];
  sessions: readonly AttendanceSession[];
  records:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]);
  groups?: readonly UnitGroup[];
  period?: Partial<NewMemberRetentionPeriod>;
  referenceDate?: string | Date;
  /** Janela de reuniões sacramentais recentes consideradas (padrão: 12) */
  activityMeetingsWindow?: number;
}

export interface GetUnitNewMemberRetentionOptions {
  period?: Partial<NewMemberRetentionPeriod>;
  referenceDate?: string | Date;
  activityMeetingsWindow?: number;
  membersOverride?: Member[];
  sessionsOverride?: AttendanceSession[];
  groupsOverride?: UnitGroup[];
}

const MONTH_NAMES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const MONTH_SHORT_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

/**
 * Extrai a data de batismo normalizada em formato YYYY-MM-DD.
 */
export function getMemberBaptismDate(member: Member): string | null {
  const rawDate = member.baptismDate || member.friendInfo?.baptismDate;
  if (!rawDate || typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  const parsed = parseBaptismDateForCalculations(trimmed);
  if (parsed) {
    return format(parsed, 'yyyy-MM-dd');
  }
  return trimmed.length >= 10 ? trimmed.substring(0, 10) : trimmed;
}

/**
 * Formata um código de coorte YYYY-MM para rótulos legíveis.
 */
export function formatCohortLabels(cohortKey: string): { label: string; monthName: string; year: number; month: number } {
  const [yearStr, monthStr] = cohortKey.split('-');
  const year = parseInt(yearStr, 10) || 0;
  const month = parseInt(monthStr, 10) || 1;
  const shortName = MONTH_SHORT_PT[month - 1] || monthStr;
  const fullName = MONTH_NAMES_PT[month - 1] || monthStr;

  return {
    year,
    month,
    label: `${shortName}/${year}`,
    monthName: `${fullName} de ${year}`,
  };
}

/**
 * Calcula o período padrão dos últimos 12 meses móveis.
 */
export function resolveRetentionPeriod(
  period?: Partial<NewMemberRetentionPeriod>,
  referenceDate?: string | Date,
  sessions: readonly AttendanceSession[] = []
): NewMemberRetentionPeriod {
  let endDate: string;

  if (period?.endDate) {
    endDate = period.endDate;
  } else if (referenceDate) {
    const refDateObj = typeof referenceDate === 'string' ? parseISO(referenceDate) : referenceDate;
    endDate = format(refDateObj, 'yyyy-MM-dd');
  } else if (sessions.length > 0) {
    const sessionDates = sessions
      .map((s) => s.sessionDate)
      .filter(Boolean)
      .sort();
    const latestDate = sessionDates[sessionDates.length - 1];
    const today = format(new Date(), 'yyyy-MM-dd');
    endDate = latestDate && latestDate > today ? latestDate : today;
  } else {
    endDate = format(new Date(), 'yyyy-MM-dd');
  }

  let startDate: string;
  if (period?.startDate) {
    startDate = period.startDate;
  } else {
    const endObj = parseISO(endDate);
    startDate = format(subMonths(endObj, 12), 'yyyy-MM-dd');
  }

  return { startDate, endDate };
}

/**
 * Calcula a retenção de membros novos para um conjunto de dados.
 * Fonte única de cálculo com regras canônicas:
 * 1. Membros com baptismDate dentro do período analisado (últimos 12 meses móveis por padrão).
 * 2. Avalia atividade usando reuniões sacramentais concluídas (isCompleted).
 * 3. Critério: ativo se possui pelo menos 1 presença nas últimas 12 reuniões sacramentais.
 * 4. Presenças anteriores ao batismo não contam.
 * 5. Reutiliza a consolidação existente de frequência dominical.
 */
export function calculateNewMemberRetention(
  params: CalculateNewMemberRetentionParams
): NewMemberRetentionResult {
  const {
    unitId = '',
    members,
    sessions,
    records,
    groups = [],
    activityMeetingsWindow,
  } = params;

  const resolvedActivityWindow =
    activityMeetingsWindow !== undefined
      ? sanitizeActivityMeetingsWindow(activityMeetingsWindow)
      : unitId
      ? getActivityMeetingsWindowForUnit(unitId)
      : DEFAULT_ACTIVITY_MEETINGS_WINDOW;

  const period = resolveRetentionPeriod(params.period, params.referenceDate, sessions);

  const getRecords =
    typeof records === 'function'
      ? records
      : (sessionId: string) =>
          (records as AttendanceRecord[]).filter((r) => r.sessionId === sessionId);

  // 1. Filtrar membros com baptismDate dentro do período analisado
  const baptizedMembers = members.filter((member) => {
    if (unitId && member.unitId && member.unitId !== unitId) {
      return false;
    }
    const baptismDate = getMemberBaptismDate(member);
    if (!baptismDate) return false;
    return baptismDate >= period.startDate && baptismDate <= period.endDate;
  });

  // 2. Coletar reuniões sacramentais concluídas
  // Reuniões sacramentais concluídas: isCompleted(session) é true
  // Agrupar por data dominical única (sessionDate)
  const completedSacramentalSessions = sessions.filter(isCompleted);

  const sessionsByDate = new Map<string, AttendanceSession[]>();
  completedSacramentalSessions.forEach((session) => {
    if (!session.sessionDate) return;
    const current = sessionsByDate.get(session.sessionDate) || [];
    current.push(session);
    sessionsByDate.set(session.sessionDate, current);
  });

  // Todas as datas com reunião sacramental concluída até a data final do período
  const allCompletedSacramentalDates = Array.from(sessionsByDate.keys())
    .filter((date) => date <= period.endDate)
    .sort();

  // As últimas N (padrão 12 ou configurado na Estaca) reuniões sacramentais concluídas
  const consideredDates = allCompletedSacramentalDates.slice(-resolvedActivityWindow);

  const consideredSessions = consideredDates.flatMap(
    (d) => sessionsByDate.get(d) || []
  );

  const consideredMeetings: ConsideredMeetingsInfo = {
    count: consideredDates.length,
    dates: consideredDates,
    sessions: consideredSessions,
  };

  // 3. Cache de consolidação dominical de frequência para todas as datas sacramentais avaliadas
  const consolidatedCache = new Map<string, ConsolidatedDateResult>();

  function getConsolidated(date: string): ConsolidatedDateResult {
    let res = consolidatedCache.get(date);
    if (!res) {
      res = calculateConsolidatedAttendanceForDate({
        date,
        unitId,
        sessions,
        records: getRecords,
        members,
        groups,
      });
      consolidatedCache.set(date, res);
    }
    return res;
  }

  // Pré-aquecer consolidação para as datas consideradas
  const observedEligibleByDate = getEligibleIdsByDate(consideredDates.map(getConsolidated), getRecords, members);

  // Mapa de grupos para nome da reunião
  const groupById = new Map(groups.map((g) => [g.id, g]));

  // 4. Avaliar cada membro batizado
  const nominalList: NewMemberAttendanceDetail[] = baptizedMembers.map((member) => {
    const baptismDate = getMemberBaptismDate(member)!;
    const cohort = baptismDate.substring(0, 7);
    const { label, monthName } = formatCohortLabels(cohort);

    const history: MemberMeetingHistoryItem[] = [];
    let attendedMeetingsCount = 0;
    let eligibleMeetingsCount = 0;
    let observedEligibleMeetingsCount = 0;

    consideredDates.forEach((date) => {
      const isBeforeBaptism = date < baptismDate;
      const isEligiblePostBaptism = !isBeforeBaptism;
      const consolidated = getConsolidated(date);
      const memberPresence = consolidated.members[member.id];
      const rawPresent = Boolean(memberPresence?.present);

      // Presenças anteriores ao batismo NÃO contam
      const present = isBeforeBaptism ? false : rawPresent;

      if (isEligiblePostBaptism) {
        eligibleMeetingsCount += 1;
        if (observedEligibleByDate.get(date)?.has(member.id)) observedEligibleMeetingsCount += 1;
        if (present) {
          attendedMeetingsCount += 1;
        }
      }

      const selectedSessionId = memberPresence?.selectedSessionId;
      const selectedGroupId = memberPresence?.selectedGroupId;
      const meetingName = selectedGroupId
        ? groupById.get(selectedGroupId)?.name || 'Grupo vinculado'
        : 'Reunião principal';

      history.push({
        date,
        present,
        isBeforeBaptism,
        isEligiblePostBaptism,
        sessionId: selectedSessionId,
        meetingName,
      });
    });

    // Critério: ativo se possui pelo menos 1 presença nas últimas reuniões sacramentais consideradas
    const isActive = attendedMeetingsCount >= 1;

    // Localizar a última presença do membro após o batismo
    // Busca em todas as datas de reuniões sacramentais pós-batismo (da mais recente para a mais antiga)
    const postBaptismSacramentalDates = allCompletedSacramentalDates
      .filter((d) => d >= baptismDate)
      .reverse();

    let lastPresenceDate: string | null = null;
    let lastPresence: { date: string; sessionId?: string; meetingName?: string } | null = null;

    for (const date of postBaptismSacramentalDates) {
      const consolidated = getConsolidated(date);
      const memberPresence = consolidated.members[member.id];
      if (memberPresence?.present) {
        lastPresenceDate = date;
        const selectedGroupId = memberPresence.selectedGroupId;
        lastPresence = {
          date,
          sessionId: memberPresence.selectedSessionId,
          meetingName: selectedGroupId
            ? groupById.get(selectedGroupId)?.name || 'Grupo vinculado'
            : 'Reunião principal',
        };
        break;
      }
    }

    const attendancePercentage =
      eligibleMeetingsCount > 0
        ? Math.round((attendedMeetingsCount / eligibleMeetingsCount) * 100)
        : null;

    return {
      memberId: member.id,
      member,
      fullName: member.fullName,
      baptismDate,
      cohort,
      cohortLabel: label,
      cohortMonthName: monthName,
      isActive,
      ativo: isActive,
      attendedMeetingsCount,
      eligibleMeetingsCount,
      observedEligibleMeetingsCount,
      attendancePercentage,
      lastPresenceDate,
      ultimaPresenca: lastPresenceDate,
      lastPresence,
      history,
    };
  });

  // Ordenar lista nominal: batismo mais recente primeiro, depois nome
  nominalList.sort((a, b) => {
    const diff = b.baptismDate.localeCompare(a.baptismDate);
    if (diff !== 0) return diff;
    return a.fullName.localeCompare(b.fullName);
  });

  // 5. Totalizadores gerais
  const totalBaptized = nominalList.length;
  const activeCount = nominalList.filter((m) => m.isActive).length;
  const inactiveCount = totalBaptized - activeCount;
  const retentionRate =
    totalBaptized > 0 ? Math.round((activeCount / totalBaptized) * 100) : 0;

  // Última presença geral do grupo de novos membros
  let lastPresenceDate: string | null = null;
  nominalList.forEach((m) => {
    if (m.lastPresenceDate) {
      if (!lastPresenceDate || m.lastPresenceDate > lastPresenceDate) {
        lastPresenceDate = m.lastPresenceDate;
      }
    }
  });

  // 6. Coortes mensais
  const cohortMap = new Map<string, NewMemberAttendanceDetail[]>();
  nominalList.forEach((m) => {
    const list = cohortMap.get(m.cohort) || [];
    list.push(m);
    cohortMap.set(m.cohort, list);
  });

  const today = format(new Date(), 'yyyy-MM-dd');
  const observationEnd = period.endDate < today ? period.endDate : today;
  const datesByMonth = new Map<string, string[]>();
  const observationByMonth = new Map<string, { eligible: Set<string>; present: Set<string> }>();
  for (const date of allCompletedSacramentalDates) {
    const month = date.slice(0, 7);
    const dates = datesByMonth.get(month) ?? [];
    dates.push(date);
    datesByMonth.set(month, dates);
  }

  function observeMonth(month: string) {
    const cached = observationByMonth.get(month);
    if (cached) return cached;

    const results = (datesByMonth.get(month) ?? []).map(getConsolidated);
    const eligibleByDate = getEligibleIdsByDate(results, getRecords, members);
    const observation = {
      eligible: new Set([...eligibleByDate.values()].flatMap(ids => [...ids])),
      present: new Set(results.flatMap(result => result.uniquePresentMemberIds)),
    };
    observationByMonth.set(month, observation);
    return observation;
  }

  const sortedCohortKeys = Array.from(cohortMap.keys()).sort(); // cronológico crescente

  const monthlyCohorts: MonthlyCohortSummary[] = sortedCohortKeys.map((cohortKey) => {
    const cohortMembers = cohortMap.get(cohortKey) || [];
    const { label, monthName, year, month } = formatCohortLabels(cohortKey);
    const cTotal = cohortMembers.length;
    const cActive = cohortMembers.filter((m) => m.isActive).length;
    const cInactive = cTotal - cActive;
    const cRate = cTotal > 0 ? Math.round((cActive / cTotal) * 100) : 0;

    const buildFollowUp = (offsets: number[]): CohortFollowUp[] =>
      offsets.map((offset) => {
        const followUpDate = addMonths(parseISO(cohortKey + '-01'), offset);
        const followMonth = format(followUpDate, 'yyyy-MM');
        const mature = format(endOfMonth(followUpDate), 'yyyy-MM-dd') <= observationEnd;
        const observation = mature ? observeMonth(followMonth) : null;
        return {
          offset,
          month: followMonth,
          mature,
          observedMembers: observation ? cohortMembers.filter(member => observation.eligible.has(member.memberId)).length : 0,
          attendees: observation ? cohortMembers.filter(member => observation.present.has(member.memberId)).length : 0,
        };
      });

    return {
      cohort: cohortKey,
      label,
      monthName,
      year,
      month,
      totalBaptized: cTotal,
      activeCount: cActive,
      inactiveCount: cInactive,
      retentionRate: cRate,
      memberIds: cohortMembers.map((m) => m.memberId),
      members: cohortMembers,
      followUp: buildFollowUp([1, 2, 3]),
      extendedFollowUp: buildFollowUp([1, 2, 3, 6]),

      totalBatizados: cTotal,
      ativos: cActive,
      inativos: cInactive,
      percentualRetencao: cRate,
    };
  });

  return {
    totalBaptized,
    totalBatizados: totalBaptized,

    activeCount,
    ativos: activeCount,

    inactiveCount,
    inativos: inactiveCount,

    retentionRate,
    percentualRetencao: retentionRate,

    consideredMeetings,
    reunioesConsideradas: consideredMeetings,
    activityMeetingsWindow: resolvedActivityWindow,

    nominalList,
    listaNominal: nominalList,

    lastPresenceDate,
    ultimaPresenca: lastPresenceDate,

    monthlyCohorts,
    coortesMensais: monthlyCohorts,

    period,
  };
}

/**
 * Consulta a retenção de membros novos utilizando diretamente o armazenamento local da unidade.
 * Independente dos filtros de tela de Dados.
 */
export function getUnitNewMemberRetention(
  unitId: string,
  options: GetUnitNewMemberRetentionOptions = {}
): NewMemberRetentionResult {
  const members = options.membersOverride || db.getMembers(unitId);
  const sessions = options.sessionsOverride || db.getAllSessionsForUnit(unitId);
  const groups = options.groupsOverride || db.getGroupsForUnit(unitId, true);

  const recordsBySession = new Map<string, AttendanceRecord[]>();
  const getRecordsForSession = (sessionId: string) => {
    if (!recordsBySession.has(sessionId)) {
      recordsBySession.set(sessionId, db.getRecordsForSession(sessionId));
    }
    return recordsBySession.get(sessionId)!;
  };

  return calculateNewMemberRetention({
    unitId,
    members,
    sessions,
    records: getRecordsForSession,
    groups,
    period: options.period,
    referenceDate: options.referenceDate,
    activityMeetingsWindow:
      options.activityMeetingsWindow ?? getActivityMeetingsWindowForUnit(unitId),
  });
}

/**
 * Estrutura preparada para a futura visão de Retenção da Estaca.
 * Agrupa os indicadores de retenção de membros novos por unidade.
 */
export interface StakeUnitRetentionSummary {
  /** Identificador da unidade */
  unitId: string;
  /** Nome da unidade (Ala ou Ramo) */
  unitName: string;
  /** Total de membros novos batizados no período */
  baptized: number;
  /** Alias em português */
  batizados: number;
  /** Membros novos que atendem ao critério de retenção ativa */
  active: number;
  /** Alias em português */
  ativos: number;
  /** Membros novos sem presença recente nas reuniões analisadas */
  inactive: number;
  /** Alias em português */
  inativos: number;
  /** Taxa percentual de retenção (0 a 100) */
  retentionRate: number;
  /** Alias em português */
  retencao: number;
}

export interface StakeRetentionOverview {
  periodLabel: string;
  totalBaptized: number;
  totalActive: number;
  totalInactive: number;
  overallRetentionRate: number;
  units: StakeUnitRetentionSummary[];
}

/**
 * Transforma o resultado de retenção de uma unidade na estrutura padrão para a futura visão da Estaca.
 */
export function formatStakeUnitRetentionSummary(
  unitId: string,
  unitName: string,
  retention: NewMemberRetentionResult
): StakeUnitRetentionSummary {
  return {
    unitId,
    unitName,
    baptized: retention.totalBaptized,
    batizados: retention.totalBaptized,
    active: retention.activeCount,
    ativos: retention.activeCount,
    inactive: retention.inactiveCount,
    inativos: retention.inactiveCount,
    retentionRate: retention.retentionRate,
    retencao: retention.retentionRate,
  };
}

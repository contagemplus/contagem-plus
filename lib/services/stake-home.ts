import { startOfDay, previousSunday, isSunday, subDays, format, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { db } from '../storage';
import type { AttendanceSession, Member, MissionaryCoordination, Unit, UnitMeeting, UnitType, User } from '../types';
import { detectPlatform, normalizeExternalUrl } from '../utils/platform-detector';
import { getLeadershipPositionTitle, shouldDisplayLeadershipPosition } from '../utils/unit-labels';
import { isCompleted, isNoMeeting } from '../analytics/core';
import { parseLocalDate } from '../utils/local-date';
import { calculateAge, parseMemberBirthData } from '../utils';
import { getStakeAnalytics } from '../analytics/stake-metrics';
import { ensureDefaultLeaderAccounts } from './account-management';
import { getStakeCouncilMeetingOverview } from './stake-council';
import { formatRelativeDays } from './stake-sumo-home';
import { getPendingSundaysForUnit } from './retroactive-attendance';
import { getMissionaryCoordinationMonthlyDashboard } from './stake-mission-coordination';
import { getStakeConferenceOverview } from './stake-conferences';
import { getUnitConferenceDetails } from './unit-conferences';
import { getMonthSpeakingSchedule } from './stake-schedules';

export type UnitAttendanceLaunchStatus = 'lancado' | 'pendente';

export interface StakeUnitFrequencyStatus {
  unitId: string;
  unitName: string;
  status: UnitAttendanceLaunchStatus;
  sessionDate: string;
  hasSacrament: boolean;
  totalParticipation: number;
  previousTotalParticipation?: number;
  delta?: number | null;
}

export interface StakeParticipationSummary {
  targetSundayDate: string;
  targetSundayDisplay: string;
  previousSundayDate: string;
  previousSundayDisplay: string;
  currentTotal: number;
  previousTotal: number;
  difference: number;
  differenceText: string;
  trend: 'up' | 'down' | 'neutral';
  membersCount?: number;
  visitorsCount?: number;
  onlineCount?: number;
  numericOnlyCount?: number;
  isStakeConference?: boolean;
  isPartialComparison?: boolean;
  sameBasePreviousTotal?: number;
  sameBaseDifference?: number;
  sameBaseDifferenceText?: string;
  sameBaseTrend?: 'up' | 'down' | 'neutral';
  recentSundays?: Array<{
    date: string;
    shortLabel: string;
    total: number;
    isStakeConference?: boolean;
    hasData?: boolean;
  }>;
}

export interface StakeFutureModulePlaceholder {
  id: string;
  title: string;
  description: string;
  icon: string;
  statusText: string;
  href?: string;
}

export interface StakeHomeSummary {
  stakeId: string;
  stakeName: string;
  targetSundayDate: string;
  targetSundayDisplay: string;
  units: StakeUnitFrequencyStatus[];
  launchedUnitsCount: number;
  totalUnitsCount: number;
  participation: StakeParticipationSummary;
  futureModules: StakeFutureModulePlaceholder[];
}

export type StakeHomeStore = Pick<
  typeof db,
  | 'getStake'
  | 'getUnit'
  | 'getUnitsByStake'
  | 'getUnitProfile'
  | 'getGroup'
  | 'getGroupsForUnit'
  | 'getAllSessionsForUnit'
  | 'getConsolidatedAttendanceForDate'
>;

export interface StakeUnitLeadershipSummary {
  leaderTitle: string;
  leaderName: string;
  counselors: Array<{ title: string; name: string }>;
}

export interface StakeUnitDetailInfo {
  id: string;
  name: string;
  type: 'ala' | 'ramo';
  typeLabel: string;
  address: string;
  sacramentTime: string;
  onlineUrl?: string;
  leadership: StakeUnitLeadershipSummary | null;
}

export interface StakeUnitLatestAttendance {
  date: string;
  dateDisplay: string;
  status: 'lancado' | 'nao_houve_reuniao';
  statusLabel: string;
  consolidatedPresentCount: number;
  visitorsCount: number;
  onlineCount: number;
  totalParticipation: number;
}

export interface StakeUnitHistoryItem {
  date: string;
  dateDisplay: string;
  status: 'lancado' | 'nao_houve_reuniao';
  statusLabel: string;
  participation: number;
  consolidatedPresentCount: number;
  visitorsCount: number;
  onlineCount: number;
}

export interface StakeUnitGroupItem {
  id: string;
  name: string;
  dayOfWeek: string;
  time: string;
  location: string;
  onlineUrl?: string;
  status: 'active' | 'inactive';
}

export interface StakeUnitFutureAction {
  id: string;
  title: string;
  description: string;
  icon: string;
  statusText: string;
}

export interface StakeUnitAttendanceOverview {
  unit: StakeUnitDetailInfo;
  latestAttendance: StakeUnitLatestAttendance | null;
  history: StakeUnitHistoryItem[];
  groups: StakeUnitGroupItem[];
  futureActions: StakeUnitFutureAction[];
}

export const UNIT_FUTURE_ACTIONS_PREPARATION: StakeUnitFutureAction[] = [
  {
    id: 'historico_completo',
    title: 'Histórico completo',
    description: 'Visualização abrangente de todos os domingos e trimestres anteriores da unidade.',
    icon: 'history',
    statusText: 'Em breve',
  },
  {
    id: 'relatorios',
    title: 'Relatórios',
    description: 'Relatórios analíticos consolidados para acompanhamento da liderança da Estaca.',
    icon: 'description',
    statusText: 'Em breve',
  },
  {
    id: 'indicadores',
    title: 'Indicadores',
    description: 'Tendências de participação sacramental, retenção e integração de membros.',
    icon: 'monitoring',
    statusText: 'Em breve',
  },
];

function formatUnitAddress(profile?: import('../types').UnitProfile): string {
  if (!profile?.location) return 'Endereço não informado';
  const loc = profile.location;
  if (loc.street) {
    const parts = [
      `${loc.street}${loc.number ? `, ${loc.number}` : ''}`,
      loc.neighborhood,
      loc.city,
      loc.state,
    ].filter(Boolean);
    return parts.join(' - ');
  }
  if (loc.addressLine1) {
    return [loc.addressLine1, loc.addressLine2].filter(Boolean).join(' - ');
  }
  return 'Endereço não informado';
}

function formatUnitSacramentTime(profile?: import('../types').UnitProfile): string {
  if (!profile?.sacramentMeeting?.time) return 'Horário não informado';
  const day = profile.sacramentMeeting.dayOfWeek || 'Domingo';
  return `${day}s às ${profile.sacramentMeeting.time}`;
}

function formatUnitLeadership(profile?: import('../types').UnitProfile): StakeUnitLeadershipSummary | null {
  if (!profile?.leadership || profile.leadership.length === 0) return null;

  const primaryGroup = profile.leadership.find(g =>
    g.groupName.toLowerCase().includes('bispado') ||
    g.groupName.toLowerCase().includes('presidência') ||
    g.groupName.toLowerCase().includes('presidencia')
  ) || profile.leadership[0];

  if (!primaryGroup || !primaryGroup.positions || primaryGroup.positions.length === 0) {
    return null;
  }

  const leaderPos = primaryGroup.positions.find(p =>
    p.title.toLowerCase().includes('bispo') ||
    p.title.toLowerCase().includes('presidente do ramo') ||
    p.title.toLowerCase() === 'presidente'
  ) || primaryGroup.positions[0];

  const leaderTitle = leaderPos?.title || 'Líder';
  const leaderName = leaderPos?.isOpen ? 'Chamado em Aberto' : (leaderPos?.name || 'Não informado');

  const counselorPositions = primaryGroup.positions.filter(p =>
    p !== leaderPos && (
      p.title.toLowerCase().includes('conselheiro') ||
      p.title.toLowerCase().includes('primeiro') ||
      p.title.toLowerCase().includes('segundo')
    )
  );

  const counselors = counselorPositions.map(p => ({
    title: p.title,
    name: p.isOpen ? 'Chamado em Aberto' : (p.name || 'Não informado'),
  }));

  return {
    leaderTitle,
    leaderName,
    counselors,
  };
}

/**
 * Converte data ISO (AAAA-MM-DD) para exibição institucional (DD/MM/AAAA).
 */
export function formatSundayDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.trim().split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

/**
 * Determina a data do último domingo relativo à data de referência.
 * Se a referência for um domingo, considera o próprio dia.
 * Caso contrário, busca o domingo anterior mais recente.
 */
export function resolveTargetSunday(referenceDate: Date | string = new Date()): {
  targetSunday: Date;
  targetSundayStr: string;
  previousSunday: Date;
  previousSundayStr: string;
} {
  const refDate = typeof referenceDate === 'string'
    ? parseLocalDate(referenceDate)
    : referenceDate;

  const targetSunday = isSunday(refDate)
    ? startOfDay(refDate)
    : previousSunday(startOfDay(refDate));

  const targetSundayStr = format(targetSunday, 'yyyy-MM-dd');

  const prevSunday = subDays(targetSunday, 7);
  const previousSundayStr = format(prevSunday, 'yyyy-MM-dd');

  return {
    targetSunday,
    targetSundayStr,
    previousSunday: prevSunday,
    previousSundayStr,
  };
}

/**
 * Avalia se a frequência da reunião principal de uma unidade foi lançada no domingo informado.
 * Uma sessão é considerada lançada quando foi registrada e concluída, ou quando
 * foi formalmente indicada a ausência de reunião sacramental (ex: Conferência de Estaca).
 */
export function evaluateUnitSessionLaunchStatus(
  sessions: readonly AttendanceSession[],
  unitId: string,
  targetDateStr: string
): { status: UnitAttendanceLaunchStatus; hasSacrament: boolean } {
  const targetSessions = sessions.filter(
    s => s.unitId === unitId && s.sessionDate === targetDateStr
  );

  // Reunião sacramental principal (sem groupId associado)
  const mainSession = targetSessions.find(s => !s.groupId || s.groupId === '');
  const activeSession = mainSession || targetSessions[0];

  if (!activeSession) {
    return { status: 'pendente', hasSacrament: true };
  }

  if (activeSession.status === 'not_recorded') {
    return { status: 'pendente', hasSacrament: !isNoMeeting(activeSession) };
  }

  const isRecorded =
    isCompleted(activeSession) ||
    isNoMeeting(activeSession) ||
    (!activeSession.status && activeSession.createdAt !== undefined);
  return {
    status: isRecorded ? 'lancado' : 'pendente',
    hasSacrament: !isNoMeeting(activeSession),
  };
}

export interface StakeParticipationBreakdown {
  total: number;
  members: number;
  visitors: number;
  online: number;
  numericOnly: number;
  isStakeConference: boolean;
}

/**
 * Consolida a participação e sua composição (Membros únicos, Visitantes e Transmissão)
 * para todas as unidades informadas em uma data específica.
 */
export function calculateStakeParticipationBreakdownForDate(
  units: readonly Unit[],
  dateStr: string,
  store: StakeHomeStore = db
): StakeParticipationBreakdown {
  const uniqueMemberIds = new Set<string>();
  let totalVisitors = 0;
  let totalOnline = 0;
  let totalNumericOnly = 0;
  let isStakeConference = false;

  for (const unit of units) {
    const result = store.getConsolidatedAttendanceForDate(unit.id, dateStr);
    if (!result) continue;

    if (Array.isArray(result.uniquePresentMemberIds)) {
      for (const memberId of result.uniquePresentMemberIds) {
        uniqueMemberIds.add(memberId);
      }
    }

    const nominalCount = Array.isArray(result.uniquePresentMemberIds)
      ? result.uniquePresentMemberIds.length
      : result.totalNominalPresent || 0;
    const unitNumericOnly =
      typeof result.numericOnlyTotal === 'number'
        ? result.numericOnlyTotal
        : Math.max(
            0,
            (result.totalPhysicalPresent || 0) -
              nominalCount -
              (result.totalVisitors || 0)
          );
    totalNumericOnly += unitNumericOnly;
    if (result.isStakeConference) {
      isStakeConference = true;
    }

    totalVisitors += result.totalVisitors || 0;
    totalOnline += result.totalOnline || 0;
  }

  const members = uniqueMemberIds.size;
  return {
    total: members + totalNumericOnly + totalVisitors + totalOnline,
    members,
    visitors: totalVisitors,
    online: totalOnline,
    numericOnly: totalNumericOnly,
    isStakeConference,
  };
}

/**
 * Consolida a participação total de todas as unidades da Estaca para um domingo específico.
 * Utiliza o cálculo consolidado por unidade e deduplica nominalmente qualquer membro
 * através de um Set de IDs únicos, prevenindo estritamente contagens duplicadas.
 */
export function calculateStakeTotalParticipationForDate(
  units: readonly Unit[],
  dateStr: string,
  store: StakeHomeStore = db
): number {
  return calculateStakeParticipationBreakdownForDate(units, dateStr, store).total;
}

const FUTURE_MODULES_PREPARATION: StakeFutureModulePlaceholder[] = [
  {
    id: 'unidades',
    title: 'Unidades',
    description: 'Consulte informações das alas e ramos da Estaca.',
    icon: 'apartment',
    statusText: 'Acessar',
    href: '/estaca/unidades',
  },
  {
    id: 'conselho',
    title: 'Conselho',
    description: 'Acesse reuniões, conferências e informações do Conselho da Estaca.',
    icon: 'groups',
    statusText: 'Acessar',
    href: '/estaca/sumo',
  },
  {
    id: 'gestao',
    title: 'Gestão',
    description: 'Gerencie usuários, unidades e configurações administrativas.',
    icon: 'settings',
    statusText: 'Acessar',
    href: '/estaca/gestao',
  },
  {
    id: 'indicadores',
    title: 'Indicadores',
    description: 'Veja informações e análises das unidades da Estaca.',
    icon: 'monitoring',
    statusText: 'Acessar',
    href: '/estaca/dados',
  },
];

export interface GetStakeHomeSummaryOptions {
  referenceDate?: Date | string;
  units?: readonly Unit[];
}

/**
 * Obtém o resumo executivo centralizado da página inicial da Estaca.
 * Retorna as unidades vinculadas, status de lançamento do último domingo,
 * métricas consolidadas de participação e placeholders dos próximos módulos.
 */
export function getStakeHomeSummary(
  stakeId: string,
  options: GetStakeHomeSummaryOptions = {},
  store: StakeHomeStore = db
): StakeHomeSummary {
  const stake = store.getStake(stakeId);
  const stakeName = stake?.name || 'Estaca Contagem';

  const { targetSunday, targetSundayStr, previousSundayStr } = resolveTargetSunday(
    options.referenceDate
  );

  const targetSundayDisplay = formatSundayDateDisplay(targetSundayStr);
  const previousSundayDisplay = formatSundayDateDisplay(previousSundayStr);

  // 1. Unidades vinculadas à Estaca (Grupos NUNCA aparecem como unidades independentes)
  const rawUnits = options.units || store.getUnitsByStake(stakeId) || [];
  const activeUnits = rawUnits
    .filter(u => u.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // 2. Status de lançamento e participação consolidada por unidade
  const unitStatuses: StakeUnitFrequencyStatus[] = activeUnits.map(unit => {
    const sessions = store.getAllSessionsForUnit(unit.id);
    const { status, hasSacrament } = evaluateUnitSessionLaunchStatus(
      sessions,
      unit.id,
      targetSundayStr
    );

    const consolidated = store.getConsolidatedAttendanceForDate(
      unit.id,
      targetSundayStr
    );
    const totalParticipation = consolidated
      ? typeof consolidated.totalParticipation === 'number'
        ? consolidated.totalParticipation
        : (consolidated.uniquePresentMemberIds?.length || 0) +
          (consolidated.totalVisitors || 0) +
          (consolidated.totalOnline || 0)
      : 0;

    const prevEval = evaluateUnitSessionLaunchStatus(
      sessions,
      unit.id,
      previousSundayStr
    );
    let previousTotalParticipation: number | undefined;
    if (prevEval.status === 'lancado' && prevEval.hasSacrament) {
      const prevConsolidated = store.getConsolidatedAttendanceForDate(
        unit.id,
        previousSundayStr
      );
      if (prevConsolidated) {
        previousTotalParticipation =
          typeof prevConsolidated.totalParticipation === 'number'
            ? prevConsolidated.totalParticipation
            : (prevConsolidated.uniquePresentMemberIds?.length || 0) +
              (prevConsolidated.totalVisitors || 0) +
              (prevConsolidated.totalOnline || 0);
      }
    }

    const delta =
      status === 'lancado' &&
      hasSacrament &&
      typeof previousTotalParticipation === 'number'
        ? totalParticipation - previousTotalParticipation
        : null;

    return {
      unitId: unit.id,
      unitName: unit.name,
      status,
      sessionDate: targetSundayStr,
      hasSacrament,
      totalParticipation,
      previousTotalParticipation,
      delta,
    };
  });

  const launchedUnitsCount = unitStatuses.filter(u => u.status === 'lancado').length;

  // 3. Resumo de participação da Estaca consolidada (com composição, mesma base e série de 4 domingos)
  const formatDeltaText = (diff: number): { text: string; trend: 'up' | 'down' | 'neutral' } => {
    if (diff > 0) return { text: `+${diff} pessoas`, trend: 'up' };
    if (diff < 0) return { text: `${diff} pessoas`, trend: 'down' };
    return { text: '0 pessoas', trend: 'neutral' };
  };

  const currentBreakdown = calculateStakeParticipationBreakdownForDate(
    activeUnits,
    targetSundayStr,
    store
  );
  const currentTotal = currentBreakdown.total;
  const previousTotal = calculateStakeTotalParticipationForDate(
    activeUnits,
    previousSundayStr,
    store
  );

  const difference = currentTotal - previousTotal;
  const { text: differenceText, trend } = formatDeltaText(difference);

  const isPartialComparison =
    unitStatuses.length > 0 &&
    launchedUnitsCount > 0 &&
    launchedUnitsCount < unitStatuses.length;

  let sameBasePreviousTotal: number | undefined;
  let sameBaseDifference: number | undefined;
  let sameBaseDifferenceText: string | undefined;
  let sameBaseTrend: 'up' | 'down' | 'neutral' | undefined;

  if (isPartialComparison) {
    const launchedUnitIds = new Set(
      unitStatuses.filter(u => u.status === 'lancado').map(u => u.unitId)
    );
    const launchedUnits = activeUnits.filter(u => launchedUnitIds.has(u.id));
    sameBasePreviousTotal = calculateStakeTotalParticipationForDate(
      launchedUnits,
      previousSundayStr,
      store
    );
    sameBaseDifference = currentTotal - sameBasePreviousTotal;
    const sb = formatDeltaText(sameBaseDifference);
    sameBaseDifferenceText = sb.text;
    sameBaseTrend = sb.trend;
  }

  const recentSundays = [21, 14, 7, 0].map(daysAgo => {
    const d = daysAgo === 0 ? targetSunday : subDays(targetSunday, daysAgo);
    const dStr = format(d, 'yyyy-MM-dd');
    const breakdown =
      daysAgo === 0
        ? currentBreakdown
        : calculateStakeParticipationBreakdownForDate(activeUnits, dStr, store);
    return {
      date: dStr,
      shortLabel: format(d, 'dd/MM'),
      total: breakdown.total,
      isStakeConference: breakdown.isStakeConference,
      hasData: breakdown.total > 0,
    };
  });

  const participation: StakeParticipationSummary = {
    targetSundayDate: targetSundayStr,
    targetSundayDisplay,
    previousSundayDate: previousSundayStr,
    previousSundayDisplay,
    currentTotal,
    previousTotal,
    difference,
    differenceText,
    trend,
    membersCount: currentBreakdown.members,
    visitorsCount: currentBreakdown.visitors,
    onlineCount: currentBreakdown.online,
    numericOnlyCount: currentBreakdown.numericOnly,
    isStakeConference: currentBreakdown.isStakeConference,
    isPartialComparison,
    sameBasePreviousTotal,
    sameBaseDifference,
    sameBaseDifferenceText,
    sameBaseTrend,
    recentSundays,
  };

  return {
    stakeId,
    stakeName,
    targetSundayDate: targetSundayStr,
    targetSundayDisplay,
    units: unitStatuses,
    launchedUnitsCount,
    totalUnitsCount: unitStatuses.length,
    participation,
    futureModules: FUTURE_MODULES_PREPARATION,
  };
}

export interface GetStakeUnitAttendanceOverviewOptions {
  stakeId?: string;
  referenceDate?: Date | string;
  historyLimit?: number;
}

/**
 * Obtém a visão administrativa detalhada de frequência de uma unidade específica.
 *
 * Garante:
 * - Isolamento por Estaca (unidade de outra Estaca não pode ser carregada).
 * - Bloqueio de grupos (grupo vinculado não pode ser acessado como unidade independente).
 * - Consolidação dominical oficial (uma pessoa conta uma única vez no domingo; Ala + grupo não duplica).
 */
export function getStakeUnitAttendanceOverview(
  unitId: string,
  options: GetStakeUnitAttendanceOverviewOptions = {},
  store: StakeHomeStore = db
): StakeUnitAttendanceOverview {
  // 1. Regra de Isolamento: Grupo vinculado NÃO pode ser acessado como unidade
  const group = store.getGroup(unitId);
  if (group) {
    throw new Error('Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.');
  }

  // 2. Busca da unidade
  const unit = store.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  // 3. Regra de Isolamento: Unidade de outra Estaca não pode ser carregada
  if (options.stakeId && unit.stakeId && unit.stakeId !== options.stakeId) {
    throw new Error('Unidade não pertence à Estaca especificada.');
  }

  // 4. Perfil e Metadados Administrativos
  const profile = store.getUnitProfile(unitId);
  let unitType: 'ala' | 'ramo' = 'ala';
  if (profile?.unitType === 'ramo' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ramo'))) {
    unitType = 'ramo';
  } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ala'))) {
    unitType = 'ala';
  }

  const typeLabel = unitType === 'ramo' ? 'Ramo' : 'Ala';
  const address = formatUnitAddress(profile);
  const sacramentTime = formatUnitSacramentTime(profile);
  const leadership = formatUnitLeadership(profile);

  // 5. Grupos vinculados à unidade (extensões)
  const rawGroups = store.getGroupsForUnit(unitId, true) || [];
  const groups: StakeUnitGroupItem[] = rawGroups
    .filter(g => g.status === 'active')
    .map(g => ({
      id: g.id,
      name: g.name,
      dayOfWeek: g.dayOfWeek || 'Domingo',
      time: g.time || 'Horário não informado',
      location: g.location?.trim() || 'Local não informado',
      onlineUrl: g.onlineUrl,
      status: g.status,
    }));

  // 6. Sessões e Histórico de Frequência da Unidade
  const sessions = store.getAllSessionsForUnit(unitId) || [];

  // Agrupa sessões por data (YYYY-MM-DD), ordenadas da mais recente para a mais antiga
  const distinctDates = Array.from(new Set(sessions.map(s => s.sessionDate)))
    .filter(Boolean)
    .sort()
    .reverse();

  const historyLimit = options.historyLimit ?? 6;
  const history: StakeUnitHistoryItem[] = [];
  let latestAttendance: StakeUnitLatestAttendance | null = null;

  for (const date of distinctDates) {
    const sessionsOnDate = sessions.filter(s => s.sessionDate === date);
    const hasCompleted = sessionsOnDate.some(isCompleted);
    const hasNoMeeting = sessionsOnDate.some(isNoMeeting);

    if (hasCompleted) {
      const consolidated = store.getConsolidatedAttendanceForDate(unitId, date);
      const item: StakeUnitHistoryItem = {
        date,
        dateDisplay: formatSundayDateDisplay(date),
        status: 'lancado',
        statusLabel: 'Lançado',
        participation: consolidated?.totalParticipation ?? 0,
        consolidatedPresentCount: consolidated?.totalNominalPresent ?? 0,
        visitorsCount: consolidated?.totalVisitors ?? 0,
        onlineCount: consolidated?.totalOnline ?? 0,
      };

      if (!latestAttendance) {
        latestAttendance = {
          date: item.date,
          dateDisplay: item.dateDisplay,
          status: 'lancado',
          statusLabel: 'Lançado',
          consolidatedPresentCount: item.consolidatedPresentCount,
          visitorsCount: item.visitorsCount,
          onlineCount: item.onlineCount,
          totalParticipation: item.participation,
        };
      }

      if (history.length < historyLimit) {
        history.push(item);
      }
    } else if (hasNoMeeting) {
      const item: StakeUnitHistoryItem = {
        date,
        dateDisplay: formatSundayDateDisplay(date),
        status: 'nao_houve_reuniao',
        statusLabel: 'Não houve reunião',
        participation: 0,
        consolidatedPresentCount: 0,
        visitorsCount: 0,
        onlineCount: 0,
      };

      if (!latestAttendance) {
        latestAttendance = {
          date: item.date,
          dateDisplay: item.dateDisplay,
          status: 'nao_houve_reuniao',
          statusLabel: 'Não houve reunião',
          consolidatedPresentCount: 0,
          visitorsCount: 0,
          onlineCount: 0,
          totalParticipation: 0,
        };
      }

      if (history.length < historyLimit) {
        history.push(item);
      }
    }
  }

  return {
    unit: {
      id: unit.id,
      name: unit.name,
      type: unitType,
      typeLabel,
      address,
      sacramentTime,
      onlineUrl: profile?.sacramentMeeting?.onlineUrl,
      leadership,
    },
    latestAttendance,
    history,
    groups,
    futureActions: UNIT_FUTURE_ACTIONS_PREPARATION,
  };
}

export interface StakeUnitContactLink {
  type: 'whatsapp' | 'instagram' | 'youtube' | 'zoom' | 'calendar' | 'online';
  label: string;
  url: string;
  brandName?: 'youtube' | 'zoom' | 'googlemeet' | 'microsoftteams' | 'facebook' | 'instagram' | 'whatsapp';
  brandColor?: string;
  iconName?: string;
}

export interface StakeUnitLeadershipOfficer {
  title: string;
  name: string;
  phone?: string;
  designation?: string;
  isOpen: boolean;
}

export interface StakeUnitProfileOverviewLeadership {
  leader: StakeUnitLeadershipOfficer | null;
  firstCounselor: StakeUnitLeadershipOfficer | null;
  secondCounselor: StakeUnitLeadershipOfficer | null;
  administrativeCallings: StakeUnitLeadershipOfficer[];
  sumoCounselors: StakeUnitLeadershipOfficer[];
  eldersQuorum: StakeUnitLeadershipOfficer[];
  wardCouncil: StakeUnitLeadershipOfficer[];
}

export interface StakeUnitProfileOverviewProfile {
  address: string;
  mapUrl?: string;
  sacramentMeeting: {
    dayOfWeek: string;
    time: string;
    location?: string;
    onlineUrl?: string;
  };
  missionaryCoordination?: MissionaryCoordination;
  otherMeetings?: UnitMeeting[];
  contactLinks: StakeUnitContactLink[];
  updatedAt?: string;
  raw?: import('../types').UnitProfile;
}

export interface StakeUnitProfileOverview {
  unit: {
    id: string;
    name: string;
    type: 'ala' | 'ramo';
    typeLabel: string;
    stakeId: string;
  };
  profile: StakeUnitProfileOverviewProfile | null;
  leadership: StakeUnitProfileOverviewLeadership;
  groups: StakeUnitGroupItem[];
}

function extractUnitContactLinks(profile?: import('../types').UnitProfile): StakeUnitContactLink[] {
  if (!profile) return [];
  const links: StakeUnitContactLink[] = [];

  // WhatsApp
  const rawWa = profile.socialLinks?.whatsappGroup || (profile.socialLinks as any)?.whatsapp;
  if (rawWa && typeof rawWa === 'string' && rawWa.trim()) {
    const trimmed = rawWa.trim();
    const normalizedWa = normalizeExternalUrl(trimmed);
    let url = normalizedWa || trimmed;
    if (!normalizedWa) {
      const cleanDigits = trimmed.replace(/\D/g, '');
      url = cleanDigits.length >= 10 ? `https://wa.me/55${cleanDigits}` : '';
    }
    if (url) {
      links.push({
        type: 'whatsapp',
        label: 'WhatsApp',
        url,
        brandName: 'whatsapp',
      });
    }
  }

  // Instagram
  const rawIg = profile.socialLinks?.instagram;
  if (rawIg && typeof rawIg === 'string' && rawIg.trim()) {
    const trimmed = rawIg.trim();
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.includes('.')
        ? trimmed
        : `https://instagram.com/${trimmed.replace(/^@/, '')}`;
    const normalizedIg = normalizeExternalUrl(candidate);
    if (normalizedIg) {
      links.push({
        type: 'instagram',
        label: 'Instagram',
        url: normalizedIg,
        brandName: 'instagram',
        brandColor: '#E1306C',
      });
    }
  }

  // Transmissão / Reunião Online (YouTube, Zoom, Google Meet, Microsoft Teams, Facebook, Igreja, etc.)
  const rawYt = normalizeExternalUrl((profile.socialLinks as any)?.youtube);
  const rawZoom = normalizeExternalUrl((profile.socialLinks as any)?.zoom);
  const onlinePlatform = detectPlatform(profile.sacramentMeeting?.onlineUrl);
  const onlineUrl = onlinePlatform.isValidUrl ? onlinePlatform.normalizedUrl : undefined;

  if (rawYt) {
    links.push({
      type: 'youtube',
      label: 'YouTube',
      url: rawYt,
      brandName: 'youtube',
      brandColor: '#FF0000',
    });
  }

  if (rawZoom && rawZoom !== rawYt) {
    links.push({
      type: 'zoom',
      label: 'Zoom',
      url: rawZoom,
      brandName: 'zoom',
      brandColor: '#2D8CFF',
    });
  }

  if (onlineUrl && onlineUrl !== rawYt && onlineUrl !== rawZoom) {
    if (onlinePlatform.brandName === 'youtube') {
      links.push({
        type: 'youtube',
        label: 'YouTube (Transmissão)',
        url: onlineUrl,
        brandName: 'youtube',
        brandColor: '#FF0000',
      });
    } else if (onlinePlatform.brandName === 'zoom') {
      links.push({
        type: 'zoom',
        label: 'Zoom (Reunião Online)',
        url: onlineUrl,
        brandName: 'zoom',
        brandColor: '#2D8CFF',
      });
    } else {
      links.push({
        type: 'online',
        label: `${onlinePlatform.name} (Transmissão)`,
        url: onlineUrl,
        brandName: onlinePlatform.brandName,
        brandColor: onlinePlatform.brandColor,
        iconName: onlinePlatform.iconName || 'videocam',
      });
    }
  }

  // Calendário
  const rawCal = normalizeExternalUrl(profile.socialLinks?.calendar);
  if (rawCal) {
    links.push({
      type: 'calendar',
      label: 'Calendário',
      url: rawCal,
      iconName: 'calendar_month',
    });
  }

  return links;
}

function extractUnitLeadershipOverview(
  profile?: import('../types').UnitProfile,
  unitType: UnitType = 'ala'
): StakeUnitProfileOverviewLeadership {
  if (!profile?.leadership || profile.leadership.length === 0) {
    return {
      leader: null,
      firstCounselor: null,
      secondCounselor: null,
      administrativeCallings: [],
      sumoCounselors: [],
      eldersQuorum: [],
      wardCouncil: [],
    };
  }

  const effectiveUnitType: UnitType = profile.unitType || unitType;

  const primaryGroup = profile.leadership.find(g => {
    const n = g.groupName.toLowerCase();
    return n.includes('bispado') || n.includes('presidência') || n.includes('presidencia');
  });

  const positions = primaryGroup?.positions || [];

  const leaderPos = positions.find(p =>
    p.title.toLowerCase().includes('bispo') ||
    p.title.toLowerCase().includes('presidente do ramo') ||
    p.title.toLowerCase() === 'presidente'
  );

  const mapOfficer = (pos: import('../types').LeadershipPosition): StakeUnitLeadershipOfficer => ({
    title: getLeadershipPositionTitle(pos.title, effectiveUnitType),
    name: pos.isOpen || !pos.name?.trim() || pos.name.trim() === 'Chamado em Aberto'
      ? 'Chamado em Aberto'
      : pos.name.trim(),
    phone: pos.isOpen ? undefined : pos.phone,
    designation: !pos.isOpen && pos.designation?.trim() && pos.designation !== 'Nenhuma'
      ? pos.designation.trim()
      : undefined,
    isOpen: Boolean(pos.isOpen || !pos.name?.trim() || pos.name.trim() === 'Chamado em Aberto'),
  });

  const leader: StakeUnitLeadershipOfficer | null = leaderPos ? mapOfficer(leaderPos) : null;

  const firstCounselorPos = positions.find(p =>
    p !== leaderPos && (
      p.title.toLowerCase().includes('primeiro') ||
      p.title.toLowerCase().includes('1º') ||
      p.title.toLowerCase().includes('1o')
    )
  );

  const firstCounselor: StakeUnitLeadershipOfficer | null = firstCounselorPos ? mapOfficer(firstCounselorPos) : null;

  const secondCounselorPos = positions.find(p =>
    p !== leaderPos && p !== firstCounselorPos && (
      p.title.toLowerCase().includes('segundo') ||
      p.title.toLowerCase().includes('2º') ||
      p.title.toLowerCase().includes('2o')
    )
  );

  const secondCounselor: StakeUnitLeadershipOfficer | null = secondCounselorPos ? mapOfficer(secondCounselorPos) : null;

  const administrativeCallings: StakeUnitLeadershipOfficer[] = [];
  const sumoCounselors: StakeUnitLeadershipOfficer[] = [];
  const eldersQuorum: StakeUnitLeadershipOfficer[] = [];
  const wardCouncil: StakeUnitLeadershipOfficer[] = [];

  for (const group of profile.leadership) {
    if (group === primaryGroup) continue;
    const normGroup = group.groupName.trim().toLowerCase();

    if (normGroup === 'membros do sumo' || normGroup === 'membros do sumo conselho' || normGroup === 'sumo conselho') {
      for (const pos of group.positions || []) {
        if (shouldDisplayLeadershipPosition(group.groupName, pos)) {
          sumoCounselors.push(mapOfficer(pos));
        }
      }
      continue;
    }

    if (normGroup.includes('secretar')) {
      for (const pos of group.positions || []) {
        if (shouldDisplayLeadershipPosition(group.groupName, pos)) {
          administrativeCallings.push(mapOfficer(pos));
        }
      }
      continue;
    }

    if (normGroup === 'quórum de élderes' || normGroup === 'quorum de elderes') {
      for (const pos of group.positions || []) {
        if (shouldDisplayLeadershipPosition(group.groupName, pos)) {
          eldersQuorum.push(mapOfficer(pos));
        }
      }
      continue;
    }

    if (
      normGroup === 'conselho da ala' ||
      normGroup === 'conselho do ramo' ||
      normGroup === 'conselho do grupo' ||
      normGroup === 'obra missionária'
    ) {
      for (const pos of group.positions || []) {
        if (shouldDisplayLeadershipPosition(group.groupName, pos)) {
          wardCouncil.push(mapOfficer(pos));
        }
      }
    }
  }

  return {
    leader,
    firstCounselor,
    secondCounselor,
    administrativeCallings,
    sumoCounselors,
    eldersQuorum,
    wardCouncil,
  };
}

/**
 * Obtém a visão administrativa do perfil da unidade para a liderança da Estaca.
 *
 * Exibe informações institucionais relevantes (endereço, mapa, horário sacramental,
 * contatos/links cadastrados, liderança principal e grupos vinculados).
 */
export function getStakeUnitProfileOverview(
  unitId: string,
  options: { stakeId?: string } = {},
  store: StakeHomeStore = db
): StakeUnitProfileOverview {
  // 1. Regra de Isolamento: Grupo vinculado NÃO pode ser acessado como unidade
  const group = store.getGroup(unitId);
  if (group) {
    throw new Error('Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.');
  }

  // 2. Busca da unidade
  const unit = store.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  // 3. Regra de Isolamento: Unidade de outra Estaca não pode ser carregada
  if (options.stakeId && unit.stakeId && unit.stakeId !== options.stakeId) {
    throw new Error('Unidade não pertence à Estaca especificada.');
  }

  // 4. Perfil e Metadados
  const profile = store.getUnitProfile(unitId);
  let unitType: 'ala' | 'ramo' = 'ala';
  if (profile?.unitType === 'ramo' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ramo'))) {
    unitType = 'ramo';
  } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ala'))) {
    unitType = 'ala';
  }

  const typeLabel = unitType === 'ramo' ? 'Ramo' : 'Ala';
  const address = formatUnitAddress(profile);

  // Link para mapas
  let mapUrl = profile?.location?.mapUrl?.trim();
  if (!mapUrl && address && address !== 'Endereço não informado') {
    mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  }

  const contactLinks = extractUnitContactLinks(profile);
  const leadership = extractUnitLeadershipOverview(profile, unitType);

  // 5. Grupos vinculados
  const rawGroups = store.getGroupsForUnit(unitId, true) || [];
  const groups: StakeUnitGroupItem[] = rawGroups
    .filter(g => g.status === 'active')
    .map(g => ({
      id: g.id,
      name: g.name,
      dayOfWeek: g.dayOfWeek || 'Domingo',
      time: g.time || 'Horário não informado',
      location: g.location?.trim() || 'Local não informado',
      onlineUrl: g.onlineUrl,
      status: g.status,
    }));

  const formattedProfile: StakeUnitProfileOverviewProfile | null = profile ? {
    address,
    mapUrl: mapUrl || undefined,
    sacramentMeeting: {
      dayOfWeek: profile.sacramentMeeting?.dayOfWeek || 'Domingo',
      time: profile.sacramentMeeting?.time || 'Horário não informado',
      location: profile.sacramentMeeting?.location,
      onlineUrl: profile.sacramentMeeting?.onlineUrl,
    },
    missionaryCoordination: profile.missionaryCoordination,
    otherMeetings: profile.otherMeetings || [],
    contactLinks,
    updatedAt: profile.updatedAt,
    raw: profile,
  } : (address !== 'Endereço não informado' ? {
    address,
    mapUrl: mapUrl || undefined,
    sacramentMeeting: {
      dayOfWeek: 'Domingo',
      time: 'Horário não informado',
    },
    contactLinks: [],
  } : null);

  return {
    unit: {
      id: unit.id,
      name: unit.name,
      type: unitType,
      typeLabel,
      stakeId: unit.stakeId || '',
    },
    profile: formattedProfile,
    leadership,
    groups,
  };
}

// ---------------------------------------------------------------------------
// Insights Operacionais e Agenda para a Home da Estaca (/estaca/inicio)
// ---------------------------------------------------------------------------

export interface StakeCouncilHomeCardSummary {
  id: string;
  mode: 'upcoming' | 'pending_minute' | 'recent_minute';
  modeLabel: string;
  date: string;
  displayDate: string;
  relativeDays?: string;
  time?: string;
  formatLabel: string;
  location?: string;
  onlineUrl?: string;
  presidedBy?: string;
  conductedBy?: string;
  topicsCount: number;
  sustainedCount: number;
  releasedCount: number;
}

export interface StakeUnitMetricCount {
  unitId: string;
  unitName: string;
  count: number;
  subtitle?: string;
}

export interface StakeHomeAlertBucket {
  totalCount: number;
  affectedUnitsCount: number;
  byUnit: StakeUnitMetricCount[];
}

export interface StakeHomeOperationalInsights {
  pendingSummary: {
    pendingUnitsLastSunday: Array<{ unitId: string; unitName: string }>;
    unitsWithRecentBacklog: Array<{ unitId: string; unitName: string; pendingSundaysCount: number }>;
  };
  councilMeeting: StakeCouncilHomeCardSummary | null;
  attendanceAlerts: {
    noRecentPresence: StakeHomeAlertBucket;
    dropRecent: StakeHomeAlertBucket;
    returnedRecent: StakeHomeAlertBucket;
  };
  interventionRadar: {
    newMemberRetention: {
      totalBaptized: number;
      inactiveCount: number;
      retentionRate: number;
      byUnit: StakeUnitMetricCount[];
    };
    aaronicPriesthood: {
      totalMen: number;
      withoutPriesthoodCount: number;
      byUnit: StakeUnitMetricCount[];
    };
    unitCallings: {
      totalCallings: number;
      vacantCallings: number;
      occupancyRate: number;
      byUnit: StakeUnitMetricCount[];
    };
    missionaryCoordination: {
      periodLabel: string;
      completedCount: number;
      pendingCount: number;
      totalUnitsCount: number;
      pendingUnits: Array<{ unitId: string; unitName: string; statusLabel: string }>;
    };
  };
  upcomingEvents: {
    stakeConference: {
      id: string;
      title: string;
      dateDisplay?: string;
      statusLabel: string;
    } | null;
    unitConferences: Array<{
      id: string;
      unitId: string;
      unitName: string;
      displayDate: string;
      meetingTime: string;
    }>;
    fourthSundaySchedule: {
      monthName: string;
      year: number;
      date: string;
      displayDate: string;
      statusLabel: string;
      filledCount: number;
      totalCount: number;
    } | null;
  };
}

function buildAlertBucket(
  items: Array<{ unitId: string; unitName: string; count: number; subtitle?: string }>,
  totalCount: number
): StakeHomeAlertBucket {
  const nonZero = items
    .filter(item => item.count > 0)
    .sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR'));

  return {
    totalCount,
    affectedUnitsCount: nonZero.length,
    byUnit: nonZero,
  };
}

/**
 * Agrega indicadores operacionais não nominais, atalho da Ata do Conselho do Sumo,
 * radar de apoio às unidades e próximos eventos para a Home da Estaca.
 */
export function getStakeHomeOperationalInsights(
  stakeId: string,
  options: { referenceDate?: Date | string; units?: readonly Unit[] } = {}
): StakeHomeOperationalInsights {
  const refDate = options.referenceDate
    ? typeof options.referenceDate === 'string'
      ? parseLocalDate(options.referenceDate)
      : options.referenceDate
    : new Date();

  const todayIso = format(refDate, 'yyyy-MM-dd');
  const { targetSundayStr } = resolveTargetSunday(refDate);

  const rawUnits = options.units || db.getUnitsByStake(stakeId) || [];
  const activeUnits = rawUnits
    .filter(u => u.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // 1. Pendências de lançamento no último domingo e acúmulo recente (4 semanas)
  const pendingUnitsLastSunday: Array<{ unitId: string; unitName: string }> = [];
  const unitsWithRecentBacklog: Array<{ unitId: string; unitName: string; pendingSundaysCount: number }> = [];

  for (const unit of activeUnits) {
    const sessions = db.getAllSessionsForUnit(unit.id);
    const { status } = evaluateUnitSessionLaunchStatus(sessions, unit.id, targetSundayStr);
    if (status === 'pendente') {
      pendingUnitsLastSunday.push({ unitId: unit.id, unitName: unit.name });
    }

    if (sessions.length > 0) {
      const pendingList = getPendingSundaysForUnit(unit.id, 4);
      if (pendingList.length >= 2) {
        unitsWithRecentBacklog.push({
          unitId: unit.id,
          unitName: unit.name,
          pendingSundaysCount: pendingList.length,
        });
      }
    }
  }

  // 2. Ata / Reunião do Conselho do Sumo
  let councilMeeting: StakeCouncilHomeCardSummary | null = null;
  try {
    if (db.getStake(stakeId)) {
      const councilOverview = getStakeCouncilMeetingOverview(stakeId, { referenceDateIso: todayIso });
      const chosen =
        councilOverview.nextMeeting ||
        councilOverview.pastScheduledMeetings?.[0] ||
        councilOverview.completedMeetings[0];

      if (chosen) {
        const mode: StakeCouncilHomeCardSummary['mode'] = councilOverview.nextMeeting
          ? 'upcoming'
          : chosen.status === 'completed'
            ? 'recent_minute'
            : 'pending_minute';

        const modeLabel =
          mode === 'upcoming'
            ? 'Próxima reunião'
            : mode === 'recent_minute'
              ? 'Última ata registrada'
              : 'Ata pendente de conclusão';

        const formatLabel =
          chosen.meetingFormat === 'online' || (Boolean(chosen.onlineUrl) && !chosen.location)
            ? 'Online'
            : 'Presencial';

        councilMeeting = {
          id: chosen.id,
          mode,
          modeLabel,
          date: chosen.date,
          displayDate: formatSundayDateDisplay(chosen.date),
          relativeDays: formatRelativeDays(chosen.date, todayIso),
          time: chosen.time,
          formatLabel,
          location: chosen.location,
          onlineUrl: chosen.onlineUrl?.trim() || undefined,
          presidedBy: chosen.presidedBy,
          conductedBy: chosen.conductedBy,
          topicsCount: (chosen.minuteTopics?.length || 0) > 0
            ? chosen.minuteTopics!.length
            : (chosen.agendaTopics?.length || 0),
          sustainedCount: chosen.callingsSustained?.length || 0,
          releasedCount: chosen.callingsReleased?.length || 0,
        };
      }
    }
  } catch {
    councilMeeting = null;
  }

  // 3. Indicadores de Acompanhamento e Intervenção por Unidade (sem nomes individuais)
  let attendanceAlerts: StakeHomeOperationalInsights['attendanceAlerts'] = {
    noRecentPresence: { totalCount: 0, affectedUnitsCount: 0, byUnit: [] },
    dropRecent: { totalCount: 0, affectedUnitsCount: 0, byUnit: [] },
    returnedRecent: { totalCount: 0, affectedUnitsCount: 0, byUnit: [] },
  };

  let newMemberRetention: StakeHomeOperationalInsights['interventionRadar']['newMemberRetention'] = {
    totalBaptized: 0,
    inactiveCount: 0,
    retentionRate: 0,
    byUnit: [],
  };

  let aaronicPriesthood: StakeHomeOperationalInsights['interventionRadar']['aaronicPriesthood'] = {
    totalMen: 0,
    withoutPriesthoodCount: 0,
    byUnit: [],
  };

  let unitCallings: StakeHomeOperationalInsights['interventionRadar']['unitCallings'] = {
    totalCallings: 0,
    vacantCallings: 0,
    occupancyRate: 0,
    byUnit: [],
  };

  try {
    if (activeUnits.length > 0) {
      const analytics = getStakeAnalytics(stakeId, {
        year: refDate.getFullYear(),
        periodType: 'year',
        quarter: Math.floor(refDate.getMonth() / 3) + 1,
        month: refDate.getMonth(),
        selectedUnitId: 'all',
        retentionFilter: 'last-12-months',
      });

      attendanceAlerts = {
        noRecentPresence: buildAlertBucket(
          analytics.alerts.byUnit.map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.noRecentPresence,
          })),
          analytics.alerts.noRecentPresence
        ),
        dropRecent: buildAlertBucket(
          analytics.alerts.byUnit.map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.dropRecent,
          })),
          analytics.alerts.dropRecent
        ),
        returnedRecent: buildAlertBucket(
          analytics.alerts.byUnit.map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.returnedRecent,
          })),
          analytics.alerts.returnedRecent
        ),
      };

      newMemberRetention = {
        totalBaptized: analytics.newMemberRetention.totalBaptized,
        inactiveCount: analytics.newMemberRetention.inactiveCount,
        retentionRate: analytics.newMemberRetention.retentionRate,
        byUnit: analytics.newMemberRetention.units
          .filter(u => u.inactive > 0)
          .sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR'))
          .map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.inactive,
            subtitle: `${u.retentionRate}% ativos (${u.baptized} bat.)`,
          })),
      };

      aaronicPriesthood = {
        totalMen: analytics.aaronicPriesthood.totalMen,
        withoutPriesthoodCount: analytics.aaronicPriesthood.withoutPriesthoodCount,
        byUnit: analytics.aaronicPriesthood.byUnit
          .filter(u => u.withoutPriesthoodCount > 0)
          .sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR'))
          .map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.withoutPriesthoodCount,
            subtitle: `${u.withPriesthoodCount}/${u.totalMen} ordenados`,
          })),
      };

      unitCallings = {
        totalCallings: analytics.unitCallings.totalCallings,
        vacantCallings: analytics.unitCallings.vacantCallings,
        occupancyRate: analytics.unitCallings.occupancyRate,
        byUnit: analytics.unitCallings.byUnit
          .filter(u => u.vacantCallings > 0)
          .sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR'))
          .map(u => ({
            unitId: u.unitId,
            unitName: u.unitName,
            count: u.vacantCallings,
            subtitle: `${u.occupiedCallings}/${u.totalCallings} preenchidos`,
          })),
      };
    }
  } catch {
    // Mantém valores seguros vazios caso haja store parcial
  }

  // 4. Coordenação Missionária no mês atual
  let missionaryCoordination: StakeHomeOperationalInsights['interventionRadar']['missionaryCoordination'] = {
    periodLabel: 'Semana atual',
    completedCount: 0,
    pendingCount: 0,
    totalUnitsCount: activeUnits.length,
    pendingUnits: [],
  };

  try {
    if (db.getStake(stakeId) && activeUnits.length > 0) {
      const year = refDate.getFullYear();
      const month = refDate.getMonth() + 1;
      const coord = getMissionaryCoordinationMonthlyDashboard(stakeId, year, month);
      const activeWeek =
        coord.weeks.find(w => w.startDate <= todayIso && todayIso <= w.endDate) ||
        coord.weeks[coord.weeks.length - 1];

      if (activeWeek) {
        let completedCount = 0;
        const pendingUnits: Array<{ unitId: string; unitName: string; statusLabel: string }> = [];

        for (const row of coord.units) {
          const weekStatus = row.weekStatuses[activeWeek.weekNumber] || 'not_informed';
          if (weekStatus === 'completed') {
            completedCount++;
          } else if (weekStatus === 'not_completed') {
            pendingUnits.push({
              unitId: row.unitId,
              unitName: row.unitName,
              statusLabel: 'Não realizada',
            });
          } else if (weekStatus === 'not_informed') {
            pendingUnits.push({
              unitId: row.unitId,
              unitName: row.unitName,
              statusLabel: 'Não informada',
            });
          }
        }

        missionaryCoordination = {
          periodLabel: `${activeWeek.shortLabel} (${activeWeek.compactLabel})`,
          completedCount,
          pendingCount: pendingUnits.length,
          totalUnitsCount: coord.units.length,
          pendingUnits: pendingUnits.sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR')),
        };
      }
    }
  } catch {
    // Fallback seguro
  }

  // 5. Próximos eventos e escalas
  let stakeConference: StakeHomeOperationalInsights['upcomingEvents']['stakeConference'] = null;
  try {
    const confOverview = getStakeConferenceOverview(stakeId);
    const nextConf = confOverview.nextConference;
    if (nextConf) {
      const confSessions = db.getStakeConferenceSessions(nextConf.id) || [];
      const generalSession =
        confSessions.find(s => s.type === 'general_session') || confSessions[0];
      const monthLabel = nextConf.month === 5 ? 'Maio' : nextConf.month === 11 ? 'Novembro' : undefined;
      stakeConference = {
        id: nextConf.id,
        title: nextConf.title,
        dateDisplay: generalSession?.date
          ? formatSundayDateDisplay(generalSession.date)
          : monthLabel
            ? `${monthLabel}/${nextConf.year}`
            : String(nextConf.year),
        statusLabel: nextConf.status === 'scheduled' ? 'Agendada' : 'Em planejamento',
      };
    }
  } catch {
    stakeConference = null;
  }

  let unitConferences: StakeHomeOperationalInsights['upcomingEvents']['unitConferences'] = [];
  try {
    const allUnitConfs = (db.getUnitConferences(stakeId) || [])
      .filter(c => c.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3);

    unitConferences = allUnitConfs.map(c => {
      const details = getUnitConferenceDetails(c);
      return {
        id: c.id,
        unitId: c.unitId,
        unitName: details.unit.name,
        displayDate: details.displayDate,
        meetingTime: details.meetingTime,
      };
    });
  } catch {
    unitConferences = [];
  }

  let fourthSundaySchedule: StakeHomeOperationalInsights['upcomingEvents']['fourthSundaySchedule'] = null;
  try {
    if (activeUnits.length > 0) {
      const currentY = refDate.getFullYear();
      const currentM = refDate.getMonth() + 1;
      const currentMonthSchedule = getMonthSpeakingSchedule(stakeId, currentY, currentM);
      let targetSchedule = currentMonthSchedule;
      if (currentMonthSchedule.date < todayIso) {
        const nextM = currentM === 12 ? 1 : currentM + 1;
        const nextY = currentM === 12 ? currentY + 1 : currentY;
        targetSchedule = getMonthSpeakingSchedule(stakeId, nextY, nextM);
      }

      const filledCount = targetSchedule.assignments.filter(
        a => Boolean(a.speakerName && a.speakerName.trim())
      ).length;

      fourthSundaySchedule = {
        year: targetSchedule.year,
        monthName: targetSchedule.monthName,
        date: targetSchedule.date,
        displayDate: formatSundayDateDisplay(targetSchedule.date),
        statusLabel:
          targetSchedule.status === 'published'
            ? 'Publicada'
            : targetSchedule.status === 'completed'
              ? 'Concluída'
              : 'Rascunho',
        filledCount,
        totalCount: targetSchedule.assignments.length,
      };
    }
  } catch {
    fourthSundaySchedule = null;
  }

  return {
    pendingSummary: {
      pendingUnitsLastSunday,
      unitsWithRecentBacklog,
    },
    councilMeeting,
    attendanceAlerts,
    interventionRadar: {
      newMemberRetention,
      aaronicPriesthood,
      unitCallings,
      missionaryCoordination,
    },
    upcomingEvents: {
      stakeConference,
      unitConferences,
      fourthSundaySchedule,
    },
  };
}

export interface StakeSundayCompletionNotificationEvaluation {
  shouldNotify: boolean;
  reason: 'ready' | 'not_sunday' | 'not_stake_leader' | 'no_units' | 'pending_units';
  stakeId: string;
  stakeName: string;
  sundayDate: string;
  sundayDisplay: string;
  totalUnitsCount: number;
  launchedUnitsCount: number;
  totalParticipation: number;
  title: string;
  message: string;
}

export function getStakeSundayNotificationStorageKey(
  stakeId: string,
  userIdentifier: string,
  sundayDate: string
): string {
  const safeUser = (userIdentifier || 'estaca').trim().toLowerCase();
  return `contagem_stake_sunday_notified_${stakeId}_${safeUser}_${sundayDate}`;
}

/**
 * Avalia se deve disparar a notificação de conclusão da frequência dominical
 * para líderes da Estaca logados.
 *
 * Regras obrigatórias:
 * - Ocorre SOMENTE aos domingos (referenceDate.getDay() === 0).
 * - Destinada somente a usuários logados na base da Estaca (user.role === 'estaca').
 * - Dispara somente quando TODAS as unidades ativas lançaram a frequência do domingo.
 * - Informa o valor total consolidado da Estaca.
 */
export function evaluateStakeSundayCompletionNotification(
  stakeId: string,
  options: {
    user?: Pick<User, 'id' | 'username' | 'role'> | null;
    referenceDate?: Date | string;
    units?: readonly Unit[];
  } = {},
  store: StakeHomeStore = db
): StakeSundayCompletionNotificationEvaluation {
  const refDate = options.referenceDate
    ? typeof options.referenceDate === 'string'
      ? parseLocalDate(options.referenceDate)
      : options.referenceDate
    : new Date();

  const sundayDate = format(startOfDay(refDate), 'yyyy-MM-dd');
  const sundayDisplay = formatSundayDateDisplay(sundayDate);

  if (!isSunday(refDate)) {
    return {
      shouldNotify: false,
      reason: 'not_sunday',
      stakeId,
      stakeName: store.getStake(stakeId)?.name || 'Estaca Contagem',
      sundayDate,
      sundayDisplay,
      totalUnitsCount: 0,
      launchedUnitsCount: 0,
      totalParticipation: 0,
      title: '',
      message: '',
    };
  }

  if (!options.user || options.user.role !== 'estaca') {
    return {
      shouldNotify: false,
      reason: 'not_stake_leader',
      stakeId,
      stakeName: store.getStake(stakeId)?.name || 'Estaca Contagem',
      sundayDate,
      sundayDisplay,
      totalUnitsCount: 0,
      launchedUnitsCount: 0,
      totalParticipation: 0,
      title: '',
      message: '',
    };
  }

  const summary = getStakeHomeSummary(
    stakeId,
    { referenceDate: refDate, units: options.units },
    store
  );

  if (summary.totalUnitsCount === 0) {
    return {
      shouldNotify: false,
      reason: 'no_units',
      stakeId,
      stakeName: summary.stakeName,
      sundayDate: summary.targetSundayDate,
      sundayDisplay: summary.targetSundayDisplay,
      totalUnitsCount: 0,
      launchedUnitsCount: 0,
      totalParticipation: 0,
      title: '',
      message: '',
    };
  }

  if (summary.launchedUnitsCount < summary.totalUnitsCount) {
    return {
      shouldNotify: false,
      reason: 'pending_units',
      stakeId,
      stakeName: summary.stakeName,
      sundayDate: summary.targetSundayDate,
      sundayDisplay: summary.targetSundayDisplay,
      totalUnitsCount: summary.totalUnitsCount,
      launchedUnitsCount: summary.launchedUnitsCount,
      totalParticipation: summary.participation.currentTotal,
      title: '',
      message: '',
    };
  }

  const totalFormatted = summary.participation.currentTotal.toLocaleString('pt-BR');
  return {
    shouldNotify: true,
    reason: 'ready',
    stakeId,
    stakeName: summary.stakeName,
    sundayDate: summary.targetSundayDate,
    sundayDisplay: summary.targetSundayDisplay,
    totalUnitsCount: summary.totalUnitsCount,
    launchedUnitsCount: summary.launchedUnitsCount,
    totalParticipation: summary.participation.currentTotal,
    title: 'Frequências de domingo concluídas',
    message: `Todas as ${summary.totalUnitsCount} unidades da ${summary.stakeName} preencheram a frequência de domingo (${summary.targetSundayDisplay}). Valor total: ${totalFormatted} pessoas.`,
  };
}

// ---------------------------------------------------------------------------
// Aniversariantes da Liderança (Estaca, Bispados e Presidência de Quórum)
// ---------------------------------------------------------------------------

export type StakeLeadershipBirthdayCategory = 'estaca' | 'bispado' | 'quorum';

export interface StakeLeadershipBirthdayItem {
  memberId: string;
  fullName: string;
  phone?: string;
  unitId?: string;
  unitName?: string;
  category: StakeLeadershipBirthdayCategory;
  categories: StakeLeadershipBirthdayCategory[];
  categoryLabel: string;
  callingTitle: string;
  callings: string[];
  birthDay: number;
  birthMonth: number;
  birthYear: number | null;
  age: number | null;
  daysUntilBirthday: number;
  isToday: boolean;
  isTomorrow: boolean;
  isThisWeek: boolean;
  displayDate: string;
}

export interface StakeLeadershipBirthdaysResult {
  items: StakeLeadershipBirthdayItem[];
  upcomingPreview: StakeLeadershipBirthdayItem[];
  thisWeekCount: number;
  countsByCategory: Record<StakeLeadershipBirthdayCategory, number>;
}

const BIRTHDAY_CATEGORY_LABELS: Record<StakeLeadershipBirthdayCategory, string> = {
  estaca: 'Estaca',
  bispado: 'Bispado',
  quorum: 'Pres. de Quórum',
};

const BIRTHDAY_CATEGORY_PRIORITY: Record<StakeLeadershipBirthdayCategory, number> = {
  estaca: 1,
  bispado: 2,
  quorum: 3,
};

function normalizeLookup(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isPlaceholderCallingName(name?: string): boolean {
  const norm = normalizeLookup(name);
  if (!norm) return true;
  return (
    norm.includes('em aberto') ||
    norm.includes('placeholder') ||
    norm.includes('nao informado') ||
    norm.includes('vago') ||
    norm.includes('a definir') ||
    norm === 'aberto'
  );
}

function isBishopricCalling(orgNorm: string, subtopicNorm: string, titleNorm: string): boolean {
  if (!titleNorm) return false;
  if (titleNorm.includes('secretar') || subtopicNorm.includes('secretar')) return false;

  const isBishopricOrg =
    orgNorm.includes('bispado') ||
    orgNorm.includes('presidencia do ramo') ||
    orgNorm.includes('presidencia de ramo');

  if (isBishopricOrg) {
    return (
      titleNorm.includes('bispo') ||
      titleNorm.includes('presidente do ramo') ||
      titleNorm === 'presidente' ||
      titleNorm.includes('conselheiro')
    );
  }

  return (
    titleNorm === 'bispo' ||
    titleNorm.includes('conselheiro no bispado') ||
    titleNorm.includes('presidente do ramo') ||
    titleNorm.includes('conselheiro na presidencia do ramo')
  );
}

function isQuorumPresidencyCalling(orgNorm: string, subtopicNorm: string, titleNorm: string): boolean {
  if (!titleNorm) return false;
  if (orgNorm.includes('rapazes') || subtopicNorm) return false;
  if (
    titleNorm.includes('secretar') ||
    titleNorm.includes('professor') ||
    titleNorm.includes('coordenador') ||
    titleNorm.includes('comite') ||
    titleNorm.includes('especialista')
  ) {
    return false;
  }

  const isEldersQuorumOrg =
    orgNorm.includes('quorum de elderes') ||
    (orgNorm.includes('quorum') &&
      !orgNorm.includes('sacerdot') &&
      !orgNorm.includes('mestre') &&
      !orgNorm.includes('diacono'));

  if (isEldersQuorumOrg) {
    return titleNorm.includes('presidente') || titleNorm.includes('conselheiro');
  }

  return (
    titleNorm.includes('presidente do quorum de elderes') ||
    titleNorm.includes('conselheiro no quorum de elderes')
  );
}

/**
 * Retorna os aniversariantes da Estaca filtrados estritamente para membros com:
 * 1) Chamado na Estaca;
 * 2) Chamado em Bispado / Presidência de Ramo;
 * 3) Chamado na Presidência do Quórum de Élderes das unidades.
 */
export function getStakeLeadershipBirthdays(
  stakeId: string,
  options: { referenceDate?: Date | string; units?: readonly Unit[] } = {}
): StakeLeadershipBirthdaysResult {
  const emptyResult: StakeLeadershipBirthdaysResult = {
    items: [],
    upcomingPreview: [],
    thisWeekCount: 0,
    countsByCategory: { estaca: 0, bispado: 0, quorum: 0 },
  };

  if (!stakeId) return emptyResult;

  const refDate = options.referenceDate
    ? typeof options.referenceDate === 'string'
      ? parseLocalDate(options.referenceDate)
      : options.referenceDate
    : new Date();

  const today = startOfDay(refDate);
  const weekStart = startOfWeek(today, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(today, { weekStartsOn: 0 });

  const rawUnits = options.units || db.getUnitsByStake(stakeId) || [];
  const activeUnits = rawUnits.filter((u) => u.active !== false);
  const activeUnitMap = new Map<string, Unit>();
  for (const u of activeUnits) {
    activeUnitMap.set(u.id, u);
  }

  const memberById = new Map<string, { member: Member; unitName: string }>();
  const memberByNormName = new Map<string, { member: Member; unitName: string }>();
  const unitMemberByNormName = new Map<string, Map<string, { member: Member; unitName: string }>>();

  for (const unit of activeUnits) {
    const unitMembers = db.getMembers ? db.getMembers(unit.id) : [];
    const nameMap = new Map<string, { member: Member; unitName: string }>();
    for (const member of unitMembers) {
      const entry = { member, unitName: unit.name };
      memberById.set(member.id, entry);
      const norm = normalizeLookup(member.fullName);
      if (norm) {
        if (!memberByNormName.has(norm)) {
          memberByNormName.set(norm, entry);
        }
        if (!nameMap.has(norm)) {
          nameMap.set(norm, entry);
        }
      }
    }
    unitMemberByNormName.set(unit.id, nameMap);
  }

  interface LeaderAccumulator {
    member: Member;
    unitName?: string;
    categories: Set<StakeLeadershipBirthdayCategory>;
    callings: string[];
    callingNorms: Set<string>;
  }

  const leaderMap = new Map<string, LeaderAccumulator>();

  const registerEligibleLeader = (
    category: StakeLeadershipBirthdayCategory,
    callingTitle: string,
    unitId?: string,
    memberId?: string,
    memberName?: string
  ) => {
    const cleanCalling = (callingTitle || '').trim();
    if (!cleanCalling) return;
    if (!memberId && isPlaceholderCallingName(memberName)) return;

    let resolved: { member: Member; unitName: string } | undefined;
    if (memberId) {
      resolved = memberById.get(memberId);
    }
    if (!resolved && memberName && !isPlaceholderCallingName(memberName)) {
      const normName = normalizeLookup(memberName);
      if (unitId) {
        resolved = unitMemberByNormName.get(unitId)?.get(normName);
      }
      if (!resolved) {
        resolved = memberByNormName.get(normName);
      }
    }

    if (!resolved) return;

    const parsed = parseMemberBirthData(resolved.member);
    if (!parsed.day || !parsed.month) return;

    let acc = leaderMap.get(resolved.member.id);
    if (!acc) {
      acc = {
        member: resolved.member,
        unitName:
          (unitId ? activeUnitMap.get(unitId)?.name : undefined) || resolved.unitName,
        categories: new Set<StakeLeadershipBirthdayCategory>(),
        callings: [],
        callingNorms: new Set<string>(),
      };
      leaderMap.set(resolved.member.id, acc);
    }

    acc.categories.add(category);
    const normCalling = normalizeLookup(cleanCalling);
    if (!acc.callingNorms.has(normCalling)) {
      acc.callingNorms.add(normCalling);
      acc.callings.push(cleanCalling);
    }
  };

  // 1. Chamados na Estaca (Contas de Gestão da Estaca, Liderança da Estaca e Organizações da Estaca)
  try {
    ensureDefaultLeaderAccounts();
  } catch {}

  try {
    const accounts = db.getUserAccounts ? db.getUserAccounts() : [];
    for (const acc of accounts) {
      if (
        acc.accessArea === 'estaca' &&
        (!acc.stakeId || acc.stakeId === stakeId) &&
        acc.status !== 'inactive' &&
        acc.callingTitle?.trim()
      ) {
        registerEligibleLeader(
          'estaca',
          acc.callingTitle.trim(),
          acc.memberUnitId || acc.unitId,
          acc.memberId,
          acc.memberName
        );
      }
    }
  } catch {}

  try {
    const stakeLeadership = db.getStakeLeadershipCallings
      ? db.getStakeLeadershipCallings(stakeId)
      : [];
    for (const c of stakeLeadership) {
      if (!c.memberId && isPlaceholderCallingName(c.memberName)) continue;
      const org = (c.organization || '').trim();
      const title = (c.title || '').trim();
      if (!title) continue;
      const formattedTitle =
        org &&
        !normalizeLookup(title).includes(normalizeLookup(org)) &&
        normalizeLookup(org) !== 'chamados adicionais' &&
        normalizeLookup(org) !== 'patriarca'
          ? `${title} (${org})`
          : title;
      registerEligibleLeader(
        'estaca',
        formattedTitle,
        c.memberUnitId,
        c.memberId,
        c.memberName
      );
    }
  } catch {}

  try {
    const stakeCallings = db.getStakeCallings ? db.getStakeCallings(stakeId) : [];
    for (const c of stakeCallings) {
      if (c.status === 'active' && c.memberId && c.title?.trim()) {
        registerEligibleLeader('estaca', c.title.trim(), undefined, c.memberId);
      }
    }
  } catch {}

  // 2. Bispados e 3. Presidências de Quórum das unidades da Estaca
  for (const unit of activeUnits) {
    try {
      const unitCallings = db.getUnitCallings ? db.getUnitCallings(unit.id) : [];
      for (const c of unitCallings) {
        const orgNorm = normalizeLookup(c.organization);
        const subtopicNorm = normalizeLookup(c.subtopic);
        const titleNorm = normalizeLookup(c.title);

        if (isBishopricCalling(orgNorm, subtopicNorm, titleNorm)) {
          registerEligibleLeader('bispado', c.title, unit.id, c.memberId, c.memberName);
        } else if (isQuorumPresidencyCalling(orgNorm, subtopicNorm, titleNorm)) {
          registerEligibleLeader('quorum', c.title, unit.id, c.memberId, c.memberName);
        }
      }
    } catch {}

    try {
      const profile = db.getUnitProfile ? db.getUnitProfile(unit.id) : undefined;
      if (profile?.leadership) {
        for (const group of profile.leadership) {
          const orgNorm = normalizeLookup(group.groupName);
          for (const pos of group.positions || []) {
            if (pos.isOpen || isPlaceholderCallingName(pos.name)) continue;
            const titleNorm = normalizeLookup(pos.title);
            if (isBishopricCalling(orgNorm, '', titleNorm)) {
              registerEligibleLeader('bispado', pos.title, unit.id, pos.memberId, pos.name);
            } else if (isQuorumPresidencyCalling(orgNorm, '', titleNorm)) {
              registerEligibleLeader('quorum', pos.title, unit.id, pos.memberId, pos.name);
            }
          }
        }
      }
    } catch {}
  }

  const items: StakeLeadershipBirthdayItem[] = [];
  const countsByCategory: Record<StakeLeadershipBirthdayCategory, number> = {
    estaca: 0,
    bispado: 0,
    quorum: 0,
  };

  for (const acc of leaderMap.values()) {
    const parsed = parseMemberBirthData(acc.member);
    if (!parsed.day || !parsed.month) continue;

    const thisYearBDay = new Date(today.getFullYear(), parsed.month - 1, parsed.day);
    const nextBDay =
      thisYearBDay < today
        ? new Date(today.getFullYear() + 1, parsed.month - 1, parsed.day)
        : thisYearBDay;

    const daysUntilBirthday = Math.round(
      (nextBDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    const isToday = daysUntilBirthday === 0;
    const isTomorrow = daysUntilBirthday === 1;
    const isThisWeek = isWithinInterval(nextBDay, { start: weekStart, end: weekEnd });

    const categories = Array.from(acc.categories).sort(
      (a, b) => BIRTHDAY_CATEGORY_PRIORITY[a] - BIRTHDAY_CATEGORY_PRIORITY[b]
    );
    const primaryCategory = categories[0];

    for (const cat of categories) {
      countsByCategory[cat] += 1;
    }

    const displayDate = isToday
      ? 'Hoje'
      : isTomorrow
      ? 'Amanhã'
      : `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}`;

    items.push({
      memberId: acc.member.id,
      fullName: acc.member.fullName,
      phone: acc.member.phone,
      unitId: acc.member.unitId,
      unitName: acc.unitName,
      category: primaryCategory,
      categories,
      categoryLabel: BIRTHDAY_CATEGORY_LABELS[primaryCategory],
      callingTitle: acc.callings[0],
      callings: acc.callings,
      birthDay: parsed.day,
      birthMonth: parsed.month,
      birthYear: parsed.year,
      age: calculateAge(acc.member),
      daysUntilBirthday,
      isToday,
      isTomorrow,
      isThisWeek,
      displayDate,
    });
  }

  items.sort((a, b) => {
    if (a.daysUntilBirthday !== b.daysUntilBirthday) {
      return a.daysUntilBirthday - b.daysUntilBirthday;
    }
    return a.fullName.localeCompare(b.fullName, 'pt-BR');
  });

  return {
    items,
    upcomingPreview: items.slice(0, 3),
    thisWeekCount: items.filter((i) => i.isThisWeek).length,
    countsByCategory,
  };
}

import {
  differenceInCalendarMonths,
  format,
  getMonth,
  getYear,
  parseISO,
  subDays,
  subMonths,
} from 'date-fns';
import { db } from '../storage';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  StakeCalling,
  Unit,
  UnitCalling,
  UnitFamily,
  UnitGroup,
} from '../types';
import {
  calculateOrgAverages,
  ConsolidatedDateResult,
  getCompletedSessions,
  classifyParticipation,
  isCompleted,
  isNoMeeting,
} from './core';
import { getConsolidatedPeriodResults } from './consolidated-attendance';
import {
  calculateFamilyAttendanceSummary,
  FamilyAttendanceSummary,
} from './family-attendance';
import {
  calculateNewMemberRetention,
  formatCohortLabels,
  formatStakeUnitRetentionSummary,
  getMemberBaptismDate,
  MonthlyCohortSummary,
  NewMemberRetentionPeriod,
  NewMemberRetentionResult,
  StakeUnitRetentionSummary,
} from './new-member-retention';
import { getUnitAnalytics, SundayStatusItem } from './unit-metrics';
import { getPriorNominalPresence } from './attendance-eligibility';
import { getAttendanceComparison, type AttendanceComparison, type AttendanceComparisonRow } from './attendance-comparison';
import type {
  AbsentMember,
  DropMember,
  ReturnedMember,
} from '../services/retention';
import { getActivityMeetingsWindowForStake } from '../services/stake-system-settings';
import {
  calculateAaronicPriesthoodAnalytics,
  calculateUnitCallingsAnalytics,
} from './callings-and-priesthood';
import { resolveAttendanceGroupFromSnapshot } from '../utils';

export type StakePeriodType = 'year' | 'quarter' | 'month';

export interface StakeAnalyticsFilters {
  year: number;
  periodType: StakePeriodType;
  quarter: number; // 1..4
  month: number; // 0..11
  selectedUnitId?: string; // 'all' ou unitId específico
  allowedUnitIds?: string[]; // Preparado para escopo delegado do SUMO Conselho
  retentionFilter?: string; // 'last-12-months' | 'prev-12-months' | 'year-YYYY'
}

export interface StakeAnalyticsInput {
  stakeId: string;
  units: Unit[];
  members: Member[];
  groupsByUnit: Record<string, UnitGroup[]>;
  sessionsByUnit: Record<string, AttendanceSession[]>;
  getRecordsForSession: (sessionId: string) => AttendanceRecord[];
  familiesByUnit: Record<string, UnitFamily[]>;
  unitCallingsByUnit: Record<string, UnitCalling[]>;
  stakeCallings?: StakeCalling[];
}

export type StakeAnalyticsStore = Pick<
  typeof db,
  | 'getUnitsByStake'
  | 'getMembers'
  | 'getGroupsForUnit'
  | 'getAllSessionsForUnit'
  | 'getRecordsForSession'
  | 'getVisibleFamilies'
  | 'getUnitCallings'
  | 'getStakeCallings'
>;

export interface StakePeriodSummary {
  avg: number;
  completeAvg: number | null;
  completeSundaysCount: number;
  prevAvg: number | null;
  avgDiff: number | null;
  unique: number;
  sundaysCount: number;
  expectedUnitsCount: number;
  incompleteSundaysCount: number;
  launchCompletionRate: number | null;
}

export interface StakeUnitParticipationItem {
  unitId: string;
  unitName: string;
  isActive: boolean;
  hasLinkedGroups: boolean;
  linkedGroupsCount: number;
  meetingsCount: number;
  avg: number;
  prevAvg: number | null;
  avgDiff: number | null;
  unique: number;
  noMeetingCount: number;
  notRecordedCount: number;
  recordedSundays: number;
  expectedSundays: number;
  comparableChange: number | null;
  trend: AttendanceComparisonRow[];
}

export interface StakeEvolutionPoint {
  label: string;
  dateStr: string;
  fullDate: string;
  Total: number;
  Membros: number;
  Visitantes: number;
  Transmissão: number;
  total: number;
  membros: number;
  amigos: number;
  transmissao: number;
  diffTotal: number;
  prevTotal: number;
  diffMembros: number;
  prevMembros: number;
  diffVisitantes: number;
  prevVisitantes: number;
  diffTransmissao: number;
  prevTransmissao: number;
  completedUnitsCount: number;
  recordedUnitsCount: number;
  expectedUnitsCount: number;
  isIncomplete: boolean;
}

export interface StakeUnitAlertsItem {
  unitId: string;
  unitName: string;
  noRecentPresence: number;
  dropRecent: number;
  returnedRecent: number;
}

export interface StakeAlertsSummary {
  noRecentPresence: number;
  dropRecent: number;
  returnedRecent: number;
  byUnit: StakeUnitAlertsItem[];
  // Preenchido quando filtrado em uma única unidade (drill-down direto)
  nominal?: {
    absent4PlusMembers: AbsentMember[];
    dropMembers: DropMember[];
    returnedMembers: ReturnedMember[];
  };
}

export type ConstancyBucketKey =
  | 'Alta constância'
  | 'Constância variável'
  | 'Baixa constância'
  | 'Sem participação recente';

export interface StakeUnitConstancyItem {
  unitId: string;
  unitName: string;
  highCount: number;
  variableCount: number;
  lowCount: number;
  noRecentCount: number;
  totalClassified: number;
}

export interface StakeConstancySummary {
  counts: Record<ConstancyBucketKey, number>;
  percentages: Record<ConstancyBucketKey, number>;
  totalClassified: number;
  membersWithoutBase: number;
  neverAttendedCount: number;
  byUnit: StakeUnitConstancyItem[];
}

export interface StakeDistributionSummary {
  presencesCountArr: Array<{ count: number; members: number }>;
  activePresencesCountArr: Array<{ count: number; members: number }>;
  zeroPresenceCount: number;
  memberIdsByCount: Record<number, string[]>;
}

export interface StakePeriodInsightsSummary {
  both: number;
  onlyFirst: number;
  onlySecond: number;
  bothIds: string[];
  onlyFirstIds: string[];
  onlySecondIds: string[];
  firstDates: string[];
  secondDates: string[];
  continuityPercent: number | null;
}

export interface StakeOrgUnitBreakdown {
  unitId: string;
  unitName: string;
  avg: number;
  totalMembers: number;
  percent: number;
  totalPresent: number;
  opportunityCount: number;
}

export interface StakeOrgAttendanceItem {
  name: string;
  originalName: string;
  hasBase: boolean;
  avg: number;
  totalMembers: number;
  percent: number;
  totalPresent: number;
  opportunityCount: number;
  sessionsCount: number;
  byUnit: StakeOrgUnitBreakdown[];
}

export interface StakeRetentionOverviewResult {
  period: NewMemberRetentionPeriod;
  hasMoreThan12MonthsOfRecords: boolean;
  filterOptions: { value: string; label: string; subtitle: string }[];
  totalBaptized: number;
  activeCount: number;
  inactiveCount: number;
  retentionRate: number;
  consideredMeetingsCount: number;
  activityMeetingsWindow?: number;
  units: StakeUnitRetentionSummary[];
  monthlyCohorts: MonthlyCohortSummary[];
  nominalList: NewMemberRetentionResult['nominalList'];
}

export interface StakeAaronicUnitItem {
  unitId: string;
  unitName: string;
  totalMen: number;
  withPriesthoodCount: number;
  withoutPriesthoodCount: number;
  percentage: number;
  awaitingMembers: Member[];
  withPriesthoodMembers: Member[];
}

export interface StakeAaronicPriesthoodSummary {
  totalMen: number;
  withPriesthoodCount: number;
  withoutPriesthoodCount: number;
  percentage: number;
  byUnit: StakeAaronicUnitItem[];
}

export interface StakeUnitFamilyItem {
  unitId: string;
  unitName: string;
  totalFamilies: number;
  registeredFamiliesCount: number;
  hasSessionsInPeriod: boolean;
  totalMembers: number;
  plenasCount: number;
  parciaisCount: number;
  ausentesCount: number;
  plenasPercentage: number;
}

export interface StakeFamilyAttendanceSummary {
  totalFamilies: number;
  totalMembersInFamilies: number;
  plenasCount: number;
  parciaisCount: number;
  ausentesCount: number;
  plenasPercentage: number;
  parciaisPercentage: number;
  ausentesPercentage: number;
  byUnit: StakeUnitFamilyItem[];
  // Detalhe das famílias quando filtrado em 1 unidade
  singleUnitSummary: FamilyAttendanceSummary | null;
}

export interface StakeUnitCallingsItem {
  unitId: string;
  unitName: string;
  totalCallings: number;
  occupiedCallings: number;
  vacantCallings: number;
  occupancyRate: number;
  uniquePresentMembers: number;
  membersWithCallingCount: number;
  membersWithMultipleCallingsCount: number;
  presentWithoutCallingCount: number;
  unmatchedOccupiedCallingsCount?: number;
}

export interface StakeCallingsSummary {
  totalCallings: number;
  occupiedCallings: number;
  vacantCallings: number;
  occupancyRate: number;
  uniquePresentMembers: number;
  membersWithCallingCount: number;
  membersWithMultipleCallingsCount: number;
  presentWithoutCallingCount: number;
  unmatchedOccupiedCallingsCount?: number;
  stakeActiveCallingsCount: number;
  byUnit: StakeUnitCallingsItem[];
}

export interface StakeUnitQualityItem {
  unitId: string;
  unitName: string;
  isActive: boolean;
  completed: number;
  noMeeting: number;
  notRecorded: number;
  avgDifference: string;
  partial: number;
  manualComparisons: number;
  manualDifferenceSum: number;
  sundaysDetail: SundayStatusItem[];
}

export interface StakeQualitySummary {
  completed: number;
  noMeeting: number;
  notRecorded: number;
  avgDifference: string;
  avgDifferencePercent: string;
  partial: number;
  manualComparisons: number;
  completedSessions: number;
  sessionsWithManualCount: number;
  sessionsWithNominalList: number;
  recordedLocations: number;
  expectedLocations: number;
  completionRate: number | null;
  sundaysDates: string[];
  byUnit: StakeUnitQualityItem[];
}

export interface StakeAnalyticsResult {
  stakeId: string;
  isSingleUnitFilter: boolean;
  selectedUnit: Unit | null;
  availableYears: number[];
  unitsInScope: Unit[];
  activeUnitsCount: number;
  hasInactiveUnitsInPeriod: boolean;
  summary: StakePeriodSummary;
  unitBreakdown: StakeUnitParticipationItem[];
  evolutionChart: StakeEvolutionPoint[];
  comparison: AttendanceComparison;
  alerts: StakeAlertsSummary;
  constancy: StakeConstancySummary;
  distribution: StakeDistributionSummary;
  periodInsights: StakePeriodInsightsSummary | null;
  organizationAttendance: {
    items: StakeOrgAttendanceItem[];
    naoDefinidoCount: number;
    classifiedPresent: number;
  };
  newMemberRetention: StakeRetentionOverviewResult;
  aaronicPriesthood: StakeAaronicPriesthoodSummary;
  familyAttendance: StakeFamilyAttendanceSummary;
  unitCallings: StakeCallingsSummary;
  quality: StakeQualitySummary;
}

const CANONICAL_ORG_ORDER = [
  'Primária',
  'Moças',
  'Quóruns do Sacerdócio Aarônico',
  'Sociedade de Socorro',
  'Quórum de élderes',
];

function getPeriodBounds(
  year: number,
  periodType: StakePeriodType,
  quarter: number,
  month: number
): { startD: Date; endD: Date; prevYear: number; prevQuarter: number; prevMonth: number } {
  let prevYear = year;
  let prevQuarter = quarter;
  let prevMonth = month;

  if (periodType === 'month') {
    if (month === 0) {
      prevMonth = 11;
      prevYear -= 1;
    } else {
      prevMonth -= 1;
    }
    return {
      startD: new Date(year, month, 1),
      endD: new Date(year, month + 1, 0),
      prevYear,
      prevQuarter,
      prevMonth,
    };
  }

  if (periodType === 'quarter') {
    if (quarter === 1) {
      prevQuarter = 4;
      prevYear -= 1;
    } else {
      prevQuarter -= 1;
    }
    return {
      startD: new Date(year, (quarter - 1) * 3, 1),
      endD: new Date(year, quarter * 3, 0),
      prevYear,
      prevQuarter,
      prevMonth,
    };
  }

  return {
    startD: new Date(year, 0, 1),
    endD: new Date(year, 11, 31),
    prevYear: year - 1,
    prevQuarter,
    prevMonth,
  };
}

function filterSessionsByPeriod(
  sessions: readonly AttendanceSession[],
  year: number,
  periodType: StakePeriodType,
  quarter: number,
  month: number
): AttendanceSession[] {
  return sessions.filter((s) => {
    if (!s.sessionDate) return false;
    const d = parseISO(s.sessionDate);
    if (getYear(d) !== year) return false;
    const m = getMonth(d);
    if (periodType === 'month') return m === month;
    if (periodType === 'quarter') return Math.floor(m / 3) + 1 === quarter;
    return true;
  });
}

function resolveRetentionMeta(
  allCompletedDates: string[],
  retentionFilter: string
): {
  hasMoreThan12MonthsOfRecords: boolean;
  filterOptions: { value: string; label: string; subtitle: string }[];
  periodOverride?: Partial<NewMemberRetentionPeriod>;
} {
  if (allCompletedDates.length === 0) {
    return {
      hasMoreThan12MonthsOfRecords: false,
      filterOptions: [
        {
          value: 'last-12-months',
          label: 'Últimos 12 meses',
          subtitle: 'Batizados nos últimos 12 meses',
        },
      ],
    };
  }

  const sorted = [...allCompletedDates].sort();
  const distinctMonths = new Set(sorted.map((d) => d.substring(0, 7)));
  const earliest = parseISO(sorted[0]);
  const latest = parseISO(sorted[sorted.length - 1]);
  const monthsDiff = Math.abs(differenceInCalendarMonths(latest, earliest));
  const hasMore = distinctMonths.size > 12 || monthsDiff > 12;

  const filterOptions: { value: string; label: string; subtitle: string }[] = [
    {
      value: 'last-12-months',
      label: 'Últimos 12 meses',
      subtitle: 'Batizados nos últimos 12 meses',
    },
  ];

  if (hasMore) {
    filterOptions.push({
      value: 'prev-12-months',
      label: '12 meses anteriores',
      subtitle: 'Batizados nos 12 meses anteriores',
    });

    const yearsWithRecords = Array.from(
      new Set(sorted.map((d) => parseInt(d.substring(0, 4), 10)))
    ).sort((a, b) => b - a);

    yearsWithRecords.forEach((yr) => {
      filterOptions.push({
        value: `year-${yr}`,
        label: `Ano de ${yr}`,
        subtitle: `Batizados em ${yr}`,
      });
    });
  }

  let periodOverride: Partial<NewMemberRetentionPeriod> | undefined;
  if (hasMore && retentionFilter === 'prev-12-months') {
    const today = new Date();
    periodOverride = {
      startDate: format(subMonths(today, 24), 'yyyy-MM-dd'),
      endDate: format(subDays(subMonths(today, 12), 1), 'yyyy-MM-dd'),
    };
  } else if (hasMore && retentionFilter.startsWith('year-')) {
    const yr = parseInt(retentionFilter.replace('year-', ''), 10);
    if (!isNaN(yr)) {
      periodOverride = {
        startDate: `${yr}-01-01`,
        endDate: `${yr}-12-31`,
      };
    }
  }

  return {
    hasMoreThan12MonthsOfRecords: hasMore,
    filterOptions,
    periodOverride,
  };
}

interface StakeDateAggregation {
  date: string;
  uniquePresentMemberIds: Set<string>;
  totalNominalPresent: number;
  totalVisitors: number;
  totalOnline: number;
  totalParticipation: number;
  numericOnlyTotal: number;
  isStakeConference: boolean;
  completedUnitsCount: number;
  recordedUnitsCount: number;
  expectedUnitsCount: number;
  isIncomplete: boolean;
  meetingScope: string;
}

function aggregateConsolidatedDatesAcrossUnits(
  unitConsolidatedList: Array<{ unitId: string; results: ConsolidatedDateResult[] }>,
  qualityByUnit: Map<string, Map<string, SundayStatusItem>>,
  expectedUnits: Unit[]
): StakeDateAggregation[] {
  const byDate = new Map<string, ConsolidatedDateResult[]>();

  for (const { results } of unitConsolidatedList) {
    for (const res of results) {
      const list = byDate.get(res.date) || [];
      list.push(res);
      byDate.set(res.date, list);
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  const expectedCount = expectedUnits.length;

  return sortedDates.map((date) => {
    const results = byDate.get(date) || [];
    const uniquePresentMemberIds = new Set<string>();
    let physicalWithoutNominalList = 0;
    let totalVisitors = 0;
    let totalOnline = 0;
    const completedUnitIds = new Set<string>();

    for (const res of results) {
      res.uniquePresentMemberIds.forEach((id) => uniquePresentMemberIds.add(id));
      physicalWithoutNominalList += res.totalPhysicalPresent - res.totalNominalPresent - res.totalVisitors;
      totalVisitors += res.totalVisitors || 0;
      totalOnline += res.totalOnline || 0;
      completedUnitIds.add(res.unitId);
    }

    let recordedUnitsCount = 0;
    for (const unit of expectedUnits) {
      const status = qualityByUnit.get(unit.id)?.get(date);
      if (status && status.status !== 'not_recorded' && status.pendingLocationNames.length === 0) {
        recordedUnitsCount++;
      }
    }

    const meetingScope = JSON.stringify(results.map(result => [
      result.unitId, qualityByUnit.get(result.unitId)?.get(date)?.meetingScope,
    ]).sort(([first], [second]) => (first ?? '').localeCompare(second ?? '')));

    const totalNominalPresent = uniquePresentMemberIds.size;
    const totalParticipation = totalNominalPresent + physicalWithoutNominalList + totalVisitors + totalOnline;
    const isStakeConference = results.some((res) => Boolean(res.isStakeConference));

    return {
      date,
      uniquePresentMemberIds,
      totalNominalPresent,
      totalVisitors,
      totalOnline,
      totalParticipation,
      numericOnlyTotal: physicalWithoutNominalList,
      isStakeConference,
      completedUnitsCount: completedUnitIds.size,
      recordedUnitsCount,
      expectedUnitsCount: expectedCount,
      meetingScope,
      isIncomplete: expectedCount > 0 && recordedUnitsCount < expectedCount,
    };
  });
}

/**
 * Calcula todos os indicadores consolidados da Estaca e o detalhamento por unidade.
 * Função pura: não acessa localStorage diretamente, facilitando testes e futura migração para backend.
 */
export function computeStakeAnalytics(
  input: StakeAnalyticsInput,
  filters: StakeAnalyticsFilters
): StakeAnalyticsResult {
  const {
    stakeId,
    units,
    members,
    groupsByUnit,
    sessionsByUnit,
    getRecordsForSession,
    familiesByUnit,
    unitCallingsByUnit,
    stakeCallings = [],
  } = input;

  const {
    year,
    periodType,
    quarter,
    month,
    selectedUnitId = 'all',
    allowedUnitIds,
    retentionFilter = 'last-12-months',
  } = filters;

  const currentYear = new Date().getFullYear();

  // 1. Filtrar unidades da Estaca respeitando escopo permitido (ex: SUMO Conselho) e ordem alfabética
  const allowedSet =
    allowedUnitIds !== undefined ? new Set(allowedUnitIds) : null;

  const allStakeUnits = [...units]
    .filter((u) => !allowedSet || allowedSet.has(u.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // Anos disponíveis em todas as unidades da Estaca
  const yearSet = new Set<number>([currentYear]);
  const allCompletedDatesGlobal: string[] = [];

  for (const unit of allStakeUnits) {
    const unitSessions = sessionsByUnit[unit.id] || [];
    for (const s of unitSessions) {
      if (s.sessionDate && s.sessionDate.length >= 4) {
        const yr = parseInt(s.sessionDate.substring(0, 4), 10);
        if (!isNaN(yr)) yearSet.add(yr);
        if (isCompleted(s)) {
          allCompletedDatesGlobal.push(s.sessionDate);
        }
      }
    }
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  // 2. Limites do período selecionado e do período anterior
  const { startD, endD, prevYear, prevQuarter, prevMonth } = getPeriodBounds(
    year,
    periodType,
    quarter,
    month
  );

  // 3. Definir quais unidades entram no recorte:
  //    - Todas as unidades ativas;
  //    - Unidades inativas somente se tiverem sessões no período (ou no anterior), preservando histórico pós-reorganização.
  const isSingleUnitFilter =
    Boolean(selectedUnitId) &&
    selectedUnitId !== 'all' &&
    allStakeUnits.some((u) => u.id === selectedUnitId);
  const selectedUnit = isSingleUnitFilter
    ? allStakeUnits.find((u) => u.id === selectedUnitId) || null
    : null;

  const candidateUnits = isSingleUnitFilter && selectedUnit ? [selectedUnit] : allStakeUnits;

  const previousPeriod = getPeriodBounds(prevYear, periodType, prevQuarter, prevMonth);
  const previousBounds = { start: previousPeriod.startD, end: previousPeriod.endD };

  const unitsInScope = candidateUnits.filter((unit) => {
    if (unit.active !== false) return true;
    const unitSessions = sessionsByUnit[unit.id] || [];
    const hasCurrentSessions =
      filterSessionsByPeriod(unitSessions, year, periodType, quarter, month).some(
        (s) => isCompleted(s) || isNoMeeting(s)
      );
    return hasCurrentSessions;
  });

  const activeUnitsInScope = unitsInScope.filter((u) => u.active !== false);
  const hasInactiveUnitsInPeriod = unitsInScope.some((u) => u.active === false);

  // Índices rápidos de membros por ID e por unidade
  const memberById = new Map<string, Member>();
  const membersByUnitId = new Map<string, Member[]>();
  for (const m of members) {
    memberById.set(m.id, m);
    const list = membersByUnitId.get(m.unitId) || [];
    list.push(m);
    membersByUnitId.set(m.unitId, list);
  }

  // 4. Rodar analytics por unidade (reutilizando integralmente getUnitAnalytics)
  const perUnitData = unitsInScope.map((unit) => {
    const allUnitSessions = [...(sessionsByUnit[unit.id] || [])].sort((a, b) =>
      a.sessionDate.localeCompare(b.sessionDate)
    );
    const periodSessions = filterSessionsByPeriod(
      allUnitSessions,
      year,
      periodType,
      quarter,
      month
    );
    const completedPeriodSessions = getCompletedSessions(periodSessions);
    const prevFilteredSessions = filterSessionsByPeriod(
      allUnitSessions,
      prevYear,
      periodType,
      prevQuarter,
      prevMonth
    );

    const unitGroups = groupsByUnit[unit.id] || [];
    const currentUnitMembers = membersByUnitId.get(unit.id) || [];

    const unitAnalytics = getUnitAnalytics(
      completedPeriodSessions,
      prevFilteredSessions,
      allUnitSessions,
      unit.id,
      startD,
      endD,
      getRecordsForSession,
      currentUnitMembers,
      unitGroups,
      unit.name,
      previousBounds,
    );

    return {
      unit,
      unitGroups,
      allUnitSessions,
      periodSessions,
      completedPeriodSessions,
      currentUnitMembers,
      unitAnalytics,
      prevConsolidatedResults: unitAnalytics.previousConsolidatedResults,
    };
  });

  // Incluir unidades inativas que tiveram sessões no período anterior para não inflar avgDiff após reorganizações
  const unitsInScopeIds = new Set(unitsInScope.map((u) => u.id));
  const inactivePrevUnitEntries = candidateUnits
    .filter((u) => !unitsInScopeIds.has(u.id))
    .map((unit) => {
      const allUnitSessions = [...(sessionsByUnit[unit.id] || [])];
      const prevFilteredSessions = filterSessionsByPeriod(
        allUnitSessions,
        prevYear,
        periodType,
        prevQuarter,
        prevMonth
      );
      const completedPrev = getCompletedSessions(prevFilteredSessions);
      if (completedPrev.length === 0) return null;
      const unitGroups = groupsByUnit[unit.id] || [];
      const unitMembers = membersByUnitId.get(unit.id) || [];
      return {
        unitId: unit.id,
        results: getConsolidatedPeriodResults(
          completedPrev,
          unit.id,
          allUnitSessions,
          getRecordsForSession,
          unitMembers,
          unitGroups
        ),
      };
    })
    .filter((entry): entry is { unitId: string; results: ConsolidatedDateResult[] } => entry !== null);

  // 5. Consolidar domingos da Estaca (deduplicando membros transferidos entre unidades na mesma data)
  const expectedUnitsForCoverage =
    activeUnitsInScope.length > 0 ? activeUnitsInScope : unitsInScope;

  const consolidatedByUnitAndDate = new Map(perUnitData.map(({ unit, unitAnalytics }) => [
    unit.id, new Map(unitAnalytics.consolidatedResults.map(day => [day.date, day])),
  ]));
  const currentQualityByUnit = new Map(perUnitData.map(({ unit, unitAnalytics }) => [
    unit.id, new Map(unitAnalytics.quality.sundaysDetail.map(day => [day.date, day])),
  ]));
  const previousQualityByUnit = new Map(perUnitData.map(({ unit, unitAnalytics }) => [
    unit.id, new Map(unitAnalytics.previousQuality?.sundaysDetail.map(day => [day.date, day])),
  ]));

  const stakeDates = aggregateConsolidatedDatesAcrossUnits(
    perUnitData.map((d) => ({
      unitId: d.unit.id,
      results: d.unitAnalytics.consolidatedResults,
    })),
    currentQualityByUnit,
    expectedUnitsForCoverage
  );

  const prevStakeDates = aggregateConsolidatedDatesAcrossUnits(
    [
      ...perUnitData.map((d) => ({
        unitId: d.unit.id,
        results: d.prevConsolidatedResults,
      })),
      ...inactivePrevUnitEntries,
    ],
    previousQualityByUnit,
    expectedUnitsForCoverage
  );

  const sundaysCount = stakeDates.length;
  const totalParticipationSum = stakeDates.reduce((acc, d) => acc + d.totalParticipation, 0);
  const avg = sundaysCount > 0 ? Math.round(totalParticipationSum / sundaysCount) : 0;
  const completeStakeDates = stakeDates.filter((d) => !d.isIncomplete);
  const completeSundaysCount = completeStakeDates.length;
  const completeAvg =
    completeSundaysCount > 0
      ? Math.round(
          completeStakeDates.reduce((acc, d) => acc + d.totalParticipation, 0) /
            completeSundaysCount
        )
      : null;

  const globalUniqueMemberIds = new Set<string>();
  stakeDates.forEach((d) =>
    d.uniquePresentMemberIds.forEach((id) => globalUniqueMemberIds.add(id))
  );

  const incompleteSundaysCount = stakeDates.filter((d) => d.isIncomplete).length;

  // 6. Qualidade dos registros (calculada antes do resumo para preencher launchCompletionRate)
  const allPastSundaysSet = new Set<string>();
  perUnitData.forEach((d) => {
    d.unitAnalytics.quality.sundaysDetail?.forEach((sun) => allPastSundaysSet.add(sun.date));
  });
  const sundaysDates = Array.from(allPastSundaysSet).sort((a, b) => a.localeCompare(b));

  let qualityCompleted = 0;
  let qualityNoMeeting = 0;
  let qualityNotRecorded = 0;
  let diffSum = 0;
  let diffPercentSum = 0;
  let diffCount = 0;
  let qualityPartial = 0;
  let completedSessions = 0;
  let sessionsWithManualCount = 0;
  let sessionsWithNominalList = 0;
  let recordedLocations = 0;
  let expectedLocations = 0;

  const qualityByUnit: StakeUnitQualityItem[] = perUnitData.map((d) => {
    const q = d.unitAnalytics.quality;
    qualityCompleted += q.completed;
    qualityNoMeeting += q.noMeeting;
    qualityNotRecorded += q.notRecorded;

    qualityPartial += q.partial;
    diffSum += q.manualDifferenceSum;
    diffPercentSum += q.manualDifferencePercentSum ?? 0;
    diffCount += q.manualComparisons;
    completedSessions += q.completedSessions;
    sessionsWithManualCount += q.sessionsWithManualCount;
    sessionsWithNominalList += q.sessionsWithNominalList;
    recordedLocations += q.recordedLocations ?? 0;
    expectedLocations += q.expectedLocations ?? 0;

    return {
      unitId: d.unit.id,
      unitName: d.unit.name,
      isActive: d.unit.active !== false,
      completed: q.completed,
      noMeeting: q.noMeeting,
      notRecorded: q.notRecorded,
      avgDifference: q.avgDifference,
      partial: q.partial,
      manualComparisons: q.manualComparisons,
      manualDifferenceSum: q.manualDifferenceSum,
      sundaysDetail: q.sundaysDetail || [],
    };
  });

  const totalQualitySlots = qualityCompleted + qualityNoMeeting + qualityNotRecorded;
  const launchCompletionRate =
    totalQualitySlots > 0
      ? Math.round(((qualityCompleted + qualityNoMeeting - qualityPartial) / totalQualitySlots) * 100)
      : null;

  const toComparisonPoints = (days: StakeDateAggregation[]) => days.map(day => ({
    date: day.date,
    total: day.totalParticipation,
    membros: day.totalNominalPresent,
    amigos: day.totalVisitors,
    transmissao: day.totalOnline,
    conferencia: day.numericOnlyTotal,
    isStakeConference: day.isStakeConference,
    isIncomplete: day.isIncomplete,
    meetingScope: day.meetingScope,
  }));
  const observedByDate = new Set(stakeDates.map(day => day.date));
  const comparison = getAttendanceComparison(
    { start: startD, end: endD },
    previousBounds,
    toComparisonPoints(stakeDates),
    toComparisonPoints(prevStakeDates),
    sundaysDates.map(date => ({
      date,
      status: observedByDate.has(date) ? 'completed' : expectedUnitsForCoverage
        .every(unit => currentQualityByUnit.get(unit.id)?.get(date)?.status === 'no_meeting')
        ? 'no_meeting' : 'not_recorded',
    })),
  );

  const summary: StakePeriodSummary = {
    avg,
    completeAvg,
    completeSundaysCount,
    prevAvg: comparison.previousAverage === null ? null : Math.round(comparison.previousAverage),
    avgDiff: comparison.percentChange,
    unique: globalUniqueMemberIds.size,
    sundaysCount,
    expectedUnitsCount: expectedUnitsForCoverage.length,
    incompleteSundaysCount,
    launchCompletionRate,
  };

  // 7. Participação por Unidade (ordem alfabética, sem ranking punitivo)
  const unitBreakdown: StakeUnitParticipationItem[] = perUnitData.map((d) => {
    const activeGroups = d.unitGroups.filter((g) => g.status === 'active');
    return {
      unitId: d.unit.id,
      unitName: d.unit.name,
      isActive: d.unit.active !== false,
      hasLinkedGroups:
        activeGroups.length > 0 ||
        d.unitAnalytics.meetingBreakdown.some((b) => !b.isMainMeeting && b.meetingsCount > 0),
      linkedGroupsCount: activeGroups.length,
      meetingsCount: d.unitAnalytics.summary.count,
      avg: d.unitAnalytics.summary.avg,
      prevAvg: d.unitAnalytics.comparison?.previousAverage == null ? null : Math.round(d.unitAnalytics.comparison.previousAverage),
      avgDiff: d.unitAnalytics.comparison?.percentChange ?? null,
      unique: d.unitAnalytics.summary.unique,
      noMeetingCount: d.unitAnalytics.quality.noMeeting,
      notRecordedCount: d.unitAnalytics.quality.notRecorded,
      recordedSundays: d.unitAnalytics.quality.completed + d.unitAnalytics.quality.noMeeting - d.unitAnalytics.quality.partial,
      expectedSundays: d.unitAnalytics.quality.sundaysDetail.length,
      comparableChange: d.unitAnalytics.comparison?.percentChange ?? null,
      trend: d.unitAnalytics.comparison?.rows ?? [],
    };
  });

  // 8. Evolução no período (para AttendanceTrendChart)
  const evolutionChart: StakeEvolutionPoint[] = stakeDates.map((d, index, arr) => {
    let diffTotal = 0;
    let diffMembros = 0;
    let diffVisitantes = 0;
    let diffTransmissao = 0;
    let prevTotal = 0;
    let prevMembros = 0;
    let prevVisitantes = 0;
    let prevTransmissao = 0;

    if (index > 0) {
      const prev = arr[index - 1];
      prevTotal = prev.totalParticipation;
      prevMembros = prev.totalNominalPresent;
      prevVisitantes = prev.totalVisitors;
      prevTransmissao = prev.totalOnline;

      diffTotal = d.totalParticipation - prevTotal;
      diffMembros = d.totalNominalPresent - prevMembros;
      diffVisitantes = d.totalVisitors - prevVisitantes;
      diffTransmissao = d.totalOnline - prevTransmissao;
    }

    const label = d.date ? d.date.split('-').reverse().slice(0, 2).join('/') : '';

    return {
      label,
      dateStr: label,
      fullDate: d.date,
      Total: d.totalParticipation,
      Membros: d.totalNominalPresent,
      Visitantes: d.totalVisitors,
      Transmissão: d.totalOnline,
      total: d.totalParticipation,
      membros: d.totalNominalPresent,
      amigos: d.totalVisitors,
      transmissao: d.totalOnline,
      diffTotal,
      prevTotal,
      diffMembros,
      prevMembros,
      diffVisitantes,
      prevVisitantes,
      diffTransmissao,
      prevTransmissao,
      completedUnitsCount: d.completedUnitsCount,
      recordedUnitsCount: d.recordedUnitsCount,
      expectedUnitsCount: d.expectedUnitsCount,
      isIncomplete: d.isIncomplete,
    };
  });

  // 9. Para acompanhar agora (Alertas pastorais consolidados nas unidades ativas)
  const activePerUnitData = perUnitData.filter((d) => d.unit.active !== false);

  const alertsByUnit: StakeUnitAlertsItem[] = activePerUnitData.map((d) => ({
    unitId: d.unit.id,
    unitName: d.unit.name,
    noRecentPresence: d.unitAnalytics.alerts.absent4PlusMembers.length,
    dropRecent: d.unitAnalytics.alerts.dropMembers.length,
    returnedRecent: d.unitAnalytics.alerts.returnedMembers.length,
  }));

  const alerts: StakeAlertsSummary = {
    noRecentPresence: alertsByUnit.reduce((acc, u) => acc + u.noRecentPresence, 0),
    dropRecent: alertsByUnit.reduce((acc, u) => acc + u.dropRecent, 0),
    returnedRecent: alertsByUnit.reduce((acc, u) => acc + u.returnedRecent, 0),
    byUnit: alertsByUnit,
    nominal:
      isSingleUnitFilter && activePerUnitData.length === 1
        ? {
            absent4PlusMembers: activePerUnitData[0].unitAnalytics.alerts.absent4PlusMembers,
            dropMembers: activePerUnitData[0].unitAnalytics.alerts.dropMembers,
            returnedMembers: activePerUnitData[0].unitAnalytics.alerts.returnedMembers,
          }
        : undefined,
  };

  // 10. Constância no período e Distribuição de Presença (deduplicadas por memberId na Estaca)
  const constancyCounts: Record<ConstancyBucketKey, number> = {
    'Alta constância': 0,
    'Constância variável': 0,
    'Baixa constância': 0,
    'Sem participação recente': 0,
  };
  let stakeMembersWithoutBase = 0;
  let stakeNeverAttendedCount = 0;
  const distributionBuckets = new Map<number, number>();
  const distributionMemberIdsByCount: Record<number, string[]> = {};

  // Coletar todos os membros nominais pertencentes às unidades em escopo OU presentes nas datas da Estaca
  const scopeUnitIdSet = new Set(unitsInScope.map((u) => u.id));
  const nominalScopeMemberIds = new Set<string>();
  members.forEach((m) => {
    if (!m.isFriendOfChurch && scopeUnitIdSet.has(m.unitId)) {
      nominalScopeMemberIds.add(m.id);
    }
  });
  globalUniqueMemberIds.forEach((id) => {
    const m = memberById.get(id);
    if (!m || !m.isFriendOfChurch) {
      nominalScopeMemberIds.add(id);
    }
  });

  const minStakeDate = stakeDates.length > 0 ? stakeDates[0].date : null;
  const priorSessionsAll = minStakeDate
    ? candidateUnits.flatMap((u) =>
        getCompletedSessions((sessionsByUnit[u.id] || []).filter((s) => s.sessionDate < minStakeDate))
      )
    : [];

  const membersWithPriorPresence = getPriorNominalPresence(priorSessionsAll, getRecordsForSession, minStakeDate ?? undefined);
  const eligibleByDate = new Map<string, Set<string>>();
  const eligibleByUnit = new Map<string, Map<string, Set<string>>>();
  for (const d of perUnitData) {
    const roster = d.unitAnalytics.rosterByDate ?? new Map<string, Set<string>>();
    eligibleByUnit.set(d.unit.id, roster);
    for (const [date, ids] of roster) {
      const eligible = eligibleByDate.get(date) ?? new Set<string>();
      ids.forEach(id => eligible.add(id));
      eligibleByDate.set(date, eligible);
    }
  }

  for (const memberId of nominalScopeMemberIds) {
    if (stakeDates.length === 0) {
      stakeMembersWithoutBase++;
      continue;
    }

    let eligibleSundays = 0;
    let presentSundays = 0;

    for (const sd of stakeDates) {
      if (!eligibleByDate.get(sd.date)?.has(memberId)) continue;
      eligibleSundays++;
      if (sd.uniquePresentMemberIds.has(memberId)) presentSundays++;
    }

    if (eligibleSundays === 0) {
      stakeMembersWithoutBase++;
      continue;
    }

    distributionBuckets.set(presentSundays, (distributionBuckets.get(presentSundays) ?? 0) + 1);
    if (!distributionMemberIdsByCount[presentSundays]) {
      distributionMemberIdsByCount[presentSundays] = [];
    }
    distributionMemberIdsByCount[presentSundays].push(memberId);

    switch (classifyParticipation(presentSundays, eligibleSundays)) {
      case 'Frequente': constancyCounts['Alta constância']++; break;
      case 'Intermitente': constancyCounts['Constância variável']++; break;
      case 'Ocasional': constancyCounts['Baixa constância']++; break;
      case 'Sem presença':
        if (membersWithPriorPresence.has(memberId)) {
          constancyCounts['Sem participação recente']++;
        } else {
          stakeNeverAttendedCount++;
        }
        break;
    }
  }

  const distribution: StakeDistributionSummary = {
    presencesCountArr: [...distributionBuckets]
      .sort(([a], [b]) => b - a)
      .map(([count, membersCount]) => ({ count, members: membersCount })),
    activePresencesCountArr: [...distributionBuckets]
      .filter(([count]) => count >= 1)
      .sort(([a], [b]) => a - b)
      .map(([count, membersCount]) => ({ count, members: membersCount })),
    zeroPresenceCount: distributionBuckets.get(0) ?? 0,
    memberIdsByCount: distributionMemberIdsByCount,
  };

  // Participação nas duas metades do período (somente domingos completos da Estaca com registro nominal)
  const nominalCompleteStakeDates = completeStakeDates.filter(
    (d) => !(d.totalNominalPresent === 0 && d.numericOnlyTotal > 0)
  );
  let periodInsights: StakePeriodInsightsSummary | null = null;
  if (nominalCompleteStakeDates.length >= 2) {
    const half = Math.floor(nominalCompleteStakeDates.length / 2);
    const firstSlice = nominalCompleteStakeDates.slice(0, half);
    const secondSlice = nominalCompleteStakeDates.slice(half);
    const firstSet = new Set(firstSlice.flatMap((d) => Array.from(d.uniquePresentMemberIds)));
    const secondSet = new Set(secondSlice.flatMap((d) => Array.from(d.uniquePresentMemberIds)));
    const bothIds = [...firstSet].filter((id) => secondSet.has(id));
    const onlyFirstIds = [...firstSet].filter((id) => !secondSet.has(id));
    const onlySecondIds = [...secondSet].filter((id) => !firstSet.has(id));
    periodInsights = {
      both: bothIds.length,
      onlyFirst: onlyFirstIds.length,
      onlySecond: onlySecondIds.length,
      bothIds,
      onlyFirstIds,
      onlySecondIds,
      firstDates: firstSlice.map((d) => d.date),
      secondDates: secondSlice.map((d) => d.date),
      continuityPercent: firstSet.size > 0 ? Math.round((bothIds.length / firstSet.size) * 100) : null,
    };
  }

  const totalClassified =
    constancyCounts['Alta constância'] +
    constancyCounts['Constância variável'] +
    constancyCounts['Baixa constância'] +
    constancyCounts['Sem participação recente'];

  const constancyPercentages: Record<ConstancyBucketKey, number> = {
    'Alta constância':
      totalClassified > 0
        ? Math.round((constancyCounts['Alta constância'] / totalClassified) * 100)
        : 0,
    'Constância variável':
      totalClassified > 0
        ? Math.round((constancyCounts['Constância variável'] / totalClassified) * 100)
        : 0,
    'Baixa constância':
      totalClassified > 0
        ? Math.round((constancyCounts['Baixa constância'] / totalClassified) * 100)
        : 0,
    'Sem participação recente':
      totalClassified > 0
        ? Math.round((constancyCounts['Sem participação recente'] / totalClassified) * 100)
        : 0,
  };

  const constancyByUnit: StakeUnitConstancyItem[] = perUnitData.map((d) => {
    const p = d.unitAnalytics.retention.participationStats;
    const highCount = p['Alta constância'].length;
    const variableCount = p['Constância variável'].length;
    const lowCount = p['Baixa constância'].length;
    const noRecentCount = p['Sem participação recente'].length;
    return {
      unitId: d.unit.id,
      unitName: d.unit.name,
      highCount,
      variableCount,
      lowCount,
      noRecentCount,
      totalClassified: highCount + variableCount + lowCount + noRecentCount,
    };
  });

  // 11. Participação por Organização consolidada na Estaca
  const stakeSyntheticSessions: AttendanceSession[] = [];
  const stakeSyntheticRecords: AttendanceRecord[] = [];

  for (const sd of stakeDates) {
    const syntheticSessionId = `stake-consolidated-${sd.date}`;
    stakeSyntheticSessions.push({
      id: syntheticSessionId,
      unitId: stakeId,
      sessionDate: sd.date,
      visitorsCount: 0,
      onlineCount: 0,
      status: 'completed',
      createdAt: '',
      updatedAt: '',
    });

    // Para cada domingo, coletar todos os membros elegíveis (presentes ou ausentes) deduplicados por memberId
    const memberDayInfo = new Map<
      string,
      { present: boolean; sourceRecord?: AttendanceRecord }
    >();

    for (const d of perUnitData) {
      const res = consolidatedByUnitAndDate.get(d.unit.id)?.get(sd.date);
      if (!res) continue;

      const dayRecords = res.completedSessions.flatMap((s) => getRecordsForSession(s.id));
      const recordByMemberAndSession = new Map<string, AttendanceRecord>();
      dayRecords.forEach((r) => {
        recordByMemberAndSession.set(`${r.sessionId}:${r.memberId}`, r);
        if (!recordByMemberAndSession.has(r.memberId)) {
          recordByMemberAndSession.set(r.memberId, r);
        }
      });

      const eligibleNominalIds = eligibleByUnit.get(d.unit.id)?.get(sd.date) ?? new Set<string>();

      eligibleNominalIds.forEach((memberId) => {
        const mp = res.members[memberId];
        const existing = memberDayInfo.get(memberId);
        const rec =
          (mp?.selectedSessionId &&
            recordByMemberAndSession.get(`${mp.selectedSessionId}:${memberId}`)) ||
          recordByMemberAndSession.get(memberId);
        const isPresent = Boolean(mp?.present);

        if (!existing) {
          memberDayInfo.set(memberId, {
            present: isPresent,
            sourceRecord: rec,
          });
        } else if (isPresent && !existing.present) {
          memberDayInfo.set(memberId, {
            present: true,
            sourceRecord: rec || existing.sourceRecord,
          });
        }
      });
    }

    memberDayInfo.forEach((info, memberId) => {
      const mem = memberById.get(memberId);
      stakeSyntheticRecords.push({
        ...(info.sourceRecord || {
          memberNameSnapshot: mem?.fullName || memberId,
        }),
        id: `stake-${sd.date}-${memberId}`,
        sessionId: syntheticSessionId,
        memberId,
        present: info.present,
      });
    });
  }

  const syntheticDateById = new Map(stakeSyntheticSessions.map((s) => [s.id, s.sessionDate]));

  const { orgAverages: stakeOrgAvgs, naoDefinidoCount, classifiedPresent } = calculateOrgAverages(
    stakeSyntheticSessions,
    stakeSyntheticRecords,
    (record) => {
      const mem = memberById.get(record.memberId);
      return resolveAttendanceGroupFromSnapshot(record, mem, syntheticDateById.get(record.sessionId));
    }
  );

  const orgItems: StakeOrgAttendanceItem[] = stakeOrgAvgs
    .filter((o) => o.hasBase)
    .sort(
      (a, b) =>
        CANONICAL_ORG_ORDER.indexOf(a.originalName) -
        CANONICAL_ORG_ORDER.indexOf(b.originalName)
    )
    .map((org) => {
      const totalMembers = org.memberIds.length;
      const avgVal = org.avg || 0;
      const percent = org.opportunityCount ? Math.round((org.totalPresent / org.opportunityCount) * 100) : 0;

      const byUnit: StakeOrgUnitBreakdown[] = perUnitData
        .map((d) => {
          const uOrg = d.unitAnalytics.groupAttendance.orgAverages.find(
            (item) => item.originalName === org.originalName && item.hasBase
          );
          const uTotal = uOrg ? uOrg.memberIds.length : 0;
          const uAvg = uOrg?.avg || 0;
          const uPct = uOrg?.opportunityCount ? Math.round((uOrg.totalPresent / uOrg.opportunityCount) * 100) : 0;
          return {
            unitId: d.unit.id,
            unitName: d.unit.name,
            avg: uAvg,
            totalMembers: uTotal,
            percent: uPct,
            totalPresent: uOrg?.totalPresent ?? 0,
            opportunityCount: uOrg?.opportunityCount ?? 0,
          };
        })
        .filter((u) => u.totalMembers > 0);

      return {
        name: org.originalName === 'Quórum de élderes' ? 'Quórum de Élderes' : org.originalName,
        originalName: org.originalName,
        hasBase: org.hasBase,
        avg: avgVal,
        totalMembers,
        percent,
        totalPresent: org.totalPresent,
        opportunityCount: org.opportunityCount,
        sessionsCount: org.sessionsCount,
        byUnit,
      };
    });

  // 12. Retenção de Membros Novos & Sacerdócio Aarônico (unidades ativas ou unidade selecionada)
  const retentionScopeUnits =
    activeUnitsInScope.length > 0 ? activeUnitsInScope : unitsInScope;

  const {
    hasMoreThan12MonthsOfRecords,
    filterOptions: retentionFilterOptions,
    periodOverride,
  } = resolveRetentionMeta(allCompletedDatesGlobal, retentionFilter);

  const activityMeetingsWindow = getActivityMeetingsWindowForStake(stakeId);

  const unitRetentions = retentionScopeUnits.map((unit) => {
    const unitMembers = membersByUnitId.get(unit.id) || [];
    const unitSessions = sessionsByUnit[unit.id] || [];
    const unitGroups = groupsByUnit[unit.id] || [];
    const result = calculateNewMemberRetention({
      unitId: unit.id,
      members: unitMembers,
      sessions: unitSessions,
      records: getRecordsForSession,
      groups: unitGroups,
      period: periodOverride,
      activityMeetingsWindow,
    });
    return {
      unit,
      result,
      summary: formatStakeUnitRetentionSummary(unit.id, unit.name, result),
    };
  });

  // Consolida lista nominal e coortes mensais (ordenados por batismo mais recente)
  const allRetentionNominal = unitRetentions
    .flatMap((r) => r.result.nominalList)
    .sort((a, b) => {
      const diff = b.baptismDate.localeCompare(a.baptismDate);
      if (diff !== 0) return diff;
      return a.fullName.localeCompare(b.fullName, 'pt-BR');
    });

  const cohortMap = new Map<string, NewMemberRetentionResult['nominalList']>();
  allRetentionNominal.forEach((item) => {
    const list = cohortMap.get(item.cohort) || [];
    list.push(item);
    cohortMap.set(item.cohort, list);
  });

  const unitCohorts = new Map<string, MonthlyCohortSummary[]>();
  for (const { result } of unitRetentions) {
    for (const cohort of result.monthlyCohorts) {
      const items = unitCohorts.get(cohort.cohort) ?? [];
      items.push(cohort);
      unitCohorts.set(cohort.cohort, items);
    }
  }

  const monthlyCohorts: MonthlyCohortSummary[] = Array.from(cohortMap.keys())
    .sort()
    .map((cohortKey) => {
      const cohortMembers = cohortMap.get(cohortKey) || [];
      const { label, monthName, year: cYear, month: cMonth } = formatCohortLabels(cohortKey);
      const cTotal = cohortMembers.length;
      const cActive = cohortMembers.filter((m) => m.isActive).length;
      const cInactive = cTotal - cActive;
      const cRate = cTotal > 0 ? Math.round((cActive / cTotal) * 100) : 0;
      const localCohorts = unitCohorts.get(cohortKey) ?? [];
      const buildStakeFollowUp = (sourceFollowUp: typeof localCohorts[number]['followUp']) =>
        (sourceFollowUp ?? []).map((cell) => {
          const sameMonth = localCohorts.flatMap((cohort) =>
            (cohort.extendedFollowUp ?? cohort.followUp ?? []).filter((item) => item.offset === cell.offset)
          );
          return {
            offset: cell.offset,
            month: cell.month,
            mature: sameMonth.some((item) => item.mature),
            observedMembers: sameMonth.reduce((sum, item) => sum + item.observedMembers, 0),
            attendees: sameMonth.reduce((sum, item) => sum + item.attendees, 0),
          };
        });

      const followUp = buildStakeFollowUp(localCohorts[0]?.followUp);
      const extendedFollowUp = buildStakeFollowUp(localCohorts[0]?.extendedFollowUp ?? localCohorts[0]?.followUp);

      return {
        cohort: cohortKey,
        label,
        monthName,
        year: cYear,
        month: cMonth,
        totalBaptized: cTotal,
        activeCount: cActive,
        inactiveCount: cInactive,
        retentionRate: cRate,
        memberIds: cohortMembers.map((m) => m.memberId),
        members: cohortMembers,
        followUp,
        extendedFollowUp,
        totalBatizados: cTotal,
        ativos: cActive,
        inativos: cInactive,
        percentualRetencao: cRate,
      };
    });

  const totalBaptized = allRetentionNominal.length;
  const activeNewCount = allRetentionNominal.filter((m) => m.isActive).length;
  const inactiveNewCount = totalBaptized - activeNewCount;
  const overallRetentionRate =
    totalBaptized > 0 ? Math.round((activeNewCount / totalBaptized) * 100) : 0;

  const fallbackRetentionPeriod: NewMemberRetentionPeriod = unitRetentions[0]?.result.period || {
    startDate: format(subMonths(new Date(), 12), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
  };

  const maxConsideredMeetings = unitRetentions.reduce(
    (max, r) => Math.max(max, r.result.consideredMeetings.count),
    0
  );

  const newMemberRetention: StakeRetentionOverviewResult = {
    period: fallbackRetentionPeriod,
    hasMoreThan12MonthsOfRecords,
    filterOptions: retentionFilterOptions,
    totalBaptized,
    activeCount: activeNewCount,
    inactiveCount: inactiveNewCount,
    retentionRate: overallRetentionRate,
    consideredMeetingsCount: maxConsideredMeetings,
    activityMeetingsWindow,
    units: unitRetentions.map((r) => r.summary),
    monthlyCohorts,
    nominalList: allRetentionNominal,
  };

  // Sacerdócio Aarônico de novos membros (reutilizando helper puro compartilhado)
  const aaronicByUnit: StakeAaronicUnitItem[] = unitRetentions.map(({ unit, result }) => {
    const unitAaronic = calculateAaronicPriesthoodAnalytics(result.nominalList);
    return {
      unitId: unit.id,
      unitName: unit.name,
      totalMen: unitAaronic.totalMen,
      withPriesthoodCount: unitAaronic.withPriesthoodCount,
      withoutPriesthoodCount: unitAaronic.withoutPriesthoodCount,
      percentage: unitAaronic.percentage,
      awaitingMembers: unitAaronic.withoutPriesthoodList,
      withPriesthoodMembers: unitAaronic.withPriesthoodList,
    };
  });

  const totalMenAaronic = aaronicByUnit.reduce((acc, u) => acc + u.totalMen, 0);
  const withAaronicCount = aaronicByUnit.reduce((acc, u) => acc + u.withPriesthoodCount, 0);
  const withoutAaronicCount = aaronicByUnit.reduce(
    (acc, u) => acc + u.withoutPriesthoodCount,
    0
  );

  const aaronicPriesthood: StakeAaronicPriesthoodSummary = {
    totalMen: totalMenAaronic,
    withPriesthoodCount: withAaronicCount,
    withoutPriesthoodCount: withoutAaronicCount,
    percentage:
      totalMenAaronic > 0 ? Math.round((withAaronicCount / totalMenAaronic) * 100) : 0,
    byUnit: aaronicByUnit,
  };

  // 13. Presença por Grupos Familiares (unidades ativas)
  const familyByUnit: StakeUnitFamilyItem[] = [];
  let singleUnitFamilySummary: FamilyAttendanceSummary | null = null;

  for (const d of activePerUnitData) {
    const uFamilies = familiesByUnit[d.unit.id] || [];
    const hasSessionsInPeriod = d.completedPeriodSessions.length > 0;
    if (uFamilies.length === 0 || !hasSessionsInPeriod) {
      familyByUnit.push({
        unitId: d.unit.id,
        unitName: d.unit.name,
        totalFamilies: 0,
        registeredFamiliesCount: uFamilies.length,
        hasSessionsInPeriod,
        totalMembers: 0,
        plenasCount: 0,
        parciaisCount: 0,
        ausentesCount: 0,
        plenasPercentage: 0,
      });
      continue;
    }

    const famSummary = calculateFamilyAttendanceSummary(
      uFamilies,
      d.unitAnalytics.retention.memberStats || {},
      d.currentUnitMembers
    );
    if (isSingleUnitFilter) {
      singleUnitFamilySummary = famSummary;
    }
    const totalMembersInUnitFams = famSummary.families.reduce(
      (acc, f) => acc + f.totalFamilyMembers,
      0
    );

    familyByUnit.push({
      unitId: d.unit.id,
      unitName: d.unit.name,
      totalFamilies: famSummary.totalFamilies,
      registeredFamiliesCount: uFamilies.length,
      hasSessionsInPeriod,
      totalMembers: totalMembersInUnitFams,
      plenasCount: famSummary.plenasCount,
      parciaisCount: famSummary.parciaisCount,
      ausentesCount: famSummary.ausentesCount,
      plenasPercentage: famSummary.plenasPercentage,
    });
  }

  const totalFamilies = familyByUnit.reduce((acc, u) => acc + u.totalFamilies, 0);
  const totalMembersInFamilies = familyByUnit.reduce((acc, u) => acc + u.totalMembers, 0);
  const plenasCount = familyByUnit.reduce((acc, u) => acc + u.plenasCount, 0);
  const parciaisCount = familyByUnit.reduce((acc, u) => acc + u.parciaisCount, 0);
  const ausentesCount = familyByUnit.reduce((acc, u) => acc + u.ausentesCount, 0);

  const familyAttendance: StakeFamilyAttendanceSummary = {
    totalFamilies,
    totalMembersInFamilies,
    plenasCount,
    parciaisCount,
    ausentesCount,
    plenasPercentage: totalFamilies > 0 ? Math.round((plenasCount / totalFamilies) * 100) : 0,
    parciaisPercentage: totalFamilies > 0 ? Math.round((parciaisCount / totalFamilies) * 100) : 0,
    ausentesPercentage: totalFamilies > 0 ? Math.round((ausentesCount / totalFamilies) * 100) : 0,
    byUnit: familyByUnit,
    singleUnitSummary: singleUnitFamilySummary,
  };

  // 14. Chamados nas Unidades + Estaca (reutilizando helper puro compartilhado)
  const callingsByUnit: StakeUnitCallingsItem[] = activePerUnitData.map((d) => {
    const rawCallings = unitCallingsByUnit[d.unit.id] || [];
    const unitCallingsResult = calculateUnitCallingsAnalytics(
      rawCallings,
      d.currentUnitMembers,
      d.unitAnalytics.retention.memberStats || {},
      d.unitAnalytics.summary.unique
    );

    return {
      unitId: d.unit.id,
      unitName: d.unit.name,
      totalCallings: unitCallingsResult.totalCallings,
      occupiedCallings: unitCallingsResult.occupiedCallings,
      vacantCallings: unitCallingsResult.vacantCallings,
      occupancyRate: unitCallingsResult.occupancyRate,
      uniquePresentMembers: unitCallingsResult.uniquePresentMembers,
      membersWithCallingCount: unitCallingsResult.membersWithCallingCount,
      membersWithMultipleCallingsCount: unitCallingsResult.membersWithMultipleCallingsCount,
      presentWithoutCallingCount: unitCallingsResult.presentWithoutCallingCount,
      unmatchedOccupiedCallingsCount: unitCallingsResult.unmatchedOccupiedCallingsCount,
    };
  });

  const totalCallings = callingsByUnit.reduce((acc, u) => acc + u.totalCallings, 0);
  const occupiedCallings = callingsByUnit.reduce((acc, u) => acc + u.occupiedCallings, 0);
  const vacantCallings = callingsByUnit.reduce((acc, u) => acc + u.vacantCallings, 0);

  const unitCallings: StakeCallingsSummary = {
    totalCallings,
    occupiedCallings,
    vacantCallings,
    occupancyRate:
      totalCallings > 0 ? Math.round((occupiedCallings / totalCallings) * 100) : 0,
    uniquePresentMembers: globalUniqueMemberIds.size,
    membersWithCallingCount: callingsByUnit.reduce(
      (acc, u) => acc + u.membersWithCallingCount,
      0
    ),
    membersWithMultipleCallingsCount: callingsByUnit.reduce(
      (acc, u) => acc + u.membersWithMultipleCallingsCount,
      0
    ),
    presentWithoutCallingCount: callingsByUnit.reduce(
      (acc, u) => acc + u.presentWithoutCallingCount,
      0
    ),
    unmatchedOccupiedCallingsCount: callingsByUnit.reduce(
      (acc, u) => acc + (u.unmatchedOccupiedCallingsCount ?? 0),
      0
    ),
    stakeActiveCallingsCount: stakeCallings.filter((sc) => sc.status === 'active').length,
    byUnit: callingsByUnit,
  };

  const quality: StakeQualitySummary = {
    completed: qualityCompleted,
    noMeeting: qualityNoMeeting,
    notRecorded: qualityNotRecorded,
    avgDifference: diffCount > 0 ? (diffSum / diffCount).toFixed(1) : '0.0',
    avgDifferencePercent: diffCount > 0 ? (diffPercentSum / diffCount).toFixed(1) : '0.0',
    partial: qualityPartial,
    manualComparisons: diffCount,
    completedSessions,
    sessionsWithManualCount,
    sessionsWithNominalList,
    recordedLocations,
    expectedLocations,
    completionRate: launchCompletionRate,
    sundaysDates,
    byUnit: qualityByUnit,
  };

  return {
    stakeId,
    isSingleUnitFilter,
    selectedUnit,
    availableYears,
    unitsInScope,
    activeUnitsCount: activeUnitsInScope.length,
    hasInactiveUnitsInPeriod,
    summary,
    unitBreakdown,
    evolutionChart,
    comparison,
    alerts,
    constancy: {
      counts: constancyCounts,
      percentages: constancyPercentages,
      totalClassified,
      membersWithoutBase: stakeMembersWithoutBase,
      neverAttendedCount: stakeNeverAttendedCount,
      byUnit: constancyByUnit,
    },
    distribution,
    periodInsights,
    organizationAttendance: {
      items: orgItems,
      naoDefinidoCount,
      classifiedPresent,
    },
    newMemberRetention,
    aaronicPriesthood,
    familyAttendance,
    unitCallings,
    quality,
  };
}

/**
 * Carrega os dados da Estaca a partir do armazenamento local e executa computeStakeAnalytics.
 */
export function getStakeAnalytics(
  stakeId: string,
  filters: StakeAnalyticsFilters,
  store: StakeAnalyticsStore = db
): StakeAnalyticsResult {
  const units = store.getUnitsByStake(stakeId) || [];
  const members = store.getMembers();
  const stakeCallings = store.getStakeCallings(stakeId) || [];

  const groupsByUnit: Record<string, UnitGroup[]> = {};
  const sessionsByUnit: Record<string, AttendanceSession[]> = {};
  const familiesByUnit: Record<string, UnitFamily[]> = {};
  const unitCallingsByUnit: Record<string, UnitCalling[]> = {};

  for (const unit of units) {
    groupsByUnit[unit.id] = store.getGroupsForUnit(unit.id, true) || [];
    sessionsByUnit[unit.id] = store.getAllSessionsForUnit(unit.id) || [];
    familiesByUnit[unit.id] = store.getVisibleFamilies(unit.id) || [];
    unitCallingsByUnit[unit.id] = store.getUnitCallings(unit.id) || [];
  }

  // Cache local por chamada para evitar reler localStorage para o mesmo sessionId
  const recordsCache = new Map<string, AttendanceRecord[]>();
  const getRecordsForSession = (sessionId: string): AttendanceRecord[] => {
    if (!recordsCache.has(sessionId)) {
      recordsCache.set(sessionId, store.getRecordsForSession(sessionId) || []);
    }
    return recordsCache.get(sessionId)!;
  };

  return computeStakeAnalytics(
    {
      stakeId,
      units,
      members,
      groupsByUnit,
      sessionsByUnit,
      getRecordsForSession,
      familiesByUnit,
      unitCallingsByUnit,
      stakeCallings,
    },
    filters
  );
}

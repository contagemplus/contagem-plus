import { format, parseISO } from 'date-fns';
import type { StakeAnalyticsResult } from '@/lib/analytics/stake-metrics';

export type StakeReportMode = 'analytical' | 'compact';

export interface StakeReportOptions {
  mode?: StakeReportMode;
  includeRetention?: boolean;
  includeOrgFamiliesCallings?: boolean;
  includeQuality?: boolean;
  allowedUnitIds?: string[];
  retentionPeriodLabel?: string;
  scopeLabel?: string;
  generatedAt?: string;
}

export interface StakeUnitProgressRow {
  unitId: string;
  unitName: string;
  isActive: boolean;
  linkedGroupsCount: number;
  meetingsCount: number;
  avg: number;
  prevAvg: number | null;
  avgDiff: number | null;
  unique: number;
  noMeetingCount: number;
  notRecordedCount: number;
  highConstancyPct: number;
  absent4Plus: number;
  dropRecent: number;
  returnedRecent: number;
  baptizedCount: number;
  retentionRate: number | null;
  aaronicPercentage: number | null;
  familiesPlenasPct: number | null;
  callingsOccupancyPct: number | null;
}

export interface StakeReportOrgMatrixRow {
  unitId: string;
  unitName: string;
  byOrg: Record<string, { avg: number; totalMembers: number; percent: number }>;
}

export interface StakeReportOrgFlatRow {
  unitId: string;
  unitName: string;
  organizationName: string;
  totalMembers: number;
  avg: number;
  percent: number;
}

export interface StakeReportUnitRetentionRow {
  unitId: string;
  unitName: string;
  baptized: number;
  active: number;
  inactive: number;
  retentionRate: number | null;
  totalMen: number;
  withPriesthoodCount: number;
  withoutPriesthoodCount: number;
  priesthoodPct: number | null;
}

export interface StakeReportData {
  stakeName: string;
  periodLabel: string;
  scopeLabel: string;
  generatedAt: string;
  mode: StakeReportMode;
  isSingleUnitFilter: boolean;
  selectedUnitName?: string;
  isRestrictedScope: boolean;
  visibleUnitsCount: number;
  options: {
    includeRetention: boolean;
    includeOrgFamiliesCallings: boolean;
    includeQuality: boolean;
  };
  summary: {
    avg: number;
    prevAvg: number | null;
    avgDiff: number | null;
    unique: number;
    sundaysCount: number;
    expectedUnitsCount: number;
    incompleteSundaysCount: number;
    launchCompletionRate: number | null;
    peakAttendance: number;
    peakDate: string | null;
    valleyAttendance: number;
    valleyDate: string | null;
    visitorsAvg: number;
    onlineAvg: number;
  };
  evolution: Array<{
    date: string;
    dateIso: string;
    members: number;
    visitors: number;
    online: number;
    total: number;
    completedUnitsCount: number;
    expectedUnitsCount: number;
    isIncomplete: boolean;
  }>;
  unitParticipation: StakeUnitProgressRow[];
  constancy: {
    high: { count: number; percentage: number };
    variable: { count: number; percentage: number };
    low: { count: number; percentage: number };
    noRecent: { count: number; percentage: number };
    totalClassified: number;
    membersWithoutBase: number;
    byUnit: Array<{
      unitId: string;
      unitName: string;
      highCount: number;
      variableCount: number;
      lowCount: number;
      noRecentCount: number;
      totalClassified: number;
      highPct: number;
    }>;
  };
  alerts: {
    noRecentPresence: number;
    dropRecent: number;
    returnedRecent: number;
    byUnit: Array<{
      unitId: string;
      unitName: string;
      noRecentPresence: number;
      dropRecent: number;
      returnedRecent: number;
    }>;
  };
  retention: {
    periodLabel: string;
    totalBaptized: number;
    activeCount: number;
    inactiveCount: number;
    retentionRate: number | null;
    consideredMeetingsCount: number;
    activityMeetingsWindow: number;
    byUnit: StakeReportUnitRetentionRow[];
    monthlyCohorts: Array<{
      cohort: string;
      label: string;
      monthName: string;
      totalBaptized: number;
      activeCount: number;
      inactiveCount: number;
      retentionRate: number;
    }>;
  };
  aaronicPriesthood: {
    totalMen: number;
    withPriesthoodCount: number;
    withoutPriesthoodCount: number;
    percentage: number | null;
    byUnit: Array<{
      unitId: string;
      unitName: string;
      totalMen: number;
      withPriesthoodCount: number;
      withoutPriesthoodCount: number;
      percentage: number | null;
    }>;
  };
  organizations: {
    items: Array<{
      name: string;
      totalMembers: number;
      avg: number;
      percent: number;
      sessionsCount: number;
    }>;
    naoDefinidoCount: number;
    matrixByUnit: StakeReportOrgMatrixRow[];
    flatByUnit: StakeReportOrgFlatRow[];
  };
  families: {
    totalFamilies: number;
    totalMembersInFamilies: number;
    plenasCount: number;
    parciaisCount: number;
    ausentesCount: number;
    plenasPercentage: number;
    parciaisPercentage: number;
    ausentesPercentage: number;
    byUnit: Array<{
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
      parciaisPercentage: number;
      ausentesPercentage: number;
    }>;
  };
  callings: {
    totalCallings: number;
    occupiedCallings: number;
    vacantCallings: number;
    occupancyRate: number;
    uniquePresentMembers: number;
    membersWithCallingCount: number;
    membersWithMultipleCallingsCount: number;
    presentWithoutCallingCount: number;
    stakeActiveCallingsCount: number;
    byUnit: Array<{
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
    }>;
  };
  quality: {
    completed: number;
    noMeeting: number;
    notRecorded: number;
    avgDifference: number | null;
    partial: number;
    completionRate: number | null;
    byUnit: Array<{
      unitId: string;
      unitName: string;
      isActive: boolean;
      completed: number;
      noMeeting: number;
      notRecorded: number;
      completionRate: number | null;
      avgDifference: number | null;
      partial: number;
      manualComparisons: number;
      manualDifferenceSum: number;
    }>;
  };
}

function normalizeStakeOrgName(name: string): string {
  const trimmed = (name || '').trim();
  if (trimmed.toLowerCase() === 'quórum de élderes') return 'Quórum de Élderes';
  if (trimmed.toLowerCase() === 'não definido') return 'Sem organização identificada';
  return trimmed;
}

function formatIsoRangeLabel(startIso?: string, endIso?: string): string {
  if (!startIso || !endIso) return 'Últimos 12 meses';
  try {
    const s = format(parseISO(startIso.split('T')[0]), 'dd/MM/yyyy');
    const e = format(parseISO(endIso.split('T')[0]), 'dd/MM/yyyy');
    return `${s} a ${e}`;
  } catch {
    return `${startIso} a ${endIso}`;
  }
}

/**
 * Preparador oficial dos relatórios analíticos da Estaca (PDF & Excel).
 * Sintetiza exclusivamente métricas numéricas, séries temporais, percentuais e
 * progressão comparativa por unidade em ordem alfabética (sem listas nominais de membros).
 */
export function getStakeReportData(
  stakeName: string,
  periodLabel: string,
  analytics: StakeAnalyticsResult,
  options?: StakeReportOptions
): StakeReportData {
  const allowedSet =
    options?.allowedUnitIds !== undefined ? new Set(options.allowedUnitIds) : null;
  const isAllowed = (unitId: string) => (allowedSet ? allowedSet.has(unitId) : true);
  const sortByUnitName = <T extends { unitName: string }>(arr: T[]): T[] =>
    [...arr].sort((a, b) => a.unitName.localeCompare(b.unitName, 'pt-BR'));

  const unitBreakdown = sortByUnitName(
    analytics.unitBreakdown.filter((u) => isAllowed(u.unitId))
  );
  const alertsByUnit = sortByUnitName(
    analytics.alerts.byUnit.filter((u) => isAllowed(u.unitId))
  );
  const constancyByUnitRaw = sortByUnitName(
    analytics.constancy.byUnit.filter((u) => isAllowed(u.unitId))
  );
  const retentionUnitsRaw = sortByUnitName(
    analytics.newMemberRetention.units.filter((u) => isAllowed(u.unitId))
  );
  const aaronicByUnitRaw = sortByUnitName(
    analytics.aaronicPriesthood.byUnit.filter((u) => isAllowed(u.unitId))
  );
  const familyByUnitRaw = sortByUnitName(
    analytics.familyAttendance.byUnit.filter((u) => isAllowed(u.unitId))
  );
  const callingsByUnitRaw = sortByUnitName(
    analytics.unitCallings.byUnit.filter((u) => isAllowed(u.unitId))
  );
  const qualityByUnitRaw = sortByUnitName(
    analytics.quality.byUnit.filter((u) => isAllowed(u.unitId))
  );

  // Lookup maps por unitId para enriquecer o painel consolidado Visão por Unidade
  const alertsMap = new Map(alertsByUnit.map((a) => [a.unitId, a]));
  const constancyMap = new Map(constancyByUnitRaw.map((c) => [c.unitId, c]));
  const retentionMap = new Map(retentionUnitsRaw.map((r) => [r.unitId, r]));
  const aaronicMap = new Map(aaronicByUnitRaw.map((a) => [a.unitId, a]));
  const familyMap = new Map(familyByUnitRaw.map((f) => [f.unitId, f]));
  const callingsMap = new Map(callingsByUnitRaw.map((c) => [c.unitId, c]));

  const unitParticipation: StakeUnitProgressRow[] = unitBreakdown.map((u) => {
    const al = alertsMap.get(u.unitId);
    const con = constancyMap.get(u.unitId);
    const ret = retentionMap.get(u.unitId);
    const aar = aaronicMap.get(u.unitId);
    const fam = familyMap.get(u.unitId);
    const cal = callingsMap.get(u.unitId);

    const highConstPct =
      con && con.totalClassified > 0
        ? Math.round((con.highCount / con.totalClassified) * 100)
        : 0;

    return {
      unitId: u.unitId,
      unitName: u.unitName,
      isActive: u.isActive,
      linkedGroupsCount: u.linkedGroupsCount,
      meetingsCount: u.meetingsCount,
      avg: u.avg,
      prevAvg: u.prevAvg,
      avgDiff: u.avgDiff,
      unique: u.unique,
      noMeetingCount: u.noMeetingCount,
      notRecordedCount: u.notRecordedCount,
      highConstancyPct: highConstPct,
      absent4Plus: al?.noRecentPresence ?? 0,
      dropRecent: al?.dropRecent ?? 0,
      returnedRecent: al?.returnedRecent ?? 0,
      baptizedCount: ret?.baptized ?? 0,
      retentionRate: ret && ret.baptized > 0 ? Math.round(ret.retentionRate) : null,
      aaronicPercentage: aar && aar.totalMen > 0 ? aar.percentage : null,
      familiesPlenasPct: fam && fam.totalFamilies > 0 ? Math.round(fam.plenasPercentage) : null,
      callingsOccupancyPct: cal && cal.totalCallings > 0 ? cal.occupancyRate : null,
    };
  });

  // Evolução e extremos (pico/vale/visitantes/online)
  const evolution = analytics.evolutionChart.map((pt) => ({
    date: pt.label,
    dateIso: pt.fullDate || pt.dateStr,
    members: pt.membros,
    visitors: pt.amigos,
    online: pt.transmissao,
    total: pt.total,
    completedUnitsCount: pt.completedUnitsCount,
    expectedUnitsCount: pt.expectedUnitsCount,
    isIncomplete: pt.isIncomplete,
  }));

  let peakAttendance = 0;
  let peakDate: string | null = null;
  let valleyAttendance = 0;
  let valleyDate: string | null = null;
  let visitorsAvg = 0;
  let onlineAvg = 0;

  if (evolution.length > 0) {
    const peak = evolution.reduce((b, c) => (c.total > b.total ? c : b), evolution[0]);
    const valley = evolution.reduce((l, c) => (c.total < l.total ? c : l), evolution[0]);
    peakAttendance = peak.total;
    peakDate = peak.date;
    valleyAttendance = valley.total;
    valleyDate = valley.date;
    visitorsAvg = Math.round(
      evolution.reduce((acc, p) => acc + p.visitors, 0) / evolution.length
    );
    onlineAvg = Math.round(
      evolution.reduce((acc, p) => acc + p.online, 0) / evolution.length
    );
  }

  // Retenção + Sacerdócio combinados por unidade (em ordem alfabética)
  const retentionByUnitIds = Array.from(
    new Set([
      ...retentionUnitsRaw.map((u) => u.unitId),
      ...aaronicByUnitRaw.map((u) => u.unitId),
    ])
  );
  const retentionCombinedByUnit: StakeReportUnitRetentionRow[] = sortByUnitName(
    retentionByUnitIds.map((uid) => {
      const ret = retentionMap.get(uid);
      const aar = aaronicMap.get(uid);
      const unitName = ret?.unitName || aar?.unitName || uid;
      const baptized = ret?.baptized ?? 0;
      const totalMen = aar?.totalMen ?? 0;
      return {
        unitId: uid,
        unitName,
        baptized,
        active: ret?.active ?? 0,
        inactive: ret?.inactive ?? 0,
        retentionRate: baptized > 0 ? Math.round(ret?.retentionRate ?? 0) : null,
        totalMen,
        withPriesthoodCount: aar?.withPriesthoodCount ?? 0,
        withoutPriesthoodCount: aar?.withoutPriesthoodCount ?? 0,
        priesthoodPct: totalMen > 0 ? (aar?.percentage ?? 0) : null,
      };
    })
  );

  // Organizações consolidadas e matriz por unidade
  const orgItems = analytics.organizationAttendance.items.map((item) => ({
    name: normalizeStakeOrgName(item.name),
    totalMembers: item.totalMembers,
    avg: item.avg,
    percent: item.percent,
    sessionsCount: item.sessionsCount,
  }));

  const orgMatrixMap = new Map<string, StakeReportOrgMatrixRow>();
  const flatOrgRows: StakeReportOrgFlatRow[] = [];

  for (const orgItem of analytics.organizationAttendance.items) {
    const normalizedOrg = normalizeStakeOrgName(orgItem.name);
    for (const u of orgItem.byUnit) {
      if (!isAllowed(u.unitId)) continue;
      if (!orgMatrixMap.has(u.unitId)) {
        orgMatrixMap.set(u.unitId, {
          unitId: u.unitId,
          unitName: u.unitName,
          byOrg: {},
        });
      }
      orgMatrixMap.get(u.unitId)!.byOrg[normalizedOrg] = {
        avg: u.avg,
        totalMembers: u.totalMembers,
        percent: u.percent,
      };
      flatOrgRows.push({
        unitId: u.unitId,
        unitName: u.unitName,
        organizationName: normalizedOrg,
        totalMembers: u.totalMembers,
        avg: u.avg,
        percent: u.percent,
      });
    }
  }

  const matrixByUnit = sortByUnitName(Array.from(orgMatrixMap.values()));

  const retPeriodText =
    options?.retentionPeriodLabel ||
    formatIsoRangeLabel(
      analytics.newMemberRetention.period.startDate,
      analytics.newMemberRetention.period.endDate
    );

  const scopeLabel =
    options?.scopeLabel ||
    (analytics.isSingleUnitFilter && analytics.selectedUnit
      ? `Unidade: ${analytics.selectedUnit.name}`
      : allowedSet
        ? `Escopo delegado (${unitBreakdown.length} ${unitBreakdown.length === 1 ? 'unidade' : 'unidades'})`
        : `Todas as unidades (${unitBreakdown.length})`);

  const parsedAvgQualityDiff = Number.parseFloat(analytics.quality.avgDifference || '0');

  return {
    stakeName,
    periodLabel,
    scopeLabel,
    generatedAt: options?.generatedAt || new Date().toISOString(),
    mode: options?.mode || 'analytical',
    isSingleUnitFilter: analytics.isSingleUnitFilter,
    selectedUnitName: analytics.selectedUnit?.name,
    isRestrictedScope: Boolean(allowedSet),
    visibleUnitsCount: unitBreakdown.length,
    options: {
      includeRetention: options?.includeRetention ?? true,
      includeOrgFamiliesCallings: options?.includeOrgFamiliesCallings ?? true,
      includeQuality: options?.includeQuality ?? true,
    },
    summary: {
      ...analytics.summary,
      peakAttendance,
      peakDate,
      valleyAttendance,
      valleyDate,
      visitorsAvg,
      onlineAvg,
    },
    evolution,
    unitParticipation,
    constancy: {
      high: {
        count: analytics.constancy.counts['Alta constância'] ?? 0,
        percentage: analytics.constancy.percentages['Alta constância'] ?? 0,
      },
      variable: {
        count: analytics.constancy.counts['Constância variável'] ?? 0,
        percentage: analytics.constancy.percentages['Constância variável'] ?? 0,
      },
      low: {
        count: analytics.constancy.counts['Baixa constância'] ?? 0,
        percentage: analytics.constancy.percentages['Baixa constância'] ?? 0,
      },
      noRecent: {
        count: analytics.constancy.counts['Sem participação recente'] ?? 0,
        percentage: analytics.constancy.percentages['Sem participação recente'] ?? 0,
      },
      totalClassified: analytics.constancy.totalClassified,
      membersWithoutBase: analytics.constancy.membersWithoutBase,
      byUnit: constancyByUnitRaw.map((c) => ({
        ...c,
        highPct:
          c.totalClassified > 0
            ? Math.round((c.highCount / c.totalClassified) * 100)
            : 0,
      })),
    },
    alerts: {
      noRecentPresence: analytics.alerts.noRecentPresence,
      dropRecent: analytics.alerts.dropRecent,
      returnedRecent: analytics.alerts.returnedRecent,
      byUnit: alertsByUnit,
    },
    retention: {
      periodLabel: retPeriodText,
      totalBaptized: analytics.newMemberRetention.totalBaptized,
      activeCount: analytics.newMemberRetention.activeCount,
      inactiveCount: analytics.newMemberRetention.inactiveCount,
      retentionRate:
        analytics.newMemberRetention.totalBaptized > 0
          ? analytics.newMemberRetention.retentionRate
          : null,
      consideredMeetingsCount: analytics.newMemberRetention.consideredMeetingsCount,
      activityMeetingsWindow: analytics.newMemberRetention.activityMeetingsWindow ?? 12,
      byUnit: retentionCombinedByUnit,
      monthlyCohorts: analytics.newMemberRetention.monthlyCohorts.map((c) => ({
        cohort: c.cohort,
        label: c.label,
        monthName: c.monthName,
        totalBaptized: c.totalBaptized,
        activeCount: c.activeCount,
        inactiveCount: c.inactiveCount,
        retentionRate: c.retentionRate,
      })),
    },
    aaronicPriesthood: {
      totalMen: analytics.aaronicPriesthood.totalMen,
      withPriesthoodCount: analytics.aaronicPriesthood.withPriesthoodCount,
      withoutPriesthoodCount: analytics.aaronicPriesthood.withoutPriesthoodCount,
      percentage:
        analytics.aaronicPriesthood.totalMen > 0
          ? analytics.aaronicPriesthood.percentage
          : null,
      byUnit: aaronicByUnitRaw.map((u) => ({
        unitId: u.unitId,
        unitName: u.unitName,
        totalMen: u.totalMen,
        withPriesthoodCount: u.withPriesthoodCount,
        withoutPriesthoodCount: u.withoutPriesthoodCount,
        percentage: u.totalMen > 0 ? u.percentage : null,
      })),
    },
    organizations: {
      items: orgItems,
      naoDefinidoCount: analytics.organizationAttendance.naoDefinidoCount,
      matrixByUnit,
      flatByUnit: flatOrgRows.sort(
        (a, b) =>
          a.unitName.localeCompare(b.unitName, 'pt-BR') ||
          a.organizationName.localeCompare(b.organizationName, 'pt-BR')
      ),
    },
    families: {
      totalFamilies: analytics.familyAttendance.totalFamilies,
      totalMembersInFamilies: analytics.familyAttendance.totalMembersInFamilies,
      plenasCount: analytics.familyAttendance.plenasCount,
      parciaisCount: analytics.familyAttendance.parciaisCount,
      ausentesCount: analytics.familyAttendance.ausentesCount,
      plenasPercentage: analytics.familyAttendance.plenasPercentage,
      parciaisPercentage: analytics.familyAttendance.parciaisPercentage,
      ausentesPercentage: analytics.familyAttendance.ausentesPercentage,
      byUnit: familyByUnitRaw.map((f) => ({
        unitId: f.unitId,
        unitName: f.unitName,
        totalFamilies: f.totalFamilies,
        registeredFamiliesCount: f.registeredFamiliesCount,
        hasSessionsInPeriod: f.hasSessionsInPeriod,
        totalMembers: f.totalMembers,
        plenasCount: f.plenasCount,
        parciaisCount: f.parciaisCount,
        ausentesCount: f.ausentesCount,
        plenasPercentage: f.plenasPercentage,
        parciaisPercentage:
          f.totalFamilies > 0 ? Math.round((f.parciaisCount / f.totalFamilies) * 100) : 0,
        ausentesPercentage:
          f.totalFamilies > 0 ? Math.round((f.ausentesCount / f.totalFamilies) * 100) : 0,
      })),
    },
    callings: {
      totalCallings: analytics.unitCallings.totalCallings,
      occupiedCallings: analytics.unitCallings.occupiedCallings,
      vacantCallings: analytics.unitCallings.vacantCallings,
      occupancyRate: analytics.unitCallings.occupancyRate,
      uniquePresentMembers: analytics.unitCallings.uniquePresentMembers,
      membersWithCallingCount: analytics.unitCallings.membersWithCallingCount,
      membersWithMultipleCallingsCount:
        analytics.unitCallings.membersWithMultipleCallingsCount,
      presentWithoutCallingCount: analytics.unitCallings.presentWithoutCallingCount,
      stakeActiveCallingsCount: analytics.unitCallings.stakeActiveCallingsCount,
      byUnit: callingsByUnitRaw,
    },
    quality: {
      completed: analytics.quality.completed,
      noMeeting: analytics.quality.noMeeting,
      notRecorded: analytics.quality.notRecorded,
      avgDifference: analytics.quality.manualComparisons && Number.isFinite(parsedAvgQualityDiff) ? parsedAvgQualityDiff : null,
      partial: analytics.quality.partial,
      completionRate: analytics.quality.completionRate,
      byUnit: qualityByUnitRaw.map((q) => {
        const slots = q.completed + q.noMeeting + q.notRecorded;
        const unitDiff = Number.parseFloat(q.avgDifference || '0');
        return {
          unitId: q.unitId,
          unitName: q.unitName,
          isActive: q.isActive,
          completed: q.completed,
          noMeeting: q.noMeeting,
          notRecorded: q.notRecorded,
          completionRate: slots > 0 ? Math.round(((q.completed + q.noMeeting - q.partial) / slots) * 100) : null,
          avgDifference: q.manualComparisons && Number.isFinite(unitDiff) ? unitDiff : null,
          partial: q.partial,
          manualComparisons: q.manualComparisons,
          manualDifferenceSum: q.manualDifferenceSum,
        };
      }),
    },
  };
}

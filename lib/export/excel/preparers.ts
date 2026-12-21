import { Member, AttendanceSession, AttendanceRecord } from '../../types';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { getUnitNewMemberRetention } from '../../analytics/new-member-retention';
import { getUnitReportData } from '../reports/unit-report';
import type { UnitExportOptions } from '../reports/types';
import { getMemberAgeSummary, getMemberAttendanceGroup, formatarTelefoneBrasil } from '../../utils';
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  formatActivityWindowCriteria,
} from '../../services/stake-system-settings';
import { ConsolidatedDateResult, isMemberEligibleForSession, getCompletedSessions } from '../../analytics/core';
import { parseISO, format } from 'date-fns';

import {
  ExcelSummaryData,
  ExcelParticipantData,
  ExcelAttendanceHistoryData,
  ExcelConstancyData,
  ExcelOrganizationData,
  ExcelFollowUpData,
  ExcelEvolutionPoint,
  ExcelReportData
} from './types';

function mapCategoryToLabel(category: string): string {
  switch (category) {
    case 'high': return "Alta constância";
    case 'medium': return "Constância variável";
    case 'low': return "Baixa constância";
    case 'zero': return "Sem participação recente";
    case 'new': return "Sem base";
    case 'unclassified': return "Sem base";
    default: return "Desconhecida";
  }
}

export function getExcelUnitReportData(
  unitName: string,
  periodLabel: string,
  analytics: ReturnType<typeof getUnitAnalytics>,
  allMembers: Member[],
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  retentionData?: any,
  extraOptions?: UnitExportOptions
): ExcelReportData {
  const includeContactInfo = Boolean(extraOptions?.includeContactInfo);
  const reportData = getUnitReportData(
    unitName,
    periodLabel,
    analytics,
    allMembers,
    {
      includeContactInfo,
      familySummary: extraOptions?.familySummary,
      callingsSummary: extraOptions?.callingsSummary,
      aaronicPriesthood: extraOptions?.aaronicPriesthood,
    },
    retentionData
  );

  // Tenta resolver data ISO do pico de presença para gravar Date real no Excel
  let maxAttendanceDateIso: string | null = null;
  if (analytics.consolidatedResults && analytics.consolidatedResults.length > 0) {
    const sortedRes = [...analytics.consolidatedResults].sort((a, b) => a.date.localeCompare(b.date));
    const maxRes = sortedRes.reduce(
      (best, cur) => (cur.totalParticipation > best.totalParticipation ? cur : best),
      sortedRes[0]
    );
    maxAttendanceDateIso = maxRes?.date ?? null;
  }

  const summary: ExcelSummaryData = {
    unitName: reportData.unitName,
    periodLabel: reportData.periodLabel,
    totalMembers: reportData.totalMembers,
    averageAttendance: reportData.averageAttendance,
    averageDifference: reportData.averageDifference ?? null,
    uniqueParticipants: reportData.uniqueParticipants,
    totalEligibleMeetings: reportData.totalEligibleMeetings,
    maxAttendance: reportData.maxAttendance?.value || 0,
    maxAttendanceDate: reportData.maxAttendance?.date || '',
    maxAttendanceDateIso,
  };

  const sortedConsolidated = [...(analytics.consolidatedResults || [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const evolution: ExcelEvolutionPoint[] = (analytics.evolutionChart || []).map((point, idx) => ({
    dateLabel: point.label,
    dateIso: sortedConsolidated[idx]?.date,
    members: point.membros ?? 0,
    visitors: point.amigos ?? 0,
    online: point.transmissao ?? 0,
    total: point.total ?? 0,
  }));

  const participants = getParticipantsExportData(allMembers, reportData, sessions, records);
  const attendanceHistory = getAttendanceHistoryExportData(
    reportData,
    sessions,
    records,
    analytics.consolidatedResults,
    analytics.rosterByDate
  );
  const constancy = getConstancyExportData(reportData);
  const organizations = getOrganizationExportData(reportData);
  const followUp = getFollowUpExportData(reportData);

  let rawRetention = retentionData ?? null;
  if (!rawRetention && allMembers.length > 0 && allMembers[0]?.unitId) {
    try {
      rawRetention = getUnitNewMemberRetention(allMembers[0].unitId);
    } catch {
      // ignore
    }
  }

  let retention = undefined;
  const formatExcelDate = (dStr: string | null | undefined): string => {
    if (!dStr) return '—';
    const clean = String(dStr).split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return clean;
  };
  const toIsoDateOnly = (dStr: string | null | undefined): string | null => {
    if (!dStr) return null;
    const clean = String(dStr).split('T')[0];
    return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
  };

  if (rawRetention) {
    const periodStart = rawRetention.period?.startDate ? formatExcelDate(rawRetention.period.startDate) : '';
    const periodEnd = rawRetention.period?.endDate ? formatExcelDate(rawRetention.period.endDate) : '';
    const periodLabelText = periodStart && periodEnd ? `${periodStart} a ${periodEnd}` : (rawRetention.periodLabel || 'Últimos 12 meses');

    const members = (rawRetention.nominalList || []).map((m: any) => {
      const memberObj = m.member || allMembers.find(mem => mem.id === m.memberId);
      const orgName = memberObj ? getMemberAttendanceGroup(memberObj) : 'Não definido';
      const presences = m.attendedMeetingsCount ?? m.presencesInWindow ?? 0;
      const eligible = m.eligibleMeetingsCount ?? rawRetention.consideredMeetings?.count ?? 12;

      let aaronicStatus = '—';
      if (memberObj && memberObj.gender === 'M') {
        if (memberObj.hasAaronicPriesthood) {
          aaronicStatus = memberObj.aaronicPriesthoodDate
            ? `Ordenado (${formatExcelDate(memberObj.aaronicPriesthoodDate)})`
            : 'Ordenado';
        } else {
          aaronicStatus = 'Aguardando ordenação';
        }
      }

      return {
        name: sanitizeExcelString(m.fullName || memberObj?.fullName || 'Membro'),
        baptismDate: formatExcelDate(m.baptismDate),
        baptismDateIso: toIsoDateOnly(m.baptismDate),
        organization: orgName,
        status: m.isActive ? 'Ativo' : 'Inativo',
        lastPresence: m.lastPresenceDate ? formatExcelDate(m.lastPresenceDate) : '—',
        lastPresenceIso: toIsoDateOnly(m.lastPresenceDate),
        consideredPresences: `${presences} de ${eligible}`,
        aaronicStatus,
      };
    });

    const cohorts = (rawRetention.monthlyCohorts || []).map((c: any) => ({
      monthLabel: c.monthName || c.label || c.cohort || '—',
      total: c.totalBaptized ?? c.totalBatizados ?? 0,
      active: c.activeCount ?? c.ativos ?? 0,
      inactive: c.inactiveCount ?? c.inativos ?? 0,
      retentionRate: c.retentionRate ?? c.percentualRetencao ?? 0,
    }));

    retention = {
      retentionRate: rawRetention.retentionRate ?? 0,
      activeCount: rawRetention.activeCount ?? 0,
      inactiveCount: rawRetention.inactiveCount ?? 0,
      totalBaptized: rawRetention.totalBaptized ?? 0,
      periodLabel: periodLabelText,
      criteriaDescription:
        rawRetention.criteria ||
        `${formatActivityWindowCriteria(
          rawRetention.activityMeetingsWindow ?? DEFAULT_ACTIVITY_MEETINGS_WINDOW
        )} (definido pela Estaca)`,
      consideredMeetingsCount: rawRetention.consideredMeetings?.count ?? 0,
      members,
      cohorts,
    };
  } else if (reportData.retention) {
    retention = {
      retentionRate: reportData.retention.retentionRate,
      activeCount: reportData.retention.activeCount,
      inactiveCount: reportData.retention.inactiveCount,
      totalBaptized: reportData.retention.totalBaptized,
      periodLabel: reportData.retention.periodLabel,
      criteriaDescription: reportData.retention.criteriaDescription,
      consideredMeetingsCount: reportData.retention.consideredMeetingsCount,
      members: reportData.retention.members.map(m => ({
        name: sanitizeExcelString(m.name),
        baptismDate: m.baptismDate,
        organization: m.organization,
        status: m.status,
        lastPresence: m.lastPresenceDate || '—',
        consideredPresences: m.isActive ? '1+ presença' : '0 presenças',
        aaronicStatus: '—',
      })),
      cohorts: [],
    };
  }

  return {
    unitName,
    periodLabel,
    includeContactInfo,
    unclassifiedCount: reportData.unclassifiedCount ?? 0,
    summary,
    evolution,
    participants,
    attendanceHistory,
    constancy,
    organizations,
    followUp,
    retention,
    meetingBreakdown: reportData.meetingBreakdown,
    qualityStats: reportData.qualityStats,
    familySummary: reportData.familySummary,
    callingsSummary: reportData.callingsSummary,
    aaronicPriesthood: reportData.aaronicPriesthood,
  };
}

export function sanitizeExcelString(val: string | null | undefined): string {
  if (!val) return '';
  const s = String(val).trim();
  if (
    s.startsWith('=') ||
    s.startsWith('+') ||
    s.startsWith('-') ||
    s.startsWith('@') ||
    s.startsWith('\t') ||
    s.startsWith('\r')
  ) {
    if (s === '-' || s === '—') return s;
    return `'${s}`;
  }
  return s;
}

export function getParticipantsExportData(
  allMembers: Member[],
  reportData: ReturnType<typeof getUnitReportData>,
  sessions: AttendanceSession[],
  records: AttendanceRecord[]
): ExcelParticipantData[] {
  const participants: ExcelParticipantData[] = [];
  
  const sessionDateMap = new Map<string, string>();
  sessions.forEach(s => sessionDateMap.set(s.id, s.sessionDate));

  const memberLastPresence = new Map<string, string>();
  const presentRecords = records.filter(r => r.present);
  
  presentRecords.forEach(r => {
    const sessionDateStr = sessionDateMap.get(r.sessionId);
    if (sessionDateStr) {
      const existingDate = memberLastPresence.get(r.memberId);
      if (!existingDate || new Date(sessionDateStr).getTime() > new Date(existingDate).getTime()) {
        memberLastPresence.set(r.memberId, sessionDateStr);
      }
    }
  });
  
  for (const org of reportData.organizations) {
    for (const mData of org.members) {
      const fullMember = allMembers.find(m => m.id === mData.memberId);

      let ageText = "Não informado";
      let ageNumber: number | null = null;
      if (fullMember) {
        const ageSummary = getMemberAgeSummary(fullMember);
        ageNumber = ageSummary.exactAge ?? null;
        ageText = ageSummary.ageText || ageSummary.ageRangeText || "Não informado";
      }

      let lastPresenceLabel = "Nenhuma no período";
      const lastPresenceIso = memberLastPresence.get(mData.memberId) ?? null;
      if (lastPresenceIso) {
        try {
          lastPresenceLabel = format(parseISO(lastPresenceIso), "dd/MM/yyyy");
        } catch {
          lastPresenceLabel = lastPresenceIso;
        }
      }

      participants.push({
        name: sanitizeExcelString(mData.name),
        organization: mData.organization,
        age: ageText,
        ageNumber,
        presentMeetings: mData.presentMeetings,
        totalMeetings: mData.eligibleMeetings,
        percentage: mData.percentage,
        lastPresence: lastPresenceLabel,
        lastPresenceIso,
        classification: mapCategoryToLabel(mData.category),
        phone:
          reportData.includeContactInfo && mData.phone
            ? sanitizeExcelString(formatarTelefoneBrasil(mData.phone) || mData.phone)
            : undefined,
      });
    }
  }
  
  return participants.sort((a, b) => a.name.localeCompare(b.name));
}

export function getAttendanceHistoryExportData(
  reportData: ReturnType<typeof getUnitReportData>,
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  consolidatedResults: ConsolidatedDateResult[] = [],
  rosterByDate?: Map<string, Set<string>>
): { dates: string[], records: ExcelAttendanceHistoryData[] } {
  if (consolidatedResults.length > 0) {
    const sortedResults = [...consolidatedResults]
      .sort((a, b) => a.date.localeCompare(b.date));
    const dateLabels = sortedResults.map(result => {
      try {
        return format(parseISO(result.date), "dd/MM/yyyy");
      } catch {
        return result.date;
      }
    });

    const historyRecords: ExcelAttendanceHistoryData[] = [];
    for (const org of reportData.organizations) {
      for (const member of org.members) {
        const dates: Record<string, string> = {};
        let presentCount = 0;
        let eligibleCount = 0;

        sortedResults.forEach((result, index) => {
          const present = result.members[member.memberId]?.present === true;
          const dateEligibleSet = rosterByDate?.get(result.date);
          const isEligible = present || !dateEligibleSet || dateEligibleSet.has(member.memberId);
          if (!isEligible) {
            dates[dateLabels[index]] = '-';
          } else {
            dates[dateLabels[index]] = present ? '✓' : '×';
            eligibleCount++;
            if (present) presentCount++;
          }
        });

        historyRecords.push({
          name: sanitizeExcelString(member.name),
          organization: member.organization,
          dates,
          total: `${presentCount}/${eligibleCount}`,
          percentage: eligibleCount > 0 ? presentCount / eligibleCount : 0,
          attendedCount: presentCount,
          eligibleCount,
        });
      }
    }

    return {
      dates: dateLabels,
      records: historyRecords.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
  
  const validSessions = getCompletedSessions(sessions)
    .sort((a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());
    
  const dateLabels = validSessions.map(s => {
    try {
      return format(parseISO(s.sessionDate), "dd/MM/yyyy");
    } catch {
      return s.sessionDate;
    }
  });
  
  const historyRecords: ExcelAttendanceHistoryData[] = [];
  
  for (const org of reportData.organizations) {
    for (const mData of org.members) {
      const datesObj: { [date: string]: string } = {};
      let presentCount = 0;
      let eligibleCount = 0;
      
      validSessions.forEach((s, idx) => {
        const dLabel = dateLabels[idx];
        const sessionRecords = records.filter(r => r.sessionId === s.id);
        const isEligible = isMemberEligibleForSession(mData.memberId, s, sessionRecords);
        
        if (isEligible) {
          eligibleCount++;
          const rec = sessionRecords.find(r => r.memberId === mData.memberId);
          if (rec && rec.present) {
            datesObj[dLabel] = '✓';
            presentCount++;
          } else {
            datesObj[dLabel] = '×';
          }
        } else {
          datesObj[dLabel] = '-';
        }
      });
      
      const percentage = eligibleCount > 0 ? presentCount / eligibleCount : 0;
      
      historyRecords.push({
        name: sanitizeExcelString(mData.name),
        organization: mData.organization,
        dates: datesObj,
        total: `${presentCount}/${eligibleCount}`,
        percentage: percentage,
        attendedCount: presentCount,
        eligibleCount: eligibleCount,
      });
    }
  }
  
  historyRecords.sort((a, b) => a.name.localeCompare(b.name));
  
  return {
    dates: dateLabels,
    records: historyRecords
  };
}

export function getConstancyExportData(
  reportData: ReturnType<typeof getUnitReportData>
): ExcelConstancyData[] {
  const constancyData: ExcelConstancyData[] = [];
  
  for (const org of reportData.organizations) {
    for (const mData of org.members) {
      const constancyDataRow: ExcelConstancyData = {
        name: sanitizeExcelString(mData.name),
        organization: mData.organization,
        category: mapCategoryToLabel(mData.category),
        presentMeetings: mData.presentMeetings,
        totalMeetings: mData.eligibleMeetings
      };
      constancyData.push(constancyDataRow);
    }
  }
  
  return constancyData.sort((a, b) => a.name.localeCompare(b.name));
}

export function getOrganizationExportData(
  reportData: ReturnType<typeof getUnitReportData>
): ExcelOrganizationData[] {
  return reportData.organizations.map(org => {
    if (org.organizationName === "Sem organização identificada") {
      return {
        organization: org.organizationName,
        membersCount: org.totalMembers,
        averageAttendance: null,
        averagePercentage: null,
        cadastralStatus: org.totalMembers > 0 ? 'Revisar cadastro' : 'Nenhuma pendência'
      };
    }
    
    const rate = org.totalMembers > 0 ? (org.averageAttendance / org.totalMembers) : 0;
    return {
      organization: org.organizationName,
      membersCount: org.totalMembers,
      averageAttendance: org.averageAttendance,
      averagePercentage: rate,
      cadastralStatus: 'OK'
    };
  });
}

export function getFollowUpExportData(
  reportData: ReturnType<typeof getUnitReportData>
): ExcelFollowUpData[] {
  const seen = new Set<string>();
  const rows: ExcelFollowUpData[] = [];

  const pushItem = (
    mData: ReturnType<typeof getUnitReportData>['attentionMembers'][number],
    categoryOverride?: string
  ) => {
    const key = `${mData.memberId}:${categoryOverride || mData.context || mData.category}`;
    if (seen.has(key)) return;
    seen.add(key);
    const pct =
      mData.eligibleMeetings > 0
        ? mData.presentMeetings / mData.eligibleMeetings
        : 0;
    rows.push({
      name: sanitizeExcelString(mData.name),
      organization: mData.organization,
      category: sanitizeExcelString(categoryOverride || mData.context || mData.category),
      participation: `${mData.presentMeetings} de ${mData.eligibleMeetings}`,
      presentMeetings: mData.presentMeetings,
      eligibleMeetings: mData.eligibleMeetings,
      percentage: pct,
      phone:
        reportData.includeContactInfo && mData.phone
          ? sanitizeExcelString(formatarTelefoneBrasil(mData.phone) || mData.phone)
          : undefined,
    });
  };

  reportData.attentionMembers.forEach((m) => pushItem(m));

  const attentionIds = new Set(reportData.attentionMembers.map((m) => m.memberId));
  (reportData.absent4PlusMembers || []).forEach((m) => {
    if (!attentionIds.has(m.memberId)) {
      pushItem(m, 'Ausente 4+ domingos');
    }
  });

  (reportData.returnedMembers || []).forEach((m) => {
    pushItem(m, 'Retorno recente');
  });

  return rows;
}

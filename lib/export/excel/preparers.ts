import { Member, AttendanceSession, AttendanceRecord } from '../../types';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { getUnitReportData } from '../reports/unit-report';
import { getMemberAgeSummary, getMemberAttendanceGroup } from '../../utils';
import { ConsolidatedDateResult, isMemberEligibleForSession, getCompletedSessions } from '../../analytics/core';
import { parseISO, format } from 'date-fns';

import {
  ExcelSummaryData,
  ExcelParticipantData,
  ExcelAttendanceHistoryData,
  ExcelConstancyData,
  ExcelOrganizationData,
  ExcelFollowUpData,
  ExcelReportData
} from './types';

function mapCategoryToLabel(category: string): string {
  switch (category) {
    case 'high': return "Alta constância";
    case 'medium': return "Constância variável";
    case 'low': return "Baixa constância";
    case 'zero': return "Sem participação recente";
    case 'new': return "Sem base";
    case 'unclassified': return "Sem base"; // Unclassified gets grouped similarly visually or just "Sem base"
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
  retentionData?: any
): ExcelReportData {
  const reportData = getUnitReportData(unitName, periodLabel, analytics, allMembers, { includeContactInfo: false }, retentionData);

  const summary: ExcelSummaryData = {
    unitName: reportData.unitName,
    periodLabel: reportData.periodLabel,
    totalMembers: reportData.totalMembers,
    averageAttendance: reportData.averageAttendance,
    totalEligibleMeetings: reportData.totalEligibleMeetings,
    maxAttendance: reportData.maxAttendance?.value || 0,
    maxAttendanceDate: reportData.maxAttendance?.date || ''
  };

  const participants = getParticipantsExportData(allMembers, reportData, sessions, records);
  const attendanceHistory = getAttendanceHistoryExportData(
    reportData,
    sessions,
    records,
    analytics.consolidatedResults
  );
  const constancy = getConstancyExportData(reportData);
  const organizations = getOrganizationExportData(reportData);
  const followUp = getFollowUpExportData(reportData);

  let rawRetention = retentionData ?? null;
  if (!rawRetention && allMembers.length > 0 && allMembers[0]?.unitId) {
    try {
      const { getUnitNewMemberRetention } = require('../../analytics/new-member-retention');
      rawRetention = getUnitNewMemberRetention(allMembers[0].unitId);
    } catch {
      // ignore
    }
  }

  let retention = undefined;
  if (rawRetention) {
    const formatExcelDate = (dStr: string | null | undefined): string => {
      if (!dStr) return '—';
      const clean = String(dStr).split('T')[0];
      const parts = clean.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return clean;
    };

    const periodStart = rawRetention.period?.startDate ? formatExcelDate(rawRetention.period.startDate) : '';
    const periodEnd = rawRetention.period?.endDate ? formatExcelDate(rawRetention.period.endDate) : '';
    const periodLabelText = periodStart && periodEnd ? `${periodStart} a ${periodEnd}` : (rawRetention.periodLabel || 'Últimos 12 meses');

    const members = (rawRetention.nominalList || []).map((m: any) => {
      const memberObj = m.member || allMembers.find(mem => mem.id === m.memberId);
      const orgName = memberObj ? getMemberAttendanceGroup(memberObj) : 'Não definido';
      const presences = m.attendedMeetingsCount ?? m.presencesInWindow ?? 0;
      const eligible = m.eligibleMeetingsCount ?? rawRetention.consideredMeetings?.count ?? 12;

      return {
        name: m.fullName || memberObj?.fullName || 'Membro',
        baptismDate: formatExcelDate(m.baptismDate),
        organization: orgName,
        status: m.isActive ? 'Ativo' : 'Inativo',
        lastPresence: m.lastPresenceDate ? formatExcelDate(m.lastPresenceDate) : '—',
        consideredPresences: `${presences} de ${eligible}`,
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
      criteriaDescription: rawRetention.criteria || 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais (definido pela Estaca)',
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
        name: m.name,
        baptismDate: m.baptismDate,
        organization: m.organization,
        status: m.status,
        lastPresence: m.lastPresenceDate || '—',
        consideredPresences: m.isActive ? '1+ presença' : '0 presenças',
      })),
      cohorts: [],
    };
  }

  return {
    unitName,
    periodLabel,
    summary,
    participants,
    attendanceHistory,
    constancy,
    organizations,
    followUp,
    retention
  };
}

export function sanitizeExcelString(val: string | null | undefined): string {
  if (!val) return '';
  const s = String(val).trim();
  if (s.startsWith('=') || s.startsWith('+') || s.startsWith('-') || s.startsWith('@')) {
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
      if (fullMember) {
        const ageSummary = getMemberAgeSummary(fullMember);
        ageText = ageSummary.ageText || ageSummary.ageRangeText || "Não informado";
      }
      
      let lastPresenceLabel = "Nenhuma";
      const lastPresenceIso = memberLastPresence.get(mData.memberId);
      if (lastPresenceIso) {
        try {
          lastPresenceLabel = format(parseISO(lastPresenceIso), "dd/MM/yyyy");
        } catch (e) {
          lastPresenceLabel = lastPresenceIso;
        }
      }
      
      participants.push({
        name: sanitizeExcelString(mData.name),
        organization: mData.organization,
        age: ageText,
        presentMeetings: mData.presentMeetings,
        totalMeetings: mData.eligibleMeetings,
        percentage: mData.percentage,
        lastPresence: lastPresenceLabel,
        classification: mapCategoryToLabel(mData.category)
      });
    }
  }
  
  return participants.sort((a, b) => a.name.localeCompare(b.name));
}

export function getAttendanceHistoryExportData(
  reportData: ReturnType<typeof getUnitReportData>,
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  consolidatedResults: ConsolidatedDateResult[] = []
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

        sortedResults.forEach((result, index) => {
          const present = result.members[member.memberId]?.present === true;
          dates[dateLabels[index]] = present ? '✓' : '×';
          if (present) presentCount++;
        });

        historyRecords.push({
          name: sanitizeExcelString(member.name),
          organization: member.organization,
          dates,
          total: `${presentCount}/${sortedResults.length}`,
          percentage: sortedResults.length > 0 ? presentCount / sortedResults.length : 0,
          attendedCount: presentCount,
          eligibleCount: sortedResults.length,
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
  return reportData.attentionMembers.map(mData => ({
    name: sanitizeExcelString(mData.name),
    organization: mData.organization,
    category: mData.context || mData.category,
    participation: `${mData.presentMeetings} de ${mData.eligibleMeetings}`
  }));
}

import { Member, AttendanceSession, AttendanceRecord } from "../../types";
import { getUnitAnalytics } from "@/lib/analytics/unit-metrics";
import { isMemberEligibleForSession, getCompletedSessions } from "@/lib/analytics/core";
import { getUnitNewMemberRetention } from "@/lib/analytics/new-member-retention";
import { getMemberAttendanceGroup, getMemberAgeSummary, formatarTelefoneBrasil } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  formatActivityWindowCriteria,
} from "@/lib/services/stake-system-settings";
import { 
  UnitReportData, 
  OrganizationSummaryData,
  OrganizationReportData, 
  MemberParticipationData, 
  UnitExportOptions,
  NewMemberRetentionReportData,
  NewMemberRetentionReportMember
} from "./types";

function getAttentionSortRank(m: MemberParticipationData): number {
  if (m.attentionStatus === "drop") return 1;
  if (m.category === "zero") return 2;
  if (m.category === "low") return 3;
  return 99;
}

function buildMemberParticipationData(
  m: Member,
  organization: string,
  analytics: ReturnType<typeof getUnitAnalytics>,
  includeContactInfo?: boolean,
  overrides?: {
    lastPresence?: string;
    lastPresenceIso?: string;
    forcedContext?: string;
    forcedAttentionStatus?: "drop" | "none";
  }
): MemberParticipationData {
  const stats = analytics.retention.memberStats ? analytics.retention.memberStats[m.id] : null;
  const eligible = stats ? stats.totalEligible : analytics.quality.completed;
  const present = stats ? stats.presentCount : 0;
  const percentage = eligible > 0 ? (present / eligible) * 100 : 0;
  const participationStats = analytics.retention.participationStats;
  const category = getAttendanceCategory(m.id, percentage, eligible, participationStats);

  const isDrop = analytics.alerts.dropMembers.some((drop: any) => drop.id === m.id);
  const attentionStatus: "drop" | "none" = overrides?.forcedAttentionStatus ?? (isDrop ? "drop" : "none");

  let context = overrides?.forcedContext;
  if (!context) {
    if (attentionStatus === "drop") {
      context = "Redução recente";
    } else if (category === "zero") {
      context = "Sem participação recente";
    } else if (category === "low") {
      context = "Baixa constância";
    } else if (category === "medium") {
      context = "Constância variável";
    } else if (category === "high") {
      context = "Alta constância";
    }
  }

  const ageSummary = getMemberAgeSummary(m);

  const data: MemberParticipationData = {
    memberId: m.id,
    name: m.fullName,
    organization,
    eligibleMeetings: eligible,
    presentMeetings: present,
    percentage: Math.round(percentage),
    category,
    attentionStatus,
    context,
    ageText: ageSummary.ageText || undefined,
    lastPresence: overrides?.lastPresence,
    lastPresenceIso: overrides?.lastPresenceIso,
  };

  if (includeContactInfo && m.phone) {
    data.phone = formatarTelefoneBrasil(m.phone) || m.phone;
  }

  return data;
}

function formatSafeDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const cleanStr = String(dateStr).split('T')[0];
    const parts = cleanStr.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = parts[1];
      const day = parts[2];
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function getAttendanceCategory(
  memberId: string, 
  percentage: number, 
  eligible: number, 
  participationStats: Record<string, string[]>
): MemberParticipationData["category"] {
  if (participationStats["Alta constância"]?.includes(memberId)) return "high";
  if (participationStats["Constância variável"]?.includes(memberId)) return "medium";
  if (participationStats["Baixa constância"]?.includes(memberId)) return "low";
  if (participationStats["Sem participação recente"]?.includes(memberId)) return "zero";
  if (eligible <= 0) return "new";
  
  // If they have eligible meetings but are not in ANY participationStats bucket,
  // it means they have 0 presences AND 0 history.
  if (percentage === 0) return "unclassified";
  
  // Fallback
  if (percentage >= 75) return "high";
  if (percentage >= 40) return "medium";
  if (percentage > 0) return "low";
  return "zero";
}

/**
 * Prepares the complete Unit Report Data by consuming the existing unit-metrics.
 * This function acts as the bridge between the raw analytics and the export formats (PDF/Excel).
 */
export function getUnitReportData(
  unitName: string,
  periodLabel: string,
  analytics: ReturnType<typeof getUnitAnalytics>,
  allMembers: Member[],
  options?: UnitExportOptions,
  retentionParam?: any
): UnitReportData {
  
  const totalMembers = allMembers.filter(m => !m.isFriendOfChurch && m.participatesInAttendance !== false).length;
  const attentionMembers: MemberParticipationData[] = [];
  const highlightMembers: MemberParticipationData[] = [];
  
  // 1. Prepare Organization Breakdown
  const organizations: OrganizationSummaryData[] = analytics.groupAttendance.orgAverages.map(group => {
    // Find members belonging to this group to calculate member participation
    const groupMembers = allMembers.filter(m => 
      !m.isFriendOfChurch && 
      m.participatesInAttendance !== false && 
      getMemberAttendanceGroup(m) === group.originalName
    );
    
    const uniqueGroupMembers = Array.from(new Map(groupMembers.map(m => [m.id, m])).values());
    
    const membersData = uniqueGroupMembers.map(m => {
      const memberData = buildMemberParticipationData(
        m,
        group.originalName,
        analytics,
        options?.includeContactInfo
      );

      // Add to attention lists if they fall in one of these categories
      if (memberData.attentionStatus === "drop" || memberData.category === "zero" || memberData.category === "low") {
        attentionMembers.push(memberData);
      } else if (memberData.category === "high") {
        highlightMembers.push(memberData);
      }

      return memberData;
    });
    
    // Sort members by percentage descending, then by name
    membersData.sort((a, b) => {
      if (b.percentage !== a.percentage) return b.percentage - a.percentage;
      return a.name.localeCompare(b.name);
    });
    
    return {
      organizationName: group.originalName,
      totalMembers: group.memberIds.length,
      averageAttendance: group.avg || 0,
      members: membersData
    };
  });
  
  // Sort organizations by predefined unit order
  const orgOrder = [
    'Primária',
    'Moças',
    'Quóruns do Sacerdócio Aarônico',
    'Sociedade de Socorro',
    'Quórum de élderes'
  ];
  organizations.sort((a, b) => {
    const idxA = orgOrder.indexOf(a.organizationName);
    const idxB = orgOrder.indexOf(b.organizationName);
    const orderA = idxA !== -1 ? idxA : 99;
    const orderB = idxB !== -1 ? idxB : 99;
    return orderA - orderB;
  });

  
  // Add Sem organização identificada
  const naoDefinidoMembers = allMembers.filter(m => 
    !m.isFriendOfChurch && 
    m.participatesInAttendance !== false && 
    getMemberAttendanceGroup(m) === "Não definido"
  );
  
  const uniqueNaoDefinido = Array.from(new Map(naoDefinidoMembers.map(m => [m.id, m])).values());
  
  const naoDefinidoMembersData = uniqueNaoDefinido.map(m => {
    const memberData = buildMemberParticipationData(
      m,
      "Sem organização identificada",
      analytics,
      options?.includeContactInfo
    );

    if (memberData.attentionStatus === "drop" || memberData.category === "zero" || memberData.category === "low") {
      attentionMembers.push(memberData);
    } else if (memberData.category === "high") {
      highlightMembers.push(memberData);
    }

    return memberData;
  });

  naoDefinidoMembersData.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });

  organizations.push({
    organizationName: "Sem organização identificada",
    totalMembers: uniqueNaoDefinido.length,
    averageAttendance: -1, // Use -1 to represent '—'
    members: naoDefinidoMembersData
  });


  // 2. Prepare overall Constance Distribution
  const participationStats = analytics.retention.participationStats;
  const classifiedMembersCount = 
    participationStats["Alta constância"].length +
    participationStats["Constância variável"].length +
    participationStats["Baixa constância"].length +
    participationStats["Sem participação recente"].length;
    
  const constancyDistribution = {
    high: { count: participationStats["Alta constância"].length, percentage: classifiedMembersCount > 0 ? (participationStats["Alta constância"].length / classifiedMembersCount) * 100 : 0 },
    medium: { count: participationStats["Constância variável"].length, percentage: classifiedMembersCount > 0 ? (participationStats["Constância variável"].length / classifiedMembersCount) * 100 : 0 },
    low: { count: participationStats["Baixa constância"].length, percentage: classifiedMembersCount > 0 ? (participationStats["Baixa constância"].length / classifiedMembersCount) * 100 : 0 },
    zero: { count: participationStats["Sem participação recente"].length, percentage: classifiedMembersCount > 0 ? (participationStats["Sem participação recente"].length / classifiedMembersCount) * 100 : 0 }
  };

  // 3. Prepare Evolution Chart
  const evolutionChart = analytics.evolutionChart.map(point => ({
    date: point.label,
    total: point.total,
    members: point.membros,
    visitors: point.amigos,
    online: point.transmissao
  }));

  // Max Attendance
  let maxAttendance = null;
  if (evolutionChart.length > 0) {
    const maxPoint = evolutionChart.reduce((max, current) => current.total > max.total ? current : max);
    maxAttendance = { value: maxPoint.total, date: maxPoint.date };
  }

  // Presence Distribution
  const presenceDistribution = analytics.distribution.presencesCountArr.map(item => ({
    presentCount: item.count,
    membersCount: item.members
  }));
  
  // Sort attention members logically (drop first, then zero, then low, then by name)
  attentionMembers.sort((a, b) => {
    const orderA = getAttentionSortRank(a);
    const orderB = getAttentionSortRank(b);
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, "pt-BR");
  });

  // Sort highlight members alphabetically
  highlightMembers.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const returnedMembers: MemberParticipationData[] = (analytics.alerts?.returnedMembers || []).map((m: Member) =>
    buildMemberParticipationData(m, getMemberAttendanceGroup(m), analytics, options?.includeContactInfo, {
      forcedContext: "Retorno recente",
      forcedAttentionStatus: "none",
    })
  );

  const absent4PlusMembers: MemberParticipationData[] = (analytics.alerts?.absent4PlusMembers || []).map((m: Member) =>
    buildMemberParticipationData(m, getMemberAttendanceGroup(m), analytics, options?.includeContactInfo, {
      forcedContext: "Ausente 4+ domingos",
    })
  );

  const meetingBreakdown = (analytics.meetingBreakdown || []).map((item) => ({
    name: item.name,
    type: (item.isMainMeeting ? "main" : "group") as "main" | "group",
    average: Math.round(item.averageAttendance),
    sessionsCount: item.meetingsCount,
    peak: item.uniqueParticipants,
    uniqueParticipants: item.uniqueParticipants,
  }));

  const qCompleted = analytics.quality?.completed ?? 0;
  const qNoMeeting = analytics.quality?.noMeeting ?? 0;
  const qNotRecorded = analytics.quality?.notRecorded ?? 0;
  const parsedManualDiff = Number.parseFloat(analytics.quality?.avgDifference ?? "0");
  const qualityStats = {
    completed: qCompleted,
    noMeeting: qNoMeeting,
    notRecorded: qNotRecorded,
    totalExpected: qCompleted + qNoMeeting + qNotRecorded,
    avgManualDiff: analytics.quality?.manualComparisons && Number.isFinite(parsedManualDiff) ? parsedManualDiff : null,
  };

  // 4. Retenção de Membros Novos
  let rawRetention = options?.retention ?? retentionParam ?? null;
  if (!rawRetention && allMembers.length > 0 && allMembers[0]?.unitId) {
    try {
      rawRetention = getUnitNewMemberRetention(allMembers[0].unitId);
    } catch {
      // ignore
    }
  }

  let retentionFormatted: NewMemberRetentionReportData | null = null;
  if (rawRetention) {
    const periodStart = rawRetention.period?.startDate ? formatSafeDate(rawRetention.period.startDate) : "";
    const periodEnd = rawRetention.period?.endDate ? formatSafeDate(rawRetention.period.endDate) : "";
    const periodLabelText = periodStart && periodEnd ? `${periodStart} a ${periodEnd}` : "Últimos 12 meses";

    const membersMapped: NewMemberRetentionReportMember[] = (rawRetention.nominalList || []).map((m: any) => {
      const memberObj = m.member || allMembers.find(mem => mem.id === m.memberId);
      const orgName = memberObj ? getMemberAttendanceGroup(memberObj) : "Não definido";
      return {
        memberId: m.memberId,
        name: m.fullName || memberObj?.fullName || "Membro",
        baptismDate: formatSafeDate(m.baptismDate),
        organization: orgName,
        status: m.isActive ? "Ativo" : "Inativo",
        isActive: Boolean(m.isActive),
        lastPresenceDate: m.lastPresenceDate ? formatSafeDate(m.lastPresenceDate) : "—",
      };
    });

    retentionFormatted = {
      periodLabel: periodLabelText,
      startDate: periodStart,
      endDate: periodEnd,
      criteriaDescription: `${formatActivityWindowCriteria(
        rawRetention.activityMeetingsWindow ?? DEFAULT_ACTIVITY_MEETINGS_WINDOW
      )} (definido pela Estaca)`,
      consideredMeetingsCount: rawRetention.consideredMeetings?.count ?? 0,
      totalBaptized: rawRetention.totalBaptized ?? 0,
      activeCount: rawRetention.activeCount ?? 0,
      inactiveCount: rawRetention.inactiveCount ?? 0,
      retentionRate: rawRetention.retentionRate ?? 0,
      members: membersMapped,
    };
  }

  return {
    unitName,
    periodLabel,
    averageAttendance: analytics.summary.avg,
    totalMembers,
    totalEligibleMeetings: analytics.quality.completed,
    maxAttendance,
    evolutionChart,
    organizations,
    constancyDistribution,
    presenceDistribution,
    attentionMembers,
    highlightMembers,
    needsAttentionCount: analytics.alerts.absent4PlusMembers.length,
    recentDropsCount: analytics.alerts.dropMembers.length,
    retention: retentionFormatted,
    uniqueParticipants: analytics.summary.unique,
    averageDifference: analytics.comparison ? analytics.comparison.percentChange : analytics.summary.avgDiff,
    unclassifiedCount: Math.max(0, totalMembers - classifiedMembersCount),
    meetingBreakdown,
    returnedMembers,
    absent4PlusMembers,
    qualityStats,
    familySummary: options?.familySummary ?? null,
    callingsSummary: options?.callingsSummary ?? null,
    aaronicPriesthood: options?.aaronicPriesthood ?? null,
    includeContactInfo: Boolean(options?.includeContactInfo),
  };
}

/**
 * Prepares the export data for a specific organization.
 */
export function getOrganizationReportData(
  organizationName: string,
  periodLabel: string,
  analytics: ReturnType<typeof getUnitAnalytics>,
  allMembers: Member[],
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  options?: UnitExportOptions
): OrganizationReportData | null {
  
  // 1. Validate Organization exists (fallback to empty metrics on 0-meeting periods)
  const org = analytics.groupAttendance.orgAverages.find(o => o.originalName === organizationName) ?? {
    name: organizationName,
    originalName: organizationName,
    avg: 0,
    memberIds: [],
  };

  // 2. Identify organization members
  const orgMembers = allMembers.filter(m => 
    !m.isFriendOfChurch && 
    m.participatesInAttendance !== false && 
    getMemberAttendanceGroup(m) === organizationName
  );
  
  const uniqueOrgMembers = Array.from(new Map(orgMembers.map(m => [m.id, m])).values());

  // 3. Process members and calculate stats without changing core metrics
  const membersData: MemberParticipationData[] = [];
  const attentionMembers: MemberParticipationData[] = [];
  const highlightMembers: MemberParticipationData[] = [];

  const constancyDistribution = {
    high: { count: 0, percentage: 0 },
    medium: { count: 0, percentage: 0 },
    low: { count: 0, percentage: 0 },
    zero: { count: 0, percentage: 0 }
  };

  let validMembersCount = 0;

  uniqueOrgMembers.forEach(m => {
    let lastPresenceIso: string | undefined;
    let lastPresenceLabel = "Nenhuma";

    // Find the latest session this member attended
    const memberRecords = records.filter(r => r.memberId === m.id && r.present);
    if (memberRecords.length > 0) {
      const memberSessions = memberRecords.map(r => {
        const s = sessions.find(sess => sess.id === r.sessionId);
        return s ? s.sessionDate : "";
      }).filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

      if (memberSessions.length > 0) {
        lastPresenceIso = memberSessions[0];
        try {
          lastPresenceLabel = format(parseISO(lastPresenceIso), "dd/MM/yyyy");
        } catch {
          lastPresenceLabel = lastPresenceIso;
        }
      }
    }

    const memberData = buildMemberParticipationData(
      m,
      organizationName,
      analytics,
      options?.includeContactInfo,
      { lastPresence: lastPresenceLabel, lastPresenceIso }
    );

    membersData.push(memberData);

    // Collect constancy strictly by the core analytical category
    const category = memberData.category;
    if (category === "high") constancyDistribution.high.count++;
    else if (category === "medium") constancyDistribution.medium.count++;
    else if (category === "low") constancyDistribution.low.count++;
    else if (category === "zero") constancyDistribution.zero.count++;

    // Unclassified and New members are not part of the denominator
    if (category !== "new" && category !== "unclassified") validMembersCount++;

    if (memberData.attentionStatus === "drop" || category === "zero" || category === "low") {
      attentionMembers.push(memberData);
    } else if (category === "high") {
      highlightMembers.push(memberData);
    }
  });

  if (validMembersCount > 0) {
    constancyDistribution.high.percentage = (constancyDistribution.high.count / validMembersCount) * 100;
    constancyDistribution.medium.percentage = (constancyDistribution.medium.count / validMembersCount) * 100;
    constancyDistribution.low.percentage = (constancyDistribution.low.count / validMembersCount) * 100;
    constancyDistribution.zero.percentage = (constancyDistribution.zero.count / validMembersCount) * 100;
  }

  // 4. Calculate Max Attendance & Weekly Evolution for the organization locally
  let maxAttendance = null;
  let max = 0;
  let maxDate = "";
  const evolutionChart: Array<{ date: string; total: number }> = [];

  const completedSessions = getCompletedSessions(sessions);
  const consolidatedResults = analytics.consolidatedResults || [];
  const orgMemberIds = new Set(uniqueOrgMembers.map(member => member.id));
  const sortedSessions = [...completedSessions].sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
  const sortedResults = [...consolidatedResults].sort((a, b) => a.date.localeCompare(b.date));

  const formatShortChartDate = (isoDate: string): string => {
    try {
      return format(parseISO(isoDate), "dd/MM");
    } catch {
      return isoDate;
    }
  };

  if (sortedResults.length > 0) {
    sortedResults.forEach(result => {
      const present = result.uniquePresentMemberIds
        .filter(memberId => orgMemberIds.has(memberId)).length;
      evolutionChart.push({
        date: formatShortChartDate(result.date),
        total: present,
      });
      if (present > max) {
        max = present;
        maxDate = result.date;
      }
    });
  } else {
    // Group fallback sessions by date if consolidatedResults is empty
    const sessionsByDate = new Map<string, AttendanceSession[]>();
    sortedSessions.forEach(s => {
      const list = sessionsByDate.get(s.sessionDate) || [];
      list.push(s);
      sessionsByDate.set(s.sessionDate, list);
    });
    sessionsByDate.forEach((daySessions, date) => {
      const presentSet = new Set<string>();
      daySessions.forEach(s => {
        records.forEach(r => {
          if (r.sessionId === s.id && r.present && orgMemberIds.has(r.memberId)) {
            presentSet.add(r.memberId);
          }
        });
      });
      const count = presentSet.size;
      evolutionChart.push({
        date: formatShortChartDate(date),
        total: count,
      });
      if (count > max) {
        max = count;
        maxDate = date;
      }
    });
  }

  if (max > 0) {
    maxAttendance = { value: max, date: formatShortChartDate(maxDate) };
  }

  // 5. Sort members BEFORE building history matrix so Historico matches Participantes
  membersData.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name, "pt-BR");
  });

  // 6. Build History Matrix
  const dates = sortedResults.length > 0
    ? sortedResults.map(result => result.date)
    : Array.from(new Set(sortedSessions.map(s => s.sessionDate)));

  const historyRecords = membersData.map(m => {
    const presences: Record<string, string> = {};
    let presentCount = 0;
    let eligibleCount = 0;

    if (sortedResults.length > 0) {
      sortedResults.forEach(result => {
        const present = result.members[m.memberId]?.present === true;
        const dateEligibleSet = analytics.rosterByDate?.get(result.date);
        const isEligible = present || !dateEligibleSet || dateEligibleSet.has(m.memberId);
        if (!isEligible) {
          presences[result.date] = '-';
        } else {
          eligibleCount++;
          presences[result.date] = present ? '✓' : '×';
          if (present) presentCount++;
        }
      });
    } else {
      dates.forEach(date => {
        const daySessions = sortedSessions.filter(s => s.sessionDate === date);
        let eligibleForDate = false;
        let presentOnDate = false;
        for (const s of daySessions) {
          const sessionRecords = records.filter(r => r.sessionId === s.id);
          if (isMemberEligibleForSession(m.memberId, s, sessionRecords)) {
            eligibleForDate = true;
            if (sessionRecords.some(r => r.memberId === m.memberId && r.present)) {
              presentOnDate = true;
            }
          }
        }
        if (eligibleForDate) {
          eligibleCount++;
          presences[date] = presentOnDate ? '✓' : '×';
          if (presentOnDate) presentCount++;
        } else {
          presences[date] = '-';
        }
      });
    }

    const percentage = eligibleCount > 0 ? (presentCount / eligibleCount) * 100 : 0;

    return {
      memberId: m.memberId,
      name: m.name,
      organization: m.organization,
      presences,
      total: `${presentCount}/${eligibleCount}`,
      percentage: Math.round(percentage)
    };
  });

  attentionMembers.sort((a, b) => {
    const orderA = getAttentionSortRank(a);
    const orderB = getAttentionSortRank(b);
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, "pt-BR");
  });

  highlightMembers.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const returnedMembers = (analytics.alerts?.returnedMembers || [])
    .filter((m: Member) => orgMemberIds.has(m.id))
    .map((m: Member) =>
      buildMemberParticipationData(m, organizationName, analytics, options?.includeContactInfo, {
        forcedContext: "Retorno recente",
        forcedAttentionStatus: "none",
      })
    );

  return {
    unitName: options?.unitName,
    organizationName,
    periodLabel,
    totalMembers: uniqueOrgMembers.length,
    averageAttendance: org.avg || 0,
    totalEligibleMeetings: analytics.quality.completed,
    maxAttendance,
    unclassifiedCount: Math.max(0, uniqueOrgMembers.length - validMembersCount),
    includeContactInfo: Boolean(options?.includeContactInfo),
    evolutionChart,
    returnedMembers,
    constancyDistribution,
    members: membersData,
    attentionMembers,
    highlightMembers,
    history: {
      dates,
      records: historyRecords
    }
  };
}

/**
 * Prepares a flat list of all members and their participation stats.
 * Useful for Excel exports or simple tabular PDF lists.
 */
export function getMemberParticipationExport(
  unitReportData: UnitReportData
): MemberParticipationData[] {
  const allMembers: MemberParticipationData[] = [];
  
  unitReportData.organizations.forEach(org => {
    allMembers.push(...org.members);
  });
  
  // Sort alphabetically by default for a general list
  allMembers.sort((a, b) => a.name.localeCompare(b.name));
  
  return allMembers;
}

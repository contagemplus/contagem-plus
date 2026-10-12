import { Member, AttendanceSession, AttendanceRecord } from "../../types";
import { getUnitAnalytics } from "@/lib/analytics/unit-metrics";
import { isMemberEligibleForSession, getCompletedSessions } from "@/lib/analytics/core";
import { getMemberAttendanceGroup, resolveAttendanceGroupFromSnapshot, getMemberAgeSummary } from "@/lib/utils";
import { 
  UnitReportData, 
  OrganizationSummaryData,
  OrganizationReportData, 
  MemberParticipationData, 
  UnitExportOptions,
  NewMemberRetentionReportData,
  NewMemberRetentionReportMember
} from "./types";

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
      // Use memberStats if available, otherwise calculate fallback
      const stats = analytics.retention.memberStats ? analytics.retention.memberStats[m.id] : null;
      const eligible = stats ? stats.totalEligible : analytics.quality.completed;
      const present = stats ? stats.presentCount : 0;
      const percentage = eligible > 0 ? (present / eligible) * 100 : 0;
      
      const participationStats = analytics.retention.participationStats;
      let category = getAttendanceCategory(m.id, percentage, eligible, participationStats);
      
      let attentionStatus: "drop" | "none" = "none";
      const isDrop = analytics.alerts.dropMembers.some((drop: any) => drop.id === m.id);
      let context = undefined;
      if (isDrop) {
        attentionStatus = "drop";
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
      
      let ageText = undefined;
      const ageSummary = getMemberAgeSummary(m);
      if (ageSummary.ageText) {
        ageText = ageSummary.ageText;
      }

      const memberData: MemberParticipationData = {
        memberId: m.id,
        name: m.fullName,
        organization: group.originalName,
        eligibleMeetings: eligible,
        presentMeetings: present,
        percentage: Math.round(percentage),
        category,
        attentionStatus,
        context,
        ageText
      };
      
      if (options?.includeContactInfo && m.phone) {
        memberData.phone = m.phone;
      }

      // Add to attention lists if they fall in one of these categories
      if (attentionStatus === "drop" || category === "zero" || category === "low") {
        attentionMembers.push(memberData);
      } else if (category === "high") {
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
    const stats = analytics.retention.memberStats ? analytics.retention.memberStats[m.id] : null;
    const eligible = stats ? stats.totalEligible : analytics.quality.completed;
    const present = stats ? stats.presentCount : 0;
    const percentage = eligible > 0 ? (present / eligible) * 100 : 0;
    const participationStats = analytics.retention.participationStats;
    let category = getAttendanceCategory(m.id, percentage, eligible, participationStats);
    
    let attentionStatus: "drop" | "none" = "none";
    const isDrop = analytics.alerts.dropMembers.some((drop: any) => drop.id === m.id);
    let context = undefined;
    if (isDrop) {
      attentionStatus = "drop";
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
    
    let ageText = undefined;
    const ageSummary = getMemberAgeSummary(m);
    if (ageSummary.ageText) {
      ageText = ageSummary.ageText;
    }

    const memberData: MemberParticipationData = {
      memberId: m.id,
      name: m.fullName,
      organization: "Sem organização identificada",
      eligibleMeetings: eligible,
      presentMeetings: present,
      percentage: Math.round(percentage),
      category,
      attentionStatus,
      context,
      ageText
    };
    
    if (options?.includeContactInfo && m.phone) {
      memberData.phone = m.phone;
    }

    if (attentionStatus === "drop" || category === "zero" || category === "low") {
      attentionMembers.push(memberData);
    } else if (category === "high") {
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
  const attentionCategoryOrder = { "drop": 1, "zero": 2, "low": 3 };
  attentionMembers.sort((a, b) => {
    const orderA = attentionCategoryOrder[a.category as keyof typeof attentionCategoryOrder] || 99;
    const orderB = attentionCategoryOrder[b.category as keyof typeof attentionCategoryOrder] || 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });

  // Sort highlight members alphabetically
  highlightMembers.sort((a, b) => a.name.localeCompare(b.name));

  // 4. Retenção de Membros Novos
  let rawRetention = options?.retention ?? retentionParam ?? null;
  if (!rawRetention && allMembers.length > 0 && allMembers[0]?.unitId) {
    try {
      const { getUnitNewMemberRetention } = require("@/lib/analytics/new-member-retention");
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
      criteriaDescription: "Pelo menos 1 presença nas últimas 12 reuniões sacramentais (definido pela Estaca)",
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
    retention: retentionFormatted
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
  
  // 1. Validate Organization exists
  const org = analytics.groupAttendance.orgAverages.find(o => o.originalName === organizationName);
  if (!org) return null;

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
    // Member base stats
    const stats = analytics.retention.memberStats ? analytics.retention.memberStats[m.id] : null;
    const eligible = stats ? stats.totalEligible : analytics.quality.completed;
    const present = stats ? stats.presentCount : 0;
    const percentage = eligible > 0 ? (present / eligible) * 100 : 0;
    
    const participationStats = analytics.retention.participationStats;
    let category = getAttendanceCategory(m.id, percentage, eligible, participationStats);

    let attentionStatus: "drop" | "none" = "none";
    const isDrop = analytics.alerts.dropMembers.some((drop: any) => drop.id === m.id);
    let context = undefined;
    if (isDrop) {
      attentionStatus = "drop";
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

    let ageText = undefined;
    const ageSummary = getMemberAgeSummary(m);
    if (ageSummary.ageText) {
      ageText = ageSummary.ageText;
    }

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
          const { format, parseISO } = require("date-fns");
          lastPresenceLabel = format(parseISO(lastPresenceIso), "dd/MM/yyyy");
        } catch {
          lastPresenceLabel = lastPresenceIso;
        }
      }
    }

    const memberData: MemberParticipationData = {
      memberId: m.id,
      name: m.fullName,
      organization: organizationName,
      eligibleMeetings: eligible,
      presentMeetings: present,
      percentage: Math.round(percentage),
      category,
      attentionStatus,
      context,
      ageText,
      lastPresence: lastPresenceLabel,
      lastPresenceIso
    };

    if (options?.includeContactInfo && m.phone) {
      memberData.phone = m.phone;
    }

    membersData.push(memberData);

    // Collect constancy strictly by the core analytical category
    if (category === "high") constancyDistribution.high.count++;
    else if (category === "medium") constancyDistribution.medium.count++;
    else if (category === "low") constancyDistribution.low.count++;
    else if (category === "zero") constancyDistribution.zero.count++;
    
    // Unclassified and New members are not part of the denominator
    if (category !== "new" && category !== "unclassified") validMembersCount++;

    if (attentionStatus === "drop" || category === "zero" || category === "low") {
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

  // 4. Calculate Max Attendance for the organization locally
  let maxAttendance = null;
  let max = 0;
  let maxDate = "";
  
  const completedSessions = getCompletedSessions(sessions);
  const consolidatedResults = analytics.consolidatedResults || [];
  const orgMemberIds = new Set(uniqueOrgMembers.map(member => member.id));

  if (consolidatedResults.length > 0) {
    consolidatedResults.forEach(result => {
      const present = result.uniquePresentMemberIds
        .filter(memberId => orgMemberIds.has(memberId)).length;
      if (present > max) {
        max = present;
        maxDate = result.date;
      }
    });
  } else {
    completedSessions.forEach(s => {
      const sRecords = records.filter(r => {
        if (r.sessionId !== s.id || !r.present) return false;
        return orgMemberIds.has(r.memberId);
      });
      if (sRecords.length > max) {
        max = sRecords.length;
        maxDate = s.sessionDate;
      }
    });
  }

  if (max > 0) {
    try {
      const { format, parseISO } = require("date-fns");
      maxAttendance = { value: max, date: format(parseISO(maxDate), "dd/MM") };
    } catch {
      maxAttendance = { value: max, date: maxDate };
    }
  }

  // 5. Build History Matrix
  const sortedSessions = [...completedSessions].sort((a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());
  const sortedResults = [...consolidatedResults].sort((a, b) => a.date.localeCompare(b.date));
  const dates = sortedResults.length > 0
    ? sortedResults.map(result => result.date)
    : sortedSessions.map(s => s.sessionDate);
  
  const historyRecords = membersData.map(m => {
    const presences: Record<string, string> = {};
    let presentCount = 0;
    let eligibleCount = 0;
    
    if (sortedResults.length > 0) {
      sortedResults.forEach(result => {
        eligibleCount++;
        const present = result.members[m.memberId]?.present === true;
        presences[result.date] = present ? '✓' : '×';
        if (present) presentCount++;
      });
    } else {
      sortedSessions.forEach(s => {
        const sessionRecords = records.filter(r => r.sessionId === s.id);
        const isEligible = isMemberEligibleForSession(m.memberId, s, sessionRecords);
        if (isEligible) {
          eligibleCount++;
          const rec = sessionRecords.find(r => r.memberId === m.memberId);
          if (rec && rec.present) {
            presences[s.sessionDate] = '✓';
            presentCount++;
          } else {
            presences[s.sessionDate] = '×';
          }
        } else {
          presences[s.sessionDate] = '-';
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

  // 6. Sorting
  membersData.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });
  
  const attentionCategoryOrder = { "drop": 1, "zero": 2, "low": 3 };
  attentionMembers.sort((a, b) => {
    const orderA = attentionCategoryOrder[a.category as keyof typeof attentionCategoryOrder] || 99;
    const orderB = attentionCategoryOrder[b.category as keyof typeof attentionCategoryOrder] || 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });

  highlightMembers.sort((a, b) => a.name.localeCompare(b.name));

  return {
    organizationName,
    periodLabel,
    totalMembers: orgMembers.length,
    averageAttendance: org.avg || 0,
    totalEligibleMeetings: analytics.quality.completed,
    maxAttendance,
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

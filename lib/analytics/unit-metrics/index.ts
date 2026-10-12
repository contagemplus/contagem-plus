import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';
import { 
  calculateAverageParticipation, 
  calculateUniquePeople, 
  getCompletedSessions,
  calculateMemberParticipation,
  ParticipationClassification,
  calculateOrgAverages,
  getConsolidatedPeriodResults,
  calculateMeetingBreakdown,
  MeetingBreakdownItem,
  ConsolidatedDateResult
} from '../core';
import { calculateRetentionAlerts } from '../../services/retention';
import { buildMemberAttendanceTimeline, calculateMemberRecentSummary } from '../member-attendance';
import { resolveAttendanceGroupFromSnapshot } from '../../utils';

export function getParticipationSummary(
  currentSessions: AttendanceSession[],
  prevSessions: AttendanceSession[] | null,
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  periodResults?: ConsolidatedDateResult[],
  prevResults?: ConsolidatedDateResult[]
) {
  if (periodResults && periodResults.length > 0) {
    const count = periodResults.length;
    const uniqueSet = new Set<string>();
    periodResults.forEach((r) => r.uniquePresentMemberIds.forEach((id) => uniqueSet.add(id)));
    const unique = uniqueSet.size;
    const totalPartSum = periodResults.reduce((acc, r) => acc + r.totalParticipation, 0);
    const avg = count > 0 ? Math.round(totalPartSum / count) : 0;

    let avgDiff: number | null = null;
    let prevAvg: number | null = null;
    if (prevResults && prevResults.length > 0) {
      const prevCount = prevResults.length;
      const prevPartSum = prevResults.reduce((acc, r) => acc + r.totalParticipation, 0);
      prevAvg = prevCount > 0 ? Math.round(prevPartSum / prevCount) : 0;
      if (prevAvg > 0) {
        avgDiff = Math.round(((avg - prevAvg) / prevAvg) * 100);
      }
    }

    return { avg, unique, count, avgDiff, prevAvg };
  }

  const currentCompleted = getCompletedSessions(currentSessions);
  const currentRecords = currentCompleted.flatMap(s => getRecordsForSession(s.id));
  
  const avg = Math.round(calculateAverageParticipation(currentCompleted, currentRecords, members));
  const unique = calculateUniquePeople(currentCompleted, currentRecords, members);
  const count = currentCompleted.length;
  
  let avgDiff: number | null = null;
  let prevAvg: number | null = null;
  
  if (prevSessions) {
    const prevCompleted = getCompletedSessions(prevSessions);
    const prevRecords = prevCompleted.flatMap(s => getRecordsForSession(s.id));
    prevAvg = Math.round(calculateAverageParticipation(prevCompleted, prevRecords, members));
    if (prevAvg > 0) {
      avgDiff = Math.round(((avg - prevAvg) / prevAvg) * 100);
    }
  }
  
  return { avg, unique, count, avgDiff, prevAvg };
}

export function getRetentionSummary(
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  nominalMembers: Member[],
  allUnitSessions?: AttendanceSession[],
  periodResults?: ConsolidatedDateResult[]
) {
  const pStats: Record<ParticipationClassification, string[]> = {
    'Frequente': [],
    'Intermitente': [],
    'Ocasional': [],
    'Sem presença': [],
    'Sem base': []
  };
  
  let membersWithoutBase = 0;
  const memberStats: Record<string, { presentCount: number, totalEligible: number }> = {};

  if (periodResults && periodResults.length > 0) {
    const totalDates = periodResults.length;
    const minDate = periodResults[0]?.date;

    for (const member of nominalMembers) {
      let presentCount = 0;
      const eligibleCount = totalDates;

      for (const res of periodResults) {
        const memberInfo = res.members[member.id];
        if (memberInfo && memberInfo.present) {
          presentCount++;
        }
      }

      memberStats[member.id] = { presentCount, totalEligible: eligibleCount };

      if (eligibleCount === 0) {
        membersWithoutBase++;
        pStats['Sem base'].push(member.id);
        continue;
      }

      const ratePercentage = (presentCount / eligibleCount) * 100;
      let classification: ParticipationClassification = 'Sem presença';
      if (ratePercentage >= 75) {
        classification = 'Frequente';
      } else if (ratePercentage >= 40) {
        classification = 'Intermitente';
      } else if (ratePercentage > 0) {
        classification = 'Ocasional';
      }

      if (classification === 'Sem presença' && allUnitSessions && minDate) {
        const priorSessions = getCompletedSessions(
          allUnitSessions.filter((s) => s.sessionDate < minDate)
        );
        let hasPriorPresence = false;
        for (const s of priorSessions) {
          const r = getRecordsForSession(s.id).find((rec) => rec.memberId === member.id);
          if (r && r.present) {
            hasPriorPresence = true;
            break;
          }
        }
        if (hasPriorPresence) {
          pStats['Sem presença'].push(member.id);
        }
      } else {
        pStats[classification].push(member.id);
      }
    }

    return {
      participationStats: {
        'Alta constância': pStats['Frequente'],
        'Constância variável': pStats['Intermitente'],
        'Baixa constância': pStats['Ocasional'],
        'Sem participação recente': pStats['Sem presença']
      },
      memberStats,
      membersWithoutBase,
      totalClassified: pStats['Frequente'].length + pStats['Intermitente'].length + pStats['Ocasional'].length + pStats['Sem presença'].length
    };
  }
  
  const currentCompleted = getCompletedSessions(sessions);
  const records = currentCompleted.flatMap(s => getRecordsForSession(s.id));
  
  for (const member of nominalMembers) {
    const p = calculateMemberParticipation(member.id, sessions, records);
    memberStats[member.id] = { presentCount: p.presentCount, totalEligible: p.eligibleCount };
    if (p.classification === 'Sem base') {
      membersWithoutBase++;
      pStats['Sem base'].push(member.id);
    } else {
      if (p.classification === 'Sem presença' && allUnitSessions) {
        // Only include if they have history BEFORE the selected period
        // First find the earliest date in the selected period (sessions)
        const minDate = sessions.reduce((min, s) => s.sessionDate < min ? s.sessionDate : min, sessions[0]?.sessionDate);
        
        let hasPriorPresence = false;
        if (minDate) {
          const priorPeriodSessions = allUnitSessions.filter(s => s.sessionDate < minDate);
          const priorSessions = getCompletedSessions(priorPeriodSessions);
          for (const s of priorSessions) {
            const r = getRecordsForSession(s.id).find(rec => rec.memberId === member.id);
            if (r && r.present) {
              hasPriorPresence = true;
              break;
            }
          }
        }
        
        if (hasPriorPresence) {
           pStats[p.classification].push(member.id);
        }
      } else {
        pStats[p.classification].push(member.id);
      }
    }
  }
  
  return {
    participationStats: {
      'Alta constância': pStats['Frequente'],
      'Constância variável': pStats['Intermitente'],
      'Baixa constância': pStats['Ocasional'],
      'Sem participação recente': pStats['Sem presença']
    },
    memberStats,
    membersWithoutBase,
    totalClassified: pStats['Frequente'].length + pStats['Intermitente'].length + pStats['Ocasional'].length + pStats['Sem presença'].length
  };
}

export function getAttentionList(
  nominalMembers: Member[],
  allUnitSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[]
) {
  const retention = calculateRetentionAlerts(
    nominalMembers,
    allUnitSessions,
    getRecordsForSession
  );
  
  return {
    absent4PlusMembers: retention.noRecentPresenceMembers,
    returnedMembers: retention.returnedRecentMembers,
    dropMembers: retention.dropRecentMembers
  };
}

export function getGroupAttendance(
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  periodResults?: ConsolidatedDateResult[]
) {
  if (periodResults && periodResults.length > 0) {
    const syntheticSessions: AttendanceSession[] = [];
    const syntheticRecords: AttendanceRecord[] = [];

    periodResults.forEach((result) => {
      const syntheticSessionId = `consolidated-${result.date}`;
      syntheticSessions.push({
        id: syntheticSessionId,
        unitId: result.unitId,
        sessionDate: result.date,
        visitorsCount: 0,
        onlineCount: 0,
        status: 'completed',
        createdAt: '',
        updatedAt: '',
      });

      const eligibleMemberIds = new Set<string>();
      const sourceRecords = result.completedSessions.flatMap((session) =>
        getRecordsForSession(session.id)
      );
      result.completedSessions.forEach((session) => {
        session.rosterSnapshot?.forEach((memberId) => eligibleMemberIds.add(memberId));
        getRecordsForSession(session.id).forEach((record) => {
          if (!session.identifiedVisitorIds?.includes(record.memberId)) {
            eligibleMemberIds.add(record.memberId);
          }
        });
      });

      eligibleMemberIds.forEach((memberId) => {
        const presence = result.members[memberId];
        const selectedSessionId = presence?.selectedSessionId;
        const sourceRecord =
          sourceRecords.find(
            (record) =>
              record.memberId === memberId && record.sessionId === selectedSessionId
          ) || sourceRecords.find((record) => record.memberId === memberId);
        const member = members.find((item) => item.id === memberId);

        syntheticRecords.push({
          ...(sourceRecord || {
            memberNameSnapshot: member?.fullName || memberId,
          }),
          id: `consolidated-${result.date}-${memberId}`,
          sessionId: syntheticSessionId,
          memberId,
          present: presence?.present || false,
        });
      });
    });

    return calculateOrgAverages(
      syntheticSessions,
      syntheticRecords,
      (record) => {
        const session = syntheticSessions.find((item) => item.id === record.sessionId);
        const member = members.find((item) => item.id === record.memberId);
        return resolveAttendanceGroupFromSnapshot(record, member, session?.sessionDate);
      }
    );
  }

  const completed = getCompletedSessions(sessions);
  const records = completed.flatMap(s => getRecordsForSession(s.id));

  const { orgAverages, naoDefinidoCount } = calculateOrgAverages(
    completed,
    records,
    (r) => {
      const session = completed.find(s => s.id === r.sessionId);
      const member = members.find(m => m.id === r.memberId);
      return resolveAttendanceGroupFromSnapshot(r, member, session?.sessionDate);
    }
  );
  
  return { orgAverages, naoDefinidoCount };
}

export function getAttendanceDistribution(
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  nominalMembers: Member[],
  periodResults?: ConsolidatedDateResult[]
) {
  const presencesCountMap: Record<number, number> = {};
  
  if (periodResults && periodResults.length > 0) {
    for (const member of nominalMembers) {
      let presentCount = 0;
      for (const res of periodResults) {
        if (res.members[member.id]?.present) {
          presentCount++;
        }
      }
      presencesCountMap[presentCount] = (presencesCountMap[presentCount] || 0) + 1;
    }
  } else {
    const currentCompleted = getCompletedSessions(sessions);
    const records = currentCompleted.flatMap(s => getRecordsForSession(s.id));

    for (const member of nominalMembers) {
      const p = calculateMemberParticipation(member.id, sessions, records);
      if (p.classification !== 'Sem base') {
        presencesCountMap[p.presentCount] = (presencesCountMap[p.presentCount] || 0) + 1;
      }
    }
  }

  const presencesCountArr = Object.keys(presencesCountMap)
    .map(Number)
    .map(count => ({ count, members: presencesCountMap[count] }))
    .sort((a, b) => b.count - a.count);

  return {
    presencesCountArr
  };
}

export function getEvolutionChartData(
  filteredSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  allMembers: Member[],
  getTotalParticipationCount: (s: AttendanceSession, r: AttendanceRecord[], m: Member[]) => number,
  periodResults?: ConsolidatedDateResult[]
) {
  if (periodResults && periodResults.length > 0) {
    return periodResults.map((res, index, arr) => {
      const representativeSession =
        res.completedSessions.find((s) => !s.groupId) ||
        res.completedSessions[0] ||
        ({
          id: `consolidated-${res.date}`,
          unitId: res.unitId,
          sessionDate: res.date,
          status: 'completed',
          isCompleted: true,
          visitorsCount: res.totalVisitors,
          onlineCount: res.totalOnline,
          createdAt: '',
          updatedAt: '',
        } as unknown as AttendanceSession);

      const totalPart = res.totalParticipation;
      const nominalPresent = res.totalNominalPresent;
      const visitors = res.totalVisitors;
      const online = res.totalOnline;

      let diffTotal = 0,
        diffMembros = 0,
        diffVisitantes = 0,
        diffTransmissao = 0;
      let prevTotal = 0,
        prevMembros = 0,
        prevVisitantes = 0,
        prevTransmissao = 0;

      if (index > 0) {
        const prev = arr[index - 1];
        prevTotal = prev.totalParticipation;
        prevMembros = prev.totalNominalPresent;
        prevVisitantes = prev.totalVisitors;
        prevTransmissao = prev.totalOnline;

        diffTotal = totalPart - prevTotal;
        diffMembros = nominalPresent - prevMembros;
        diffVisitantes = visitors - prevVisitantes;
        diffTransmissao = online - prevTransmissao;
      }

      return {
        session: representativeSession,
        label: res.date ? res.date.split('-').reverse().slice(0, 2).join('/') : '',
        fullDate: res.date,
        total: totalPart,
        membros: nominalPresent,
        amigos: visitors,
        transmissao: online,
        diffTotal,
        diffMembros,
        diffVisitantes,
        diffTransmissao,
        prevTotal,
        prevMembros,
        prevVisitantes,
        prevTransmissao,
      };
    });
  }

  return filteredSessions.map((session, index, arr) => {
    const sessionRecords = getRecordsForSession(session.id);
    const nominalPresent = sessionRecords.filter(r => {
      if (!r.present) return false;
      const m = allMembers.find(mem => mem.id === r.memberId);
      return !m || !m.isFriendOfChurch;
    }).length;
    const totalPart = getTotalParticipationCount(session, sessionRecords, allMembers);
    
    let diffTotal = 0, diffMembros = 0, diffVisitantes = 0, diffTransmissao = 0;
    let prevTotal = 0, prevMembros = 0, prevVisitantes = 0, prevTransmissao = 0;
    
    if (index > 0) {
       const prevSession = arr[index - 1];
       const prevRecords = getRecordsForSession(prevSession.id);
       prevMembros = prevRecords.filter(r => {
          if (!r.present) return false;
          const m = allMembers.find(mem => mem.id === r.memberId);
          return !m || !m.isFriendOfChurch;
       }).length;
       prevTotal = getTotalParticipationCount(prevSession, prevRecords, allMembers);
       prevVisitantes = prevSession.visitorsCount || 0;
       prevTransmissao = prevSession.onlineCount || 0;
       
       diffTotal = totalPart - prevTotal;
       diffMembros = nominalPresent - prevMembros;
       diffVisitantes = (session.visitorsCount || 0) - prevVisitantes;
       diffTransmissao = (session.onlineCount || 0) - prevTransmissao;
    }
    
    return {
      session,
      label: session.sessionDate ? session.sessionDate.split('-').reverse().slice(0, 2).join('/') : '',
      fullDate: session.sessionDate,
      total: totalPart,
      membros: nominalPresent,
      amigos: session.visitorsCount || 0,
      transmissao: session.onlineCount || 0,
      diffTotal, diffMembros, diffVisitantes, diffTransmissao,
      prevTotal, prevMembros, prevVisitantes, prevTransmissao
    };
  });
}

export function getFlowPairs(
  filteredSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  periodResults?: ConsolidatedDateResult[]
) {
  const pairs = [];
  if (periodResults && periodResults.length > 1) {
    for (let i = 0; i < periodResults.length - 1; i++) {
      const resA = periodResults[i];
      const resB = periodResults[i + 1];

      const presentA = new Set(resA.uniquePresentMemberIds);
      const presentB = new Set(resB.uniquePresentMemberIds);

      const both = [...presentA].filter((id) => presentB.has(id));
      const onlyA = [...presentA].filter((id) => !presentB.has(id));
      const onlyB = [...presentB].filter((id) => !presentA.has(id));

      const sessionA =
        resA.completedSessions.find((s) => !s.groupId) ||
        resA.completedSessions[0] ||
        ({ id: `sess-a-${resA.date}`, sessionDate: resA.date } as unknown as AttendanceSession);
      const sessionB =
        resB.completedSessions.find((s) => !s.groupId) ||
        resB.completedSessions[0] ||
        ({ id: `sess-b-${resB.date}`, sessionDate: resB.date } as unknown as AttendanceSession);

      pairs.push({ sessionA, sessionB, both, onlyA, onlyB });
    }
    return pairs;
  }

  for (let i = 0; i < filteredSessions.length - 1; i++) {
     const sessionA = filteredSessions[i];
     const sessionB = filteredSessions[i+1];
     const recsA = getRecordsForSession(sessionA.id);
     const recsB = getRecordsForSession(sessionB.id);
     
     const presentA = new Set(recsA.filter(r => r.present).map(r => r.memberId));
     const presentB = new Set(recsB.filter(r => r.present).map(r => r.memberId));
     
     const both = [...presentA].filter((id: string) => presentB.has(id));
     const onlyA = [...presentA].filter(id => !presentB.has(id));
     const onlyB = [...presentB].filter(id => !presentA.has(id));
     
     pairs.push({ sessionA, sessionB, both, onlyA, onlyB });
  }
  return pairs;
}

import { isSameMonth, subMonths, parseISO, format } from 'date-fns';
import { getTotalParticipationCount } from '../core';

export function getUnitQuickSummary(
  sessions: AttendanceSession[],
  members: Member[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  options?: {
    unitId?: string;
    groups?: UnitGroup[];
    retention?: ReturnType<typeof calculateRetentionAlerts>;
  }
) {
  const sortedSessions = [...sessions].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  const completedSessions = getCompletedSessions(sortedSessions);
  const consolidatedResults = options?.unitId
    ? getConsolidatedPeriodResults(
        completedSessions,
        options.unitId,
        sessions,
        getRecordsForSession,
        members,
        options.groups || []
      ).sort((a, b) => b.date.localeCompare(a.date))
    : [];
  const lastSession = completedSessions.length > 0 ? completedSessions[0] : null;

  let lastSessionData = null;
  if (consolidatedResults.length > 0) {
    const current = consolidatedResults[0];
    const representativeSession =
      current.completedSessions.find((session) => !session.groupId) ||
      current.completedSessions[0];
    const previous = consolidatedResults[1];
    const diffPercent = previous && previous.totalParticipation > 0
      ? Math.round(
          ((current.totalParticipation - previous.totalParticipation) /
            previous.totalParticipation) *
            100
        )
      : null;

    lastSessionData = {
      id: representativeSession?.id || `consolidated-${current.date}`,
      date: current.date,
      total: current.totalParticipation,
      membersPresent: current.totalNominalPresent,
      visitors: current.totalVisitors,
      online: current.totalOnline,
      numeric: current.completedSessions.reduce(
        (total, session) => total + (session.numericCount || 0),
        0
      ),
      noSacrament: false,
      diffPercent,
    };
  } else if (lastSession) {
    const records = getRecordsForSession(lastSession.id);
    const currentTotal = getTotalParticipationCount(lastSession, records, members);
    const presentMembersCount = records.filter(r => {
      if (!r.present) return false;
      const m = members.find(mem => mem.id === r.memberId);
      return !m || !m.isFriendOfChurch;
    }).length;

    let diffPercent: number | null = null;
    if (completedSessions.length > 1) {
      const previousSession = completedSessions[1];
      const prevRecords = getRecordsForSession(previousSession.id);
      const prevTotal = getTotalParticipationCount(previousSession, prevRecords, members);
      if (prevTotal > 0) {
        diffPercent = Math.round(((currentTotal - prevTotal) / prevTotal) * 100);
      }
    }
    lastSessionData = {
      id: lastSession.id,
      date: lastSession.sessionDate,
      total: currentTotal,
      membersPresent: presentMembersCount,
      visitors: lastSession.visitorsCount || 0,
      online: lastSession.onlineCount || 0,
      numeric: lastSession.numericCount || 0,
      noSacrament: lastSession.noSacrament || false,
      diffPercent
    };
  }

  const validElegibleSessions = completedSessions.filter(s => !s.noSacrament);
  const last4Sessions = validElegibleSessions.slice(0, 4);
  const prev4Sessions = validElegibleSessions.slice(4, 8);
  const last4Results = consolidatedResults.slice(0, 4).reverse();
  const prev4Results = consolidatedResults.slice(4, 8).reverse();
  const evolutionSummary = getParticipationSummary(
    last4Sessions,
    prev4Sessions,
    getRecordsForSession,
    members,
    last4Results.length > 0 ? last4Results : undefined,
    prev4Results.length > 0 ? prev4Results : undefined
  );

  const now = new Date();
  const currentMonthSessions = completedSessions.filter(s => isSameMonth(parseISO(s.sessionDate), now));
  const prevMonthDate = subMonths(now, 1);
  const prevMonthSessions = completedSessions.filter(s => isSameMonth(parseISO(s.sessionDate), prevMonthDate));
  const currentMonthResults = consolidatedResults
    .filter((result) => isSameMonth(parseISO(result.date), now))
    .reverse();
  const prevMonthResults = consolidatedResults
    .filter((result) => isSameMonth(parseISO(result.date), prevMonthDate))
    .reverse();
  const monthlySummary = getParticipationSummary(
    currentMonthSessions,
    prevMonthSessions,
    getRecordsForSession,
    members,
    currentMonthResults.length > 0 ? currentMonthResults : undefined,
    prevMonthResults.length > 0 ? prevMonthResults : undefined
  );

  const nominalMembers = members.filter(m => !m.isFriendOfChurch);
  const retention = options?.retention
    ? {
        absent4PlusMembers: options.retention.noRecentPresenceMembers,
        returnedMembers: options.retention.returnedRecentMembers,
        dropMembers: options.retention.dropRecentMembers,
      }
    : getAttentionList(nominalMembers, sortedSessions, getRecordsForSession);

  return {
    lastSession: lastSessionData,
    monthlyAverage: monthlySummary.avg,
    targetMonthDate: now.toISOString(),
    previousMonthAverage: prevMonthSessions.length > 0 && monthlySummary.avgDiff !== null ? Math.round(monthlySummary.avg / (1 + (monthlySummary.avgDiff / 100))) : 0,
    averageGrowth: monthlySummary.avgDiff,
    evolution: {
      last4Average: evolutionSummary.avg,
      prev4Average: prev4Sessions.length > 0 && evolutionSummary.avgDiff !== null ? Math.round(evolutionSummary.avg / (1 + (evolutionSummary.avgDiff / 100))) : 0,
      growth: evolutionSummary.avgDiff,
      hasData: last4Sessions.length > 0
    },
    alerts: {
      noRecentPresence: retention.absent4PlusMembers.length,
      returnedRecent: retention.returnedMembers.length,
      dropRecent: retention.dropMembers.length,
      noRecentPresenceMembers: retention.absent4PlusMembers,
      returnedRecentMembers: retention.returnedMembers,
      dropRecentMembers: retention.dropMembers
    },
    currentMonthSessionsCount:
      currentMonthResults.length > 0 ? currentMonthResults.length : currentMonthSessions.length,
    currentMonthSessionsData:
      currentMonthResults.length > 0
        ? currentMonthResults.map((result) => ({
            id:
              result.completedSessions.find((session) => !session.groupId)?.id ||
              result.completedSessions[0]?.id ||
              `consolidated-${result.date}`,
            date: result.date,
            total: result.totalParticipation,
          }))
        : currentMonthSessions.map(s => {
            const recs = getRecordsForSession(s.id);
            return { id: s.id, date: s.sessionDate, total: getTotalParticipationCount(s, recs, members) };
          })
  };
}

import { isNoMeeting } from '../core';
import { getPastSundaysInRange, formatLocalDate } from '../../attendance-utils';

export function getPeriodInsights(
  filteredSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  allMembers: Member[],
  periodResults?: ConsolidatedDateResult[]
) {
  if (periodResults && periodResults.length >= 2) {
    const half = Math.floor(periodResults.length / 2);
    const firstHalf = periodResults.slice(0, half);
    const secondHalf = periodResults.slice(half);

    const firstIds = new Set<string>();
    firstHalf.forEach((res) => res.uniquePresentMemberIds.forEach((id) => firstIds.add(id)));

    const secondIds = new Set<string>();
    secondHalf.forEach((res) => res.uniquePresentMemberIds.forEach((id) => secondIds.add(id)));

    let mantiveram = 0;
    let sumiram = 0;
    firstIds.forEach((id) => {
      if (secondIds.has(id)) mantiveram++;
      else sumiram++;
    });

    let novos = 0;
    let retornaram = 0;

    secondIds.forEach((id) => {
      if (!firstIds.has(id)) {
        const m = allMembers.find((member) => member.id === id);
        if (m && m.createdAt) {
          const cDate = parseISO(m.createdAt).getTime();
          const splitDate = parseISO(secondHalf[0].date).getTime();
          if (cDate > splitDate - 7 * 24 * 60 * 60 * 1000) {
            novos++;
          } else {
            retornaram++;
          }
        } else {
          retornaram++;
        }
      }
    });

    const retentionPercent = firstIds.size > 0 ? Math.round((mantiveram / firstIds.size) * 100) : 0;
    return { mantiveram, sumiram, novos, retornaram, retentionPercent };
  }

  if (filteredSessions.length < 2) return null;
  const sorted = [...filteredSessions].sort((a,b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());
  
  const half = Math.floor(sorted.length / 2);
  const firstHalf = sorted.slice(0, half);
  const secondHalf = sorted.slice(half);

  const getPresentIds = (sessions: AttendanceSession[]) => {
    const ids = new Set<string>();
    sessions.forEach(s => {
      const recs = getRecordsForSession(s.id);
      recs.forEach(r => { if (r.present) ids.add(r.memberId); });
    });
    return ids;
  };

  const firstIds = getPresentIds(firstHalf);
  const secondIds = getPresentIds(secondHalf);

  let mantiveram = 0;
  let sumiram = 0;
  firstIds.forEach(id => {
    if (secondIds.has(id)) mantiveram++;
    else sumiram++;
  });

  let novos = 0;
  let retornaram = 0;
  
  secondIds.forEach(id => {
    if (!firstIds.has(id)) {
      const m = allMembers.find(member => member.id === id);
      if (m && m.createdAt) {
         const cDate = parseISO(m.createdAt).getTime();
         const splitDate = parseISO(secondHalf[0].sessionDate).getTime();
         if (cDate > splitDate - (7 * 24 * 60 * 60 * 1000)) {
           novos++;
         } else {
           retornaram++;
         }
      } else {
         retornaram++;
      }
    }
  });

  const retentionPercent = firstIds.size > 0 ? Math.round((mantiveram / firstIds.size) * 100) : 0;
  return { mantiveram, sumiram, novos, retornaram, retentionPercent };
}

export interface SundayStatusItem {
  date: string;
  status: 'completed' | 'no_meeting' | 'not_recorded';
}

export interface UnitQualityStats {
  completed: number;
  noMeeting: number;
  notRecorded: number;
  avgDifference: string;
  sundaysDetail?: SundayStatusItem[];
}

export function getQualityStats(
  unitId: string | undefined,
  filteredSessions: AttendanceSession[],
  allSessions: AttendanceSession[],
  startD: Date,
  endD: Date,
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  periodResults?: ConsolidatedDateResult[]
): UnitQualityStats {
  let qualityStats: UnitQualityStats = { completed: 0, noMeeting: 0, notRecorded: 0, avgDifference: '0.0', sundaysDetail: [] };
  if (!unitId || allSessions.length === 0) return qualityStats;
  
  const sorted = [...allSessions].sort((a,b) => a.sessionDate.localeCompare(b.sessionDate));
  const firstSessionDate = parseISO(sorted[0].sessionDate);
  const effectiveStart = (firstSessionDate.getTime() > startD.getTime()) ? firstSessionDate : startD;
  const expectedSundays = getPastSundaysInRange(formatLocalDate(effectiveStart), formatLocalDate(endD));
  
  let noMeetingCount = 0;
  let notRecordedCount = 0;
  let diffSum = 0;
  let diffCount = 0;
  const sundaysDetail: Array<{ date: string; status: 'completed' | 'no_meeting' | 'not_recorded' }> = [];
  
  for (const sun of expectedSundays) {
    const sunSessions = allSessions.filter((s) => s.sessionDate === sun);
    if (sunSessions.length === 0) {
      notRecordedCount++;
      sundaysDetail.push({ date: sun, status: 'not_recorded' });
    } else if (sunSessions.every((s) => isNoMeeting(s))) {
      noMeetingCount++;
      sundaysDetail.push({ date: sun, status: 'no_meeting' });
    } else {
      sundaysDetail.push({ date: sun, status: 'completed' });
      for (const sess of sunSessions) {
        if (sess.numericCount && sess.numericCount > 0) {
          const recs = getRecordsForSession(sess.id);
          const totalPart = getTotalParticipationCount(sess, recs, members);
          const diff = Math.abs(totalPart - sess.numericCount);
          diffSum += diff;
          diffCount++;
        }
      }
    }
  }
  
  const completedCount = periodResults ? periodResults.length : filteredSessions.length;

  return {
      completed: completedCount,
      noMeeting: noMeetingCount,
      notRecorded: notRecordedCount,
      avgDifference: diffCount > 0 ? (diffSum / diffCount).toFixed(1) : '0.0',
      sundaysDetail
  };
}

export function getUnitAnalytics(
  filteredSessions: AttendanceSession[],
  prevSessions: AttendanceSession[] | null,
  allSessions: AttendanceSession[],
  unitId: string | undefined,
  startD: Date,
  endD: Date,
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  groups: UnitGroup[] = [],
  unitName?: string
) {
  const nominalMembers = members.filter(m => !m.isFriendOfChurch);

  let periodResults: ConsolidatedDateResult[] | undefined;
  let prevResults: ConsolidatedDateResult[] | undefined;

  if (unitId) {
    periodResults = getConsolidatedPeriodResults(
      filteredSessions,
      unitId,
      allSessions,
      getRecordsForSession,
      members,
      groups
    );

    if (prevSessions) {
      prevResults = getConsolidatedPeriodResults(
        prevSessions,
        unitId,
        allSessions,
        getRecordsForSession,
        members,
        groups
      );
    }
  }

  const meetingBreakdown = calculateMeetingBreakdown(
    filteredSessions,
    getRecordsForSession,
    members,
    groups,
    unitName
  );

  return {
    summary: getParticipationSummary(
      filteredSessions,
      prevSessions,
      getRecordsForSession,
      members,
      periodResults,
      prevResults
    ),
    retention: getRetentionSummary(
      filteredSessions,
      getRecordsForSession,
      nominalMembers,
      allSessions,
      periodResults
    ),
    groupAttendance: getGroupAttendance(
      filteredSessions,
      getRecordsForSession,
      members,
      periodResults
    ),
    distribution: getAttendanceDistribution(
      filteredSessions,
      getRecordsForSession,
      nominalMembers,
      periodResults
    ),
    evolutionChart: getEvolutionChartData(
      filteredSessions,
      getRecordsForSession,
      members,
      getTotalParticipationCount,
      periodResults
    ),
    flowPairs: getFlowPairs(filteredSessions, getRecordsForSession, periodResults),
    insights: getPeriodInsights(filteredSessions, getRecordsForSession, members, periodResults),
    quality: getQualityStats(
      unitId,
      filteredSessions,
      allSessions,
      startD,
      endD,
      getRecordsForSession,
      members,
      periodResults
    ),
    alerts: getAttentionList(nominalMembers, allSessions, getRecordsForSession),
    meetingBreakdown,
    // Visão canônica dos domingos da unidade. Relatórios unitários devem usar
    // esta coleção; meetingBreakdown continua preservando reuniões separadas.
    consolidatedResults: periodResults || []
  };
}

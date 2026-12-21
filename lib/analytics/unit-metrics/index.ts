import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';
import { 
  calculateAverageParticipation, 
  calculateUniquePeople, 
  getCompletedSessions,
  isCompleted,
  calculateMemberParticipation,
  classifyParticipation,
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
import { getEligibleIdsByDate, getPriorNominalPresence, getRecordedNominalIds } from '../attendance-eligibility';
import { getQualityStats, type UnitQualityCoverage } from '../attendance-quality';
import { getAttendanceComparison, type AttendancePeriodBounds } from '../attendance-comparison';
export { getQualityStats, type UnitQualityStats, type SundayStatusItem } from '../attendance-quality';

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
    const rawAverage = totalPartSum / count;
    const avg = Math.round(rawAverage);

    let avgDiff: number | null = null;
    let prevAvg: number | null = null;
    if (prevResults && periodResults.length > 0 && prevResults.length > 0) {
      const prevCount = prevResults.length;
      const prevPartSum = prevResults.reduce((acc, r) => acc + r.totalParticipation, 0);
      const previousAverage = prevPartSum / prevCount;
      prevAvg = Math.round(previousAverage);
      if (previousAverage > 0) {
        avgDiff = Math.round(((rawAverage - previousAverage) / previousAverage) * 100);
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
    if (count > 0 && prevAvg > 0) {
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
  periodResults?: ConsolidatedDateResult[],
  rosterByDate?: Map<string, Set<string>>,
) {
  const pStats: Record<ParticipationClassification, string[]> = {
    'Frequente': [],
    'Intermitente': [],
    'Ocasional': [],
    'Sem presença': [],
    'Sem base': []
  };
  
  const memberStats: Record<string, { presentCount: number; totalEligible: number }> = {};
  const earliest = [...getCompletedSessions(sessions)].sort((a, b) => a.sessionDate.localeCompare(b.sessionDate))[0]?.sessionDate;
  const prior = allUnitSessions ? getPriorNominalPresence(allUnitSessions, getRecordsForSession, earliest) : null;
  const eligibleByDate = rosterByDate ?? (periodResults ? getEligibleIdsByDate(periodResults, getRecordsForSession, nominalMembers) : null);
  const presentByDate = new Map(periodResults?.map(result => [result.date, new Set(result.uniquePresentMemberIds)]));
  const records = eligibleByDate ? [] : getCompletedSessions(sessions).flatMap(session => getRecordsForSession(session.id));

  const neverAttendedIds: string[] = [];

  for (const member of nominalMembers) {
    let presentCount = 0;
    let eligibleCount = 0;

    if (eligibleByDate) {
      for (const [date, eligible] of eligibleByDate) {
        if (!eligible.has(member.id)) continue;
        eligibleCount++;
        if (presentByDate.get(date)?.has(member.id)) presentCount++;
      }
    } else {
      const participation = calculateMemberParticipation(member.id, sessions, records);
      ({ presentCount, eligibleCount } = participation);
    }

    if (eligibleCount === 0 && member.participatesInAttendance === false) {
      continue;
    }

    memberStats[member.id] = { presentCount, totalEligible: eligibleCount };
    const classification = classifyParticipation(presentCount, eligibleCount);
    if (classification !== 'Sem presença' || !prior || prior.has(member.id)) {
      pStats[classification].push(member.id);
    } else {
      neverAttendedIds.push(member.id);
    }
  }

  return {
    participationStats: {
      'Alta constância': pStats['Frequente'],
      'Constância variável': pStats['Intermitente'],
      'Baixa constância': pStats['Ocasional'],
      'Sem participação recente': pStats['Sem presença'],
    },
    memberStats,
    membersWithoutBase: pStats['Sem base'].length,
    neverAttendedCount: neverAttendedIds.length,
    neverAttendedIds,
    totalClassified: pStats['Frequente'].length + pStats['Intermitente'].length + pStats['Ocasional'].length + pStats['Sem presença'].length,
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
  periodResults?: ConsolidatedDateResult[],
  rosterByDate?: Map<string, Set<string>>,
) {
  if (periodResults && periodResults.length > 0) {
    const syntheticSessions: AttendanceSession[] = [];
    const syntheticRecords: AttendanceRecord[] = [];

    const memberById = new Map(members.map(member => [member.id, member]));
    const eligibleByDate = rosterByDate ?? getEligibleIdsByDate(periodResults, getRecordsForSession, members);
    const dateBySession = new Map<string, string>();

    periodResults.forEach((result) => {
      const syntheticSessionId = `consolidated-${result.date}`;
      dateBySession.set(syntheticSessionId, result.date);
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

      const eligibleMemberIds = eligibleByDate.get(result.date) ?? new Set<string>();
      const byPerson = new Map<string, AttendanceRecord>();
      const bySessionPerson = new Map<string, AttendanceRecord>();
      for (const session of result.completedSessions) {
        const visitors = new Set(session.identifiedVisitorIds);
        for (const record of getRecordsForSession(session.id)) {
          if (visitors.has(record.memberId)) continue;
          if (!byPerson.has(record.memberId)) byPerson.set(record.memberId, record);
          bySessionPerson.set(session.id + ':' + record.memberId, record);
        }
      }

      eligibleMemberIds.forEach((memberId) => {
        const presence = result.members[memberId];
        const selectedSessionId = presence?.selectedSessionId;
        const sourceRecord = (selectedSessionId && bySessionPerson.get(selectedSessionId + ':' + memberId)) || byPerson.get(memberId);
        const member = memberById.get(memberId);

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
        return resolveAttendanceGroupFromSnapshot(record, memberById.get(record.memberId), dateBySession.get(record.sessionId));
      }
    );
  }

  const completed = getCompletedSessions(sessions);
  const records = completed.flatMap(s => getRecordsForSession(s.id));

  const { orgAverages, naoDefinidoCount, classifiedPresent } = calculateOrgAverages(
    completed,
    records,
    (r) => {
      const session = completed.find(s => s.id === r.sessionId);
      const member = members.find(m => m.id === r.memberId);
      return resolveAttendanceGroupFromSnapshot(r, member, session?.sessionDate);
    }
  );
  
  return { orgAverages, naoDefinidoCount, classifiedPresent };
}

export function getAttendanceDistribution(
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  nominalMembers: Member[],
  periodResults?: ConsolidatedDateResult[]
) {
  return summarizeAttendanceDistribution(
    getRetentionSummary(sessions, getRecordsForSession, nominalMembers, undefined, periodResults).memberStats,
  );
}

function summarizeAttendanceDistribution(memberStats: Record<string, { presentCount: number; totalEligible: number }>) {
  const buckets = new Map<number, number>();
  const memberIdsByCount: Record<number, string[]> = {};
  for (const [memberId, { presentCount, totalEligible }] of Object.entries(memberStats)) {
    if (totalEligible > 0) {
      buckets.set(presentCount, (buckets.get(presentCount) ?? 0) + 1);
      if (!memberIdsByCount[presentCount]) memberIdsByCount[presentCount] = [];
      memberIdsByCount[presentCount].push(memberId);
    }
  }

  const presencesCountArr = [...buckets]
    .sort(([a], [b]) => b - a)
    .map(([count, members]) => ({ count, members }));

  const activePresencesCountArr = [...buckets]
    .filter(([count]) => count >= 1)
    .sort(([a], [b]) => a - b)
    .map(([count, members]) => ({ count, members }));

  return {
    presencesCountArr,
    activePresencesCountArr,
    zeroPresenceCount: buckets.get(0) ?? 0,
    memberIdsByCount,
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

      const continuityRate = presentA.size > 0 ? Math.round((both.length / presentA.size) * 100) : 0;
      pairs.push({ sessionA, sessionB, both, onlyA, onlyB, continuityRate });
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
     const continuityRate = presentA.size > 0 ? Math.round((both.length / presentA.size) * 100) : 0;
     
     pairs.push({ sessionA, sessionB, both, onlyA, onlyB, continuityRate });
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
    previousMonthAverage: monthlySummary.prevAvg ?? 0,
    averageGrowth: monthlySummary.avgDiff,
    evolution: {
      last4Average: evolutionSummary.avg,
      prev4Average: evolutionSummary.prevAvg ?? 0,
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

export function getPeriodInsights(
  filteredSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  allMembers: Member[],
  periodResults?: ConsolidatedDateResult[]
) {
  const friends = new Set(allMembers.filter(member => member.isFriendOfChurch).map(member => member.id));
  const byDate = new Map<string, Set<string>>();
  if (periodResults) {
    for (const result of periodResults) {
      if (result.totalNominalPresent === 0 && (result.numericOnlyTotal ?? 0) > 0) continue;
      byDate.set(result.date, new Set(result.uniquePresentMemberIds));
    }
  } else {
    for (const session of getCompletedSessions(filteredSessions)) {
      const ids = byDate.get(session.sessionDate) ?? new Set<string>();
      for (const id of getRecordedNominalIds(session, getRecordsForSession(session.id), true)) {
        if (!friends.has(id)) ids.add(id);
      }
      byDate.set(session.sessionDate, ids);
    }
  }

  const dates = [...byDate.keys()].sort();
  if (dates.length < 2) return null;

  const half = Math.floor(dates.length / 2);
  const firstDates = dates.slice(0, half);
  const secondDates = dates.slice(half);
  const firstHalfCounts: Record<string, number> = {};
  const lastFirstHalfDate: Record<string, string> = {};
  for (const date of firstDates) {
    for (const id of byDate.get(date) ?? []) {
      firstHalfCounts[id] = (firstHalfCounts[id] ?? 0) + 1;
      lastFirstHalfDate[id] = date;
    }
  }
  const first = new Set(firstDates.flatMap(date => [...(byDate.get(date) ?? [])]));
  const second = new Set(secondDates.flatMap(date => [...(byDate.get(date) ?? [])]));
  const bothIds = [...first].filter(id => second.has(id));
  const onlyFirstIds = [...first].filter(id => !second.has(id));
  const onlySecondIds = [...second].filter(id => !first.has(id));
  const activeParticipationById = new Map(
    allMembers.map(member => [member.id, member.participatesInAttendance !== false])
  );
  const activeOnlyFirstIds = onlyFirstIds.filter(id => activeParticipationById.get(id) ?? true);
  const both = bothIds.length;

  return {
    both,
    onlyFirst: onlyFirstIds.length,
    onlySecond: onlySecondIds.length,
    bothIds,
    onlyFirstIds,
    onlySecondIds,
    activeOnlyFirstIds,
    firstHalfCounts,
    lastFirstHalfDate,
    completeSundaysCount: dates.length,
    firstDates,
    secondDates,
    continuityPercent: first.size > 0 ? Math.round((both / first.size) * 100) : null,
  };
}

function toComparisonPoints(results: readonly ConsolidatedDateResult[], quality: UnitQualityCoverage) {
  const byDate = new Map(quality.sundaysDetail.map(day => [day.date, day]));
  return results.map(result => {
    const status = byDate.get(result.date);
    return {
      date: result.date,
      total: result.totalParticipation,
      membros: result.totalNominalPresent,
      amigos: result.totalVisitors,
      transmissao: result.totalOnline,
      conferencia: result.numericOnlyTotal ?? 0,
      isStakeConference: Boolean(result.isStakeConference),
      isIncomplete: Boolean(status?.pendingLocationNames.length),
      meetingScope: status?.meetingScope,
    };
  });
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
  unitName?: string,
  previousBounds?: AttendancePeriodBounds,
) {
  const sourceRecords = getRecordsForSession;
  const recordsBySession = new Map<string, AttendanceRecord[]>();
  getRecordsForSession = (id) => {
    const records = recordsBySession.get(id) ?? sourceRecords(id);
    recordsBySession.set(id, records);
    return records;
  };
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

  const rosterByDate = periodResults ? getEligibleIdsByDate(periodResults, getRecordsForSession, members) : undefined;
  const retention = getRetentionSummary(filteredSessions, getRecordsForSession, nominalMembers, allSessions, periodResults, rosterByDate);
  const quality = getQualityStats(unitId, filteredSessions, allSessions, startD, endD, getRecordsForSession, members, periodResults, groups);
  const completeDays = new Set(quality.sundaysDetail.filter(day => day.status === 'completed' && day.pendingLocationNames.length === 0).map(day => day.date));
  const previousQuality = previousBounds && prevSessions
    ? getQualityStats(unitId, prevSessions, allSessions, previousBounds.start, previousBounds.end, getRecordsForSession, members, prevResults, groups)
    : undefined;
  const comparison = previousBounds && previousQuality
    ? getAttendanceComparison(
        { start: startD, end: endD }, previousBounds,
        toComparisonPoints(periodResults ?? [], quality), toComparisonPoints(prevResults ?? [], previousQuality),
        quality.sundaysDetail,
      )
    : undefined;

  return {
    summary: getParticipationSummary(
      filteredSessions,
      prevSessions,
      getRecordsForSession,
      members,
      periodResults,
      prevResults
    ),
    retention,
    groupAttendance: getGroupAttendance(
      filteredSessions,
      getRecordsForSession,
      members,
      periodResults,
      rosterByDate,
    ),
    distribution: summarizeAttendanceDistribution(retention.memberStats),
    evolutionChart: getEvolutionChartData(
      filteredSessions,
      getRecordsForSession,
      members,
      getTotalParticipationCount,
      periodResults
    ),
    flowPairs: getFlowPairs(filteredSessions, getRecordsForSession, periodResults),
    insights: getPeriodInsights(filteredSessions, getRecordsForSession, members, periodResults?.filter(day => completeDays.has(day.date))),
    quality,
    comparison,
    previousQuality,
    previousConsolidatedResults: prevResults ?? [],
    rosterByDate,
    alerts: getAttentionList(nominalMembers, allSessions, getRecordsForSession),
    meetingBreakdown,
    // Visão canônica dos domingos da unidade. Relatórios unitários devem usar
    // esta coleção; meetingBreakdown continua preservando reuniões separadas.
    consolidatedResults: periodResults || []
  };
}

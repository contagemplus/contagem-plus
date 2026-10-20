import { AttendanceSession, AttendanceRecord } from '@/lib/types';
import { differenceInDays, parseISO } from 'date-fns';

export function isNoMeeting(session: AttendanceSession): boolean {
  return session.status === 'no_meeting' || session.noSacrament === true;
}

export function isCompleted(session: AttendanceSession): boolean {
  if (isNoMeeting(session) || session.status === 'not_recorded') {
    return false;
  }
  return !session.status || session.status === 'completed';
}

export function getCompletedSessions(sessions: AttendanceSession[]): AttendanceSession[] {
  return sessions.filter(isCompleted);
}

export function getPhysicalPresentCount(session: AttendanceSession, sessionRecords: AttendanceRecord[], members?: import('../types').Member[]): number {
  if (!isCompleted(session)) return 0;
  const nominalPresent = sessionRecords.filter(r => {
    if (!r.present) return false;
    if (members) {
      const m = members.find(m => m.id === r.memberId);
      if (m && m.isFriendOfChurch === true) return false;
    }
    return true;
  }).length;
  // Se não há lista nominal registrada mas há contagem numérica (ex: Conferência da Estaca)
  if (nominalPresent === 0 && sessionRecords.length === 0 && (session.numericCount || 0) > 0) {
    return session.numericCount || 0;
  }
  return nominalPresent + (session.visitorsCount || 0);
}

export function getTotalParticipationCount(session: AttendanceSession, sessionRecords: AttendanceRecord[], members?: import('../types').Member[]): number {
  if (!isCompleted(session)) return 0;
  return getPhysicalPresentCount(session, sessionRecords, members) + (session.onlineCount || 0);
}

export function calculateAverageParticipation(sessions: AttendanceSession[], records: AttendanceRecord[], members?: import('../types').Member[]): number {
  const completed = getCompletedSessions(sessions);
  if (completed.length === 0) return 0;
  
  const sessionsByDate = new Map<string, AttendanceSession[]>();
  for (const session of completed) {
    const date = session.sessionDate || 'unknown';
    if (!sessionsByDate.has(date)) sessionsByDate.set(date, []);
    sessionsByDate.get(date)!.push(session);
  }

  let totalParticipation = 0;
  let uniqueDatesCount = 0;

  for (const [date, dateSessions] of sessionsByDate.entries()) {
    if (date !== 'unknown') {
      uniqueDatesCount++;
    }
    
    const dateMemberIds = new Set<string>();
    let dateVisitors = 0;
    let dateOnline = 0;

    for (const session of dateSessions) {
      dateVisitors += (session.visitorsCount || 0);
      dateOnline += (session.onlineCount || 0);

      const sessionRecords = records.filter(r => r.sessionId === session.id);
      for (const r of sessionRecords) {
        if (r.present) {
          if (members) {
            const m = members.find(m => m.id === r.memberId);
            if (m && m.isFriendOfChurch === true) continue;
          }
          dateMemberIds.add(r.memberId);
        }
      }
    }

    totalParticipation += dateMemberIds.size + dateVisitors + dateOnline;
  }

  const denominator = uniqueDatesCount > 0 ? uniqueDatesCount : completed.length;
  return totalParticipation / denominator;
}

// Kept for historical compatibility, but explicity represents physical presence
export function calculateAveragePresence(sessions: AttendanceSession[], records: AttendanceRecord[], members?: import('../types').Member[]): number {
  const completed = getCompletedSessions(sessions);
  if (completed.length === 0) return 0;
  
  const sessionsByDate = new Map<string, AttendanceSession[]>();
  for (const session of completed) {
    const date = session.sessionDate || 'unknown';
    if (!sessionsByDate.has(date)) sessionsByDate.set(date, []);
    sessionsByDate.get(date)!.push(session);
  }

  let totalPresence = 0;
  let uniqueDatesCount = 0;

  for (const [date, dateSessions] of sessionsByDate.entries()) {
    if (date !== 'unknown') {
      uniqueDatesCount++;
    }
    
    const dateMemberIds = new Set<string>();
    let dateVisitors = 0;

    for (const session of dateSessions) {
      dateVisitors += (session.visitorsCount || 0);

      const sessionRecords = records.filter(r => r.sessionId === session.id);
      for (const r of sessionRecords) {
        if (r.present) {
          if (members) {
            const m = members.find(m => m.id === r.memberId);
            if (m && m.isFriendOfChurch === true) continue;
          }
          dateMemberIds.add(r.memberId);
        }
      }
    }

    totalPresence += dateMemberIds.size + dateVisitors;
  }

  const denominator = uniqueDatesCount > 0 ? uniqueDatesCount : completed.length;
  return totalPresence / denominator;
}

export function isMemberEligibleForSession(memberId: string, session: AttendanceSession, sessionRecords: AttendanceRecord[]): boolean {
  if (!isCompleted(session)) return false;

  // Se o membro estava registrado como visitante identificado naquela reunião:
  if (session.identifiedVisitorIds && session.identifiedVisitorIds.includes(memberId)) {
    return false;
  }
  
  if (session.rosterSnapshot && session.rosterSnapshot.length > 0) {
    return session.rosterSnapshot.includes(memberId);
  }
  
  // Fallback para sessões antigas sem snapshot
  return sessionRecords.some(r => r.memberId === memberId);
}

export type ParticipationClassification = 'Frequente' | 'Intermitente' | 'Ocasional' | 'Sem presença' | 'Sem base';

export function calculateMemberParticipation(
  memberId: string, 
  sessions: AttendanceSession[], 
  records: AttendanceRecord[]
): { rate: number; classification: ParticipationClassification; eligibleCount: number; presentCount: number } {
  const completed = getCompletedSessions(sessions);
  
  let eligibleCount = 0;
  let presentCount = 0;

  for (const session of completed) {
    const sessionRecords = records.filter(r => r.sessionId === session.id);
    if (isMemberEligibleForSession(memberId, session, sessionRecords)) {
      eligibleCount++;
      const record = sessionRecords.find(r => r.memberId === memberId);
      if (record && record.present) {
        presentCount++;
      }
    }
  }

  if (eligibleCount === 0) {
    return { rate: 0, classification: 'Sem base', eligibleCount: 0, presentCount: 0 };
  }

  const rate = presentCount / eligibleCount;
  const ratePercentage = rate * 100;

  let classification: ParticipationClassification = 'Sem presença';
  if (ratePercentage >= 75) {
    classification = 'Frequente';
  } else if (ratePercentage >= 40) {
    classification = 'Intermitente';
  } else if (ratePercentage > 0) {
    classification = 'Ocasional';
  }

  return { rate: ratePercentage, classification, eligibleCount, presentCount };
}

/**
 * Na UI este número será apresentado como "Alcançados".
 * Ignora visitantes e online, pois não possuem identidade nominal individual.
 */
export function calculateUniquePeople(sessions: AttendanceSession[], records: AttendanceRecord[], members?: import('../types').Member[]): number {
  const completed = getCompletedSessions(sessions);
  const completedSessionIds = new Set(completed.map(s => s.id));
  
  const uniquePresentMemberIds = new Set<string>();
  
  for (const record of records) {
    if (record.present && completedSessionIds.has(record.sessionId)) {
      // Check if it's a friend if members are provided
      let isFriend = false;
      if (members) {
        const m = members.find(m => m.id === record.memberId);
        if (m && m.isFriendOfChurch === true) {
          isFriend = true;
        }
      }
      if (!isFriend) {
        uniquePresentMemberIds.add(record.memberId);
      }
    }
  }
  
  return uniquePresentMemberIds.size;
}

export function calculateManualComparison(session: AttendanceSession, records: AttendanceRecord[], members?: import('../types').Member[]) {
  if (!isCompleted(session) || !session.numericCount || session.numericCount <= 0) return null;
  
  const physicalCount = getPhysicalPresentCount(session, records, members);
  const manualCount = session.numericCount;
  
  const differencePeople = Math.abs(physicalCount - manualCount);
  const differencePercent = (differencePeople / manualCount) * 100;
  
  return {
    physicalCount,
    manualCount,
    differencePeople,
    differencePercent
  };
}

export function calculateManualDifference(session: AttendanceSession, records: AttendanceRecord[], members?: import('../types').Member[]): number | null {
  const comparison = calculateManualComparison(session, records, members);
  return comparison ? comparison.differencePercent : null;
}

export function calculatePairContinuity(
  sessionA: AttendanceSession, 
  recordsA: AttendanceRecord[], 
  sessionB: AttendanceSession, 
  recordsB: AttendanceRecord[]
): number | null {
  const daysDiff = Math.abs(differenceInDays(parseISO(sessionB.sessionDate), parseISO(sessionA.sessionDate)));
  
  // Removido filtro de exatamente 7 dias

  const presentInA = new Set(recordsA.filter(r => r.present).map(r => r.memberId));
  if (presentInA.size === 0) return 0;

  const presentInB = new Set(recordsB.filter(r => r.present).map(r => r.memberId));
  
  let intersectionCount = 0;
  for (const memberId of presentInA) {
    if (presentInB.has(memberId)) {
      intersectionCount++;
    }
  }

  return (intersectionCount / presentInA.size) * 100;
}

export interface OrgAverage {
  name: string;
  originalName: string;
  hasBase: boolean;
  sessionsCount: number;
  totalPresent: number;
  avg: number | null;
  fill: string;
  memberIds: string[];
}

export function calculateOrgAverages(
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  resolveGroup: (r: AttendanceRecord) => string
): { orgAverages: OrgAverage[], naoDefinidoCount: number } {
  const ALL_GROUPS = ['Primária', 'Moças', 'Quóruns do Sacerdócio Aarônico', 'Sociedade de Socorro', 'Quórum de élderes'];
  const orgDataMap: Record<string, { presentSum: number; sessionsCount: number; members: Set<string> }> = {};
  
  ALL_GROUPS.forEach(org => {
    orgDataMap[org] = { presentSum: 0, sessionsCount: 0, members: new Set() };
  });
  
  let naoDefinidoCount = 0;

  const completed = getCompletedSessions(sessions);

  completed.forEach(s => {
    const sessRecords = records.filter(r => r.sessionId === s.id);
    
    if (sessRecords.length > 0) {
      const groupRecords: Record<string, AttendanceRecord[]> = {};
      
      sessRecords.forEach(r => {
        const group = resolveGroup(r);
        if (!groupRecords[group]) groupRecords[group] = [];
        groupRecords[group].push(r);
      });

      ALL_GROUPS.forEach(org => {
        const orgRecs = groupRecords[org] || [];
        if (orgRecs.length > 0) {
          orgDataMap[org].sessionsCount += 1;
          const presentRecs = orgRecs.filter(r => r.present);
          orgDataMap[org].presentSum += presentRecs.length;
          orgRecs.forEach(r => orgDataMap[org].members.add(r.memberId));
        }
      });

      if (groupRecords['Não definido']) {
        const presentRecs = groupRecords['Não definido'].filter(r => r.present);
        naoDefinidoCount += presentRecs.length;
      }
    }
  });

  const orgAvgs = ALL_GROUPS.map(org => {
    const sessionsCount = orgDataMap[org].sessionsCount;
    const hasBase = sessionsCount > 0;
    const avg = hasBase ? parseFloat((orgDataMap[org].presentSum / sessionsCount).toFixed(1)) : null;
    return {
      name: org,
      originalName: org,
      hasBase,
      sessionsCount,
      totalPresent: orgDataMap[org].presentSum,
      avg,
      fill: '#0ea5e9',
      memberIds: Array.from(orgDataMap[org].members)
    };
  }).sort((a, b) => {
    if (a.avg === null && b.avg === null) return 0;
    if (a.avg === null) return 1;
    if (b.avg === null) return -1;
    return (b.avg as number) - (a.avg as number);
  });

  return { orgAverages: orgAvgs, naoDefinidoCount };
}

export * from './consolidated-attendance';

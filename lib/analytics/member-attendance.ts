import { DerivedMemberStatus } from './member-status';
import { AttendanceSession, AttendanceRecord, Member } from '../types';
import { isCompleted, isMemberEligibleForSession,  } from './core';

export interface MemberAttendanceTimelineItem {
  session: AttendanceSession;
  present: boolean;
}

export function buildMemberAttendanceTimeline(
  memberId: string,
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[]
): MemberAttendanceTimelineItem[] {
  const completed = sessions.filter(isCompleted);
  
  // Agrupar sessões completadas por data de reunião para evitar duplicação no mesmo domingo
  const sessionsByDate = new Map<string, AttendanceSession[]>();
  for (const session of completed) {
    const date = session.sessionDate;
    if (!date) continue;
    if (!sessionsByDate.has(date)) {
      sessionsByDate.set(date, []);
    }
    sessionsByDate.get(date)!.push(session);
  }

  const timeline: MemberAttendanceTimelineItem[] = [];

  for (const [date, dateSessions] of sessionsByDate.entries()) {
    let isEligible = false;
    let isPresent = false;
    let representativeSession = dateSessions[0];

    for (const session of dateSessions) {
      const records = getRecordsForSession(session.id);
      if (isMemberEligibleForSession(memberId, session, records)) {
        isEligible = true;
        const record = records.find(r => r.memberId === memberId);
        if (record && record.present) {
          isPresent = true;
          representativeSession = session;
          break; // Já confirmou presença neste domingo
        }
      }
    }

    if (isEligible) {
      timeline.push({
        session: representativeSession,
        present: isPresent
      });
    }
  }

  return timeline.sort((a, b) => b.session.sessionDate.localeCompare(a.session.sessionDate));
}

export interface MemberRecentSummary {
  eligibleMeetingsCount: number;
  currentPresenceStreak: number;
  meetingsSinceLastPresence: number | null;
  lastPresenceDate: string | null;
  hasAnyPresence: boolean;
}

export function calculateMemberRecentSummary(timeline: MemberAttendanceTimelineItem[]): MemberRecentSummary {
  if (timeline.length === 0) {
    return {
      eligibleMeetingsCount: 0,
      currentPresenceStreak: 0,
      meetingsSinceLastPresence: null,
      lastPresenceDate: null,
      hasAnyPresence: false
    };
  }

  let streak = 0;
  let meetingsSince = 0;
  let lastDate: string | null = null;
  let foundPresence = false;

  for (let i = 0; i < timeline.length; i++) {
    const item = timeline[i];
    if (item.present) {
      if (!foundPresence) {
        foundPresence = true;
        meetingsSince = i;
        lastDate = item.session.sessionDate;
      }
      if (i === streak) {
        streak++;
      }
    } else {
      // Se encontramos uma falta, a sequência contínua (streak) é quebrada.
    }
  }

  return {
    eligibleMeetingsCount: timeline.length,
    currentPresenceStreak: streak,
    meetingsSinceLastPresence: foundPresence ? meetingsSince : timeline.length,
    lastPresenceDate: lastDate,
    hasAnyPresence: foundPresence
  };
}


export interface MemberAttendanceSummary {
  timeline: MemberAttendanceTimelineItem[];
  eligibleMeetingsCount: number;
  lastPresenceDate: string | null;
  hasAnyPresence: boolean;
  meetingsSinceLastPresence: number | null;
  currentPresenceStreak: number;
  isNoRecentPresence: boolean;
  isRecentPresence: boolean;
  isReturned: boolean;
  isDropRecent: boolean;
  memberStatus: DerivedMemberStatus | 'mudou_se' | 'nao_frequenta';
  group: string;
}

export interface ObservedReturn {
  memberId: string;
  memberName: string;
  priorAbsences: number;
  priorPresenceDate: string;
}

/**
 * Retorno observado no escopo de UMA reunião específica.
 *
 * Esta função preserva o comportamento histórico dos relatórios de sessão.
 * Indicadores da unidade devem usar calculateObservedUnitReturnsForSession ou
 * calculateRetentionAlerts, que consolidam as reuniões pelo domingo.
 */
export function calculateObservedMeetingReturnsForSession(
  targetSession: import('../types').AttendanceSession,
  allSessionsUpToNow: import('../types').AttendanceSession[],
  allRecordsUpToNow: import('../types').AttendanceRecord[],
  members: import('../types').Member[]
): ObservedReturn[] {
  const returns: ObservedReturn[] = [];
  
  // Filter for completed sessions up to target session
  const targetDate = new Date(targetSession.sessionDate).getTime();
  const validSessions = allSessionsUpToNow
    .filter(s => isCompleted(s) && new Date(s.sessionDate).getTime() <= targetDate)
    .sort((a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());
    
  const targetIndex = validSessions.findIndex(s => s.id === targetSession.id);
  if (targetIndex === -1) return returns;
  
  const targetRecords = allRecordsUpToNow.filter(r => r.sessionId === targetSession.id);
  const presentRecords = targetRecords.filter(r => r.present);
  
  for (const record of presentRecords) {
    const memberId = record.memberId;
    const member = members.find(m => m.id === memberId);
    if (!member) continue;
    
    let absentCount = 0;
    let priorPresenceDate: string | null = null;
    let foundPriorPresence = false;
    
    for (let i = targetIndex - 1; i >= 0; i--) {
      const pastSession = validSessions[i];
      const pastRecords = allRecordsUpToNow.filter(r => r.sessionId === pastSession.id);
      const isEligible = isMemberEligibleForSession(memberId, pastSession, pastRecords);
      
      if (!isEligible) continue; // Skip sessions where member wasn't in the unit or list
      
      const pastRecord = pastRecords.find(r => r.memberId === memberId);
      
      if (pastRecord?.present) {
        priorPresenceDate = pastSession.sessionDate;
        foundPriorPresence = true;
        break; // Stop looking further back
      } else {
        absentCount++;
      }
    }
    
    if (foundPriorPresence && absentCount >= 4) {
      returns.push({
        memberId,
        memberName: record.memberNameSnapshot || member.fullName,
        priorAbsences: absentCount,
        priorPresenceDate: priorPresenceDate!
      });
    }
  }
  
  return returns.sort((a, b) => a.memberName.localeCompare(b.memberName));
}

/**
 * Retorno observado da UNIDADE. Ala e grupos vinculados são consolidados por
 * domingo antes da contagem das ausências, portanto duas reuniões na mesma
 * data nunca equivalem a duas ausências.
 */
export function calculateObservedUnitReturnsForSession(
  targetSession: import('../types').AttendanceSession,
  allUnitSessionsUpToNow: import('../types').AttendanceSession[],
  allRecordsUpToNow: import('../types').AttendanceRecord[],
  members: import('../types').Member[]
): ObservedReturn[] {
  const sessions = allUnitSessionsUpToNow.filter(
    (session) =>
      session.unitId === targetSession.unitId &&
      session.sessionDate <= targetSession.sessionDate
  );
  const recordsBySession = new Map<string, import('../types').AttendanceRecord[]>();
  sessions.forEach((session) => {
    recordsBySession.set(
      session.id,
      allRecordsUpToNow.filter((record) => record.sessionId === session.id)
    );
  });

  const returns: ObservedReturn[] = [];

  members.forEach((member) => {
    const timeline = buildMemberAttendanceTimeline(
      member.id,
      sessions,
      (sessionId) => recordsBySession.get(sessionId) || []
    );
    const targetIndex = timeline.findIndex(
      (item) => item.session.sessionDate === targetSession.sessionDate
    );

    if (targetIndex < 0 || !timeline[targetIndex].present) return;

    let priorAbsences = 0;
    let priorPresenceDate: string | null = null;

    for (let index = targetIndex + 1; index < timeline.length; index++) {
      if (timeline[index].present) {
        priorPresenceDate = timeline[index].session.sessionDate;
        break;
      }
      priorAbsences += 1;
    }

    if (priorPresenceDate && priorAbsences >= 4) {
      returns.push({
        memberId: member.id,
        memberName: member.fullName,
        priorAbsences,
        priorPresenceDate,
      });
    }
  });

  return returns.sort((a, b) => a.memberName.localeCompare(b.memberName));
}

/** @deprecated Use a função explícita do escopo desejado. */
export const calculateObservedReturnsForSession = calculateObservedMeetingReturnsForSession;

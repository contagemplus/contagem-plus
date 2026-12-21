import type { AttendanceRecord, AttendanceSession, Member } from '../types';
import type { ConsolidatedDateResult } from './consolidated-attendance';
import { isCompleted } from './core';

export function getRecordedNominalIds(
  session: AttendanceSession,
  records: readonly AttendanceRecord[],
  presentOnly = false,
): Set<string> {
  const visitors = new Set(session.identifiedVisitorIds);
  if (presentOnly) {
    return new Set(records.filter(record => record.present && !visitors.has(record.memberId)).map(record => record.memberId));
  }

  // In legacy sessions the individual records are the only evidence of eligibility.
  const roster = session.rosterSnapshot?.length ? session.rosterSnapshot : records.map(record => record.memberId);
  return new Set(roster.filter(id => !visitors.has(id)));
}

export function getEligibleIdsByDate(
  results: readonly ConsolidatedDateResult[],
  getRecordsForSession: (sessionId: string) => readonly AttendanceRecord[],
  members: readonly Member[],
): Map<string, Set<string>> {
  const memberById = new Map(members.map(member => [member.id, member]));
  return new Map(results.map(result => {
    const ids = new Set(result.uniquePresentMemberIds);
    for (const session of result.completedSessions) {
      for (const id of getRecordedNominalIds(session, getRecordsForSession(session.id))) {
        const member = memberById.get(id);
        if (!member?.isFriendOfChurch) ids.add(id);
      }
    }
    return [result.date, ids];
  }));
}

export function getPriorNominalPresence(
  sessions: readonly AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  before: string | undefined,
): Set<string> {
  const ids = new Set<string>();
  if (!before) return ids;
  for (const session of sessions) {
    if (session.sessionDate >= before || !isCompleted(session)) continue;
    for (const id of getRecordedNominalIds(session, getRecordsForSession(session.id), true)) ids.add(id);
  }
  return ids;
}

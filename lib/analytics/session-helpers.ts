import type { AttendanceRecord, AttendanceSession, Member } from '@/lib/types';

export function isStakeConferenceSession(session: AttendanceSession): boolean {
  return Boolean(
    session.isStakeConference ||
      session.id.startsWith('s_conf_') ||
      session.notes?.includes('Conferência da Estaca')
  );
}

export function isNoMeeting(session: AttendanceSession): boolean {
  if (
    isStakeConferenceSession(session) &&
    session.status === 'completed' &&
    ((session.numericCount || 0) > 0 || (session.onlineCount || 0) > 0)
  ) {
    return false;
  }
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

export function getNumericOnlyPhysicalFallback(
  session: AttendanceSession,
  sessionRecords: readonly AttendanceRecord[],
  nominalPresent?: number,
  members?: Member[]
): number {
  if (!isCompleted(session)) return 0;
  const resolvedNominal =
    nominalPresent ??
    sessionRecords.filter((r) => {
      if (!r.present) return false;
      if (members) {
        const m = members.find((item) => item.id === r.memberId);
        if (m && m.isFriendOfChurch === true) return false;
      }
      return true;
    }).length;

  if (resolvedNominal === 0 && sessionRecords.length === 0 && (session.numericCount || 0) > 0) {
    // Evita contagem dupla em registros legados da Conferência que gravavam numericCount + onlineCount juntos
    if (session.notes?.includes('Conferência da Estaca') && (session.onlineCount || 0) > 0) {
      return Math.max(0, (session.numericCount || 0) - (session.onlineCount || 0));
    }
    return session.numericCount || 0;
  }

  return 0;
}

export function getPhysicalPresentCount(
  session: AttendanceSession,
  sessionRecords: AttendanceRecord[],
  members?: Member[]
): number {
  if (!isCompleted(session)) return 0;
  const nominalPresent = sessionRecords.filter((r) => {
    if (!r.present) return false;
    if (members) {
      const m = members.find((item) => item.id === r.memberId);
      if (m && m.isFriendOfChurch === true) return false;
    }
    return true;
  }).length;
  // Se não há lista nominal registrada mas há contagem numérica (ex: Conferência da Estaca)
  const numericFallback = getNumericOnlyPhysicalFallback(session, sessionRecords, nominalPresent, members);
  if (numericFallback > 0) {
    return numericFallback + (session.visitorsCount || 0);
  }
  return nominalPresent + (session.visitorsCount || 0);
}

export function getTotalParticipationCount(
  session: AttendanceSession,
  sessionRecords: AttendanceRecord[],
  members?: Member[]
): number {
  if (!isCompleted(session)) return 0;
  return getPhysicalPresentCount(session, sessionRecords, members) + (session.onlineCount || 0);
}

import { db } from '@/lib/storage';
import { AttendanceRecord, AttendanceSession } from '@/lib/types';

/**
 * Retorna o conjunto de IDs de membros que possuem ao menos um registro nominal
 * de frequência (AttendanceRecord) no sistema, considerando a reunião principal
 * e reuniões de grupos vinculados à unidade.
 */
export function getMembersWithAttendanceRecords(
  unitId: string,
  sessionsOverride?: AttendanceSession[],
  recordsOverride?: AttendanceRecord[]
): Set<string> {
  const sessions = sessionsOverride || db.getAllSessionsForUnit(unitId);
  const unitSessionIds = new Set(sessions.map((s) => s.id));
  const memberIdsWithRecords = new Set<string>();

  if (recordsOverride) {
    for (const record of recordsOverride) {
      if (record.memberId && unitSessionIds.has(record.sessionId)) {
        memberIdsWithRecords.add(record.memberId);
      }
    }
    return memberIdsWithRecords;
  }

  for (const session of sessions) {
    const records = db.getRecordsForSession(session.id);
    for (const record of records) {
      if (record.memberId) {
        memberIdsWithRecords.add(record.memberId);
      }
    }
  }

  return memberIdsWithRecords;
}

/**
 * Verifica se um membro possui ao menos um registro nominal de frequência
 * associado a sessões da unidade (incluindo grupos vinculados).
 */
export function hasMemberAnyAttendanceRecord(
  memberId: string,
  unitId: string,
  sessionsOverride?: AttendanceSession[],
  recordsOverride?: AttendanceRecord[]
): boolean {
  if (recordsOverride && sessionsOverride) {
    const unitSessionIds = new Set(sessionsOverride.map((s) => s.id));
    return recordsOverride.some(
      (r) => r.memberId === memberId && unitSessionIds.has(r.sessionId)
    );
  }

  const unitSessions = db.getAllSessionsForUnit(unitId);
  const unitSessionIds = new Set(unitSessions.map((s) => s.id));
  const memberRecords = db.getRecordsForMember(memberId);
  return memberRecords.some((r) => unitSessionIds.has(r.sessionId));
}

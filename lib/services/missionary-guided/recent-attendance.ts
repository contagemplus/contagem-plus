import { db } from '../../storage';
import { isCompleted } from '../../analytics/core';

/**
 * Calcula a janela das últimas reuniões sacramentais concluídas (Estaca/Unidade + Grupos)
 * e o total de presenças recentes por membro.
 */
export function computeRecentSacramentWindow(
  unitId: string,
  limit = 4
): { recentSacramentWindow: number; recentPresenceCountByMember: Map<string, number> } {
  let recentSacramentWindow = 0;
  const recentPresenceCountByMember = new Map<string, number>();

  const allUnitSessions = db.getAllSessionsForUnit(unitId).filter(isCompleted);
  if (allUnitSessions.length === 0) {
    return { recentSacramentWindow, recentPresenceCountByMember };
  }

  const sessionsByDate = new Map<string, typeof allUnitSessions>();
  for (const s of allUnitSessions) {
    const list = sessionsByDate.get(s.sessionDate) || [];
    list.push(s);
    sessionsByDate.set(s.sessionDate, list);
  }
  const latestDates = Array.from(sessionsByDate.keys())
    .sort((a, b) => b.localeCompare(a))
    .slice(0, limit);
  recentSacramentWindow = latestDates.length;

  for (const dateStr of latestDates) {
    const presentOnDate = new Set<string>();
    for (const sess of sessionsByDate.get(dateStr) || []) {
      for (const rec of db.getRecordsForSession(sess.id)) {
        if (rec.present) presentOnDate.add(rec.memberId);
      }
    }
    for (const mId of presentOnDate) {
      recentPresenceCountByMember.set(mId, (recentPresenceCountByMember.get(mId) || 0) + 1);
    }
  }

  return { recentSacramentWindow, recentPresenceCountByMember };
}

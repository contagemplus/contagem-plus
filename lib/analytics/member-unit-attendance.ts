import { db } from '@/lib/storage';
import {
  AttributionReason,
  calculateConsolidatedAttendanceForDate,
  ConsolidatedDateResult,
} from '@/lib/analytics/consolidated-attendance';
import {
  buildMemberAttendanceTimeline,
  calculateMemberRecentSummary,
  MemberAttendanceTimelineItem,
} from '@/lib/analytics/member-attendance';
import { isCompleted } from '@/lib/analytics/core';
import { calculateRetentionAlerts, RetentionResults } from '@/lib/services/retention';
import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '@/lib/types';
import { getMemberUnitHistory } from '@/lib/services/unit-history';

export interface MemberAttendancePeriod {
  startDate?: string;
  endDate?: string;
}

export interface MemberUnitAttendanceTimelineItem extends MemberAttendanceTimelineItem {
  date: string;
  meetingName: string;
  groupId?: string;
  isMainMeeting: boolean;
  attributionReason?: AttributionReason;
  unitId?: string;
  unitName?: string;
}

export interface MemberUnitAttendanceHistoryItem extends MemberUnitAttendanceTimelineItem {
  isEligible: boolean;
  unitId?: string;
  unitName?: string;
}

export interface MemberUnitAttendanceSummary {
  timeline: MemberUnitAttendanceTimelineItem[];
  presentSundays: number;
  absentSundays: number;
  eligibleSundays: number;
  attendancePercentage: number | null;
  lastPresenceDate: string | null;
  lastPresence: MemberUnitAttendanceTimelineItem | null;
  currentPresenceStreak: number;
  longestPresenceStreak: number;
  meetingsSinceLastPresence: number | null;
  hasAnyPresence: boolean;
  isRecentPresence: boolean;
  isNoRecentPresence: boolean;
  isReturned: boolean;
  isDropRecent: boolean;
}

export interface UnitMemberAttendanceAnalysis {
  sessions: AttendanceSession[];
  summaries: Map<string, MemberUnitAttendanceSummary>;
  retention: RetentionResults;
}

export interface MemberUnitAttendanceDataSource {
  unitId: string;
  sessions: AttendanceSession[];
  members: Member[];
  groups: UnitGroup[];
  getRecordsForSession: (sessionId: string) => AttendanceRecord[];
  unitName: string;
}

function isWithinPeriod(date: string, period?: MemberAttendancePeriod): boolean {
  if (!period) return true;
  if (period.startDate && date < period.startDate) return false;
  if (period.endDate && date > period.endDate) return false;
  return true;
}

function filterSessionsByPeriod(
  sessions: AttendanceSession[],
  period?: MemberAttendancePeriod
): AttendanceSession[] {
  return sessions.filter((session) => isWithinPeriod(session.sessionDate, period));
}

function createStorageDataSource(unitId: string): MemberUnitAttendanceDataSource {
  const sessions = db.getAllSessionsForUnit(unitId);
  const recordsBySession = new Map<string, AttendanceRecord[]>();
  sessions.forEach((session) => {
    recordsBySession.set(session.id, db.getRecordsForSession(session.id));
  });

  return {
    unitId,
    sessions,
    members: db.getMembers(unitId),
    groups: db.getGroupsForUnit(unitId, true),
    getRecordsForSession: (sessionId) => recordsBySession.get(sessionId) || [],
    unitName: db.getUnit(unitId)?.name || 'Reunião principal',
  };
}

function buildConsolidatedDates(
  source: MemberUnitAttendanceDataSource,
  period?: MemberAttendancePeriod
): Map<string, ConsolidatedDateResult> {
  const dates = Array.from(
    new Set(
      filterSessionsByPeriod(source.sessions, period)
        .filter(isCompleted)
        .map((session) => session.sessionDate)
    )
  );

  const consolidatedByDate = new Map<string, ConsolidatedDateResult>();
  dates.forEach((date) => {
    consolidatedByDate.set(
      date,
      calculateConsolidatedAttendanceForDate({
        date,
        unitId: source.unitId,
        sessions: source.sessions,
        records: source.getRecordsForSession,
        members: source.members,
        groups: source.groups,
      })
    );
  });

  return consolidatedByDate;
}

function enrichTimeline(
  memberId: string,
  source: MemberUnitAttendanceDataSource,
  period?: MemberAttendancePeriod,
  consolidatedByDate = buildConsolidatedDates(source, period)
): MemberUnitAttendanceTimelineItem[] {
  const periodSessions = filterSessionsByPeriod(source.sessions, period);
  const baseTimeline = buildMemberAttendanceTimeline(
    memberId,
    periodSessions,
    source.getRecordsForSession
  );
  const sessionById = new Map(source.sessions.map((session) => [session.id, session]));
  const groupById = new Map(source.groups.map((group) => [group.id, group]));

  return baseTimeline.map((item) => {
    const date = item.session.sessionDate;
    const consolidated = consolidatedByDate.get(date);
    const memberPresence = consolidated?.members[memberId];
    const selectedSession = memberPresence?.selectedSessionId
      ? sessionById.get(memberPresence.selectedSessionId)
      : undefined;
    const representativeSession = selectedSession || item.session;
    const groupId = memberPresence?.selectedGroupId || representativeSession.groupId;
    const isMainMeeting = !groupId;

    return {
      ...item,
      session: representativeSession,
      date,
      present: memberPresence?.present ?? item.present,
      meetingName: groupId
        ? groupById.get(groupId)?.name || 'Grupo vinculado'
        : source.unitName,
      groupId,
      isMainMeeting,
      attributionReason: memberPresence?.attributionReason,
      unitId: source.unitId,
      unitName: source.unitName,
    };
  });
}

function calculateLongestPresenceStreak(
  timeline: MemberUnitAttendanceTimelineItem[]
): number {
  let longest = 0;
  let current = 0;

  [...timeline]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((item) => {
      if (item.present) {
        current += 1;
        longest = Math.max(longest, current);
      } else {
        current = 0;
      }
    });

  return longest;
}

export function summarizeMemberUnitAttendanceTimeline(
  timeline: MemberUnitAttendanceTimelineItem[],
  flags: { isReturned: boolean; isDropRecent: boolean } = {
    isReturned: false,
    isDropRecent: false,
  }
): MemberUnitAttendanceSummary {
  const recent = calculateMemberRecentSummary(timeline);
  const presentSundays = timeline.filter((item) => item.present).length;
  const eligibleSundays = timeline.length;
  const absentSundays = eligibleSundays - presentSundays;
  const lastPresence = timeline.find((item) => item.present) || null;

  return {
    timeline,
    presentSundays,
    absentSundays,
    eligibleSundays,
    attendancePercentage:
      eligibleSundays > 0 ? Math.round((presentSundays / eligibleSundays) * 100) : null,
    lastPresenceDate: recent.lastPresenceDate,
    lastPresence,
    currentPresenceStreak: recent.currentPresenceStreak,
    longestPresenceStreak: calculateLongestPresenceStreak(timeline),
    meetingsSinceLastPresence: recent.meetingsSinceLastPresence,
    hasAnyPresence: recent.hasAnyPresence,
    isRecentPresence:
      recent.eligibleMeetingsCount > 0 &&
      recent.hasAnyPresence &&
      recent.meetingsSinceLastPresence !== null &&
      recent.meetingsSinceLastPresence < 4,
    isNoRecentPresence:
      eligibleSundays > 0 &&
      (recent.meetingsSinceLastPresence === null || recent.meetingsSinceLastPresence >= 4),
    isReturned: flags.isReturned,
    isDropRecent: flags.isDropRecent,
  };
}

export function buildMemberUnitAttendanceTimeline(
  memberId: string,
  source: MemberUnitAttendanceDataSource,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceTimelineItem[] {
  return enrichTimeline(memberId, source, period);
}

export function getMemberAttendanceTimeline(
  unitId: string,
  memberId: string,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceTimelineItem[] {
  return enrichTimeline(memberId, createStorageDataSource(unitId), period);
}

export function getMemberAttendanceSummary(
  unitId: string,
  memberId: string,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceSummary {
  const source = createStorageDataSource(unitId);
  const member = source.members.find((item) => item.id === memberId);
  const timeline = enrichTimeline(memberId, source, period);
  const retention = member
    ? calculateRetentionAlerts([member], filterSessionsByPeriod(source.sessions, period), source.getRecordsForSession)
    : calculateRetentionAlerts([], [], source.getRecordsForSession);

  return summarizeMemberUnitAttendanceTimeline(timeline, {
    isReturned: retention.returnedRecentMembers.some((item) => item.id === memberId),
    isDropRecent: retention.dropRecentMembers.some((item) => item.id === memberId),
  });
}

export function getMemberLastPresence(
  unitId: string,
  memberId: string,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceTimelineItem | null {
  return getMemberAttendanceSummary(unitId, memberId, period).lastPresence;
}

export function getMemberAttendanceHistory(
  unitId: string,
  memberId: string,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceHistoryItem[] {
  return buildMemberUnitAttendanceHistory(
    memberId,
    createStorageDataSource(unitId),
    period
  );
}

export function buildMemberUnitAttendanceHistory(
  memberId: string,
  source: MemberUnitAttendanceDataSource,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceHistoryItem[] {
  const periodSessions = filterSessionsByPeriod(source.sessions, period);
  const timeline = enrichTimeline(memberId, source, period);
  const timelineByDate = new Map(timeline.map((item) => [item.date, item]));
  const sessionsByDate = new Map<string, AttendanceSession[]>();

  periodSessions.forEach((session) => {
    const current = sessionsByDate.get(session.sessionDate) || [];
    current.push(session);
    sessionsByDate.set(session.sessionDate, current);
  });

  return Array.from(sessionsByDate.entries())
    .map(([date, dateSessions]) => {
      const eligibleItem = timelineByDate.get(date);
      if (eligibleItem) {
        return { ...eligibleItem, isEligible: true };
      }

      const representativeSession =
        dateSessions.find((session) => !session.groupId) || dateSessions[0];
      const group = representativeSession.groupId
        ? source.groups.find((item) => item.id === representativeSession.groupId)
        : undefined;

      return {
        date,
        session: representativeSession,
        present: false,
        isEligible: false,
        meetingName: group?.name || source.unitName,
        groupId: representativeSession.groupId,
        isMainMeeting: !representativeSession.groupId,
        unitId: source.unitId,
        unitName: source.unitName,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getUnitMemberAttendanceAnalysis(
  unitId: string,
  membersOverride?: Member[]
): UnitMemberAttendanceAnalysis {
  const source = createStorageDataSource(unitId);
  const members = membersOverride || source.members;
  source.members = members;

  const retention = calculateRetentionAlerts(
    members,
    source.sessions,
    source.getRecordsForSession
  );
  const returnedIds = new Set(retention.returnedRecentMembers.map((item) => item.id));
  const dropIds = new Set(retention.dropRecentMembers.map((item) => item.id));
  const consolidatedByDate = buildConsolidatedDates(source);
  const summaries = new Map<string, MemberUnitAttendanceSummary>();

  members.forEach((member) => {
    const timeline = enrichTimeline(member.id, source, undefined, consolidatedByDate);
    summaries.set(
      member.id,
      summarizeMemberUnitAttendanceTimeline(timeline, {
        isReturned: returnedIds.has(member.id),
        isDropRecent: dropIds.has(member.id),
      })
    );
  });

  return { sessions: source.sessions, summaries, retention };
}

/**
 * Retorna o histórico de reuniões completo de um membro através de todas as unidades
 * às quais ele pertenceu ou teve registros de frequência.
 * Cada registro é identificado com o `unitId` e `unitName` da unidade em que realmente aconteceu,
 * garantindo que nunca seja apresentado como se tivesse ocorrido na unidade atual.
 */
export function getComprehensiveMemberAttendanceHistory(
  member: Member,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceHistoryItem[] {
  const historyEntries = getMemberUnitHistory(member);
  const unitIdsSet = new Set<string>();

  historyEntries.forEach(entry => unitIdsSet.add(entry.unitId));
  if (member.unitId) {
    unitIdsSet.add(member.unitId);
  }
  const memberRecords = db.getRecordsForMember(member.id);
  memberRecords.forEach(r => {
    const sess = db.getSession(r.sessionId);
    if (sess?.unitId) {
      unitIdsSet.add(sess.unitId);
    }
  });

  const allItems: MemberUnitAttendanceHistoryItem[] = [];
  const processedKeys = new Set<string>();

  const hasExplicitUnitHistory = Array.isArray(member.unitHistory) && member.unitHistory.length > 0;

  for (const uid of unitIdsSet) {
    const matchingEntries = historyEntries.filter(e => e.unitId === uid);

    let unitStartDate = period?.startDate;
    let unitEndDate = period?.endDate;

    // Se o membro possui histórico formal de transferências, respeitamos os períodos
    if (hasExplicitUnitHistory && matchingEntries.length > 0) {
      const earliestStart = matchingEntries.reduce(
        (min, e) => (!min || e.startDate < min ? e.startDate : min),
        matchingEntries[0].startDate
      );
      const hasOpenEnd = matchingEntries.some(e => !e.endDate);
      const latestEnd = hasOpenEnd
        ? undefined
        : matchingEntries.reduce(
            (max, e) => (!max || (e.endDate && e.endDate > max) ? e.endDate : max),
            matchingEntries[0].endDate
          );

      // Se houver registros reais de presença nesta unidade anteriores ao início formal,
      // a presença comprovada expande o início para não omitir o registro verídico
      const memberSessionDates = memberRecords
        .map(r => db.getSession(r.sessionId))
        .filter((s): s is AttendanceSession => Boolean(s && s.unitId === uid))
        .map(s => s.sessionDate);
      const earliestRecordDate = memberSessionDates.length > 0
        ? memberSessionDates.reduce((min, d) => (!min || d < min ? d : min), memberSessionDates[0])
        : undefined;

      const effectiveEarliest = earliestRecordDate && earliestRecordDate < earliestStart
        ? earliestRecordDate
        : earliestStart;

      if (effectiveEarliest && (!unitStartDate || effectiveEarliest > unitStartDate)) {
        unitStartDate = effectiveEarliest;
      }
      if (latestEnd && (!unitEndDate || latestEnd < unitEndDate)) {
        unitEndDate = latestEnd;
      }
    }

    const dataSource = createStorageDataSource(uid);
    const unitItems = buildMemberUnitAttendanceHistory(
      member.id,
      dataSource,
      { startDate: unitStartDate, endDate: unitEndDate }
    );

    unitItems.forEach(item => {
      const key = `${item.date}_${item.session.id}`;
      if (!processedKeys.has(key)) {
        processedKeys.add(key);
        allItems.push(item);
      }
    });
  }

  return allItems.sort((a, b) => b.date.localeCompare(a.date));
}

export function getComprehensiveMemberAttendanceTimeline(
  member: Member,
  period?: MemberAttendancePeriod
): MemberUnitAttendanceTimelineItem[] {
  const history = getComprehensiveMemberAttendanceHistory(member, period);
  return history.filter(item => item.isEligible || item.present);
}

export function getComprehensiveMemberAttendanceSummary(
  member: Member,
  period?: MemberAttendancePeriod
): {
  overall: MemberUnitAttendanceSummary;
  byUnit: {
    unitId: string;
    unitName: string;
    isCurrent: boolean;
    items: MemberUnitAttendanceHistoryItem[];
    summary: MemberUnitAttendanceSummary;
  }[];
} {
  const history = getComprehensiveMemberAttendanceHistory(member, period);
  const timeline = history.filter(item => item.isEligible || item.present);
  const overall = summarizeMemberUnitAttendanceTimeline(timeline);

  const unitsMap = new Map<string, { unitName: string; isCurrent: boolean; items: MemberUnitAttendanceHistoryItem[] }>();

  history.forEach(item => {
    const uId = item.unitId || member.unitId;
    const uName = item.unitName || db.getUnit(uId)?.name || 'Unidade';
    const isCurrent = uId === member.unitId;
    if (!unitsMap.has(uId)) {
      unitsMap.set(uId, { unitName: uName, isCurrent, items: [] });
    }
    unitsMap.get(uId)!.items.push(item);
  });

  const byUnit = Array.from(unitsMap.entries()).map(([unitId, data]) => {
    const unitTimeline = data.items.filter(item => item.isEligible || item.present);
    const summary = summarizeMemberUnitAttendanceTimeline(unitTimeline);
    return {
      unitId,
      unitName: data.unitName,
      isCurrent: data.isCurrent,
      items: data.items,
      summary,
    };
  });

  // Current unit first, then others
  byUnit.sort((a, b) => (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0));

  return { overall, byUnit };
}

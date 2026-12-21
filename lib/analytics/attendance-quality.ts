import { parseISO } from 'date-fns';
import { formatLocalDate, getPastSundaysInRange } from '../utils/local-date';
import { normalizeGroupId } from '../services/groups';
import type { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '../types';
import { calculateManualComparison, isCompleted, isNoMeeting } from './core';
import type { ConsolidatedDateResult } from './consolidated-attendance';

export interface SundayStatusItem {
  date: string;
  status: 'completed' | 'no_meeting' | 'not_recorded';
  expectedLocations: number;
  recordedLocations: number;
  pendingLocationNames: string[];
  meetingScope: string;
}

export interface UnitQualityStats {
  completed: number;
  noMeeting: number;
  notRecorded: number;
  avgDifference: string;
}

export interface UnitQualityCoverage extends UnitQualityStats {
  partial: number;
  manualComparisons: number;
  manualDifferenceSum: number;
  manualDifferencePercentSum?: number;
  avgDifferencePercent?: string;
  recordedLocations?: number;
  expectedLocations?: number;
  sessionsWithManualCount: number;
  sessionsWithNominalList: number;
  completedSessions: number;
  sundaysDetail: SundayStatusItem[];
}

export function getQualityStats(
  unitId: string | undefined,
  completedPeriodSessions: AttendanceSession[],
  allSessions: AttendanceSession[],
  start: Date,
  end: Date,
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  _periodResults?: readonly ConsolidatedDateResult[],
  groups: readonly UnitGroup[] = [],
  referenceDate = new Date(),
): UnitQualityCoverage {
  const quality: Required<UnitQualityCoverage> = {
    completed: 0, noMeeting: 0, notRecorded: 0, partial: 0, avgDifference: '0.0',
    manualComparisons: 0, manualDifferenceSum: 0, manualDifferencePercentSum: 0,
    avgDifferencePercent: '0.0', recordedLocations: 0, expectedLocations: 0,
    sessionsWithManualCount: 0, sessionsWithNominalList: 0, completedSessions: 0, sundaysDetail: [],
  };
  if (!unitId || allSessions.length === 0) return quality;

  const startDate = formatLocalDate(start);
  const endDate = formatLocalDate(end);
  const today = formatLocalDate(referenceDate);
  const sessionsByDate = new Map<string, AttendanceSession[]>();
  let firstDate: string | undefined;
  for (const session of allSessions) {
    const date = session.sessionDate;
    if (!date) continue;
    if (!firstDate || date < firstDate) firstDate = date;
    if (date < startDate || date > endDate || date > today) continue;
    const sessions = sessionsByDate.get(date) ?? [];
    sessions.push(session);
    sessionsByDate.set(date, sessions);
  }
  if (!firstDate) return quality;

  const dates = new Set(getPastSundaysInRange(firstDate > startDate ? firstDate : startDate, endDate, referenceDate));
  for (const [date, sessions] of sessionsByDate) {
    if (sessions.some(session => isCompleted(session) || isNoMeeting(session))) dates.add(date);
  }

  // For legacy closed groups with no closure timestamp, their last session is the last known activity.
  const lastDateByGroup = new Map<string, string>();
  for (const session of allSessions) {
    const groupId = normalizeGroupId(session.groupId);
    if (groupId && session.sessionDate > (lastDateByGroup.get(groupId) ?? '')) {
      lastDateByGroup.set(groupId, session.sessionDate);
    }
  }

  const mainLocation = '';
  for (const date of [...dates].sort()) {
    const sessions = sessionsByDate.get(date) ?? [];
    const completed = sessions.filter(isCompleted);
    const resolved = new Set(sessions.filter(session => isCompleted(session) || isNoMeeting(session))
      .map(session => normalizeGroupId(session.groupId) ?? mainLocation));
    const locations = new Map([[mainLocation, 'Sede']]);
    for (const group of groups) {
      const normalizeBoundaryDate = (raw?: string): string | undefined => {
        if (!raw) return undefined;
        const trimmed = raw.trim();
        if (!trimmed) return undefined;
        if (trimmed.includes('T')) {
          try {
            const parsed = parseISO(trimmed);
            if (!Number.isNaN(parsed.getTime())) return formatLocalDate(parsed);
          } catch {
            // fallback below
          }
        }
        return trimmed.slice(0, 10);
      };
      const starts = normalizeBoundaryDate(group.createdAt);
      const closes = normalizeBoundaryDate(group.inactivatedAt);
      const activeOnDate = (!starts || date >= starts) && (closes
        ? date < closes
        : group.status === 'active' || date <= (lastDateByGroup.get(group.id) ?? ''));
      if (activeOnDate) locations.set(group.id, group.name);
    }
    for (const session of sessions) {
      const groupId = normalizeGroupId(session.groupId);
      if (groupId && !locations.has(groupId)) locations.set(groupId, groups.find(group => group.id === groupId)?.name ?? 'Grupo vinculado');
    }
    const pendingLocationNames = [...locations].filter(([id]) => !resolved.has(id)).map(([, name]) => name);
    const status = completed.length > 0 ? 'completed' : resolved.size > 0 && pendingLocationNames.length === 0
      ? 'no_meeting' : 'not_recorded';
    if (status === 'completed') quality.completed++;
    if (status === 'no_meeting') quality.noMeeting++;
    if (status === 'not_recorded') quality.notRecorded++;
    if (status === 'completed' && pendingLocationNames.length > 0) quality.partial++;
    quality.expectedLocations += locations.size;
    quality.recordedLocations += resolved.size;
    quality.sundaysDetail.push({
      date, status, expectedLocations: locations.size, recordedLocations: resolved.size,
      pendingLocationNames,
      meetingScope: JSON.stringify([...new Set(completed.map(session => normalizeGroupId(session.groupId) ?? mainLocation))].sort()),
    });
  }

  for (const session of completedPeriodSessions) {
    if (!isCompleted(session) || !sessionsByDate.has(session.sessionDate)) continue;
    quality.completedSessions++;
    const records = getRecordsForSession(session.id);
    if (records.length > 0) quality.sessionsWithNominalList++;
    if (!(session.numericCount && session.numericCount > 0)) continue;
    quality.sessionsWithManualCount++;
    if (records.length === 0) continue;
    const comparison = calculateManualComparison(session, records, members);
    if (!comparison) continue;
    quality.manualComparisons++;
    quality.manualDifferenceSum += comparison.differencePeople;
    quality.manualDifferencePercentSum += comparison.differencePercent;
  }
  if (quality.manualComparisons > 0) {
    quality.avgDifference = (quality.manualDifferenceSum / quality.manualComparisons).toFixed(1);
    quality.avgDifferencePercent = (quality.manualDifferencePercentSum / quality.manualComparisons).toFixed(1);
  }
  return quality;
}

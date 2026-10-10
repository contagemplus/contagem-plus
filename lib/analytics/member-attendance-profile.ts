import { MemberAttendanceTimelineItem, calculateMemberRecentSummary } from './member-attendance';

export interface MemberAttendanceProfileIndicators {
  presenceRate: number;
  totalMeetings: number;
  lastAttendance: string | null;
  currentStreak: number;
  meetingsSinceLastPresence: number | null;
}

export function calculateMemberAttendanceProfileIndicators(
  timeline: MemberAttendanceTimelineItem[]
): MemberAttendanceProfileIndicators {
  const summary = calculateMemberRecentSummary(timeline);

  const presents = timeline.filter(item => item.present).length;
  const presenceRate = summary.eligibleMeetingsCount > 0
    ? Math.round((presents / summary.eligibleMeetingsCount) * 100)
    : 0;

  return {
    presenceRate,
    totalMeetings: summary.eligibleMeetingsCount,
    lastAttendance: summary.lastPresenceDate,
    currentStreak: summary.currentPresenceStreak,
    meetingsSinceLastPresence: summary.meetingsSinceLastPresence,
  };
}

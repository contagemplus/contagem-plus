import { test, describe } from 'node:test';
import assert from 'assert';
import { getOrganizationReportData } from '../reports/unit-report';
import { getUnitAnalytics } from '@/lib/analytics/unit-metrics';
import { Member, AttendanceSession, AttendanceRecord } from '@/lib/types';
import { getCompletedSessions, isMemberEligibleForSession } from '@/lib/analytics/core';

describe('History Integrity and Max Attendance Tests', () => {
  test('reunião válida sem status explícito é considerada concluída', () => {
    const s1: any = { id: 's1', sessionDate: '2026-09-01T10:00:00Z', numericCount: 50 }; // No status
    const s2: any = { id: 's2', sessionDate: '2026-09-08T10:00:00Z', status: 'completed' };
    const s3: any = { id: 's3', sessionDate: '2026-09-15T10:00:00Z', status: 'not_recorded' };

    const completed = getCompletedSessions([s1, s2, s3]);
    assert.strictEqual(completed.length, 2);
    assert.ok(completed.some(s => s.id === 's1'), 'Session without status should be completed');
    assert.ok(completed.some(s => s.id === 's2'));
    assert.ok(!completed.some(s => s.id === 's3'));
  });

  test('histórico de organização recebe reunião sem status, distingue ✓, ×, -, total e maxAttendance', () => {
    const m1: Member = {
      id: 'm1', unitId: 'u1', fullName: 'Member 1', birthYear: 1990, gender: 'M',
      participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: ''
    };
    
    // session 1: no status explicitly
    const s1: AttendanceSession = { id: 's1', unitId: 'u1', sessionDate: '2026-09-01T10:00:00Z', createdAt: '', updatedAt: '' } as AttendanceSession;
    // session 2: completed explicitly
    const s2: AttendanceSession = { id: 's2', unitId: 'u1', sessionDate: '2026-09-08T10:00:00Z', status: 'completed', createdAt: '', updatedAt: '' } as AttendanceSession;
    
    const records: AttendanceRecord[] = [
      { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Member 1' },
      { id: 'r2', sessionId: 's2', memberId: 'm1', present: false, memberNameSnapshot: 'Member 1' } // Absent
    ];

    const analyticsMock: ReturnType<typeof getUnitAnalytics> = {
      summary: {} as any,
      retention: { memberStats: { 'm1': { presentCount: 1, totalEligible: 2 } }, participationStats: { 'Alta constância': [], 'Constância variável': [], 'Baixa constância': [], 'Sem participação recente': [] }, membersWithoutBase: 0, totalClassified: 0 } as any,
      groupAttendance: { orgAverages: [{ originalName: 'Quórum de élderes', members: 1, present: 1, avg: 50 }] } as any,
      distribution: { presencesCountArr: [], activeCount: 1 } as any,
      evolutionChart: [],
      flowPairs: [] as any,
      insights: null,
      quality: {
        completed: 2, noMeeting: 0, notRecorded: 0, partial: 0, avgDifference: '0',
        manualComparisons: 0, manualDifferenceSum: 0, sessionsWithManualCount: 0,
        sessionsWithNominalList: 0, completedSessions: 2, sundaysDetail: [],
      },
      alerts: { dropMembers: [], noRecentPresence: 0, returnedRecent: 0, dropRecent: 0, absent4PlusMembers: [], returnedMembers: [], noRecentPresenceMembers: [], returnedRecentMembers: [], dropRecentMembers: [] } as any,
      meetingBreakdown: [],
      consolidatedResults: [],
      previousConsolidatedResults: [],
      previousQuality: undefined,
      comparison: undefined,
      rosterByDate: undefined,
    };

    const orgData = getOrganizationReportData('Quórum de élderes', 'Test', analyticsMock, [m1], [s1, s2], records);

    assert.ok(orgData !== null, 'Organization report should be generated');

    // 2. histórico recebe essa reunião (s1)
    assert.ok(orgData.history.dates.includes('2026-09-01T10:00:00Z'), 'History should include date of legacy meeting');

    // 3. histórico distingue ✓, × e -
    const m1History = orgData.history.records.find(r => r.memberId === 'm1');
    assert.ok(m1History, 'Member history should exist');
    assert.strictEqual(m1History.presences['2026-09-01T10:00:00Z'], '✓', 'Present should be checked');
    assert.strictEqual(m1History.presences['2026-09-08T10:00:00Z'], '×', 'Absent should be cross');

    // 4. total do histórico coincide com presentMeetings/eligibleMeetings
    assert.strictEqual(m1History.total, '1/2', 'Total should be 1 present out of 2 eligible');

    // 5. maxAttendance da organização > 0 quando existem presenças
    assert.ok(orgData.maxAttendance !== null, 'maxAttendance should not be null');
    assert.ok(orgData.maxAttendance.value > 0, 'maxAttendance should be greater than 0');
    assert.strictEqual(orgData.maxAttendance.value, 1, 'maxAttendance should equal 1 because 1 member was present at max');
  });
});

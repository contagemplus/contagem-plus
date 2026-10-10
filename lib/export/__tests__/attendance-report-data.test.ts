import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { db } from '@/lib/storage';
import { buildAttendanceReportData } from '../attendance-report-data';
import { AttendanceSession, AttendanceRecord, Member } from '@/lib/types';

describe('Attendance Report Data', () => {
  const unitId = 'test-unit';
  let storage: any = {};

  beforeEach(() => {
    // Mock the db
    db.getSessions = (u) => storage.sessions || [];
    db.getSession = (id) => storage.sessions?.find((s: any) => s.id === id) || null;
    db.getRecordsForSession = (id) => storage.records?.[id] || [];
    db.getMembers = (u) => storage.members || [];
    db.getUnit = (u) => ({ id: unitId, name: 'Test Unit' } as any);
  });

  afterEach(() => {
    storage = {};
  });

  it('should treat old meeting without status as completed', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', visitorsCount: 0, onlineCount: 0 } 
    ];
    storage.records = { '1': [] };
    storage.members = [];

    const report = buildAttendanceReportData('1', unitId);
    assert.strictEqual(report?.dataQuality.completedSessionsAnalyzed, 1);
  });

  it('should ignore no_meeting and not_recorded for trend and absences', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '2', unitId, sessionDate: '2023-01-08T10:00:00Z', type: 'sacrament', status: 'no_meeting', visitorsCount: 0, onlineCount: 0 },
      { id: '3', unitId, sessionDate: '2023-01-15T10:00:00Z', type: 'sacrament', status: 'not_recorded', visitorsCount: 0, onlineCount: 0 },
      { id: '4', unitId, sessionDate: '2023-01-22T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 }
    ];
    storage.records = { '1': [], '2': [], '3': [], '4': [] };
    storage.members = [];

    const report = buildAttendanceReportData('4', unitId);
    assert.strictEqual(report?.recentTrend.previousMeetingTotal, 0);
    assert.strictEqual(report?.dataQuality.completedSessionsAnalyzed, 2);
  });

  it('should calculate manual comparison for conference', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'conference', status: 'completed', visitorsCount: 11, onlineCount: 0, numericCount: 255 }
    ];
    storage.records = {
      '1': Array.from({ length: 92 }).map((_, i) => ({ id: `r${i}`, sessionId: '1', memberId: `m${i}`, present: true, memberNameSnapshot: `M${i}` }))
    };
    storage.members = Array.from({ length: 92 }).map((_, i) => ({ id: `m${i}`, unitId, name: `M${i}`, organization: 'elders_quorum', type: 'member', status: 'active' }));

    const report = buildAttendanceReportData('1', unitId);
    assert.ok(report?.manualComparison);
    assert.strictEqual(report.manualComparison?.physicalNominalCount, 103);
    assert.strictEqual(report.manualComparison?.manualCount, 255);
    assert.strictEqual(report.manualComparison?.difference, 152);
  });

  it('should use averagePreviousCount = 3 when only 3 previous meetings exist', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '2', unitId, sessionDate: '2023-01-08T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '3', unitId, sessionDate: '2023-01-15T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '4', unitId, sessionDate: '2023-01-22T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 }
    ];
    storage.records = { '1': [], '2': [], '3': [], '4': [] };
    storage.members = [];

    const report = buildAttendanceReportData('4', unitId);
    assert.strictEqual(report?.recentTrend.averagePreviousCount, 3);
  });

  it('should calculate returnedThisMeeting with priorAbsences', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '2', unitId, sessionDate: '2023-01-08T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '3', unitId, sessionDate: '2023-01-15T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '4', unitId, sessionDate: '2023-01-22T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '5', unitId, sessionDate: '2023-01-29T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '6', unitId, sessionDate: '2023-02-05T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
    ];
    
    storage.records = {
      '1': [{ id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
      '2': [{ id: 'r2', sessionId: '2', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '3': [{ id: 'r3', sessionId: '3', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '4': [{ id: 'r4', sessionId: '4', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '5': [{ id: 'r5', sessionId: '5', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '6': [{ id: 'r6', sessionId: '6', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
    };
    storage.members = [{ id: 'm1', unitId, name: 'John', organization: 'elders_quorum', type: 'member', status: 'active' }];

    const report = buildAttendanceReportData('6', unitId);
    assert.strictEqual(report?.followUp.returnedThisMeeting.length, 1);
    assert.ok(report?.followUp.returnedThisMeeting[0].context.includes('4'));
  });

  it('should not include returns from another meeting', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '2', unitId, sessionDate: '2023-01-08T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '3', unitId, sessionDate: '2023-01-15T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '4', unitId, sessionDate: '2023-01-22T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '5', unitId, sessionDate: '2023-01-29T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '6', unitId, sessionDate: '2023-02-05T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
    ];
    storage.records = {
      '1': [{ id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
      '2': [{ id: 'r2', sessionId: '2', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '3': [{ id: 'r3', sessionId: '3', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '4': [{ id: 'r4', sessionId: '4', memberId: 'm1', present: false, memberNameSnapshot: 'John' }],
      '5': [{ id: 'r5', sessionId: '5', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
      '6': [{ id: 'r6', sessionId: '6', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
    };
    storage.members = [{ id: 'm1', unitId, name: 'John', organization: 'elders_quorum', type: 'member', status: 'active' }];

    const report = buildAttendanceReportData('6', unitId);
    assert.strictEqual(report?.followUp.returnedThisMeeting.length, 0);
  });

  it('should not count removed members as absent in flux', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
      { id: '2', unitId, sessionDate: '2023-01-08T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 },
    ];
    
    storage.records = {
      '1': [{ id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'John' }],
      '2': []
    };
    storage.members = [];

    const report = buildAttendanceReportData('2', unitId);
    assert.strictEqual(report?.movement?.presentPreviousOnly, 0);
    assert.strictEqual(report?.movement?.removedFromRoster, 1);
  });

  it('should prefer snapshot organization over current organization', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 }
    ];
    storage.records = {
      '1': [{ id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'John', attendanceGroupSnapshot: 'Quórum de élderes' }]
    };
    storage.members = [{ id: 'm1', unitId, name: 'John', organization: 'bishopric', type: 'member', status: 'active' }];

    const report = buildAttendanceReportData('1', unitId);
    const eq = report?.organizationBreakdown.find(o => o.organization === 'Quórum de élderes');
    assert.ok(eq);
    assert.strictEqual(eq.presentCount, 1);
  });

  it('should map legacy snapshot organization', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 }
    ];
    storage.records = {
      '1': [{ id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'John', memberAdultOrganizationSnapshot: 'elders_quorum' }]
    };
    storage.members = [{ id: 'm1', unitId, name: 'John', organization: 'elders_quorum', type: 'member', status: 'active' }];

    const report = buildAttendanceReportData('1', unitId);
    const eq = report?.organizationBreakdown.find(o => o.organization === 'Quórum de élderes');
    assert.ok(eq);
    assert.strictEqual(eq.presentCount, 1);
  });

  it('should base Friends of the Church on identifiedVisitorIds if available', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-01-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 5, onlineCount: 0, identifiedVisitorIds: ['v1', 'v2'] }
    ];
    storage.records = { '1': [] };
    storage.members = [
      { id: 'v1', unitId, name: 'V1', type: 'friend', status: 'investigator' },
      { id: 'v2', unitId, name: 'V2', type: 'friend', status: 'investigator' },
      { id: 'v3', unitId, name: 'V3', type: 'friend', status: 'investigator' },
    ];

    const report = buildAttendanceReportData('1', unitId);
    assert.strictEqual(report?.friendsOfChurch.presentCount, 2);
    assert.strictEqual(report?.friendsOfChurch.people.length, 2);
  });

  it('should calculate new member based on historical meeting date', () => {
    storage.sessions = [
      { id: '1', unitId, sessionDate: '2023-05-01T10:00:00Z', type: 'sacrament', status: 'completed', visitorsCount: 0, onlineCount: 0 }
    ];
    storage.records = {
      '1': [
        { id: 'r1', sessionId: '1', memberId: 'm1', present: true, memberNameSnapshot: 'M1' },
        { id: 'r2', sessionId: '1', memberId: 'm2', present: true, memberNameSnapshot: 'M2' }
      ]
    };
    storage.members = [
      { id: 'm1', unitId, name: 'M1', type: 'member', status: 'active', baptismDate: '2022-10-01' },
      { id: 'm2', unitId, name: 'M2', type: 'member', status: 'active', baptismDate: '2021-01-01' }
    ];

    const report = buildAttendanceReportData('1', unitId);
    assert.strictEqual(report?.newMembers.present, 1);
    assert.strictEqual(report?.newMembers.inRoster, 1);
  });
});

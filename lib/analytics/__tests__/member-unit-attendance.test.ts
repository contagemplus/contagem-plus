import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  buildMemberUnitAttendanceTimeline,
  buildMemberUnitAttendanceHistory,
  getComprehensiveMemberAttendanceTimeline,
  getComprehensiveMemberAttendanceHistory,
  getMemberAttendanceSummary,
  MemberUnitAttendanceDataSource,
  summarizeMemberUnitAttendanceTimeline,
} from '../member-unit-attendance';
import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '../../types';
import { getUnitQuickSummary } from '../unit-metrics';
import { db } from '../../storage';

const UNIT_ID = 'u-barreiro';
const DATE = '2026-09-20';

function member(id: string, assignedGroupId?: string): Member {
  return {
    id,
    unitId: UNIT_ID,
    fullName: `Membro ${id}`,
    gender: 'M',
    participatesInAttendance: true,
    assignedGroupId,
    createdAt: '',
    updatedAt: '',
  };
}

function group(id: string, name: string): UnitGroup {
  return {
    id,
    name,
    responsibleUnitId: UNIT_ID,
    dayOfWeek: 'Domingo',
    time: '18:00',
    location: '',
    status: 'active',
    createdAt: '',
    updatedAt: '',
  };
}

function session(id: string, date = DATE, groupId?: string): AttendanceSession {
  return {
    id,
    unitId: UNIT_ID,
    groupId,
    sessionDate: date,
    visitorsCount: 0,
    onlineCount: 0,
    status: 'completed',
    rosterSnapshot: ['m1'],
    createdAt: '',
    updatedAt: '',
  };
}

function record(sessionId: string, present: boolean): AttendanceRecord {
  return {
    id: `r-${sessionId}`,
    sessionId,
    memberId: 'm1',
    present,
    memberNameSnapshot: 'Membro m1',
  };
}

function source(
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  groups: UnitGroup[],
  currentMember = member('m1')
): MemberUnitAttendanceDataSource {
  return {
    unitId: UNIT_ID,
    sessions,
    members: [currentMember],
    groups,
    unitName: 'Ala Barreiro',
    getRecordsForSession: (sessionId) =>
      records.filter((item) => item.sessionId === sessionId),
  };
}

describe('presença individual consolidada da unidade', () => {
  it('cenário 1: unidade sem grupo mantém uma presença por domingo', () => {
    const main = session('main');
    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source([main], [record(main.id, true)], [])
    );

    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].present, true);
    assert.strictEqual(timeline[0].isMainMeeting, true);
  });

  it('cenário 2: presença somente no grupo é reconhecida pela unidade', () => {
    const linkedGroup = group('g-olhos', "Grupo Olhos d'Água");
    const main = session('main');
    const groupSession = session('group', DATE, linkedGroup.id);
    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source(
        [main, groupSession],
        [record(main.id, false), record(groupSession.id, true)],
        [linkedGroup]
      )
    );

    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].present, true);
    assert.strictEqual(timeline[0].groupId, linkedGroup.id);
    assert.strictEqual(timeline[0].meetingName, linkedGroup.name);

    const allRecords = [record(main.id, false), record(groupSession.id, true)];
    const dashboard = getUnitQuickSummary(
      [main, groupSession],
      [member('m1')],
      (sessionId) => allRecords.filter((item) => item.sessionId === sessionId),
      { unitId: UNIT_ID, groups: [linkedGroup] }
    );
    assert.strictEqual(dashboard.lastSession?.membersPresent, 1);
    assert.strictEqual(dashboard.lastSession?.total, 1);
  });

  it('cenário 3: Ala + grupo sem designação conta uma vez e prioriza a Ala', () => {
    const linkedGroup = group('g-olhos', "Grupo Olhos d'Água");
    const main = session('main');
    const groupSession = session('group', DATE, linkedGroup.id);
    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source(
        [main, groupSession],
        [record(main.id, true), record(groupSession.id, true)],
        [linkedGroup]
      )
    );

    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].session.id, main.id);
    assert.strictEqual(timeline[0].attributionReason, 'main_meeting');
  });

  it('cenário 4: membro designado presente na Ala e grupo conta uma vez no grupo', () => {
    const linkedGroup = group('g-olhos', "Grupo Olhos d'Água");
    const currentMember = member('m1', linkedGroup.id);
    const main = session('main');
    const groupSession = session('group', DATE, linkedGroup.id);
    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source(
        [main, groupSession],
        [record(main.id, true), record(groupSession.id, true)],
        [linkedGroup],
        currentMember
      )
    );

    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].session.id, groupSession.id);
    assert.strictEqual(timeline[0].attributionReason, 'assigned_group');

    const history = buildMemberUnitAttendanceHistory(
      'm1',
      source(
        [main, groupSession],
        [record(main.id, true), record(groupSession.id, true)],
        [linkedGroup],
        currentMember
      )
    );
    assert.strictEqual(history.length, 1, 'O histórico deve ter uma única linha para o domingo');
  });

  it('cenário 5: com dois grupos, o grupo B designado recebe prioridade', () => {
    const groupA = group('g-a', 'Grupo A');
    const groupB = group('g-b', 'Grupo B');
    const currentMember = member('m1', groupB.id);
    const main = session('main');
    const sessionA = session('group-a', DATE, groupA.id);
    const sessionB = session('group-b', DATE, groupB.id);
    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source(
        [main, sessionA, sessionB],
        [record(main.id, true), record(sessionA.id, true), record(sessionB.id, true)],
        [groupA, groupB],
        currentMember
      )
    );

    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].groupId, groupB.id);
    assert.strictEqual(timeline[0].session.id, sessionB.id);
  });

  it('deduplica 12 registros brutos em 8 presenças de 10 domingos', () => {
    const linkedGroup = group('g-olhos', "Grupo Olhos d'Água");
    const sessions: AttendanceSession[] = [];
    const records: AttendanceRecord[] = [];
    const dates = [
      '2026-07-05',
      '2026-07-12',
      '2026-07-19',
      '2026-07-26',
      '2026-08-02',
      '2026-08-09',
      '2026-08-16',
      '2026-08-23',
      '2026-08-30',
      '2026-09-06',
    ];

    for (let index = 0; index < 10; index++) {
      const date = dates[index];
      const main = session(`main-${index}`, date);
      sessions.push(main);
      records.push(record(main.id, index < 8));

      if (index < 4) {
        const linked = session(`group-${index}`, date, linkedGroup.id);
        sessions.push(linked);
        records.push(record(linked.id, true));
      }
    }

    const timeline = buildMemberUnitAttendanceTimeline(
      'm1',
      source(sessions, records, [linkedGroup])
    );
    const summary = summarizeMemberUnitAttendanceTimeline(timeline);

    assert.strictEqual(summary.eligibleSundays, 10);
    assert.strictEqual(summary.presentSundays, 8);
    assert.strictEqual(summary.attendancePercentage, 80);
  });

  it('cenário 6: membros sem unitHistory explícito mantêm todas as sessões passadas da unidade no histórico', () => {
    db.resetDemoData();
    const members = db.getMembers('u1');
    assert.ok(members.length > 0, 'Deve haver membros na unidade u1');

    const sample = members[0];
    const unitSessions = db.getAllSessionsForUnit('u1');
    assert.ok(unitSessions.length > 0, 'Deve haver sessões registradas na unidade u1');

    const summary = getMemberAttendanceSummary('u1', sample.id);
    const timeline = getComprehensiveMemberAttendanceTimeline(sample);
    const history = getComprehensiveMemberAttendanceHistory(sample);

    // O resumo e a timeline completa devem ter exatamente a mesma quantidade de reuniões elegíveis
    assert.strictEqual(timeline.length, summary.eligibleSundays, 'A timeline deve conter todas as reuniões elegíveis do resumo');
    assert.strictEqual(
      timeline.filter((t) => t.present).length,
      summary.presentSundays,
      'A quantidade de presenças da timeline deve bater exatamente com o resumo'
    );
    assert.ok(history.length >= timeline.length, 'O histórico deve contemplar todas as sessões registradas');
  });
});


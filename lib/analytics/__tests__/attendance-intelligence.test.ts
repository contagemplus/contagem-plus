import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '../../types';
import { getAttendanceComparison } from '../attendance-comparison';
import { calculateOrgAverages } from '../core';
import { calculateNewMemberRetention } from '../new-member-retention';
import { computeStakeAnalytics } from '../stake-metrics';
import { getQualityStats, getUnitAnalytics } from '../unit-metrics';

const bounds = { start: new Date(2025, 2, 1), end: new Date(2025, 2, 31) };
const previous = { start: new Date(2025, 1, 1), end: new Date(2025, 1, 28) };
const user: Member = {
  id: 'm1', unitId: 'u1', fullName: 'Membro 1', gender: 'M',
  participatesInAttendance: true, createdAt: '', updatedAt: '',
};

function session(id: string, sessionDate: string, properties: Partial<AttendanceSession> = {}): AttendanceSession {
  return { id, sessionDate, unitId: 'u1', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '', ...properties };
}

function record(sessionId: string, memberId = 'm1'): AttendanceRecord {
  return { id: sessionId + memberId, sessionId, memberId, present: true, memberNameSnapshot: 'Membro' };
}

describe('Evolução dos indicadores', () => {
  it('alinha a posição dos domingos e preserva lacunas e registros parciais', () => {
    const point = (date: string, total: number, isIncomplete = false, meetingScope = 'sede') => ({
      date, total, membros: total, amigos: 0, transmissao: 0, isIncomplete, meetingScope,
    });

    const result = getAttendanceComparison(bounds, previous, [
      point('2025-03-02', 105),
      point('2025-03-09', 25, true),
      point('2025-03-23', 130, false, 'grupo'),
    ], [
      point('2025-02-02', 100),
      point('2025-02-09', 100),
      point('2025-02-16', 50),
      point('2025-02-23', 100),
    ], [], new Date(2025, 2, 25));

    assert.equal(result.pairCount, 1);
    assert.equal(result.percentChange, 5);
    assert.equal(result.rows[1].comparable, false);
    assert.equal(result.rows[2].previousDate, '2025-02-16');
    assert.equal(result.rows[2].current, undefined);
    assert.equal(result.rows[3].comparable, false);
  });

  it('preserva a contagem numérica na Estaca sem criar membros distintos', () => {
    const dates = ['2025-03-02', '2025-03-09'];
    const result = computeStakeAnalytics({
      stakeId: 'stake',
      units: [{ id: 'u1', name: 'A', active: true }, { id: 'u2', name: 'B', active: true }],
      members: [],
      groupsByUnit: {},
      familiesByUnit: {},
      unitCallingsByUnit: {},
      sessionsByUnit: {
        u1: dates.map((date, index) => session('a' + index, date, { numericCount: 100 })),
        u2: [session('b1', dates[0], { unitId: 'u2', numericCount: 100 })],
      },
      getRecordsForSession: () => [],
    }, { year: 2025, month: 2, quarter: 1, periodType: 'month' });

    assert.deepEqual(result.evolutionChart.map(day => [day.Total, day.isIncomplete]), [[200, false], [100, true]]);
    assert.equal(result.summary.avg, 150);
    assert.equal(result.summary.unique, 0);
    assert.equal(result.quality.manualComparisons, 0);
  });

  it('usa a lista nominal da data para a constância e exclui membros sem base do histograma', () => {
    const sessions = [
      session('s1', '2025-03-02', { rosterSnapshot: ['other'] }),
      session('s2', '2025-03-09', { rosterSnapshot: ['other'] }),
      session('s3', '2025-03-16', { rosterSnapshot: ['m1'] }),
    ];
    const records = (id: string) => id === 's3' ? [record(id)] : [];
    const r = getUnitAnalytics(sessions, [], sessions, 'u1', bounds.start, bounds.end, records, [
      user, { ...user, id: 'never-listed' },
    ]);
    assert.deepEqual(r.retention.memberStats.m1, { presentCount: 1, totalEligible: 1 });
    assert.deepEqual(r.retention.participationStats['Alta constância'], ['m1']);
    assert.equal(r.retention.membersWithoutBase, 1);
    assert.deepEqual(r.distribution.presencesCountArr, [{ count: 1, members: 1 }]);
  });

  it('considera o grupo pendente e compara somente pares físicos independentes', () => {
    const sessions = [
      session('main', '2025-03-02', { numericCount: 3, visitorsCount: 2, onlineCount: 7 }),
      session('manual', '2025-03-09', { numericCount: 20 }),
    ];
    const group: UnitGroup = {
      id: 'g1', name: 'Grupo Centro', responsibleUnitId: 'u1', dayOfWeek: 'Domingo',
      time: '09:00', location: '', status: 'active', createdAt: '2025-03-01', updatedAt: '2025-03-01',
    };
    const quality = getQualityStats('u1', sessions, sessions, bounds.start, bounds.end,
      id => id === 'main' ? [record(id)] : [], [user], undefined, [group], new Date(2025, 3, 1));

    assert.equal(quality.partial, 2);
    assert.equal(quality.sessionsWithManualCount, 2);
    assert.equal(quality.sessionsWithNominalList, 1);
    assert.equal(quality.manualComparisons, 1);
    assert.equal(quality.avgDifference, '0.0');
    assert.deepEqual(quality.sundaysDetail[0].pendingLocationNames, ['Grupo Centro']);
  });

  it('conta oportunidades por pessoa e domingo quando muda a composição da organização', () => {
    const sessions = [session('s1', '2025-03-02'), session('s2', '2025-03-09')];
    const { orgAverages } = calculateOrgAverages(sessions, [record('s1'), record('s2', 'm2')], () => 'Primária');
    const primary = orgAverages.find(org => org.name === 'Primária');
    assert.ok(primary);
    assert.equal(primary.avg, 1);
    assert.equal(primary.totalPresent, 2);
    assert.equal(primary.opportunityCount, 2);
  });

  it('distingue coorte em aberto, mês sem base e presença pós-batismo', () => {
    const sessions = [session('s1', '2025-02-02', { rosterSnapshot: ['m1'] })];
    const result = calculateNewMemberRetention({
      unitId: 'u1', members: [{ ...user, baptismDate: '2025-01-18' }], sessions,
      records: [record('s1')], groups: [], period: { startDate: '2025-01-01', endDate: '2025-04-05' },
    });
    assert.deepEqual(result.monthlyCohorts[0].followUp?.map(cell => [cell.mature, cell.observedMembers, cell.attendees]), [
      [true, 1, 1], [true, 0, 0], [false, 0, 0],
    ]);
  });
});

import { test, describe } from 'node:test';
import { calculateRetentionAlerts } from '@/lib/services/retention';
import { AttendanceSession, AttendanceRecord, Member } from '@/lib/types';
import assert from 'assert';

describe('Retention Service Tests', () => {

  const baseMember: Member = {
    id: 'm1',
    unitId: 'u1',
    fullName: 'Member 1',
    birthDate: '',
    gender: 'M',
    participatesInAttendance: true,
    isFriendOfChurch: false,
    createdAt: '',
    updatedAt: ''
  };

  const createSession = (id: string, date: string, status: string, rosterSnapshot: string[]): AttendanceSession => ({
    id,
    unitId: 'u1',
    sessionDate: date,
    status: status as any,
    rosterSnapshot,
    visitorsCount: 0,
    createdAt: '',
    updatedAt: ''
  });

  const m1 = { ...baseMember, id: 'm1', fullName: 'M1' };
  const m2 = { ...baseMember, id: 'm2', fullName: 'M2', participatesInAttendance: false };
  const members = [m1, m2];

  // Sessions from newest to oldest
  const s0 = createSession('s0', '2026-09-06', 'completed', ['m1']);
  const s1 = createSession('s1', '2026-08-30', 'completed', ['m1']);
  const s2 = createSession('s2', '2026-08-23', 'completed', ['m1']);
  const s3 = createSession('s3', '2026-08-16', 'completed', ['m1']);
  const s4 = createSession('s4', '2026-08-09', 'completed', ['m1']);
  const s_nomeeting = createSession('s_nomeeting', '2026-08-02', 'no_meeting', ['m1']);
  const s5 = createSession('s5', '2026-07-26', 'completed', ['m1']);
  const s6 = createSession('s6', '2026-07-19', 'completed', ['m1']);
  const s_notrecorded = createSession('s_notrecorded', '2026-07-12', 'not_recorded', ['m1']);
  const s_notinroster = createSession('s_notinroster', '2026-07-05', 'completed', ['other_m']);

  test('4 elegíveis, 0 presenças => aparece em sem presença recente', () => {
    let res = calculateRetentionAlerts([m1], [s0, s1, s2, s3], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 1);
    assert.strictEqual(res.noRecentPresenceMembers[0].id, 'm1');
    assert.strictEqual(res.noRecentPresenceMembers[0].consecutiveAbsences, 4);
  });

  test('3 elegíveis, 0 presenças => ainda não aparece', () => {
    let res = calculateRetentionAlerts([m1], [s0, s1, s2], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 0);
  });

  test('no_meeting entre reuniões => não aumenta ausência', () => {
    let res = calculateRetentionAlerts([m1], [s0, s1, s2, s_nomeeting], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 0); // Only 3 eligible
  });

  test('not_recorded => não aumenta ausência', () => {
    let res = calculateRetentionAlerts([m1], [s0, s1, s2, s_notrecorded], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 0); // Only 3 eligible
  });

  test('fora do roster => não aumenta ausência', () => {
    let res = calculateRetentionAlerts([m1], [s0, s1, s2, s_notinroster], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 0); // Only 3 eligible
  });

  test('4 ausências + presença => retorno observado', () => {
    const records: AttendanceRecord[] = [
      { id: 'r0', sessionId: 's0', memberId: 'm1', present: true, memberNameSnapshot: 'M1' }, { id: 'r5', sessionId: 's5', memberId: 'm1', present: true, memberNameSnapshot: 'M1' }
    ];
    let res = calculateRetentionAlerts([m1], [s0, s1, s2, s3, s4, s5], (sid) => records.filter(r => r.sessionId === sid));
    assert.strictEqual(res.noRecentPresenceMembers.length, 0);
    assert.strictEqual(res.returnedRecentMembers.length, 1);
    assert.strictEqual(res.returnedRecentMembers[0].id, 'm1');
    assert.strictEqual(res.returnedRecentMembers[0].priorAbsences, 4);
  });

  test('membro removido atualmente da lista => não aparece nos alertas atuais', () => {
    let res = calculateRetentionAlerts([m2], [s0, s1, s2, s3, s4, s5], () => []);
    assert.strictEqual(res.noRecentPresenceMembers.length, 0);
    assert.strictEqual(res.returnedRecentMembers.length, 0);
  });

});

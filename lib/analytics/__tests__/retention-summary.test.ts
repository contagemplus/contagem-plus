import { test, describe } from 'node:test';
import assert from 'node:assert';
import { getRetentionSummary } from '../unit-metrics';
import { getCompletedSessions } from '../core';
import { AttendanceSession, AttendanceRecord, Member } from '../../types';

describe('Retention Summary & Sem Participação Recente Tests', () => {
  test('reunião anterior sem status explícito é considerada concluída e qualifica membro em "Sem participação recente"', () => {
    const memberWithPriorPresence: Member = {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Membro com Histórico',
      gender: 'M',
      memberStatus: 'membro',
      participatesInAttendance: true,
      isFriendOfChurch: false,
      createdAt: '',
      updatedAt: ''
    };

    const memberWithoutAnyPresence: Member = {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Membro sem Histórico',
      gender: 'F',
      memberStatus: 'membro',
      participatesInAttendance: true,
      isFriendOfChurch: false,
      createdAt: '',
      updatedAt: ''
    };

    // 1. Reunião anterior sem status explícito
    const priorSession: AttendanceSession = {
      id: 's_prior',
      unitId: 'u1',
      sessionDate: '2026-01-04',
      visitorsCount: 0,
      numericCount: 10,
      onlineCount: 0,
      createdAt: '',
      updatedAt: ''
    } as AttendanceSession;

    // 2. É considerada concluída pelo core
    const completedPrior = getCompletedSessions([priorSession]);
    assert.strictEqual(completedPrior.length, 1);
    assert.strictEqual(completedPrior[0].id, 's_prior');

    // Reuniões do período selecionado
    const currentSession1: AttendanceSession = {
      id: 's_curr_1',
      unitId: 'u1',
      sessionDate: '2026-02-01',
      status: 'completed',
      visitorsCount: 0,
      numericCount: 10,
      onlineCount: 0,
      createdAt: '',
      updatedAt: ''
    };

    const currentSession2: AttendanceSession = {
      id: 's_curr_2',
      unitId: 'u1',
      sessionDate: '2026-02-08',
      status: 'completed',
      visitorsCount: 0,
      numericCount: 10,
      onlineCount: 0,
      createdAt: '',
      updatedAt: ''
    };

    const allSessions = [priorSession, currentSession1, currentSession2];
    const selectedSessions = [currentSession1, currentSession2];

    // 3. O membro m1 esteve presente na reunião anterior
    const recordsMap: Record<string, AttendanceRecord[]> = {
      s_prior: [
        { id: 'r1', sessionId: 's_prior', memberId: 'm1', present: true, memberNameSnapshot: 'Membro 1' }
      ],
      // 4. No período selecionado o membro tem zero presenças
      s_curr_1: [
        { id: 'r2', sessionId: 's_curr_1', memberId: 'm1', present: false, memberNameSnapshot: 'Membro 1' },
        { id: 'r3', sessionId: 's_curr_1', memberId: 'm2', present: false, memberNameSnapshot: 'Membro 2' }
      ],
      s_curr_2: [
        { id: 'r4', sessionId: 's_curr_2', memberId: 'm1', present: false, memberNameSnapshot: 'Membro 1' },
        { id: 'r5', sessionId: 's_curr_2', memberId: 'm2', present: false, memberNameSnapshot: 'Membro 2' }
      ]
    };

    const getRecordsForSession = (sessionId: string) => recordsMap[sessionId] || [];

    const summary = getRetentionSummary(
      selectedSessions,
      getRecordsForSession,
      [memberWithPriorPresence, memberWithoutAnyPresence],
      allSessions
    );

    // 5. O membro com presença anterior é classificado em "Sem participação recente"
    assert.ok(
      summary.participationStats['Sem participação recente'].includes('m1'),
      'Membro com presença em reunião legada anterior deve ser classificado em "Sem participação recente"'
    );

    // 6. O membro sem nenhuma presença histórica continua fora dessa categoria (e fora de todas)
    assert.ok(
      !summary.participationStats['Sem participação recente'].includes('m2'),
      'Membro sem presença histórica alguma NÃO deve ser classificado em "Sem participação recente"'
    );
    assert.ok(
      !summary.participationStats['Alta constância'].includes('m2') &&
      !summary.participationStats['Constância variável'].includes('m2') &&
      !summary.participationStats['Baixa constância'].includes('m2'),
      'Membro sem presença histórica deve permanecer não classificado'
    );
  });
});

import { test } from 'node:test';
import assert from 'node:assert';
import {
  calculateObservedReturnsForSession,
  calculateObservedUnitReturnsForSession,
} from '../member-attendance';
import { AttendanceSession, AttendanceRecord, Member } from '../../types';
import { buildAttendanceReportData } from '../../export/attendance-report-data';
import * as LocalDb from '../../storage';

function createMember(id: string): Member {
  return {
    id,
    unitId: 'u1',
    fullName: `Member ${id}`,
    gender: 'M',
    memberStatus: 'membro',
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: ''
  };
}

function createSession(
  id: string, 
  date: string, 
  status: 'completed' | 'no_meeting' | 'not_recorded',
  rosterSnapshot?: string[]
): AttendanceSession {
  return {
    id,
    unitId: 'u1',
    sessionDate: date,
    visitorsCount: 0,
    numericCount: 10,
    onlineCount: 0,
    status,
    rosterSnapshot,
    createdAt: '',
    updatedAt: ''
  };
}

function createRecord(sessionId: string, memberId: string, present: boolean): AttendanceRecord {
  return {
    id: `r_${sessionId}_${memberId}`,
    sessionId,
    memberId,
    present,
    memberNameSnapshot: `Member ${memberId}`
  };
}

test('1. RETORNO: Present -> 4 NOT eligible -> Present (NÃO deve ser retorno)', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  
  const sessions = [
    createSession('s1', '2026-01-01', 'completed', [memberId]), // Eligible, present
    createSession('s2', '2026-01-08', 'completed', ['other']), // Not eligible
    createSession('s3', '2026-01-15', 'completed', ['other']), // Not eligible
    createSession('s4', '2026-01-22', 'completed', ['other']), // Not eligible
    createSession('s5', '2026-01-29', 'completed', ['other']), // Not eligible
    createSession('s6', '2026-02-05', 'completed', [memberId]), // Eligible, present (alvo)
  ];
  
  const records = [
    createRecord('s1', memberId, true),
    createRecord('s2', memberId, false), 
    createRecord('s3', memberId, false),
    createRecord('s4', memberId, false),
    createRecord('s5', memberId, false),
    createRecord('s6', memberId, true),
  ];
  
  const result = calculateObservedReturnsForSession(sessions[5], sessions, records, members);
  assert.strictEqual(result.length, 0, 'Não deve ser considerado retorno porque as reuniões do meio não eram elegíveis');
});

test('2. RETORNO VÁLIDO: Present -> 2 absent -> 1 no_meeting -> 1 not_recorded -> 2 absent -> Present', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  
  const sessions = [
    createSession('s1', '2026-01-01', 'completed', [memberId]), // Eligible, present
    createSession('s2', '2026-01-08', 'completed', [memberId]), // Eligible, absent (1)
    createSession('s3', '2026-01-15', 'completed', [memberId]), // Eligible, absent (2)
    createSession('s4', '2026-01-22', 'no_meeting', [memberId]), // Ignored
    createSession('s5', '2026-01-29', 'not_recorded', [memberId]), // Ignored
    createSession('s6', '2026-02-05', 'completed', [memberId]), // Eligible, absent (3)
    createSession('s7', '2026-02-12', 'completed', [memberId]), // Eligible, absent (4)
    createSession('s8', '2026-02-19', 'completed', [memberId]), // Eligible, present (alvo)
  ];
  
  const records = [
    createRecord('s1', memberId, true),
    createRecord('s2', memberId, false),
    createRecord('s3', memberId, false),
    createRecord('s6', memberId, false),
    createRecord('s7', memberId, false),
    createRecord('s8', memberId, true),
  ];
  
  const result = calculateObservedReturnsForSession(sessions[7], sessions, records, members);
  assert.strictEqual(result.length, 1, 'Deve retornar o membro');
  assert.strictEqual(result[0].memberId, memberId);
  assert.strictEqual(result[0].priorAbsences, 4, 'Deve contar exatamente 4 ausências (ignorando no_meeting/not_recorded)');
});

test('3. REUNIÕES FUTURAS: Não influenciam o resultado', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  
  const sessions = [
    createSession('s1', '2026-01-01', 'completed', [memberId]), // Present
    createSession('s2', '2026-01-08', 'completed', [memberId]), // Absent
    createSession('s3', '2026-01-15', 'completed', [memberId]), // Absent
    createSession('s4', '2026-01-22', 'completed', [memberId]), // Absent
    createSession('s5', '2026-01-29', 'completed', [memberId]), // Absent
    createSession('s6', '2026-02-05', 'completed', [memberId]), // Present (alvo)
    createSession('s7', '2026-02-12', 'completed', [memberId]), // Absent (Futuro)
    createSession('s8', '2026-02-19', 'completed', [memberId]), // Present (Futuro)
  ];
  
  const records = [
    createRecord('s1', memberId, true),
    createRecord('s2', memberId, false),
    createRecord('s3', memberId, false),
    createRecord('s4', memberId, false),
    createRecord('s5', memberId, false),
    createRecord('s6', memberId, true),
    createRecord('s7', memberId, false),
    createRecord('s8', memberId, true),
  ];
  
  const result = calculateObservedReturnsForSession(sessions[5], sessions, records, members);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].priorAbsences, 4);
});

test('4. PRESENTES E AUSENTES: present + absent = rosterSize', () => {
  const members = [createMember('m1'), createMember('m2'), createMember('m3')];
  const sessions = [createSession('s1', '2026-01-01', 'completed', ['m1', 'm2', 'm3'])];
  const records = [
    createRecord('s1', 'm1', true),
    createRecord('s1', 'm2', false),
    createRecord('s1', 'm3', true),
  ];

  (LocalDb.db as any).getSessions = () => sessions;
  (LocalDb.db as any).getSession = () => sessions[0];
  (LocalDb.db as any).getMembers = () => members;
  (LocalDb.db as any).getRecordsForSession = () => records;
  (LocalDb.db as any).getVisitorsForSession = () => [];

  const report = buildAttendanceReportData('s1', 'u1')!;
  
  const presentes = report.nominalList.members.filter(m => m.present);
  const ausentes = report.nominalList.members.filter(m => !m.present);
  
  assert.strictEqual(presentes.length + ausentes.length, report.participation.rosterSize, 'Soma deve ser o tamanho da lista');
  
  const presentesIds = new Set(presentes.map(m => m.id));
  const ausentesIds = new Set(ausentes.map(m => m.id));
  
  let intersects = false;
  for (const id of presentesIds) {
    if (ausentesIds.has(id)) intersects = true;
  }
  assert.ok(!intersects, 'Não deve haver interseção entre presentes e ausentes');
});

test('5. TELA E RELATÓRIO: Mesmo resultado em AttendanceReportData e calculateObservedReturnsForSession', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  const sessions = [
    createSession('s1', '2026-01-01', 'completed', [memberId]), // Present
    createSession('s2', '2026-01-08', 'completed', [memberId]), // Absent
    createSession('s3', '2026-01-15', 'completed', [memberId]), // Absent
    createSession('s4', '2026-01-22', 'completed', [memberId]), // Absent
    createSession('s5', '2026-01-29', 'completed', [memberId]), // Absent
    createSession('s6', '2026-02-05', 'completed', [memberId]), // Present (alvo)
  ];
  const records = [
    createRecord('s1', memberId, true),
    createRecord('s2', memberId, false),
    createRecord('s3', memberId, false),
    createRecord('s4', memberId, false),
    createRecord('s5', memberId, false),
    createRecord('s6', memberId, true),
  ];

  (LocalDb.db as any).getSessions = () => sessions;
  (LocalDb.db as any).getSession = () => sessions[5];
  (LocalDb.db as any).getMembers = () => members;
  (LocalDb.db as any).getRecordsForSession = (sessionId: string) => records.filter(r => r.sessionId === sessionId);
  (LocalDb.db as any).getVisitorsForSession = () => [];

  // Tela/Analytics direto
  const directReturns = calculateObservedReturnsForSession(sessions[5], sessions, records, members);
  
  // Relatorio
  const report = buildAttendanceReportData('s6', 'u1')!;
  
  assert.strictEqual(directReturns.length, report.followUp.returnedThisMeeting.length, 'Devem encontrar a mesma quantidade');
  assert.strictEqual(directReturns[0].memberId, report.followUp.returnedThisMeeting[0].id, 'Devem encontrar o mesmo ID');
});

test('6. RETORNO DA UNIDADE: duas reuniões no mesmo domingo contam uma única ausência', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  const dates = ['2026-01-04', '2026-01-11', '2026-01-18', '2026-01-25'];
  const sessions: AttendanceSession[] = [];
  const records: AttendanceRecord[] = [];

  dates.forEach((date, index) => {
    const main = createSession(`main-${index}`, date, 'completed', [memberId]);
    const group = {
      ...createSession(`group-${index}`, date, 'completed', [memberId]),
      groupId: 'g1',
    };
    sessions.push(main, group);
    const present = index === 0 || index === 3;
    records.push(
      createRecord(main.id, memberId, present),
      createRecord(group.id, memberId, present)
    );
  });

  const result = calculateObservedUnitReturnsForSession(
    sessions[sessions.length - 1],
    sessions,
    records,
    members
  );

  assert.strictEqual(result.length, 0, 'Dois domingos ausentes não podem virar quatro ausências');
});

test('7. RETORNO DA UNIDADE: presença de retorno somente no grupo é reconhecida', () => {
  const memberId = 'm1';
  const members = [createMember(memberId)];
  const dates = [
    '2026-01-04',
    '2026-01-11',
    '2026-01-18',
    '2026-01-25',
    '2026-02-01',
    '2026-02-08',
  ];
  const sessions: AttendanceSession[] = [];
  const records: AttendanceRecord[] = [];

  dates.forEach((date, index) => {
    const main = createSession(`main-${index}`, date, 'completed', [memberId]);
    const group = {
      ...createSession(`group-${index}`, date, 'completed', [memberId]),
      groupId: 'g1',
    };
    sessions.push(main, group);
    records.push(
      createRecord(main.id, memberId, index === 0),
      createRecord(group.id, memberId, index === 0 || index === 5)
    );
  });

  const result = calculateObservedUnitReturnsForSession(
    sessions[sessions.length - 1],
    sessions,
    records,
    members
  );

  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].memberId, memberId);
  assert.strictEqual(result[0].priorAbsences, 4);
});

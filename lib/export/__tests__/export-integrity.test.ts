import { test } from 'node:test';
import assert from 'node:assert';
import { buildAttendanceReportData } from '../attendance-report-data';
import { formatarTelefoneBrasil } from '../../utils/phone';

const s1 = { id: 's1', unitId: 'u1', sessionDate: '2026-09-01T10:00:00Z', numericCount: 50, onlineCount: 5, status: 'completed' as const };
const m1 = { id: 'm1', unitId: 'u1', fullName: 'Alice', participatesInAttendance: true, baptismDate: '2010-01-01', phone: '31996828799' };
const m2 = { id: 'm2', unitId: 'u1', fullName: 'Bob', participatesInAttendance: true, phone: '' };
const m3 = { id: 'm3', unitId: 'u1', fullName: 'Carlos', participatesInAttendance: true }; 
const m4 = { id: 'm4', unitId: 'u1', fullName: 'Alice', participatesInAttendance: true }; 

const r1 = { id: 'r1', sessionId: 's1', memberId: 'm1', present: true };
const r2 = { id: 'r2', sessionId: 's1', memberId: 'm2', present: true };
const r3 = { id: 'r3', sessionId: 's1', memberId: 'm3', present: false };
const r4 = { id: 'r4', sessionId: 's1', memberId: 'm4', present: false };

import * as LocalDb from '../../storage';
(LocalDb.db as any).getSessions = () => [s1];
(LocalDb.db as any).getSession = () => s1;
(LocalDb.db as any).getMembers = () => [m1, m2, m3, m4];
(LocalDb.db as any).getRecordsForSession = () => [r1, r2, r3, r4];
(LocalDb.db as any).getVisitorsForSession = () => [];

test('Export Integrity Validation', async (t) => {
  const report = buildAttendanceReportData('s1', 'u1')!;

  await t.test('1. Presentes + Ausentes === rosterSize', () => {
    const presentMembers = report.nominalList.members.filter(m => m.present);
    const absentMembers = report.nominalList.members.filter(m => !m.present);
    
    assert.strictEqual(presentMembers.length + absentMembers.length, report.participation.rosterSize);
  });

  await t.test('2. Presentes === membersPresent', () => {
    const presentMembers = report.nominalList.members.filter(m => m.present);
    assert.strictEqual(presentMembers.length, report.participation.membersPresent);
  });

  await t.test('3. Exclusividade e Completude', () => {
    const presentMembers = report.nominalList.members.filter(m => m.present);
    const absentMembers = report.nominalList.members.filter(m => !m.present);

    const presentIds = new Set(presentMembers.map(m => m.id));
    const absentIds = new Set(absentMembers.map(m => m.id));

    for (const id of presentIds) {
      assert.ok(!absentIds.has(id), `Member ${id} is in both present and absent`);
    }
    assert.strictEqual(presentIds.size + absentIds.size, report.participation.rosterSize);
  });

  await t.test('7. Telefones', () => {
    assert.strictEqual(formatarTelefoneBrasil('31996828799'), '(31) 99682-8799');
  });

  await t.test('9. Caso com Nomes Iguais', () => {
    const alices = report.nominalList.members.filter(m => m.name === 'Alice');
    assert.strictEqual(alices.length, 2, 'Should preserve both Alices despite same name');
    assert.notStrictEqual(alices[0].id, alices[1].id, 'Should have different IDs');
  });
});

import { test } from 'node:test';
import assert from 'node:assert';
import { resolveMemberAttendanceGroup, resolveAttendanceGroupFromSnapshot } from '../../utils';
import { Member, AttendanceRecord } from '../../types';

function createMember(overrides: Partial<Member>): Member {
  return {
    id: '1',
    unitId: 'u1',
    fullName: 'Test',
    gender: 'M',
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: '',
    ...overrides
  };
}

test('resolveMemberAttendanceGroup', async (t) => {
  const refDate = new Date('2026-09-14T12:00:00Z');

  await t.test('1. Automático por idade/gênero (Primária)', () => {
    const m = createMember({ gender: 'M', birthYear: 2018 }); // 8 years
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Primária');
  });

  await t.test('2. Automático por idade/gênero (Aarônico)', () => {
    const m = createMember({ gender: 'M', birthYear: 2012 }); // 14 years
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Quóruns do Sacerdócio Aarônico');
  });

  await t.test('3. Automático por idade/gênero (Moças)', () => {
    const m = createMember({ gender: 'F', birthYear: 2012 }); // 14 years
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Moças');
  });

  await t.test('4. Automático por idade/gênero (Élderes)', () => {
    const m = createMember({ gender: 'M', birthYear: 2000 }); // 26 years
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Quórum de élderes');
  });

  await t.test('5. Automático por idade/gênero (Socorro)', () => {
    const m = createMember({ gender: 'F', birthYear: 1980 }); // 46 years
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Sociedade de Socorro');
  });

  await t.test('6. Ausência de ano de nascimento', () => {
    const m = createMember({ gender: 'F', birthDay: 15, birthMonth: 3 });
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Não definido');
  });

  await t.test('7. Override manual prevalece', () => {
    const m = createMember({ gender: 'F', birthYear: 2012, attendanceGroup: 'Sociedade de Socorro' });
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Sociedade de Socorro');
  });

  await t.test('8. Override manual genérico (Jovens/Adultos) é ignorado', () => {
    const m = createMember({ gender: 'F', birthYear: 2012, attendanceGroup: 'Jovens' as any });
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Moças');
  });

  await t.test('9. Amigo da Igreja com responsibleOrg', () => {
    const m = createMember({ 
      gender: 'M', 
      birthYear: 2010, // 16 years, automatically Aaronic
      memberStatus: 'amigo_da_igreja', 
      friendInfo: { responsibleOrg: 'elders_quorum' } 
    });
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Quórum de élderes');
  });

  await t.test('10. Compatibilidade dados antigos (adultOrganizationManual)', () => {
    const m = createMember({ gender: 'M', adultOrganizationManual: 'relief_society' });
    assert.strictEqual(resolveMemberAttendanceGroup(m, refDate), 'Sociedade de Socorro');
  });
});

test('resolveAttendanceGroupFromSnapshot', async (t) => {
  const refDateStr = '2026-09-14T12:00:00Z';
  const m = createMember({ gender: 'M', birthYear: 2000 });

  await t.test('1. Snapshot histórico válido', () => {
    const rec: AttendanceRecord = { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Test', attendanceGroupSnapshot: 'Moças' };
    assert.strictEqual(resolveAttendanceGroupFromSnapshot(rec, m, refDateStr), 'Moças');
  });

  await t.test('2. Snapshot histórico genérico vazado é ignorado', () => {
    const rec: AttendanceRecord = { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Test', attendanceGroupSnapshot: 'Adultos' as any };
    assert.strictEqual(resolveAttendanceGroupFromSnapshot(rec, m, refDateStr), 'Quórum de élderes'); // uses member fallback (Élderes based on year 2000)
  });

  await t.test('3. Snapshot antigo legado', () => {
    const rec: AttendanceRecord = { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Test', memberAdultOrganizationSnapshot: 'relief_society' };
    assert.strictEqual(resolveAttendanceGroupFromSnapshot(rec, m, refDateStr), 'Sociedade de Socorro');
  });
});

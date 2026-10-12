import { describe, it } from 'node:test';
import assert from 'node:assert';
import { calculateFamilyAttendanceSummary, formatFamilyRole } from '../family-attendance';
import { UnitFamily, Member } from '../../types';

describe('Family Attendance Analytics', () => {
  const mockMembers: Member[] = [
    {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Carlos Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
      phone: '31999990001'
    },
    {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Ana Silva',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'm3',
      unitId: 'u1',
      fullName: 'Lucas Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'm4',
      unitId: 'u1',
      fullName: 'José Santos',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'm5',
      unitId: 'u1',
      fullName: 'Maria Santos',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'm6',
      unitId: 'u1',
      fullName: 'Paulo Oliveira',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: ''
    }
  ];

  const mockFamilies: UnitFamily[] = [
    {
      id: 'fam1',
      unitId: 'u1',
      name: 'Silva',
      leaderMemberId: 'm1',
      members: [
        { memberId: 'm1', role: 'pai' },
        { memberId: 'm2', role: 'mae' },
        { memberId: 'm3', role: 'filho' }
      ],
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'fam2',
      unitId: 'u1',
      name: 'Santos',
      leaderMemberId: 'm4',
      members: [
        { memberId: 'm4', role: 'pai' },
        { memberId: 'm5', role: 'mae' }
      ],
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'fam3',
      unitId: 'u1',
      name: 'Oliveira',
      leaderMemberId: 'm6',
      members: [
        { memberId: 'm6', role: 'outro' }
      ],
      createdAt: '',
      updatedAt: ''
    }
  ];

  it('classifica corretamente famílias plenas, parciais e ausentes', () => {
    // Silva: m1 veio (4/4), m2 veio (4/4), m3 veio (3/4) => Plena (100% dos membros presentes)
    // Santos: m4 veio (2/4), m5 faltou (0/4) => Parcial
    // Oliveira: m6 faltou (0/4) => Ausente
    const memberStats = {
      m1: { presentCount: 4, totalEligible: 4 },
      m2: { presentCount: 4, totalEligible: 4 },
      m3: { presentCount: 3, totalEligible: 4 },
      m4: { presentCount: 2, totalEligible: 4 },
      m5: { presentCount: 0, totalEligible: 4 },
      m6: { presentCount: 0, totalEligible: 4 }
    };

    const summary = calculateFamilyAttendanceSummary(mockFamilies, memberStats, mockMembers);

    assert.strictEqual(summary.totalFamilies, 3);
    assert.strictEqual(summary.plenasCount, 1);
    assert.strictEqual(summary.parciaisCount, 1);
    assert.strictEqual(summary.ausentesCount, 1);
    assert.strictEqual(summary.plenasPercentage, 33);
    assert.strictEqual(summary.parciaisPercentage, 33);
    assert.strictEqual(summary.ausentesPercentage, 33);

    const famSilva = summary.families.find(f => f.familyId === 'fam1');
    assert.ok(famSilva);
    assert.strictEqual(famSilva.status, 'plena');
    assert.strictEqual(famSilva.leaderPhone, '31999990001');
    assert.strictEqual(famSilva.presentCount, 3);
    assert.strictEqual(famSilva.totalFamilyMembers, 3);

    const famSantos = summary.families.find(f => f.familyId === 'fam2');
    assert.ok(famSantos);
    assert.strictEqual(famSantos.status, 'parcial');
    assert.strictEqual(famSantos.presentCount, 1);
    assert.strictEqual(famSantos.totalFamilyMembers, 2);

    const famOliveira = summary.families.find(f => f.familyId === 'fam3');
    assert.ok(famOliveira);
    assert.strictEqual(famOliveira.status, 'ausente');
    assert.strictEqual(famOliveira.presentCount, 0);
  });

  it('formata adequadamente os papéis dos integrantes', () => {
    assert.strictEqual(formatFamilyRole('pai'), 'Pai');
    assert.strictEqual(formatFamilyRole('mae'), 'Mãe');
    assert.strictEqual(formatFamilyRole('filho'), 'Filho(a)');
    assert.strictEqual(formatFamilyRole('outro'), 'Outro');
  });

  it('retorna lista vazia com segurança caso não haja famílias', () => {
    const summary = calculateFamilyAttendanceSummary([], {}, mockMembers);
    assert.strictEqual(summary.totalFamilies, 0);
    assert.strictEqual(summary.plenasCount, 0);
    assert.strictEqual(summary.parciaisCount, 0);
    assert.strictEqual(summary.ausentesCount, 0);
  });
});

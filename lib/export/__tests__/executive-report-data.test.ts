import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getExecutiveReportData, CANONICAL_ORGANIZATION_ORDER } from '../reports/executive-report';
import { Member } from '@/lib/types';

describe('Executive Report Data Preparer', () => {
  // Mock base members
  const createMockMember = (id: string, name: string, org: string = 'Sociedade de Socorro', isFriend: boolean = false): Member => ({
    id,
    unitId: 'unit-1',
    fullName: name,
    gender: 'F',
    birthDate: '1990-01-01',
    participatesInAttendance: true,
    isFriendOfChurch: isFriend,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  } as unknown as Member);

  // Mock analytics object with standard structures
  const createMockAnalytics = (overrides?: any) => {
    return {
      summary: {
        avg: 125,
        unique: 180,
        count: 4,
        avgDiff: 5
      },
      quality: {
        completed: 4,
        totalSessions: 4,
        noMeeting: 0,
        notRecorded: 0
      },
      evolutionChart: [
        { label: '07/01/2024', total: 110, membros: 100, amigos: 10, transmissao: 0 },
        { label: '14/01/2024', total: 145, membros: 130, amigos: 15, transmissao: 0 },
        { label: '21/01/2024', total: 120, membros: 110, amigos: 10, transmissao: 0 },
        { label: '28/01/2024', total: 125, membros: 115, amigos: 10, transmissao: 0 },
      ],
      retention: {
        participationStats: {
          'Alta constância': ['m1', 'm2', 'm3'],
          'Constância variável': ['m4', 'm5'],
          'Baixa constância': ['m6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15'],
          'Sem participação recente': ['m16', 'm17', 'm18', 'm19', 'm20', 'm21', 'm22', 'm23', 'm24', 'm25']
        },
        memberStats: {
          m1: { presentCount: 4, totalEligible: 4 },
          m2: { presentCount: 4, totalEligible: 4 },
          m3: { presentCount: 3, totalEligible: 4 },
          m4: { presentCount: 2, totalEligible: 4 },
          m5: { presentCount: 2, totalEligible: 4 },
          m6: { presentCount: 1, totalEligible: 4 },
          m7: { presentCount: 1, totalEligible: 4 },
          m8: { presentCount: 1, totalEligible: 4 },
          m9: { presentCount: 1, totalEligible: 4 },
          m10: { presentCount: 1, totalEligible: 4 },
          m11: { presentCount: 1, totalEligible: 4 },
          m12: { presentCount: 1, totalEligible: 4 },
          m13: { presentCount: 1, totalEligible: 4 },
          m14: { presentCount: 1, totalEligible: 4 },
          m15: { presentCount: 1, totalEligible: 4 },
          m16: { presentCount: 0, totalEligible: 4 },
          m17: { presentCount: 0, totalEligible: 4 },
          m18: { presentCount: 0, totalEligible: 4 },
          m19: { presentCount: 0, totalEligible: 4 },
          m20: { presentCount: 0, totalEligible: 4 },
          m21: { presentCount: 0, totalEligible: 4 },
          m22: { presentCount: 0, totalEligible: 4 },
          m23: { presentCount: 0, totalEligible: 4 },
          m24: { presentCount: 0, totalEligible: 4 },
          m25: { presentCount: 0, totalEligible: 4 }
        },
        membersWithoutBase: 3,
        totalClassified: 25
      },
      alerts: {
        dropMembers: [
          createMockMember('d1', 'Drop 1'),
          createMockMember('d2', 'Drop 2'),
          createMockMember('d3', 'Drop 3'),
          createMockMember('d4', 'Drop 4'),
          createMockMember('d5', 'Drop 5'),
          createMockMember('d6', 'Drop 6'),
          createMockMember('d7', 'Drop 7'),
          createMockMember('d8', 'Drop 8'),
          createMockMember('d9', 'Drop 9'),
          createMockMember('d10', 'Drop 10'),
        ],
        returnedMembers: [
          createMockMember('r1', 'Return 1'),
          createMockMember('r2', 'Return 2'),
          createMockMember('r3', 'Return 3'),
          createMockMember('r4', 'Return 4'),
          createMockMember('r5', 'Return 5'),
          createMockMember('r6', 'Return 6'),
          createMockMember('r7', 'Return 7'),
        ],
        absent4PlusMembers: []
      },
      groupAttendance: {
        orgAverages: [
          { name: 'Quórum de élderes', originalName: 'Quórum de élderes', avg: 35.5, hasBase: true, sessionsCount: 4, totalPresent: 142, memberIds: ['m1', 'm2'] },
          { name: 'Sociedade de Socorro', originalName: 'Sociedade de Socorro', avg: 42.0, hasBase: true, sessionsCount: 4, totalPresent: 168, memberIds: ['m3', 'm4'] },
          { name: 'Primária', originalName: 'Primária', avg: 25.0, hasBase: true, sessionsCount: 4, totalPresent: 100, memberIds: ['m5'] },
          { name: 'Moças', originalName: 'Moças', avg: 15.0, hasBase: true, sessionsCount: 4, totalPresent: 60, memberIds: ['m6'] },
          { name: 'Quóruns do Sacerdócio Aarônico', originalName: 'Quóruns do Sacerdócio Aarônico', avg: 18.0, hasBase: true, sessionsCount: 4, totalPresent: 72, memberIds: ['m7'] }
        ],
        naoDefinidoCount: 12
      },
      ...overrides
    } as any;
  };

  const members: Member[] = [
    ...Array.from({ length: 25 }, (_, i) => createMockMember(`m${i + 1}`, `Member ${i + 1}`)),
    ...Array.from({ length: 10 }, (_, i) => createMockMember(`d${i + 1}`, `Drop ${i + 1}`)),
    ...Array.from({ length: 7 }, (_, i) => createMockMember(`r${i + 1}`, `Return ${i + 1}`)),
    createMockMember('f1', 'Friend 1', 'Outro', true), // Friend of the church (not counted in totalMembers)
    createMockMember('u1', 'Sem Org 1', 'Não definido', false)
  ];

  it('1. usa os mesmos valores de média e resumo do analytics', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.summary.averageAttendance, 125);
    assert.strictEqual(data.summary.averageDifference, 5);
    assert.strictEqual(data.summary.uniqueParticipants, 180);
    assert.strictEqual(data.summary.completedMeetings, 4);
    assert.strictEqual(data.summary.peakAttendance, 145);
    assert.strictEqual(data.summary.peakDate, '14/01/2024');
    // totalMembers excludes friends
    assert.strictEqual(data.summary.totalMembers, members.filter(m => !m.isFriendOfChurch).length);
  });

  it('2. usa os mesmos totais de constância', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.constancy.high.count, 3);
    assert.strictEqual(data.constancy.variable.count, 2);
    assert.strictEqual(data.constancy.low.count, 10);
    assert.strictEqual(data.constancy.noRecentParticipation.count, 10);
  });

  it('3. preserva unclassified/membersWithoutBase', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.constancy.membersWithoutBase, 3);
    assert.ok(data.constancy.unclassifiedCount >= 3);
  });

  it('4. redução recente limita a 8 membros', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.alerts.dropRecent.total, 10);
    assert.strictEqual(data.alerts.dropRecent.shown, 8);
    assert.strictEqual(data.alerts.dropRecent.members.length, 8);
  });

  it('5. baixa constância limita a 8 membros', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.alerts.lowParticipation.total, 10);
    assert.strictEqual(data.alerts.lowParticipation.shown, 8);
    assert.strictEqual(data.alerts.lowParticipation.members.length, 8);
  });

  it('6. retornos recentes limita a 5 membros', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    assert.strictEqual(data.alerts.returnedRecent.total, 7);
    assert.strictEqual(data.alerts.returnedRecent.shown, 5);
    assert.strictEqual(data.alerts.returnedRecent.members.length, 5);
  });

  it('7. remaining é calculado corretamente', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    // dropRecent: 10 total, 8 shown -> remaining 2
    assert.strictEqual(data.alerts.dropRecent.remaining, 2);
    // lowParticipation: 10 total, 8 shown -> remaining 2
    assert.strictEqual(data.alerts.lowParticipation.remaining, 2);
    // returnedRecent: 7 total, 5 shown -> remaining 2
    assert.strictEqual(data.alerts.returnedRecent.remaining, 2);
  });

  it('8. mesmo memberId não é duplicado nas listas', () => {
    const analytics = createMockAnalytics();
    // Add duplicates to dropMembers
    analytics.alerts.dropMembers = [
      createMockMember('d1', 'Drop 1'),
      createMockMember('d1', 'Drop 1 Duplicate'),
      createMockMember('d2', 'Drop 2'),
    ];

    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);
    const ids = data.alerts.dropRecent.members.map(m => m.memberId);
    const uniqueIds = Array.from(new Set(ids));

    assert.strictEqual(ids.length, uniqueIds.length);
    assert.strictEqual(data.alerts.dropRecent.total, 2);
    assert.strictEqual(data.alerts.dropRecent.shown, 2);
    assert.strictEqual(data.alerts.dropRecent.remaining, 0);
  });

  it('9. não altera a ordem fornecida pelas fontes', () => {
    const analytics = createMockAnalytics();
    const sourceDropIds = analytics.alerts.dropMembers.map((m: any) => m.id);
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    const resultDropIds = data.alerts.dropRecent.members.map(m => m.memberId);
    // Should match the first 8 of the source exactly in order
    assert.deepStrictEqual(resultDropIds, sourceDropIds.slice(0, 8));

    const sourceLowIds = analytics.retention.participationStats['Baixa constância'];
    const resultLowIds = data.alerts.lowParticipation.members.map(m => m.memberId);
    assert.deepStrictEqual(resultLowIds, sourceLowIds.slice(0, 8));
  });

  it('10. organizações aparecem na ordem canônica', () => {
    const analytics = createMockAnalytics();
    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members);

    const orgNames = data.organizations.map(o => o.organizationName);
    assert.deepStrictEqual(orgNames, [
      'Primária',
      'Moças',
      'Quóruns do Sacerdócio Aarônico',
      'Sociedade de Socorro',
      'Quórum de Élderes',
      'Sem organização identificada'
    ]);
  });

  it('11. inclui indicador compacto e dados de retenção de membros novos quando fornecido', () => {
    const analytics = createMockAnalytics();
    const mockRetention = {
      totalBaptized: 4,
      totalBatizados: 4,
      activeCount: 3,
      ativos: 3,
      inactiveCount: 1,
      inativos: 1,
      retentionRate: 75,
      percentualRetencao: 75,
      period: {
        startDate: '2025-10-01',
        endDate: '2026-09-30'
      },
      criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
      consideredMeetings: { count: 12, dates: [], sessions: [] },
      reunioesConsideradas: { count: 12, dates: [], sessions: [] },
      nominalList: [],
      listaNominal: [],
      lastPresenceDate: null,
      ultimaPresenca: null,
      monthlyCohorts: [],
      coortesMensais: []
    };

    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members, {
      retention: mockRetention as any
    });

    assert.ok(data.retention, 'data.retention deve existir');
    assert.strictEqual(data.retention.retentionRate, 75);
    assert.strictEqual(data.retention.activeCount, 3);
    assert.strictEqual(data.retention.totalBaptized, 4);
    assert.strictEqual(data.retention.inactiveCount, 1);
    assert.ok(data.retention.periodLabel.includes('2025') && data.retention.periodLabel.includes('2026'));
    assert.ok(data.retention.criteriaDescription.includes('1 presença'));
    assert.strictEqual(data.retention.consideredMeetingsCount, 12);
  });

  it('12. generateExecutiveReportPdfBlob gera PDF com sucesso contendo retenção', async () => {
    const { generateExecutiveReportPdfBlob } = await import('../pdf');
    const analytics = createMockAnalytics();
    const mockRetention = {
      totalBaptized: 2,
      totalBatizados: 2,
      activeCount: 1,
      ativos: 1,
      inactiveCount: 1,
      inativos: 1,
      retentionRate: 50,
      percentualRetencao: 50,
      period: {
        startDate: '2025-10-01',
        endDate: '2026-09-30'
      },
      criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
      consideredMeetings: { count: 12, dates: [], sessions: [] },
      reunioesConsideradas: { count: 12, dates: [], sessions: [] },
      nominalList: [],
      listaNominal: [],
      lastPresenceDate: null,
      ultimaPresenca: null,
      monthlyCohorts: [],
      coortesMensais: []
    };

    const data = getExecutiveReportData('Ala Esperança', '1º Trimestre 2024', analytics, members, {
      retention: mockRetention as any
    });

    const blob = await generateExecutiveReportPdfBlob(data);
    assert.ok(blob, 'Blob deve existir');
    assert.ok(blob.size > 0, 'Blob deve ter tamanho maior que 0');
  });

  it('13. formatStakeUnitRetentionSummary formata corretamente a estrutura preparada para visão Estaca', async () => {
    const { formatStakeUnitRetentionSummary } = await import('../../analytics/new-member-retention');
    const mockRetention = {
      totalBaptized: 5,
      totalBatizados: 5,
      activeCount: 4,
      ativos: 4,
      inactiveCount: 1,
      inativos: 1,
      retentionRate: 80,
      percentualRetencao: 80,
      period: {
        startDate: '2025-10-01',
        endDate: '2026-09-30'
      },
      criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
      consideredMeetings: { count: 12, dates: [], sessions: [] },
      reunioesConsideradas: { count: 12, dates: [], sessions: [] },
      nominalList: [],
      listaNominal: [],
      lastPresenceDate: null,
      ultimaPresenca: null,
      monthlyCohorts: [],
      coortesMensais: []
    };

    const stakeSummary = formatStakeUnitRetentionSummary('unit-123', 'Ala Esperança', mockRetention as any);
    assert.strictEqual(stakeSummary.unitId, 'unit-123');
    assert.strictEqual(stakeSummary.unitName, 'Ala Esperança');
    assert.strictEqual(stakeSummary.baptized, 5);
    assert.strictEqual(stakeSummary.batizados, 5);
    assert.strictEqual(stakeSummary.active, 4);
    assert.strictEqual(stakeSummary.ativos, 4);
    assert.strictEqual(stakeSummary.inactive, 1);
    assert.strictEqual(stakeSummary.inativos, 1);
    assert.strictEqual(stakeSummary.retentionRate, 80);
    assert.strictEqual(stakeSummary.retencao, 80);
  });
});

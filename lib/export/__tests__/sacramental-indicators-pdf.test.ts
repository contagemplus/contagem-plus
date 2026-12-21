import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHymnsAnalytics,
  calculateParticipationAnalytics,
} from '@/lib/analytics/sacramental-indicators';
import { buildSacramentalReportData } from '../sacramental-reports-data';
import { OFFICIAL_HYMNS } from '@/lib/data/hymns';
import { Member, SacramentalMeetingRecord } from '@/lib/types';

function createFixture() {
  const members: Member[] = [
    {
      id: 'm_youth',
      unitId: 'u1',
      fullName: 'Lucas Jovem',
      gender: 'M',
      ageRange: '12-17',
      attendanceGroup: 'Quóruns do Sacerdócio Aarônico',
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'm_convert',
      unitId: 'u1',
      fullName: 'Mariana Nova Conversa',
      gender: 'F',
      memberStatus: 'novo_membro',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'm_adult',
      unitId: 'u1',
      fullName: 'Carlos Adulto',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'm_youth_convert',
      unitId: 'u1',
      fullName: 'Ana Jovem Conversa',
      gender: 'F',
      ageRange: '12-17',
      memberStatus: 'novo_membro',
      attendanceGroup: 'Moças',
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const atas: SacramentalMeetingRecord[] = [
    {
      id: 'ata_1',
      unitId: 'u1',
      date: '2026-11-08',
      time: '09:00',
      isFastAndTestimony: false,
      openingHymn: 'Tal Como um Facho',
      openingHymnNumber: 2,
      openingPrayer: 'Lucas Jovem',
      openingPrayerId: 'm_youth',
      sacramentHymn: 'Com Amor no Lar',
      sacramentHymnNumber: 188,
      specialHymn: 'Sou um Filho de Deus',
      specialHymnNumber: 193,
      closingHymn: 'A Alva Rompe',
      closingHymnNumber: 1,
      closingPrayer: 'Mariana Nova Conversa',
      closingPrayerId: 'm_convert',
      messages: [
        {
          id: 'msg_1',
          person: 'Ana Jovem Conversa',
          personId: 'm_youth_convert',
          type: 'mensagem',
          theme: 'Fé em Jesus Cristo',
        },
        {
          id: 'msg_2',
          person: 'Carlos Adulto',
          personId: 'm_adult',
          type: 'mensagem',
          theme: 'Serviço ao Próximo',
        },
      ],
      releases: [],
      sustainings: [],
      ordinations: [],
      welcomes: [],
      createdAt: '2026-11-08T12:00:00Z',
      updatedAt: '2026-11-08T12:00:00Z',
    },
    {
      id: 'ata_2',
      unitId: 'u1',
      date: '2026-11-15',
      time: '09:00',
      isFastAndTestimony: false,
      openingHymn: 'A Alva Rompe',
      openingHymnNumber: 1,
      openingPrayer: 'Carlos Adulto',
      openingPrayerId: 'm_adult',
      sacramentHymn: 'Com Amor no Lar',
      sacramentHymnNumber: 188,
      closingHymn: 'Tal Como um Facho',
      closingHymnNumber: 2,
      closingPrayer: 'Ana Jovem Conversa',
      closingPrayerId: 'm_youth_convert',
      messages: [
        {
          id: 'msg_3',
          person: 'Mariana Nova Conversa',
          personId: 'm_convert',
          type: 'mensagem',
          theme: 'Oração',
        },
      ],
      releases: [],
      sustainings: [],
      ordinations: [],
      welcomes: [],
      createdAt: '2026-11-15T12:00:00Z',
      updatedAt: '2026-11-15T12:00:00Z',
    },
  ];

  const participationAnalytics = calculateParticipationAnalytics(atas, members, null);
  const hymnsAnalytics = calculateHymnsAnalytics(atas, OFFICIAL_HYMNS);

  return { participationAnalytics, hymnsAnalytics };
}

test('buildSacramentalReportData: separa discursos e orações entre jovens, novos conversos e demais membros', () => {
  const { participationAnalytics, hymnsAnalytics } = createFixture();

  const data = buildSacramentalReportData({
    unitName: 'Ala Barreiro',
    periodLabel: 'Novembro de 2026',
    periodSlug: '2026-11',
    participationAnalytics,
    hymnsAnalytics,
    options: { scope: 'complete' },
  });

  // Discursos: Ana Jovem Conversa (Jovem + Novo Converso), Mariana (Novo Converso), Carlos (Demais)
  assert.equal(data.participation.speeches.totalCount, 3);
  assert.deepEqual(
    data.participation.speeches.youth.map((r) => r.person),
    ['Ana Jovem Conversa']
  );
  assert.deepEqual(
    data.participation.speeches.newConverts.map((r) => r.person),
    ['Mariana Nova Conversa', 'Ana Jovem Conversa']
  );
  assert.deepEqual(
    data.participation.speeches.otherMembers.map((r) => r.person),
    ['Carlos Adulto']
  );

  // Orações: Lucas (Jovem), Ana (Jovem + Novo Converso), Mariana (Novo Converso), Carlos (Demais)
  assert.equal(data.participation.prayers.totalCount, 4);
  assert.deepEqual(
    data.participation.prayers.youth.map((r) => r.person),
    ['Ana Jovem Conversa', 'Lucas Jovem']
  );
  assert.deepEqual(
    data.participation.prayers.newConverts.map((r) => r.person),
    ['Ana Jovem Conversa', 'Mariana Nova Conversa']
  );
  assert.deepEqual(
    data.participation.prayers.otherMembers.map((r) => r.person),
    ['Carlos Adulto']
  );
});

test('buildSacramentalReportData: agrega hinos mais cantados e separa pelas 4 categorias litúrgicas', () => {
  const { participationAnalytics, hymnsAnalytics } = createFixture();

  const data = buildSacramentalReportData({
    unitName: 'Ala Barreiro',
    periodLabel: 'Novembro de 2026',
    periodSlug: '2026-11',
    participationAnalytics,
    hymnsAnalytics,
    options: { scope: 'hymns' },
  });

  // Hinos 1, 2 e 188 foram cantados 2x cada; 193 foi cantado 1x
  assert.equal(data.hymns.totalExecutions, 7);
  assert.equal(data.hymns.uniqueHymnsCount, 4);
  assert.equal(data.hymns.ranking[0].count, 2);

  assert.deepEqual(
    data.hymns.byCategory.map((c) => c.slot),
    ['Sacramento', 'Abertura', 'Intermediário', 'Encerramento']
  );

  const sacramentGroup = data.hymns.byCategory.find((c) => c.slot === 'Sacramento');
  assert.equal(sacramentGroup?.totalExecutions, 2);
  assert.equal(sacramentGroup?.uniqueHymns, 1);
  assert.equal(sacramentGroup?.items[0].numberLabel, 'Nº 188');

  const intermediateGroup = data.hymns.byCategory.find((c) => c.slot === 'Intermediário');
  assert.equal(intermediateGroup?.totalExecutions, 1);
  assert.equal(intermediateGroup?.items[0].numberLabel, 'Nº 193');
});

test('generateSacramentalIndicatorsPdfBlob: gera PDF válido para participação, hinos e completo', async () => {
  const { participationAnalytics, hymnsAnalytics } = createFixture();
  const { generateSacramentalIndicatorsPdfBlob } = await import('../pdf');

  for (const scope of ['participation', 'hymns', 'complete'] as const) {
    const reportData = buildSacramentalReportData({
      unitName: 'Ala Barreiro',
      periodLabel: 'Novembro de 2026',
      periodSlug: '2026-11',
      participationAnalytics,
      hymnsAnalytics,
      options: { scope },
    });

    const blob = await generateSacramentalIndicatorsPdfBlob(reportData);
    assert.ok(blob.size > 1000, `PDF ${scope} deve possuir tamanho > 1000 bytes`);
    const header = Buffer.from(await blob.arrayBuffer()).subarray(0, 5).toString('ascii');
    assert.equal(header, '%PDF-', `PDF ${scope} deve iniciar com assinatura %PDF-`);
  }
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStakeAnalytics } from '@/lib/analytics/stake-metrics';
import { getStakeReportData } from '@/lib/export/reports/stake-report';
import { generateStakeReportPdfBlob } from '@/lib/export/pdf';
import { buildStakeReportExcelWorkbook } from '@/lib/export/excel';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  StakeCalling,
  Unit,
  UnitCalling,
  UnitFamily,
  UnitGroup,
} from '@/lib/types';

describe('Exportações Analíticas da Base Estaca (PDF & Excel)', () => {
  const stakeId = 'stake-test-1';
  const stakeName = 'Estaca Contagem';

  const units: Unit[] = [
    { id: 'u-eld', stakeId, name: 'Ala Eldorado', active: true },
    { id: 'u-bar', stakeId, name: 'Ala Barreiro', active: true },
    { id: 'u-cnt', stakeId, name: 'Ala Contagem Centro', active: true },
  ];

  const groupsByUnit: Record<string, UnitGroup[]> = {
    'u-bar': [
      {
        id: 'grp-olhos',
        name: 'Grupo Olhos d Agua',
        responsibleUnitId: 'u-bar',
        dayOfWeek: 'Domingo',
        time: '09:00',
        location: 'Salão Comunitário',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  };

  const makeMember = (
    id: string,
    unitId: string,
    fullName: string,
    org: Member['attendanceGroup'],
    extra: Partial<Member> = {}
  ): Member => ({
    id,
    unitId,
    fullName,
    gender: org === 'Sociedade de Socorro' || org === 'Moças' ? 'F' : 'M',
    birthYear: 1992,
    attendanceGroup: org,
    participatesInAttendance: true,
    isFriendOfChurch: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...extra,
  });

  const members: Member[] = [
    makeMember('m-b1', 'u-bar', 'Marcos Nominativo', 'Quórum de élderes', {
      baptismDate: '2026-07-10',
      hasAaronicPriesthood: true,
      aaronicPriesthoodDate: '2026-08-01',
    }),
    makeMember('m-b2', 'u-bar', 'Helena Nominativa', 'Sociedade de Socorro'),
    makeMember('m-c1', 'u-cnt', 'Daniel Nominativo', 'Quórum de élderes', {
      baptismDate: '2026-08-18',
      hasAaronicPriesthood: false,
    }),
    makeMember('m-e1', 'u-eld', 'Sofia Nominativa', 'Moças'),
  ];

  const sundays = ['2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25'];

  const sessionsByUnit: Record<string, AttendanceSession[]> = {
    'u-bar': sundays.map((d, i) => ({
      id: `sb-${i}`,
      unitId: 'u-bar',
      sessionDate: d,
      status: 'completed',
      visitorsCount: 2,
      onlineCount: 1,
      rosterSnapshot: ['m-b1', 'm-b2'],
      createdAt: `${d}T12:00:00.000Z`,
      updatedAt: `${d}T12:00:00.000Z`,
    })),
    'u-cnt': sundays.map((d, i) => ({
      id: `sc-${i}`,
      unitId: 'u-cnt',
      sessionDate: d,
      status: 'completed',
      visitorsCount: 1,
      onlineCount: 0,
      rosterSnapshot: ['m-c1'],
      createdAt: `${d}T12:00:00.000Z`,
      updatedAt: `${d}T12:00:00.000Z`,
    })),
    'u-eld': sundays.map((d, i) => ({
      id: `se-${i}`,
      unitId: 'u-eld',
      sessionDate: d,
      status: i === 3 ? 'not_recorded' : 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      rosterSnapshot: ['m-e1'],
      createdAt: `${d}T12:00:00.000Z`,
      updatedAt: `${d}T12:00:00.000Z`,
    })),
  };

  const records: AttendanceRecord[] = [
    ...sessionsByUnit['u-bar'].flatMap((s) => [
      { id: `${s.id}-1`, sessionId: s.id, memberId: 'm-b1', memberNameSnapshot: 'Marcos Nominativo', present: true },
      { id: `${s.id}-2`, sessionId: s.id, memberId: 'm-b2', memberNameSnapshot: 'Helena Nominativa', present: true },
    ]),
    ...sessionsByUnit['u-cnt'].map((s) => ({
      id: `${s.id}-1`,
      sessionId: s.id,
      memberId: 'm-c1',
      memberNameSnapshot: 'Daniel Nominativo',
      present: true,
    })),
    ...sessionsByUnit['u-eld'].slice(0, 3).map((s) => ({
      id: `${s.id}-1`,
      sessionId: s.id,
      memberId: 'm-e1',
      memberNameSnapshot: 'Sofia Nominativa',
      present: true,
    })),
  ];

  const familiesByUnit: Record<string, UnitFamily[]> = {
    'u-bar': [
      {
        id: 'fam-bar-1',
        unitId: 'u-bar',
        name: 'Família Barreiro',
        leaderMemberId: 'm-b1',
        members: [
          { memberId: 'm-b1', role: 'pai' },
          { memberId: 'm-b2', role: 'mae' },
        ],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    'u-cnt': [],
    'u-eld': [],
  };

  const unitCallingsByUnit: Record<string, UnitCalling[]> = {
    'u-bar': [
      {
        id: 'cal-1',
        unitId: 'u-bar',
        organization: 'Bispado',
        title: 'Bispo',
        memberId: 'm-b1',
        memberName: 'Marcos Nominativo',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'cal-2',
        unitId: 'u-bar',
        organization: 'Sociedade de Socorro',
        title: 'Secretária',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    'u-cnt': [],
    'u-eld': [],
  };

  const stakeCallings: StakeCalling[] = [
    {
      id: 'st-cal-1',
      stakeId,
      organizationId: 'sumo_conselho',
      memberId: 'm-b1',
      title: 'Sumo Conselheiro',
      status: 'active',
      createdAt: '2026-01-01',
    },
  ];

  const analytics = computeStakeAnalytics(
    {
      stakeId,
      units,
      members,
      groupsByUnit,
      sessionsByUnit,
      getRecordsForSession: (sid) => records.filter((r) => r.sessionId === sid),
      familiesByUnit,
      unitCallingsByUnit,
      stakeCallings,
    },
    { year: 2026, periodType: 'month', quarter: 4, month: 9 }
  );

  it('1. getStakeReportData ordena unidades alfabeticamente, aplica allowedUnitIds e não vaza nomes individuais', () => {
    const full = getStakeReportData(stakeName, 'Outubro de 2026', analytics);
    assert.deepEqual(
      full.unitParticipation.map((u) => u.unitName),
      ['Ala Barreiro', 'Ala Contagem Centro', 'Ala Eldorado']
    );
    assert.equal(full.isRestrictedScope, false);
    assert.equal(full.callings.stakeActiveCallingsCount, 1);

    // Garante foco analítico sem nomes individuais de membros
    const serialized = JSON.stringify(full);
    assert.ok(!serialized.includes('Marcos Nominativo'));
    assert.ok(!serialized.includes('Helena Nominativa'));
    assert.ok(!serialized.includes('Daniel Nominativo'));

    // Escopo delegado (ex: Sumo Conselho restrito a Contagem Centro + Eldorado)
    const restricted = getStakeReportData(stakeName, 'Outubro de 2026', analytics, {
      allowedUnitIds: ['u-cnt', 'u-eld'],
    });
    assert.equal(restricted.isRestrictedScope, true);
    assert.equal(restricted.visibleUnitsCount, 2);
    assert.deepEqual(
      restricted.unitParticipation.map((u) => u.unitName),
      ['Ala Contagem Centro', 'Ala Eldorado']
    );
    assert.ok(
      restricted.organizations.flatByUnit.every((r) => r.unitId !== 'u-bar'),
      'Organizações por unidade devem respeitar escopo restrito'
    );
  });

  it('2. generateStakeReportPdfBlob gera PDFs válidos (analítico, compacto, anual 52 semanas e período vazio)', async () => {
    const analytical = getStakeReportData(stakeName, 'Outubro de 2026', analytics, {
      mode: 'analytical',
    });
    const compact = getStakeReportData(stakeName, 'Outubro de 2026', analytics, {
      mode: 'compact',
    });

    const [blobAnalytic, blobCompact] = await Promise.all([
      generateStakeReportPdfBlob(analytical),
      generateStakeReportPdfBlob(compact),
    ]);
    assert.ok(blobAnalytic.size > 1500);
    assert.ok(blobCompact.size > 1000);

    // Cenário anual (52 semanas -> gráfico SVG linha/área)
    const evolution52 = Array.from({ length: 52 }, (_, i) => ({
      date: `${String((i % 28) + 1).padStart(2, '0')}/${String((i % 12) + 1).padStart(2, '0')}`,
      dateIso: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      members: 220 + (i % 35),
      visitors: 12,
      online: 8 + (i % 6),
      total: 240 + (i % 40),
      completedUnitsCount: 3,
      expectedUnitsCount: 3,
      isIncomplete: false,
    }));
    const annualBlob = await generateStakeReportPdfBlob({
      ...analytical,
      evolution: evolution52,
    });
    assert.ok(annualBlob.size > 1500);

    // Cenário período vazio (0 reuniões, 0 batismos)
    const emptyAnalytics = computeStakeAnalytics(
      {
        stakeId,
        units,
        members,
        groupsByUnit: {},
        sessionsByUnit: {},
        getRecordsForSession: () => [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
        stakeCallings: [],
      },
      { year: 2026, periodType: 'month', quarter: 4, month: 9 }
    );
    const emptyData = getStakeReportData(stakeName, 'Outubro de 2026', emptyAnalytics);
    const emptyBlob = await generateStakeReportPdfBlob(emptyData);
    assert.ok(emptyBlob.size > 1000);
  });

  it('3. buildStakeReportExcelWorkbook gera todas as 9 abas, azul Estaca FF004F92, SUBTOTAL, Date e proteção Formula Injection', async () => {
    const formulaUnitAnalytics = computeStakeAnalytics(
      {
        stakeId,
        units: [{ id: 'u-inj', stakeId, name: '=Ala Formula', active: true }, ...units],
        members,
        groupsByUnit,
        sessionsByUnit,
        getRecordsForSession: (sid) => records.filter((r) => r.sessionId === sid),
        familiesByUnit,
        unitCallingsByUnit,
        stakeCallings,
      },
      { year: 2026, periodType: 'month', quarter: 4, month: 9 }
    );

    const data = getStakeReportData('+Estaca Teste', 'Outubro de 2026', formulaUnitAnalytics);
    const wb = await buildStakeReportExcelWorkbook(data);

    assert.equal(wb.calcProperties?.fullCalcOnLoad, true);

    const expectedSheets = [
      'Resumo Executivo',
      'Visão por Unidade',
      'Evolução Dominical',
      'Retenção por Unidade',
      'Coortes de Batismo',
      'Organizações por Unidade',
      'Grupos Familiares',
      'Chamados',
      'Constância e Qualidade',
    ];
    for (const sheetName of expectedSheets) {
      assert.ok(wb.getWorksheet(sheetName), `Aba "${sheetName}" deve existir no Excel da Estaca`);
    }

    // Valida cor azul Estaca no cabeçalho de Visão por Unidade e sanitização Formula Injection
    const wsUnid = wb.getWorksheet('Visão por Unidade')!;
    const headerFill = wsUnid.getRow(1).getCell(1).fill as { fgColor?: { argb?: string } };
    assert.equal(headerFill?.fgColor?.argb, 'FF004F92');

    let foundSanitizedUnit = false;
    let foundSubtotal = false;
    wsUnid.eachRow((row) => {
      const c1 = String(row.getCell(1).value || '');
      if (c1 === "'=Ala Formula") foundSanitizedUnit = true;
      if (c1.startsWith('Totais / Médias')) {
        const avgFormula = (row.getCell(5).value as { formula?: string } | null)?.formula || '';
        foundSubtotal = avgFormula.startsWith('SUBTOTAL(109,');
      }
    });
    assert.ok(foundSanitizedUnit, 'Nome de unidade iniciado em = deve ser sanitizado');
    assert.ok(foundSubtotal, 'Rodapé de Visão por Unidade deve usar SUBTOTAL');

    // Valida AutoFilter restrito e datas Date em Evolução Dominical
    const wsEvol = wb.getWorksheet('Evolução Dominical')!;
    assert.ok(wsEvol.getRow(2).getCell(1).value instanceof Date, 'Data na Evolução Dominical deve ser Date');
    assert.ok(
      typeof wsEvol.autoFilter === 'object' &&
        wsEvol.autoFilter !== null &&
        typeof wsEvol.autoFilter.to === 'object' &&
        wsEvol.autoFilter.to.row === data.evolution.length + 1
    );
  });
});

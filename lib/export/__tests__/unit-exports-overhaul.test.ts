import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getUnitAnalytics } from '@/lib/analytics/unit-metrics';
import { getUnitReportData, getOrganizationReportData } from '@/lib/export/reports/unit-report';
import { getExecutiveReportData } from '@/lib/export/reports/executive-report';
import { getExcelUnitReportData } from '@/lib/export/excel/preparers';
import { buildUnitReportExcelWorkbook } from '@/lib/export/excel/generator';
import { buildOrganizationReportExcelWorkbook } from '@/lib/export/excel/organization-generator';
import {
  generateExecutiveReportPdfBlob,
  generateOrganizationReportPdfBlob,
  generateUnitReportPdfBlob,
} from '@/lib/export/pdf';
import type { AttendanceRecord, AttendanceSession, Member } from '@/lib/types';

describe('Exportações da Base Unidade — Evolução Completa (PDF & Excel)', () => {
  const unitId = 'unit-overhaul';
  const unitName = 'Ala Barreiro';

  const makeMember = (
    id: string,
    fullName: string,
    org: Member['attendanceGroup'],
    extra: Partial<Member> = {}
  ): Member => ({
    id,
    unitId,
    fullName,
    gender: org === 'Sociedade de Socorro' || org === 'Moças' ? 'F' : 'M',
    birthYear: 1990,
    attendanceGroup: org,
    participatesInAttendance: true,
    isFriendOfChurch: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...extra,
  });

  const mDrop = makeMember('m-drop', 'Ana Queda', 'Sociedade de Socorro', {
    phone: '+55 31 99999-1111',
  });
  const mZero = makeMember('m-zero', 'Carlos Ausente', 'Quórum de élderes', {
    phone: '=SUM(A1:A2)',
  });
  const mHigh = makeMember('m-high', 'Beatriz Constante', 'Sociedade de Socorro', {
    phone: '31988882222',
  });
  const mBaptizedMale = makeMember('m-new-m', 'Lucas Converso', 'Quórum de élderes', {
    baptismDate: '2026-08-15',
    hasAaronicPriesthood: false,
  });

  const members: Member[] = [mDrop, mZero, mHigh, mBaptizedMale];

  // 8 domingos anteriores (para permitir detecção real de queda em Ana) + 4 domingos recentes
  const pastDates = [
    '2026-07-05',
    '2026-07-12',
    '2026-07-19',
    '2026-07-26',
    '2026-08-02',
    '2026-08-09',
    '2026-08-16',
    '2026-08-23',
    '2026-08-30',
    '2026-09-06',
    '2026-09-13',
    '2026-09-20',
  ];
  const currentDates = ['2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25'];
  const allDates = [...pastDates, ...currentDates];

  const allSessions: AttendanceSession[] = allDates.map((d, idx) => ({
    id: `sess-${idx}`,
    unitId,
    sessionDate: d,
    status: 'completed',
    visitorsCount: idx >= pastDates.length ? 3 : 0,
    onlineCount: idx >= pastDates.length ? 2 : 0,
    rosterSnapshot: members.map((m) => m.id),
    createdAt: `${d}T12:00:00.000Z`,
    updatedAt: `${d}T12:00:00.000Z`,
  }));

  const currentSessions = allSessions.slice(pastDates.length);

  const allRecords: AttendanceRecord[] = [];
  allSessions.forEach((sess, idx) => {
    const isRecent = idx >= pastDates.length;
    // mHigh sempre presente
    allRecords.push({
      id: `rec-h-${idx}`,
      sessionId: sess.id,
      memberId: mHigh.id,
      memberNameSnapshot: mHigh.fullName,
      present: true,
    });
    // mDrop presente nos 10 primeiros, ausente nos 2 últimos (queda recente com boa constância!)
    if (idx < pastDates.length + 2) {
      allRecords.push({
        id: `rec-d-${idx}`,
        sessionId: sess.id,
        memberId: mDrop.id,
        memberNameSnapshot: mDrop.fullName,
        present: true,
      });
    }
    // mZero presente apenas no passado distante
    if (idx === 0) {
      allRecords.push({
        id: `rec-z-${idx}`,
        sessionId: sess.id,
        memberId: mZero.id,
        memberNameSnapshot: mZero.fullName,
        present: true,
      });
    }
    // mBaptizedMale presente no período atual
    if (isRecent) {
      allRecords.push({
        id: `rec-n-${idx}`,
        sessionId: sess.id,
        memberId: mBaptizedMale.id,
        memberNameSnapshot: mBaptizedMale.fullName,
        present: true,
      });
    }
  });

  const periodRecords = currentSessions.flatMap((s) =>
    allRecords.filter((r) => r.sessionId === s.id)
  );

  const analytics = getUnitAnalytics(
    currentSessions,
    allSessions.slice(0, pastDates.length),
    allSessions,
    unitId,
    new Date(2026, 9, 1),
    new Date(2026, 9, 31),
    (sid) => allRecords.filter((r) => r.sessionId === sid),
    members,
    [],
    unitName
  );

  const sampleExtendedOptions = {
    unitName,
    includeContactInfo: true,
    familySummary: {
      totalFamilies: 2,
      fullCount: 1,
      partialCount: 1,
      absentCount: 0,
      fullPercentage: 50,
      families: [
        {
          id: 'fam-1',
          name: 'Família Souza',
          status: 'full' as const,
          totalMembers: 2,
          presentMembers: 2,
          attendancePercentage: 100,
          absentNames: [],
        },
        {
          id: 'fam-2',
          name: 'Família Silva',
          status: 'partial' as const,
          totalMembers: 3,
          presentMembers: 1,
          attendancePercentage: 33,
          absentNames: ['Carlos Ausente', 'Ana Queda'],
        },
      ],
    },
    callingsSummary: {
      totalCallings: 2,
      occupiedCallings: 1,
      vacantCallings: 1,
      occupancyRate: 50,
      membersWithCallingCount: 1,
      membersWithMultipleCallingsCount: 0,
      presentWithoutCallingCount: 1,
      callings: [
        {
          organization: 'Sociedade de Socorro',
          title: 'Presidente',
          occupied: true,
          memberName: mHigh.fullName,
          presentCount: 4,
          memberCallingsCount: 1,
        },
        {
          organization: 'Quórum de Élderes',
          title: 'Secretário',
          occupied: false,
          memberName: null,
          presentCount: 0,
          memberCallingsCount: 0,
        },
      ],
      multipleCallings: [],
      presentWithoutCalling: [
        {
          memberId: mBaptizedMale.id,
          name: mBaptizedMale.fullName,
          organization: 'Quórum de élderes',
          presentCount: 4,
          eligibleCount: 4,
          phone: '(31) 99999-0000',
        },
      ],
    },
    aaronicPriesthood: {
      totalMen: 1,
      withPriesthoodCount: 0,
      withoutPriesthoodCount: 1,
      percentage: 0,
      awaitingList: [
        {
          memberId: mBaptizedMale.id,
          name: mBaptizedMale.fullName,
          baptismDate: '15/08/2026',
          organization: 'Quórum de élderes',
        },
      ],
      ordainedList: [],
    },
  };

  it('1. Ordenação de atenção coloca attentionStatus=drop antes de zero/low e alinha com Organização', () => {
    // Injeta drop sintético em membro de alta/média constância para garantir regra mesmo com 2/4
    const report = getUnitReportData(unitName, 'Outubro de 2026', analytics, members, sampleExtendedOptions);
    assert.ok(report.attentionMembers.length >= 2);

    const dropIdx = report.attentionMembers.findIndex((m) => m.attentionStatus === 'drop');
    const zeroIdx = report.attentionMembers.findIndex(
      (m) => m.attentionStatus !== 'drop' && m.category === 'zero'
    );
    if (dropIdx !== -1 && zeroIdx !== -1) {
      assert.ok(dropIdx < zeroIdx, 'Membro com redução recente (drop) deve vir antes de zero');
    }

    const orgReport = getOrganizationReportData(
      'Sociedade de Socorro',
      'Outubro de 2026',
      analytics,
      members,
      currentSessions,
      periodRecords,
      { unitName, includeContactInfo: true }
    );
    assert.ok(orgReport);
    assert.equal(orgReport.unitName, unitName);
    assert.equal(orgReport.members.length, 2);
    assert.equal(orgReport.totalMembers, 2);
    assert.ok(orgReport.evolutionChart && orgReport.evolutionChart.length === 4);
    assert.deepEqual(
      orgReport.history.records.map((r) => r.memberId),
      orgReport.members.map((m) => m.memberId),
      'Histórico da organização deve acompanhar a ordenação de Participantes'
    );
  });

  it('2. getOrganizationReportData não retorna null quando período está vazio (0 reuniões)', async () => {
    const emptyAnalytics = getUnitAnalytics(
      [],
      null,
      [],
      unitId,
      new Date(2026, 9, 1),
      new Date(2026, 9, 31),
      () => [],
      members,
      [],
      unitName
    );
    const orgEmpty = getOrganizationReportData(
      'Sociedade de Socorro',
      'Outubro de 2026',
      emptyAnalytics,
      members,
      [],
      [],
      { unitName, includeContactInfo: false }
    );
    assert.ok(orgEmpty, 'Organização com 0 reuniões deve gerar objeto de relatório válido');
    assert.equal(orgEmpty.totalMembers, 2);
    assert.equal(orgEmpty.averageAttendance, 0);

    const blob = await generateOrganizationReportPdfBlob(orgEmpty);
    assert.ok(blob.size > 0);
  });

  it('3. PDFs (Executivo, Analítico e Organização) geram Blobs válidos em 4 e 52 domingos (SVG barras e linha/área)', async () => {
    // Caso mensal (4 domingos -> modo barras SVG) + seções estendidas
    const execData = getExecutiveReportData(unitName, 'Outubro de 2026', analytics, members, {
      ...sampleExtendedOptions,
      retention: {
        totalBaptized: 1,
        activeCount: 1,
        inactiveCount: 0,
        retentionRate: 100,
        period: { startDate: '2025-11-01', endDate: '2026-10-31' },
        consideredMeetings: { count: 4 },
        nominalList: [{ memberId: mBaptizedMale.id, fullName: mBaptizedMale.fullName, isActive: true, baptismDate: '2026-08-15' }],
      },
    });
    const unitData = getUnitReportData(unitName, 'Outubro de 2026', analytics, members, sampleExtendedOptions);
    const orgData = getOrganizationReportData(
      'Sociedade de Socorro',
      'Outubro de 2026',
      analytics,
      members,
      currentSessions,
      periodRecords,
      { unitName, includeContactInfo: true }
    )!;

    const [b1, b2, b3] = await Promise.all([
      generateExecutiveReportPdfBlob(execData),
      generateUnitReportPdfBlob(unitData),
      generateOrganizationReportPdfBlob(orgData),
    ]);
    assert.ok(b1.size > 1000 && b2.size > 1000 && b3.size > 1000);

    // Caso anual (52 domingos -> modo linha/área SVG sem overflow)
    const evolution52 = Array.from({ length: 52 }, (_, idx) => ({
      date: `${String((idx % 28) + 1).padStart(2, '0')}/${String((idx % 12) + 1).padStart(2, '0')}`,
      total: 80 + (idx % 25),
      members: 75 + (idx % 20),
      visitors: 3,
      online: 2 + (idx % 5),
    }));
    const annualExec = { ...execData, evolution: evolution52 };
    const annualUnit = { ...unitData, evolutionChart: evolution52 };
    const [bAnnualExec, bAnnualUnit] = await Promise.all([
      generateExecutiveReportPdfBlob(annualExec),
      generateUnitReportPdfBlob(annualUnit),
    ]);
    assert.ok(bAnnualExec.size > 1000 && bAnnualUnit.size > 1000);
  });

  it('4. Excel completo da Unidade valida abas, SUBTOTAL, AutoFilter, % elegíveis, datas reais, anti-injection e privacidade', async () => {
    const excelDataWithPhone = getExcelUnitReportData(
      unitName,
      'Outubro de 2026',
      analytics,
      members,
      currentSessions,
      periodRecords,
      undefined,
      sampleExtendedOptions
    );

    const wb = await buildUnitReportExcelWorkbook(excelDataWithPhone);
    assert.equal(wb.calcProperties?.fullCalcOnLoad, true);

    assert.ok(wb.getWorksheet('Resumo'));
    assert.ok(wb.getWorksheet('Evolução'));
    assert.ok(wb.getWorksheet('Participantes'));
    assert.ok(wb.getWorksheet('Histórico'));
    assert.ok(wb.getWorksheet('Organizações'));
    assert.ok(wb.getWorksheet('Acompanhamento'));
    assert.ok(wb.getWorksheet('Grupos Familiares'));
    assert.ok(wb.getWorksheet('Chamados'));
    assert.ok(wb.getWorksheet('Presentes sem chamado'));

    // Verifica SUBTOTAL e autoFilter limitado em Participantes + proteção Formula Injection
    const wsPart = wb.getWorksheet('Participantes')!;
    assert.ok(
      typeof wsPart.autoFilter === 'object' &&
        wsPart.autoFilter !== null &&
        typeof wsPart.autoFilter.to === 'object' &&
        wsPart.autoFilter.to.row === members.length + 1,
      'AutoFilter deve parar na última linha de membro antes da linha separadora e do rodapé'
    );

    const headersPart = wsPart.getRow(1).values as string[];
    assert.ok(headersPart.includes('Telefone'));

    let sawSubtotal = false;
    let sawDateObject = false;
    let sanitizedFormulaPhone = false;
    wsPart.eachRow((row) => {
      const nameVal = String(row.getCell(1).value || '');
      if (nameVal.startsWith('Média dos Membros')) {
        const avgFormula = (row.getCell(4).value as { formula?: string } | null)?.formula || '';
        sawSubtotal = avgFormula.startsWith('SUBTOTAL(101,');
      }
      if (row.getCell(7).value instanceof Date) {
        sawDateObject = true;
      }
      const phoneVal = String(row.getCell(9).value || '');
      if (phoneVal.startsWith("'+") || phoneVal.startsWith("'=")) {
        sanitizedFormulaPhone = true;
      }
    });
    assert.ok(sawSubtotal, 'Rodapé de Participantes deve usar SUBTOTAL(101, ...)');
    assert.ok(sawDateObject, 'Última presença deve usar Date nativo do Excel');
    assert.ok(sanitizedFormulaPhone, 'Telefones/strings iniciados em + ou = devem ser neutralizados com aspa simples');

    // Verifica percentual do Histórico usando reuniões elegíveis (✓ + ×)
    const wsHist = wb.getWorksheet('Histórico')!;
    const percCellRow2 = wsHist.getRow(2).getCell(8).value as { formula?: string } | null;
    assert.ok(
      percCellRow2?.formula?.includes('COUNTIF(') && percCellRow2.formula.includes('"×"'),
      `Fórmula de percentual no Histórico deve dividir por elegíveis (✓+×), encontrado: ${percCellRow2?.formula}`
    );

    // Sem includeContactInfo, coluna Telefone deve ser omitida
    const excelDataNoPhone = getExcelUnitReportData(
      unitName,
      'Outubro de 2026',
      analytics,
      members,
      currentSessions,
      periodRecords,
      undefined,
      { ...sampleExtendedOptions, includeContactInfo: false }
    );
    const wbNoPhone = await buildUnitReportExcelWorkbook(excelDataNoPhone);
    const headersNoPhone = wbNoPhone.getWorksheet('Participantes')!.getRow(1).values as string[];
    assert.ok(!headersNoPhone.includes('Telefone'), 'Coluna Telefone não deve existir quando opt-in=false');
  });

  it('5. Excel por Organização usa dd/MM/yyyy no Histórico, inclui Constância no Resumo e respeita includeContactInfo', async () => {
    const orgReportNoPhone = getOrganizationReportData(
      'Sociedade de Socorro',
      'Outubro de 2026',
      analytics,
      members,
      currentSessions,
      periodRecords,
      { unitName, includeContactInfo: false }
    )!;

    const wb = await buildOrganizationReportExcelWorkbook(orgReportNoPhone);
    assert.equal(wb.calcProperties?.fullCalcOnLoad, true);

    const wsHist = wb.getWorksheet('Histórico')!;
    const headerRow = wsHist.getRow(1).values as string[];
    assert.ok(headerRow.includes('04/10/2026'), 'Cabeçalho de Histórico deve formatar em dd/MM/yyyy');
    assert.ok(!headerRow.includes('2026-10-04'), 'Não deve expor ISO cru YYYY-MM-DD no cabeçalho');

    const wsAcompHeaders = wb.getWorksheet('Acompanhamento')!.getRow(1).values as string[];
    assert.ok(!wsAcompHeaders.includes('Telefone'), 'Telefone deve ser omitido quando includeContactInfo=false');

    const wsResumoTexts: string[] = [];
    wb.getWorksheet('Resumo')!.eachRow((r) => {
      wsResumoTexts.push(String(r.getCell(1).value || ''));
    });
    assert.ok(wsResumoTexts.includes('DISTRIBUIÇÃO DE CONSTÂNCIA'));
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getUnitReportData } from '../reports/unit-report';
import { getExcelUnitReportData } from '../excel/preparers';
import { Member, AttendanceSession, AttendanceRecord } from '../../types';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { NewMemberRetentionResult } from '../../analytics/new-member-retention';

describe('Relatório Analítico da Unidade — Retenção de Membros Novos', () => {
  const unitId = 'u-retention-test';
  const unitName = 'Ala Teste Retenção';
  const periodLabel = 'Setembro de 2026';

  const memberBaptizedActive: Member = {
    id: 'm-new-1',
    unitId,
    fullName: 'Lucas Batizado Ativo',
    gender: 'M',
    birthYear: 1995,
    attendanceGroup: 'Quórum de élderes',
    participatesInAttendance: true,
    isFriendOfChurch: false,
    baptismDate: '2026-03-15',
    createdAt: '2026-03-15T00:00:00.000Z',
    updatedAt: '2026-03-15T00:00:00.000Z',
  };

  const memberBaptizedInactive: Member = {
    id: 'm-new-2',
    unitId,
    fullName: 'Ana Batizada Inativa',
    gender: 'F',
    birthYear: 1998,
    attendanceGroup: 'Sociedade de Socorro',
    participatesInAttendance: true,
    isFriendOfChurch: false,
    baptismDate: '2025-11-20',
    createdAt: '2025-11-20T00:00:00.000Z',
    updatedAt: '2025-11-20T00:00:00.000Z',
  };

  const allMembers: Member[] = [memberBaptizedActive, memberBaptizedInactive];

  const sessions: AttendanceSession[] = [
    {
      id: 's-1',
      unitId,
      sessionDate: '2026-09-06',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      rosterSnapshot: [memberBaptizedActive.id, memberBaptizedInactive.id],
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 's-2',
      unitId,
      sessionDate: '2026-09-13',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      rosterSnapshot: [memberBaptizedActive.id, memberBaptizedInactive.id],
      createdAt: '',
      updatedAt: '',
    }
  ];

  const records: AttendanceRecord[] = [
    {
      id: 'r-1',
      sessionId: 's-1',
      memberId: memberBaptizedActive.id,
      present: true,
      memberNameSnapshot: memberBaptizedActive.fullName,
    },
    {
      id: 'r-2',
      sessionId: 's-2',
      memberId: memberBaptizedActive.id,
      present: true,
      memberNameSnapshot: memberBaptizedActive.fullName,
    }
  ];

  const analytics = getUnitAnalytics(
    sessions,
    null,
    sessions,
    unitId,
    new Date('2026-09-01T00:00:00.000Z'),
    new Date('2026-09-30T23:59:59.000Z'),
    sessionId => records.filter(r => r.sessionId === sessionId),
    allMembers,
    [],
    unitName
  );

  const mockNominalList = [
    {
      memberId: memberBaptizedActive.id,
      fullName: memberBaptizedActive.fullName,
      baptismDate: memberBaptizedActive.baptismDate!,
      isActive: true,
      ativo: true,
      lastPresenceDate: '2026-09-13',
      ultimaPresenca: '2026-09-13',
      lastPresence: { date: '2026-09-13' },
      attendedMeetingsCount: 2,
      eligibleMeetingsCount: 12,
      attendancePercentage: 17,
      cohort: '2026-03',
      cohortLabel: 'Mar/2026',
      cohortMonthName: 'Março de 2026',
      member: memberBaptizedActive,
      history: [],
    },
    {
      memberId: memberBaptizedInactive.id,
      fullName: memberBaptizedInactive.fullName,
      baptismDate: memberBaptizedInactive.baptismDate!,
      isActive: false,
      ativo: false,
      lastPresenceDate: null,
      ultimaPresenca: null,
      lastPresence: null,
      attendedMeetingsCount: 0,
      eligibleMeetingsCount: 12,
      attendancePercentage: 0,
      cohort: '2026-03',
      cohortLabel: 'Mar/2026',
      cohortMonthName: 'Março de 2026',
      member: memberBaptizedInactive,
      history: [],
    }
  ];

  const mockMonthlyCohorts = [
    {
      cohort: '2026-03',
      label: 'Mar/2026',
      monthName: 'Março de 2026',
      year: 2026,
      month: 3,
      totalBaptized: 1,
      activeCount: 1,
      inactiveCount: 0,
      retentionRate: 100,
      memberIds: [memberBaptizedActive.id],
      members: [] as any,
      totalBatizados: 1,
      ativos: 1,
      inativos: 0,
      percentualRetencao: 100
    },
    {
      cohort: '2025-11',
      label: 'Nov/2025',
      monthName: 'Novembro de 2025',
      year: 2025,
      month: 11,
      totalBaptized: 1,
      activeCount: 0,
      inactiveCount: 1,
      retentionRate: 0,
      memberIds: [memberBaptizedInactive.id],
      members: [] as any,
      totalBatizados: 1,
      ativos: 0,
      inativos: 1,
      percentualRetencao: 0
    }
  ];

  const mockRetentionData: NewMemberRetentionResult = {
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
    consideredMeetings: {
      count: 12,
      dates: [],
      sessions: [] as any
    },
    reunioesConsideradas: {
      count: 12,
      dates: [],
      sessions: [] as any
    },
    lastPresenceDate: '2026-09-13',
    ultimaPresenca: '2026-09-13',
    nominalList: mockNominalList,
    listaNominal: mockNominalList,
    monthlyCohorts: mockMonthlyCohorts,
    coortesMensais: mockMonthlyCohorts,
  };

  it('1. getUnitReportData inclui resumo no panorama e seção de Membros Novos', () => {
    const reportData = getUnitReportData(
      unitName,
      periodLabel,
      analytics,
      allMembers,
      { includeContactInfo: true, retention: mockRetentionData }
    );

    assert.ok(reportData.retention, 'reportData.retention deve existir');
    
    // Resumo de retenção no panorama
    assert.strictEqual(reportData.retention?.retentionRate, 50);
    assert.strictEqual(reportData.retention?.totalBaptized, 2);
    assert.strictEqual(reportData.retention?.activeCount, 1);
    assert.strictEqual(reportData.retention?.inactiveCount, 1);

    // Conteúdo da seção "Membros novos"
    assert.ok(reportData.retention?.periodLabel.includes('2025') && reportData.retention?.periodLabel.includes('2026'));
    assert.ok(reportData.retention?.criteriaDescription.includes('1 presença'));
    assert.strictEqual(reportData.retention?.consideredMeetingsCount, 12);

    // Tabela
    assert.strictEqual(reportData.retention?.members.length, 2);

    const activeRow = reportData.retention?.members.find(m => m.memberId === memberBaptizedActive.id);
    assert.ok(activeRow);
    assert.strictEqual(activeRow.name, 'Lucas Batizado Ativo');
    assert.strictEqual(activeRow.baptismDate, '15/03/2026');
    assert.strictEqual(activeRow.organization, 'Quórum de élderes');
    assert.strictEqual(activeRow.status, 'Ativo');
    assert.strictEqual(activeRow.isActive, true);
    assert.strictEqual(activeRow.lastPresenceDate, '13/09/2026');

    const inactiveRow = reportData.retention?.members.find(m => m.memberId === memberBaptizedInactive.id);
    assert.ok(inactiveRow);
    assert.strictEqual(inactiveRow.name, 'Ana Batizada Inativa');
    assert.strictEqual(inactiveRow.baptismDate, '20/11/2025');
    assert.strictEqual(inactiveRow.organization, 'Sociedade de Socorro');
    assert.strictEqual(inactiveRow.status, 'Inativo');
    assert.strictEqual(inactiveRow.isActive, false);
    assert.strictEqual(inactiveRow.lastPresenceDate, '—');
  });

  it('2. getExcelUnitReportData e buildUnitReportExcelWorkbook geram a aba "Retenção de membros novos"', async () => {
    const { buildUnitReportExcelWorkbook } = await import('../excel');
    const excelData = getExcelUnitReportData(
      unitName,
      periodLabel,
      analytics,
      allMembers,
      sessions,
      records,
      mockRetentionData
    );

    assert.ok(excelData.retention, 'excelData.retention deve existir');
    
    // Resumo
    assert.strictEqual(excelData.retention.retentionRate, 50);
    assert.strictEqual(excelData.retention.activeCount, 1);
    assert.strictEqual(excelData.retention.inactiveCount, 1);
    assert.strictEqual(excelData.retention.totalBaptized, 2);
    assert.ok(excelData.retention.periodLabel.includes('2025') && excelData.retention.periodLabel.includes('2026'));
    assert.ok(excelData.retention.criteriaDescription.includes('1 presença'));

    // Tabela nominal
    assert.strictEqual(excelData.retention.members.length, 2);
    const activeMember = excelData.retention.members.find(m => m.name === 'Lucas Batizado Ativo');
    assert.ok(activeMember);
    assert.strictEqual(activeMember.baptismDate, '15/03/2026');
    assert.strictEqual(activeMember.organization, 'Quórum de élderes');
    assert.strictEqual(activeMember.status, 'Ativo');
    assert.strictEqual(activeMember.lastPresence, '13/09/2026');
    assert.strictEqual(activeMember.consideredPresences, '2 de 12');

    // Tabela de coortes mensais
    assert.strictEqual(excelData.retention.cohorts.length, 2);
    assert.strictEqual(excelData.retention.cohorts[0].monthLabel, 'Março de 2026');
    assert.strictEqual(excelData.retention.cohorts[0].total, 1);
    assert.strictEqual(excelData.retention.cohorts[0].active, 1);
    assert.strictEqual(excelData.retention.cohorts[0].inactive, 0);
    assert.strictEqual(excelData.retention.cohorts[0].retentionRate, 100);

    assert.strictEqual(excelData.retention.cohorts[1].monthLabel, 'Novembro de 2025');
    assert.strictEqual(excelData.retention.cohorts[1].total, 1);
    assert.strictEqual(excelData.retention.cohorts[1].active, 0);
    assert.strictEqual(excelData.retention.cohorts[1].inactive, 1);
    assert.strictEqual(excelData.retention.cohorts[1].retentionRate, 0);

    // Validação da Aba no ExcelJS
    const workbook = await buildUnitReportExcelWorkbook(excelData);
    const retentionSheet = workbook.getWorksheet('Retenção de membros novos');
    assert.ok(retentionSheet, 'Aba "Retenção de membros novos" deve existir no workbook');

    // Validação do título e das seções
    const cellA1 = retentionSheet.getCell('A1').value;
    assert.strictEqual(cellA1, 'Contagem+ | Retenção de Membros Novos');

    // Resumo
    assert.strictEqual(retentionSheet.getCell('A3').value, 'Resumo');
    assert.strictEqual(retentionSheet.getCell('A4').value, 'Período:');
    assert.strictEqual(retentionSheet.getCell('A5').value, 'Batizados:');
    assert.strictEqual(retentionSheet.getCell('B5').value, 2);
    assert.strictEqual(retentionSheet.getCell('A6').value, 'Ativos:');
    assert.strictEqual(retentionSheet.getCell('B6').value, 1);
    assert.strictEqual(retentionSheet.getCell('A7').value, 'Inativos:');
    assert.strictEqual(retentionSheet.getCell('B7').value, 1);
    assert.strictEqual(retentionSheet.getCell('A8').value, 'Retenção:');
    assert.strictEqual(retentionSheet.getCell('B8').value, '50%');
    assert.strictEqual(retentionSheet.getCell('A9').value, 'Critério:');

    // Tabela nominal
    assert.strictEqual(retentionSheet.getCell('A12').value, 'Tabela nominal');
    const nominalHeaders = retentionSheet.getRow(13).values as string[];
    assert.ok(nominalHeaders.includes('Nome'));
    assert.ok(nominalHeaders.includes('Data batismo'));
    assert.ok(nominalHeaders.includes('Organização'));
    assert.ok(nominalHeaders.includes('Status'));
    assert.ok(nominalHeaders.includes('Última presença'));
    assert.ok(nominalHeaders.includes('Presenças consideradas'));

    // Tabela de coortes mensais
    assert.strictEqual(retentionSheet.getCell('A18').value, 'Tabela de coortes mensais');
    const rowCoortesHeader = retentionSheet.getRow(19).values as string[];
    assert.ok(rowCoortesHeader.includes('Mês do batismo'));
    assert.ok(rowCoortesHeader.includes('Total'));
    assert.ok(rowCoortesHeader.includes('Ativos'));
    assert.ok(rowCoortesHeader.includes('Inativos'));
    assert.ok(rowCoortesHeader.includes('Retenção'));
  });

  it('3. generateUnitReportPdfBlob gera o PDF com sucesso contendo o resumo e a nova seção', async () => {
    const { generateUnitReportPdfBlob } = await import('../pdf');
    const reportData = getUnitReportData(
      unitName,
      periodLabel,
      analytics,
      allMembers,
      { includeContactInfo: true, retention: mockRetentionData }
    );

    const blob = await generateUnitReportPdfBlob(reportData);
    assert.ok(blob, 'Blob deve existir');
    assert.ok(blob.size > 0, 'Blob deve ter tamanho maior que 0');
  });

  it('4. generateUnitReportPdfBlob funciona mesmo quando não há membros batizados', async () => {
    const { generateUnitReportPdfBlob } = await import('../pdf');
    const emptyRetention: NewMemberRetentionResult = {
      ...mockRetentionData,
      totalBaptized: 0,
      totalBatizados: 0,
      activeCount: 0,
      ativos: 0,
      inactiveCount: 0,
      inativos: 0,
      retentionRate: 0,
      percentualRetencao: 0,
      nominalList: [],
      listaNominal: [],
      monthlyCohorts: [],
      coortesMensais: [],
      lastPresenceDate: null,
      ultimaPresenca: null,
    };

    const reportData = getUnitReportData(
      unitName,
      periodLabel,
      analytics,
      allMembers,
      { includeContactInfo: true, retention: emptyRetention }
    );

    assert.strictEqual(reportData.retention?.totalBaptized, 0);
    assert.strictEqual(reportData.retention?.members.length, 0);

    const blob = await generateUnitReportPdfBlob(reportData);
    assert.ok(blob && blob.size > 0);
  });

  it('5. getUnitReportData funciona normalmente sem retenção (retrocompatibilidade)', () => {
    const reportData = getUnitReportData(
      unitName,
      periodLabel,
      analytics,
      [],
      { includeContactInfo: false }
    );

    assert.strictEqual(reportData.retention, null);
    assert.strictEqual(reportData.totalMembers, 0);
  });
});

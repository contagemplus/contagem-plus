import * as ExcelJS from 'exceljs';
import { ExcelReportData } from './types';
import { sanitizeExcelString } from './preparers';
import { format } from 'date-fns';
import {
  EXCEL_COLORS,
  normalizeOrgLabel,
  parseIsoToExcelDate,
  applyExcelHeaderStyle,
  applyExcelDataRowStyle,
  applyExcelTotalRowStyle,
  triggerExcelDownload,
} from './styles';

/**
 * Gerador profissional de relatórios Excel do Contagem+.
 * - Cores oficiais Base Unidade (Teal #0F766E WCAG AA / Slate #0F172A)
 * - workbook.calcProperties.fullCalcOnLoad = true + cache de `result`
 * - Datas reais (Date + dd/mm/yyyy), colunas numéricas limpas e proteção contra Formula Injection
 * - AutoFilter restrito às linhas de dados + linha separadora antes do rodapé com SUBTOTAL(101,...)
 * - Impressão legível mesmo em períodos anuais (fitToWidth dinâmico + printTitlesColumn)
 */
export async function buildUnitReportExcelWorkbook(
  data: ExcelReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };

  const showPhones = Boolean(data.includeContactInfo);

  // ==========================================
  // ABA 1 — RESUMO EXECUTIVO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsResumo.getColumn('A').width = 34;
  wsResumo.getColumn('B').width = 24;
  wsResumo.getColumn('C').width = 18;
  wsResumo.getColumn('D').width = 18;

  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = 'Contagem+ | Relatório Analítico da Unidade';
  titleCell.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: EXCEL_COLORS.primary } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subTitleCell = wsResumo.getCell('A2');
  const extractionDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  subTitleCell.value = `Dados consolidados da Unidade • Exportado em ${extractionDate}`;
  subTitleCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // Bloco 1: Identificação
  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secId = wsResumo.getCell(`A${curRow}`);
  secId.value = 'IDENTIFICAÇÃO';
  secId.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const metaRows = [
    { label: 'Unidade:', val: sanitizeExcelString(data.summary.unitName) },
    { label: 'Período analisado:', val: sanitizeExcelString(data.summary.periodLabel) },
  ];

  metaRows.forEach((item) => {
    const lbl = wsResumo.getCell(`A${curRow}`);
    lbl.value = item.label;
    lbl.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

    const val = wsResumo.getCell(`B${curRow}`);
    val.value = item.val;
    val.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    curRow++;
  });

  curRow++;

  // Bloco 2: Indicadores Principais
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secInd = wsResumo.getCell(`A${curRow}`);
  secInd.value = 'INDICADORES PRINCIPAIS';
  secInd.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const indHeader = wsResumo.getRow(curRow);
  indHeader.getCell(1).value = 'Indicador';
  indHeader.getCell(2).value = 'Valor';
  applyExcelHeaderStyle(indHeader);
  curRow++;

  const avgNum = Number(data.summary.averageAttendance) || 0;
  const maxDateExcel = parseIsoToExcelDate(data.summary.maxAttendanceDateIso);

  const indicators: Array<{
    label: string;
    val: any;
    fmt?: string;
    alignRight?: boolean;
  }> = [
    {
      label: 'Participação média dominical:',
      val: avgNum,
      fmt: Number.isInteger(avgNum) ? '#,##0' : '#,##0.0',
      alignRight: true,
    },
    ...(data.summary.averageDifference !== undefined && data.summary.averageDifference !== null
      ? [
          {
            label: 'Variação vs. período anterior:',
            val: data.summary.averageDifference / 100,
            fmt: '+0.0%;-0.0%;0.0%',
            alignRight: true,
          },
        ]
      : []),
    ...(data.summary.uniqueParticipants !== undefined
      ? [
          {
            label: 'Membros distintos presentes:',
            val: data.summary.uniqueParticipants,
            fmt: '#,##0',
            alignRight: true,
          },
        ]
      : []),
    {
      label: 'Maior participação registrada:',
      val: data.summary.maxAttendance,
      fmt: '#,##0',
      alignRight: true,
    },
    {
      label: 'Data da maior participação:',
      val: maxDateExcel ?? (data.summary.maxAttendanceDate || '—'),
      fmt: maxDateExcel ? 'dd/mm/yyyy' : undefined,
      alignRight: Boolean(maxDateExcel),
    },
    {
      label: 'Reuniões analisadas no período:',
      val: data.summary.totalEligibleMeetings,
      fmt: '#,##0',
      alignRight: true,
    },
    {
      label: 'Membros cadastrados na unidade:',
      val: data.summary.totalMembers,
      fmt: '#,##0',
      alignRight: true,
    },
  ];

  let totalMembersRow = 13;
  indicators.forEach((ind, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = ind.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

    if (ind.label === 'Membros cadastrados na unidade:') {
      totalMembersRow = curRow;
    }

    const valCell = row.getCell(2);
    valCell.value = ind.val;
    valCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    if (ind.fmt) valCell.numFmt = ind.fmt;
    valCell.alignment = { horizontal: ind.alignRight ? 'right' : 'left', vertical: 'middle' };

    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  curRow++;

  // Bloco 3: Distribuição da Constância (inclui Sem base para fechar 100% com o cadastro)
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  const secConst = wsResumo.getCell(`A${curRow}`);
  secConst.value = 'DISTRIBUIÇÃO DA CONSTÂNCIA';
  secConst.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const constHeader = wsResumo.getRow(curRow);
  constHeader.getCell(1).value = 'Categoria';
  constHeader.getCell(2).value = 'Membros';
  constHeader.getCell(3).value = '% Congregação';
  applyExcelHeaderStyle(constHeader);
  curRow++;

  const constancyCounts: Record<string, number> = {
    'Alta constância': 0,
    'Constância variável': 0,
    'Baixa constância': 0,
    'Sem participação recente': 0,
  };

  let unclassCountFromRows = 0;
  data.constancy.forEach((c) => {
    if (constancyCounts[c.category] !== undefined) {
      constancyCounts[c.category]++;
    } else if (c.category === 'Sem base') {
      unclassCountFromRows++;
    }
  });

  const classifiedTotal = Object.values(constancyCounts).reduce((a, b) => a + b, 0);
  const unclassifiedTotal =
    data.unclassifiedCount ?? Math.max(unclassCountFromRows, Math.max(0, data.summary.totalMembers - classifiedTotal));

  const totalMembersCount = data.summary.totalMembers || 0;
  const startConstRow = curRow;

  const constancyEntries = [
    ...Object.entries(constancyCounts),
    ['Sem base / Não classificados', unclassifiedTotal] as [string, number],
  ];

  constancyEntries.forEach(([cat, count], idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = cat;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

    const cVal = row.getCell(2);
    cVal.value = count;
    cVal.numFmt = '#,##0';
    cVal.alignment = { horizontal: 'right', vertical: 'middle' };

    const cPerc = row.getCell(3);
    cPerc.value = {
      formula: `IF($B$${totalMembersRow}>0, B${curRow}/$B$${totalMembersRow}, 0)`,
      result: totalMembersCount > 0 ? count / totalMembersCount : 0,
    };
    cPerc.numFmt = '0.0%';
    cPerc.alignment = { horizontal: 'right', vertical: 'middle' };

    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  const allConstCount = constancyEntries.reduce((a, [, c]) => a + c, 0);
  const constTotalRow = wsResumo.getRow(curRow);
  constTotalRow.getCell(1).value = 'Total da Congregação';
  constTotalRow.getCell(2).value = {
    formula: `SUM(B${startConstRow}:B${curRow - 1})`,
    result: allConstCount,
  };
  constTotalRow.getCell(2).numFmt = '#,##0';
  constTotalRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };

  constTotalRow.getCell(3).value = {
    formula: `SUM(C${startConstRow}:C${curRow - 1})`,
    result: totalMembersCount > 0 ? allConstCount / totalMembersCount : 0,
  };
  constTotalRow.getCell(3).numFmt = '0.0%';
  constTotalRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  applyExcelTotalRowStyle(constTotalRow);
  curRow += 2;

  // Bloco 4: Retenção de Membros Novos (com fórmula nativa quando há batizados)
  if (data.retention) {
    wsResumo.mergeCells(`A${curRow}:B${curRow}`);
    const secRet = wsResumo.getCell(`A${curRow}`);
    secRet.value = 'RETENÇÃO DE MEMBROS NOVOS';
    secRet.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
    curRow++;

    const retHeader = wsResumo.getRow(curRow);
    retHeader.getCell(1).value = 'Métrica';
    retHeader.getCell(2).value = 'Resultado';
    applyExcelHeaderStyle(retHeader);
    curRow++;

    const rateRowIdx = curRow;
    const activeRowIdx = curRow + 1;
    const totalBaptizedRowIdx = curRow + 3;

    const retItems = [
      {
        label: 'Taxa de Retenção:',
        val:
          data.retention.totalBaptized > 0
            ? {
                formula: `IF(B${totalBaptizedRowIdx}>0, B${activeRowIdx}/B${totalBaptizedRowIdx}, 0)`,
                result: data.retention.activeCount / data.retention.totalBaptized,
              }
            : '—',
        fmt: data.retention.totalBaptized > 0 ? '0.0%' : undefined,
      },
      { label: 'Membros Ativos:', val: data.retention.activeCount, fmt: '#,##0' },
      { label: 'Membros Inativos:', val: data.retention.inactiveCount, fmt: '#,##0' },
      { label: 'Total Batizados no Período:', val: data.retention.totalBaptized, fmt: '#,##0' },
    ];

    retItems.forEach((item, idx) => {
      const row = wsResumo.getRow(curRow);
      row.getCell(1).value = item.label;
      row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

      const vCell = row.getCell(2);
      vCell.value = item.val;
      if (item.fmt) vCell.numFmt = item.fmt;
      vCell.alignment = { horizontal: curRow === rateRowIdx && data.retention!.totalBaptized === 0 ? 'center' : 'right', vertical: 'middle' };

      applyExcelDataRowStyle(row, idx % 2 === 1);
      curRow++;
    });
    curRow++;
  }

  // Bloco 5: Locais de Reunião (quando há grupos vinculados)
  if (data.meetingBreakdown && data.meetingBreakdown.length > 1) {
    wsResumo.mergeCells(`A${curRow}:D${curRow}`);
    const secLoc = wsResumo.getCell(`A${curRow}`);
    secLoc.value = 'LOCAIS DE REUNIÃO (SEDE E GRUPOS)';
    secLoc.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
    curRow++;

    const locHeader = wsResumo.getRow(curRow);
    locHeader.getCell(1).value = 'Local';
    locHeader.getCell(2).value = 'Reuniões';
    locHeader.getCell(3).value = 'Média';
    locHeader.getCell(4).value = 'Distintos';
    applyExcelHeaderStyle(locHeader);
    curRow++;

    data.meetingBreakdown.forEach((loc, idx) => {
      const row = wsResumo.getRow(curRow);
      row.getCell(1).value = sanitizeExcelString(loc.name);
      row.getCell(2).value = loc.sessionsCount;
      row.getCell(2).numFmt = '#,##0';
      row.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(3).value = loc.average;
      row.getCell(3).numFmt = '#,##0';
      row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(4).value = loc.peak;
      row.getCell(4).numFmt = '#,##0';
      row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      applyExcelDataRowStyle(row, idx % 2 === 1);
      curRow++;
    });
    curRow++;
  }

  // Bloco 6: Qualidade dos Registros
  if (data.qualityStats) {
    wsResumo.mergeCells(`A${curRow}:B${curRow}`);
    const secQual = wsResumo.getCell(`A${curRow}`);
    secQual.value = 'QUALIDADE DOS REGISTROS';
    secQual.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
    curRow++;

    const qHeader = wsResumo.getRow(curRow);
    qHeader.getCell(1).value = 'Indicador de lançamento';
    qHeader.getCell(2).value = 'Valor';
    applyExcelHeaderStyle(qHeader);
    curRow++;

    const qItems = [
      { label: 'Reuniões registradas:', val: data.qualityStats.completed, fmt: '#,##0' },
      { label: 'Domingos sem reunião:', val: data.qualityStats.noMeeting, fmt: '#,##0' },
      { label: 'Domingos pendentes (não registrados):', val: data.qualityStats.notRecorded, fmt: '#,##0' },
      { label: 'Diferença média vs. contagem manual:', val: data.qualityStats.avgManualDiff ?? '—', fmt: '#,##0.0' },
    ];

    qItems.forEach((item, idx) => {
      const row = wsResumo.getRow(curRow);
      row.getCell(1).value = item.label;
      row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
      const vCell = row.getCell(2);
      vCell.value = item.val;
      vCell.numFmt = item.fmt;
      vCell.alignment = { horizontal: 'right', vertical: 'middle' };
      applyExcelDataRowStyle(row, idx % 2 === 1);
      curRow++;
    });
  }

  // ==========================================
  // ABA 2 — EVOLUÇÃO DOMINICAL (MEMBROS + VISITANTES + ONLINE)
  // ==========================================
  if (data.evolution && data.evolution.length > 0) {
    const wsEvol = workbook.addWorksheet('Evolução', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'portrait',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    wsEvol.pageSetup.printTitlesRow = '1:1';
    wsEvol.columns = [
      { header: 'Data', key: 'date', width: 16 },
      { header: 'Membros nominais', key: 'members', width: 20 },
      { header: 'Visitantes', key: 'visitors', width: 16 },
      { header: 'Transmissão (Online)', key: 'online', width: 22 },
      { header: 'Total consolidado', key: 'total', width: 20 },
      { header: 'Variação vs. anterior', key: 'diff', width: 22 },
    ];

    applyExcelHeaderStyle(wsEvol.getRow(1));
    wsEvol.getColumn('members').numFmt = '#,##0';
    wsEvol.getColumn('visitors').numFmt = '#,##0';
    wsEvol.getColumn('online').numFmt = '#,##0';
    wsEvol.getColumn('total').numFmt = '#,##0';
    wsEvol.getColumn('diff').numFmt = '+0.0%;-0.0%;0.0%';

    data.evolution.forEach((pt, idx) => {
      const rIdx = idx + 2;
      const dObj = parseIsoToExcelDate(pt.dateIso);
      const prevTotal = idx > 0 ? data.evolution![idx - 1].total : 0;
      const diffRes = idx > 0 && prevTotal > 0 ? (pt.total - prevTotal) / prevTotal : null;
      const numericOnly = Math.max(0, pt.total - (pt.members + pt.visitors + pt.online));
      const totalFormula =
        numericOnly > 0 ? `SUM(B${rIdx}:D${rIdx})+${numericOnly}` : `SUM(B${rIdx}:D${rIdx})`;

      const row = wsEvol.addRow({
        date: dObj ?? pt.dateLabel,
        members: pt.members,
        visitors: pt.visitors,
        online: pt.online,
        total: {
          formula: totalFormula,
          result: pt.total,
        },
        diff:
          idx > 0
            ? {
                formula: `IF(E${rIdx - 1}>0, (E${rIdx}-E${rIdx - 1})/E${rIdx - 1}, 0)`,
                result: diffRes ?? 0,
              }
            : '—',
      });

      applyExcelDataRowStyle(row, idx % 2 === 1);
      if (dObj) row.getCell('date').numFmt = 'dd/mm/yyyy';
      row.getCell('date').alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell('members').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('visitors').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('online').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('total').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('diff').alignment = { horizontal: idx > 0 ? 'right' : 'center', vertical: 'middle' };
    });

    const lastEvolRow = data.evolution.length + 1;
    wsEvol.addRow([]);
    const evolTotalRow = wsEvol.addRow({
      date: `Média (${data.evolution.length} dom.)`,
      members: {
        formula: `SUBTOTAL(101, B2:B${lastEvolRow})`,
        result: data.evolution.reduce((s, p) => s + p.members, 0) / data.evolution.length,
      },
      visitors: {
        formula: `SUBTOTAL(101, C2:C${lastEvolRow})`,
        result: data.evolution.reduce((s, p) => s + p.visitors, 0) / data.evolution.length,
      },
      online: {
        formula: `SUBTOTAL(101, D2:D${lastEvolRow})`,
        result: data.evolution.reduce((s, p) => s + p.online, 0) / data.evolution.length,
      },
      total: {
        formula: `SUBTOTAL(101, E2:E${lastEvolRow})`,
        result: data.evolution.reduce((s, p) => s + p.total, 0) / data.evolution.length,
      },
      diff: '',
    });
    applyExcelTotalRowStyle(evolTotalRow);
    ['members', 'visitors', 'online', 'total'].forEach((k) => {
      evolTotalRow.getCell(k).numFmt = '#,##0.0';
      evolTotalRow.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });

    wsEvol.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastEvolRow, column: wsEvol.columns.length },
    };
  }

  // ==========================================
  // ABA 3 — PARTICIPANTES (LISTA COMPLETA NOMINAL)
  // ==========================================
  const wsPart = workbook.addWorksheet('Participantes', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsPart.pageSetup.printTitlesRow = '1:1';

  wsPart.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Organização', key: 'organization', width: 32 },
    { header: 'Idade (anos)', key: 'age', width: 14 },
    { header: 'Domingos presentes', key: 'presentMeetings', width: 20 },
    { header: 'Total reuniões', key: 'totalMeetings', width: 18 },
    { header: 'Participação', key: 'percentage', width: 18 },
    { header: 'Última presença', key: 'lastPresence', width: 20 },
    { header: 'Classificação', key: 'classification', width: 24 },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: 18 }] : []),
  ];

  applyExcelHeaderStyle(wsPart.getRow(1));
  wsPart.getColumn('percentage').numFmt = '0.0%';
  wsPart.getColumn('presentMeetings').numFmt = '#,##0';
  wsPart.getColumn('totalMeetings').numFmt = '#,##0';

  const sortedParticipants = [...data.participants].sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const startPartRow = 2;
  sortedParticipants.forEach((p, idx) => {
    const rIdx = idx + startPartRow;
    const calcRate = p.totalMeetings > 0 ? p.presentMeetings / p.totalMeetings : 0;
    const ageVal: number | string = p.ageNumber != null ? p.ageNumber : p.age;
    const lastDateObj = parseIsoToExcelDate(p.lastPresenceIso);

    const row = wsPart.addRow({
      name: p.name,
      organization: normalizeOrgLabel(p.organization),
      age: ageVal,
      presentMeetings: p.presentMeetings,
      totalMeetings: p.totalMeetings,
      percentage: {
        formula: `IF(E${rIdx}>0, D${rIdx}/E${rIdx}, 0)`,
        result: calcRate,
      },
      lastPresence: lastDateObj ?? p.lastPresence,
      classification: p.classification,
      ...(showPhones ? { phone: p.phone || '—' } : {}),
    });

    applyExcelDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('age').alignment = { horizontal: typeof ageVal === 'number' ? 'right' : 'center', vertical: 'middle' };
    if (typeof ageVal === 'number') row.getCell('age').numFmt = '0';
    row.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('totalMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('percentage').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('lastPresence').alignment = { horizontal: 'center', vertical: 'middle' };
    if (lastDateObj) row.getCell('lastPresence').numFmt = 'dd/mm/yyyy';
    row.getCell('classification').alignment = { horizontal: 'center', vertical: 'middle' };
    if (showPhones) row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };

    const classCell = row.getCell('classification');
    if (p.classification === 'Alta constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
    } else if (p.classification === 'Baixa constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusWarning }, bold: true };
    } else if (p.classification === 'Sem participação recente') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
    }
  });

  const lastPartRow = sortedParticipants.length + 1;
  if (sortedParticipants.length > 0) {
    wsPart.addRow([]);
    const partTotalRow = wsPart.addRow({
      name: `Média dos Membros (${sortedParticipants.length})`,
      organization: '',
      age: '',
      presentMeetings: {
        formula: `SUBTOTAL(101, D2:D${lastPartRow})`,
        result: sortedParticipants.reduce((sum, p) => sum + p.presentMeetings, 0) / sortedParticipants.length,
      },
      totalMeetings: {
        formula: `SUBTOTAL(101, E2:E${lastPartRow})`,
        result: sortedParticipants.reduce((sum, p) => sum + p.totalMeetings, 0) / sortedParticipants.length,
      },
      percentage: {
        formula: `SUBTOTAL(101, F2:F${lastPartRow})`,
        result:
          sortedParticipants.reduce(
            (sum, p) => sum + (p.totalMeetings > 0 ? p.presentMeetings / p.totalMeetings : 0),
            0
          ) / sortedParticipants.length,
      },
      lastPresence: '',
      classification: '',
      ...(showPhones ? { phone: '' } : {}),
    });

    applyExcelTotalRowStyle(partTotalRow);
    partTotalRow.getCell('presentMeetings').numFmt = '#,##0.0';
    partTotalRow.getCell('totalMeetings').numFmt = '#,##0.0';
    partTotalRow.getCell('percentage').numFmt = '0.0%';
    partTotalRow.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    partTotalRow.getCell('totalMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    partTotalRow.getCell('percentage').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  wsPart.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, lastPartRow), column: wsPart.columns.length },
  };

  // ==========================================
  // ABA 4 — HISTÓRICO DE FREQUÊNCIA (DOMINGO A DOMINGO)
  // ==========================================
  const datesCount = data.attendanceHistory.dates.length;
  const wsHist = workbook.addWorksheet('Histórico', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: datesCount > 14 ? 0 : 1,
      fitToHeight: 0,
    },
  });

  wsHist.pageSetup.printTitlesRow = '1:1';
  if (datesCount > 14) {
    wsHist.pageSetup.printTitlesColumn = 'A:B';
  }

  const dateCols = data.attendanceHistory.dates.map((d) => ({
    header: d,
    key: d,
    width: 13,
  }));

  wsHist.columns = [
    { header: 'Nome', key: 'name', width: 32 },
    { header: 'Organização', key: 'organization', width: 32 },
    ...dateCols,
    { header: 'Total', key: 'total', width: 14 },
    { header: 'Percentual', key: 'percentage', width: 16 },
  ];

  applyExcelHeaderStyle(wsHist.getRow(1));
  wsHist.getColumn('percentage').numFmt = '0.0%';
  wsHist.getColumn('total').numFmt = '#,##0';

  const lastDateColIdx = 2 + datesCount;
  const totalColIdx = lastDateColIdx + 1;
  const percColIdx = lastDateColIdx + 2;

  const totalColLetter = wsHist.getColumn(totalColIdx).letter;
  const percColLetter = wsHist.getColumn(percColIdx).letter;
  const firstDateColLetter = datesCount > 0 ? wsHist.getColumn(3).letter : 'C';
  const lastDateColLetter = datesCount > 0 ? wsHist.getColumn(lastDateColIdx).letter : 'C';

  const sundayPresentTotals: number[] = new Array(datesCount).fill(0);
  let sumCalcPerc = 0;

  data.attendanceHistory.records.forEach((r, idx) => {
    const rIdx = idx + 2;
    const rowData: any = {
      name: r.name,
      organization: normalizeOrgLabel(r.organization),
    };

    let presentInRow = 0;
    let eligibleInRow = 0;
    data.attendanceHistory.dates.forEach((d, dIdx) => {
      const val = r.dates[d] || '-';
      rowData[d] = val;
      if (val === '✓') {
        presentInRow++;
        eligibleInRow++;
        sundayPresentTotals[dIdx]++;
      } else if (val === '×') {
        eligibleInRow++;
      }
    });

    const calcPerc = eligibleInRow > 0 ? presentInRow / eligibleInRow : 0;
    sumCalcPerc += calcPerc;

    if (datesCount > 0) {
      const rangeExpr = `${firstDateColLetter}${rIdx}:${lastDateColLetter}${rIdx}`;
      const eligibleExpr = `(COUNTIF(${rangeExpr},"✓")+COUNTIF(${rangeExpr},"×"))`;
      rowData.total = {
        formula: `COUNTIF(${rangeExpr}, "✓")`,
        result: presentInRow,
      };
      rowData.percentage = {
        formula: `IF(${eligibleExpr}>0, ${totalColLetter}${rIdx}/${eligibleExpr}, 0)`,
        result: calcPerc,
      };
    } else {
      rowData.total = 0;
      rowData.percentage = 0;
    }

    const row = wsHist.addRow(rowData);
    applyExcelDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };

    data.attendanceHistory.dates.forEach((_, dIdx) => {
      const cell = row.getCell(dIdx + 3);
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (cell.value === '✓') {
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
      } else if (cell.value === '×') {
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger } };
      } else if (cell.value === '-') {
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textMuted } };
      }
    });

    const totalCell = row.getCell(totalColIdx);
    totalCell.alignment = { horizontal: 'right', vertical: 'middle' };
    totalCell.numFmt = '#,##0';

    const percCell = row.getCell(percColIdx);
    percCell.alignment = { horizontal: 'right', vertical: 'middle' };
    percCell.numFmt = '0.0%';
  });

  const lastHistMemberRow = data.attendanceHistory.records.length + 1;

  if (data.attendanceHistory.records.length > 0 && datesCount > 0) {
    wsHist.addRow([]);
    const histTotalRow = wsHist.addRow({});
    const histTotalRowNum = histTotalRow.number;
    const footerLastDateColLetter = wsHist.getColumn(2 + datesCount).letter;
    histTotalRow.getCell(1).value = 'Total de Presentes no Domingo';
    histTotalRow.getCell(2).value = '';

    data.attendanceHistory.dates.forEach((_, dIdx) => {
      const cIdx = dIdx + 3;
      const cLetter = wsHist.getColumn(cIdx).letter;
      const cell = histTotalRow.getCell(cIdx);
      cell.value = {
        formula: `COUNTIF(${cLetter}2:${cLetter}${lastHistMemberRow}, "✓")`,
        result: sundayPresentTotals[dIdx],
      };
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const avgAttendance = sundayPresentTotals.reduce((a, b) => a + b, 0) / datesCount;
    const histTotCell = histTotalRow.getCell(totalColIdx);
    histTotCell.value = {
      formula: `AVERAGE(C${histTotalRowNum}:${footerLastDateColLetter}${histTotalRowNum})`,
      result: avgAttendance,
    };
    histTotCell.numFmt = '#,##0.0';
    histTotCell.alignment = { horizontal: 'right', vertical: 'middle' };

    const histPercCell = histTotalRow.getCell(percColIdx);
    histPercCell.value = {
      formula: `SUBTOTAL(101, ${percColLetter}2:${percColLetter}${lastHistMemberRow})`,
      result:
        datesCount > 0 && data.attendanceHistory.records.length > 0
          ? sumCalcPerc / data.attendanceHistory.records.length
          : 0,
    };
    histPercCell.numFmt = '0.0%';
    histPercCell.alignment = { horizontal: 'right', vertical: 'middle' };

    applyExcelTotalRowStyle(histTotalRow);
  }

  wsHist.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, lastHistMemberRow), column: wsHist.columns.length },
  };

  // ==========================================
  // ABA 5 — ORGANIZAÇÕES
  // ==========================================
  const wsOrg = workbook.addWorksheet('Organizações', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsOrg.pageSetup.printTitlesRow = '1:1';

  wsOrg.columns = [
    { header: 'Organização', key: 'organization', width: 34 },
    { header: 'Quantidade de membros', key: 'membersCount', width: 24 },
    { header: 'Média por reunião', key: 'averageAttendance', width: 22 },
    { header: 'Participação média', key: 'averagePercentage', width: 22 },
    { header: 'Status cadastral', key: 'cadastralStatus', width: 22 },
  ];

  applyExcelHeaderStyle(wsOrg.getRow(1));
  wsOrg.getColumn('membersCount').numFmt = '#,##0';
  wsOrg.getColumn('averageAttendance').numFmt = '#,##0.0';
  wsOrg.getColumn('averagePercentage').numFmt = '0.0%';

  const orgOrder = [
    'Primária',
    'Moças',
    'Quóruns do Sacerdócio Aarônico',
    'Sociedade de Socorro',
    'Quórum de élderes',
    'Sem organização identificada',
  ];

  const sortedOrgs = [...data.organizations].sort((a, b) => {
    const idxA = orgOrder.indexOf(a.organization);
    const idxB = orgOrder.indexOf(b.organization);
    return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
  });

  const officialOrgs = sortedOrgs.filter((o) => o.organization !== 'Sem organização identificada');
  const unidentifiedOrg = sortedOrgs.find((o) => o.organization === 'Sem organização identificada');

  officialOrgs.forEach((org, idx) => {
    const rIdx = idx + 2;
    const avgNum = typeof org.averageAttendance === 'number' ? org.averageAttendance : 0;
    const rateNum =
      typeof org.averagePercentage === 'number'
        ? org.averagePercentage
        : org.membersCount > 0
          ? avgNum / org.membersCount
          : 0;

    const row = wsOrg.addRow({
      organization: normalizeOrgLabel(org.organization),
      membersCount: org.membersCount,
      averageAttendance: avgNum,
      averagePercentage: {
        formula: `IF(B${rIdx}>0, C${rIdx}/B${rIdx}, 0)`,
        result: rateNum,
      },
      cadastralStatus: org.cadastralStatus,
    });

    applyExcelDataRowStyle(row, idx % 2 === 1);
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('membersCount').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('averageAttendance').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('averagePercentage').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('cadastralStatus').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const lastOfficialRow = officialOrgs.length + 1;
  if (officialOrgs.length > 0) {
    wsOrg.addRow([]);
    const totalMembersOfficial = officialOrgs.reduce((sum, o) => sum + o.membersCount, 0);
    const totalAvgAttendance = officialOrgs.reduce(
      (sum, o) => sum + (typeof o.averageAttendance === 'number' ? o.averageAttendance : 0),
      0
    );
    const overallRate = totalMembersOfficial > 0 ? totalAvgAttendance / totalMembersOfficial : 0;

    const orgTotalRow = wsOrg.addRow({
      organization: 'Total Geral / Média das Organizações',
      membersCount: {
        formula: `SUM(B2:B${lastOfficialRow})`,
        result: totalMembersOfficial,
      },
      averageAttendance: {
        formula: `SUM(C2:C${lastOfficialRow})`,
        result: totalAvgAttendance,
      },
      averagePercentage: {
        formula: `IF(B${wsOrg.rowCount + 1}>0, C${wsOrg.rowCount + 1}/B${wsOrg.rowCount + 1}, 0)`,
        result: overallRate,
      },
      cadastralStatus: '',
    });

    applyExcelTotalRowStyle(orgTotalRow);
    orgTotalRow.getCell('membersCount').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('averageAttendance').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('averagePercentage').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  if (unidentifiedOrg) {
    wsOrg.addRow([]);
    const unidRow = wsOrg.addRow({
      organization: 'Sem organização identificada (base cadastral)',
      membersCount: unidentifiedOrg.membersCount,
      averageAttendance: '—',
      averagePercentage: '—',
      cadastralStatus: unidentifiedOrg.cadastralStatus,
    });
    applyExcelDataRowStyle(unidRow, false);
    unidRow.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    unidRow.getCell('membersCount').alignment = { horizontal: 'right', vertical: 'middle' };
    unidRow.getCell('averageAttendance').alignment = { horizontal: 'center', vertical: 'middle' };
    unidRow.getCell('averagePercentage').alignment = { horizontal: 'center', vertical: 'middle' };
    unidRow.getCell('cadastralStatus').alignment = { horizontal: 'center', vertical: 'middle' };
    if (unidentifiedOrg.cadastralStatus === 'Revisar cadastro') {
      unidRow.getCell('cadastralStatus').font = {
        name: 'Segoe UI',
        size: 10,
        color: { argb: EXCEL_COLORS.statusWarning },
        bold: true,
      };
    }
  }

  wsOrg.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, lastOfficialRow), column: wsOrg.columns.length },
  };

  // ==========================================
  // ABA 6 — ACOMPANHAMENTO (ATENÇÃO + RETORNOS)
  // ==========================================
  const wsAcomp = workbook.addWorksheet('Acompanhamento', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsAcomp.pageSetup.printTitlesRow = '1:1';

  wsAcomp.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Organização', key: 'organization', width: 32 },
    { header: 'Categoria de atenção', key: 'category', width: 26 },
    { header: 'Presenças', key: 'presentMeetings', width: 14 },
    { header: 'Reuniões elegíveis', key: 'eligibleMeetings', width: 18 },
    { header: 'Participação', key: 'percentage', width: 16 },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: 18 }] : []),
  ];

  applyExcelHeaderStyle(wsAcomp.getRow(1));
  wsAcomp.getColumn('presentMeetings').numFmt = '#,##0';
  wsAcomp.getColumn('eligibleMeetings').numFmt = '#,##0';
  wsAcomp.getColumn('percentage').numFmt = '0.0%';

  const allowedFollowUpCategories = new Set([
    'Redução recente',
    'Ausente 4+ domingos',
    'Baixa constância',
    'Sem participação recente',
    'Retorno recente',
  ]);

  let acompCount = 0;
  data.followUp.forEach((f) => {
    if (!allowedFollowUpCategories.has(f.category)) return;
    acompCount++;
    const rIdx = acompCount + 1;
    const pres = f.presentMeetings ?? 0;
    const elig = f.eligibleMeetings ?? 0;
    const pct = f.percentage ?? (elig > 0 ? pres / elig : 0);

    const row = wsAcomp.addRow({
      name: f.name,
      organization: normalizeOrgLabel(f.organization),
      category: f.category,
      presentMeetings: pres,
      eligibleMeetings: elig,
      percentage: {
        formula: `IF(E${rIdx}>0, D${rIdx}/E${rIdx}, 0)`,
        result: pct,
      },
      ...(showPhones ? { phone: f.phone || '—' } : {}),
    });

    applyExcelDataRowStyle(row, acompCount % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('category').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('eligibleMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('percentage').alignment = { horizontal: 'right', vertical: 'middle' };
    if (showPhones) row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };

    const catCell = row.getCell('category');
    if (
      f.category === 'Sem participação recente' ||
      f.category === 'Redução recente' ||
      f.category === 'Ausente 4+ domingos'
    ) {
      catCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
    } else if (f.category === 'Baixa constância') {
      catCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusWarning }, bold: true };
    } else if (f.category === 'Retorno recente') {
      catCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
    }
  });

  if (acompCount === 0) {
    const emptyRow = wsAcomp.addRow({
      name: 'Nenhum membro identificado com alerta de acompanhamento no período.',
      organization: '',
      category: '',
      presentMeetings: '',
      eligibleMeetings: '',
      percentage: '',
      ...(showPhones ? { phone: '' } : {}),
    });
    emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
  }

  wsAcomp.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, acompCount + 1), column: wsAcomp.columns.length },
  };

  // ==========================================
  // ABA 7 — RETENÇÃO DE MEMBROS NOVOS
  // ==========================================
  if (data.retention) {
    const wsRetencao = workbook.addWorksheet('Retenção de membros novos', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'portrait',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    wsRetencao.getColumn('A').width = 34;
    wsRetencao.getColumn('B').width = 20;
    wsRetencao.getColumn('C').width = 32;
    wsRetencao.getColumn('D').width = 16;
    wsRetencao.getColumn('E').width = 20;
    wsRetencao.getColumn('F').width = 24;
    wsRetencao.getColumn('G').width = 26;

    // Cabeçalho da Aba
    wsRetencao.mergeCells('A1:G1');
    const retTitle = wsRetencao.getCell('A1');
    retTitle.value = 'Contagem+ | Retenção de Membros Novos';
    retTitle.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: EXCEL_COLORS.primary } };
    retTitle.alignment = { vertical: 'middle', horizontal: 'left' };
    wsRetencao.getRow(1).height = 26;

    // --- SEÇÃO 1: RESUMO (Preserva posições A3..A9 para compatibilidade com testes) ---
    let retCurRow = 3;
    wsRetencao.getCell(`A${retCurRow}`).value = 'Resumo';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: EXCEL_COLORS.primary } };
    retCurRow++;

    const summaryItems = [
      { label: 'Período:', value: data.retention.periodLabel },
      { label: 'Batizados:', value: data.retention.totalBaptized },
      { label: 'Ativos:', value: data.retention.activeCount },
      { label: 'Inativos:', value: data.retention.inactiveCount },
      { label: 'Retenção:', value: data.retention.totalBaptized > 0 ? `${data.retention.retentionRate}%` : '—' },
      { label: 'Critério:', value: data.retention.criteriaDescription },
    ];

    summaryItems.forEach((item, idx) => {
      const row = wsRetencao.getRow(retCurRow);
      row.getCell(1).value = item.label;
      row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

      if (item.label === 'Critério:') {
        wsRetencao.mergeCells(`B${retCurRow}:G${retCurRow}`);
        row.getCell(2).value = item.value;
        row.getCell(2).font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
        applyExcelDataRowStyle(row, idx % 2 === 1, true);
        row.height = 30;
      } else {
        row.getCell(2).value = item.value;
        row.getCell(2).font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
        applyExcelDataRowStyle(row, idx % 2 === 1);
      }
      retCurRow++;
    });

    retCurRow += 2;

    // --- SEÇÃO 2: TABELA NOMINAL (A12 / Row 13) ---
    wsRetencao.getCell(`A${retCurRow}`).value = 'Tabela nominal';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: EXCEL_COLORS.primary } };
    retCurRow++;

    const nominalHeaderRow = wsRetencao.getRow(retCurRow);
    nominalHeaderRow.values = [
      'Nome',
      'Data batismo',
      'Organização',
      'Status',
      'Última presença',
      'Presenças consideradas',
      'Sacerdócio Aarônico',
    ];
    applyExcelHeaderStyle(nominalHeaderRow);
    retCurRow++;

    if (data.retention.members.length > 0) {
      data.retention.members.forEach((m, idx) => {
        const row = wsRetencao.getRow(retCurRow);
        const baptismExcel = parseIsoToExcelDate(m.baptismDateIso);
        const lastPresExcel = parseIsoToExcelDate(m.lastPresenceIso);

        row.values = [
          sanitizeExcelString(m.name),
          baptismExcel ?? m.baptismDate,
          normalizeOrgLabel(m.organization),
          m.status,
          lastPresExcel ?? m.lastPresence,
          m.consideredPresences,
          m.aaronicStatus || '—',
        ];
        applyExcelDataRowStyle(row, idx % 2 === 1);

        row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        if (baptismExcel) row.getCell(2).numFmt = 'dd/mm/yyyy';
        row.getCell(3).alignment = { horizontal: 'left', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        if (lastPresExcel) row.getCell(5).numFmt = 'dd/mm/yyyy';
        row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        const statusCell = row.getCell(4);
        if (m.status === 'Ativo') {
          statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
        } else {
          statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
        }
        retCurRow++;
      });
    } else {
      const emptyRow = wsRetencao.getRow(retCurRow);
      emptyRow.getCell(1).value = 'Nenhum membro batizado no período analisado.';
      emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
      retCurRow++;
    }

    retCurRow += 2;

    // --- SEÇÃO 3: COORTES MENSAIS ---
    wsRetencao.getCell(`A${retCurRow}`).value = 'Tabela de coortes mensais';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: EXCEL_COLORS.primary } };
    retCurRow++;

    const cohortHeaderRow = wsRetencao.getRow(retCurRow);
    cohortHeaderRow.values = [
      'Mês do batismo',
      'Total',
      'Ativos',
      'Inativos',
      'Retenção',
    ];
    applyExcelHeaderStyle(cohortHeaderRow);
    retCurRow++;

    const startCohortRow = retCurRow;
    if (data.retention.cohorts && data.retention.cohorts.length > 0) {
      data.retention.cohorts.forEach((c, idx) => {
        const row = wsRetencao.getRow(retCurRow);
        const cRowIdx = retCurRow;
        const cRate = c.total > 0 ? c.active / c.total : 0;

        row.getCell(1).value = c.monthLabel;
        row.getCell(2).value = c.total;
        row.getCell(3).value = c.active;
        row.getCell(4).value = c.inactive;
        row.getCell(5).value = {
          formula: `IF(B${cRowIdx}>0, C${cRowIdx}/B${cRowIdx}, 0)`,
          result: cRate,
        };

        applyExcelDataRowStyle(row, idx % 2 === 1);

        row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };

        row.getCell(2).numFmt = '#,##0';
        row.getCell(3).numFmt = '#,##0';
        row.getCell(4).numFmt = '#,##0';
        row.getCell(5).numFmt = '0.0%';

        retCurRow++;
      });

      const lastCohortDataRow = retCurRow - 1;
      const cohortTotalBat = data.retention.cohorts.reduce((sum, c) => sum + c.total, 0);
      const cohortTotalAct = data.retention.cohorts.reduce((sum, c) => sum + c.active, 0);
      const cohortTotalInact = data.retention.cohorts.reduce((sum, c) => sum + c.inactive, 0);

      const cohortTotalRow = wsRetencao.getRow(retCurRow);
      cohortTotalRow.getCell(1).value = 'Total Geral';
      cohortTotalRow.getCell(2).value = {
        formula: `SUM(B${startCohortRow}:B${lastCohortDataRow})`,
        result: cohortTotalBat,
      };
      cohortTotalRow.getCell(3).value = {
        formula: `SUM(C${startCohortRow}:C${lastCohortDataRow})`,
        result: cohortTotalAct,
      };
      cohortTotalRow.getCell(4).value = {
        formula: `SUM(D${startCohortRow}:D${lastCohortDataRow})`,
        result: cohortTotalInact,
      };
      cohortTotalRow.getCell(5).value = {
        formula: `IF(B${retCurRow}>0, C${retCurRow}/B${retCurRow}, 0)`,
        result: cohortTotalBat > 0 ? cohortTotalAct / cohortTotalBat : 0,
      };

      cohortTotalRow.getCell(2).numFmt = '#,##0';
      cohortTotalRow.getCell(3).numFmt = '#,##0';
      cohortTotalRow.getCell(4).numFmt = '#,##0';
      cohortTotalRow.getCell(5).numFmt = '0.0%';

      cohortTotalRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };

      applyExcelTotalRowStyle(cohortTotalRow);
      retCurRow++;
    } else {
      const emptyRow = wsRetencao.getRow(retCurRow);
      emptyRow.getCell(1).value = 'Nenhuma coorte com batismos no período.';
      emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
    }
  }

  // ==========================================
  // ABA 8 — GRUPOS FAMILIARES (CONDICIONAL)
  // ==========================================
  if (data.familySummary && data.familySummary.families.length > 0) {
    const wsFam = workbook.addWorksheet('Grupos Familiares', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    wsFam.pageSetup.printTitlesRow = '1:1';
    wsFam.columns = [
      { header: 'Família', key: 'name', width: 32 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Integrantes', key: 'totalMembers', width: 16 },
      { header: 'Presentes no período', key: 'presentMembers', width: 22 },
      { header: '% Presença', key: 'pct', width: 16 },
      { header: 'Integrantes sem presença no período', key: 'absentNames', width: 44 },
    ];
    applyExcelHeaderStyle(wsFam.getRow(1));
    wsFam.getColumn('totalMembers').numFmt = '#,##0';
    wsFam.getColumn('presentMembers').numFmt = '#,##0';
    wsFam.getColumn('pct').numFmt = '0.0%';

    const fams = data.familySummary.families;
    fams.forEach((f, idx) => {
      const rIdx = idx + 2;
      const statusLabel =
        f.status === 'full' ? 'Plena' : f.status === 'partial' ? 'Parcial' : 'Ausente';
      const row = wsFam.addRow({
        name: sanitizeExcelString(f.name),
        status: statusLabel,
        totalMembers: f.totalMembers,
        presentMembers: f.presentMembers,
        pct: {
          formula: `IF(C${rIdx}>0, D${rIdx}/C${rIdx}, 0)`,
          result: f.totalMembers > 0 ? f.presentMembers / f.totalMembers : 0,
        },
        absentNames: f.absentNames.length > 0 ? sanitizeExcelString(f.absentNames.join(', ')) : '—',
      });
      applyExcelDataRowStyle(row, idx % 2 === 1, f.absentNames.length > 2);
      row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell('status').alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell('totalMembers').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('presentMembers').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('pct').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('absentNames').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const stCell = row.getCell('status');
      if (f.status === 'full') {
        stCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
      } else if (f.status === 'partial') {
        stCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusWarning }, bold: true };
      } else {
        stCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
      }
    });

    const lastFamRow = fams.length + 1;
    wsFam.addRow([]);
    const totInteg = fams.reduce((s, f) => s + f.totalMembers, 0);
    const totPres = fams.reduce((s, f) => s + f.presentMembers, 0);
    const famTotalRow = wsFam.addRow({
      name: `Totais (${fams.length} famílias)`,
      status: `${data.familySummary.fullCount} plenas`,
      totalMembers: { formula: `SUBTOTAL(109, C2:C${lastFamRow})`, result: totInteg },
      presentMembers: { formula: `SUBTOTAL(109, D2:D${lastFamRow})`, result: totPres },
      pct: {
        formula: `SUBTOTAL(101, E2:E${lastFamRow})`,
        result: fams.reduce((s, f) => s + (f.totalMembers > 0 ? f.presentMembers / f.totalMembers : 0), 0) / fams.length,
      },
      absentNames: '',
    });
    applyExcelTotalRowStyle(famTotalRow);
    famTotalRow.getCell('totalMembers').numFmt = '#,##0';
    famTotalRow.getCell('presentMembers').numFmt = '#,##0';
    famTotalRow.getCell('pct').numFmt = '0.0%';

    wsFam.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lastFamRow, column: wsFam.columns.length },
    };
  }

  // ==========================================
  // ABA 9 — CHAMADOS DA UNIDADE (CONDICIONAL)
  // ==========================================
  if (data.callingsSummary && data.callingsSummary.callings.length > 0) {
    const wsCham = workbook.addWorksheet('Chamados', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'portrait',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    wsCham.pageSetup.printTitlesRow = '1:1';
    wsCham.columns = [
      { header: 'Organização', key: 'organization', width: 32 },
      { header: 'Chamado', key: 'title', width: 32 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Membro designado', key: 'memberName', width: 30 },
      { header: 'Presenças no período', key: 'presentCount', width: 20 },
      { header: 'Qtd. chamados do membro', key: 'memberCallingsCount', width: 22 },
    ];
    applyExcelHeaderStyle(wsCham.getRow(1));
    wsCham.getColumn('presentCount').numFmt = '#,##0';
    wsCham.getColumn('memberCallingsCount').numFmt = '#,##0';

    data.callingsSummary.callings.forEach((c, idx) => {
      const row = wsCham.addRow({
        organization: normalizeOrgLabel(c.organization),
        title: sanitizeExcelString(c.title),
        status: c.occupied ? 'Ocupado' : 'Em aberto',
        memberName: c.memberName ? sanitizeExcelString(c.memberName) : '—',
        presentCount: c.presentCount,
        memberCallingsCount: c.memberCallingsCount,
      });
      applyExcelDataRowStyle(row, idx % 2 === 1);
      row.getCell('status').alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell('presentCount').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('memberCallingsCount').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('status').font = {
        name: 'Segoe UI',
        size: 10,
        color: { argb: c.occupied ? EXCEL_COLORS.statusSuccess : EXCEL_COLORS.statusWarning },
        bold: true,
      };
    });

    wsCham.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: data.callingsSummary.callings.length + 1, column: wsCham.columns.length },
    };
  }

  // ==========================================
  // ABA 10 — PRESENTES SEM CHAMADO (CONDICIONAL)
  // ==========================================
  if (data.callingsSummary && data.callingsSummary.presentWithoutCalling.length > 0) {
    const wsSemCham = workbook.addWorksheet('Presentes sem chamado', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'portrait',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    wsSemCham.pageSetup.printTitlesRow = '1:1';
    wsSemCham.columns = [
      { header: 'Nome', key: 'name', width: 34 },
      { header: 'Organização', key: 'organization', width: 32 },
      { header: 'Presenças', key: 'presentCount', width: 16 },
      { header: 'Reuniões elegíveis', key: 'eligibleCount', width: 18 },
      { header: '% Participação', key: 'pct', width: 18 },
      ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: 18 }] : []),
    ];
    applyExcelHeaderStyle(wsSemCham.getRow(1));
    wsSemCham.getColumn('presentCount').numFmt = '#,##0';
    wsSemCham.getColumn('eligibleCount').numFmt = '#,##0';
    wsSemCham.getColumn('pct').numFmt = '0.0%';

    data.callingsSummary.presentWithoutCalling.forEach((m, idx) => {
      const rIdx = idx + 2;
      const rate = m.eligibleCount > 0 ? m.presentCount / m.eligibleCount : 0;
      const row = wsSemCham.addRow({
        name: sanitizeExcelString(m.name),
        organization: normalizeOrgLabel(m.organization),
        presentCount: m.presentCount,
        eligibleCount: m.eligibleCount,
        pct: {
          formula: `IF(D${rIdx}>0, C${rIdx}/D${rIdx}, 0)`,
          result: rate,
        },
        ...(showPhones ? { phone: m.phone ? sanitizeExcelString(m.phone) : '—' } : {}),
      });
      applyExcelDataRowStyle(row, idx % 2 === 1);
      row.getCell('presentCount').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('eligibleCount').alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell('pct').alignment = { horizontal: 'right', vertical: 'middle' };
      if (showPhones) row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };
    });

    wsSemCham.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: data.callingsSummary.presentWithoutCalling.length + 1, column: wsSemCham.columns.length },
    };
  }

  return workbook;
}

export async function downloadUnitReportExcel(
  data: ExcelReportData,
  fileName: string
): Promise<void> {
  const workbook = await buildUnitReportExcelWorkbook(data);
  await triggerExcelDownload(workbook, fileName);
}

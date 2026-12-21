import * as ExcelJS from 'exceljs';
import { OrganizationReportData } from '../reports/types';
import { sanitizeExcelString } from './preparers';
import { formatarTelefoneBrasil } from '../../utils';
import { format, parseISO } from 'date-fns';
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
 * Gerador profissional de relatórios Excel de Organizações do Contagem+.
 * Inclui proteção contra Formula Injection, datas nativas, AutoFilter seguro com SUBTOTAL
 * e controle explícito de privacidade (telefones apenas quando habilitado).
 */
export async function buildOrganizationReportExcelWorkbook(
  data: OrganizationReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };

  const displayOrgName = normalizeOrgLabel(data.organizationName);
  const showPhones = Boolean(data.includeContactInfo);

  // ==========================================
  // ABA 1 — RESUMO DA ORGANIZAÇÃO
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

  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = `Contagem+ | ${displayOrgName}`;
  titleCell.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: EXCEL_COLORS.primary } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subTitleCell = wsResumo.getCell('A2');
  const extractionDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  subTitleCell.value = `Relatório Operacional da Liderança • Exportado em ${extractionDate}`;
  subTitleCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secId = wsResumo.getCell(`A${curRow}`);
  secId.value = 'IDENTIFICAÇÃO';
  secId.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const metaRows = [
    ...(data.unitName ? [{ label: 'Unidade:', val: sanitizeExcelString(data.unitName) }] : []),
    { label: 'Organização:', val: displayOrgName },
    { label: 'Período analisado:', val: sanitizeExcelString(data.periodLabel) },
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

  // Indicadores da Organização
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secInd = wsResumo.getCell(`A${curRow}`);
  secInd.value = 'INDICADORES DA ORGANIZAÇÃO';
  secInd.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const indHeader = wsResumo.getRow(curRow);
  indHeader.getCell(1).value = 'Indicador';
  indHeader.getCell(2).value = 'Valor';
  applyExcelHeaderStyle(indHeader);
  curRow++;

  const totalMembersRow = curRow;
  const avgAttRow = curRow + 1;

  const orgIndicators: Array<{
    label: string;
    val: any;
    fmt?: string;
    alignRight?: boolean;
  }> = [
    { label: 'Total de membros na organização:', val: data.totalMembers, fmt: '#,##0', alignRight: true },
    {
      label: 'Participação média dominical:',
      val: Number(data.averageAttendance) || 0,
      fmt: Number.isInteger(data.averageAttendance) ? '#,##0' : '#,##0.0',
      alignRight: true,
    },
    {
      label: 'Taxa média de participação:',
      val: {
        formula: `IF(B${totalMembersRow}>0, B${avgAttRow}/B${totalMembersRow}, 0)`,
        result: data.totalMembers > 0 ? data.averageAttendance / data.totalMembers : 0,
      },
      fmt: '0.0%',
      alignRight: true,
    },
    {
      label: 'Maior participação registrada:',
      val: data.maxAttendance?.value ?? 0,
      fmt: '#,##0',
      alignRight: true,
    },
    {
      label: 'Data da maior participação:',
      val: data.maxAttendance?.date || '—',
      alignRight: false,
    },
    {
      label: 'Reuniões dominicais analisadas:',
      val: data.totalEligibleMeetings,
      fmt: '#,##0',
      alignRight: true,
    },
  ];

  orgIndicators.forEach((ind, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = ind.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

    const valCell = row.getCell(2);
    valCell.value = ind.val;
    valCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    if (ind.fmt) valCell.numFmt = ind.fmt;
    valCell.alignment = { horizontal: ind.alignRight ? 'right' : 'left', vertical: 'middle' };

    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  curRow++;

  // Distribuição de Constância da Organização
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  const secConst = wsResumo.getCell(`A${curRow}`);
  secConst.value = 'DISTRIBUIÇÃO DE CONSTÂNCIA';
  secConst.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.primaryDark } };
  curRow++;

  const constHeader = wsResumo.getRow(curRow);
  constHeader.getCell(1).value = 'Categoria';
  constHeader.getCell(2).value = 'Membros';
  constHeader.getCell(3).value = '% Organização';
  applyExcelHeaderStyle(constHeader);
  curRow++;

  const startConstRow = curRow;
  const unclassifiedOrg = data.unclassifiedCount ?? 0;
  const constEntries = [
    { label: 'Alta constância (>= 75%)', count: data.constancyDistribution.high.count },
    { label: 'Constância variável (40% a 74%)', count: data.constancyDistribution.medium.count },
    { label: 'Baixa constância (1% a 39%)', count: data.constancyDistribution.low.count },
    { label: 'Sem participação recente (0%)', count: data.constancyDistribution.zero.count },
    { label: 'Sem base no período', count: unclassifiedOrg },
  ];

  constEntries.forEach((item, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = item.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };

    const cVal = row.getCell(2);
    cVal.value = item.count;
    cVal.numFmt = '#,##0';
    cVal.alignment = { horizontal: 'right', vertical: 'middle' };

    const cPerc = row.getCell(3);
    cPerc.value = {
      formula: `IF($B$${totalMembersRow}>0, B${curRow}/$B$${totalMembersRow}, 0)`,
      result: data.totalMembers > 0 ? item.count / data.totalMembers : 0,
    };
    cPerc.numFmt = '0.0%';
    cPerc.alignment = { horizontal: 'right', vertical: 'middle' };

    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  const constTotalRow = wsResumo.getRow(curRow);
  const constSum = constEntries.reduce((s, e) => s + e.count, 0);
  constTotalRow.getCell(1).value = 'Total da Organização';
  constTotalRow.getCell(2).value = {
    formula: `SUM(B${startConstRow}:B${curRow - 1})`,
    result: constSum,
  };
  constTotalRow.getCell(2).numFmt = '#,##0';
  constTotalRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
  constTotalRow.getCell(3).value = {
    formula: `SUM(C${startConstRow}:C${curRow - 1})`,
    result: data.totalMembers > 0 ? constSum / data.totalMembers : 0,
  };
  constTotalRow.getCell(3).numFmt = '0.0%';
  constTotalRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  applyExcelTotalRowStyle(constTotalRow);

  // ==========================================
  // ABA 2 — PARTICIPANTES DA ORGANIZAÇÃO
  // ==========================================
  const wsPartic = workbook.addWorksheet('Participantes', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsPartic.pageSetup.printTitlesRow = '1:1';

  wsPartic.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Idade (anos)', key: 'age', width: 14 },
    { header: 'Domingos presentes', key: 'present', width: 20 },
    { header: 'Total reuniões', key: 'total', width: 18 },
    { header: 'Participação', key: 'perc', width: 18 },
    { header: 'Última presença', key: 'lastPresence', width: 18 },
    { header: 'Classificação', key: 'classification', width: 24 },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: 18 }] : []),
  ];

  applyExcelHeaderStyle(wsPartic.getRow(1));
  wsPartic.getColumn('perc').numFmt = '0.0%';
  wsPartic.getColumn('present').numFmt = '#,##0';
  wsPartic.getColumn('total').numFmt = '#,##0';

  const sortedMembers = [...data.members].sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  sortedMembers.forEach((m, idx) => {
    const rIdx = idx + 2;
    const calcPerc = m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0;
    const parsedAgeMatch = m.ageText ? /^(\d+)\s*anos?$/i.exec(m.ageText.trim()) : null;
    const ageVal: number | string = parsedAgeMatch ? Number(parsedAgeMatch[1]) : (m.ageText || '-');
    const lastDateObj = parseIsoToExcelDate(m.lastPresenceIso);

    const row = wsPartic.addRow({
      name: sanitizeExcelString(m.name),
      age: ageVal,
      present: m.presentMeetings,
      total: m.eligibleMeetings,
      perc: {
        formula: `IF(D${rIdx}>0, C${rIdx}/D${rIdx}, 0)`,
        result: calcPerc,
      },
      lastPresence: lastDateObj ?? (m.lastPresence || 'Nenhuma'),
      classification: m.context || 'Sem base',
      ...(showPhones
        ? { phone: m.phone ? sanitizeExcelString(formatarTelefoneBrasil(m.phone) || m.phone) : '—' }
        : {}),
    });

    applyExcelDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('age').alignment = { horizontal: typeof ageVal === 'number' ? 'right' : 'center', vertical: 'middle' };
    if (typeof ageVal === 'number') row.getCell('age').numFmt = '0';
    row.getCell('present').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('total').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('perc').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('lastPresence').alignment = { horizontal: 'center', vertical: 'middle' };
    if (lastDateObj) row.getCell('lastPresence').numFmt = 'dd/mm/yyyy';
    row.getCell('classification').alignment = { horizontal: 'center', vertical: 'middle' };
    if (showPhones) row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };

    const classCell = row.getCell('classification');
    if (m.context === 'Alta constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
    } else if (m.context === 'Baixa constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusWarning }, bold: true };
    } else if (m.context === 'Sem participação recente' || m.context === 'Redução recente') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
    }
  });

  const lastOrgMemberRow = sortedMembers.length + 1;
  if (sortedMembers.length > 0) {
    // Linha em branco separa dados filtráveis do rodapé
    wsPartic.addRow([]);
    const orgTotalRow = wsPartic.addRow({
      name: `Média dos Participantes (${sortedMembers.length})`,
      age: '',
      present: {
        formula: `SUBTOTAL(101, C2:C${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + m.presentMeetings, 0) / sortedMembers.length,
      },
      total: {
        formula: `SUBTOTAL(101, D2:D${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + m.eligibleMeetings, 0) / sortedMembers.length,
      },
      perc: {
        formula: `SUBTOTAL(101, E2:E${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + (m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0), 0) / sortedMembers.length,
      },
      lastPresence: '',
      classification: '',
      ...(showPhones ? { phone: '' } : {}),
    });

    applyExcelTotalRowStyle(orgTotalRow);
    orgTotalRow.getCell('present').numFmt = '#,##0.0';
    orgTotalRow.getCell('total').numFmt = '#,##0.0';
    orgTotalRow.getCell('perc').numFmt = '0.0%';
    orgTotalRow.getCell('present').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('total').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('perc').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  wsPartic.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, lastOrgMemberRow), column: wsPartic.columns.length },
  };

  // ==========================================
  // ABA 3 — HISTÓRICO DE FREQUÊNCIA
  // ==========================================
  if (data.history && data.history.dates.length > 0) {
    const dates = data.history.dates;
    const datesCount = dates.length;
    const wsHist = workbook.addWorksheet('Histórico', {
      views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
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
      wsHist.pageSetup.printTitlesColumn = 'A:A';
    }

    const formatHeaderDate = (raw: string): string => {
      try {
        if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
          return format(parseISO(raw.split('T')[0]), 'dd/MM/yyyy');
        }
        return raw;
      } catch {
        return raw;
      }
    };

    const dateColumns = dates.map((d) => ({
      header: formatHeaderDate(d),
      key: d,
      width: 13,
    }));

    wsHist.columns = [
      { header: 'Nome', key: 'name', width: 34 },
      ...dateColumns,
      { header: 'Total', key: 'total', width: 14 },
      { header: 'Percentual', key: 'perc', width: 16 },
    ];

    applyExcelHeaderStyle(wsHist.getRow(1));
    wsHist.getColumn('perc').numFmt = '0.0%';
    wsHist.getColumn('total').numFmt = '#,##0';

    const lastDateColIdx = 1 + datesCount;
    const totalColIdx = lastDateColIdx + 1;
    const percColIdx = lastDateColIdx + 2;

    const firstDateColLetter = wsHist.getColumn(2).letter;
    const lastDateColLetter = wsHist.getColumn(lastDateColIdx).letter;
    const totalColLetter = wsHist.getColumn(totalColIdx).letter;
    const percColLetter = wsHist.getColumn(percColIdx).letter;

    const sundayPresentTotals: number[] = new Array(datesCount).fill(0);
    let sumCalcPerc = 0;

    data.history.records.forEach((rec, idx) => {
      const rIdx = idx + 2;
      const rowData: any = { name: sanitizeExcelString(rec.name) };

      let presentInRow = 0;
      let eligibleInRow = 0;
      dates.forEach((d, dIdx) => {
        const val = rec.presences[d] || '-';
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
      const rangeExpr = `${firstDateColLetter}${rIdx}:${lastDateColLetter}${rIdx}`;
      const eligibleFormula = `(COUNTIF(${rangeExpr},"✓")+COUNTIF(${rangeExpr},"×"))`;

      rowData.total = {
        formula: `COUNTIF(${rangeExpr}, "✓")`,
        result: presentInRow,
      };
      rowData.perc = {
        formula: `IF(${eligibleFormula}>0, ${totalColLetter}${rIdx}/${eligibleFormula}, 0)`,
        result: calcPerc,
      };

      const row = wsHist.addRow(rowData);
      applyExcelDataRowStyle(row, idx % 2 === 1);

      row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };

      dates.forEach((d, dIdx) => {
        const cell = row.getCell(dIdx + 2);
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (cell.value === '✓') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusSuccess }, bold: true };
        } else if (cell.value === '×') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger } };
        } else if (cell.value === '-') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textMuted } };
        }
      });

      row.getCell(totalColIdx).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(percColIdx).alignment = { horizontal: 'right', vertical: 'middle' };
    });

    const lastHistRow = data.history.records.length + 1;

    if (data.history.records.length > 0 && datesCount > 0) {
      wsHist.addRow([]);
      const histTotalRow = wsHist.addRow({});
      const histTotalRowNum = histTotalRow.number;
      histTotalRow.getCell(1).value = 'Total Presentes no Domingo';

      dates.forEach((_, dIdx) => {
        const cIdx = dIdx + 2;
        const cLetter = wsHist.getColumn(cIdx).letter;
        const cell = histTotalRow.getCell(cIdx);
        cell.value = {
          formula: `COUNTIF(${cLetter}2:${cLetter}${lastHistRow}, "✓")`,
          result: sundayPresentTotals[dIdx],
        };
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });

      const avgAttendance = sundayPresentTotals.reduce((a, b) => a + b, 0) / datesCount;
      const totCell = histTotalRow.getCell(totalColIdx);
      totCell.value = {
        formula: `AVERAGE(B${histTotalRowNum}:${lastDateColLetter}${histTotalRowNum})`,
        result: avgAttendance,
      };
      totCell.numFmt = '#,##0.0';
      totCell.alignment = { horizontal: 'right', vertical: 'middle' };

      const percTotalCell = histTotalRow.getCell(percColIdx);
      percTotalCell.value = {
        formula: `SUBTOTAL(101, ${percColLetter}2:${percColLetter}${lastHistRow})`,
        result:
          datesCount > 0 && data.history.records.length > 0
            ? sumCalcPerc / data.history.records.length
            : 0,
      };
      percTotalCell.numFmt = '0.0%';
      percTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };

      applyExcelTotalRowStyle(histTotalRow);
    }

    wsHist.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, lastHistRow), column: wsHist.columns.length },
    };
  }

  // ==========================================
  // ABA 4 — ACOMPANHAMENTO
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
    { header: 'Status / Contexto', key: 'status', width: 26 },
    { header: 'Presenças', key: 'presentMeetings', width: 14 },
    { header: 'Reuniões elegíveis', key: 'eligibleMeetings', width: 18 },
    { header: 'Participação', key: 'participation', width: 16 },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: 20 }] : []),
  ];

  applyExcelHeaderStyle(wsAcomp.getRow(1));
  wsAcomp.getColumn('presentMeetings').numFmt = '#,##0';
  wsAcomp.getColumn('eligibleMeetings').numFmt = '#,##0';
  wsAcomp.getColumn('participation').numFmt = '0.0%';

  let acompCount = 0;
  data.attentionMembers.forEach((m) => {
    acompCount++;
    const rIdx = acompCount + 1;
    const rate = m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0;
    const row = wsAcomp.addRow({
      name: sanitizeExcelString(m.name),
      status: m.context || '-',
      presentMeetings: m.presentMeetings,
      eligibleMeetings: m.eligibleMeetings,
      participation: {
        formula: `IF(D${rIdx}>0, C${rIdx}/D${rIdx}, 0)`,
        result: rate,
      },
      ...(showPhones
        ? { phone: m.phone ? sanitizeExcelString(formatarTelefoneBrasil(m.phone) || m.phone) : '—' }
        : {}),
    });

    applyExcelDataRowStyle(row, acompCount % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('status').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('eligibleMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('participation').alignment = { horizontal: 'right', vertical: 'middle' };
    if (showPhones) row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };

    const statusCell = row.getCell('status');
    if (m.context === 'Sem participação recente' || m.context === 'Redução recente') {
      statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusDanger }, bold: true };
    } else if (m.context === 'Baixa constância') {
      statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.statusWarning }, bold: true };
    }
  });

  if (acompCount === 0) {
    const emptyRow = wsAcomp.addRow({
      name: 'Nenhum membro identificado com alerta de acompanhamento no período.',
      status: '',
      presentMeetings: '',
      eligibleMeetings: '',
      participation: '',
      ...(showPhones ? { phone: '' } : {}),
    });
    emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: EXCEL_COLORS.textMuted } };
  }

  wsAcomp.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, acompCount + 1), column: wsAcomp.columns.length },
  };

  return workbook;
}

export async function downloadOrganizationReportExcel(
  data: OrganizationReportData,
  fileName: string
): Promise<void> {
  const workbook = await buildOrganizationReportExcelWorkbook(data);
  await triggerExcelDownload(workbook, fileName);
}

import * as ExcelJS from 'exceljs';
import { OrganizationReportData } from '../reports/types';
import { sanitizeExcelString } from './preparers';
import { format } from 'date-fns';

/**
 * Gerador profissional de relatórios Excel de Organizações do Contagem+
 * Projetado para lideranças de organizações (Sociedade de Socorro, Quórum de Élderes,
 * Moças, Sacerdócio Aarônico e Primária).
 */
export async function buildOrganizationReportExcelWorkbook(
  data: OrganizationReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Cores da identidade visual Contagem+
  const THEME_PRIMARY = 'FF0D9488';     // Teal 600
  const THEME_HEADER_BG = 'FF0F766E';   // Teal 700
  const TEXT_DARK = 'FF0F172A';         // Slate 900
  const TEXT_MUTED = 'FF64748B';        // Slate 500
  const BG_ZEBRA = 'FFF8FAFC';          // Slate 50
  const BG_TOTAL = 'FFF1F5F9';          // Slate 100
  const BORDER_LIGHT = 'FFE2E8F0';      // Slate 200
  const BORDER_STRONG = 'FFCBD5E1';     // Slate 300
  const STATUS_SUCCESS = 'FF047857';    // Emerald 700
  const STATUS_WARNING = 'FFB45309';    // Amber 700
  const STATUS_DANGER = 'FFB91C1C';     // Red 700

  const defaultBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: BORDER_LIGHT } },
    left: { style: 'thin', color: { argb: BORDER_LIGHT } },
    bottom: { style: 'thin', color: { argb: BORDER_LIGHT } },
    right: { style: 'thin', color: { argb: BORDER_LIGHT } }
  };

  const totalBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: BORDER_STRONG } },
    left: { style: 'thin', color: { argb: BORDER_LIGHT } },
    bottom: { style: 'double', color: { argb: BORDER_STRONG } },
    right: { style: 'thin', color: { argb: BORDER_LIGHT } }
  };

  const applyHeaderStyle = (row: ExcelJS.Row, bgArgb: string = THEME_PRIMARY) => {
    row.height = 26;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFFFFFFF' }, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = defaultBorder;
    });
  };

  const applyDataRowStyle = (row: ExcelJS.Row, isEven: boolean) => {
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = defaultBorder;
      if (!cell.font) {
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_DARK } };
      }
      if (!cell.fill) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? BG_ZEBRA : 'FFFFFFFF' }
        };
      }
      if (!cell.alignment) {
        cell.alignment = { vertical: 'middle' };
      }
    });
  };

  const applyTotalRowStyle = (row: ExcelJS.Row) => {
    row.height = 22;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = totalBorder;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BG_TOTAL } };
      cell.font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_DARK }, bold: true };
      if (!cell.alignment) {
        cell.alignment = { vertical: 'middle' };
      }
    });
  };

  // ==========================================
  // ABA 1 — RESUMO DA ORGANIZAÇÃO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });

  wsResumo.getColumn('A').width = 32;
  wsResumo.getColumn('B').width = 24;
  wsResumo.getColumn('C').width = 18;

  // Cabeçalho da Organização
  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = `Contagem+ | ${data.organizationName}`;
  titleCell.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: THEME_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subTitleCell = wsResumo.getCell('A2');
  const extractionDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  subTitleCell.value = `Relatório Operacional da Liderança • Exportado em ${extractionDate}`;
  subTitleCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: TEXT_MUTED } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secId = wsResumo.getCell(`A${curRow}`);
  secId.value = 'IDENTIFICAÇÃO';
  secId.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
  curRow++;

  const metaRows = [
    { label: 'Organização:', val: data.organizationName },
    { label: 'Período analisado:', val: data.periodLabel },
  ];

  metaRows.forEach(item => {
    const lbl = wsResumo.getCell(`A${curRow}`);
    lbl.value = item.label;
    lbl.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: TEXT_DARK } };
    const val = wsResumo.getCell(`B${curRow}`);
    val.value = item.val;
    val.font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_DARK } };
    curRow++;
  });

  curRow++; // Linha em branco

  // Bloco Indicadores da Organização
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secInd = wsResumo.getCell(`A${curRow}`);
  secInd.value = 'INDICADORES DA ORGANIZAÇÃO';
  secInd.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
  curRow++;

  const indHeader = wsResumo.getRow(curRow);
  indHeader.getCell(1).value = 'Indicador';
  indHeader.getCell(2).value = 'Valor';
  applyHeaderStyle(indHeader, THEME_PRIMARY);
  curRow++;

  const maxAtt = data.maxAttendance ? `${data.maxAttendance.value} (${data.maxAttendance.date})` : '0';
  const orgIndicators = [
    { label: 'Total de membros na organização:', val: data.totalMembers, fmt: '#,##0' },
    { label: 'Participação média dominical:', val: data.averageAttendance, fmt: '#,##0.0' },
    {
      label: 'Taxa média de participação:',
      val: data.totalMembers > 0 ? data.averageAttendance / data.totalMembers : 0,
      fmt: '0.0%'
    },
    { label: 'Maior participação registrada:', val: maxAtt, fmt: undefined },
    { label: 'Reuniões dominicais analisadas:', val: data.totalEligibleMeetings, fmt: '#,##0' }
  ];

  orgIndicators.forEach((ind, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = ind.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: TEXT_DARK } };

    const valCell = row.getCell(2);
    valCell.value = ind.val;
    valCell.font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_DARK } };
    if (ind.fmt) valCell.numFmt = ind.fmt;
    valCell.alignment = { horizontal: typeof ind.val === 'number' ? 'right' : 'left', vertical: 'middle' };

    applyDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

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
      fitToHeight: 0
    }
  });

  wsPartic.pageSetup.printTitlesRow = '1:1';

  wsPartic.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Idade', key: 'age', width: 14 },
    { header: 'Domingos presentes', key: 'present', width: 20 },
    { header: 'Total reuniões', key: 'total', width: 18 },
    { header: 'Participação', key: 'perc', width: 18 },
    { header: 'Última presença', key: 'lastPresence', width: 18 },
    { header: 'Classificação', key: 'classification', width: 24 },
  ];

  applyHeaderStyle(wsPartic.getRow(1));
  wsPartic.getColumn('perc').numFmt = '0.0%';
  wsPartic.getColumn('present').numFmt = '#,##0';
  wsPartic.getColumn('total').numFmt = '#,##0';

  // Mantém todos os membros da organização (inclusive 0 presenças) ordenados por presenças e nome
  const sortedMembers = [...data.members].sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });

  sortedMembers.forEach((m, idx) => {
    const rIdx = idx + 2;
    const calcPerc = m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0;

    const row = wsPartic.addRow({
      name: sanitizeExcelString(m.name),
      age: m.ageText || '-',
      present: m.presentMeetings,
      total: m.eligibleMeetings,
      perc: {
        formula: `IF(D${rIdx}>0, C${rIdx}/D${rIdx}, 0)`,
        result: calcPerc
      },
      lastPresence: m.lastPresence || 'Nenhuma',
      classification: m.context || '-'
    });

    applyDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('age').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('present').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('total').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('perc').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('lastPresence').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('classification').alignment = { horizontal: 'center', vertical: 'middle' };

    const classCell = row.getCell('classification');
    if (m.context === 'Alta constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_SUCCESS }, bold: true };
    } else if (m.context === 'Baixa constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_WARNING }, bold: true };
    } else if (m.context === 'Sem participação recente') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER }, bold: true };
    }
  });

  const lastOrgMemberRow = sortedMembers.length + 1;
  if (sortedMembers.length > 0) {
    const orgTotalRow = wsPartic.addRow({
      name: `Média / Total da Organização (${sortedMembers.length})`,
      age: '',
      present: {
        formula: `AVERAGE(C2:C${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + m.presentMeetings, 0) / sortedMembers.length
      },
      total: {
        formula: `AVERAGE(D2:D${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + m.eligibleMeetings, 0) / sortedMembers.length
      },
      perc: {
        formula: `AVERAGE(E2:E${lastOrgMemberRow})`,
        result: sortedMembers.reduce((s, m) => s + (m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0), 0) / sortedMembers.length
      },
      lastPresence: '',
      classification: ''
    });

    applyTotalRowStyle(orgTotalRow);
    orgTotalRow.getCell('present').numFmt = '#,##0.0';
    orgTotalRow.getCell('total').numFmt = '#,##0.0';
    orgTotalRow.getCell('perc').numFmt = '0.0%';
    orgTotalRow.getCell('present').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('total').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('perc').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  wsPartic.autoFilter = 'A1:G1';

  // ==========================================
  // ABA 3 — HISTÓRICO DE FREQUÊNCIA
  // ==========================================
  if (data.history && data.history.dates.length > 0) {
    const wsHist = workbook.addWorksheet('Histórico', {
      views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0
      }
    });

    wsHist.pageSetup.printTitlesRow = '1:1';

    const dates = data.history.dates;
    const datesCount = dates.length;
    const dateColumns = dates.map(d => ({ header: d, key: d, width: 13 }));

    wsHist.columns = [
      { header: 'Nome', key: 'name', width: 34 },
      ...dateColumns,
      { header: 'Total', key: 'total', width: 14 },
      { header: 'Percentual', key: 'perc', width: 16 }
    ];

    applyHeaderStyle(wsHist.getRow(1));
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

    data.history.records.forEach((rec, idx) => {
      const rIdx = idx + 2;
      const rowData: any = { name: sanitizeExcelString(rec.name) };

      let presentInRow = 0;
      dates.forEach((d, dIdx) => {
        const val = rec.presences[d] || '-';
        rowData[d] = val;
        if (val === '✓') {
          presentInRow++;
          sundayPresentTotals[dIdx]++;
        }
      });

      const calcPerc = datesCount > 0 ? presentInRow / datesCount : 0;

      rowData.total = {
        formula: `COUNTIF(${firstDateColLetter}${rIdx}:${lastDateColLetter}${rIdx}, "✓")`,
        result: presentInRow
      };
      rowData.perc = {
        formula: `IF(${datesCount}>0, ${totalColLetter}${rIdx}/${datesCount}, 0)`,
        result: calcPerc
      };

      const row = wsHist.addRow(rowData);
      applyDataRowStyle(row, idx % 2 === 1);

      row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };

      dates.forEach((d, dIdx) => {
        const cell = row.getCell(dIdx + 2);
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (cell.value === '✓') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_SUCCESS }, bold: true };
        } else if (cell.value === '×') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER } };
        } else if (cell.value === '-') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_MUTED } };
        }
      });

      const totalCell = row.getCell(totalColIdx);
      totalCell.alignment = { horizontal: 'right', vertical: 'middle' };

      const percCell = row.getCell(percColIdx);
      percCell.alignment = { horizontal: 'right', vertical: 'middle' };
    });

    const lastHistRow = data.history.records.length + 1;

    // Linha de Totais no Rodapé por Domingo
    if (data.history.records.length > 0 && datesCount > 0) {
      const histTotalRow = wsHist.addRow({});
      histTotalRow.getCell(1).value = 'Total Presentes no Domingo';

      dates.forEach((_, dIdx) => {
        const cIdx = dIdx + 2;
        const cLetter = wsHist.getColumn(cIdx).letter;
        const cell = histTotalRow.getCell(cIdx);
        cell.value = {
          formula: `COUNTIF(${cLetter}2:${cLetter}${lastHistRow}, "✓")`,
          result: sundayPresentTotals[dIdx]
        };
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });

      const avgAttendance = sundayPresentTotals.reduce((a, b) => a + b, 0) / datesCount;
      const totCell = histTotalRow.getCell(totalColIdx);
      totCell.value = {
        formula: `AVERAGE(${totalColLetter}2:${totalColLetter}${lastHistRow})`,
        result: avgAttendance
      };
      totCell.numFmt = '#,##0.0';
      totCell.alignment = { horizontal: 'right', vertical: 'middle' };

      const percTotalCell = histTotalRow.getCell(percColIdx);
      percTotalCell.value = {
        formula: `AVERAGE(${percColLetter}2:${percColLetter}${lastHistRow})`,
        result: datesCount > 0 && data.history.records.length > 0
          ? avgAttendance / data.history.records.length
          : 0
      };
      percTotalCell.numFmt = '0.0%';
      percTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };

      applyTotalRowStyle(histTotalRow);
    }

    const lastColLetter = wsHist.getColumn(wsHist.columns.length).letter;
    wsHist.autoFilter = `A1:${lastColLetter}1`;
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
      fitToHeight: 0
    }
  });

  wsAcomp.pageSetup.printTitlesRow = '1:1';

  wsAcomp.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Status / Contexto', key: 'status', width: 26 },
    { header: 'Participação', key: 'participation', width: 20 },
    { header: 'Telefone', key: 'phone', width: 20 }
  ];

  applyHeaderStyle(wsAcomp.getRow(1));
  wsAcomp.autoFilter = 'A1:D1';

  let acompCount = 0;
  data.attentionMembers.forEach(m => {
    acompCount++;
    const row = wsAcomp.addRow({
      name: sanitizeExcelString(m.name),
      status: m.context || '-',
      participation: `${m.percentage}%`,
      phone: m.phone || '-'
    });

    applyDataRowStyle(row, acompCount % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('status').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('participation').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('phone').alignment = { horizontal: 'center', vertical: 'middle' };

    const statusCell = row.getCell('status');
    if (m.context === 'Sem participação recente' || m.context === 'Redução recente') {
      statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER }, bold: true };
    } else if (m.context === 'Baixa constância') {
      statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_WARNING }, bold: true };
    }
  });

  if (acompCount === 0) {
    const emptyRow = wsAcomp.addRow({
      name: 'Nenhum membro identificado com alerta de acompanhamento no período.',
      status: '',
      participation: '',
      phone: ''
    });
    emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: TEXT_MUTED } };
  }

  return workbook;
}

export async function downloadOrganizationReportExcel(
  data: OrganizationReportData,
  fileName: string
): Promise<void> {
  const workbook = await buildOrganizationReportExcelWorkbook(data);
  const buffer = await workbook.xlsx.writeBuffer();
  
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

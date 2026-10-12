import * as ExcelJS from 'exceljs';
import { ExcelReportData } from './types';
import { format } from 'date-fns';

/**
 * Gerador profissional de relatórios Excel do Contagem+
 * Desenvolvido segundo padrões de engenharia de dados, tipografia e design editorial:
 * - Cores da identidade visual Contagem+ (Teal #0D9488 / Slate #0F172A)
 * - Tipografia limpa, hierarquia de cabeçalhos e zebrado suave
 * - Fórmulas nativas do Excel com valores em cache para máxima compatibilidade
 * - Formatação numérica explícita (numFmt para percentuais, decimais e inteiros)
 * - Congelamento de painéis (Freeze Panes) para navegação fluida
 * - AutoFilter completo em todas as tabelas analíticas
 * - Configuração de página e impressão (Paisagem/Retrato, fitToWidth, repetição de cabeçalho)
 */

export async function buildUnitReportExcelWorkbook(
  data: ExcelReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Constantes de estilo e identidade visual Contagem+
  const THEME_PRIMARY = 'FF0D9488';     // Teal 600
  const THEME_HEADER_BG = 'FF0F766E';   // Teal 700 (maior contraste)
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
  // ABA 1 — RESUMO EXECUTIVO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });

  wsResumo.getColumn('A').width = 32;
  wsResumo.getColumn('B').width = 24;
  wsResumo.getColumn('C').width = 18;

  // Cabeçalho institucional
  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = 'Contagem+ | Relatório Analítico da Unidade';
  titleCell.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: THEME_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subTitleCell = wsResumo.getCell('A2');
  const extractionDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  subTitleCell.value = `Dados consolidados da Unidade • Exportado em ${extractionDate}`;
  subTitleCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: TEXT_MUTED } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // Bloco 1: Identificação
  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secId = wsResumo.getCell(`A${curRow}`);
  secId.value = 'IDENTIFICAÇÃO';
  secId.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
  curRow++;

  const metaRows = [
    { label: 'Unidade:', val: data.summary.unitName },
    { label: 'Período analisado:', val: data.summary.periodLabel },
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

  // Bloco 2: Indicadores Principais
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secInd = wsResumo.getCell(`A${curRow}`);
  secInd.value = 'INDICADORES PRINCIPAIS';
  secInd.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
  curRow++;

  const indHeader = wsResumo.getRow(curRow);
  indHeader.getCell(1).value = 'Indicador';
  indHeader.getCell(2).value = 'Valor';
  applyHeaderStyle(indHeader, THEME_PRIMARY);
  curRow++;

  const indicators = [
    {
      label: 'Participação média dominical:',
      val: Number(data.summary.averageAttendance) || 0,
      fmt: '#,##0.0'
    },
    {
      label: 'Maior participação registrada:',
      val: data.summary.maxAttendanceDate
        ? `${data.summary.maxAttendance} (${data.summary.maxAttendanceDate})`
        : data.summary.maxAttendance,
      fmt: undefined
    },
    {
      label: 'Reuniões analisadas no período:',
      val: data.summary.totalEligibleMeetings,
      fmt: '#,##0'
    },
    {
      label: 'Membros cadastrados na unidade:',
      val: data.summary.totalMembers,
      fmt: '#,##0'
    }
  ];

  indicators.forEach((ind, idx) => {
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

  curRow++; // Linha em branco

  // Bloco 3: Constância da Congregação
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  const secConst = wsResumo.getCell(`A${curRow}`);
  secConst.value = 'DISTRIBUIÇÃO DA CONSTÂNCIA';
  secConst.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
  curRow++;

  const constHeader = wsResumo.getRow(curRow);
  constHeader.getCell(1).value = 'Categoria';
  constHeader.getCell(2).value = 'Membros';
  constHeader.getCell(3).value = '% Congregação';
  applyHeaderStyle(constHeader, THEME_PRIMARY);
  curRow++;

  const constancyCounts: Record<string, number> = {
    'Alta constância': 0,
    'Constância variável': 0,
    'Baixa constância': 0,
    'Sem participação recente': 0
  };

  data.constancy.forEach(c => {
    if (constancyCounts[c.category] !== undefined) {
      constancyCounts[c.category]++;
    }
  });

  const totalMembersCount = data.summary.totalMembers || 1;
  const startConstRow = curRow;

  Object.entries(constancyCounts).forEach(([cat, count], idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = cat;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: TEXT_DARK } };

    const cVal = row.getCell(2);
    cVal.value = count;
    cVal.numFmt = '#,##0';
    cVal.alignment = { horizontal: 'right', vertical: 'middle' };

    const cPerc = row.getCell(3);
    cPerc.value = {
      formula: `IF($B$11>0, B${curRow}/$B$11, 0)`,
      result: totalMembersCount > 0 ? count / totalMembersCount : 0
    };
    cPerc.numFmt = '0.0%';
    cPerc.alignment = { horizontal: 'right', vertical: 'middle' };

    applyDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  // Linha de total de constância com fórmulas nativas
  const constTotalRow = wsResumo.getRow(curRow);
  constTotalRow.getCell(1).value = 'Total Classificado';
  constTotalRow.getCell(2).value = {
    formula: `SUM(B${startConstRow}:B${curRow - 1})`,
    result: Object.values(constancyCounts).reduce((a, b) => a + b, 0)
  };
  constTotalRow.getCell(2).numFmt = '#,##0';
  constTotalRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };

  constTotalRow.getCell(3).value = {
    formula: `SUM(C${startConstRow}:C${curRow - 1})`,
    result: totalMembersCount > 0 ? Object.values(constancyCounts).reduce((a, b) => a + b, 0) / totalMembersCount : 0
  };
  constTotalRow.getCell(3).numFmt = '0.0%';
  constTotalRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  applyTotalRowStyle(constTotalRow);
  curRow += 2;

  // Bloco 4: Retenção de Membros Novos (se houver)
  if (data.retention) {
    wsResumo.mergeCells(`A${curRow}:B${curRow}`);
    const secRet = wsResumo.getCell(`A${curRow}`);
    secRet.value = 'RETENÇÃO DE MEMBROS NOVOS';
    secRet.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: THEME_HEADER_BG } };
    curRow++;

    const retHeader = wsResumo.getRow(curRow);
    retHeader.getCell(1).value = 'Métrica';
    retHeader.getCell(2).value = 'Resultado';
    applyHeaderStyle(retHeader, THEME_PRIMARY);
    curRow++;

    const retItems = [
      { label: 'Taxa de Retenção:', val: (data.retention.retentionRate || 0) / 100, fmt: '0.0%' },
      { label: 'Membros Ativos:', val: data.retention.activeCount, fmt: '#,##0' },
      { label: 'Membros Inativos:', val: data.retention.inactiveCount, fmt: '#,##0' },
      { label: 'Total Batizados no Período:', val: data.retention.totalBaptized, fmt: '#,##0' },
    ];

    retItems.forEach((item, idx) => {
      const row = wsResumo.getRow(curRow);
      row.getCell(1).value = item.label;
      row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: TEXT_DARK } };

      const vCell = row.getCell(2);
      vCell.value = item.val;
      if (item.fmt) vCell.numFmt = item.fmt;
      vCell.alignment = { horizontal: 'right', vertical: 'middle' };

      applyDataRowStyle(row, idx % 2 === 1);
      curRow++;
    });
  }

  // ==========================================
  // ABA 2 — PARTICIPANTES (LISTA COMPLETA NOMINAL)
  // ==========================================
  const wsPart = workbook.addWorksheet('Participantes', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });

  wsPart.pageSetup.printTitlesRow = '1:1';

  wsPart.columns = [
    { header: 'Nome', key: 'name', width: 34 },
    { header: 'Organização', key: 'organization', width: 25 },
    { header: 'Idade', key: 'age', width: 14 },
    { header: 'Domingos presentes', key: 'presentMeetings', width: 20 },
    { header: 'Total reuniões', key: 'totalMeetings', width: 18 },
    { header: 'Participação', key: 'percentage', width: 18 },
    { header: 'Última presença', key: 'lastPresence', width: 18 },
    { header: 'Classificação', key: 'classification', width: 24 },
  ];

  applyHeaderStyle(wsPart.getRow(1));
  wsPart.getColumn('percentage').numFmt = '0.0%';
  wsPart.getColumn('presentMeetings').numFmt = '#,##0';
  wsPart.getColumn('totalMeetings').numFmt = '#,##0';

  // Ordenação inteligente: Mais presentes primeiro, depois percentual, depois ordem alfabética.
  // Todos os membros (inclusive com 0 presenças) permanecem na lista, permitindo consulta total.
  const sortedParticipants = [...data.participants].sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });

  const startPartRow = 2;
  sortedParticipants.forEach((p, idx) => {
    const rIdx = idx + startPartRow;
    const calcRate = p.totalMeetings > 0 ? p.presentMeetings / p.totalMeetings : 0;

    const row = wsPart.addRow({
      name: p.name,
      organization: p.organization,
      age: p.age,
      presentMeetings: p.presentMeetings,
      totalMeetings: p.totalMeetings,
      percentage: {
        formula: `IF(E${rIdx}>0, D${rIdx}/E${rIdx}, 0)`,
        result: calcRate
      },
      lastPresence: p.lastPresence,
      classification: p.classification
    });

    applyDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('age').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('totalMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('percentage').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('lastPresence').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('classification').alignment = { horizontal: 'center', vertical: 'middle' };

    // Cores de status suaves e profissionais
    const classCell = row.getCell('classification');
    if (p.classification === 'Alta constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_SUCCESS }, bold: true };
    } else if (p.classification === 'Baixa constância') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_WARNING }, bold: true };
    } else if (p.classification === 'Sem participação recente') {
      classCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER }, bold: true };
    }
  });

  const lastPartRow = sortedParticipants.length + 1;
  if (sortedParticipants.length > 0) {
    // Linha de Médias e Totais no rodapé com fórmulas nativas
    const partTotalRow = wsPart.addRow({
      name: `Total de Membros (${sortedParticipants.length})`,
      organization: '',
      age: '',
      presentMeetings: {
        formula: `AVERAGE(D2:D${lastPartRow})`,
        result: sortedParticipants.reduce((sum, p) => sum + p.presentMeetings, 0) / sortedParticipants.length
      },
      totalMeetings: {
        formula: `AVERAGE(E2:E${lastPartRow})`,
        result: sortedParticipants.reduce((sum, p) => sum + p.totalMeetings, 0) / sortedParticipants.length
      },
      percentage: {
        formula: `AVERAGE(F2:F${lastPartRow})`,
        result: sortedParticipants.reduce((sum, p) => sum + (p.totalMeetings > 0 ? p.presentMeetings / p.totalMeetings : 0), 0) / sortedParticipants.length
      },
      lastPresence: '',
      classification: ''
    });

    applyTotalRowStyle(partTotalRow);
    partTotalRow.getCell('presentMeetings').numFmt = '#,##0.0';
    partTotalRow.getCell('totalMeetings').numFmt = '#,##0.0';
    partTotalRow.getCell('percentage').numFmt = '0.0%';
    partTotalRow.getCell('presentMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    partTotalRow.getCell('totalMeetings').alignment = { horizontal: 'right', vertical: 'middle' };
    partTotalRow.getCell('percentage').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  wsPart.autoFilter = 'A1:H1';

  // ==========================================
  // ABA 3 — HISTÓRICO DE FREQUÊNCIA (DOMINGO A DOMINGO)
  // ==========================================
  const wsHist = workbook.addWorksheet('Histórico', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });

  wsHist.pageSetup.printTitlesRow = '1:1';

  const dateCols = data.attendanceHistory.dates.map(d => ({
    header: d,
    key: d,
    width: 13
  }));

  wsHist.columns = [
    { header: 'Nome', key: 'name', width: 32 },
    { header: 'Organização', key: 'organization', width: 24 },
    ...dateCols,
    { header: 'Total', key: 'total', width: 14 },
    { header: 'Percentual', key: 'percentage', width: 16 }
  ];

  applyHeaderStyle(wsHist.getRow(1));
  wsHist.getColumn('percentage').numFmt = '0.0%';
  wsHist.getColumn('total').numFmt = '#,##0';

  const datesCount = data.attendanceHistory.dates.length;
  const lastDateColIdx = 2 + datesCount;
  const totalColIdx = lastDateColIdx + 1;
  const percColIdx = lastDateColIdx + 2;

  const totalColLetter = wsHist.getColumn(totalColIdx).letter;
  const percColLetter = wsHist.getColumn(percColIdx).letter;
  const firstDateColLetter = datesCount > 0 ? wsHist.getColumn(3).letter : 'C';
  const lastDateColLetter = datesCount > 0 ? wsHist.getColumn(lastDateColIdx).letter : 'C';

  const sundayPresentTotals: number[] = new Array(datesCount).fill(0);

  data.attendanceHistory.records.forEach((r, idx) => {
    const rIdx = idx + 2;
    const rowData: any = {
      name: r.name,
      organization: r.organization
    };

    let presentInRow = 0;
    data.attendanceHistory.dates.forEach((d, dIdx) => {
      const val = r.dates[d] || '-';
      rowData[d] = val;
      if (val === '✓') {
        presentInRow++;
        sundayPresentTotals[dIdx]++;
      }
    });

    const calcPerc = datesCount > 0 ? presentInRow / datesCount : 0;

    // Fórmula COUNTIF dinâmica para totalizar os domingos presentes
    if (datesCount > 0) {
      rowData.total = {
        formula: `COUNTIF(${firstDateColLetter}${rIdx}:${lastDateColLetter}${rIdx}, "✓")`,
        result: presentInRow
      };
      rowData.percentage = {
        formula: `IF(${datesCount}>0, ${totalColLetter}${rIdx}/${datesCount}, 0)`,
        result: calcPerc
      };
    } else {
      rowData.total = 0;
      rowData.percentage = 0;
    }

    const row = wsHist.addRow(rowData);
    applyDataRowStyle(row, idx % 2 === 1);

    row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };

    // Estilização das marcas de frequência
    data.attendanceHistory.dates.forEach((d, dIdx) => {
      const cell = row.getCell(dIdx + 3);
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
    totalCell.numFmt = '#,##0';

    const percCell = row.getCell(percColIdx);
    percCell.alignment = { horizontal: 'right', vertical: 'middle' };
    percCell.numFmt = '0.0%';
  });

  const lastHistMemberRow = data.attendanceHistory.records.length + 1;

  // Linha de Rodapé com Totais por Domingo
  if (data.attendanceHistory.records.length > 0 && datesCount > 0) {
    const histTotalRow = wsHist.addRow({});
    histTotalRow.getCell(1).value = 'Total de Presentes no Domingo';
    histTotalRow.getCell(2).value = '';

    data.attendanceHistory.dates.forEach((_, dIdx) => {
      const cIdx = dIdx + 3;
      const cLetter = wsHist.getColumn(cIdx).letter;
      const cell = histTotalRow.getCell(cIdx);
      cell.value = {
        formula: `COUNTIF(${cLetter}2:${cLetter}${lastHistMemberRow}, "✓")`,
        result: sundayPresentTotals[dIdx]
      };
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const avgAttendance = sundayPresentTotals.reduce((a, b) => a + b, 0) / datesCount;
    const histTotCell = histTotalRow.getCell(totalColIdx);
    histTotCell.value = {
      formula: `AVERAGE(${totalColLetter}2:${totalColLetter}${lastHistMemberRow})`,
      result: avgAttendance
    };
    histTotCell.numFmt = '#,##0.0';
    histTotCell.alignment = { horizontal: 'right', vertical: 'middle' };

    const histPercCell = histTotalRow.getCell(percColIdx);
    histPercCell.value = {
      formula: `AVERAGE(${percColLetter}2:${percColLetter}${lastHistMemberRow})`,
      result: datesCount > 0 && data.attendanceHistory.records.length > 0
        ? avgAttendance / data.attendanceHistory.records.length
        : 0
    };
    histPercCell.numFmt = '0.0%';
    histPercCell.alignment = { horizontal: 'right', vertical: 'middle' };

    applyTotalRowStyle(histTotalRow);
  }

  const lastHistColLetter = wsHist.getColumn(wsHist.columns.length).letter;
  wsHist.autoFilter = `A1:${lastHistColLetter}1`;

  // ==========================================
  // ABA 4 — ORGANIZAÇÕES
  // ==========================================
  const wsOrg = workbook.addWorksheet('Organizações', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    }
  });

  wsOrg.pageSetup.printTitlesRow = '1:1';

  wsOrg.columns = [
    { header: 'Organização', key: 'organization', width: 34 },
    { header: 'Quantidade de membros', key: 'membersCount', width: 24 },
    { header: 'Média por reunião', key: 'averageAttendance', width: 22 },
    { header: 'Participação média', key: 'averagePercentage', width: 22 },
    { header: 'Status cadastral', key: 'cadastralStatus', width: 22 },
  ];

  applyHeaderStyle(wsOrg.getRow(1));
  wsOrg.getColumn('membersCount').numFmt = '#,##0';
  wsOrg.getColumn('averageAttendance').numFmt = '#,##0.0';
  wsOrg.getColumn('averagePercentage').numFmt = '0.0%';

  const orgOrder = [
    'Primária',
    'Moças',
    'Quóruns do Sacerdócio Aarônico',
    'Sociedade de Socorro',
    'Quórum de élderes',
    'Sem organização identificada'
  ];

  const sortedOrgs = [...data.organizations].sort((a, b) => {
    const idxA = orgOrder.indexOf(a.organization);
    const idxB = orgOrder.indexOf(b.organization);
    return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
  });

  sortedOrgs.forEach((org, idx) => {
    const rIdx = idx + 2;
    const isUnidentified = org.organization === 'Sem organização identificada';

    let avgVal: number | string = '-';
    let percFormulaVal: any = '-';

    if (!isUnidentified) {
      const avgNum = typeof org.averageAttendance === 'number' ? org.averageAttendance : 0;
      avgVal = avgNum;
      const rateNum = typeof org.averagePercentage === 'number'
        ? org.averagePercentage
        : (org.membersCount > 0 ? avgNum / org.membersCount : 0);

      percFormulaVal = {
        formula: `IF(B${rIdx}>0, C${rIdx}/B${rIdx}, 0)`,
        result: rateNum
      };
    }

    const row = wsOrg.addRow({
      organization: org.organization,
      membersCount: org.membersCount,
      averageAttendance: avgVal,
      averagePercentage: percFormulaVal,
      cadastralStatus: org.cadastralStatus
    });

    applyDataRowStyle(row, idx % 2 === 1);

    row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell('membersCount').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('averageAttendance').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('averagePercentage').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('cadastralStatus').alignment = { horizontal: 'center', vertical: 'middle' };

    if (org.cadastralStatus === 'Revisar cadastro') {
      row.getCell('cadastralStatus').font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_WARNING }, bold: true };
    }
  });

  const lastOrgRow = sortedOrgs.length + 1;
  if (sortedOrgs.length > 0) {
    const totalMembers = sortedOrgs.reduce((sum, o) => sum + o.membersCount, 0);
    const totalAvgAttendance = sortedOrgs.reduce((sum, o) => sum + (typeof o.averageAttendance === 'number' ? o.averageAttendance : 0), 0);
    const overallRate = totalMembers > 0 ? totalAvgAttendance / totalMembers : 0;

    const orgTotalRow = wsOrg.addRow({
      organization: 'Total Geral / Média da Unidade',
      membersCount: {
        formula: `SUM(B2:B${lastOrgRow})`,
        result: totalMembers
      },
      averageAttendance: {
        formula: `SUM(C2:C${lastOrgRow})`,
        result: totalAvgAttendance
      },
      averagePercentage: {
        formula: `IF(B${lastOrgRow + 1}>0, C${lastOrgRow + 1}/B${lastOrgRow + 1}, 0)`,
        result: overallRate
      },
      cadastralStatus: ''
    });

    applyTotalRowStyle(orgTotalRow);
    orgTotalRow.getCell('membersCount').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('averageAttendance').alignment = { horizontal: 'right', vertical: 'middle' };
    orgTotalRow.getCell('averagePercentage').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // AutoFilter corrigido para cobrir todas as 5 colunas de A1 a E1!
  wsOrg.autoFilter = 'A1:E1';

  // ==========================================
  // ABA 5 — ACOMPANHAMENTO (MEMBROS EM ATENÇÃO)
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
    { header: 'Organização', key: 'organization', width: 25 },
    { header: 'Categoria de atenção', key: 'category', width: 26 },
    { header: 'Participação no período', key: 'participation', width: 24 },
  ];

  applyHeaderStyle(wsAcomp.getRow(1));

  let acompCount = 0;
  data.followUp.forEach(f => {
    if (f.category === 'Redução recente' || f.category === 'Baixa constância' || f.category === 'Sem participação recente') {
      acompCount++;
      const row = wsAcomp.addRow(f);
      applyDataRowStyle(row, acompCount % 2 === 1);

      row.getCell('name').alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell('organization').alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell('category').alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell('participation').alignment = { horizontal: 'center', vertical: 'middle' };

      const catCell = row.getCell('category');
      if (f.category === 'Sem participação recente' || f.category === 'Redução recente') {
        catCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER }, bold: true };
      } else if (f.category === 'Baixa constância') {
        catCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_WARNING }, bold: true };
      }
    }
  });

  if (acompCount === 0) {
    const emptyRow = wsAcomp.addRow({
      name: 'Nenhum membro identificado com alerta de acompanhamento no período.',
      organization: '',
      category: '',
      participation: ''
    });
    emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: TEXT_MUTED } };
  }

  wsAcomp.autoFilter = 'A1:D1';

  // ==========================================
  // ABA 6 — RETENÇÃO DE MEMBROS NOVOS
  // ==========================================
  if (data.retention) {
    const wsRetencao = workbook.addWorksheet('Retenção de membros novos', {
      views: [{ state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'portrait',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0
      }
    });

    wsRetencao.getColumn('A').width = 34;
    wsRetencao.getColumn('B').width = 20;
    wsRetencao.getColumn('C').width = 28;
    wsRetencao.getColumn('D').width = 16;
    wsRetencao.getColumn('E').width = 20;
    wsRetencao.getColumn('F').width = 26;

    // Cabeçalho da Aba
    wsRetencao.mergeCells('A1:F1');
    const retTitle = wsRetencao.getCell('A1');
    retTitle.value = 'Contagem+ | Retenção de Membros Novos';
    retTitle.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: THEME_PRIMARY } };
    retTitle.alignment = { vertical: 'middle', horizontal: 'left' };
    wsRetencao.getRow(1).height = 26;

    // --- SEÇÃO 1: RESUMO ---
    let retCurRow = 3;
    wsRetencao.getCell(`A${retCurRow}`).value = 'Resumo';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: THEME_PRIMARY } };
    retCurRow++;

    const summaryItems = [
      { label: 'Período:', value: data.retention.periodLabel },
      { label: 'Batizados:', value: data.retention.totalBaptized },
      { label: 'Ativos:', value: data.retention.activeCount },
      { label: 'Inativos:', value: data.retention.inactiveCount },
      { label: 'Retenção:', value: `${data.retention.retentionRate}%` },
      { label: 'Critério:', value: data.retention.criteriaDescription }
    ];

    summaryItems.forEach((item, idx) => {
      const row = wsRetencao.getRow(retCurRow);
      row.getCell(1).value = item.label;
      row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: TEXT_DARK } };
      row.getCell(2).value = item.value;
      row.getCell(2).font = { name: 'Segoe UI', size: 10, color: { argb: TEXT_DARK } };
      applyDataRowStyle(row, idx % 2 === 1);
      retCurRow++;
    });

    retCurRow += 2;

    // --- SEÇÃO 2: TABELA NOMINAL ---
    wsRetencao.getCell(`A${retCurRow}`).value = 'Tabela nominal';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: THEME_PRIMARY } };
    retCurRow++;

    const nominalHeaderRow = wsRetencao.getRow(retCurRow);
    nominalHeaderRow.values = [
      'Nome',
      'Data batismo',
      'Organização',
      'Status',
      'Última presença',
      'Presenças consideradas'
    ];
    applyHeaderStyle(nominalHeaderRow, THEME_PRIMARY);
    retCurRow++;

    if (data.retention.members.length > 0) {
      data.retention.members.forEach((m, idx) => {
        const row = wsRetencao.getRow(retCurRow);
        row.values = [
          m.name,
          m.baptismDate,
          m.organization,
          m.status,
          m.lastPresence,
          m.consideredPresences
        ];
        applyDataRowStyle(row, idx % 2 === 1);

        row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'left', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

        const statusCell = row.getCell(4);
        if (m.status === 'Ativo') {
          statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_SUCCESS }, bold: true };
        } else {
          statusCell.font = { name: 'Segoe UI', size: 10, color: { argb: STATUS_DANGER }, bold: true };
        }
        retCurRow++;
      });
    } else {
      const emptyRow = wsRetencao.getRow(retCurRow);
      emptyRow.getCell(1).value = 'Nenhum membro batizado nos últimos 12 meses.';
      emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: TEXT_MUTED } };
      retCurRow++;
    }

    retCurRow += 2;

    // --- SEÇÃO 3: COORTES MENSAIS ---
    wsRetencao.getCell(`A${retCurRow}`).value = 'Tabela de coortes mensais';
    wsRetencao.getCell(`A${retCurRow}`).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: THEME_PRIMARY } };
    retCurRow++;

    const cohortHeaderRow = wsRetencao.getRow(retCurRow);
    cohortHeaderRow.values = [
      'Mês do batismo',
      'Total',
      'Ativos',
      'Inativos',
      'Retenção'
    ];
    applyHeaderStyle(cohortHeaderRow, THEME_PRIMARY);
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
          result: cRate
        };

        applyDataRowStyle(row, idx % 2 === 1);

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

      // Linha de Total Geral das Coortes
      const lastCohortDataRow = retCurRow - 1;
      const cohortTotalRow = wsRetencao.getRow(retCurRow);
      cohortTotalRow.getCell(1).value = 'Total Geral';
      cohortTotalRow.getCell(2).value = {
        formula: `SUM(B${startCohortRow}:B${lastCohortDataRow})`,
        result: data.retention.cohorts.reduce((sum, c) => sum + c.total, 0)
      };
      cohortTotalRow.getCell(3).value = {
        formula: `SUM(C${startCohortRow}:C${lastCohortDataRow})`,
        result: data.retention.cohorts.reduce((sum, c) => sum + c.active, 0)
      };
      cohortTotalRow.getCell(4).value = {
        formula: `SUM(D${startCohortRow}:D${lastCohortDataRow})`,
        result: data.retention.cohorts.reduce((sum, c) => sum + c.inactive, 0)
      };
      cohortTotalRow.getCell(5).value = {
        formula: `IF(B${retCurRow}>0, C${retCurRow}/B${retCurRow}, 0)`,
        result: data.retention.totalBaptized > 0
          ? data.retention.activeCount / data.retention.totalBaptized
          : 0
      };

      cohortTotalRow.getCell(2).numFmt = '#,##0';
      cohortTotalRow.getCell(3).numFmt = '#,##0';
      cohortTotalRow.getCell(4).numFmt = '#,##0';
      cohortTotalRow.getCell(5).numFmt = '0.0%';

      cohortTotalRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      cohortTotalRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };

      applyTotalRowStyle(cohortTotalRow);
      retCurRow++;
    } else {
      const emptyRow = wsRetencao.getRow(retCurRow);
      emptyRow.getCell(1).value = 'Nenhuma coorte com batismos no período.';
      emptyRow.getCell(1).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: TEXT_MUTED } };
      retCurRow++;
    }
  }

  return workbook;
}

export async function downloadUnitReportExcel(
  data: ExcelReportData,
  fileName: string
): Promise<void> {
  const workbook = await buildUnitReportExcelWorkbook(data);
  const buffer = await workbook.xlsx.writeBuffer();
  
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }
}

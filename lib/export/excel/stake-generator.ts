import * as ExcelJS from 'exceljs';
import { format } from 'date-fns';
import type { StakeReportData } from '../reports/stake-report';
import { sanitizeExcelString } from './preparers';
import {
  EXCEL_COLORS,
  parseIsoToExcelDate,
  applyExcelHeaderStyle,
  applyExcelDataRowStyle,
  applyExcelTotalRowStyle,
  triggerExcelDownload,
} from './styles';

const STAKE_PRIMARY = 'FF004F92'; // Azul Estaca MD3 (8,33:1 AAA em branco)
const STAKE_PRIMARY_DARK = 'FF003B6F';

/**
 * Gerador profissional de planilha analítica consolidada da Estaca (9 abas).
 * Foco analítico sem listas nominais de membros, com visão consolidada e
 * detalhamento por unidade pronto para filtros, gráficos e Tabelas Dinâmicas.
 */
export async function buildStakeReportExcelWorkbook(
  data: StakeReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };

  // Helper interno para padronizar rodapé com SUBTOTAL + AutoFilter estritamente nos dados
  const finalizeTableSheet = (
    ws: ExcelJS.Worksheet,
    lastDataRow: number,
    totalRowPayload?: Record<string, any>
  ) => {
    if (lastDataRow >= 2 && totalRowPayload) {
      ws.addRow([]);
      const totalRow = ws.addRow(totalRowPayload);
      applyExcelTotalRowStyle(totalRow);
    }
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, lastDataRow), column: ws.columns.length },
    };
  };

  // =========================================================================
  // ABA 1 — RESUMO EXECUTIVO
  // =========================================================================
  const wsResumo = workbook.addWorksheet('Resumo Executivo', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsResumo.getColumn('A').width = 36;
  wsResumo.getColumn('B').width = 24;
  wsResumo.getColumn('C').width = 18;

  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = `Contagem+ | Painel Analítico da Estaca`;
  titleCell.font = { name: 'Segoe UI', size: 15, bold: true, color: { argb: STAKE_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subCell = wsResumo.getCell('A2');
  subCell.value = `Visão consolidada por indicadores e unidades • Exportado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}`;
  subCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: EXCEL_COLORS.textMuted } };

  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'IDENTIFICAÇÃO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  [
    { label: 'Estaca:', val: sanitizeExcelString(data.stakeName) },
    { label: 'Escopo:', val: sanitizeExcelString(data.scopeLabel) },
    { label: 'Período analisado:', val: sanitizeExcelString(data.periodLabel) },
    { label: 'Unidades no recorte:', val: data.visibleUnitsCount },
  ].forEach((item) => {
    wsResumo.getCell(`A${curRow}`).value = item.label;
    wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    wsResumo.getCell(`B${curRow}`).value = item.val;
    wsResumo.getCell(`B${curRow}`).font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    curRow++;
  });

  curRow++;

  // Indicadores Principais
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'INDICADORES PRINCIPAIS';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const indHeader = wsResumo.getRow(curRow);
  indHeader.getCell(1).value = 'Indicador';
  indHeader.getCell(2).value = 'Valor';
  applyExcelHeaderStyle(indHeader, STAKE_PRIMARY);
  curRow++;

  const avgRowIdx = curRow;
  const prevAvgRowIdx = curRow + 1;
  const peakPointIso = data.evolution.find((e) => e.date === data.summary.peakDate)?.dateIso;
  const peakDateExcel = parseIsoToExcelDate(peakPointIso);

  const mainIndicators: Array<{ label: string; val: any; fmt?: string; right?: boolean }> = [
    { label: 'Participação média dominical:', val: data.summary.avg, fmt: '#,##0', right: true },
    {
      label: 'Média no período anterior:',
      val: data.summary.prevAvg ?? '—',
      fmt: data.summary.prevAvg !== null ? '#,##0' : undefined,
      right: data.summary.prevAvg !== null,
    },
    {
      label: 'Variação vs. período anterior:',
      val:
        data.summary.avgDiff !== null
          ? data.summary.avgDiff / 100
          : '—',
      fmt: data.summary.avgDiff !== null ? '+0.0%;-0.0%;0.0%' : undefined,
      right: data.summary.avgDiff !== null,
    },
    { label: 'Pessoas distintas alcançadas:', val: data.summary.unique, fmt: '#,##0', right: true },
    { label: 'Maior participação em um domingo:', val: data.summary.peakAttendance, fmt: '#,##0', right: true },
    {
      label: 'Data da maior participação:',
      val: peakDateExcel ?? (data.summary.peakDate || '—'),
      fmt: peakDateExcel ? 'dd/mm/yyyy' : undefined,
      right: Boolean(peakDateExcel),
    },
    { label: 'Domingos / reuniões analisados:', val: data.summary.sundaysCount, fmt: '#,##0', right: true },
    {
      label: 'Cobertura de lançamentos:',
      val:
        data.summary.launchCompletionRate !== null
          ? data.summary.launchCompletionRate / 100
          : '—',
      fmt: data.summary.launchCompletionRate !== null ? '0.0%' : undefined,
      right: data.summary.launchCompletionRate !== null,
    },
  ];

  mainIndicators.forEach((ind, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = ind.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    const valCell = row.getCell(2);
    valCell.value = ind.val;
    if (ind.fmt) valCell.numFmt = ind.fmt;
    valCell.alignment = { horizontal: ind.right ? 'right' : 'center', vertical: 'middle' };
    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  curRow++;

  // Distribuição de Constância
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'DISTRIBUIÇÃO DE CONSTÂNCIA';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const constHeader = wsResumo.getRow(curRow);
  constHeader.getCell(1).value = 'Categoria';
  constHeader.getCell(2).value = 'Membros';
  constHeader.getCell(3).value = '% Classificados';
  applyExcelHeaderStyle(constHeader, STAKE_PRIMARY);
  curRow++;

  const startConstRow = curRow;
  const constancyTotalRowIdx = startConstRow + 4;
  const constancyRows = [
    { label: 'Alta constância (>= 75%)', count: data.constancy.high.count },
    { label: 'Constância variável (40% a 74%)', count: data.constancy.variable.count },
    { label: 'Baixa constância (1% a 39%)', count: data.constancy.low.count },
    { label: 'Sem participação recente (0%)', count: data.constancy.noRecent.count },
  ];

  constancyRows.forEach((c, idx) => {
    const row = wsResumo.getRow(curRow);
    row.getCell(1).value = c.label;
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    row.getCell(2).value = c.count;
    row.getCell(2).numFmt = '#,##0';
    row.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(3).value = {
      formula: `IF($B$${constancyTotalRowIdx}>0, B${curRow}/$B$${constancyTotalRowIdx}, 0)`,
      result: data.constancy.totalClassified > 0 ? c.count / data.constancy.totalClassified : 0,
    };
    row.getCell(3).numFmt = '0.0%';
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    applyExcelDataRowStyle(row, idx % 2 === 1);
    curRow++;
  });

  const constTotRow = wsResumo.getRow(curRow);
  constTotRow.getCell(1).value = 'Total Classificado';
  constTotRow.getCell(2).value = {
    formula: `SUM(B${startConstRow}:B${curRow - 1})`,
    result: data.constancy.totalClassified,
  };
  constTotRow.getCell(2).numFmt = '#,##0';
  constTotRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
  constTotRow.getCell(3).value = {
    formula: `SUM(C${startConstRow}:C${curRow - 1})`,
    result: data.constancy.totalClassified > 0 ? 1 : 0,
  };
  constTotRow.getCell(3).numFmt = '0.0%';
  constTotRow.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  applyExcelTotalRowStyle(constTotRow);
  curRow++;

  const semBaseRow = wsResumo.getRow(curRow);
  semBaseRow.getCell(1).value = 'Membros sem base histórica no período';
  semBaseRow.getCell(2).value = data.constancy.membersWithoutBase;
  semBaseRow.getCell(2).numFmt = '#,##0';
  semBaseRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
  semBaseRow.getCell(3).value = '—';
  semBaseRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
  applyExcelDataRowStyle(semBaseRow, false);
  curRow += 2;

  // Bloco Retenção, Sacerdócio, Famílias, Chamados e Qualidade
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'BATISMOS, RETENÇÃO E SACERDÓCIO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const retH = wsResumo.getRow(curRow);
  retH.getCell(1).value = 'Indicador';
  retH.getCell(2).value = 'Resultado';
  applyExcelHeaderStyle(retH, STAKE_PRIMARY);
  curRow++;

  const bapRow = curRow;
  const actRow = curRow + 1;
  const menRow = curRow + 4;
  const ordRow = curRow + 5;

  const retResumoRows: Array<{ label: string; val: any; fmt?: string; right?: boolean }> = [
    { label: 'Total de batizados no recorte:', val: data.retention.totalBaptized, fmt: '#,##0', right: true },
    { label: 'Recém-conversos ativos:', val: data.retention.activeCount, fmt: '#,##0', right: true },
    { label: 'Recém-conversos inativos:', val: data.retention.inactiveCount, fmt: '#,##0', right: true },
    {
      label: 'Taxa de retenção:',
      val:
        data.retention.totalBaptized > 0
          ? {
              formula: `IF(B${bapRow}>0, B${actRow}/B${bapRow}, 0)`,
              result: data.retention.activeCount / data.retention.totalBaptized,
            }
          : '—',
      fmt: data.retention.totalBaptized > 0 ? '0.0%' : undefined,
      right: data.retention.totalBaptized > 0,
    },
    { label: 'Homens recém-conversos:', val: data.aaronicPriesthood.totalMen, fmt: '#,##0', right: true },
    { label: 'Com Sacerdócio Aarônico:', val: data.aaronicPriesthood.withPriesthoodCount, fmt: '#,##0', right: true },
    {
      label: '% com Sacerdócio Aarônico:',
      val:
        data.aaronicPriesthood.totalMen > 0
          ? {
              formula: `IF(B${menRow}>0, B${ordRow}/B${menRow}, 0)`,
              result: data.aaronicPriesthood.withPriesthoodCount / data.aaronicPriesthood.totalMen,
            }
          : '—',
      fmt: data.aaronicPriesthood.totalMen > 0 ? '0.0%' : undefined,
      right: data.aaronicPriesthood.totalMen > 0,
    },
  ];

  retResumoRows.forEach((item, idx) => {
    const r = wsResumo.getRow(curRow);
    r.getCell(1).value = item.label;
    r.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    r.getCell(2).value = item.val;
    if (item.fmt) r.getCell(2).numFmt = item.fmt;
    r.getCell(2).alignment = { horizontal: item.right ? 'right' : 'center', vertical: 'middle' };
    applyExcelDataRowStyle(r, idx % 2 === 1);
    curRow++;
  });

  curRow++;

  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'FAMÍLIAS, CHAMADOS E QUALIDADE';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const secH = wsResumo.getRow(curRow);
  secH.getCell(1).value = 'Indicador';
  secH.getCell(2).value = 'Resultado';
  applyExcelHeaderStyle(secH, STAKE_PRIMARY);
  curRow++;

  const famTotRow = curRow;
  const famPlenaRow = curRow + 1;
  const calTotRow = curRow + 3;
  const calOcupRow = curRow + 4;

  const extraResumoRows: Array<{ label: string; val: any; fmt?: string; right?: boolean }> = [
    { label: 'Famílias analisadas:', val: data.families.totalFamilies, fmt: '#,##0', right: true },
    { label: 'Famílias com presença plena:', val: data.families.plenasCount, fmt: '#,##0', right: true },
    {
      label: '% Famílias plenas:',
      val:
        data.families.totalFamilies > 0
          ? {
              formula: `IF(B${famTotRow}>0, B${famPlenaRow}/B${famTotRow}, 0)`,
              result: data.families.plenasCount / data.families.totalFamilies,
            }
          : '—',
      fmt: data.families.totalFamilies > 0 ? '0.0%' : undefined,
      right: data.families.totalFamilies > 0,
    },
    { label: 'Chamados cadastrados nas unidades:', val: data.callings.totalCallings, fmt: '#,##0', right: true },
    { label: 'Chamados ocupados nas unidades:', val: data.callings.occupiedCallings, fmt: '#,##0', right: true },
    {
      label: '% Ocupação de chamados:',
      val:
        data.callings.totalCallings > 0
          ? {
              formula: `IF(B${calTotRow}>0, B${calOcupRow}/B${calTotRow}, 0)`,
              result: data.callings.occupiedCallings / data.callings.totalCallings,
            }
          : '—',
      fmt: data.callings.totalCallings > 0 ? '0.0%' : undefined,
      right: data.callings.totalCallings > 0,
    },
    { label: 'Chamados ativos da Estaca:', val: data.callings.stakeActiveCallingsCount, fmt: '#,##0', right: true },
    { label: 'Presentes sem chamado nas unidades:', val: data.callings.presentWithoutCallingCount, fmt: '#,##0', right: true },
    { label: 'Domingos pendentes de lançamento:', val: data.quality.notRecorded, fmt: '#,##0', right: true },
  ];

  extraResumoRows.forEach((item, idx) => {
    const r = wsResumo.getRow(curRow);
    r.getCell(1).value = item.label;
    r.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    r.getCell(2).value = item.val;
    if (item.fmt) r.getCell(2).numFmt = item.fmt;
    r.getCell(2).alignment = { horizontal: item.right ? 'right' : 'center', vertical: 'middle' };
    applyExcelDataRowStyle(r, idx % 2 === 1);
    curRow++;
  });

  // =========================================================================
  // ABA 2 — VISÃO POR UNIDADE (PAINEL MESTRE COMPARATIVO)
  // =========================================================================
  const wsUnid = workbook.addWorksheet('Visão por Unidade', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 0,
      fitToHeight: 0,
    },
  });
  wsUnid.pageSetup.printTitlesRow = '1:1';
  wsUnid.pageSetup.printTitlesColumn = 'A:A';

  wsUnid.columns = [
    { header: 'Unidade', key: 'unitName', width: 28 },
    { header: 'Situação', key: 'status', width: 12 },
    { header: 'Grupos Vinc.', key: 'groups', width: 13 },
    { header: 'Reuniões', key: 'meetings', width: 12 },
    { header: 'Média', key: 'avg', width: 12 },
    { header: 'Média Ant.', key: 'prevAvg', width: 13 },
    { header: 'Variação %', key: 'avgDiff', width: 14 },
    { header: 'Distintos', key: 'unique', width: 12 },
    { header: '% Alta Const.', key: 'highConst', width: 15 },
    { header: 'Batizados', key: 'baptized', width: 12 },
    { header: '% Retenção', key: 'retPct', width: 13 },
    { header: '% Sacerdócio', key: 'aarPct', width: 14 },
    { header: '% Fam. Plenas', key: 'famPct', width: 14 },
    { header: '% Chamados', key: 'calPct', width: 14 },
    { header: 'Ausentes 4+', key: 'absent4', width: 13 },
    { header: 'Redução', key: 'drop', width: 12 },
    { header: 'Retornos', key: 'returned', width: 12 },
    { header: 'Pend. Dom.', key: 'pending', width: 13 },
  ];

  applyExcelHeaderStyle(wsUnid.getRow(1), STAKE_PRIMARY);

  data.unitParticipation.forEach((u, idx) => {
    const hasPrev = u.avgDiff !== null;

    const row = wsUnid.addRow({
      unitName: sanitizeExcelString(u.unitName),
      status: u.isActive ? 'Ativa' : 'Encerrada',
      groups: u.linkedGroupsCount,
      meetings: u.meetingsCount,
      avg: u.avg,
      prevAvg: u.prevAvg ?? '—',
      avgDiff: u.avgDiff !== null ? u.avgDiff / 100 : '—',
      unique: u.unique,
      highConst: u.highConstancyPct / 100,
      baptized: u.baptizedCount,
      retPct: u.retentionRate !== null ? u.retentionRate / 100 : '—',
      aarPct: u.aaronicPercentage !== null ? u.aaronicPercentage / 100 : '—',
      famPct: u.familiesPlenasPct !== null ? u.familiesPlenasPct / 100 : '—',
      calPct: u.callingsOccupancyPct !== null ? u.callingsOccupancyPct / 100 : '—',
      absent4: u.absent4Plus,
      drop: u.dropRecent,
      returned: u.returnedRecent,
      pending: u.notRecordedCount,
    });

    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['groups', 'meetings', 'avg', 'unique', 'baptized', 'absent4', 'drop', 'returned', 'pending'].forEach(
      (k) => {
        row.getCell(k).numFmt = '#,##0';
        row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
      }
    );
    if (u.prevAvg !== null) {
      row.getCell('prevAvg').numFmt = '#,##0';
      row.getCell('prevAvg').alignment = { horizontal: 'right', vertical: 'middle' };
    } else {
      row.getCell('prevAvg').alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.getCell('avgDiff').numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell('avgDiff').alignment = { horizontal: hasPrev ? 'right' : 'center', vertical: 'middle' };
    row.getCell('highConst').numFmt = '0.0%';
    row.getCell('highConst').alignment = { horizontal: 'right', vertical: 'middle' };
    (['retPct', 'aarPct', 'famPct', 'calPct'] as const).forEach((k) => {
      const val = row.getCell(k).value;
      if (typeof val === 'number') {
        row.getCell(k).numFmt = '0.0%';
        row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        row.getCell(k).alignment = { horizontal: 'center', vertical: 'middle' };
      }
    });
    row.getCell('status').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const lastUnidRow = data.unitParticipation.length + 1;
  finalizeTableSheet(
    wsUnid,
    lastUnidRow,
    data.unitParticipation.length > 0
      ? {
          unitName: `Totais / Médias (${data.unitParticipation.length} unid.)`,
          status: '',
          groups: {
            formula: `SUBTOTAL(109, C2:C${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.linkedGroupsCount, 0),
          },
          meetings: {
            formula: `SUBTOTAL(101, D2:D${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.meetingsCount, 0) / data.unitParticipation.length,
          },
          avg: {
            formula: `SUBTOTAL(109, E2:E${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.avg, 0),
          },
          prevAvg: '',
          avgDiff: '',
          unique: {
            formula: `SUBTOTAL(109, H2:H${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.unique, 0),
          },
          highConst: {
            formula: `SUBTOTAL(101, I2:I${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.highConstancyPct / 100, 0) / data.unitParticipation.length,
          },
          baptized: {
            formula: `SUBTOTAL(109, J2:J${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.baptizedCount, 0),
          },
          retPct: '',
          aarPct: '',
          famPct: '',
          calPct: '',
          absent4: {
            formula: `SUBTOTAL(109, O2:O${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.absent4Plus, 0),
          },
          drop: {
            formula: `SUBTOTAL(109, P2:P${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.dropRecent, 0),
          },
          returned: {
            formula: `SUBTOTAL(109, Q2:Q${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.returnedRecent, 0),
          },
          pending: {
            formula: `SUBTOTAL(109, R2:R${lastUnidRow})`,
            result: data.unitParticipation.reduce((s, u) => s + u.notRecordedCount, 0),
          },
        }
      : undefined
  );
  if (data.unitParticipation.length > 0) {
    const tr = wsUnid.getRow(lastUnidRow + 2);
    ['groups', 'avg', 'unique', 'baptized', 'absent4', 'drop', 'returned', 'pending'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    tr.getCell('meetings').numFmt = '#,##0.0';
    tr.getCell('meetings').alignment = { horizontal: 'right', vertical: 'middle' };
    tr.getCell('highConst').numFmt = '0.0%';
    tr.getCell('highConst').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // =========================================================================
  // ABA 3 — EVOLUÇÃO DOMINICAL
  // =========================================================================
  const wsEvol = workbook.addWorksheet('Evolução Dominical', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  wsEvol.pageSetup.printTitlesRow = '1:1';
  wsEvol.columns = [
    { header: 'Data', key: 'date', width: 15 },
    { header: 'Membros', key: 'members', width: 15 },
    { header: 'Visitantes', key: 'visitors', width: 15 },
    { header: 'Transmissão', key: 'online', width: 15 },
    { header: 'Total Consolidado', key: 'total', width: 18 },
    { header: 'Variação %', key: 'diff', width: 15 },
    { header: 'Unid. Lançadas', key: 'completedUnits', width: 16 },
    { header: 'Unid. Esperadas', key: 'expectedUnits', width: 16 },
    { header: 'Cobertura %', key: 'coverage', width: 15 },
    { header: 'Situação', key: 'status', width: 15 },
  ];
  applyExcelHeaderStyle(wsEvol.getRow(1), STAKE_PRIMARY);

  data.evolution.forEach((pt, idx) => {
    const rIdx = idx + 2;
    const dObj = parseIsoToExcelDate(pt.dateIso);
    const prevTot = idx > 0 ? data.evolution[idx - 1].total : 0;
    const numericOnly = Math.max(0, pt.total - (pt.members + pt.visitors + pt.online));
    const totalFormula =
      numericOnly > 0 ? `SUM(B${rIdx}:D${rIdx})+${numericOnly}` : `SUM(B${rIdx}:D${rIdx})`;
    const row = wsEvol.addRow({
      date: dObj ?? pt.date,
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
              result: prevTot > 0 ? (pt.total - prevTot) / prevTot : 0,
            }
          : '—',
      completedUnits: pt.completedUnitsCount,
      expectedUnits: pt.expectedUnitsCount,
      coverage: {
        formula: `IF(H${rIdx}>0, G${rIdx}/H${rIdx}, 0)`,
        result: pt.expectedUnitsCount > 0 ? pt.completedUnitsCount / pt.expectedUnitsCount : 0,
      },
      status: pt.isIncomplete ? 'Parcial' : 'Completa',
    });

    applyExcelDataRowStyle(row, idx % 2 === 1);
    if (dObj) row.getCell('date').numFmt = 'dd/mm/yyyy';
    row.getCell('date').alignment = { horizontal: 'center', vertical: 'middle' };
    ['members', 'visitors', 'online', 'total', 'completedUnits', 'expectedUnits'].forEach((k) => {
      row.getCell(k).numFmt = '#,##0';
      row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    row.getCell('diff').numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell('diff').alignment = { horizontal: idx > 0 ? 'right' : 'center', vertical: 'middle' };
    row.getCell('coverage').numFmt = '0.0%';
    row.getCell('coverage').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('status').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const lastEvolRow = data.evolution.length + 1;
  finalizeTableSheet(
    wsEvol,
    lastEvolRow,
    data.evolution.length > 0
      ? {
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
          completedUnits: {
            formula: `SUBTOTAL(101, G2:G${lastEvolRow})`,
            result: data.evolution.reduce((s, p) => s + p.completedUnitsCount, 0) / data.evolution.length,
          },
          expectedUnits: {
            formula: `SUBTOTAL(101, H2:H${lastEvolRow})`,
            result: data.evolution.reduce((s, p) => s + p.expectedUnitsCount, 0) / data.evolution.length,
          },
          coverage: {
            formula: `SUBTOTAL(101, I2:I${lastEvolRow})`,
            result:
              data.evolution.reduce(
                (s, p) => s + (p.expectedUnitsCount > 0 ? p.completedUnitsCount / p.expectedUnitsCount : 0),
                0
              ) / data.evolution.length,
          },
          status: '',
        }
      : undefined
  );
  if (data.evolution.length > 0) {
    const tr = wsEvol.getRow(lastEvolRow + 2);
    ['members', 'visitors', 'online', 'total', 'completedUnits', 'expectedUnits'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0.0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    tr.getCell('coverage').numFmt = '0.0%';
    tr.getCell('coverage').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // =========================================================================
  // ABA 4 — RETENÇÃO POR UNIDADE
  // =========================================================================
  const wsRetUnit = workbook.addWorksheet('Retenção por Unidade', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsRetUnit.pageSetup.printTitlesRow = '1:1';
  wsRetUnit.columns = [
    { header: 'Unidade', key: 'unitName', width: 30 },
    { header: 'Batizados', key: 'baptized', width: 14 },
    { header: 'Ativos', key: 'active', width: 14 },
    { header: 'Inativos', key: 'inactive', width: 14 },
    { header: 'Retenção %', key: 'retPct', width: 15 },
    { header: 'Homens Novos', key: 'totalMen', width: 15 },
    { header: 'Com Sacerdócio', key: 'withPriesthood', width: 18 },
    { header: 'Aguardando', key: 'withoutPriesthood', width: 15 },
    { header: 'Sacerdócio %', key: 'aarPct', width: 15 },
  ];
  applyExcelHeaderStyle(wsRetUnit.getRow(1), STAKE_PRIMARY);

  data.retention.byUnit.forEach((u, idx) => {
    const rIdx = idx + 2;
    const row = wsRetUnit.addRow({
      unitName: sanitizeExcelString(u.unitName),
      baptized: u.baptized,
      active: u.active,
      inactive: u.inactive,
      retPct:
        u.baptized > 0
          ? { formula: `IF(B${rIdx}>0, C${rIdx}/B${rIdx}, 0)`, result: u.active / u.baptized }
          : '—',
      totalMen: u.totalMen,
      withPriesthood: u.withPriesthoodCount,
      withoutPriesthood: u.withoutPriesthoodCount,
      aarPct:
        u.totalMen > 0
          ? { formula: `IF(F${rIdx}>0, G${rIdx}/F${rIdx}, 0)`, result: u.withPriesthoodCount / u.totalMen }
          : '—',
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['baptized', 'active', 'inactive', 'totalMen', 'withPriesthood', 'withoutPriesthood'].forEach((k) => {
      row.getCell(k).numFmt = '#,##0';
      row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    row.getCell('retPct').numFmt = '0.0%';
    row.getCell('retPct').alignment = { horizontal: u.baptized > 0 ? 'right' : 'center', vertical: 'middle' };
    row.getCell('aarPct').numFmt = '0.0%';
    row.getCell('aarPct').alignment = { horizontal: u.totalMen > 0 ? 'right' : 'center', vertical: 'middle' };
  });

  const lastRetUnitRow = data.retention.byUnit.length + 1;
  const retTotRowIdx = lastRetUnitRow + 2;
  const totBap = data.retention.byUnit.reduce((s, u) => s + u.baptized, 0);
  const totAct = data.retention.byUnit.reduce((s, u) => s + u.active, 0);
  const totMen = data.retention.byUnit.reduce((s, u) => s + u.totalMen, 0);
  const totOrd = data.retention.byUnit.reduce((s, u) => s + u.withPriesthoodCount, 0);

  finalizeTableSheet(
    wsRetUnit,
    lastRetUnitRow,
    data.retention.byUnit.length > 0
      ? {
          unitName: 'Total Consolidado',
          baptized: { formula: `SUBTOTAL(109, B2:B${lastRetUnitRow})`, result: totBap },
          active: { formula: `SUBTOTAL(109, C2:C${lastRetUnitRow})`, result: totAct },
          inactive: {
            formula: `SUBTOTAL(109, D2:D${lastRetUnitRow})`,
            result: data.retention.byUnit.reduce((s, u) => s + u.inactive, 0),
          },
          retPct: {
            formula: `IF(B${retTotRowIdx}>0, C${retTotRowIdx}/B${retTotRowIdx}, 0)`,
            result: totBap > 0 ? totAct / totBap : 0,
          },
          totalMen: { formula: `SUBTOTAL(109, F2:F${lastRetUnitRow})`, result: totMen },
          withPriesthood: { formula: `SUBTOTAL(109, G2:G${lastRetUnitRow})`, result: totOrd },
          withoutPriesthood: {
            formula: `SUBTOTAL(109, H2:H${lastRetUnitRow})`,
            result: data.retention.byUnit.reduce((s, u) => s + u.withoutPriesthoodCount, 0),
          },
          aarPct: {
            formula: `IF(F${retTotRowIdx}>0, G${retTotRowIdx}/F${retTotRowIdx}, 0)`,
            result: totMen > 0 ? totOrd / totMen : 0,
          },
        }
      : undefined
  );
  if (data.retention.byUnit.length > 0) {
    const tr = wsRetUnit.getRow(retTotRowIdx);
    ['baptized', 'active', 'inactive', 'totalMen', 'withPriesthood', 'withoutPriesthood'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    ['retPct', 'aarPct'].forEach((k) => {
      tr.getCell(k).numFmt = '0.0%';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
  }

  // =========================================================================
  // ABA 5 — COORTES DE BATISMO
  // =========================================================================
  const wsCohorts = workbook.addWorksheet('Coortes de Batismo', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsCohorts.pageSetup.printTitlesRow = '1:1';
  wsCohorts.columns = [
    { header: 'Mês do Batismo', key: 'monthName', width: 26 },
    { header: 'Total Batizados', key: 'total', width: 18 },
    { header: 'Ativos', key: 'active', width: 14 },
    { header: 'Inativos', key: 'inactive', width: 14 },
    { header: 'Retenção %', key: 'rate', width: 16 },
  ];
  applyExcelHeaderStyle(wsCohorts.getRow(1), STAKE_PRIMARY);

  data.retention.monthlyCohorts.forEach((c, idx) => {
    const rIdx = idx + 2;
    const row = wsCohorts.addRow({
      monthName: c.monthName,
      total: c.totalBaptized,
      active: c.activeCount,
      inactive: c.inactiveCount,
      rate: {
        formula: `IF(B${rIdx}>0, C${rIdx}/B${rIdx}, 0)`,
        result: c.totalBaptized > 0 ? c.activeCount / c.totalBaptized : 0,
      },
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['total', 'active', 'inactive'].forEach((k) => {
      row.getCell(k).numFmt = '#,##0';
      row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    row.getCell('rate').numFmt = '0.0%';
    row.getCell('rate').alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const lastCohortRow = data.retention.monthlyCohorts.length + 1;
  const cohortTotRowIdx = lastCohortRow + 2;
  const cTotBap = data.retention.monthlyCohorts.reduce((s, c) => s + c.totalBaptized, 0);
  const cTotAct = data.retention.monthlyCohorts.reduce((s, c) => s + c.activeCount, 0);
  const cTotInact = data.retention.monthlyCohorts.reduce((s, c) => s + c.inactiveCount, 0);

  finalizeTableSheet(
    wsCohorts,
    lastCohortRow,
    data.retention.monthlyCohorts.length > 0
      ? {
          monthName: 'Total Geral das Coortes',
          total: { formula: `SUBTOTAL(109, B2:B${lastCohortRow})`, result: cTotBap },
          active: { formula: `SUBTOTAL(109, C2:C${lastCohortRow})`, result: cTotAct },
          inactive: { formula: `SUBTOTAL(109, D2:D${lastCohortRow})`, result: cTotInact },
          rate: {
            formula: `IF(B${cohortTotRowIdx}>0, C${cohortTotRowIdx}/B${cohortTotRowIdx}, 0)`,
            result: cTotBap > 0 ? cTotAct / cTotBap : 0,
          },
        }
      : undefined
  );
  if (data.retention.monthlyCohorts.length > 0) {
    const tr = wsCohorts.getRow(cohortTotRowIdx);
    ['total', 'active', 'inactive'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    tr.getCell('rate').numFmt = '0.0%';
    tr.getCell('rate').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // =========================================================================
  // ABA 6 — ORGANIZAÇÕES POR UNIDADE (RELACIONAL P/ TABELA DINÂMICA)
  // =========================================================================
  const wsOrgs = workbook.addWorksheet('Organizações por Unidade', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsOrgs.pageSetup.printTitlesRow = '1:1';
  wsOrgs.columns = [
    { header: 'Unidade', key: 'unitName', width: 28 },
    { header: 'Organização', key: 'organization', width: 32 },
    { header: 'Membros', key: 'totalMembers', width: 14 },
    { header: 'Média por Reunião', key: 'avg', width: 18 },
    { header: 'Participação Média %', key: 'percent', width: 20 },
  ];
  applyExcelHeaderStyle(wsOrgs.getRow(1), STAKE_PRIMARY);

  data.organizations.flatByUnit.forEach((o, idx) => {
    const rIdx = idx + 2;
    const row = wsOrgs.addRow({
      unitName: sanitizeExcelString(o.unitName),
      organization: o.organizationName,
      totalMembers: o.totalMembers,
      avg: o.avg,
      percent: {
        formula: `IF(C${rIdx}>0, D${rIdx}/C${rIdx}, 0)`,
        result: o.totalMembers > 0 ? o.avg / o.totalMembers : 0,
      },
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    row.getCell('totalMembers').numFmt = '#,##0';
    row.getCell('totalMembers').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('avg').numFmt = '#,##0';
    row.getCell('avg').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('percent').numFmt = '0.0%';
    row.getCell('percent').alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const lastOrgRow = data.organizations.flatByUnit.length + 1;
  const orgTotRowIdx = lastOrgRow + 2;
  const oTotMem = data.organizations.flatByUnit.reduce((s, o) => s + o.totalMembers, 0);
  const oTotAvg = data.organizations.flatByUnit.reduce((s, o) => s + o.avg, 0);

  finalizeTableSheet(
    wsOrgs,
    lastOrgRow,
    data.organizations.flatByUnit.length > 0
      ? {
          unitName: 'Total / Média Geral',
          organization: '',
          totalMembers: { formula: `SUBTOTAL(109, C2:C${lastOrgRow})`, result: oTotMem },
          avg: { formula: `SUBTOTAL(109, D2:D${lastOrgRow})`, result: oTotAvg },
          percent: {
            formula: `IF(C${orgTotRowIdx}>0, D${orgTotRowIdx}/C${orgTotRowIdx}, 0)`,
            result: oTotMem > 0 ? oTotAvg / oTotMem : 0,
          },
        }
      : undefined
  );
  if (data.organizations.flatByUnit.length > 0) {
    const tr = wsOrgs.getRow(orgTotRowIdx);
    tr.getCell('totalMembers').numFmt = '#,##0';
    tr.getCell('totalMembers').alignment = { horizontal: 'right', vertical: 'middle' };
    tr.getCell('avg').numFmt = '#,##0';
    tr.getCell('avg').alignment = { horizontal: 'right', vertical: 'middle' };
    tr.getCell('percent').numFmt = '0.0%';
    tr.getCell('percent').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // =========================================================================
  // ABA 7 — GRUPOS FAMILIARES
  // =========================================================================
  const wsFam = workbook.addWorksheet('Grupos Familiares', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsFam.pageSetup.printTitlesRow = '1:1';
  wsFam.columns = [
    { header: 'Unidade', key: 'unitName', width: 28 },
    { header: 'Famílias Cad.', key: 'reg', width: 15 },
    { header: 'Famílias Analis.', key: 'tot', width: 16 },
    { header: 'Integrantes', key: 'members', width: 14 },
    { header: 'Plenas', key: 'plenas', width: 12 },
    { header: 'Parciais', key: 'parciais', width: 12 },
    { header: 'Ausentes', key: 'ausentes', width: 12 },
    { header: '% Plenas', key: 'plenasPct', width: 13 },
    { header: '% Parciais', key: 'parciaisPct', width: 13 },
    { header: '% Ausentes', key: 'ausentesPct', width: 13 },
    { header: 'Situação', key: 'status', width: 24 },
  ];
  applyExcelHeaderStyle(wsFam.getRow(1), STAKE_PRIMARY);

  data.families.byUnit.forEach((f, idx) => {
    const rIdx = idx + 2;
    const statusText =
      f.totalFamilies > 0
        ? 'Analisada no período'
        : f.registeredFamiliesCount === 0
          ? 'Sem famílias cadastradas'
          : 'Sem reuniões no período';
    const row = wsFam.addRow({
      unitName: sanitizeExcelString(f.unitName),
      reg: f.registeredFamiliesCount,
      tot: f.totalFamilies,
      members: f.totalMembers,
      plenas: f.plenasCount,
      parciais: f.parciaisCount,
      ausentes: f.ausentesCount,
      plenasPct: {
        formula: `IF(C${rIdx}>0, E${rIdx}/C${rIdx}, 0)`,
        result: f.totalFamilies > 0 ? f.plenasCount / f.totalFamilies : 0,
      },
      parciaisPct: {
        formula: `IF(C${rIdx}>0, F${rIdx}/C${rIdx}, 0)`,
        result: f.totalFamilies > 0 ? f.parciaisCount / f.totalFamilies : 0,
      },
      ausentesPct: {
        formula: `IF(C${rIdx}>0, G${rIdx}/C${rIdx}, 0)`,
        result: f.totalFamilies > 0 ? f.ausentesCount / f.totalFamilies : 0,
      },
      status: statusText,
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['reg', 'tot', 'members', 'plenas', 'parciais', 'ausentes'].forEach((k) => {
      row.getCell(k).numFmt = '#,##0';
      row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    ['plenasPct', 'parciaisPct', 'ausentesPct'].forEach((k) => {
      row.getCell(k).numFmt = '0.0%';
      row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    row.getCell('status').alignment = { horizontal: 'left', vertical: 'middle' };
  });

  const lastFamRow = data.families.byUnit.length + 1;
  const famTotRowIdx = lastFamRow + 2;
  const fTot = data.families.byUnit.reduce((s, f) => s + f.totalFamilies, 0);
  const fPl = data.families.byUnit.reduce((s, f) => s + f.plenasCount, 0);
  const fPa = data.families.byUnit.reduce((s, f) => s + f.parciaisCount, 0);
  const fAu = data.families.byUnit.reduce((s, f) => s + f.ausentesCount, 0);

  finalizeTableSheet(
    wsFam,
    lastFamRow,
    data.families.byUnit.length > 0
      ? {
          unitName: 'Total Consolidado',
          reg: {
            formula: `SUBTOTAL(109, B2:B${lastFamRow})`,
            result: data.families.byUnit.reduce((s, f) => s + f.registeredFamiliesCount, 0),
          },
          tot: { formula: `SUBTOTAL(109, C2:C${lastFamRow})`, result: fTot },
          members: {
            formula: `SUBTOTAL(109, D2:D${lastFamRow})`,
            result: data.families.byUnit.reduce((s, f) => s + f.totalMembers, 0),
          },
          plenas: { formula: `SUBTOTAL(109, E2:E${lastFamRow})`, result: fPl },
          parciais: { formula: `SUBTOTAL(109, F2:F${lastFamRow})`, result: fPa },
          ausentes: { formula: `SUBTOTAL(109, G2:G${lastFamRow})`, result: fAu },
          plenasPct: {
            formula: `IF(C${famTotRowIdx}>0, E${famTotRowIdx}/C${famTotRowIdx}, 0)`,
            result: fTot > 0 ? fPl / fTot : 0,
          },
          parciaisPct: {
            formula: `IF(C${famTotRowIdx}>0, F${famTotRowIdx}/C${famTotRowIdx}, 0)`,
            result: fTot > 0 ? fPa / fTot : 0,
          },
          ausentesPct: {
            formula: `IF(C${famTotRowIdx}>0, G${famTotRowIdx}/C${famTotRowIdx}, 0)`,
            result: fTot > 0 ? fAu / fTot : 0,
          },
          status: '',
        }
      : undefined
  );
  if (data.families.byUnit.length > 0) {
    const tr = wsFam.getRow(famTotRowIdx);
    ['reg', 'tot', 'members', 'plenas', 'parciais', 'ausentes'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    ['plenasPct', 'parciaisPct', 'ausentesPct'].forEach((k) => {
      tr.getCell(k).numFmt = '0.0%';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
  }

  // =========================================================================
  // ABA 8 — CHAMADOS
  // =========================================================================
  const wsCal = workbook.addWorksheet('Chamados', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsCal.pageSetup.printTitlesRow = '1:1';
  wsCal.columns = [
    { header: 'Unidade', key: 'unitName', width: 28 },
    { header: 'Total Chamados', key: 'total', width: 16 },
    { header: 'Ocupados', key: 'occupied', width: 14 },
    { header: 'Em Aberto', key: 'vacant', width: 14 },
    { header: 'Ocupação %', key: 'rate', width: 15 },
    { header: 'Membros c/ Chamado', key: 'withCalling', width: 20 },
    { header: 'Múltiplos Chamados', key: 'multiple', width: 20 },
    { header: 'Presentes s/ Chamado', key: 'withoutCalling', width: 22 },
    { header: 'Distintos Presentes', key: 'unique', width: 20 },
  ];
  applyExcelHeaderStyle(wsCal.getRow(1), STAKE_PRIMARY);

  data.callings.byUnit.forEach((c, idx) => {
    const rIdx = idx + 2;
    const row = wsCal.addRow({
      unitName: sanitizeExcelString(c.unitName),
      total: c.totalCallings,
      occupied: c.occupiedCallings,
      vacant: c.vacantCallings,
      rate: {
        formula: `IF(B${rIdx}>0, C${rIdx}/B${rIdx}, 0)`,
        result: c.totalCallings > 0 ? c.occupiedCallings / c.totalCallings : 0,
      },
      withCalling: c.membersWithCallingCount,
      multiple: c.membersWithMultipleCallingsCount,
      withoutCalling: c.presentWithoutCallingCount,
      unique: c.uniquePresentMembers,
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['total', 'occupied', 'vacant', 'withCalling', 'multiple', 'withoutCalling', 'unique'].forEach(
      (k) => {
        row.getCell(k).numFmt = '#,##0';
        row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
      }
    );
    row.getCell('rate').numFmt = '0.0%';
    row.getCell('rate').alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const lastCalRow = data.callings.byUnit.length + 1;
  const calTotRowIdx = lastCalRow + 2;
  const cTotAll = data.callings.byUnit.reduce((s, c) => s + c.totalCallings, 0);
  const cTotOc = data.callings.byUnit.reduce((s, c) => s + c.occupiedCallings, 0);

  finalizeTableSheet(
    wsCal,
    lastCalRow,
    data.callings.byUnit.length > 0
      ? {
          unitName: 'Total das Unidades',
          total: { formula: `SUBTOTAL(109, B2:B${lastCalRow})`, result: cTotAll },
          occupied: { formula: `SUBTOTAL(109, C2:C${lastCalRow})`, result: cTotOc },
          vacant: {
            formula: `SUBTOTAL(109, D2:D${lastCalRow})`,
            result: data.callings.byUnit.reduce((s, c) => s + c.vacantCallings, 0),
          },
          rate: {
            formula: `IF(B${calTotRowIdx}>0, C${calTotRowIdx}/B${calTotRowIdx}, 0)`,
            result: cTotAll > 0 ? cTotOc / cTotAll : 0,
          },
          withCalling: {
            formula: `SUBTOTAL(109, F2:F${lastCalRow})`,
            result: data.callings.byUnit.reduce((s, c) => s + c.membersWithCallingCount, 0),
          },
          multiple: {
            formula: `SUBTOTAL(109, G2:G${lastCalRow})`,
            result: data.callings.byUnit.reduce((s, c) => s + c.membersWithMultipleCallingsCount, 0),
          },
          withoutCalling: {
            formula: `SUBTOTAL(109, H2:H${lastCalRow})`,
            result: data.callings.byUnit.reduce((s, c) => s + c.presentWithoutCallingCount, 0),
          },
          unique: {
            formula: `SUBTOTAL(109, I2:I${lastCalRow})`,
            result: data.callings.byUnit.reduce((s, c) => s + c.uniquePresentMembers, 0),
          },
        }
      : undefined
  );
  if (data.callings.byUnit.length > 0) {
    const tr = wsCal.getRow(calTotRowIdx);
    ['total', 'occupied', 'vacant', 'withCalling', 'multiple', 'withoutCalling', 'unique'].forEach((k) => {
      tr.getCell(k).numFmt = '#,##0';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    tr.getCell('rate').numFmt = '0.0%';
    tr.getCell('rate').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  wsCal.addRow([]);
  const stakeCalRow = wsCal.addRow({
    unitName: 'Chamados Ativos da Estaca (Presidência / Conselhos)',
    total: data.callings.stakeActiveCallingsCount,
    occupied: data.callings.stakeActiveCallingsCount,
  });
  applyExcelDataRowStyle(stakeCalRow, false);
  stakeCalRow.getCell('total').numFmt = '#,##0';
  stakeCalRow.getCell('occupied').numFmt = '#,##0';

  // =========================================================================
  // ABA 9 — CONSTÂNCIA E QUALIDADE
  // =========================================================================
  const wsQual = workbook.addWorksheet('Constância e Qualidade', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 0, fitToHeight: 0 },
  });
  wsQual.pageSetup.printTitlesRow = '1:1';
  wsQual.pageSetup.printTitlesColumn = 'A:A';
  wsQual.columns = [
    { header: 'Unidade', key: 'unitName', width: 28 },
    { header: 'Alta Const.', key: 'high', width: 13 },
    { header: 'Variável', key: 'variable', width: 12 },
    { header: 'Baixa', key: 'low', width: 12 },
    { header: 'Sem Part.', key: 'noRecent', width: 13 },
    { header: 'Total Classif.', key: 'classified', width: 15 },
    { header: '% Alta Const.', key: 'highPct', width: 15 },
    { header: 'Registradas', key: 'completed', width: 14 },
    { header: 'Sem Reunião', key: 'noMeeting', width: 14 },
    { header: 'Não Registradas', key: 'notRecorded', width: 17 },
    { header: 'Cobertura %', key: 'covPct', width: 14 },
    { header: 'Dif. Manual', key: 'avgDiff', width: 14 },
    { header: 'Parciais', key: 'partial', width: 13 },
    { header: 'Pares de contagem', key: 'manualComparisons', width: 17 },
    { header: 'Soma das diferenças', key: 'manualDifferenceSum', width: 18 },
  ];
  applyExcelHeaderStyle(wsQual.getRow(1), STAKE_PRIMARY);

  const qualByUnitMap = new Map(data.quality.byUnit.map((q) => [q.unitId, q]));
  const constByUnitMap = new Map(data.constancy.byUnit.map((c) => [c.unitId, c]));
  const cqRows = data.unitParticipation.map((u) => ({
    unitId: u.unitId,
    unitName: u.unitName,
    c: constByUnitMap.get(u.unitId),
    q: qualByUnitMap.get(u.unitId),
  }));

  cqRows.forEach((item, idx) => {
    const rIdx = idx + 2;
    const high = item.c?.highCount ?? 0;
    const variable = item.c?.variableCount ?? 0;
    const low = item.c?.lowCount ?? 0;
    const noRecent = item.c?.noRecentCount ?? 0;
    const classified = high + variable + low + noRecent;
    const completed = item.q?.completed ?? 0;
    const noMeeting = item.q?.noMeeting ?? 0;
    const notRecorded = item.q?.notRecorded ?? 0;
    const slots = completed + noMeeting + notRecorded;
    const partial = item.q?.partial ?? 0;

    const row = wsQual.addRow({
      unitName: sanitizeExcelString(item.unitName),
      high,
      variable,
      low,
      noRecent,
      classified: { formula: `SUM(B${rIdx}:E${rIdx})`, result: classified },
      highPct: {
        formula: `IF(F${rIdx}>0, B${rIdx}/F${rIdx}, 0)`,
        result: classified > 0 ? high / classified : 0,
      },
      completed,
      noMeeting,
      notRecorded,
      covPct:
        slots > 0
          ? {
              formula: `IF((H${rIdx}+I${rIdx}+J${rIdx})>0, (H${rIdx}+I${rIdx}-M${rIdx})/(H${rIdx}+I${rIdx}+J${rIdx}), 0)`,
              result: (completed + noMeeting - partial) / slots,
            }
          : '—',
      avgDiff: item.q?.avgDifference ?? '—',
      partial,
      manualComparisons: item.q?.manualComparisons ?? 0,
      manualDifferenceSum: item.q?.manualDifferenceSum ?? 0,
    });
    applyExcelDataRowStyle(row, idx % 2 === 1);
    ['high', 'variable', 'low', 'noRecent', 'classified', 'completed', 'noMeeting', 'notRecorded'].forEach(
      (k) => {
        row.getCell(k).numFmt = '#,##0';
        row.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
      }
    );
    row.getCell('highPct').numFmt = '0.0%';
    row.getCell('highPct').alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell('covPct').numFmt = '0.0%';
    row.getCell('covPct').alignment = { horizontal: slots > 0 ? 'right' : 'center', vertical: 'middle' };
    row.getCell('avgDiff').numFmt = '#,##0.0';
    row.getCell('avgDiff').alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const lastQualRow = cqRows.length + 1;
  const qualTotRowIdx = lastQualRow + 2;
  const sumHigh = cqRows.reduce((s, i) => s + (i.c?.highCount ?? 0), 0);
  const sumVar = cqRows.reduce((s, i) => s + (i.c?.variableCount ?? 0), 0);
  const sumLow = cqRows.reduce((s, i) => s + (i.c?.lowCount ?? 0), 0);
  const sumNoRec = cqRows.reduce((s, i) => s + (i.c?.noRecentCount ?? 0), 0);
  const sumClass = sumHigh + sumVar + sumLow + sumNoRec;
  const sumComp = cqRows.reduce((s, i) => s + (i.q?.completed ?? 0), 0);
  const sumNoMeet = cqRows.reduce((s, i) => s + (i.q?.noMeeting ?? 0), 0);
  const sumNotRec = cqRows.reduce((s, i) => s + (i.q?.notRecorded ?? 0), 0);
  const sumSlots = sumComp + sumNoMeet + sumNotRec;
  const sumPartial = cqRows.reduce((sum, item) => sum + (item.q?.partial ?? 0), 0);
  const sumManualPairs = cqRows.reduce((sum, item) => sum + (item.q?.manualComparisons ?? 0), 0);
  const sumManualDiff = cqRows.reduce((sum, item) => sum + (item.q?.manualDifferenceSum ?? 0), 0);

  finalizeTableSheet(
    wsQual,
    lastQualRow,
    cqRows.length > 0
      ? {
          unitName: 'Total Consolidado',
          high: { formula: `SUBTOTAL(109, B2:B${lastQualRow})`, result: sumHigh },
          variable: { formula: `SUBTOTAL(109, C2:C${lastQualRow})`, result: sumVar },
          low: { formula: `SUBTOTAL(109, D2:D${lastQualRow})`, result: sumLow },
          noRecent: { formula: `SUBTOTAL(109, E2:E${lastQualRow})`, result: sumNoRec },
          classified: { formula: `SUBTOTAL(109, F2:F${lastQualRow})`, result: sumClass },
          highPct: {
            formula: `IF(F${qualTotRowIdx}>0, B${qualTotRowIdx}/F${qualTotRowIdx}, 0)`,
            result: sumClass > 0 ? sumHigh / sumClass : 0,
          },
          completed: { formula: `SUBTOTAL(109, H2:H${lastQualRow})`, result: sumComp },
          noMeeting: { formula: `SUBTOTAL(109, I2:I${lastQualRow})`, result: sumNoMeet },
          notRecorded: { formula: `SUBTOTAL(109, J2:J${lastQualRow})`, result: sumNotRec },
          covPct: {
            formula: `IF((H${qualTotRowIdx}+I${qualTotRowIdx}+J${qualTotRowIdx})>0, (H${qualTotRowIdx}+I${qualTotRowIdx}-M${qualTotRowIdx})/(H${qualTotRowIdx}+I${qualTotRowIdx}+J${qualTotRowIdx}), 0)`,
            result: sumSlots > 0 ? (sumComp + sumNoMeet - sumPartial) / sumSlots : 0,
          },
          partial: { formula: `SUBTOTAL(109, M2:M${lastQualRow})`, result: sumPartial },
          manualComparisons: { formula: `SUBTOTAL(109, N2:N${lastQualRow})`, result: sumManualPairs },
          manualDifferenceSum: { formula: `SUBTOTAL(109, O2:O${lastQualRow})`, result: sumManualDiff },
          avgDiff: {
            formula: `IF(N${qualTotRowIdx}>0, O${qualTotRowIdx}/N${qualTotRowIdx}, "—")`,
            result: sumManualPairs > 0 ? sumManualDiff / sumManualPairs : '—',
          },
        }
      : undefined
  );
  if (cqRows.length > 0) {
    const tr = wsQual.getRow(qualTotRowIdx);
    ['high', 'variable', 'low', 'noRecent', 'classified', 'completed', 'noMeeting', 'notRecorded'].forEach(
      (k) => {
        tr.getCell(k).numFmt = '#,##0';
        tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
      }
    );
    ['highPct', 'covPct'].forEach((k) => {
      tr.getCell(k).numFmt = '0.0%';
      tr.getCell(k).alignment = { horizontal: 'right', vertical: 'middle' };
    });
    tr.getCell('avgDiff').numFmt = '#,##0.0';
    tr.getCell('avgDiff').alignment = { horizontal: 'right', vertical: 'middle' };
  }

  return workbook;
}

export async function downloadStakeReportExcel(
  data: StakeReportData,
  fileName: string
): Promise<void> {
  const workbook = await buildStakeReportExcelWorkbook(data);
  await triggerExcelDownload(workbook, fileName);
}

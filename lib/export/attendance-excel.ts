import ExcelJS from 'exceljs';
import { AttendanceReportData } from './attendance-report-data';
import { format, parseISO } from 'date-fns';
import { normalizeUnitSlug } from '../utils/string';
import { ptBR } from 'date-fns/locale';
import { formatarTelefoneBrasil } from '../utils/phone';
import { sanitizeExcelString } from './excel/preparers';

interface ExportOptions {
  includeNotes: boolean;
  includeNominalList: boolean;
  includePhone: boolean;
  includeDetailedFollowUp?: boolean;
}

export async function generateAttendanceExcel(report: AttendanceReportData, options: ExportOptions, unitName: string): Promise<ExcelJS.Buffer> {
  const workbook = new ExcelJS.Workbook();
  
  workbook.creator = 'Contagem+ Gestão Eclesiástica';
  workbook.title = `Relatório de Frequência - ${unitName}`;
  workbook.subject = 'Relatório interno de apoio da liderança da reunião sacramental';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Cores Oficiais do Design System Contagem+ (ARGB para ExcelJS)
  const colors = {
    primary: 'FF008374',          // #008374 Turquesa institucional Contagem+
    primaryDark: 'FF006C5F',      // #006C5F Turquesa profundo
    primaryContainer: 'FFE6F4F1', // #E6F4F1 Fundo suave turquesa
    headerBg: 'FF008374',         // Cabeçalhos de tabelas
    headerSecondary: 'FF49454F',  // Cabeçalhos secundários
    surface: 'FFFFFFFF',          // Branco puro
    surfaceLow: 'FFF8FAFC',       // #F8FAFC Fundo de linhas zebradas
    surfaceAlt: 'FFF1F5F9',       // #F1F5F9 Fundo neutro
    onSurface: 'FF1C1B1F',        // #1C1B1F Texto principal
    onSurfaceVariant: 'FF49454F', // #49454F Texto secundário
    borderLight: 'FFE2E8F0',      // #E2E8F0 Borda suave
    borderMedium: 'FFCBD5E1',     // #CBD5E1 Borda média
    white: 'FFFFFFFF',
    successText: 'FF166534',
    errorText: 'FF991B1B'
  };

  const createThinBorder = (): Partial<ExcelJS.Borders> => ({
    top: { style: 'thin', color: { argb: colors.borderLight } },
    left: { style: 'thin', color: { argb: colors.borderLight } },
    bottom: { style: 'thin', color: { argb: colors.borderLight } },
    right: { style: 'thin', color: { argb: colors.borderLight } }
  });

  const createHeaderStyle = (cell: ExcelJS.Cell, bg = colors.headerBg) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.font = { color: { argb: colors.white }, bold: true, name: 'Calibri', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: colors.primaryDark } },
      bottom: { style: 'medium', color: { argb: colors.primaryDark } },
      left: { style: 'thin', color: { argb: colors.primaryDark } },
      right: { style: 'thin', color: { argb: colors.primaryDark } }
    };
  };

  const createSectionTitleStyle = (cell: ExcelJS.Cell) => {
    cell.font = { color: { argb: colors.primaryDark }, bold: true, name: 'Calibri', size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  };
  
  const createTextStyle = (cell: ExcelJS.Cell, bold = false, align: 'left' | 'center' | 'right' = 'left') => {
    cell.font = { color: { argb: colors.onSurface }, bold, name: 'Calibri', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: align };
    cell.border = createThinBorder();
  };

  const createNumberStyle = (cell: ExcelJS.Cell, bold = false, formatStr = '#,##0') => {
    cell.font = { color: { argb: colors.onSurface }, bold, name: 'Calibri', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
    cell.numFmt = formatStr;
    cell.border = createThinBorder();
  };

  const rawDateStr = format(parseISO(report.meeting.date), "yyyy-MM-dd");
  const formattedDate = format(parseISO(report.meeting.date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });

  // ==========================================
  // ABA 1 - RESUMO EXECUTIVO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo Executivo', {
    views: [{ showGridLines: true, zoomScale: 95 }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  wsResumo.getColumn(1).width = 38;
  wsResumo.getColumn(2).width = 22;
  wsResumo.getColumn(3).width = 18;
  wsResumo.getColumn(4).width = 18;
  wsResumo.getColumn(5).width = 18;

  let rRow = 1;
  const addRow = (values: any[]) => {
    const row = wsResumo.getRow(rRow++);
    row.values = values;
    return row;
  };
  
  const addSpace = () => rRow++;

  // Topo Institucional
  const titleRow1 = addRow(['CONTAGEM+']);
  titleRow1.getCell(1).font = { color: { argb: colors.primary }, bold: true, name: 'Calibri', size: 12 };
  
  const titleRow2 = addRow(['Relatório de Frequência da Reunião Sacramental']);
  titleRow2.getCell(1).font = { color: { argb: colors.primaryDark }, bold: true, name: 'Calibri', size: 15 };
  
  const titleRow3 = addRow(['Unidade:', sanitizeExcelString(unitName)]);
  titleRow3.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, bold: true, name: 'Calibri', size: 10 };
  titleRow3.getCell(2).font = { color: { argb: colors.onSurface }, bold: true, name: 'Calibri', size: 10 };
  
  const titleRow4 = addRow(['Data da Reunião:', formattedDate]);
  titleRow4.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, bold: true, name: 'Calibri', size: 10 };
  titleRow4.getCell(2).font = { color: { argb: colors.onSurface }, bold: false, name: 'Calibri', size: 10 };
  
  const titleRow5 = addRow(['Relatório interno de apoio da liderança • Não substitui o registro oficial no Ferramentas do Membro / LCR.']);
  titleRow5.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Calibri', size: 8.5 };
  
  addSpace();

  // 1. PARTICIPAÇÃO
  const partTitle = addRow(['1. PARTICIPAÇÃO GERAL']);
  createSectionTitleStyle(partTitle.getCell(1));
  
  const partHeader = addRow(['Indicador', 'Quantidade', 'Percentual']);
  partHeader.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
  partHeader.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
  partHeader.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
  partHeader.eachCell(c => {
    c.font = { bold: true, name: 'Calibri', size: 9.5, color: { argb: colors.onSurfaceVariant } };
    c.border = createThinBorder();
  });
  partHeader.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
  partHeader.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };

  const addStatRow = (label: string, value: number, pct?: number | null, isBold = false) => {
    const row = addRow([label, value, pct !== undefined && pct !== null ? pct / 100 : '']);
    createTextStyle(row.getCell(1), isBold);
    createNumberStyle(row.getCell(2), isBold, '#,##0');
    createNumberStyle(row.getCell(3), isBold, '0.0%');
    if (pct === undefined || pct === null) {
      row.getCell(3).value = '—';
      row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    return row;
  };

  const totalPart = report.participation.total;
  addStatRow('Participação Total na Reunião', totalPart, totalPart > 0 ? 100 : 0, true);
  addStatRow('• Membros presentes fisicamente', report.participation.membersPresent, totalPart > 0 ? (report.participation.membersPresent / totalPart) * 100 : 0);
  addStatRow('• Visitantes presentes fisicamente', report.participation.visitors, totalPart > 0 ? (report.participation.visitors / totalPart) * 100 : 0);
  addStatRow('• Conexões remotas / Transmissão', report.participation.online, totalPart > 0 ? (report.participation.online / totalPart) * 100 : 0);
  addStatRow('Membros ausentes da congregação', report.participation.membersAbsent, null);
  addStatRow('Total de membros na lista nominal', report.participation.rosterSize, null, true);

  if (report.participation.rosterSize > 0 && report.participation.rosterPresenceRate !== null) {
    const rateRow = addRow(['Taxa de presença na lista da congregação', report.participation.membersPresent, report.participation.rosterPresenceRate / 100]);
    createTextStyle(rateRow.getCell(1), true);
    createNumberStyle(rateRow.getCell(2), true, '#,##0');
    createNumberStyle(rateRow.getCell(3), true, '0.0%');
    rateRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.primaryContainer } };
    rateRow.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.primaryContainer } };
    rateRow.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.primaryContainer } };
  }

  addSpace();

  // 2. PARTICIPAÇÃO RECENTE (HISTÓRICO)
  const recentTitle = addRow(['2. TENDÊNCIA HISTÓRICA RECENTE']);
  createSectionTitleStyle(recentTitle.getCell(1));

  if (report.recentTrend.history.length > 0) {
    const histHeader = addRow(['Data da Reunião', 'Participação Total', 'Membros', 'Visitantes', 'Transmissão']);
    histHeader.eachCell((cell, colNumber) => {
       cell.font = { color: { argb: colors.white }, bold: true, name: 'Calibri', size: 9.5 };
       cell.alignment = { horizontal: colNumber === 1 ? 'left' : 'right', vertical: 'middle' };
       cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.headerBg } };
       cell.border = createThinBorder();
    });

    const startHistRow = rRow;
    report.recentTrend.history.forEach(h => {
      const d = parseISO(h.date);
      const dateVal = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const row = addRow([dateVal, h.total, h.membersPresent, h.visitors, h.online]);
      
      const dateCell = row.getCell(1);
      dateCell.numFmt = 'dd/mm/yyyy';
      createTextStyle(dateCell, false, 'center');
      
      for(let i = 2; i <= 5; i++) {
        createNumberStyle(row.getCell(i), false, '#,##0');
      }
    });
    const endHistRow = rRow - 1;

    // Linha de Média com fórmula nativa do Excel
    if (endHistRow >= startHistRow) {
      const avgRow = addRow(['Média do Histórico', { formula: `AVERAGE(B${startHistRow}:B${endHistRow})` }, { formula: `AVERAGE(C${startHistRow}:C${endHistRow})` }, { formula: `AVERAGE(D${startHistRow}:D${endHistRow})` }, { formula: `AVERAGE(E${startHistRow}:E${endHistRow})` }]);
      createTextStyle(avgRow.getCell(1), true);
      for(let i = 2; i <= 5; i++) {
        createNumberStyle(avgRow.getCell(i), true, '#,##0.0');
        avgRow.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
      }
      avgRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
    }
    
    addSpace();
    
    if (report.recentTrend.previousMeetingTotal !== null) {
      const prevRow = addRow(['Comparativo vs. Reunião Anterior:', report.recentTrend.differenceVsPrevious]);
      createTextStyle(prevRow.getCell(1), true);
      createNumberStyle(prevRow.getCell(2), true, '+#,##0;-#,##0;0');
      if (report.recentTrend.differenceVsPrevious && report.recentTrend.differenceVsPrevious > 0) {
        prevRow.getCell(2).font = { bold: true, color: { argb: colors.successText } };
      } else if (report.recentTrend.differenceVsPrevious && report.recentTrend.differenceVsPrevious < 0) {
        prevRow.getCell(2).font = { bold: true, color: { argb: colors.errorText } };
      }
    }
  } else {
    const r = addRow(['Histórico insuficiente para análise comparativa.']);
    r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 10 };
  }

  addSpace();

  // 3. PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO
  const orgTitle = addRow(['3. PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO']);
  createSectionTitleStyle(orgTitle.getCell(1));

  const validOrgs = report.organizationBreakdown.filter(o => o.organization !== 'Não definido' && o.rosterCount > 0);
  const undefinedOrgCount = report.dataQuality.undefinedOrganizationCount || 0;

  if (validOrgs.length === 0) {
    const r = addRow(['Detalhamento por organização indisponível.']);
    r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 10 };
    if (undefinedOrgCount > 0) {
      const r2 = addRow([`${undefinedOrgCount} pessoas desta reunião estão sem organização definida.`]);
      r2.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 9 };
    }
  } else {
    const orgHeader = addRow(['Organização', 'Presentes', 'Na Lista', 'Percentual']);
    orgHeader.eachCell((cell, colNumber) => {
       cell.font = { color: { argb: colors.white }, bold: true, name: 'Calibri', size: 9.5 };
       cell.alignment = { horizontal: colNumber === 1 ? 'left' : 'right', vertical: 'middle' };
       cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.headerBg } };
       cell.border = createThinBorder();
    });

    const startOrgRow = rRow;
    validOrgs.forEach(org => {
      const currentRowNum = rRow;
      const row = addRow([
        org.organization, 
        org.presentCount, 
        org.rosterCount, 
        { formula: `IF(C${currentRowNum}>0, B${currentRowNum}/C${currentRowNum}, 0)` }
      ]);
      createTextStyle(row.getCell(1));
      createNumberStyle(row.getCell(2), false, '#,##0');
      createNumberStyle(row.getCell(3), false, '#,##0');
      createNumberStyle(row.getCell(4), false, '0.0%');
    });
    const endOrgRow = rRow - 1;

    // Linha de Total com Fórmulas SUM
    if (endOrgRow >= startOrgRow) {
      const totalRowNum = rRow;
      const totalOrgRow = addRow([
        'Total Consolidado',
        { formula: `SUM(B${startOrgRow}:B${endOrgRow})` },
        { formula: `SUM(C${startOrgRow}:C${endOrgRow})` },
        { formula: `IF(C${totalRowNum}>0, B${totalRowNum}/C${totalRowNum}, 0)` }
      ]);
      createTextStyle(totalOrgRow.getCell(1), true);
      createNumberStyle(totalOrgRow.getCell(2), true, '#,##0');
      createNumberStyle(totalOrgRow.getCell(3), true, '#,##0');
      createNumberStyle(totalOrgRow.getCell(4), true, '0.0%');
      totalOrgRow.eachCell(c => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceAlt } };
      });
    }

    if (undefinedOrgCount > 0) {
      const r = addRow([`* ${undefinedOrgCount} pessoa(s) sem organização vinculada.`]);
      r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 8.5 };
    }
  }
  
  addSpace();

  // 4. FLUXO DE PARTICIPAÇÃO
  if (report.movement) {
    const movTitle = addRow(['4. FLUXO DE PARTICIPAÇÃO']);
    createSectionTitleStyle(movTitle.getCell(1));
    
    addStatRow('Presentes nas duas últimas reuniões (constantes)', report.movement.presentBoth);
    addStatRow('Presentes na anterior e ausentes nesta', report.movement.presentPreviousOnly);
    addStatRow('Presentes nesta e ausentes na anterior (retornos)', report.movement.presentCurrentOnly);
    addStatRow('Membros incluídos no cadastro recentemente', report.movement.addedToRoster);
    addStatRow('Membros removidos do cadastro recentemente', report.movement.removedFromRoster);
    addSpace();
  }

  // 5. ACOMPANHAMENTO DA UNIDADE
  const acompTitle = addRow(['5. ACOMPANHAMENTO DA UNIDADE']);
  createSectionTitleStyle(acompTitle.getCell(1));
  
  addStatRow('Retornos observados nesta reunião', report.followUp.returnedThisMeeting.length, null, true);
  addStatRow('Membros sem presença recente (4+ semanas)', report.followUp.noRecentPresence.length);
  addStatRow('Membros com redução de participação', report.followUp.dropRecent.length);
  addStatRow('Sessões concluídas analisadas no histórico', report.dataQuality.completedSessionsAnalyzed);
  
  if (report.dataQuality.completedSessionsAnalyzed < 4) {
     const r = addRow(['* Base histórica ainda reduzida para estabilidade de todos os alertas.']);
     r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 8.5 };
  }
  addSpace();

  // 6. NOVOS MEMBROS E AMIGOS DA IGREJA
  const newMemTitle = addRow(['6. NOVOS MEMBROS E AMIGOS DA IGREJA']);
  createSectionTitleStyle(newMemTitle.getCell(1));
  
  addStatRow('Novos membros presentes', report.newMembers.present);
  addStatRow('Novos membros cadastrados na congregação', report.newMembers.inRoster);
  addStatRow('Amigos da Igreja presentes', report.friendsOfChurch.presentCount);
  addSpace();

  // 7. CONFERÊNCIA MANUAL
  if (report.manualComparison) {
    const confTitle = addRow(['7. CONFERÊNCIA MANUAL']);
    createSectionTitleStyle(confTitle.getCell(1));
    addStatRow('Contagem nominal física', report.manualComparison.physicalNominalCount);
    addStatRow('Contagem manual física', report.manualComparison.manualCount);
    addStatRow('Diferença em pessoas', report.manualComparison.difference);
    const diffPctRow = addRow([
      'Diferença percentual',
      '—',
      report.manualComparison.differencePercentage / 100,
    ]);
    createTextStyle(diffPctRow.getCell(1));
    diffPctRow.getCell(2).font = { color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 10 };
    diffPctRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    diffPctRow.getCell(2).border = createThinBorder();
    createNumberStyle(diffPctRow.getCell(3), false, '0.0%');
    addSpace();
  }

  // 8. OBSERVAÇÕES
  if (options.includeNotes && report.notes) {
    const obsTitle = addRow(['8. OBSERVAÇÕES DA REUNIÃO']);
    createSectionTitleStyle(obsTitle.getCell(1));
    const obsRow = addRow([sanitizeExcelString(report.notes)]);
    obsRow.getCell(1).font = { color: { argb: colors.onSurface }, name: 'Calibri', size: 10 };
    obsRow.getCell(1).alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    wsResumo.mergeCells(obsRow.number, 1, obsRow.number, 5);
    wsResumo.getRow(obsRow.number).height = 45;
    addSpace();
  }

  // RODAPÉ
  const footerDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  const footer1 = addRow([`Relatório emitido pelo Contagem+ em ${footerDate}`]);
  footer1.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Calibri', size: 8.5 };
  
  if (options.includePhone) {
    const footer2 = addRow(['Telefones refletem o cadastro existente no momento da exportação para uso restrito da liderança.']);
    footer2.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Calibri', size: 8.5 };
  }

  // ==========================================
  // ABAS 2 E 3 - PRESENTES E AUSENTES
  // ==========================================
  if (options.includeNominalList) {
    const renderListTab = (tabName: string, subTitleText: string, membersList: any[], isAbsent = false) => {
      const ws = workbook.addWorksheet(tabName, {
        views: [{ state: 'frozen', xSplit: 0, ySplit: 4, zoomScale: 95 }],
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
      });
      
      const cols = [
        { key: 'num', width: 8 },
        { key: 'name', width: 38 },
        { key: 'org', width: 28 }
      ];
      const headers = ['Nº', 'Nome Completo', 'Organização'];
      if (options.includePhone) {
        cols.push({ key: 'phone', width: 22 });
        headers.push('Telefone');
      }
      
      cols.forEach((col, idx) => {
        const column = ws.getColumn(idx + 1);
        if (col.key) column.key = col.key;
        if (col.width) column.width = col.width;
      });
      
      const lastColLetter = options.includePhone ? 'D' : 'C';
      
      // Linha 1: Título institucional
      ws.mergeCells(`A1:${lastColLetter}1`);
      const tCell = ws.getCell('A1');
      tCell.value = 'CONTAGEM+ • GESTÃO ECLESIÁSTICA';
      tCell.font = { color: { argb: colors.primary }, bold: true, size: 9, name: 'Calibri' };
      tCell.alignment = { horizontal: 'left', vertical: 'middle' };
      
      // Linha 2: Subtítulo
      ws.mergeCells(`A2:${lastColLetter}2`);
      const sCell = ws.getCell('A2');
      sCell.value = `${subTitleText} — ${unitName} (${formattedDate})`;
      sCell.font = { color: { argb: colors.onSurface }, bold: true, size: 13, name: 'Calibri' };
      sCell.alignment = { horizontal: 'left', vertical: 'middle' };
      
      // Linha 3: Total dinâmico com fórmula SUBTOTAL (103 = COUNTA visível!)
      // Isso permite que se o líder filtrar por "Sociedade de Socorro", o total atualize sozinho!
      ws.mergeCells(`A3:${lastColLetter}3`);
      const countCell = ws.getCell('A3');
      const startDataRow = 5;
      const endDataRow = Math.max(startDataRow, startDataRow + membersList.length - 1);
      
      if (membersList.length > 0) {
        countCell.value = {
          formula: `CONCATENATE("Total: ", SUBTOTAL(103, B${startDataRow}:B${endDataRow}), " pessoas listadas (ordem alfabética)")`
        };
      } else {
        countCell.value = '0 pessoas listadas';
      }
      countCell.font = { color: { argb: colors.onSurfaceVariant }, italic: true, size: 9.5, name: 'Calibri' };
      countCell.alignment = { horizontal: 'left', vertical: 'middle' };
      
      // Linha 4: Cabeçalhos da tabela
      const headerRow = ws.getRow(4);
      headerRow.values = headers;
      const headerColor = isAbsent ? colors.headerSecondary : colors.headerBg;
      headerRow.eachCell(cell => createHeaderStyle(cell, headerColor));
      
      const sortedList = [...membersList].sort((a, b) => a.name.localeCompare(b.name));
      
      sortedList.forEach((m, idx) => {
        const rowVals: any[] = [
          idx + 1,
          sanitizeExcelString(m.name),
          m.organization && m.organization !== 'Não definido' ? sanitizeExcelString(m.organization) : '',
        ];
        if (options.includePhone) {
          rowVals.push(m.phone ? sanitizeExcelString(formatarTelefoneBrasil(m.phone) || m.phone) : '');
        }
        
        const row = ws.addRow(rowVals);
        
        row.eachCell((cell, colNumber) => {
          if (colNumber === 1) {
            createTextStyle(cell, false, 'center');
          } else if (options.includePhone && colNumber === 4) {
            createTextStyle(cell, false, 'center');
            cell.numFmt = '@';
          } else {
            createTextStyle(cell, false, 'left');
          }
          
          if (idx % 2 !== 0) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceLow } };
          }
        });
      });
      
      if (membersList.length > 0) {
        ws.autoFilter = `A4:${lastColLetter}${ws.rowCount}`;
      }
    };
    
    renderListTab('Presentes', 'Membros Presentes na Reunião', report.nominalList.members.filter(m => m.present), false);
    renderListTab('Ausentes', 'Membros Ausentes da Reunião', report.nominalList.members.filter(m => !m.present), true);
  }

  // ==========================================
  // ABA 4 - ACOMPANHAMENTO DA UNIDADE
  // ==========================================
  const wsAcomp = workbook.addWorksheet('Acompanhamento da Unidade', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4, zoomScale: 95 }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const acompCols = [
    { key: 'ind', width: 26 },
    { key: 'name', width: 38 },
    { key: 'org', width: 28 },
    { key: 'ctx', width: 45 },
    { key: 'last', width: 20 }
  ];
  if (options.includePhone) acompCols.push({ key: 'phone', width: 22 });
  
  acompCols.forEach((col, idx) => {
    const column = wsAcomp.getColumn(idx + 1);
    column.key = col.key;
    column.width = col.width;
  });

  const lastColAcomp = options.includePhone ? 'F' : 'E';

  // Título institucional
  wsAcomp.mergeCells(`A1:${lastColAcomp}1`);
  wsAcomp.getCell('A1').value = 'CONTAGEM+ • GESTÃO ECLESIÁSTICA';
  wsAcomp.getCell('A1').font = { color: { argb: colors.primary }, bold: true, size: 9, name: 'Calibri' };

  wsAcomp.mergeCells(`A2:${lastColAcomp}2`);
  wsAcomp.getCell('A2').value = `Acompanhamento de Retenção e Retornos — ${unitName}`;
  wsAcomp.getCell('A2').font = { color: { argb: colors.onSurface }, bold: true, size: 13, name: 'Calibri' };

  wsAcomp.mergeCells(`A3:${lastColAcomp}3`);
  wsAcomp.getCell('A3').value = 'Sinais de alerta de frequência dominical para atenção dos quóruns e organizações';
  wsAcomp.getCell('A3').font = { color: { argb: colors.onSurfaceVariant }, italic: true, size: 9.5, name: 'Calibri' };

  // Cabeçalho da tabela
  const acompHeaders = ['Indicador de Atenção', 'Nome Completo', 'Organização', 'Situação / Contexto', 'Última Presença'];
  if (options.includePhone) acompHeaders.push('Telefone');

  const acompHeadRow = wsAcomp.getRow(4);
  acompHeadRow.values = acompHeaders;
  acompHeadRow.eachCell(c => createHeaderStyle(c, colors.headerBg));

  const addAcompRow = (indicador: string, person: any) => {
    let lastDate: Date | string = 'Nunca registrada';
    if (person.lastPresence) {
       try {
         const d = parseISO(person.lastPresence);
         lastDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
       } catch {
         lastDate = person.lastPresence;
       }
    }

    const rowData: any[] = [
      indicador,
      sanitizeExcelString(person.name),
      person.organization && person.organization !== 'Não definido' ? sanitizeExcelString(person.organization) : '',
      sanitizeExcelString(person.context || ''),
      lastDate
    ];
    if (options.includePhone) {
      rowData.push(person.phone ? sanitizeExcelString(formatarTelefoneBrasil(person.phone) || person.phone) : '');
    }
    
    const row = wsAcomp.addRow(rowData);
    
    row.eachCell((cell, colNumber) => {
      createTextStyle(cell);
      
      if (colNumber === 4) {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      }
      
      if (colNumber === 5 && lastDate instanceof Date) {
        cell.numFmt = 'dd/mm/yyyy';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 5) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }

      if (options.includePhone && colNumber === 6) {
        cell.numFmt = '@';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  };

  const hasFollowUp = report.followUp.returnedThisMeeting.length > 0 || 
                      report.followUp.noRecentPresence.length > 0 || 
                      report.followUp.dropRecent.length > 0;

  if (hasFollowUp) {
    report.followUp.returnedThisMeeting.forEach(p => addAcompRow('Retorno Observado', p));
    report.followUp.noRecentPresence.forEach(p => addAcompRow('Sem Presença Recente', p));
    report.followUp.dropRecent.forEach(p => addAcompRow('Redução de Frequência', p));
    
    wsAcomp.autoFilter = `A4:${lastColAcomp}${wsAcomp.rowCount}`;
  } else {
    const emptyRow = wsAcomp.addRow(['Nenhum membro identificado nos critérios de acompanhamento desta reunião.']);
    emptyRow.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 10 };
  }

  // ==========================================
  // ABA 5 - AMIGOS DA IGREJA
  // ==========================================
  const wsAmigos = workbook.addWorksheet('Amigos da Igreja', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4, zoomScale: 95 }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const amigosCols = [
    { key: 'num', width: 8 },
    { key: 'name', width: 38 },
    { key: 'org', width: 28 },
    { key: 'howMet', width: 40 }
  ];
  if (options.includePhone) amigosCols.push({ key: 'phone', width: 22 });

  amigosCols.forEach((col, idx) => {
    const column = wsAmigos.getColumn(idx + 1);
    column.key = col.key;
    column.width = col.width;
  });

  const lastColAmigos = options.includePhone ? 'E' : 'D';

  wsAmigos.mergeCells(`A1:${lastColAmigos}1`);
  wsAmigos.getCell('A1').value = 'CONTAGEM+ • GESTÃO ECLESIÁSTICA';
  wsAmigos.getCell('A1').font = { color: { argb: colors.primary }, bold: true, size: 9, name: 'Calibri' };

  wsAmigos.mergeCells(`A2:${lastColAmigos}2`);
  wsAmigos.getCell('A2').value = `Amigos da Igreja e Visitantes Presentes — ${unitName}`;
  wsAmigos.getCell('A2').font = { color: { argb: colors.onSurface }, bold: true, size: 13, name: 'Calibri' };

  wsAmigos.mergeCells(`A3:${lastColAmigos}3`);
  wsAmigos.getCell('A3').value = `${report.friendsOfChurch.presentCount} visitante(s) identificado(s) nesta reunião`;
  wsAmigos.getCell('A3').font = { color: { argb: colors.onSurfaceVariant }, italic: true, size: 9.5, name: 'Calibri' };

  const amigosHeaders = ['Nº', 'Nome Completo', 'Organização Responsável', 'Como Conheceu a Igreja'];
  if (options.includePhone) amigosHeaders.push('Telefone');

  const amHeadRow = wsAmigos.getRow(4);
  amHeadRow.values = amigosHeaders;
  amHeadRow.eachCell(c => createHeaderStyle(c, colors.headerBg));

  if (report.friendsOfChurch.people.length > 0) {
    const sortedAmigos = [...report.friendsOfChurch.people].sort((a, b) => a.name.localeCompare(b.name));
    
    sortedAmigos.forEach((f, idx) => {
      const rowVals: any[] = [
        idx + 1,
        sanitizeExcelString(f.name),
        sanitizeExcelString(f.organization || '—'),
        sanitizeExcelString(f.howMet || '—'),
      ];
      if (options.includePhone) {
        rowVals.push(f.phone ? sanitizeExcelString(formatarTelefoneBrasil(f.phone) || f.phone) : '');
      }
      
      const row = wsAmigos.addRow(rowVals);
      row.eachCell((cell, colNumber) => {
        if (colNumber === 1) {
          createTextStyle(cell, false, 'center');
        } else if (options.includePhone && colNumber === 5) {
          createTextStyle(cell, false, 'center');
          cell.numFmt = '@';
        } else {
          createTextStyle(cell, false, 'left');
        }
      });
    });

    wsAmigos.autoFilter = `A4:${lastColAmigos}${wsAmigos.rowCount}`;
  } else {
    const emptyAm = wsAmigos.addRow(['Nenhum Amigo da Igreja nominalmente registrado nesta reunião.']);
    emptyAm.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Calibri', size: 10 };
  }

  // ==========================================
  // FINALIZAÇÃO E DOWNLOAD (SE NAVEGADOR)
  // ==========================================
  const unitStr = normalizeUnitSlug(unitName);
  const filename = `Frequencia_${unitStr}_${rawDateStr}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  
  if (typeof window !== 'undefined') {
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  return buffer;
}

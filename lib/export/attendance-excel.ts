import ExcelJS from 'exceljs';
import { AttendanceReportData } from './attendance-report-data';
import { format, parseISO } from 'date-fns';
import { normalizeUnitSlug } from '../utils/string';
import { ptBR } from 'date-fns/locale';
import { formatarTelefoneBrasil } from '../utils/phone';

interface ExportOptions {
  includeNotes: boolean;
  includeNominalList: boolean;
  includePhone: boolean;
  includeDetailedFollowUp?: boolean;
}

export async function generateAttendanceExcel(report: AttendanceReportData, options: ExportOptions, unitName: string) {
  const workbook = new ExcelJS.Workbook();
  
  workbook.creator = 'Contagem+';
  workbook.title = 'Relatório de Frequência';
  workbook.subject = 'Relatório interno da reunião sacramental';
  workbook.created = new Date();

  // Design System Colors
  const colors = {
    primary: 'FF0D9488',
    primaryContainer: 'FFCCFBF1',
    surface: 'FFFFFFFF',
    surfaceLow: 'FFF1F5F9',
    onSurface: 'FF0F172A',
    onSurfaceVariant: 'FF475569',
    white: 'FFFFFFFF',
    presentBg: 'FFE6F4EA', // verde muito suave
    absentBg: 'FFF1F5F9',  // cinza neutro
  };

  const createHeaderStyle = (cell: ExcelJS.Cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.primary } };
    cell.font = { color: { argb: colors.white }, bold: true, name: 'Arial', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  };

  const createSectionTitleStyle = (cell: ExcelJS.Cell) => {
    cell.font = { color: { argb: colors.primary }, bold: true, name: 'Arial', size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  };
  
  const createTextStyle = (cell: ExcelJS.Cell, bold = false) => {
    cell.font = { color: { argb: colors.onSurface }, bold, name: 'Arial', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  };

  const createNumberStyle = (cell: ExcelJS.Cell, bold = false) => {
    cell.font = { color: { argb: colors.onSurface }, bold, name: 'Arial', size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
  };

  const rawDateStr = format(parseISO(report.meeting.date), "yyyy-MM-dd");
  const formattedDate = format(parseISO(report.meeting.date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });

  // ==========================================
  // ABA 1 - RESUMO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo', {
    views: [{ showGridLines: false, zoomScale: 95 }]
  });

  wsResumo.getColumn(1).width = 40;
  wsResumo.getColumn(2).width = 25;
  wsResumo.getColumn(3).width = 20;
  wsResumo.getColumn(4).width = 20;
  wsResumo.getColumn(5).width = 20;

  let rRow = 1;
  const addRow = (values: any[]) => {
    const row = wsResumo.getRow(rRow++);
    row.values = values;
    return row;
  };
  
  const addSpace = () => rRow++;

  const titleRow1 = addRow(['Contagem+']);
  titleRow1.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, bold: true, name: 'Arial', size: 14 };
  const titleRow2 = addRow(['Relatório da Reunião Sacramental']);
  titleRow2.getCell(1).font = { color: { argb: colors.primary }, bold: true, name: 'Arial', size: 16 };
  const titleRow3 = addRow(['Unidade', unitName]);
  createTextStyle(titleRow3.getCell(1), true);
  createTextStyle(titleRow3.getCell(2));
  const titleRow4 = addRow(['Data', formattedDate]);
  createTextStyle(titleRow4.getCell(1), true);
  createTextStyle(titleRow4.getCell(2));
  const titleRow5 = addRow(['Relatório interno de apoio — não substitui o registro oficial no Ferramentas do Membro/LCR.']);
  titleRow5.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Arial', size: 9 };
  
  addSpace();

  // PARTICIPAÇÃO
  const partTitle = addRow(['PARTICIPAÇÃO']);
  createSectionTitleStyle(partTitle.getCell(1));
  
  const addStat = (label: string, value: any, isPercent = false) => {
    const row = addRow([label, value]);
    createTextStyle(row.getCell(1));
    createNumberStyle(row.getCell(2), true);
    if (isPercent && typeof value === 'number') {
       row.getCell(2).numFmt = '0.0"%"';
    }
  };

  addStat('Participação total', report.participation.total);
  addStat('Membros presentes', report.participation.membersPresent);
  addStat('Visitantes', report.participation.visitors);
  addStat('Transmissão', report.participation.online);
  addStat('Membros ausentes', report.participation.membersAbsent);
  addStat('Tamanho da lista', report.participation.rosterSize);
  if (report.participation.rosterSize > 0 && report.participation.rosterPresenceRate !== null) {
    addStat('Presença na lista (%)', report.participation.rosterPresenceRate, true);
  }

  addSpace();

  // PARTICIPAÇÃO RECENTE
  const recentTitle = addRow(['PARTICIPAÇÃO RECENTE']);
  createSectionTitleStyle(recentTitle.getCell(1));

  if (report.recentTrend.history.length > 0) {
    const histHeader = addRow(['Data', 'Participação total', 'Membros', 'Visitantes', 'Transmissão']);
    histHeader.eachCell((cell, colNumber) => {
       cell.font = { color: { argb: colors.onSurfaceVariant }, bold: true, name: 'Arial', size: 10 };
       cell.alignment = { horizontal: colNumber === 1 ? 'left' : 'right' };
       cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceLow } };
    });

    report.recentTrend.history.forEach(h => {
      // Usar datas reais
      const d = parseISO(h.date);
      // Remove timezone offset for excel visualization if needed, but parseISO creates correct local Date if format is 'yyyy-MM-dd'
      // To ensure it displays correctly without timezone shift:
      const dateVal = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const row = addRow([dateVal, h.total, h.membersPresent, h.visitors, h.online]);
      
      const dateCell = row.getCell(1);
      dateCell.numFmt = 'dd/mm/yyyy';
      createTextStyle(dateCell);
      
      for(let i=2; i<=5; i++) createNumberStyle(row.getCell(i));
    });
    
    addSpace();
    
    if (report.recentTrend.previousMeetingTotal !== null) {
      addStat('Reunião anterior', report.recentTrend.previousMeetingTotal);
      addStat('Diferença', report.recentTrend.differenceVsPrevious);
    }
    if (report.recentTrend.averagePrevious4 !== null) {
      const avgCount = report.recentTrend.averagePreviousCount || 4;
      addStat(`Média das ${avgCount} reuniões anteriores`, report.recentTrend.averagePrevious4);
    }
  } else {
    const r = addRow(['Histórico insuficiente']);
    r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 10 };
  }

  addSpace();

  // PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO
  const orgTitle = addRow(['PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO']);
  createSectionTitleStyle(orgTitle.getCell(1));

  const validOrgs = report.organizationBreakdown.filter(o => o.organization !== 'Não definido' && o.rosterCount > 0);
  const undefinedOrgCount = report.dataQuality.undefinedOrganizationCount || 0;

  if (validOrgs.length === 0) {
    const r = addRow(['Análise por organização indisponível.']);
    r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 10 };
    if (undefinedOrgCount > 0) {
      const r2 = addRow([`${undefinedOrgCount} pessoas desta reunião estão sem organização definida.`]);
      r2.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 10 };
    }
  } else {
    const orgHeader = addRow(['Organização', 'Presentes', 'Na lista', 'Percentual']);
    orgHeader.eachCell((cell, colNumber) => {
       cell.font = { color: { argb: colors.onSurfaceVariant }, bold: true, name: 'Arial', size: 10 };
       cell.alignment = { horizontal: colNumber === 1 ? 'left' : 'right' };
       cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceLow } };
    });

    validOrgs.forEach(org => {
      const rate = org.rosterCount > 0 ? (org.presentCount / org.rosterCount) : 0;
      const row = addRow([org.organization, org.presentCount, org.rosterCount, rate]);
      createTextStyle(row.getCell(1));
      createNumberStyle(row.getCell(2));
      createNumberStyle(row.getCell(3));
      createNumberStyle(row.getCell(4));
      row.getCell(4).numFmt = '0.0%';
    });

    if (undefinedOrgCount > 0) {
      const r = addRow([`${undefinedOrgCount} pessoas sem organização definida.`]);
      r.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 9 };
    }
  }
  
  addSpace();

  // FLUXO DE PARTICIPAÇÃO
  if (report.movement) {
    const movTitle = addRow(['FLUXO DE PARTICIPAÇÃO']);
    createSectionTitleStyle(movTitle.getCell(1));
    
    addStat('Presentes nas duas', report.movement.presentBoth);
    addStat('Anterior e ausentes nesta', report.movement.presentPreviousOnly);
    addStat('Nesta e ausentes na anterior', report.movement.presentCurrentOnly);
    addStat('Incluídos na lista', report.movement.addedToRoster);
    addStat('Removidos da lista', report.movement.removedFromRoster);
    addSpace();
  }

  // ACOMPANHAMENTO DA UNIDADE
  const acompTitle = addRow(['ACOMPANHAMENTO DA UNIDADE']);
  createSectionTitleStyle(acompTitle.getCell(1));
  
  addStat('Retornos', report.followUp.returnedThisMeeting.length);
  addStat('Sem presença recente', report.followUp.noRecentPresence.length);
  addStat('Redução de participação', report.followUp.dropRecent.length);
  addStat('Reuniões concluídas analisadas', report.dataQuality.completedSessionsAnalyzed);
  if (report.dataQuality.completedSessionsAnalyzed < 4) {
     const r = addRow(['Base histórica ainda insuficiente para alguns indicadores.']);
     r.getCell(1).font = { italic: true, color: { argb: 'FFDC2626' }, name: 'Arial', size: 9 }; // Error color
  }
  addSpace();

  // NOVOS MEMBROS E AMIGOS DA IGREJA
  const newMemTitle = addRow(['NOVOS MEMBROS E AMIGOS DA IGREJA']);
  createSectionTitleStyle(newMemTitle.getCell(1));
  
  addStat('Novos membros presentes', report.newMembers.present);
  addStat('Novos membros na lista', report.newMembers.inRoster);
  addStat('Amigos da Igreja presentes', report.friendsOfChurch.presentCount);
  addSpace();

  
  // CONFERÊNCIA MANUAL
  if (report.manualComparison) {
    const confTitle = addRow(['CONFERÊNCIA MANUAL']);
    createSectionTitleStyle(confTitle.getCell(1));
    addStat('Contagem nominal física', report.manualComparison.physicalNominalCount);
    addStat('Contagem manual', report.manualComparison.manualCount);
    addStat('Diferença', report.manualComparison.difference);
    addStat('Diferença %', report.manualComparison.differencePercentage, true);
    addSpace();
  }

  // OBSERVAÇÕES
  if (options.includeNotes && report.notes) {
    const obsTitle = addRow(['OBSERVAÇÕES']);
    createSectionTitleStyle(obsTitle.getCell(1));
    const obsRow = addRow([report.notes]);
    obsRow.getCell(1).font = { color: { argb: colors.onSurface }, name: 'Arial', size: 10 };
    obsRow.getCell(1).alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    // Merge cells for better reading
    wsResumo.mergeCells(obsRow.number, 1, obsRow.number, 5);
    wsResumo.getRow(obsRow.number).height = 60; // Just an estimate for wrapping
    addSpace();
  }


  // FOOTER
  const footerDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
  const footer1 = addRow([`Gerado em: ${footerDate}`]);
  footer1.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Arial', size: 9 };
  
  if (options.includePhone) {
    const footer2 = addRow(['Telefones refletem o cadastro existente no momento da exportação.']);
    footer2.getCell(1).font = { color: { argb: colors.onSurfaceVariant }, italic: true, name: 'Arial', size: 9 };
  }

  // ==========================================
  // ABA 2 E 3 - PRESENTES E AUSENTES
  // ==========================================
  if (options.includeNominalList) {
    
    const renderListTab = (tabName: string, subTitleText: string, membersList: any[]) => {
      const ws = workbook.addWorksheet(tabName, {
        views: [{ state: 'frozen', xSplit: 0, ySplit: 4, zoomScale: 95 }]
      });
      
      const cols = [
        { key: 'id', width: 10, hidden: true },
        { key: 'name', width: 35 },
        { key: 'org', width: 25 }
      ];
      const headers = ['ID interno', 'Nome', 'Organização'];
      if (options.includePhone) {
        cols.push({ key: 'phone', width: 20 });
        headers.push('Telefone');
      }
      
      // Aplicar colunas sem invocar a propriedade "columns" da worksheet
      // para não sobrescrever a linha 1
      cols.forEach((col, idx) => {
        const column = ws.getColumn(idx + 1);
        if (col.key) column.key = col.key;
        if (col.width) column.width = col.width;
        if (col.hidden) column.hidden = col.hidden;
      });
      
      const mergeEndCol = options.includePhone ? 'D' : 'C';
      
      // Title
      ws.mergeCells(`B1:${mergeEndCol}1`);
      const titleCell = ws.getCell('B1');
      titleCell.value = 'Contagem+';
      titleCell.font = { color: { argb: colors.primary }, bold: true, size: 10, name: 'Arial' };
      
      ws.mergeCells(`B2:${mergeEndCol}2`);
      const subtitleCell = ws.getCell('B2');
      subtitleCell.value = subTitleText;
      subtitleCell.font = { color: { argb: colors.onSurface }, bold: true, size: 14, name: 'Arial' };
      
      ws.mergeCells(`B3:${mergeEndCol}3`);
      const countCell = ws.getCell('B3');
      countCell.value = `${membersList.length} pessoas`;
      countCell.font = { color: { argb: colors.onSurfaceVariant }, italic: true, size: 10, name: 'Arial' };
      
      // Cabeçalhos na linha 4
      const headerRow = ws.getRow(4);
      headerRow.values = headers;
      headerRow.eachCell(cell => createHeaderStyle(cell));
      
      const sortedList = [...membersList].sort((a, b) => a.name.localeCompare(b.name));
      
      sortedList.forEach((m, idx) => {
        const rowValues = [m.id, m.name, m.organization];
        if (options.includePhone) {
          rowValues.push(m.phone ? formatarTelefoneBrasil(m.phone) : '');
        }
        
        const row = ws.addRow(rowValues);
        
        row.eachCell((cell, colNumber) => {
          createTextStyle(cell);
          if (options.includePhone && colNumber === 4) {
            cell.numFmt = '@';
          }
          if (idx % 2 !== 0 && colNumber > 1) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.surfaceLow } };
          }
        });
      });
      
      const lastCol = options.includePhone ? 'D' : 'C';
      ws.autoFilter = `B4:${lastCol}${ws.rowCount}`;
    };
    
    renderListTab('Presentes', 'Membros presentes', report.nominalList.members.filter(m => m.present));
    renderListTab('Ausentes', 'Membros ausentes', report.nominalList.members.filter(m => !m.present));
  }

  // ==========================================
  // ABA 4 - ACOMPANHAMENTO
  // ==========================================
  const wsAcomp = workbook.addWorksheet('Acompanhamento', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 1, zoomScale: 95 }]
  });

  const acompCols = [
    { header: 'Indicador', key: 'ind', width: 25 },
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Organização', key: 'org', width: 25 },
    { header: 'Contexto', key: 'ctx', width: 45 },
    { header: 'Última participação', key: 'last', width: 20 }
  ];
  if (options.includePhone) acompCols.push({ header: 'Telefone', key: 'phone', width: 20 });
  
  wsAcomp.columns = acompCols;

  const addAcompRow = (indicador: string, person: any) => {
    let lastDate: Date | string = 'Nunca registrada';
    if (person.lastPresence) {
       const d = parseISO(person.lastPresence);
       lastDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    const rowData: any = {
      ind: indicador,
      name: person.name,
      org: person.organization || '',
      ctx: person.context || '',
      last: lastDate
    };
    if (options.includePhone) {
      rowData.phone = person.phone ? formatarTelefoneBrasil(person.phone) : '';
    }
    
    const row = wsAcomp.addRow(rowData);
    
    row.eachCell((cell, colNumber) => {
      createTextStyle(cell);
      
      // Context wrap text
      if (colNumber === 4) {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      }
      
      // Date format
      if (colNumber === 5 && lastDate !== '') {
        cell.numFmt = 'dd/mm/yyyy';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }

      // Phone format
      if (options.includePhone && colNumber === 6) {
        cell.numFmt = '@';
      }
    });
  };

  if (report.followUp.returnedThisMeeting.length > 0 || 
      report.followUp.noRecentPresence.length > 0 || 
      report.followUp.dropRecent.length > 0) {
    
    report.followUp.returnedThisMeeting.forEach(p => addAcompRow('Retorno', p));
    report.followUp.noRecentPresence.forEach(p => addAcompRow('Sem presença recente', p));
    report.followUp.dropRecent.forEach(p => addAcompRow('Redução de participação', p));
    
    // AutoFilter
    const lastColAc = options.includePhone ? 'F' : 'E';
    wsAcomp.autoFilter = `A1:${lastColAc}${wsAcomp.rowCount}`;
  } else {
    const emptyRow = wsAcomp.addRow(['Nenhum sinal de acompanhamento identificado nesta reunião.']);
    emptyRow.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 10 };
  }

  // Style Header
  wsAcomp.getRow(1).eachCell((cell) => {
    createHeaderStyle(cell);
  });

  // ==========================================
  // ABA 5 - AMIGOS DA IGREJA
  // ==========================================
  const wsAmigos = workbook.addWorksheet('Amigos da Igreja', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4, zoomScale: 95 }] // 4 because we have 2 info rows, 1 blank, 1 header
  });

  wsAmigos.getColumn(1).width = 35; // Nome
  wsAmigos.getColumn(2).width = 30; // Org
  wsAmigos.getColumn(3).width = 35; // Como conheceu
  if (options.includePhone) wsAmigos.getColumn(4).width = 20;

  let amRow = 1;
  const addAmRow = (values: any[]) => {
    const row = wsAmigos.getRow(amRow++);
    row.values = values;
    return row;
  };

  const am1 = addAmRow(['Total de visitantes', report.participation.visitors]);
  createTextStyle(am1.getCell(1)); createNumberStyle(am1.getCell(2), true);
  
  const am2 = addAmRow(['Amigos da Igreja presentes', report.friendsOfChurch.presentCount]);
  createTextStyle(am2.getCell(1)); createNumberStyle(am2.getCell(2), true);
  
  addAmRow([]); // Space

  const amigosHeaders = ['Nome', 'Organização responsável', 'Como conheceu'];
  if (options.includePhone) amigosHeaders.push('Telefone');
  
  const amHead = addAmRow(amigosHeaders);
  amHead.eachCell((cell) => {
    createHeaderStyle(cell);
  });

  if (report.friendsOfChurch.people.length > 0) {
    const sortedAmigos = [...report.friendsOfChurch.people].sort((a, b) => a.name.localeCompare(b.name));
    
    sortedAmigos.forEach(f => {
      const rowVals = [f.name, f.organization || '', f.howMet || ''];
      if (options.includePhone) {
         rowVals.push(f.phone ? formatarTelefoneBrasil(f.phone) : '');
      }
      
      const row = addAmRow(rowVals);
      row.eachCell((cell, colNumber) => {
        createTextStyle(cell);
        if (colNumber === 3) {
           cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        }
        if (options.includePhone && colNumber === 4) {
           cell.numFmt = '@';
        }
      });
    });

    const lastColAm = options.includePhone ? 'D' : 'C';
    wsAmigos.autoFilter = `A4:${lastColAm}${wsAmigos.rowCount}`;
  } else {
    const emptyAm = addAmRow(['Nenhum Amigo da Igreja presente e cadastrado nesta reunião.']);
    emptyAm.getCell(1).font = { italic: true, color: { argb: colors.onSurfaceVariant }, name: 'Arial', size: 10 };
  }

  // ==========================================
  // EXPORT
  // ==========================================
  const unitStr = normalizeUnitSlug(unitName);
  const filename = `Frequencia_${unitStr}_${rawDateStr}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  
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

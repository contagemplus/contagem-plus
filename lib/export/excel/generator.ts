import * as ExcelJS from 'exceljs';
import { ExcelReportData } from './types';

/**
 * Gerador profissional de relatórios Excel do Contagem+
 * Transforma os dados processados em uma planilha estruturada com múltiplas abas.
 */
export async function buildUnitReportExcelWorkbook(
  data: ExcelReportData
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.created = new Date();

  // Cores da identidade visual Contagem+
  const THEME_PRIMARY = 'FF0D9488'; // #0D9488
  const TEXT_DARK = 'FF0F172A';
  const BORDER_COLOR = 'FFE2E8F0';

  const defaultBorderStyle: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: BORDER_COLOR } },
    left: { style: 'thin', color: { argb: BORDER_COLOR } },
    bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
    right: { style: 'thin', color: { argb: BORDER_COLOR } }
  };

  const applyHeaderStyle = (row: ExcelJS.Row) => {
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: THEME_PRIMARY } };
      cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = defaultBorderStyle;
    });
  };

  const applyRowStyle = (row: ExcelJS.Row) => {
    row.eachCell((cell) => {
      cell.border = defaultBorderStyle;
      cell.font = { color: { argb: TEXT_DARK } };
      if (!cell.alignment) {
        cell.alignment = { vertical: 'middle' };
      }
    });
  };

  // ==========================================
  // ABA 1 — RESUMO
  // ==========================================
  const wsResumo = workbook.addWorksheet('Resumo');
  wsResumo.getColumn('A').width = 30;
  wsResumo.getColumn('B').width = 25;

  wsResumo.mergeCells('A1:B1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = 'Contagem+ | Relatório Analítico';
  titleCell.font = { size: 16, bold: true, color: { argb: THEME_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  wsResumo.getCell('A3').value = 'Unidade:';
  wsResumo.getCell('B3').value = data.summary.unitName;
  wsResumo.getCell('A4').value = 'Período analisado:';
  wsResumo.getCell('B4').value = data.summary.periodLabel;

  ['A3', 'A4'].forEach(ref => {
    wsResumo.getCell(ref).font = { bold: true, color: { argb: TEXT_DARK } };
  });

  wsResumo.getCell('A6').value = 'Indicadores';
  wsResumo.getCell('A6').font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };
  
  wsResumo.getCell('A7').value = 'Participação média:';
  wsResumo.getCell('B7').value = data.summary.averageAttendance;
  wsResumo.getCell('A8').value = 'Maior participação:';
  wsResumo.getCell('B8').value = `${data.summary.maxAttendance} (${data.summary.maxAttendanceDate})`;
  wsResumo.getCell('A9').value = 'Reuniões analisadas:';
  wsResumo.getCell('B9').value = data.summary.totalEligibleMeetings;
  wsResumo.getCell('A10').value = 'Membros elegíveis:';
  wsResumo.getCell('B10').value = data.summary.totalMembers;

  ['A7', 'A8', 'A9', 'A10'].forEach(ref => {
    wsResumo.getCell(ref).font = { bold: true, color: { argb: TEXT_DARK } };
  });

  wsResumo.getCell('A12').value = 'Constância';
  wsResumo.getCell('A12').font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };

  const constancyCounts = { 
    "Alta constância": 0, 
    "Constância variável": 0, 
    "Baixa constância": 0, 
    "Sem participação recente": 0 
  };
  
  data.constancy.forEach(c => {
    if (constancyCounts[c.category as keyof typeof constancyCounts] !== undefined) {
      constancyCounts[c.category as keyof typeof constancyCounts]++;
    }
  });

  let rIdx = 13;
  Object.entries(constancyCounts).forEach(([cat, count]) => {
    wsResumo.getCell(`A${rIdx}`).value = cat;
    wsResumo.getCell(`A${rIdx}`).font = { bold: true, color: { argb: TEXT_DARK } };
    wsResumo.getCell(`B${rIdx}`).value = count;
    rIdx++;
  });

  if (data.retention) {
    rIdx += 2;
    wsResumo.getCell(`A${rIdx}`).value = 'Retenção de membros novos';
    wsResumo.getCell(`A${rIdx}`).font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };
    rIdx++;
    wsResumo.getCell(`A${rIdx}`).value = 'Taxa de retenção:';
    wsResumo.getCell(`B${rIdx}`).value = `${data.retention.retentionRate}%`;
    wsResumo.getCell(`A${rIdx}`).font = { bold: true, color: { argb: TEXT_DARK } };
    rIdx++;
    wsResumo.getCell(`A${rIdx}`).value = 'Ativos / Total:';
    wsResumo.getCell(`B${rIdx}`).value = `${data.retention.activeCount} de ${data.retention.totalBaptized} ativos`;
    wsResumo.getCell(`A${rIdx}`).font = { bold: true, color: { argb: TEXT_DARK } };
  }


  // ==========================================
  // ABA 2 — PARTICIPANTES DO PERÍODO
  // ==========================================
  const wsPart = workbook.addWorksheet('Participantes', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsPart.columns = [
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Organização', key: 'organization', width: 25 },
    { header: 'Idade', key: 'age', width: 15 },
    { header: 'Domingos presentes', key: 'presentMeetings', width: 20 },
    { header: 'Total domingos analisados', key: 'totalMeetings', width: 25 },
    { header: 'Percentual de participação', key: 'percentage', width: 25 },
    { header: 'Última presença', key: 'lastPresence', width: 18 },
    { header: 'Classificação', key: 'classification', width: 25 },
  ];
  
  applyHeaderStyle(wsPart.getRow(1));
  wsPart.getColumn('percentage').numFmt = '0%';

  const sortedParticipants = [...data.participants].filter(p => p.presentMeetings > 0).sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });
  
  sortedParticipants.forEach(p => {
    const row = wsPart.addRow({
      ...p,
      percentage: p.totalMeetings > 0 ? p.presentMeetings / p.totalMeetings : 0
    });
    applyRowStyle(row);
    row.getCell('percentage').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('presentMeetings').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('totalMeetings').alignment = { horizontal: 'center', vertical: 'middle' };
  });
  
  wsPart.autoFilter = 'A1:H1';


  // ==========================================
  // ABA 3 — HISTÓRICO DE FREQUÊNCIA
  // ==========================================
  const wsHist = workbook.addWorksheet('Histórico', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
  const dateCols = data.attendanceHistory.dates.map(d => ({ header: d, key: d, width: 12 }));
  
  wsHist.columns = [
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Organização', key: 'organization', width: 25 },
    ...dateCols,
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Percentual', key: 'percentage', width: 15 }
  ];

  applyHeaderStyle(wsHist.getRow(1));
  wsHist.getColumn('percentage').numFmt = '0%';

  data.attendanceHistory.records.forEach(r => {
    const rowData: any = { name: r.name, organization: r.organization, total: r.total, percentage: r.percentage };
    data.attendanceHistory.dates.forEach(d => {
      rowData[d] = r.dates[d];
    });
    
    const row = wsHist.addRow(rowData);
    applyRowStyle(row);
    
    // Style checkmarks and crosses
    data.attendanceHistory.dates.forEach((d, idx) => {
      const cell = row.getCell(idx + 3); // A=1, B=2, Dates start at 3
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (cell.value === '✓') {
        cell.font = { color: { argb: 'FF047857' }, bold: true }; // success
      } else if (cell.value === '×') {
        cell.font = { color: { argb: 'FFDC2626' } }; // error
      } else if (cell.value === '-') {
        cell.font = { color: { argb: 'FF94A3B8' } }; // muted
      }
    });
    const totalCell = row.getCell(data.attendanceHistory.dates.length + 3);
    totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
    
    const percCell = row.getCell(data.attendanceHistory.dates.length + 4);
    percCell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const lastColLetter = wsHist.getColumn(wsHist.columns.length).letter;
  wsHist.autoFilter = `A1:${lastColLetter}1`;


  // ==========================================
  // ABA 5 — ORGANIZAÇÕES
  // ==========================================
  const wsOrg = workbook.addWorksheet('Organizações', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsOrg.columns = [
    { header: 'Organização', key: 'organization', width: 35 },
    { header: 'Quantidade de membros', key: 'membersCount', width: 25 },
    { header: 'Média por reunião', key: 'averageAttendance', width: 25 },
    { header: 'Participação média', key: 'averagePercentage', width: 25 },
    { header: 'Status cadastral', key: 'cadastralStatus', width: 25 },
  ];

  applyHeaderStyle(wsOrg.getRow(1));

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

  sortedOrgs.forEach(org => {
    const row = wsOrg.addRow({
      organization: org.organization,
      membersCount: org.membersCount,
      averageAttendance: typeof org.averageAttendance === 'number' ? org.averageAttendance.toFixed(1) : org.averageAttendance,
      averagePercentage: org.averagePercentage,
      cadastralStatus: org.cadastralStatus
    });
    applyRowStyle(row);
    row.getCell('membersCount').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('averageAttendance').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('averagePercentage').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('cadastralStatus').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  wsOrg.autoFilter = 'A1:D1';


  // ==========================================
  // ABA 5 (ACOMPANHAMENTO)
  // ==========================================
  const wsAcomp = workbook.addWorksheet('Acompanhamento', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsAcomp.columns = [
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Organização', key: 'organization', width: 25 },
    { header: 'Categoria', key: 'category', width: 25 },
    { header: 'Participação', key: 'participation', width: 20 },
  ];

  applyHeaderStyle(wsAcomp.getRow(1));

  data.followUp.forEach(f => {
    if (f.category === 'Redução recente' || f.category === 'Baixa constância' || f.category === 'Sem participação recente') {
      const row = wsAcomp.addRow(f);
      applyRowStyle(row);
      row.getCell('participation').alignment = { horizontal: 'center', vertical: 'middle' };
      
      // Highlight category column based on risk
      const catCell = row.getCell('category');
      if (f.category === 'Sem participação recente' || f.category === 'Redução recente') {
        catCell.font = { color: { argb: 'FFDC2626' }, bold: true };
      } else if (f.category === 'Baixa constância') {
        catCell.font = { color: { argb: 'FFD97706' }, bold: true };
      }
    }
  });

  wsAcomp.autoFilter = 'A1:D1';

  // ==========================================
  // ABA 6 — RETENÇÃO DE MEMBROS NOVOS
  // ==========================================
  if (data.retention) {
    const wsRetencao = workbook.addWorksheet('Retenção de membros novos');

    wsRetencao.getColumn('A').width = 34;
    wsRetencao.getColumn('B').width = 20;
    wsRetencao.getColumn('C').width = 28;
    wsRetencao.getColumn('D').width = 16;
    wsRetencao.getColumn('E').width = 20;
    wsRetencao.getColumn('F').width = 26;

    // Cabeçalho Geral da Aba
    wsRetencao.mergeCells('A1:F1');
    const titleCell = wsRetencao.getCell('A1');
    titleCell.value = 'Contagem+ | Retenção de Membros Novos';
    titleCell.font = { size: 16, bold: true, color: { argb: THEME_PRIMARY } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

    // --- SEÇÃO 1: RESUMO ---
    let curRow = 3;
    wsRetencao.getCell(`A${curRow}`).value = 'Resumo';
    wsRetencao.getCell(`A${curRow}`).font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };
    curRow++;

    const summaryItems = [
      { label: 'Período:', value: data.retention.periodLabel },
      { label: 'Batizados:', value: data.retention.totalBaptized },
      { label: 'Ativos:', value: data.retention.activeCount },
      { label: 'Inativos:', value: data.retention.inactiveCount },
      { label: 'Retenção:', value: `${data.retention.retentionRate}%` },
      { label: 'Critério:', value: data.retention.criteriaDescription }
    ];

    summaryItems.forEach(item => {
      const labelCell = wsRetencao.getCell(`A${curRow}`);
      labelCell.value = item.label;
      labelCell.font = { bold: true, color: { argb: TEXT_DARK } };
      
      const valCell = wsRetencao.getCell(`B${curRow}`);
      valCell.value = item.value;
      valCell.font = { color: { argb: TEXT_DARK } };
      curRow++;
    });

    curRow += 2;

    // --- SEÇÃO 2: TABELA NOMINAL ---
    wsRetencao.getCell(`A${curRow}`).value = 'Tabela nominal';
    wsRetencao.getCell(`A${curRow}`).font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };
    curRow++;

    const nominalHeaderRow = wsRetencao.getRow(curRow);
    nominalHeaderRow.values = [
      'Nome',
      'Data batismo',
      'Organização',
      'Status',
      'Última presença',
      'Presenças consideradas'
    ];
    applyHeaderStyle(nominalHeaderRow);
    curRow++;

    if (data.retention.members.length > 0) {
      data.retention.members.forEach(m => {
        const row = wsRetencao.getRow(curRow);
        row.values = [
          m.name,
          m.baptismDate,
          m.organization,
          m.status,
          m.lastPresence,
          m.consideredPresences
        ];
        applyRowStyle(row);

        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

        const statusCell = row.getCell(4);
        if (m.status === 'Ativo') {
          statusCell.font = { color: { argb: 'FF16A34A' }, bold: true };
        } else {
          statusCell.font = { color: { argb: 'FFDC2626' }, bold: true };
        }
        curRow++;
      });
    } else {
      const emptyRow = wsRetencao.getRow(curRow);
      emptyRow.getCell(1).value = 'Nenhum membro batizado nos últimos 12 meses.';
      emptyRow.getCell(1).font = { italic: true, color: { argb: 'FF64748B' } };
      curRow++;
    }

    curRow += 2;

    // --- SEÇÃO 3: TABELA DE COORTES MENSAIS ---
    wsRetencao.getCell(`A${curRow}`).value = 'Tabela de coortes mensais';
    wsRetencao.getCell(`A${curRow}`).font = { size: 14, bold: true, color: { argb: THEME_PRIMARY } };
    curRow++;

    const cohortHeaderRow = wsRetencao.getRow(curRow);
    cohortHeaderRow.values = [
      'Mês do batismo',
      'Total',
      'Ativos',
      'Inativos',
      'Retenção'
    ];
    applyHeaderStyle(cohortHeaderRow);
    curRow++;

    if (data.retention.cohorts && data.retention.cohorts.length > 0) {
      data.retention.cohorts.forEach(c => {
        const row = wsRetencao.getRow(curRow);
        row.values = [
          c.monthLabel,
          c.total,
          c.active,
          c.inactive,
          `${c.retentionRate}%`
        ];
        applyRowStyle(row);
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        curRow++;
      });
    } else {
      const emptyRow = wsRetencao.getRow(curRow);
      emptyRow.getCell(1).value = 'Nenhuma coorte com batismos no período.';
      emptyRow.getCell(1).font = { italic: true, color: { argb: 'FF64748B' } };
      curRow++;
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

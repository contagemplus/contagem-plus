import * as ExcelJS from 'exceljs';
import { OrganizationReportData } from '../reports/types';

export async function downloadOrganizationReportExcel(
  data: OrganizationReportData,
  fileName: string
): Promise<void> {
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
  wsResumo.getColumn('B').width = 20;

  wsResumo.addRow([data.organizationName]);
  wsResumo.getCell('A1').font = { size: 16, bold: true, color: { argb: THEME_PRIMARY } };
  wsResumo.addRow(['Período Analisado:', data.periodLabel]);
  wsResumo.addRow([]);

  const resumoHeaders = wsResumo.addRow(['Indicador', 'Valor']);
  applyHeaderStyle(resumoHeaders);

  const maxAtt = data.maxAttendance ? `${data.maxAttendance.value} (${data.maxAttendance.date})` : '0';
  const eligible = data.totalEligibleMeetings;

  const resumoData = [
    ['Total de Membros', data.totalMembers],
    ['Média de Participação', data.averageAttendance.toFixed(1)],
    ['Maior Participação', maxAtt],
    ['Reuniões Analisadas', eligible]
  ];

  resumoData.forEach(item => {
    const row = wsResumo.addRow(item);
    applyRowStyle(row);
  });

  // ==========================================
  // ABA 2 — PARTICIPANTES
  // ==========================================
  const wsPartic = workbook.addWorksheet('Participantes', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsPartic.columns = [
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Idade', key: 'age', width: 15 },
    { header: 'Domingos presentes', key: 'present', width: 22 },
    { header: 'Total domingos analisados', key: 'total', width: 25 },
    { header: 'Percentual de participação', key: 'perc', width: 25 },
    { header: 'Última presença', key: 'lastPresence', width: 18 },
    { header: 'Classificação', key: 'classification', width: 25 },
  ];

  applyHeaderStyle(wsPartic.getRow(1));
  wsPartic.autoFilter = 'A1:G1';
  wsPartic.getColumn('perc').numFmt = '0%';

  const validMembers = data.members.filter(m => m.presentMeetings > 0);
  
  validMembers.sort((a, b) => {
    if (b.presentMeetings !== a.presentMeetings) return b.presentMeetings - a.presentMeetings;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.name.localeCompare(b.name);
  });

  validMembers.forEach(m => {
    const row = wsPartic.addRow({
      name: m.name,
      age: m.ageText || '-',
      present: m.presentMeetings,
      total: m.eligibleMeetings,
      perc: m.eligibleMeetings > 0 ? m.presentMeetings / m.eligibleMeetings : 0,
      lastPresence: m.lastPresence || 'Nenhuma',
      classification: m.context || '-'
    });
    applyRowStyle(row);
    row.getCell('present').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('total').alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell('perc').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  // ==========================================
  // ABA 3 — HISTÓRICO
  // ==========================================
  if (data.history && data.history.dates.length > 0) {
    const wsHist = workbook.addWorksheet('Histórico', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
    
    const dates = data.history.dates;
    
    const histColumns: any[] = [
      { header: 'Nome', key: 'name', width: 35 },
      
    ];
    dates.forEach(d => {
      histColumns.push({ header: d, key: d, width: 15 });
    });
    histColumns.push({ header: 'Total', key: 'total', width: 12 }, { header: 'Percentual', key: 'perc', width: 15 });
    wsHist.columns = histColumns;
    wsHist.getColumn('perc').numFmt = '0%';
    applyHeaderStyle(wsHist.getRow(1));
    wsHist.autoFilter = `A1:${wsHist.getColumn(histColumns.length).letter}1`;
    
    data.history.records.forEach(rec => {
      
      const totalParts = rec.total.split('/');
      const pCount = parseInt(totalParts[0], 10);
      const elCount = parseInt(totalParts[1], 10);
      const perc = elCount > 0 ? pCount / elCount : 0;
      const rowData: any = { name: rec.name,  total: rec.total, perc: perc };
      dates.forEach(d => {
        rowData[d] = rec.presences[d];
      });
      
      const row = wsHist.addRow(rowData);
      applyRowStyle(row);
      
      // Center the checkmarks and color them
      dates.forEach((d, i) => {
        const cell = row.getCell(i + 3);
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (cell.value === '✓') {
          cell.font = { color: { argb: 'FF047857' }, bold: true }; // success green
        } else if (cell.value === '×') {
          cell.font = { color: { argb: 'FFDC2626' } }; // error red
        } else if (cell.value === '-') {
          cell.font = { color: { argb: 'FF94A3B8' } }; // muted slate
        }
      });
      
      const totalCell = row.getCell(dates.length + 3);
      totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
      const percCell = row.getCell(dates.length + 4);
      percCell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  }

  // ==========================================
  // ABA 4 (ACOMPANHAMENTO)
  // ==========================================
  const wsAcomp = workbook.addWorksheet('Acompanhamento', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsAcomp.columns = [
    { header: 'Nome', key: 'name', width: 35 },
    { header: 'Status', key: 'status', width: 25 },
    { header: 'Participação', key: 'participation', width: 20 },
    { header: 'Telefone', key: 'phone', width: 20 }
  ];

  applyHeaderStyle(wsAcomp.getRow(1));
  wsAcomp.autoFilter = 'A1:D1';

  data.attentionMembers.forEach(m => {
    const row = wsAcomp.addRow({
      name: m.name,
      status: m.context || '-',
      participation: `${m.percentage}%`,
      phone: m.phone || '-'
    });
    applyRowStyle(row);
    row.getCell('participation').alignment = { horizontal: 'center', vertical: 'middle' };
  });

  // Write and download
  const buffer = await workbook.xlsx.writeBuffer();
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

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AttendanceReportData } from './attendance-report-data';
import { formatarTelefoneBrasil } from '../utils/phone';
import { normalizeUnitSlug } from '../utils/string';

export interface PDFExportOptions {
  includeNominalList: boolean;
  includeDetailedFollowUp: boolean;
  includePhone: boolean;
  includeNotes: boolean;
}

export function generateAttendancePdf(report: AttendanceReportData, options: PDFExportOptions, unitName: string) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  doc.setProperties({
    title: 'Contagem+ - Relatório de Frequência',
    subject: 'Relatório interno da reunião sacramental',
    creator: 'Contagem+'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - 2 * margin;

  let cursorY = margin;

  // Colors based on Material Design 3 (Light Theme)
  const primary = [13, 148, 136] as [number, number, number]; 
  const onSurface = [29, 27, 32] as [number, number, number];
  const onSurfaceVariant = [73, 69, 79] as [number, number, number];
  const surfaceContainerLow = [247, 242, 250] as [number, number, number];
  const outline = [121, 116, 126] as [number, number, number];

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - margin - 15) {
      doc.addPage();
      cursorY = margin;
    }
  };

  const addSectionTitle = (title: string, y: number) => {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    doc.text(title.toUpperCase(), margin, y);
    return y + 8;
  };

  const drawPageFooter = () => {
    const pageCount = (doc as any).internal.getNumberOfPages();
    const generationDate = format(new Date(), "dd/MM/yyyy 'às' HH:mm");
    
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      
      // Generation date
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(`Gerado em ${generationDate}`, margin, pageHeight - margin);
      
      // Standard footer
      doc.text('Contagem+ • Uso interno', pageWidth / 2, pageHeight - margin, { align: 'center' });
      doc.text(`Página ${i} de ${pageCount}`, pageWidth - margin, pageHeight - margin, { align: 'right' });
      
      if (options.includePhone) {
         doc.setFontSize(7);
         doc.text('Telefones refletem o cadastro existente no momento da exportação.', pageWidth / 2, pageHeight - margin + 4, { align: 'center' });
      }
    }
  };

  // 1. CABEÇALHO
  const formattedDate = format(parseISO(report.meeting.date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...primary);
  doc.text('Contagem+', margin, cursorY);
  cursorY += 5;

  
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...onSurface);
  doc.text(unitName, margin, cursorY);
  cursorY += 7;
  
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text(`Reunião Sacramental - ${formattedDate}`, margin, cursorY);
  cursorY += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Relatório interno de apoio • Não substitui o registro oficial no Ferramentas do Membro/LCR', margin, cursorY);
  
  cursorY += 12;

  // 2. PARTICIPAÇÃO
  ensureSpace(40);
  cursorY = addSectionTitle('Participação', cursorY);
  
  const cardWidth = (contentWidth - 15) / 4;
  
  const drawStatCard = (title: string, value: string, x: number, y: number) => {
    doc.setFillColor(...surfaceContainerLow);
    doc.setDrawColor(...outline);
    doc.setLineWidth(0.1);
    doc.roundedRect(x, y, cardWidth, 20, 2, 2, 'FD');
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...onSurfaceVariant);
    doc.text(title, x + cardWidth / 2, y + 6, { align: 'center' });
    
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    doc.text(value, x + cardWidth / 2, y + 15, { align: 'center' });
  };
  
  drawStatCard('Total', report.participation.total.toString(), margin, cursorY);
  drawStatCard('Membros', report.participation.membersPresent.toString(), margin + cardWidth + 5, cursorY);
  drawStatCard('Visitantes', report.participation.visitors.toString(), margin + 2 * (cardWidth + 5), cursorY);
  drawStatCard('Transmissão', report.participation.online.toString(), margin + 3 * (cardWidth + 5), cursorY);
  
  cursorY += 25;
  
  if (report.participation.rosterSize > 0) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...onSurfaceVariant);
    const rate = report.participation.rosterPresenceRate ? report.participation.rosterPresenceRate.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0,0';
    doc.text(`Presença na lista de frequência: ${report.participation.membersPresent} de ${report.participation.rosterSize} • ${rate}%`, margin, cursorY);
    cursorY += 10;
  } else {
    cursorY += 5;
  }

  // 3. PARTICIPAÇÃO RECENTE
  if (report.recentTrend && report.recentTrend.history.length > 0) {
    ensureSpace(40);
    cursorY = addSectionTitle('PARTICIPAÇÃO RECENTE', cursorY);
    
    const chartHeight = 25;
    const chartWidth = contentWidth * 0.6; // 60% of width
    
    // Draw chart axes
    doc.setDrawColor(...outline);
    doc.setLineWidth(0.1);
    doc.line(margin, cursorY + chartHeight, margin + chartWidth, cursorY + chartHeight);
    
    const maxVal = Math.max(...report.recentTrend.history.map(h => h.total), 1);
    const minVal = 0; // Escala começando em zero
    
    const points = report.recentTrend.history.length;
    const xStep = points > 1 ? chartWidth / (points - 1) : chartWidth / 2;
    
    let prevX = -1;
    let prevY = -1;
    
    doc.setFillColor(...primary);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.5);
    
    report.recentTrend.history.forEach((point, i) => {
      const x = points === 1 ? margin + xStep : margin + (i * xStep);
      const y = cursorY + chartHeight - ((point.total - minVal) / (maxVal - minVal) * chartHeight);
      
      if (prevX !== -1) {
        doc.line(prevX, prevY, x, y);
      }
      
      doc.circle(x, y, 1.5, 'FD');
      
      // Short date e.g. 26/07
      const shortDate = format(parseISO(point.date), "dd/MM");
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(shortDate, x, cursorY + chartHeight + 4, { align: 'center' });
      
      // Value near point
      doc.setFontSize(7);
      doc.setTextColor(...primary);
      doc.text(point.total.toString(), x, y - 2, { align: 'center' });
      
      prevX = x;
      prevY = y;
    });
    
    // Trend stats on the right
    const statsX = margin + chartWidth + 15;
    let statY = cursorY + 5;
    
    if (report.recentTrend.averagePreviousCount !== null && report.recentTrend.averagePrevious4 !== null) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(`Média (${report.recentTrend.averagePreviousCount} anter.):`, statsX, statY);
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...onSurface);
      doc.text(report.recentTrend.averagePrevious4.toString(), statsX + 35, statY, { align: 'right' });
      statY += 6;
    }
    
    if (report.recentTrend.differenceVsPrevious !== null) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurfaceVariant);
      doc.text('Vs reunião anterior:', statsX, statY);
      
      doc.setFont('helvetica', 'bold');
      const diffStr = report.recentTrend.differenceVsPrevious > 0 ? `+${report.recentTrend.differenceVsPrevious}` : report.recentTrend.differenceVsPrevious.toString();
      
      if (report.recentTrend.differenceVsPrevious > 0) doc.setTextColor(20, 108, 46); // Green
      else if (report.recentTrend.differenceVsPrevious < 0) doc.setTextColor(179, 38, 30); // Red
      else doc.setTextColor(...onSurface);
      
      doc.text(diffStr, statsX + 35, statY, { align: 'right' });
    }
    
    cursorY += chartHeight + 15;
  }

  // 4. PARTICIPAÇÃO SACRAMENTAL POR ORGANIZAÇÃO
  ensureSpace(40);
  cursorY = addSectionTitle('PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO', cursorY);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Presentes / pessoas na lista de frequência', margin, cursorY - 2);
  cursorY += 4;
  
  const validOrgs = report.organizationBreakdown.filter(org => org.organization !== 'Não definido' && org.rosterCount > 0);
  
  if (validOrgs.length === 0) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...onSurfaceVariant);
    doc.text('Análise por organização indisponível.', margin, cursorY);
    cursorY += 5;
    doc.text(`${report.dataQuality.undefinedOrganizationCount} pessoas desta reunião estão sem organização definida.`, margin, cursorY);
    cursorY += 10;
  } else {
    // Draw valid orgs
    validOrgs.forEach(org => {
      ensureSpace(12);
      
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...onSurface);
      doc.text(org.organization, margin, cursorY);
      
      const statText = `${org.presentCount} / ${org.rosterCount}`;
      doc.setFont('helvetica', 'normal');
      doc.text(statText, pageWidth - margin, cursorY, { align: 'right' });
      
      cursorY += 2;
      
      const pct = org.rosterCount > 0 ? org.presentCount / org.rosterCount : 0;
      
      // Bar background
      doc.setFillColor(...surfaceContainerLow);
      doc.rect(margin, cursorY, contentWidth, 4, 'F');
      
      // Fill
      if (pct > 0) {
        doc.setFillColor(...primary);
        doc.rect(margin, cursorY, contentWidth * pct, 4, 'F');
      }
      
      cursorY += 8;
    });
    
    if (report.dataQuality.undefinedOrganizationCount > 0) {
      ensureSpace(10);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(`${report.dataQuality.undefinedOrganizationCount} pessoas sem organização definida.`, margin, cursorY);
      cursorY += 8;
    }
  } // FECHAMENTO DO ELSE DE ORGANIZAÇÕES
  
  // 5. FLUXO DE PARTICIPAÇÃO
  if (report.movement) {
    ensureSpace(35);
    cursorY = addSectionTitle('FLUXO DE PARTICIPAÇÃO', cursorY);
    
    const movX1 = margin;
    const movX2 = margin + (contentWidth / 3);
    const movX3 = margin + (2 * contentWidth / 3);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...onSurfaceVariant);
    
    doc.text('Presentes nas duas reuniões', movX1, cursorY);
    doc.text('Presentes na anterior e ausentes nesta', movX2, cursorY);
    doc.text('Presentes nesta e ausentes na anterior', movX3, cursorY);
    
    cursorY += 6;
    
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    
    doc.text(report.movement.presentBoth.toString(), movX1, cursorY);
    doc.text(report.movement.presentPreviousOnly.toString(), movX2, cursorY);
    doc.text(report.movement.presentCurrentOnly.toString(), movX3, cursorY);
    
    cursorY += 8;
    
    if (report.movement.addedToRoster > 0 || report.movement.removedFromRoster > 0) {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(`Mudanças na lista desde a reunião anterior: +${report.movement.addedToRoster} incluídos • -${report.movement.removedFromRoster} removidos`, margin, cursorY);
      cursorY += 6;
    }
  }

  // 6. ACOMPANHAMENTO DA UNIDADE
  ensureSpace(25);
  cursorY = addSectionTitle('ACOMPANHAMENTO DA UNIDADE', cursorY);
  
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...onSurfaceVariant);
  
  const completedCount = report.recentTrend ? report.recentTrend.history.length : 0;
  if (completedCount >= 1) {
    doc.text(`Histórico analisado: ${completedCount} reuniões concluídas`, margin, cursorY);
    cursorY += 5;
    if (completedCount < 4) {
      doc.text('Base histórica ainda insuficiente para alguns indicadores.', margin, cursorY);
      cursorY += 5;
    }
  }
  
  cursorY += 3;
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...primary);
  doc.text('Retornos observados nesta reunião:', margin, cursorY);
  cursorY += 5;
  
  if (report.followUp.returnedThisMeeting.length > 0) {
    report.followUp.returnedThisMeeting.forEach(p => {
      ensureSpace(8);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurface);
      doc.text(`• ${p.name}`, margin + 4, cursorY);
      cursorY += 4;
    });
  } else {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...onSurfaceVariant);
    doc.text('Nenhum retorno detectado', margin + 4, cursorY);
    cursorY += 5;
  }
  
  cursorY += 2;
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Sem presença recente:', margin, cursorY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...onSurface);
  doc.text(report.followUp.noRecentPresence.length.toString(), margin + 75, cursorY, { align: 'right' });
  
  cursorY += 6;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Redução de participação:', margin, cursorY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...onSurface);
  doc.text(report.followUp.dropRecent.length.toString(), margin + 75, cursorY, { align: 'right' });
  
  cursorY += 10;

  // 7. NOVOS MEMBROS E AMIGOS DA IGREJA
  ensureSpace(20);
  cursorY = addSectionTitle('NOVOS MEMBROS E AMIGOS DA IGREJA', cursorY);
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Novos membros:', margin, cursorY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...onSurface);
  
  if (report.newMembers.inRoster === 0) {
    doc.text('Nenhum novo membro na lista desta reunião', margin + 30, cursorY);
  } else {
    doc.text(`${report.newMembers.present} de ${report.newMembers.inRoster} presentes`, margin + 30, cursorY);
  }
  
  cursorY += 6;
  
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...onSurfaceVariant);
  doc.text('Amigos da Igreja presentes:', margin, cursorY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...onSurface);
  doc.text(report.friendsOfChurch.presentCount.toString(), margin + 75, cursorY, { align: "right" });
  
  cursorY += 10;

  // 8. CONFERÊNCIA MANUAL
  if (report.manualComparison) {
    ensureSpace(25);
    cursorY = addSectionTitle('CONFERÊNCIA MANUAL', cursorY);
    
    const conf = report.manualComparison;
    const items = [
      { label: 'Contagem nominal física', value: conf.physicalNominalCount },
      { label: 'Contagem manual', value: conf.manualCount },
      { label: 'Diferença', value: conf.difference },
      { label: 'Diferença %', value: conf.differencePercentage.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' }
    ];
    
    items.forEach(m => {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...onSurfaceVariant);
      doc.text(m.label, margin, cursorY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...onSurface);
      doc.text(m.value.toString(), margin + 50, cursorY, { align: 'right' });
      cursorY += 6;
    });
    cursorY += 4;
  }

  // 9. OBSERVAÇÃO DA REUNIÃO
  if (options.includeNotes && report.notes.trim()) {
    ensureSpace(25);
    cursorY = addSectionTitle('OBSERVAÇÃO DA REUNIÃO', cursorY);
    
    doc.setFillColor(...surfaceContainerLow);
    doc.setDrawColor(...outline);
    doc.setLineWidth(0.1);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...onSurface);
    
    const splitNotes = doc.splitTextToSize(report.notes, contentWidth - 6);
    const boxH = splitNotes.length * 5 + 6;
    
    ensureSpace(boxH + 5);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 1, 1, 'FD');
    doc.text(splitNotes, margin + 3, cursorY + 6);
    
    cursorY += boxH + 8;
  }

  // 10. ACOMPANHAMENTO DETALHADO
  if (options.includeDetailedFollowUp) {
    const hasDetailed = report.followUp.returnedThisMeeting.length > 0 || 
                        report.followUp.noRecentPresence.length > 0 || 
                        report.followUp.dropRecent.length > 0;
    
    if (hasDetailed) {
      doc.addPage();
      cursorY = margin;
      cursorY = addSectionTitle('ACOMPANHAMENTO DETALHADO', cursorY);
      
      const drawFollowUpTable = (title: string, items: any[]) => {
        if (items.length === 0) return;
        ensureSpace(20);
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...onSurface);
        doc.text(title, margin, cursorY);
        cursorY += 6;
        
        const allNoOrg = items.every(p => !p.organization || p.organization === 'Não definido');
        const includeOrg = !allNoOrg;
        
        const allNoPhone = items.every(p => !p.phone || p.phone.trim() === '');
        const includePhoneCol = options.includePhone && !allNoPhone;

        const cols = ['Nome'];
        if (includeOrg) cols.push('Organização');
        cols.push('Contexto', 'Última participação');
        if (includePhoneCol) cols.push('Telefone');
        
        const rows = items.map((p: any) => {
          let formattedDate = 'Nunca registrada';
          if (p.lastPresence) {
             formattedDate = format(parseISO(p.lastPresence), 'dd/MM/yyyy');
          }
          
          let phoneVal = '';
          if (includePhoneCol && p.phone) {
             phoneVal = formatarTelefoneBrasil(p.phone) || '';
          }
          const row = [p.name];
          if (includeOrg) row.push(p.organization && p.organization !== 'Não definido' ? p.organization : '');
          row.push(p.context || '', formattedDate);
          if (includePhoneCol) row.push(phoneVal);
          return row;
        });
        
        autoTable(doc, {
          startY: cursorY,
          head: [cols],
          body: rows,
          theme: 'grid',
          headStyles: { fillColor: surfaceContainerLow, textColor: onSurface, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: '#ffffff' },
          styles: { fontSize: 8, cellPadding: 2, textColor: onSurfaceVariant, lineColor: outline, lineWidth: 0.1 },
          margin: { left: margin, right: margin, bottom: 35 },
          showHead: 'firstPage',
          rowPageBreak: 'avoid'
        });
        
        cursorY = (doc as any).lastAutoTable.finalY + 10;
      };

      drawFollowUpTable('Retornos observados nesta reunião', report.followUp.returnedThisMeeting);
      drawFollowUpTable('Sem presença recente', report.followUp.noRecentPresence);
      drawFollowUpTable('Redução de participação', report.followUp.dropRecent);
    }
  }

  // 11. LISTA NOMINAL
  if (options.includeNominalList) {
    const presentMembers = report.nominalList.members.filter(m => m.present).sort((a, b) => a.name.localeCompare(b.name));
    const absentMembers = report.nominalList.members.filter(m => !m.present).sort((a, b) => a.name.localeCompare(b.name));
    const presentFriends = report.nominalList.friendsOfChurch.sort((a, b) => a.name.localeCompare(b.name));

    const drawDynamicTable = (title: string, list: any[], forceNewPage: boolean) => {
      if (list.length === 0) return;
      
      if (forceNewPage) {
        doc.addPage();
        cursorY = margin;
      } else {
        ensureSpace(30);
      }
      
      cursorY = addSectionTitle(title, cursorY);
      
      const allNoOrg = list.every(m => !m.organization || m.organization === 'Não definido');
      const includeOrg = !allNoOrg;
      
      const allNoPhone = list.every(m => !m.phone || m.phone.trim() === '');
      const includePhoneCol = options.includePhone && !allNoPhone;

      const cols = ['Nome'];
      if (includeOrg) cols.push('Organização');
      if (includePhoneCol) cols.push('Telefone');

      const rows = list.map(m => {
        const row = [m.name];
        if (includeOrg) row.push(m.organization && m.organization !== 'Não definido' ? m.organization : '');
        if (includePhoneCol) row.push(m.phone ? formatarTelefoneBrasil(m.phone) || '' : '');
        return row;
      });

      autoTable(doc, {
        startY: cursorY,
        head: [cols],
        body: rows,
        theme: 'grid',
        headStyles: { fillColor: primary, textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: surfaceContainerLow },
        styles: { fontSize: 8, cellPadding: 2, textColor: onSurface },
        margin: { left: margin, right: margin, bottom: 35 },
        showHead: 'everyPage',
        rowPageBreak: 'avoid'
      });
      
      cursorY = (doc as any).lastAutoTable.finalY + 10;
    };

    drawDynamicTable(`MEMBROS PRESENTES — ${presentMembers.length}`, presentMembers, false);
    drawDynamicTable(`MEMBROS AUSENTES — ${absentMembers.length}`, absentMembers, true);
    drawDynamicTable(`AMIGOS DA IGREJA PRESENTES — ${presentFriends.length}`, presentFriends, false);
  }

  drawPageFooter();

  // Save
  const dateStr = format(parseISO(report.meeting.date), "yyyy-MM-dd");
  const unitStr = normalizeUnitSlug(unitName);
  const filename = `Frequencia_${unitStr}_${dateStr}.pdf`;
  
  doc.save(filename);
}

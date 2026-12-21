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

export function generateAttendancePdf(report: AttendanceReportData, options: PDFExportOptions, unitName: string): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  doc.setProperties({
    title: `Contagem+ - Relatório de Frequência - ${unitName}`,
    subject: 'Relatório interno de apoio da liderança da reunião sacramental',
    author: 'Contagem+',
    creator: 'Contagem+ Gestão Eclesiástica'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - 2 * margin;

  let cursorY = margin;

  // Paleta Oficial Contagem+ (Design System)
  const colors = {
    primary: [0, 131, 116] as [number, number, number],        // #008374 Turquesa institucional
    primaryDark: [0, 108, 95] as [number, number, number],      // #006C5F Turquesa profundo
    primaryLight: [230, 244, 241] as [number, number, number],  // #E6F4F1 Fundo suave turquesa
    primarySubtle: [240, 253, 250] as [number, number, number], // #F0FDF4 Verde-água muito claro
    onSurface: [28, 27, 31] as [number, number, number],        // #1C1B1F Texto principal
    onSurfaceVariant: [73, 69, 79] as [number, number, number], // #49454F Texto secundário
    surfaceCard: [248, 250, 252] as [number, number, number],   // #F8FAFC Fundo de cartões
    surfaceMuted: [241, 245, 249] as [number, number, number],  // #F1F5F9 Barras de fundo
    borderLight: [226, 232, 240] as [number, number, number],   // #E2E8F0 Bordas suaves
    borderMedium: [203, 213, 225] as [number, number, number],  // #CBD5E1 Bordas médias
    success: [22, 101, 52] as [number, number, number],         // #166534 Verde sucesso
    error: [153, 27, 27] as [number, number, number],           // #991B1B Vermelho alerta
    white: [255, 255, 255] as [number, number, number]
  };

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - margin - 16) {
      doc.addPage();
      cursorY = margin;
    }
  };

  const addSectionHeader = (title: string, subtitle?: string) => {
    ensureSpace(subtitle ? 18 : 14);
    
    // Pequena barra de acento vertical à esquerda do título
    doc.setFillColor(...colors.primary);
    doc.rect(margin, cursorY + 0.5, 2.5, 5, 'F');

    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...colors.primaryDark);
    doc.text(title.toUpperCase(), margin + 5, cursorY + 4.5);

    if (subtitle) {
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(subtitle, margin + 5, cursorY + 9);
      cursorY += 12;
    } else {
      cursorY += 8;
    }
  };

  // 1. CABEÇALHO INSTITUCIONAL EDITORIAL
  const formattedDate = format(parseISO(report.meeting.date), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  const capitalizedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);

  // Topo: Marca Contagem+ e badge institucional
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...colors.primary);
  doc.text('CONTAGEM+', margin, cursorY);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...colors.onSurfaceVariant);
  doc.text('SISTEMA DE GESTÃO ECLESIÁSTICA', margin + 22, cursorY);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...colors.primaryDark);
  doc.text('RELATÓRIO SACRAMENTAL', pageWidth - margin, cursorY, { align: 'right' });

  cursorY += 2.5;

  // Linha divisória de topo
  doc.setDrawColor(...colors.primary);
  doc.setLineWidth(0.4);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);

  cursorY += 6;

  // Nome da Unidade e Data
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...colors.onSurface);
  doc.text(unitName, margin, cursorY);

  cursorY += 5.5;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...colors.onSurfaceVariant);
  doc.text(`Reunião Sacramental • ${capitalizedDate}`, margin, cursorY);

  cursorY += 4.5;

  // Aviso de uso interno e escopo da liderança
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...colors.onSurfaceVariant);
  doc.text('Relatório interno de apoio da liderança • Não substitui o lançamento oficial no Ferramentas do Membro / LCR', margin, cursorY);

  cursorY += 8;

  // 2. SEÇÃO: PARTICIPAÇÃO GERAL (CARDS KPI REFINADOS)
  addSectionHeader('Participação Geral', 'Visão consolidada de frequência física e transmissões');

  const cardSpacing = 3;
  const numCards = 4;
  const cardWidth = (contentWidth - ((numCards - 1) * cardSpacing)) / numCards;
  const cardHeight = 22;

  const drawStatCard = (
    title: string, 
    value: string, 
    subtitle: string,
    x: number, 
    y: number, 
    isHighlight = false
  ) => {
    // Fundo do card
    doc.setFillColor(isHighlight ? colors.primaryLight[0] : colors.surfaceCard[0], 
                     isHighlight ? colors.primaryLight[1] : colors.surfaceCard[1], 
                     isHighlight ? colors.primaryLight[2] : colors.surfaceCard[2]);
    doc.setDrawColor(isHighlight ? colors.primary[0] : colors.borderLight[0],
                     isHighlight ? colors.primary[1] : colors.borderLight[1],
                     isHighlight ? colors.primary[2] : colors.borderLight[2]);
    doc.setLineWidth(isHighlight ? 0.35 : 0.2);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');

    // Acento no topo do card
    if (isHighlight) {
      doc.setFillColor(...colors.primary);
      doc.roundedRect(x, y, cardWidth, 2, 1, 1, 'F');
    }

    // Título do Card
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(isHighlight ? colors.primaryDark[0] : colors.onSurfaceVariant[0],
                     isHighlight ? colors.primaryDark[1] : colors.onSurfaceVariant[1],
                     isHighlight ? colors.primaryDark[2] : colors.onSurfaceVariant[2]);
    doc.text(title.toUpperCase(), x + (cardWidth / 2), y + 6.5, { align: 'center' });

    // Valor Principal
    doc.setFontSize(14.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(isHighlight ? colors.primaryDark[0] : colors.onSurface[0],
                     isHighlight ? colors.primaryDark[1] : colors.onSurface[1],
                     isHighlight ? colors.primaryDark[2] : colors.onSurface[2]);
    doc.text(value, x + (cardWidth / 2), y + 14.5, { align: 'center' });

    // Subtítulo
    doc.setFontSize(6.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.onSurfaceVariant);
    doc.text(subtitle, x + (cardWidth / 2), y + 19, { align: 'center' });
  };

  const totalStr = report.participation.total.toString();
  const membersStr = report.participation.membersPresent.toString();
  const visitorsStr = report.participation.visitors.toString();
  const onlineStr = report.participation.online.toString();

  const membersPct = report.participation.total > 0 
    ? `${Math.round((report.participation.membersPresent / report.participation.total) * 100)}% do total`
    : '0% do total';

  drawStatCard('Total Geral', totalStr, 'participantes', margin, cursorY, true);
  drawStatCard('Membros', membersStr, membersPct, margin + (cardWidth + cardSpacing), cursorY);
  drawStatCard('Visitantes', visitorsStr, 'físicos presenciais', margin + 2 * (cardWidth + cardSpacing), cursorY);
  drawStatCard('Transmissão', onlineStr, 'conexões remotas', margin + 3 * (cardWidth + cardSpacing), cursorY);

  cursorY += cardHeight + 4;

  // Faixa de taxa de presença na lista nominal
  if (report.participation.rosterSize > 0) {
    const rateVal = report.participation.rosterPresenceRate || 0;
    const rateStr = rateVal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    
    doc.setFillColor(...colors.surfaceCard);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.roundedRect(margin, cursorY, contentWidth, 9, 1.5, 1.5, 'FD');

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.onSurface);
    doc.text(
      `Presença nominal na lista da congregação: `,
      margin + 4,
      cursorY + 5.5
    );

    const txtLen = doc.getTextWidth(`Presença nominal na lista da congregação: `);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...colors.primaryDark);
    doc.text(
      `${report.participation.membersPresent} de ${report.participation.rosterSize} membros (${rateStr}%)`,
      margin + 4 + txtLen,
      cursorY + 5.5
    );

    // Mini barra de progresso horizontal dentro da faixa
    const barW = 45;
    const barX = pageWidth - margin - barW - 4;
    const barY = cursorY + 3;
    const barH = 3;

    doc.setFillColor(...colors.surfaceMuted);
    doc.roundedRect(barX, barY, barW, barH, 1, 1, 'F');

    const fillW = Math.max(0, Math.min(barW, barW * (rateVal / 100)));
    if (fillW > 0) {
      doc.setFillColor(...colors.primary);
      doc.roundedRect(barX, barY, fillW, barH, 1, 1, 'F');
    }

    cursorY += 12;
  } else {
    cursorY += 4;
  }

  // 3. SEÇÃO: TENDÊNCIA HISTÓRICA RECENTE
  if (report.recentTrend && report.recentTrend.history.length > 0) {
    ensureSpace(42);
    addSectionHeader('Tendência Histórica Recente', 'Evolução da participação total nas reuniões registradas');

    const chartW = contentWidth * 0.62;
    const chartH = 26;
    const chartX = margin;
    const chartY = cursorY + 2;

    const hist = report.recentTrend.history;
    const maxVal = Math.max(...hist.map(h => h.total), 1);
    const minVal = 0; // Escala fixa começando no zero para precisão visual

    // Fundo do gráfico com linhas de grade suaves
    doc.setFillColor(...colors.surfaceCard);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.roundedRect(chartX, chartY - 2, chartW, chartH + 11, 2, 2, 'FD');

    // Linha de grade intermediária (50%)
    const midY = chartY + (chartH / 2);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.15);
    doc.line(chartX + 4, midY, chartX + chartW - 4, midY);

    // Eixo base horizontal
    doc.line(chartX + 4, chartY + chartH, chartX + chartW - 4, chartY + chartH);

    const ptsCount = hist.length;
    const stepX = ptsCount > 1 ? (chartW - 20) / (ptsCount - 1) : (chartW - 20) / 2;
    const startX = chartX + 10;

    const coords: { x: number; y: number; val: number; date: string }[] = [];

    hist.forEach((pt, i) => {
      const cx = ptsCount === 1 ? chartX + (chartW / 2) : startX + (i * stepX);
      const cy = chartY + chartH - ((pt.total - minVal) / (maxVal - minVal) * chartH);
      const shortD = format(parseISO(pt.date), "dd/MM");
      coords.push({ x: cx, y: cy, val: pt.total, date: shortD });
    });

    // Área sombreada sob a curva (polígono suave)
    if (coords.length > 1) {
      doc.setFillColor(...colors.primarySubtle);
      // Criar área fechada preenchida sob a curva
      const poly = [...coords.map(c => [c.x, c.y]), [coords[coords.length - 1].x, chartY + chartH], [coords[0].x, chartY + chartH]];
      const polyPoints = poly.map(p => ({ x: p[0], y: p[1] }));
      // Desenhar polígono usando caminhos se disponível ou linhas
      try {
        const lines: [number, number][] = [];
        for (let i = 1; i < polyPoints.length; i++) {
          lines.push([polyPoints[i].x - polyPoints[i-1].x, polyPoints[i].y - polyPoints[i-1].y]);
        }
        doc.lines(lines, polyPoints[0].x, polyPoints[0].y, [1, 1], 'F', true);
      } catch {
        // Fallback silencioso se doc.lines não aplicar
      }
    }

    // Desenhar a linha conectora principal em turquesa
    doc.setDrawColor(...colors.primary);
    doc.setLineWidth(0.65);
    for (let i = 0; i < coords.length - 1; i++) {
      doc.line(coords[i].x, coords[i].y, coords[i + 1].x, coords[i + 1].y);
    }

    // Desenhar os nós circulares e os valores
    coords.forEach((c) => {
      // Círculo externo
      doc.setFillColor(...colors.white);
      doc.setDrawColor(...colors.primary);
      doc.setLineWidth(0.5);
      doc.circle(c.x, c.y, 1.8, 'FD');

      // Ponto interno
      doc.setFillColor(...colors.primary);
      doc.circle(c.x, c.y, 0.8, 'F');

      // Valor numérico acima do nó
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.primaryDark);
      doc.text(c.val.toString(), c.x, c.y - 3, { align: 'center' });

      // Data formatada abaixo
      doc.setFontSize(6.8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(c.date, c.x, chartY + chartH + 5, { align: 'center' });
    });

    // Quadro de Estatísticas Comparativas à Direita
    const panelX = margin + chartW + 4;
    const panelW = contentWidth - chartW - 4;
    const panelH = chartH + 11;

    doc.setFillColor(...colors.surfaceCard);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.roundedRect(panelX, chartY - 2, panelW, panelH, 2, 2, 'FD');

    let py = chartY + 2.5;

    // Linha 1: Média
    if (report.recentTrend.averagePrevious4 !== null && report.recentTrend.averagePreviousCount !== null) {
      doc.setFontSize(7.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(`MÉDIA (${report.recentTrend.averagePreviousCount} ANTERIORES)`, panelX + 4, py);

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurface);
      doc.text(report.recentTrend.averagePrevious4.toString(), panelX + panelW - 4, py + 4.5, { align: 'right' });
      py += 11;
    }

    // Linha 2: Variação vs. Anterior
    if (report.recentTrend.differenceVsPrevious !== null) {
      doc.setFontSize(7.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text('VS. REUNIÃO ANTERIOR', panelX + 4, py);

      const diff = report.recentTrend.differenceVsPrevious;
      const diffStr = diff > 0 ? `+${diff}` : diff.toString();
      const isPositive = diff > 0;
      const isNeutral = diff === 0;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      if (isPositive) doc.setTextColor(...colors.success);
      else if (isNeutral) doc.setTextColor(...colors.onSurface);
      else doc.setTextColor(...colors.error);

      doc.text(diffStr, panelX + panelW - 4, py + 4.5, { align: 'right' });
      py += 11;
    }

    // Linha 3: Reunião anterior
    if (report.recentTrend.previousMeetingTotal !== null) {
      doc.setFontSize(7.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text('TOTAL ANTERIOR', panelX + 4, py);

      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurface);
      doc.text(report.recentTrend.previousMeetingTotal.toString(), panelX + panelW - 4, py + 4, { align: 'right' });
    }

    cursorY += panelH + 6;
  }

  // 4. SEÇÃO: PRESENÇA SACRAMENTAL POR ORGANIZAÇÃO
  ensureSpace(38);
  addSectionHeader('Presença Sacramental por Organização', 'Participação presencial de membros cadastrados em cada organização');

  const validOrgs = report.organizationBreakdown.filter(o => o.organization !== 'Não definido' && o.rosterCount > 0);

  if (validOrgs.length === 0) {
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...colors.onSurfaceVariant);
    doc.text('Detalhamento por organização não disponível para os registros desta reunião.', margin, cursorY);
    cursorY += 8;
  } else {
    validOrgs.forEach((org) => {
      ensureSpace(9.5);

      const pct = org.rosterCount > 0 ? (org.presentCount / org.rosterCount) : 0;
      const pctStr = `${Math.round(pct * 100)}%`;
      const ratioStr = `${org.presentCount} de ${org.rosterCount} (${pctStr})`;

      // Nome da Organização
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurface);
      doc.text(org.organization, margin, cursorY);

      // Quociente e % à direita
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(ratioStr, pageWidth - margin, cursorY, { align: 'right' });

      cursorY += 2;

      // Barra de progresso com cantos arredondados
      const barHeight = 3.2;
      doc.setFillColor(...colors.surfaceMuted);
      doc.roundedRect(margin, cursorY, contentWidth, barHeight, 1, 1, 'F');

      if (pct > 0) {
        const fillW = Math.max(2, contentWidth * pct);
        doc.setFillColor(...colors.primary);
        doc.roundedRect(margin, cursorY, fillW, barHeight, 1, 1, 'F');
      }

      cursorY += barHeight + 3.8;
    });

    if (report.dataQuality.undefinedOrganizationCount > 0) {
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(`* ${report.dataQuality.undefinedOrganizationCount} pessoa(s) na congregação sem organização vinculada.`, margin, cursorY);
      cursorY += 6;
    }
    cursorY += 2;
  }

  // 5. SEÇÃO: FLUXO DE PARTICIPAÇÃO
  if (report.movement) {
    ensureSpace(32);
    addSectionHeader('Fluxo de Participação', 'Comparativo de constância entre a reunião atual e a anterior');

    const movCardW = (contentWidth - 6) / 3;
    const movCardH = 17;

    const drawMovCard = (title: string, value: number, desc: string, x: number) => {
      doc.setFillColor(...colors.surfaceCard);
      doc.setDrawColor(...colors.borderLight);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, cursorY, movCardW, movCardH, 2, 2, 'FD');

      doc.setFontSize(7.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(title.toUpperCase(), x + (movCardW / 2), cursorY + 5, { align: 'center' });

      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.primaryDark);
      doc.text(value.toString(), x + (movCardW / 2), cursorY + 11.5, { align: 'center' });

      doc.setFontSize(6.8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(desc, x + (movCardW / 2), cursorY + 15, { align: 'center' });
    };

    drawMovCard('Presentes em ambas', report.movement.presentBoth, 'constância preservada', margin);
    drawMovCard('Ausentes nesta', report.movement.presentPreviousOnly, 'estiveram na anterior', margin + movCardW + 3);
    drawMovCard('Retornos / Novos', report.movement.presentCurrentOnly, 'não vieram na anterior', margin + 2 * (movCardW + 3));

    cursorY += movCardH + 4;

    if (report.movement.addedToRoster > 0 || report.movement.removedFromRoster > 0) {
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(`Variações no cadastro: +${report.movement.addedToRoster} incluído(s) • -${report.movement.removedFromRoster} removido(s) da lista`, margin, cursorY);
      cursorY += 6;
    }
    cursorY += 2;
  }

  // 6. SEÇÃO: ACOMPANHAMENTO DA UNIDADE & RETORNOS
  ensureSpace(28);
  addSectionHeader('Acompanhamento da Unidade', 'Sinais de retenção, retornos e membros para acompanhamento da liderança');

  // Retornos observados
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...colors.primaryDark);
  doc.text('Retornos observados nesta reunião:', margin, cursorY);
  cursorY += 4.5;

  if (report.followUp.returnedThisMeeting.length > 0) {
    report.followUp.returnedThisMeeting.forEach(p => {
      ensureSpace(6);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...colors.onSurface);
      doc.text(`• ${p.name}`, margin + 3, cursorY);

      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...colors.onSurfaceVariant);
      const orgTxt = p.organization && p.organization !== 'Não definido' ? ` (${p.organization})` : '';
      doc.text(`${orgTxt} — ${p.context}`, margin + 6 + doc.getTextWidth(`• ${p.name}`), cursorY);

      cursorY += 4.5;
    });
  } else {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...colors.onSurfaceVariant);
    doc.text('Nenhum retorno de membro ausente prolongado detectado nesta reunião.', margin + 3, cursorY);
    cursorY += 5;
  }

  // Indicadores de Alerta Resumidos
  cursorY += 2;
  const noRecentCount = report.followUp.noRecentPresence.length;
  const dropRecentCount = report.followUp.dropRecent.length;

  const drawAlertTag = (label: string, count: number, x: number, w: number) => {
    doc.setFillColor(...colors.surfaceCard);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, cursorY, w, 8, 1.5, 1.5, 'FD');

    doc.setFontSize(7.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.onSurfaceVariant);
    doc.text(label, x + 3, cursorY + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...colors.onSurface);
    doc.text(count.toString(), x + w - 4, cursorY + 5.2, { align: 'right' });
  };

  const tagW = (contentWidth - 4) / 2;
  drawAlertTag('Membros sem presença recente:', noRecentCount, margin, tagW);
  drawAlertTag('Membros com redução de participação:', dropRecentCount, margin + tagW + 4, tagW);

  cursorY += 12;

  // 7. SEÇÃO: NOVOS MEMBROS E AMIGOS DA IGREJA
  ensureSpace(20);
  addSectionHeader('Novos Membros e Amigos da Igreja', 'Integração de conversos recentes e acompanhamento de visitantes');

  const nmPresenceStr = report.newMembers.inRoster > 0 
    ? `${report.newMembers.present} de ${report.newMembers.inRoster} presentes`
    : 'Nenhum novo membro cadastrado na congregação';

  drawAlertTag('Novos membros na congregação:', report.newMembers.present, margin, tagW);
  drawAlertTag('Amigos da Igreja presentes:', report.friendsOfChurch.presentCount, margin + tagW + 4, tagW);

  cursorY += 12;

  // 8. CONFERÊNCIA MANUAL (SE APLICÁVEL)
  if (report.manualComparison) {
    ensureSpace(24);
    addSectionHeader('Conferência Manual da Reunião', 'Comparativo de contagem física manual em relação ao registro nominal');

    const mc = report.manualComparison;
    const signedDiff = mc.physicalNominalCount - mc.manualCount;
    const diffSign = signedDiff > 0 ? `+${signedDiff}` : signedDiff.toString();
    const diffPctStr = `${mc.differencePercentage.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

    const mcCardW = (contentWidth - 6) / 3;
    const mcCardH = 14;

    const drawMcCard = (title: string, value: string, x: number) => {
      doc.setFillColor(...colors.surfaceCard);
      doc.setDrawColor(...colors.borderLight);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, cursorY, mcCardW, mcCardH, 1.5, 1.5, 'FD');

      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurfaceVariant);
      doc.text(title.toUpperCase(), x + (mcCardW / 2), cursorY + 4.5, { align: 'center' });

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...colors.onSurface);
      doc.text(value, x + (mcCardW / 2), cursorY + 10.5, { align: 'center' });
    };

    drawMcCard('Lista Nominal', mc.physicalNominalCount.toString(), margin);
    drawMcCard('Contagem Manual', mc.manualCount.toString(), margin + mcCardW + 3);
    drawMcCard('Diferença / Divergência', `${diffSign} (${diffPctStr})`, margin + 2 * (mcCardW + 3));

    cursorY += mcCardH + 6;
  }

  // 9. OBSERVAÇÕES DA REUNIÃO
  if (options.includeNotes && report.notes && report.notes.trim().length > 0) {
    ensureSpace(24);
    addSectionHeader('Observações da Reunião', 'Anotações e registros informados pelo secretário');

    doc.setFillColor(...colors.surfaceCard);
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.onSurface);

    const splitNotes = doc.splitTextToSize(report.notes.trim(), contentWidth - 8);
    const boxH = Math.max(12, splitNotes.length * 4.5 + 7);

    ensureSpace(boxH + 6);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 1.5, 1.5, 'FD');
    doc.text(splitNotes, margin + 4, cursorY + 6);

    cursorY += boxH + 8;
  }

  // 10. ACOMPANHAMENTO DETALHADO (PÁGINA DEDICADA QUANDO SOLICITADO)
  if (options.includeDetailedFollowUp) {
    const hasDetailed = report.followUp.returnedThisMeeting.length > 0 || 
                        report.followUp.noRecentPresence.length > 0 || 
                        report.followUp.dropRecent.length > 0;

    if (hasDetailed) {
      doc.addPage();
      cursorY = margin;

      addSectionHeader('Acompanhamento Detalhado da Unidade', 'Registros nominais para contato e visitas dos líderes');

      const drawFollowUpTable = (title: string, items: any[]) => {
        if (items.length === 0) return;
        ensureSpace(22);

        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...colors.primaryDark);
        doc.text(title, margin, cursorY);
        cursorY += 5;

        const allNoOrg = items.every(p => !p.organization || p.organization === 'Não definido');
        const includeOrg = !allNoOrg;
        const allNoPhone = items.every(p => !p.phone || p.phone.trim() === '');
        const includePhoneCol = options.includePhone && !allNoPhone;

        const headCols = ['Nome'];
        if (includeOrg) headCols.push('Organização');
        headCols.push('Situação / Contexto', 'Última Presença');
        if (includePhoneCol) headCols.push('Telefone');

        const rows = items.map(p => {
          let dateStr = 'Nunca registrada';
          if (p.lastPresence) {
            try {
              dateStr = format(parseISO(p.lastPresence), 'dd/MM/yyyy');
            } catch {
              dateStr = p.lastPresence;
            }
          }

          const row = [p.name];
          if (includeOrg) row.push(p.organization && p.organization !== 'Não definido' ? p.organization : '—');
          row.push(p.context || '—', dateStr);
          if (includePhoneCol) {
            row.push(p.phone ? formatarTelefoneBrasil(p.phone) || p.phone : '—');
          }
          return row;
        });

        autoTable(doc, {
          startY: cursorY,
          head: [headCols],
          body: rows,
          theme: 'grid',
          headStyles: { 
            fillColor: colors.primary, 
            textColor: colors.white, 
            fontStyle: 'bold',
            fontSize: 8,
            cellPadding: 2.2
          },
          alternateRowStyles: { fillColor: colors.surfaceCard },
          styles: { 
            fontSize: 7.5, 
            cellPadding: 2, 
            textColor: colors.onSurface, 
            lineColor: colors.borderLight, 
            lineWidth: 0.15 
          },
          margin: { left: margin, right: margin, bottom: 20 },
          showHead: 'everyPage',
          rowPageBreak: 'avoid'
        });

        cursorY = (doc as any).lastAutoTable.finalY + 8;
      };

      drawFollowUpTable('Retornos Observados Nesta Reunião', report.followUp.returnedThisMeeting);
      drawFollowUpTable('Membros Sem Presença Recente (4+ Reuniões)', report.followUp.noRecentPresence);
      drawFollowUpTable('Membros com Redução Significativa de Frequência', report.followUp.dropRecent);
    }
  }

  // 11. LISTA NOMINAL (PÁGINA DEDICADA QUANDO SOLICITADA)
  if (options.includeNominalList) {
    const presentMembers = [...report.nominalList.members.filter(m => m.present)].sort((a, b) => a.name.localeCompare(b.name));
    const absentMembers = [...report.nominalList.members.filter(m => !m.present)].sort((a, b) => a.name.localeCompare(b.name));
    const presentFriends = [...report.nominalList.friendsOfChurch].sort((a, b) => a.name.localeCompare(b.name));

    const drawNominalTable = (title: string, list: any[], forceNewPage: boolean, isAbsentGroup = false) => {
      if (list.length === 0) return;

      if (forceNewPage) {
        doc.addPage();
        cursorY = margin;
      } else {
        ensureSpace(25);
      }

      addSectionHeader(title, `${list.length} pessoa(s) listada(s) em ordem alfabética`);

      const allNoOrg = list.every(m => !m.organization || m.organization === 'Não definido');
      const includeOrg = !allNoOrg;
      const allNoPhone = list.every(m => !m.phone || m.phone.trim() === '');
      const includePhoneCol = options.includePhone && !allNoPhone;

      const headCols = ['Nº', 'Nome Completo'];
      if (includeOrg) headCols.push('Organização');
      if (includePhoneCol) headCols.push('Telefone');

      const rows = list.map((m, idx) => {
        const row = [(idx + 1).toString(), m.name];
        if (includeOrg) row.push(m.organization && m.organization !== 'Não definido' ? m.organization : '—');
        if (includePhoneCol) {
          row.push(m.phone ? formatarTelefoneBrasil(m.phone) || m.phone : '—');
        }
        return row;
      });

      const headerColor = isAbsentGroup ? colors.onSurfaceVariant : colors.primary;

      autoTable(doc, {
        startY: cursorY,
        head: [headCols],
        body: rows,
        theme: 'grid',
        headStyles: { 
          fillColor: headerColor, 
          textColor: colors.white, 
          fontStyle: 'bold',
          fontSize: 8,
          cellPadding: 2.2
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' }
        },
        alternateRowStyles: { fillColor: colors.surfaceCard },
        styles: { 
          fontSize: 7.5, 
          cellPadding: 2, 
          textColor: colors.onSurface, 
          lineColor: colors.borderLight, 
          lineWidth: 0.15 
        },
        margin: { left: margin, right: margin, bottom: 20 },
        showHead: 'everyPage',
        rowPageBreak: 'avoid'
      });

      cursorY = (doc as any).lastAutoTable.finalY + 8;
    };

    drawNominalTable(`Membros Presentes (${presentMembers.length})`, presentMembers, true, false);
    drawNominalTable(`Membros Ausentes (${absentMembers.length})`, absentMembers, true, true);
    if (presentFriends.length > 0) {
      drawNominalTable(`Amigos da Igreja Presentes (${presentFriends.length})`, presentFriends, false, false);
    }
  }

  // 12. RODAPÉ INSTITUCIONAL COM NUMERAÇÃO TOTAL (PÁGINA X DE Y)
  const totalPages = (doc as any).internal.getNumberOfPages();
  const generationTimestamp = format(new Date(), "dd/MM/yyyy 'às' HH:mm");

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Linha divisória de rodapé
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - margin - 3, pageWidth - margin, pageHeight - margin - 3);

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...colors.onSurfaceVariant);

    // Esquerda: Marca e uso
    doc.text('Contagem+ • Relatório de Apoio da Liderança', margin, pageHeight - margin);

    // Centro: Data e hora de emissão
    doc.text(`Emitido em ${generationTimestamp}`, pageWidth / 2, pageHeight - margin, { align: 'center' });

    // Direita: Numeração de páginas
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - margin, { align: 'right' });

    // Nota de confidencialidade adicional se telefones foram incluídos
    if (options.includePhone) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(6.2);
      doc.text('Documento confidencial: telefones para uso exclusivo da liderança da unidade.', pageWidth / 2, pageHeight - margin + 3.2, { align: 'center' });
    }
  }

  // Salvar no navegador se estiver em ambiente cliente
  if (typeof window !== 'undefined') {
    const dateStr = format(parseISO(report.meeting.date), "yyyy-MM-dd");
    const unitStr = normalizeUnitSlug(unitName);
    const filename = `Frequencia_${unitStr}_${dateStr}.pdf`;
    doc.save(filename);
  }

  return doc;
}


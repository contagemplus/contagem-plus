import React from 'react';
import fs from 'fs';
import path from 'path';
import { pdf, Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { getExecutiveReportData } from '../lib/export/reports/executive-report';
import { getUnitReportData, getOrganizationReportData } from '../lib/export/reports/unit-report';
import { Member } from '../lib/types';
import { ExecutiveReportData, UnitReportData, OrganizationReportData } from '../lib/export/reports/types';

// ============================================================================
// DESIGN TOKENS EDITORIAIS DO CONTAGEM+
// ============================================================================
export const editorialTheme = {
  colors: {
    // Primárias Institucionais
    brandPrimary: '#0D9488',       // Teal 600 - Cor mestre Contagem+
    brandDark: '#0F766E',          // Teal 700 - Destaques nobres
    brandLight: '#F0FDFA',         // Teal 50 - Fundo de destaque sutil
    brandBorder: '#CCFBF1',        // Teal 100 - Borda de destaque
    
    // Neutros e Tipografia
    textTitle: '#0F172A',          // Slate 900 - Títulos principais e números
    textBody: '#334155',           // Slate 700 - Textos corridos e tabelas
    textMuted: '#64748B',          // Slate 500 - Rótulos, metadados e notas
    textFaint: '#94A3B8',          // Slate 400 - Linhas guia e numeração
    
    // Superfícies e Linhas
    surface: '#FFFFFF',
    surfaceSubtle: '#F8FAFC',      // Slate 50
    borderRule: '#E2E8F0',         // Slate 200 - Divisórias editoriais
    borderRuleStrong: '#CBD5E1',   // Slate 300 - Cabeçalhos de tabela
    borderRuleFine: '#F1F5F9',     // Slate 100 - Linhas internas
    
    // Semânticas com Contraste para Impressão
    success: '#047857',            // Emerald 700
    successBg: '#ECFDF5',
    warning: '#B45309',            // Amber 700
    warningBg: '#FFFBEB',
    alert: '#B91C1C',              // Red 700
    alertBg: '#FEF2F2',
  },
  typography: {
    fontRegular: 'Helvetica',
    fontBold: 'Helvetica-Bold',
  }
};

const c = editorialTheme.colors;
const t = editorialTheme.typography;

// ============================================================================
// COMPONENTES EDITORIAIS REUTILIZÁVEIS
// ============================================================================

// 1. Cabeçalho Editorial com Linha de Chancela
export const EditorialHeader = ({ 
  unitName, 
  periodLabel, 
  generationDate,
  reportType 
}: { 
  unitName: string; 
  periodLabel: string; 
  generationDate: string;
  reportType: string;
}) => (
  <View style={headerStyles.wrapper}>
    <View style={headerStyles.topBar}>
      <View style={headerStyles.brandCol}>
        <Text style={headerStyles.brandTag}>CONTAGEM+ • SISTEMA DE GESTÃO DA UNIDADE</Text>
        <Text style={headerStyles.unitTitle}>{unitName}</Text>
      </View>
      <View style={headerStyles.metaCol}>
        <Text style={headerStyles.reportTypeTag}>{reportType.toUpperCase()}</Text>
        <Text style={headerStyles.periodText}>{periodLabel}</Text>
        <Text style={headerStyles.dateText}>Emissão: {generationDate}</Text>
      </View>
    </View>
    <View style={headerStyles.accentLine} />
  </View>
);

const headerStyles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingBottom: 8,
  },
  brandCol: {
    flex: 1,
  },
  brandTag: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.brandPrimary,
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  unitTitle: {
    fontSize: 20,
    fontFamily: t.fontBold,
    color: c.textTitle,
    letterSpacing: -0.2,
  },
  metaCol: {
    alignItems: 'flex-end',
  },
  reportTypeTag: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.textMuted,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  periodText: {
    fontSize: 10,
    fontFamily: t.fontBold,
    color: c.textTitle,
    marginBottom: 1,
  },
  dateText: {
    fontSize: 7,
    color: c.textMuted,
  },
  accentLine: {
    height: 1.5,
    backgroundColor: c.brandPrimary,
    width: '100%',
  }
});

// 2. Rodapé Editorial Elegante
export const EditorialFooter = ({ title }: { title: string }) => (
  <View style={footerStyles.footer} fixed>
    <View style={footerStyles.line} />
    <View style={footerStyles.contentRow}>
      <Text style={footerStyles.text}>{title}</Text>
      <Text style={[footerStyles.text, { fontStyle: 'italic', color: c.textMuted }]}>
        Uso confidencial exclusivo da liderança da unidade
      </Text>
      <Text style={footerStyles.text} render={({ pageNumber, totalPages }) => (
        `Página ${pageNumber} de ${totalPages}`
      )} />
    </View>
  </View>
);

const footerStyles = StyleSheet.create({
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
  },
  line: {
    height: 0.5,
    backgroundColor: c.borderRule,
    marginBottom: 6,
  },
  contentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  text: {
    fontSize: 7,
    color: c.textMuted,
  }
});

// 3. Título de Seção Editorial
export const EditorialSectionHeader = ({ 
  title, 
  subtitle 
}: { 
  title: string; 
  subtitle?: string;
}) => (
  <View style={sectionStyles.wrapper}>
    <View style={sectionStyles.titleRow}>
      <Text style={sectionStyles.title}>{title}</Text>
      {subtitle && <Text style={sectionStyles.subtitle}>{subtitle}</Text>}
    </View>
    <View style={sectionStyles.line} />
  </View>
);

const sectionStyles = StyleSheet.create({
  wrapper: {
    marginTop: 10,
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 3,
  },
  title: {
    fontSize: 10.5,
    fontFamily: t.fontBold,
    color: c.textTitle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 7.5,
    color: c.textMuted,
  },
  line: {
    height: 0.75,
    backgroundColor: c.borderRuleStrong,
  }
});

// 4. Faixa de KPIs (Stat Strip) sem caixilhos web
export const EditorialStatStrip = ({ 
  stats 
}: { 
  stats: Array<{ label: string; value: string | number; subtext: string; highlight?: boolean }> 
}) => (
  <View style={statStyles.container}>
    {stats.map((s, idx) => (
      <View key={idx} style={[statStyles.item, idx === stats.length - 1 ? statStyles.itemLast : undefined]}>
        <Text style={statStyles.label}>{s.label.toUpperCase()}</Text>
        <Text style={[statStyles.value, s.highlight ? { color: c.brandPrimary } : undefined]}>
          {s.value}
        </Text>
        <Text style={statStyles.subtext}>{s.subtext}</Text>
      </View>
    ))}
  </View>
);

const statStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: c.surfaceSubtle,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  item: {
    flex: 1,
    paddingHorizontal: 8,
    borderRightWidth: 0.5,
    borderRightColor: c.borderRule,
  },
  itemLast: {
    borderRightWidth: 0,
  },
  label: {
    fontSize: 7,
    fontFamily: t.fontBold,
    color: c.textMuted,
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  value: {
    fontSize: 18,
    fontFamily: t.fontBold,
    color: c.textTitle,
    marginBottom: 2,
  },
  subtext: {
    fontSize: 7,
    color: c.textMuted,
    lineHeight: 1.2,
  }
});

// 5. Gráfico de Evolução com Linha de Média de Referência
export const EditorialEvolutionChart = ({
  data,
  average
}: {
  data: Array<{ date: string; total: number; members: number; visitors: number }>;
  average?: number;
}) => {
  if (!data || data.length === 0) {
    return (
      <View style={chartStyles.emptyBox}>
        <Text style={chartStyles.emptyText}>Nenhuma reunião registrada no período selecionado.</Text>
      </View>
    );
  }

  const maxValue = Math.max(...data.map(d => d.total), average || 0, 1);
  const avgLinePos = average ? `${Math.min(90, (average / maxValue) * 80)}%` : null;

  return (
    <View style={chartStyles.wrapper}>
      {/* Gráfico com Barras */}
      <View style={chartStyles.chartArea}>
        {/* Linha de referência da média */}
        {avgLinePos && (
          <View style={[chartStyles.avgLine, { bottom: avgLinePos }]}>
            <Text style={chartStyles.avgLabel}>Média: {average?.toFixed(1)}</Text>
          </View>
        )}

        <View style={chartStyles.barsRow}>
          {data.map((item, idx) => {
            const hPct = Math.max(8, (item.total / maxValue) * 80);
            return (
              <View key={idx} style={chartStyles.barCol}>
                <Text style={chartStyles.barVal}>{item.total}</Text>
                <View style={[chartStyles.barFill, { height: `${hPct}%` }]} />
                <Text style={chartStyles.barDate}>{item.date}</Text>
              </View>
            );
          })}
        </View>
      </View>
      
      {/* Legenda sutil */}
      <View style={chartStyles.legendRow}>
        <View style={chartStyles.legendItem}>
          <View style={[chartStyles.legendDot, { backgroundColor: c.brandPrimary }]} />
          <Text style={chartStyles.legendText}>Total de participantes presentes</Text>
        </View>
        {average && (
          <View style={chartStyles.legendItem}>
            <View style={[chartStyles.legendLineSample]} />
            <Text style={chartStyles.legendText}>Linha de referência da média ({average.toFixed(1)})</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const chartStyles = StyleSheet.create({
  wrapper: {
    marginBottom: 10,
    backgroundColor: c.surface,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    borderRadius: 4,
    padding: 8,
  },
  chartArea: {
    height: 80,
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: c.borderRuleStrong,
    paddingBottom: 2,
    justifyContent: 'flex-end',
  },
  avgLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 0.75,
    borderTopColor: c.brandDark,
    borderTopStyle: 'dashed',
    zIndex: 10,
  },
  avgLabel: {
    position: 'absolute',
    right: 2,
    top: -9,
    fontSize: 6.5,
    fontFamily: t.fontBold,
    color: c.brandDark,
    backgroundColor: c.surface,
    paddingHorizontal: 2,
  },
  barsRow: {
    flexDirection: 'row',
    height: '100%',
    alignItems: 'flex-end',
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  barVal: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.textTitle,
    marginBottom: 2,
  },
  barFill: {
    width: 14,
    backgroundColor: c.brandPrimary,
    borderTopLeftRadius: 1.5,
    borderTopRightRadius: 1.5,
  },
  barDate: {
    fontSize: 6.5,
    color: c.textMuted,
    marginTop: 4,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 1,
  },
  legendLineSample: {
    width: 10,
    height: 1,
    backgroundColor: c.brandDark,
  },
  legendText: {
    fontSize: 6.5,
    color: c.textMuted,
  },
  emptyBox: {
    padding: 12,
    alignItems: 'center',
    backgroundColor: c.surfaceSubtle,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 8,
    color: c.textMuted,
    fontStyle: 'italic',
  }
});

// 6. Tabela Booktabs Editorial (Linhas limpas, sem caixilhos pesados)
export const EditorialTable = ({
  columns,
  data
}: {
  columns: Array<{ key: string; header: string; width: string; align?: 'left' | 'center' | 'right' }>;
  data: any[];
}) => (
  <View style={tableStyles.wrapper}>
    {/* Header */}
    <View style={tableStyles.headerRow} wrap={false}>
      {columns.map((col, idx) => (
        <View key={idx} style={{ width: col.width, alignItems: col.align === 'right' ? 'flex-end' : (col.align === 'center' ? 'center' : 'flex-start') }}>
          <Text style={tableStyles.headerCell}>{col.header.toUpperCase()}</Text>
        </View>
      ))}
    </View>

    {/* Linhas */}
    {data.map((row, rowIdx) => (
      <View key={rowIdx} style={[tableStyles.bodyRow, rowIdx % 2 === 1 ? tableStyles.zebraRow : undefined]} wrap={false}>
        {columns.map((col, colIdx) => (
          <View key={colIdx} style={{ width: col.width, alignItems: col.align === 'right' ? 'flex-end' : (col.align === 'center' ? 'center' : 'flex-start') }}>
            <Text style={[tableStyles.cell, col.align === 'right' ? { fontFamily: t.fontBold } : undefined]}>
              {row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '—'}
            </Text>
          </View>
        ))}
      </View>
    ))}
  </View>
);

const tableStyles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: c.borderRuleStrong,
    borderTopWidth: 1,
    borderTopColor: c.borderRuleStrong,
  },
  headerCell: {
    fontSize: 7,
    fontFamily: t.fontBold,
    color: c.textMuted,
    letterSpacing: 0.5,
  },
  bodyRow: {
    flexDirection: 'row',
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: c.borderRuleFine,
    alignItems: 'center',
  },
  zebraRow: {
    backgroundColor: c.surfaceSubtle,
  },
  cell: {
    fontSize: 8,
    color: c.textBody,
  }
});

// ============================================================================
// TEMPLATE PROTÓTIPO: RELATÓRIO EXECUTIVO EDITORIAL (3 PÁGINAS)
// ============================================================================
export const EditorialExecutiveReportDoc = ({ 
  data, 
  generationDate 
}: { 
  data: ExecutiveReportData; 
  generationDate: string;
}) => {
  const peakText = data.summary.peakDate ? `${data.summary.peakAttendance} (em ${data.summary.peakDate})` : `${data.summary.peakAttendance}`;

  return (
    <Document>
      {/* ------------------------------------------------------------------- */}
      {/* PÁGINA 1 — PANORAMA GERAL E TENDÊNCIAS                              */}
      {/* ------------------------------------------------------------------- */}
      <Page size="A4" style={pageStyles.page}>
        <EditorialHeader 
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Executivo de Reunião"
        />

        {/* 1. Stat Strip dos Indicadores Centrais */}
        <EditorialSectionHeader 
          title="1. Indicadores Principais de Desempenho" 
          subtitle="Visão consolidada da frequência no período" 
        />
        <EditorialStatStrip 
          stats={[
            { 
              label: 'Média por Reunião', 
              value: typeof data.summary.averageAttendance === 'number' ? data.summary.averageAttendance.toFixed(1) : data.summary.averageAttendance,
              subtext: `${data.summary.averageDifference >= 0 ? '+' : ''}${data.summary.averageDifference}% vs. período anterior`,
              highlight: true
            },
            { 
              label: 'Participantes Distintos', 
              value: data.summary.uniqueParticipants,
              subtext: `de ${data.summary.totalMembers} membros elegíveis na unidade`
            },
            { 
              label: 'Maior Frequência', 
              value: data.summary.peakAttendance,
              subtext: data.summary.peakDate ? `registrada em ${data.summary.peakDate}` : 'Pico do período'
            },
            { 
              label: 'Reuniões Realizadas', 
              value: data.summary.completedMeetings,
              subtext: 'Sessões sacramentais concluídas'
            }
          ]}
        />

        {/* 2. Retenção de Membros Novos (Callout Nobre) */}
        {data.retention && (
          <View style={pageStyles.retentionCallout}>
            <View style={{ flex: 1 }}>
              <Text style={pageStyles.retentionTitle}>RETENÇÃO DE MEMBROS NOVOS (BAPTIZADOS NOS ÚLTIMOS 12 MESES)</Text>
              <Text style={pageStyles.retentionDesc}>
                {data.retention.totalBaptized > 0
                  ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro permanece participando ativamente' : 'membros permanecem participando ativamente'} (${data.retention.criteriaDescription}).`
                  : 'Nenhum membro novo batizado registrado nos últimos 12 meses.'}
              </Text>
            </View>
            <View style={pageStyles.retentionMetric}>
              <Text style={pageStyles.retentionPct}>{data.retention.retentionRate}%</Text>
              <Text style={pageStyles.retentionRatio}>{data.retention.activeCount} / {data.retention.totalBaptized} ativos</Text>
            </View>
          </View>
        )}

        {/* 3. Evolução Gráfica */}
        <EditorialSectionHeader 
          title="2. Evolução da Frequência Sacramental" 
          subtitle="Histórico reunião a reunião com linha de referência média" 
        />
        <EditorialEvolutionChart 
          data={data.evolution} 
          average={data.summary.averageAttendance}
        />

        {/* 4. Distribuição de Constância */}
        <EditorialSectionHeader 
          title="3. Distribuição de Constância da Congregação" 
          subtitle="Classificação por regularidade de presença nas reuniões elegíveis" 
        />
        <View style={pageStyles.constancyRow}>
          <View style={[pageStyles.constancyCard, { borderTopColor: c.success }]}>
            <Text style={pageStyles.constancyTag}>ALTA CONSTÂNCIA</Text>
            <Text style={pageStyles.constancyCount}>{data.constancy.high.count}</Text>
            <Text style={pageStyles.constancySub}>{Math.round(data.constancy.high.percentage)}% dos classificados (≥ 75%)</Text>
          </View>
          <View style={[pageStyles.constancyCard, { borderTopColor: c.brandPrimary }]}>
            <Text style={pageStyles.constancyTag}>CONSTÂNCIA VARIÁVEL</Text>
            <Text style={pageStyles.constancyCount}>{data.constancy.variable.count}</Text>
            <Text style={pageStyles.constancySub}>{Math.round(data.constancy.variable.percentage)}% dos classificados (40-74%)</Text>
          </View>
          <View style={[pageStyles.constancyCard, { borderTopColor: c.warning }]}>
            <Text style={pageStyles.constancyTag}>BAIXA CONSTÂNCIA</Text>
            <Text style={pageStyles.constancyCount}>{data.constancy.low.count}</Text>
            <Text style={pageStyles.constancySub}>{Math.round(data.constancy.low.percentage)}% dos classificados (1-39%)</Text>
          </View>
          <View style={[pageStyles.constancyCard, { borderTopColor: c.alert }]}>
            <Text style={pageStyles.constancyTag}>SEM PART. RECENTE</Text>
            <Text style={pageStyles.constancyCount}>{data.constancy.noRecentParticipation.count}</Text>
            <Text style={pageStyles.constancySub}>{Math.round(data.constancy.noRecentParticipation.percentage)}% dos classificados (0%)</Text>
          </View>
        </View>

        {data.constancy.unclassifiedCount > 0 && (
          <Text style={pageStyles.unclassifiedNote}>
            * {data.constancy.unclassifiedCount} {data.constancy.unclassifiedCount === 1 ? 'membro recém-chegado ou sem histórico' : 'membros recém-chegados ou sem histórico'} suficiente para classificação neste período.
          </Text>
        )}

        <EditorialFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>

      {/* ------------------------------------------------------------------- */}
      {/* PÁGINA 2 — SINAIS DE ACOMPANHAMENTO E PRIORIDADES                   */}
      {/* ------------------------------------------------------------------- */}
      <Page size="A4" style={pageStyles.page}>
        <EditorialHeader 
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Executivo de Reunião"
        />

        <EditorialSectionHeader 
          title="4. Sinais Prioritários de Acompanhamento" 
          subtitle="Membros e famílias que se beneficiam de visitas, contato e apoio específico do Conselho" 
        />

        {/* Resumo Rápido dos Sinais */}
        <View style={pageStyles.signalsStrip}>
          <View style={pageStyles.signalPill}>
            <Text style={pageStyles.signalPillLabel}>Redução recente</Text>
            <Text style={[pageStyles.signalPillVal, { color: c.warning }]}>{data.alerts.dropRecent.total}</Text>
          </View>
          <View style={pageStyles.signalPill}>
            <Text style={pageStyles.signalPillLabel}>Baixa constância</Text>
            <Text style={[pageStyles.signalPillVal, { color: c.warning }]}>{data.alerts.lowParticipation.total}</Text>
          </View>
          <View style={pageStyles.signalPill}>
            <Text style={pageStyles.signalPillLabel}>Sem part. recente</Text>
            <Text style={[pageStyles.signalPillVal, { color: c.alert }]}>{data.alerts.noRecentParticipation.total}</Text>
          </View>
          <View style={[pageStyles.signalPill, { borderRightWidth: 0 }]}>
            <Text style={pageStyles.signalPillLabel}>Retornos recentes</Text>
            <Text style={[pageStyles.signalPillVal, { color: c.success }]}>{data.alerts.returnedRecent.total}</Text>
          </View>
        </View>

        {/* 2 Colunas de Listas com Tipografia Editorial */}
        <View style={pageStyles.twoColumns}>
          {/* Coluna 1: Redução Recente + Retornos */}
          <View style={pageStyles.column}>
            <EditorialListPanel 
              title="Redução Recente de Frequência" 
              subtitle="Participavam ativamente e reduziram presença no período"
              list={data.alerts.dropRecent}
              badgeColor={c.warning}
            />
            <EditorialListPanel 
              title="Retornos Recentes à Reunião" 
              subtitle="Voltaram a frequentar após ausência prolongada"
              list={data.alerts.returnedRecent}
              badgeColor={c.success}
            />
          </View>

          {/* Coluna 2: Baixa Constância + Sem Participação */}
          <View style={pageStyles.column}>
            <EditorialListPanel 
              title="Baixa Constância" 
              subtitle="Participação irregular (entre 1% e 39% das reuniões)"
              list={data.alerts.lowParticipation}
              badgeColor={c.warning}
            />
            <EditorialListPanel 
              title="Sem Participação Recente" 
              subtitle="Nenhuma presença registrada nas reuniões elegíveis (0%)"
              list={data.alerts.noRecentParticipation}
              badgeColor={c.alert}
            />
          </View>
        </View>

        <Text style={pageStyles.pastoralNote}>
          Nota pastoral: Os critérios de acompanhamento são independentes e um mesmo membro pode ser listado em mais de um sinal de cuidado.
        </Text>

        <EditorialFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>

      {/* ------------------------------------------------------------------- */}
      {/* PÁGINA 3 — ORGANIZAÇÕES E PAUTA DE DELIBERAÇÕES                     */}
      {/* ------------------------------------------------------------------- */}
      <Page size="A4" style={pageStyles.page}>
        <EditorialHeader 
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Executivo de Reunião"
        />

        {/* 5. Tabela de Organizações */}
        <EditorialSectionHeader 
          title="5. Panorama por Organização da Unidade" 
          subtitle="Quadro canônico oficial de participação e integridade da base" 
        />
        <EditorialTable 
          columns={[
            { key: 'orgName', header: 'Organização', width: '38%', align: 'left' },
            { key: 'members', header: 'Membros', width: '15%', align: 'right' },
            { key: 'avg', header: 'Média/Reunião', width: '17%', align: 'right' },
            { key: 'pct', header: 'Part. Média', width: '15%', align: 'right' },
            { key: 'status', header: 'Condição', width: '15%', align: 'center' },
          ]}
          data={data.organizations.map(o => {
            const isSemOrg = o.organizationName === 'Sem organização identificada' || o.averageAttendance === -1;
            const avgText = isSemOrg ? '—' : o.averageAttendance.toFixed(1);
            const pctText = isSemOrg || o.participationRate == null ? '—' : `${Math.round(o.participationRate * 100)}%`;
            let statusText = 'Regular';
            if (isSemOrg) {
              statusText = o.totalMembers > 0 ? 'Revisar cadastro' : 'Sem pendência';
            } else if (o.totalMembers > 0 && o.averageAttendance > o.totalMembers) {
              statusText = 'Revisar base';
            }
            return {
              orgName: o.organizationName,
              members: o.totalMembers,
              avg: avgText,
              pct: pctText,
              status: statusText
            };
          })}
        />

        {/* 6. Pauta de Deliberações da Reunião de Conselho */}
        <EditorialSectionHeader 
          title="6. Deliberações e Ações Acordadas na Reunião" 
          subtitle="Registro formal de decisões pastorais, designações e prazos definidos pelo Conselho" 
        />
        
        <View style={pautaStyles.table}>
          <View style={pautaStyles.headerRow}>
            <Text style={[pautaStyles.headerCell, { width: '52%' }]}>AÇÃO PASTORAL / DELIBERAÇÃO</Text>
            <Text style={[pautaStyles.headerCell, { width: '28%' }]}>LIDERANÇA RESPONSÁVEL</Text>
            <Text style={[pautaStyles.headerCell, { width: '20%', textAlign: 'center' }]}>PRAZO / RETORNO</Text>
          </View>
          {[0, 1, 2, 3, 4].map(idx => (
            <View key={idx} style={pautaStyles.row}>
              <View style={[pautaStyles.col, { width: '52%' }]} />
              <View style={[pautaStyles.col, { width: '28%' }]} />
              <View style={[pautaStyles.col, { width: '20%' }]} />
            </View>
          ))}
        </View>

        {/* Campo de Encerramento e Assinatura da Ata */}
        <View style={pautaStyles.signatureBox}>
          <Text style={pautaStyles.signatureText}>
            Reunião conduzida por: ____________________________________    Data do próximo alinhamento: _____ / _____ / _________
          </Text>
        </View>

        <EditorialFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>
    </Document>
  );
};

// Subcomponente de Lista com Visual Editorial
function EditorialListPanel({
  title,
  subtitle,
  list,
  badgeColor
}: {
  title: string;
  subtitle: string;
  list: any;
  badgeColor: string;
}) {
  return (
    <View style={panelStyles.wrapper} wrap={false}>
      <View style={[panelStyles.headerRow, { borderLeftColor: badgeColor }]}>
        <View style={{ flex: 1 }}>
          <Text style={panelStyles.title}>{title}</Text>
          <Text style={panelStyles.subtitle}>{subtitle}</Text>
        </View>
        <Text style={[panelStyles.countBadge, { color: badgeColor }]}>{list.total}</Text>
      </View>

      {list.members && list.members.length > 0 ? (
        <View style={panelStyles.list}>
          {list.members.map((m: any, idx: number) => (
            <View key={idx} style={panelStyles.row}>
              <View style={{ flex: 1, paddingRight: 4 }}>
                <Text style={panelStyles.memberName} numberOfLines={1}>{m.name}</Text>
                <Text style={panelStyles.memberOrg}>{m.organization}{m.ageText ? ` • ${m.ageText}` : ''}</Text>
              </View>
              <Text style={panelStyles.memberPres}>
                {m.presentMeetings}/{m.eligibleMeetings} <Text style={{ color: c.textMuted, fontSize: 6.5 }}>presenças</Text>
              </Text>
            </View>
          ))}
          {list.remaining > 0 && (
            <Text style={panelStyles.moreText}>
              + {list.remaining} outros listados no Relatório Analítico completo
            </Text>
          )}
        </View>
      ) : (
        <Text style={panelStyles.emptyText}>Nenhum membro registrado neste sinal no período.</Text>
      )}
    </View>
  );
}

const pageStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 42,
    paddingHorizontal: 36,
    backgroundColor: c.surface,
    fontFamily: t.fontRegular,
  },
  retentionCallout: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: c.brandLight,
    borderWidth: 0.75,
    borderColor: c.brandBorder,
    borderLeftWidth: 3,
    borderLeftColor: c.brandPrimary,
    borderRadius: 4,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  retentionTitle: {
    fontSize: 7,
    fontFamily: t.fontBold,
    color: c.brandDark,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  retentionDesc: {
    fontSize: 7.5,
    color: c.textBody,
    lineHeight: 1.3,
  },
  retentionMetric: {
    alignItems: 'flex-end',
    marginLeft: 10,
  },
  retentionPct: {
    fontSize: 16,
    fontFamily: t.fontBold,
    color: c.brandDark,
  },
  retentionRatio: {
    fontSize: 7,
    color: c.textMuted,
    fontFamily: t.fontBold,
  },
  constancyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 6,
  },
  constancyCard: {
    flex: 1,
    backgroundColor: c.surfaceSubtle,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    borderTopWidth: 2.5,
    borderRadius: 3,
    padding: 6,
  },
  constancyTag: {
    fontSize: 6.5,
    fontFamily: t.fontBold,
    color: c.textMuted,
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  constancyCount: {
    fontSize: 14,
    fontFamily: t.fontBold,
    color: c.textTitle,
    marginBottom: 1,
  },
  constancySub: {
    fontSize: 6.5,
    color: c.textMuted,
  },
  unclassifiedNote: {
    fontSize: 7,
    color: c.textMuted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  signalsStrip: {
    flexDirection: 'row',
    backgroundColor: c.surfaceSubtle,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    borderRadius: 4,
    paddingVertical: 6,
    marginBottom: 10,
  },
  signalPill: {
    flex: 1,
    alignItems: 'center',
    borderRightWidth: 0.5,
    borderRightColor: c.borderRule,
  },
  signalPillLabel: {
    fontSize: 6.5,
    fontFamily: t.fontBold,
    color: c.textMuted,
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  signalPillVal: {
    fontSize: 14,
    fontFamily: t.fontBold,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 10,
  },
  column: {
    flex: 1,
  },
  pastoralNote: {
    fontSize: 7,
    color: c.textMuted,
    fontStyle: 'italic',
    marginTop: 6,
  }
});

const panelStyles = StyleSheet.create({
  wrapper: {
    backgroundColor: c.surface,
    borderWidth: 0.5,
    borderColor: c.borderRule,
    borderRadius: 3,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: c.borderRule,
    borderLeftWidth: 2.5,
    backgroundColor: c.surfaceSubtle,
  },
  title: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.textTitle,
  },
  subtitle: {
    fontSize: 6,
    color: c.textMuted,
  },
  countBadge: {
    fontSize: 10,
    fontFamily: t.fontBold,
    marginLeft: 4,
  },
  list: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
    borderBottomWidth: 0.5,
    borderBottomColor: c.borderRuleFine,
  },
  memberName: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.textBody,
  },
  memberOrg: {
    fontSize: 6.5,
    color: c.textMuted,
  },
  memberPres: {
    fontSize: 7.5,
    fontFamily: t.fontBold,
    color: c.textTitle,
  },
  moreText: {
    fontSize: 6.5,
    fontFamily: t.fontBold,
    color: c.brandDark,
    textAlign: 'center',
    paddingVertical: 3,
  },
  emptyText: {
    fontSize: 7,
    color: c.textMuted,
    fontStyle: 'italic',
    padding: 8,
    textAlign: 'center',
  }
});

const pautaStyles = StyleSheet.create({
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: c.borderRuleStrong,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: c.surfaceSubtle,
    borderBottomWidth: 0.75,
    borderBottomColor: c.borderRuleStrong,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  headerCell: {
    fontSize: 6.5,
    fontFamily: t.fontBold,
    color: c.textMuted,
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    height: 26,
    borderBottomWidth: 0.5,
    borderBottomColor: c.borderRule,
  },
  col: {
    borderRightWidth: 0.5,
    borderRightColor: c.borderRule,
  },
  signatureBox: {
    marginTop: 4,
    paddingVertical: 6,
    borderTopWidth: 0.5,
    borderTopColor: c.borderRule,
  },
  signatureText: {
    fontSize: 7.5,
    color: c.textBody,
  }
});

// ============================================================================
// SCRIPT DE COMPILAÇÃO E GERAÇÃO DE EXEMPLOS PROTOTIPADOS
// ============================================================================
async function generatePrototypePdfs() {
  const OUTPUT_DIR = path.join(__dirname, 'editorial_prototypes');
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // Gera dados fictícios do Cenário 1 (rico)
  const mockMembers: Member[] = [];
  const orgNames = ['Sociedade de Socorro', 'Quórum de Élderes', 'Moças', 'Quóruns do Sacerdócio Aarônico', 'Primária'];
  for (let i = 1; i <= 60; i++) {
    const org = orgNames[i % orgNames.length];
    mockMembers.push({
      id: `m_${i}`,
      fullName: `Membro Exemplo ${i}`,
      gender: i % 2 === 0 ? 'F' : 'M',
      participatesInAttendance: true,
      isFriendOfChurch: false,
      birthDate: '1985-05-15',
    } as any);
  }

  const pStats: Record<string, string[]> = {
    'Alta constância': mockMembers.slice(0, 30).map(m => m.id),
    'Constância variável': mockMembers.slice(30, 45).map(m => m.id),
    'Baixa constância': mockMembers.slice(45, 54).map(m => m.id),
    'Sem participação recente': mockMembers.slice(54, 60).map(m => m.id),
  };

  const memberStats: Record<string, any> = {};
  for (const m of mockMembers) {
    memberStats[m.id] = { presentCount: 8, totalEligible: 12 };
  }

  const mockAnalytics = {
    summary: { avg: 45.2, unique: 54, count: 12, avgDiff: 4 },
    quality: { completed: 12, totalSessions: 12, noMeeting: 0, notRecorded: 0 },
    evolutionChart: [
      { label: '05/01', total: 42, membros: 40, amigos: 2, transmissao: 0 },
      { label: '12/01', total: 48, membros: 45, amigos: 3, transmissao: 0 },
      { label: '19/01', total: 44, membros: 42, amigos: 2, transmissao: 0 },
      { label: '26/01', total: 46, membros: 43, amigos: 3, transmissao: 0 },
      { label: '02/02', total: 49, membros: 46, amigos: 3, transmissao: 0 },
      { label: '09/02', total: 52, membros: 48, amigos: 4, transmissao: 0 },
      { label: '16/02', total: 40, membros: 38, amigos: 2, transmissao: 0 },
      { label: '23/02', total: 45, membros: 42, amigos: 3, transmissao: 0 },
      { label: '02/03', total: 47, membros: 44, amigos: 3, transmissao: 0 },
      { label: '09/03', total: 43, membros: 41, amigos: 2, transmissao: 0 },
      { label: '16/03', total: 50, membros: 47, amigos: 3, transmissao: 0 },
      { label: '23/03', total: 46, membros: 43, amigos: 3, transmissao: 0 },
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Primária', avg: 7.8, memberIds: mockMembers.filter(m => m.id.endsWith('5')).map(m => m.id) },
        { originalName: 'Moças', avg: 5.6, memberIds: mockMembers.filter(m => m.id.endsWith('3')).map(m => m.id) },
        { originalName: 'Quóruns do Sacerdócio Aarônico', avg: 5.2, memberIds: mockMembers.filter(m => m.id.endsWith('4')).map(m => m.id) },
        { originalName: 'Sociedade de Socorro', avg: 13.5, memberIds: mockMembers.filter(m => m.id.endsWith('1') || m.id.endsWith('6')).map(m => m.id) },
        { originalName: 'Quórum de Élderes', avg: 14.1, memberIds: mockMembers.filter(m => m.id.endsWith('2') || m.id.endsWith('7')).map(m => m.id) },
      ]
    },
    retention: {
      participationStats: pStats,
      memberStats,
      membersWithoutBase: 0,
      totalClassified: 60
    },
    alerts: {
      dropMembers: mockMembers.slice(45, 52),
      absent4PlusMembers: mockMembers.slice(54, 60),
      returnedMembers: mockMembers.slice(30, 34)
    }
  } as any;

  const mockRetention = {
    period: { startDate: '2025-01-01', endDate: '2025-12-31' },
    retentionRate: 80,
    activeCount: 4,
    totalBaptized: 5,
    inactiveCount: 1,
    criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
    consideredMeetings: { count: 12 },
  };

  const execData = getExecutiveReportData('Ala Esperança', '1º Trimestre de 2026', mockAnalytics, mockMembers, { retention: mockRetention });
  const doc = <EditorialExecutiveReportDoc data={execData} generationDate="12 de outubro de 2026, às 12:00" />;
  const blob = await pdf(doc).toBlob();
  const buffer = Buffer.from(await blob.arrayBuffer());
  const filePath = path.join(OUTPUT_DIR, 'prototipo_relatorio_executivo_editorial.pdf');
  fs.writeFileSync(filePath, buffer);
  console.log(`[SUCESSO] Protótipo gerado em: ${filePath} (${buffer.length} bytes)`);
}

generatePrototypePdfs();

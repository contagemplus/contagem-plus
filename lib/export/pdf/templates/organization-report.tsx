import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { OrganizationReportData } from '../../reports/types';
import { globalStyles, theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfMetricCard } from '../components/PdfMetricCard';
import { PdfTable } from '../components/PdfTable';

const styles = StyleSheet.create({
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 8,
    marginTop: 10,
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
    paddingBottom: 3,
  },
  constancyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  constancyCard: {
    width: '48.5%',
    backgroundColor: theme.colors.background,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginBottom: 6,
    borderLeftWidth: 3,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
  },
  constancyLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  constancyValue: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  constancySub: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  
  // Custom border colors for constancy
  borderHigh: { borderLeftColor: theme.colors.success },
  borderMedium: { borderLeftColor: theme.colors.primary }, 
  borderLow: { borderLeftColor: theme.colors.warning }, 
  borderZero: { borderLeftColor: theme.colors.error }, 
});

interface Props {
  data: OrganizationReportData;
  generationDate: string;
}

export const OrganizationReportPdf: React.FC<Props> = ({ data, generationDate }) => {
  // Page 2 - members table
  const membersColumns = [
    { header: 'Nome', key: 'name', width: '38%', align: 'left' as const },
    { header: 'Idade', key: 'ageText', width: '12%', align: 'center' as const },
    { header: 'Reuniões', key: 'meetings', width: '16%', align: 'right' as const },
    { header: '%', key: 'percentage', width: '12%', align: 'right' as const },
    { header: 'Classificação', key: 'context', width: '22%', align: 'left' as const }
  ];

  // Sort by need of attention (categories, then percentage asc)
  const categoryOrder = { "zero": 1, "drop": 1, "low": 1, "medium": 2, "high": 3, "new": 4 };
  const sortedMembers = [...data.members].sort((a, b) => {
    const orderA = categoryOrder[a.category as keyof typeof categoryOrder] || 99;
    const orderB = categoryOrder[b.category as keyof typeof categoryOrder] || 99;
    
    if (orderA !== orderB) return orderA - orderB;
    if (a.percentage !== b.percentage) return a.percentage - b.percentage;
    return a.name.localeCompare(b.name);
  });

  const membersRows = sortedMembers.map(m => ({
    name: m.name,
    ageText: m.ageText || '-',
    meetings: `${m.presentMeetings} / ${m.eligibleMeetings}`,
    percentage: `${m.percentage}%`,
    context: m.context || '-'
  }));
  
  // Attention table
  const attentionColumns = [
    { header: 'Nome', key: 'name', width: '45%', align: 'left' as const },
    { header: 'Participação', key: 'participation', width: '25%', align: 'right' as const },
    { header: 'Status', key: 'status', width: '30%', align: 'left' as const }
  ];
  
  const attentionRows = data.attentionMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`,
    status: m.context || '-'
  }));

  // Highlight table
  const highlightColumns = [
    { header: 'Nome', key: 'name', width: '60%', align: 'left' as const },
    { header: 'Participação', key: 'participation', width: '40%', align: 'right' as const }
  ];
  
  const highlightRows = data.highlightMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`
  }));

  return (
    <Document>
      <Page size="A4" style={globalStyles.page} wrap>
        <PdfHeader 
          unitName={data.organizationName} 
          periodLabel={`Período: ${data.periodLabel}`} 
          generationDate={generationDate}
          reportType="Relatório de Organização"
          fixed
        />
        
        <View style={globalStyles.section}>
          <Text style={styles.sectionTitle}>Visão Geral</Text>
          
          <View style={styles.cardRow}>
            <PdfMetricCard 
              label="Membros analisados" 
              value={data.totalMembers} 
              subtext="Total da organização" 
            />
            <PdfMetricCard 
              label="Média de presença" 
              value={data.averageAttendance.toFixed(1)} 
              subtext="Por reunião" 
              highlight
            />
            <PdfMetricCard 
              label="Maior participação" 
              value={data.maxAttendance?.value ?? 0} 
              subtext={data.maxAttendance?.date ? `em ${data.maxAttendance.date}` : "Pico de presença"} 
            />
            <PdfMetricCard 
              label="Reuniões no período" 
              value={data.totalEligibleMeetings} 
              subtext="Realizadas" 
              isLast={true} 
            />
          </View>
          
          <Text style={styles.sectionTitle}>Distribuição de Constância</Text>
          
          <View style={styles.constancyGrid}>
            <View style={[styles.constancyCard, styles.borderHigh]} wrap={false}>
              <Text style={styles.constancyLabel}>Alta constância ({'>='} 75%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.high.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.high.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderMedium]} wrap={false}>
              <Text style={styles.constancyLabel}>Constância variável (40% a 74%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.medium.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.medium.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderLow]} wrap={false}>
              <Text style={styles.constancyLabel}>Baixa constância ({'>'} 0% a 39%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.low.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.low.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderZero]} wrap={false}>
              <Text style={styles.constancyLabel}>Sem participação recente (0%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.zero.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.zero.percentage.toFixed(1)}% dos membros</Text>
            </View>
          </View>
        </View>

        <View style={globalStyles.section}>
          <Text style={styles.sectionTitle}>Membros da Organização</Text>
          {membersRows.length > 0 ? (
            <PdfTable columns={membersColumns} data={membersRows} />
          ) : (
            <Text style={{ fontSize: 8, color: theme.colors.textMuted, fontStyle: 'italic' }}>
              Nenhum membro listado.
            </Text>
          )}
        </View>

        {attentionRows.length > 0 && (
          <View style={globalStyles.section}>
            <Text style={styles.sectionTitle}>Pontos de Acompanhamento</Text>
            <PdfTable columns={attentionColumns} data={attentionRows} />
          </View>
        )}

        {highlightRows.length > 0 && (
          <View style={globalStyles.section}>
            <Text style={styles.sectionTitle}>Destaques Positivos</Text>
            <PdfTable columns={highlightColumns} data={highlightRows} />
          </View>
        )}

        <PdfFooter title="Relatório da Organização • Contagem+" />
      </Page>
    </Document>
  );
};


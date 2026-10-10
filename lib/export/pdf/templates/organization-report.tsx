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
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 12,
    marginTop: 20,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: 15,
  },
  constancyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  constancyCard: {
    width: '48%',
    backgroundColor: theme.colors.background,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
  },
  constancyLabel: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  constancyValue: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  constancySub: {
    fontSize: 9,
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
    { header: 'Nome', key: 'name', width: '35%' },
    { header: 'Idade', key: 'ageText', width: '15%' },
    { header: 'Reuniões', key: 'meetings', width: '15%' },
    { header: '%', key: 'percentage', width: '10%' },
    { header: 'Classificação', key: 'context', width: '25%' }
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
  
  // Page 3 - Attention table
  const attentionColumns = [
    { header: 'Nome', key: 'name', width: '40%' },
    { header: 'Participação', key: 'participation', width: '30%' },
    { header: 'Status', key: 'status', width: '30%' }
  ];
  
  const attentionRows = data.attentionMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`,
    status: m.context || '-'
  }));

  // Page 3 - Highlight table
  const highlightColumns = [
    { header: 'Nome', key: 'name', width: '50%' },
    { header: 'Participação', key: 'participation', width: '50%' }
  ];
  
  const highlightRows = data.highlightMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`
  }));

  const classifiedMembers = data.constancyDistribution.high.count + data.constancyDistribution.medium.count + data.constancyDistribution.low.count + data.constancyDistribution.zero.count;
  const unclassifiedCount = data.totalMembers - classifiedMembers;
  return (
    <Document>
      <Page size="A4" style={globalStyles.page} wrap>
        <PdfHeader 
          unitName={data.organizationName} 
          periodLabel={`Período: ${data.periodLabel}`} 
          generationDate={generationDate}
          fixed
        />
        
        <View style={globalStyles.section}>
          <Text style={styles.sectionTitle}>Visão Geral</Text>
          
          <View style={styles.cardRow}>
            <PdfMetricCard 
              label="Membros analisados" 
              value={`${data.totalMembers} pessoas`} 
            />
            <PdfMetricCard 
              label="Média de Participação" 
              value={`${data.averageAttendance.toFixed(1)} pessoas`} 
            />
            <PdfMetricCard 
              label="Maior Participação" 
              value={data.maxAttendance ? `${data.maxAttendance.value} pessoas` : "0 pessoas"} 
              subtext={data.maxAttendance ? `em ${data.maxAttendance.date}` : ""}
            />
            <PdfMetricCard 
              label="Reuniões Analisadas" 
              value={`${data.totalEligibleMeetings} realizadas`} 
              isLast={true}
            />
          </View>
          
          <View style={styles.divider} />
          
          <Text style={styles.sectionTitle}>Distribuição de Constância</Text>
          
          <View style={styles.constancyGrid}>
            <View style={[styles.constancyCard, styles.borderHigh]}>
              <Text style={styles.constancyLabel}>Alta constância (≥ 75%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.high.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.high.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderMedium]}>
              <Text style={styles.constancyLabel}>Constância variável (40% a 74%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.medium.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.medium.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderLow]}>
              <Text style={styles.constancyLabel}>Baixa constância ({'>'} 0% a 39%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.low.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.low.percentage.toFixed(1)}% dos membros</Text>
            </View>
            
            <View style={[styles.constancyCard, styles.borderZero]}>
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
            <Text style={{ fontSize: 10, color: theme.colors.textMuted }}>
              Nenhum membro listado.
            </Text>
          )}
        </View>

        <View style={globalStyles.section}>
          <Text style={styles.sectionTitle}>Pontos de Acompanhamento</Text>
          {attentionRows.length > 0 ? (
            <PdfTable columns={attentionColumns} data={attentionRows} />
          ) : (
            <Text style={{ fontSize: 10, color: theme.colors.textMuted }}>
              Nenhum membro necessitando de acompanhamento no momento.
            </Text>
          )}
        </View>

        <View style={globalStyles.section}>
          <Text style={styles.sectionTitle}>Destaques Positivos</Text>
          {highlightRows.length > 0 ? (
            <PdfTable columns={highlightColumns} data={highlightRows} />
          ) : (
            <Text style={{ fontSize: 10, color: theme.colors.textMuted }}>
              Nenhum destaque positivo no momento.
            </Text>
          )}
        </View>

        <PdfFooter title="Relatório da Organização • Contagem+" />
      </Page>
    </Document>
  );
};

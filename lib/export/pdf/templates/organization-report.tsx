import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { OrganizationReportData } from '../../reports/types';
import { globalStyles, theme, normalizeOrgDisplayName } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfMetricCard } from '../components/PdfMetricCard';
import { PdfTable, ColumnDef } from '../components/PdfTable';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';
import { PdfSegmentedBar } from '../components/PdfProgressBar';

const styles = StyleSheet.create({
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  constancyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  constancyCard: {
    width: '23.5%',
    backgroundColor: theme.colors.background,
    paddingVertical: 6,
    paddingHorizontal: 7,
    borderRadius: 4,
    borderLeftWidth: 3,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
  },
  constancyLabel: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  constancyValue: {
    fontSize: 13.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  constancySub: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 1.5,
  },
  noteText: {
    fontSize: 7,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    marginTop: 2,
  },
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
  const displayOrgName = normalizeOrgDisplayName(data.organizationName);
  const headerUnitName = data.unitName || displayOrgName;
  const headerSubtitle = data.unitName ? displayOrgName : undefined;
  const showPhones = Boolean(data.includeContactInfo);

  // Sort by need of attention (attentionStatus 'drop' first, then category, then percentage asc)
  const sortedMembers = [...data.members].sort((a, b) => {
    const rank = (m: typeof a) => {
      if (m.attentionStatus === 'drop') return 1;
      if (m.category === 'zero') return 2;
      if (m.category === 'low') return 3;
      if (m.category === 'medium') return 4;
      if (m.category === 'high') return 5;
      if (m.category === 'new') return 6;
      return 7;
    };
    const rA = rank(a);
    const rB = rank(b);
    if (rA !== rB) return rA - rB;
    if (a.percentage !== b.percentage) return a.percentage - b.percentage;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const membersColumns: ColumnDef[] = [
    { header: 'Nome', key: 'name', width: showPhones ? '29%' : '34%', align: 'left' },
    { header: 'Idade', key: 'ageText', width: '9%', align: 'center' },
    { header: 'Reun.', key: 'meetings', width: '11%', align: 'right' },
    { header: '%', key: 'percentage', width: '9%', align: 'right' },
    { header: 'Últ. Pres.', key: 'lastPresence', width: '14%', align: 'center' },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: '14%', align: 'left' as const }] : []),
    {
      header: 'Classificação',
      key: 'context',
      width: showPhones ? '14%' : '23%',
      align: 'left',
      render: (row) => {
        let color = theme.colors.textMuted;
        if (row.attentionStatus === 'drop' || row.category === 'zero') color = theme.colors.error;
        else if (row.category === 'low') color = theme.colors.warningText;
        else if (row.category === 'medium') color = theme.colors.primaryDark;
        else if (row.category === 'high') color = theme.colors.successText;
        return (
          <Text style={{ fontSize: 7.5, fontFamily: 'Helvetica-Bold', color }}>
            {row.context || 'Sem base'}
          </Text>
        );
      },
    },
  ];

  const membersRows = sortedMembers.map(m => ({
    name: m.name,
    ageText: m.ageText ? m.ageText.replace(' anos', '') : '-',
    meetings: `${m.presentMeetings}/${m.eligibleMeetings}`,
    percentage: `${m.percentage}%`,
    lastPresence: m.lastPresence || '—',
    phone: m.phone || '—',
    context: m.context || 'Sem base',
    category: m.category,
    attentionStatus: m.attentionStatus,
  }));

  const attentionColumns: ColumnDef[] = [
    { header: 'Nome', key: 'name', width: showPhones ? '34%' : '45%', align: 'left' },
    { header: 'Participação', key: 'participation', width: showPhones ? '22%' : '25%', align: 'right' },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: '18%', align: 'left' as const }] : []),
    {
      header: 'Status',
      key: 'status',
      width: showPhones ? '26%' : '30%',
      align: 'left',
      render: (row) => (
        <Text
          style={{
            fontSize: 8,
            fontFamily: 'Helvetica-Bold',
            color: row.isUrgent ? theme.colors.error : theme.colors.warningText,
          }}
        >
          {row.status}
        </Text>
      ),
    },
  ];

  const attentionRows = data.attentionMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`,
    phone: m.phone || '—',
    status: m.context || '-',
    isUrgent: m.attentionStatus === 'drop' || m.category === 'zero',
  }));

  const returnedColumns: ColumnDef[] = [
    { header: 'Nome', key: 'name', width: showPhones ? '48%' : '62%', align: 'left' },
    { header: 'Participação', key: 'participation', width: showPhones ? '28%' : '38%', align: 'right' },
    ...(showPhones ? [{ header: 'Telefone', key: 'phone', width: '24%', align: 'left' as const }] : []),
  ];

  const returnedRows = (data.returnedMembers || []).map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`,
    phone: m.phone || '—',
  }));

  const highlightColumns: ColumnDef[] = [
    { header: 'Nome', key: 'name', width: '60%', align: 'left' },
    { header: 'Participação', key: 'participation', width: '40%', align: 'right' },
  ];

  const highlightRows = data.highlightMembers.map(m => ({
    name: m.name,
    participation: `${m.percentage}% (${m.presentMeetings}/${m.eligibleMeetings})`,
  }));

  const formattedAvg = Number.isInteger(data.averageAttendance)
    ? data.averageAttendance
    : data.averageAttendance.toFixed(1);

  return (
    <Document
      title={`${displayOrgName} - ${headerUnitName} (${data.periodLabel})`}
      author="Contagem+"
      subject={`Relatório de Participação - ${displayOrgName}`}
      creator="Contagem+"
    >
      <Page size="A4" style={globalStyles.page} wrap>
        <PdfHeader
          unitName={headerUnitName}
          subtitle={headerSubtitle}
          periodLabel={`Período: ${data.periodLabel}`}
          generationDate={generationDate}
          reportType="Relatório de Organização"
          fixed
        />

        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Visão Geral</Text>
            <Text style={globalStyles.sectionSubtitle}>{displayOrgName}</Text>
          </View>

          <View style={styles.cardRow}>
            <PdfMetricCard
              label="Membros analisados"
              value={data.totalMembers}
              subtext="Cadastro da organização"
            />
            <PdfMetricCard
              label="Média de presença"
              value={formattedAvg}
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
              subtext="Concluídas"
              isLast={true}
            />
          </View>
        </View>

        {data.evolutionChart && data.evolutionChart.length > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Evolução da Organização</Text>
              <Text style={globalStyles.sectionSubtitle}>Presentes da organização por domingo</Text>
            </View>
            <PdfEvolutionChart data={data.evolutionChart} compact />
          </View>
        )}

        <View style={globalStyles.section} wrap={false}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Distribuição de Constância</Text>
            <Text style={globalStyles.sectionSubtitle}>Proporção sobre membros com base</Text>
          </View>

          <PdfSegmentedBar
            segments={[
              { label: 'Alta', count: data.constancyDistribution.high.count, color: theme.colors.success },
              { label: 'Variável', count: data.constancyDistribution.medium.count, color: theme.colors.primary },
              { label: 'Baixa', count: data.constancyDistribution.low.count, color: theme.colors.warning },
              { label: 'Sem part.', count: data.constancyDistribution.zero.count, color: theme.colors.error },
            ]}
          />

          <View style={styles.constancyGrid}>
            <View style={[styles.constancyCard, styles.borderHigh]}>
              <Text style={styles.constancyLabel}>Alta ({'>='} 75%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.high.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.high.percentage.toFixed(1)}%</Text>
            </View>

            <View style={[styles.constancyCard, styles.borderMedium]}>
              <Text style={styles.constancyLabel}>Variável (40–74%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.medium.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.medium.percentage.toFixed(1)}%</Text>
            </View>

            <View style={[styles.constancyCard, styles.borderLow]}>
              <Text style={styles.constancyLabel}>Baixa (1–39%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.low.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.low.percentage.toFixed(1)}%</Text>
            </View>

            <View style={[styles.constancyCard, styles.borderZero]}>
              <Text style={styles.constancyLabel}>Sem part. (0%)</Text>
              <Text style={styles.constancyValue}>{data.constancyDistribution.zero.count}</Text>
              <Text style={styles.constancySub}>{data.constancyDistribution.zero.percentage.toFixed(1)}%</Text>
            </View>
          </View>

          {typeof data.unclassifiedCount === 'number' && data.unclassifiedCount > 0 && (
            <Text style={styles.noteText}>
              {data.unclassifiedCount} {data.unclassifiedCount === 1 ? 'membro sem histórico suficiente' : 'membros sem histórico suficiente'} para classificação neste período.
            </Text>
          )}
        </View>

        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Membros da Organização</Text>
            <Text style={globalStyles.sectionSubtitle}>Ordenados por prioridade de acompanhamento</Text>
          </View>
          {membersRows.length > 0 ? (
            <PdfTable columns={membersColumns} data={membersRows} fixedHeader />
          ) : (
            <Text style={{ fontSize: 8, color: theme.colors.textMuted, fontFamily: 'Helvetica-Oblique' }}>
              Nenhum membro listado.
            </Text>
          )}
        </View>

        {returnedRows.length > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Retornos Recentes (Acolhimento)</Text>
              <Text style={globalStyles.sectionSubtitle}>{returnedRows.length} membro(s)</Text>
            </View>
            <PdfTable columns={returnedColumns} data={returnedRows} fixedHeader />
          </View>
        )}

        {attentionRows.length > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Pontos de Acompanhamento</Text>
              <Text style={globalStyles.sectionSubtitle}>{attentionRows.length} membro(s)</Text>
            </View>
            <PdfTable columns={attentionColumns} data={attentionRows} fixedHeader />
          </View>
        )}

        {highlightRows.length > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Destaques Positivos</Text>
              <Text style={globalStyles.sectionSubtitle}>{highlightRows.length} membro(s) com alta constância</Text>
            </View>
            <PdfTable columns={highlightColumns} data={highlightRows} fixedHeader />
          </View>
        )}

        <PdfFooter title={`${displayOrgName} • Contagem+`} />
      </Page>
    </Document>
  );
};

import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { ExecutiveReportData, ExecutiveLimitedList, MemberParticipationData } from '../../reports/types';
import { theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfStatStrip } from '../components/PdfMetricCard';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 42,
    paddingHorizontal: 36,
    backgroundColor: theme.colors.surface,
    fontFamily: 'Helvetica',
  },
  section: {
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
    paddingBottom: 4,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  sectionSubtitle: {
    fontSize: 7,
    color: theme.colors.textMuted,
  },

  // Retenção Compacta (Página 1)
  retentionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.primarySoft,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.primaryBorder,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
    marginBottom: 10,
  },
  retentionLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
  },
  retentionSubtext: {
    fontSize: 7,
    color: theme.colors.textBody,
    marginTop: 1,
  },
  retentionRight: {
    alignItems: 'flex-end',
  },
  retentionRate: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
  },
  retentionRatio: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginTop: 1,
  },

  // Grid de Constância (Página 1)
  constancyGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  constancyCard: {
    width: '23.5%',
    backgroundColor: theme.colors.background,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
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
  unclassifiedNote: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },

  // Faixa de Resumo de Sinais (Página 2)
  summaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    backgroundColor: theme.colors.background,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
  },
  summaryPill: {
    flex: 1,
    alignItems: 'center',
    borderRightWidth: 0.75,
    borderRightColor: theme.colors.borderLight,
    paddingHorizontal: 4,
  },
  summaryPillLast: {
    borderRightWidth: 0,
  },
  summaryPillLabel: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  summaryPillValue: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
  },

  // Alerta de Novos Membros (Página 2)
  newMembersAlertBox: {
    backgroundColor: theme.colors.background,
    padding: 7,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.warning,
    marginBottom: 10,
  },
  newMembersAlertHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  newMembersAlertTitle: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  newMembersAlertBadge: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
  },
  newMembersAlertText: {
    fontSize: 7,
    color: theme.colors.textBody,
    lineHeight: 1.3,
  },

  // Layout em 2 Colunas (Página 2)
  twoColumns: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  column: {
    width: '48.5%',
  },

  // Cartão Editorial de Lista Nominal (Página 2)
  listBox: {
    backgroundColor: theme.colors.surface,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderRadius: 4,
    marginBottom: 8,
    overflow: 'hidden',
  },
  listBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: theme.colors.background,
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.borderLight,
    borderLeftWidth: 3,
  },
  listBoxTitle: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  listBoxBadge: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
  },
  listTableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderLight,
  },
  listTableHeaderText: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderHairline,
  },
  listRowName: {
    fontSize: 7.5,
    color: theme.colors.textDark,
    flex: 1,
    paddingRight: 6,
  },
  listRowPresences: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textBody,
  },
  listEmpty: {
    paddingVertical: 7,
    paddingHorizontal: 8,
    textAlign: 'center',
  },
  listEmptyText: {
    fontSize: 7,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
  },
  listOverflow: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#FAF5FF',
    borderTopWidth: 0.5,
    borderTopColor: theme.colors.borderLight,
  },
  listOverflowText: {
    fontSize: 7,
    color: '#6B21A8',
    fontFamily: 'Helvetica-Bold',
  },
  overlapNote: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },

  // Tabela de Organizações Booktabs (Página 3)
  orgTable: {
    width: '100%',
    marginBottom: 8,
  },
  orgTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.colors.textDark,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.textDark,
    paddingVertical: 4.5,
    paddingHorizontal: 6,
    backgroundColor: theme.colors.background,
  },
  orgTableHeaderCell: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  orgTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderHairline,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  orgTableCell: {
    fontSize: 7.5,
    color: theme.colors.textBody,
  },

  // Integridade Cadastral (Página 3)
  cadastralBox: {
    backgroundColor: theme.colors.background,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
    marginBottom: 10,
  },
  cadastralTitle: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 1,
  },
  cadastralText: {
    fontSize: 7,
    color: theme.colors.textMuted,
  },

  // Deliberações da Reunião (Página 3)
  deliberationsTable: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: theme.colors.textDark,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.textDark,
    marginBottom: 10,
  },
  deliberationRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderLight,
    height: 26,
  },
  deliberationColAction: {
    width: '54%',
    borderRightWidth: 0.5,
    borderRightColor: theme.colors.borderLight,
  },
  deliberationColResponsible: {
    width: '26%',
    borderRightWidth: 0.5,
    borderRightColor: theme.colors.borderLight,
  },
  deliberationColDeadline: {
    width: '20%',
  },

  // Assinatura e Homologação (Página 3)
  signatureArea: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 0.75,
    borderTopColor: theme.colors.borderLight,
  },
  signatureInfo: {
    width: '55%',
  },
  signatureTitle: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  signatureText: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  },
  signatureBox: {
    width: '40%',
    alignItems: 'center',
  },
  signatureLine: {
    width: '100%',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.textDark,
    marginBottom: 3,
  },
  signatureLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  signatureSub: {
    fontSize: 6,
    color: theme.colors.textMuted,
  }
});

interface ExecutiveListProps {
  title: string;
  list: ExecutiveLimitedList<MemberParticipationData>;
  accentColor: string;
}

const ExecutiveListCard = ({ title, list, accentColor }: ExecutiveListProps) => {
  return (
    <View style={styles.listBox}>
      <View style={[styles.listBoxHeader, { borderLeftColor: accentColor }]}>
        <Text style={styles.listBoxTitle}>{title}</Text>
        <Text style={styles.listBoxBadge}>{list.total} {list.total === 1 ? 'membro' : 'membros'}</Text>
      </View>
      <View style={styles.listTableHeader}>
        <Text style={[styles.listTableHeaderText, { width: '75%' }]}>Membro</Text>
        <Text style={[styles.listTableHeaderText, { width: '25%', textAlign: 'right' }]}>Presenças</Text>
      </View>

      {list.members.map((m) => (
        <View key={m.memberId} style={styles.listRow}>
          <Text style={styles.listRowName}>{m.name}</Text>
          <Text style={styles.listRowPresences}>{m.presentMeetings}/{m.eligibleMeetings}</Text>
        </View>
      ))}

      {list.total === 0 && (
        <View style={styles.listEmpty}>
          <Text style={styles.listEmptyText}>Nenhum caso identificado no período.</Text>
        </View>
      )}

      {list.remaining > 0 && (
        <View style={styles.listOverflow}>
          <Text style={styles.listOverflowText}>+{list.remaining} outros no Relatório Analítico completo</Text>
        </View>
      )}
    </View>
  );
};

export interface ExecutiveReportPdfProps {
  data: ExecutiveReportData;
  generationDate: string;
}

export const ExecutiveReportPdf = ({ data, generationDate }: ExecutiveReportPdfProps) => {
  const avgDiffText = data.summary.averageDifference !== null
    ? `${data.summary.averageDifference > 0 ? '+' : ''}${data.summary.averageDifference}% vs. período anterior`
    : "Sem período anterior comparável";

  const peakSubtext = data.summary.peakDate 
    ? `em ${data.summary.peakDate}` 
    : "pico no período";

  const semOrg = data.organizations.find(o => o.organizationName === 'Sem organização identificada') || {
    totalMembers: 0,
    organizationName: 'Sem organização identificada',
    averageAttendance: -1,
    participationRate: null,
    members: []
  };

  return (
    <Document>
      {/* ========================================================================= */}
      {/* PÁGINA 1 — PANORAMA GERAL E TENDÊNCIAS                                    */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
          reportType="Relatório Executivo • Panorama Geral"
        />

        {/* Faixa Unificada de Indicadores Principais */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Indicadores principais</Text>
            <Text style={styles.sectionSubtitle}>{data.summary.completedMeetings} reuniões analisadas</Text>
          </View>
          
          <PdfStatStrip items={[
            {
              label: 'Média por reunião',
              value: data.summary.averageAttendance,
              subtext: avgDiffText,
              highlight: true
            },
            {
              label: 'Distintos presentes',
              value: data.summary.uniqueParticipants,
              subtext: `de ${data.summary.totalMembers} cadastrados`
            },
            {
              label: 'Maior presença',
              value: data.summary.peakAttendance,
              subtext: peakSubtext
            },
            {
              label: 'Alta constância',
              value: `${Math.round(data.constancy.high.percentage)}%`,
              subtext: `${data.constancy.high.count} membros regulares`
            }
          ]} />

          {/* Destaque de Retenção de Membros Novos */}
          {data.retention && (
            <View style={styles.retentionCard}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.retentionLabel}>Retenção de membros novos</Text>
                <Text style={styles.retentionSubtext}>
                  {data.retention.totalBaptized > 0
                    ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado permanece ativo' : 'membros batizados permanecem ativos'}`
                    : 'Nenhum membro batizado nos últimos 12 meses nesta unidade.'}
                </Text>
              </View>
              <View style={styles.retentionRight}>
                <Text style={styles.retentionRate}>{data.retention.retentionRate}%</Text>
                <Text style={styles.retentionRatio}>
                  {data.retention.activeCount} / {data.retention.totalBaptized} ativos
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Evolução da Participação com Linha de Média */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Evolução da participação</Text>
            <Text style={styles.sectionSubtitle}>Frequência semanal na reunião sacramental</Text>
          </View>
          <PdfEvolutionChart data={data.evolution} compact={true} />
        </View>

        {/* Distribuição de Constância */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Distribuição de constância</Text>
            <Text style={styles.sectionSubtitle}>Base de {data.summary.totalMembers} membros analisados</Text>
          </View>
          
          <View style={styles.constancyGrid}>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.success }]}>
              <Text style={styles.constancyLabel}>Alta constância</Text>
              <Text style={styles.constancyValue}>{data.constancy.high.count}</Text>
              <Text style={styles.constancySub}>{Math.round(data.constancy.high.percentage)}% dos classificados</Text>
            </View>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.primary }]}>
              <Text style={styles.constancyLabel}>Variável</Text>
              <Text style={styles.constancyValue}>{data.constancy.variable.count}</Text>
              <Text style={styles.constancySub}>{Math.round(data.constancy.variable.percentage)}% dos classificados</Text>
            </View>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.warning }]}>
              <Text style={styles.constancyLabel}>Baixa constância</Text>
              <Text style={styles.constancyValue}>{data.constancy.low.count}</Text>
              <Text style={styles.constancySub}>{Math.round(data.constancy.low.percentage)}% dos classificados</Text>
            </View>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.error }]}>
              <Text style={styles.constancyLabel}>Sem part. recente</Text>
              <Text style={styles.constancyValue}>{data.constancy.noRecentParticipation.count}</Text>
              <Text style={styles.constancySub}>{Math.round(data.constancy.noRecentParticipation.percentage)}% dos classificados</Text>
            </View>
          </View>

          {data.constancy.unclassifiedCount > 0 && (
            <Text style={styles.unclassifiedNote}>
              {data.constancy.unclassifiedCount} {data.constancy.unclassifiedCount === 1 ? 'membro sem histórico suficiente' : 'membros sem histórico suficiente'} para classificação neste período.
            </Text>
          )}
        </View>

        <PdfFooter title="Relatório Executivo • Contagem+" />
      </Page>

      {/* ========================================================================= */}
      {/* PÁGINA 2 — SINAIS DE ACOMPANHAMENTO CONGREGACIONAL                        */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
          reportType="Relatório Executivo • Sinais de Acompanhamento"
        />

        {/* Resumo de Sinais */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Redução recente</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.warning }]}>
              {data.alerts.dropRecent.total}
            </Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Baixa constância</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.warning }]}>
              {data.alerts.lowParticipation.total}
            </Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Sem part. recente</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.error }]}>
              {data.alerts.noRecentParticipation.total}
            </Text>
          </View>
          <View style={[styles.summaryPill, styles.summaryPillLast]}>
            <Text style={styles.summaryPillLabel}>Retornos recentes</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.success }]}>
              {data.alerts.returnedRecent.total}
            </Text>
          </View>
        </View>

        {/* Alerta de Retenção e Integração */}
        {data.retention && (
          <View style={styles.newMembersAlertBox}>
            <View style={styles.newMembersAlertHeader}>
              <Text style={styles.newMembersAlertTitle}>Acompanhamento de novos membros</Text>
              <Text style={[styles.newMembersAlertBadge, { color: data.retention.inactiveCount > 0 ? theme.colors.warningText : theme.colors.success }]}>
                {data.retention.inactiveCount} {data.retention.inactiveCount === 1 ? 'membro requer atenção' : 'membros requerem atenção'}
              </Text>
            </View>
            <Text style={styles.newMembersAlertText}>
              {data.retention.inactiveCount > 0
                ? `${data.retention.inactiveCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado sem presença registrada' : 'membros batizados sem presença registrada'} nas reuniões recentes (${data.retention.criteriaDescription}).`
                : (data.retention.totalBaptized > 0
                    ? `Todos os ${data.retention.totalBaptized} membros novos batizados nos últimos 12 meses mantêm frequência regular.`
                    : 'Nenhum membro novo batizado nos últimos 12 meses nesta unidade.')}
            </Text>
          </View>
        )}

        {/* Duas Colunas Simétricas de Listas Nominais */}
        <View style={styles.twoColumns}>
          <View style={styles.column}>
            <ExecutiveListCard 
              title="Redução recente de frequência" 
              list={data.alerts.dropRecent} 
              accentColor={theme.colors.warning} 
            />
            <ExecutiveListCard 
              title="Retornos recentes à reunião" 
              list={data.alerts.returnedRecent} 
              accentColor={theme.colors.success} 
            />
          </View>

          <View style={styles.column}>
            <ExecutiveListCard 
              title="Baixa constância geral" 
              list={data.alerts.lowParticipation} 
              accentColor={theme.colors.warning} 
            />
            <ExecutiveListCard 
              title="Sem participação recente" 
              list={data.alerts.noRecentParticipation} 
              accentColor={theme.colors.error} 
            />
          </View>
        </View>

        <Text style={styles.overlapNote}>
          * Critérios independentes de acompanhamento. Casos de urgência e retorno devem ser apreciados prioritariamente.
        </Text>

        <PdfFooter title="Relatório Executivo • Contagem+" />
      </Page>

      {/* ========================================================================= */}
      {/* PÁGINA 3 — ORGANIZAÇÕES, DELIBERAÇÕES E ASSINATURA                        */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
          reportType="Relatório Executivo • Organizações e Deliberações"
        />

        {/* Tabela Booktabs de Organizações */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Organizações da unidade</Text>
            <Text style={styles.sectionSubtitle}>Resumo de participação e consistência</Text>
          </View>

          <View style={styles.orgTable}>
            <View style={styles.orgTableHeader}>
              <Text style={[styles.orgTableHeaderCell, { width: '42%' }]}>Organização</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '14%', textAlign: 'right' }]}>Membros</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'right' }]}>Média/Reunião</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '14%', textAlign: 'right' }]}>Part. Média</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'center' }]}>Status</Text>
            </View>

            {data.organizations.map((org, index) => {
              const isSemOrg = org.organizationName === 'Sem organização identificada' || org.averageAttendance === -1;
              const avgText = isSemOrg ? '—' : (org.averageAttendance > 0 ? org.averageAttendance.toFixed(1) : '0');
              const avgPartText = isSemOrg || org.participationRate == null
                ? '—'
                : `${Math.round(org.participationRate * 100)}%`;

              let statusText = "Regular";
              let statusColor = theme.colors.success;

              if (!isSemOrg && org.totalMembers > 0 && org.averageAttendance > org.totalMembers) {
                statusText = "Revisar";
                statusColor = theme.colors.warning;
              } else if (isSemOrg) {
                statusText = org.totalMembers > 0 ? "Pendente" : "OK";
                statusColor = org.totalMembers > 0 ? theme.colors.warning : theme.colors.textMuted;
              }

              const isZebra = index % 2 === 1;

              return (
                <View 
                  key={org.organizationName} 
                  style={[styles.orgTableRow, isZebra ? { backgroundColor: '#FAFAFA' } : undefined]}
                >
                  <Text style={[styles.orgTableCell, { width: '42%', fontFamily: isSemOrg ? 'Helvetica' : 'Helvetica-Bold' }]}>
                    {org.organizationName}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '14%', textAlign: 'right' }]}>
                    {org.totalMembers}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '15%', textAlign: 'right' }]}>
                    {avgText}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '14%', textAlign: 'right' }]}>
                    {avgPartText}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '15%', textAlign: 'center', fontFamily: 'Helvetica-Bold', color: statusColor, fontSize: 7 }]}>
                    {statusText}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Integridade Cadastral */}
        <View style={[styles.cadastralBox, { borderLeftColor: semOrg.totalMembers > 0 ? theme.colors.warning : theme.colors.success }]}>
          <Text style={styles.cadastralTitle}>Integridade cadastral</Text>
          <Text style={styles.cadastralText}>
            {semOrg.totalMembers > 0
              ? `${semOrg.totalMembers} ${semOrg.totalMembers === 1 ? 'membro sem organização identificada' : 'membros sem organização identificada'}. Recomenda-se atualizar o cadastro no sistema.`
              : 'Nenhuma pendência cadastral identificada.'}
          </Text>
        </View>

        {/* Deliberações da Reunião com Pauta Pautada */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Deliberações e ações da reunião</Text>
            <Text style={styles.sectionSubtitle}>Espaço para registro formal durante o conselho</Text>
          </View>

          <View style={styles.deliberationsTable}>
            <View style={styles.orgTableHeader}>
              <Text style={[styles.orgTableHeaderCell, { width: '54%' }]}>Ação / Próximo Passo Acordado</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '26%' }]}>Responsável</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '20%' }]}>Prazo</Text>
            </View>

            {[0, 1, 2, 3, 4].map((idx) => (
              <View key={idx} style={styles.deliberationRow}>
                <View style={styles.deliberationColAction} />
                <View style={styles.deliberationColResponsible} />
                <View style={styles.deliberationColDeadline} />
              </View>
            ))}
          </View>
        </View>

        {/* Encerramento Formal e Campo de Assinatura */}
        <View style={styles.signatureArea}>
          <View style={styles.signatureInfo}>
            <Text style={styles.signatureTitle}>Homologação do Conselho da Unidade</Text>
            <Text style={styles.signatureText}>
              Documento examinado e aprovado pela liderança congregacional para implementação das ações ministeriais.
            </Text>
          </View>
          <View style={styles.signatureBox}>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>Bispo / Presidente de Ramo</Text>
            <Text style={styles.signatureSub}>Data: _____ / _____ / _________</Text>
          </View>
        </View>

        <PdfFooter title="Relatório Executivo • Contagem+" />
      </Page>
    </Document>
  );
};


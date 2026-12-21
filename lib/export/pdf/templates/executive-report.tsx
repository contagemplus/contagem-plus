import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { ExecutiveReportData, ExecutiveLimitedList, MemberParticipationData } from '../../reports/types';
import { theme, normalizeOrgDisplayName } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfStatStrip } from '../components/PdfMetricCard';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';
import { PdfMiniProgressBar, PdfSegmentedBar } from '../components/PdfProgressBar';

function formatShortOrgTag(org?: string): string {
  if (!org) return '';
  const lower = org.toLowerCase();
  if (lower.includes('socorro')) return 'SS';
  if (lower.includes('élderes') || lower.includes('elderes')) return 'QÉ';
  if (lower.includes('aarônico') || lower.includes('aaronico')) return 'QSA';
  if (lower.includes('moças')) return 'Moças';
  if (lower.includes('primária') || lower.includes('primaria')) return 'Prim.';
  return 'S/Org';
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 84,
    paddingBottom: 44,
    paddingHorizontal: 36,
    backgroundColor: theme.colors.surface,
    fontFamily: 'Helvetica',
  },
  section: {
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
    paddingBottom: 3,
    marginBottom: 7,
  },
  sectionTitle: {
    fontSize: 10,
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
    marginBottom: 8,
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

  // Locais de Reunião (Página 1 condicional)
  locationsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  locationChip: {
    flex: 1,
    backgroundColor: theme.colors.background,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderRadius: 4,
    paddingVertical: 4,
    paddingHorizontal: 7,
  },
  locationName: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  locationMeta: {
    fontSize: 6.5,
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
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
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
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  constancySub: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 1.5,
  },
  unclassifiedNote: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    marginTop: 3,
  },

  // Faixa de Resumo de Sinais (Página 2)
  summaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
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
    fontSize: 6,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  summaryPillValue: {
    fontSize: 13.5,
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
    marginBottom: 8,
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
    lineHeight: 1.35,
  },
  newMembersSubLine: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 2.5,
    lineHeight: 1.3,
  },

  // Layout em 2 Colunas (Página 2 e Página 3)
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
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
  },
  listTableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: theme.colors.background,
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
  listRowNameWrap: {
    flex: 1,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  listRowName: {
    fontSize: 7.5,
    color: theme.colors.textDark,
  },
  listRowOrgTag: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginLeft: 4,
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
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
  },
  listOverflow: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: theme.colors.primarySoft,
    borderTopWidth: 0.5,
    borderTopColor: theme.colors.primaryBorder,
  },
  listOverflowText: {
    fontSize: 7,
    color: theme.colors.primaryDark,
    fontFamily: 'Helvetica-Bold',
  },
  overlapNote: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    marginTop: 2,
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
    paddingVertical: 4,
    paddingHorizontal: 6,
    backgroundColor: theme.colors.background,
  },
  orgTableHeaderCell: {
    fontSize: 6.5,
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
    paddingVertical: 3.5,
    paddingHorizontal: 6,
  },
  orgTableCell: {
    fontSize: 7.5,
    color: theme.colors.textBody,
  },

  // Resumo Estratégico (Famílias e Chamados na Página 3)
  strategicCard: {
    backgroundColor: theme.colors.background,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
    borderRadius: 4,
    padding: 6,
    marginBottom: 7,
  },
  strategicTitle: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  strategicText: {
    fontSize: 7,
    color: theme.colors.textBody,
    lineHeight: 1.3,
  },
  strategicSub: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  },

  // Integridade Cadastral e Qualidade (Página 3)
  cadastralBox: {
    backgroundColor: theme.colors.background,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 3,
    marginBottom: 8,
  },
  cadastralTitle: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 1.5,
  },
  cadastralText: {
    fontSize: 7,
    color: theme.colors.textBody,
    lineHeight: 1.3,
  },

  // Deliberações da Reunião (Página 3)
  deliberationsTable: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: theme.colors.textDark,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.textDark,
    marginBottom: 8,
  },
  deliberationRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderLight,
    height: 22,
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
    marginTop: 2,
    paddingTop: 6,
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
    <View style={styles.listBox} wrap={false}>
      <View style={[styles.listBoxHeader, { borderLeftColor: accentColor }]}>
        <Text style={styles.listBoxTitle}>{title}</Text>
        <Text style={styles.listBoxBadge}>{list.total} {list.total === 1 ? 'membro' : 'membros'}</Text>
      </View>
      <View style={styles.listTableHeader}>
        <Text style={[styles.listTableHeaderText, { width: '75%' }]}>Membro • Org.</Text>
        <Text style={[styles.listTableHeaderText, { width: '25%', textAlign: 'right' }]}>Presenças</Text>
      </View>

      {list.members.map((m) => (
        <View key={m.memberId} style={styles.listRow}>
          <View style={styles.listRowNameWrap}>
            <Text style={styles.listRowName}>
              {m.name}
              {m.organization ? (
                <Text style={styles.listRowOrgTag}> • {formatShortOrgTag(m.organization)}</Text>
              ) : null}
            </Text>
          </View>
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

  // Usa o critério alinhado à tela (absent4Plus) quando disponível, mantendo fallback retrocompatível
  const absentCardList = data.alerts.absent4Plus ?? data.alerts.noRecentParticipation;

  const hasMultipleLocations = Boolean(data.meetingBreakdown && data.meetingBreakdown.length > 1);
  const hasFamilies = Boolean(data.familySummary && data.familySummary.totalFamilies > 0);
  const hasCallings = Boolean(data.callingsSummary && data.callingsSummary.totalCallings > 0);

  return (
    <Document
      title={`Relatório Executivo - ${data.unitName} (${data.periodLabel})`}
      author="Contagem+"
      subject="Relatório Executivo de Reunião e Indicadores da Unidade"
      creator="Contagem+"
    >
      {/* ========================================================================= */}
      {/* PÁGINA 1 — PANORAMA GERAL E TENDÊNCIAS                                    */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Executivo • Panorama Geral"
          fixed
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
            <View style={styles.retentionCard} wrap={false}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.retentionLabel}>
                  Retenção de membros novos ({data.retention.periodLabel})
                </Text>
                <Text style={styles.retentionSubtext}>
                  {data.retention.totalBaptized > 0
                    ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado permanece ativo' : 'membros batizados permanecem ativos'}`
                    : `Nenhum membro batizado no período (${data.retention.periodLabel}).`}
                </Text>
              </View>
              <View style={styles.retentionRight}>
                <Text style={styles.retentionRate}>
                  {data.retention.totalBaptized > 0 ? `${data.retention.retentionRate}%` : '—'}
                </Text>
                <Text style={styles.retentionRatio}>
                  {data.retention.activeCount} / {data.retention.totalBaptized} ativos
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Evolução da Participação com Gráfico SVG */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Evolução da participação</Text>
            <Text style={styles.sectionSubtitle}>Frequência semanal na reunião sacramental</Text>
          </View>
          <PdfEvolutionChart data={data.evolution} compact={true} />
        </View>

        {/* Locais de Reunião (quando há Grupos Vinculados) */}
        {hasMultipleLocations && (
          <View style={styles.section} wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Locais de reunião</Text>
              <Text style={styles.sectionSubtitle}>Média isolada por local (total geral consolidado acima)</Text>
            </View>
            <View style={styles.locationsRow}>
              {data.meetingBreakdown!.slice(0, 4).map((loc) => (
                <View key={loc.name} style={styles.locationChip}>
                  <Text style={styles.locationName}>{loc.name}</Text>
                  <Text style={styles.locationMeta}>
                    Média: {loc.average} • {loc.sessionsCount} {loc.sessionsCount === 1 ? 'reunião' : 'reuniões'}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Distribuição de Constância */}
        <View style={styles.section} wrap={false}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Distribuição de constância</Text>
            <Text style={styles.sectionSubtitle}>Base de {data.summary.totalMembers} membros analisados</Text>
          </View>

          <PdfSegmentedBar
            segments={[
              { label: 'Alta', count: data.constancy.high.count, color: theme.colors.success },
              { label: 'Variável', count: data.constancy.variable.count, color: theme.colors.primary },
              { label: 'Baixa', count: data.constancy.low.count, color: theme.colors.warning },
              { label: 'Sem part.', count: data.constancy.noRecentParticipation.count, color: theme.colors.error },
            ]}
          />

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
          fixed
        />

        {/* Resumo de Sinais alinhado com a tela */}
        <View style={styles.summaryStrip} wrap={false}>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Redução recente</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.warningText }]}>
              {data.alerts.dropRecent.total}
            </Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Ausentes 4+ dom.</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.error }]}>
              {absentCardList.total}
            </Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryPillLabel}>Baixa constância</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.warningText }]}>
              {data.alerts.lowParticipation.total}
            </Text>
          </View>
          <View style={[styles.summaryPill, styles.summaryPillLast]}>
            <Text style={styles.summaryPillLabel}>Retornos recentes</Text>
            <Text style={[styles.summaryPillValue, { color: theme.colors.success }]}>
              {data.alerts.returnedRecent.total}
            </Text>
          </View>
        </View>

        {/* Alerta de Retenção + Sacerdócio Aarônico */}
        {(data.retention || (data.aaronicPriesthood && data.aaronicPriesthood.totalMen > 0)) && (
          <View style={styles.newMembersAlertBox} wrap={false}>
            <View style={styles.newMembersAlertHeader}>
              <Text style={styles.newMembersAlertTitle}>Acompanhamento de novos membros e Sacerdócio Aarônico</Text>
              {data.retention && (
                <Text style={[styles.newMembersAlertBadge, { color: data.retention.inactiveCount > 0 ? theme.colors.warningText : theme.colors.success }]}>
                  {data.retention.inactiveCount} {data.retention.inactiveCount === 1 ? 'inativo' : 'inativos'}
                </Text>
              )}
            </View>
            {data.retention && (
              <Text style={styles.newMembersAlertText}>
                {data.retention.inactiveCount > 0
                  ? `${data.retention.inactiveCount} de ${data.retention.totalBaptized} batizados (${data.retention.periodLabel}) sem presença recente (${data.retention.criteriaDescription}).`
                  : (data.retention.totalBaptized > 0
                      ? `Todos os ${data.retention.totalBaptized} membros novos (${data.retention.periodLabel}) mantêm frequência regular.`
                      : `Nenhum membro novo batizado no período (${data.retention.periodLabel}).`)}
              </Text>
            )}
            {data.retention?.inactiveMembers && data.retention.inactiveMembers.length > 0 && (
              <Text style={styles.newMembersSubLine}>
                Prioridade de contato: {data.retention.inactiveMembers.map(m => `${m.name} (${formatShortOrgTag(m.organization)})`).join(', ')}
                {data.retention.inactiveCount > data.retention.inactiveMembers.length ? ` (+${data.retention.inactiveCount - data.retention.inactiveMembers.length})` : ''}
              </Text>
            )}
            {data.aaronicPriesthood && data.aaronicPriesthood.totalMen > 0 && (
              <Text style={styles.newMembersSubLine}>
                Sacerdócio Aarônico (homens): {data.aaronicPriesthood.withPriesthoodCount}/{data.aaronicPriesthood.totalMen} ordenados ({data.aaronicPriesthood.percentage}%)
                {data.aaronicPriesthood.withoutPriesthoodCount > 0
                  ? ` — Aguardando (${data.aaronicPriesthood.withoutPriesthoodCount}): ${data.aaronicPriesthood.awaitingList.slice(0, 4).map(m => m.name).join(', ')}${data.aaronicPriesthood.withoutPriesthoodCount > 4 ? '...' : ''}`
                  : ' — Todos os homens elegíveis já foram ordenados.'}
              </Text>
            )}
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
              title="Ausentes há 4+ domingos"
              list={absentCardList}
              accentColor={theme.colors.error}
            />
            <ExecutiveListCard
              title="Baixa constância no período"
              list={data.alerts.lowParticipation}
              accentColor={theme.colors.warning}
            />
          </View>
        </View>

        <Text style={styles.overlapNote}>
          * Critérios independentes de acompanhamento. Casos de ausência prolongada, redução e retorno devem ser distribuídos entre as organizações no conselho.
        </Text>

        <PdfFooter title="Relatório Executivo • Contagem+" />
      </Page>

      {/* ========================================================================= */}
      {/* PÁGINA 3 — ORGANIZAÇÕES, FAMÍLIAS, CHAMADOS, DELIBERAÇÕES E ASSINATURA    */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Executivo • Organizações e Deliberações"
          fixed
        />

        {/* Tabela Booktabs de Organizações */}
        <View style={styles.section} wrap={false}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Organizações da unidade</Text>
            <Text style={styles.sectionSubtitle}>Resumo de participação e consistência</Text>
          </View>

          <View style={styles.orgTable}>
            <View style={styles.orgTableHeader}>
              <Text style={[styles.orgTableHeaderCell, { width: '36%' }]}>Organização</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '12%', textAlign: 'right' }]}>Membros</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '14%', textAlign: 'right' }]}>Média</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '24%', textAlign: 'center' }]}>Part. Média</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '14%', textAlign: 'center' }]}>Status</Text>
            </View>

            {data.organizations.map((org, index) => {
              const displayName = normalizeOrgDisplayName(org.organizationName);
              const isSemOrg = displayName === 'Sem organização identificada' || org.averageAttendance === -1;
              const avgText = isSemOrg ? '—' : (org.averageAttendance > 0 ? org.averageAttendance.toFixed(1) : '0');
              const pct = isSemOrg || org.participationRate == null ? null : Math.round(org.participationRate * 100);
              const avgPartText = pct === null ? '—' : `${pct}%`;

              let statusText = "Regular";
              let statusColor = theme.colors.success;

              if (!isSemOrg && org.totalMembers > 0 && org.averageAttendance > org.totalMembers) {
                statusText = "Revisar";
                statusColor = theme.colors.warningText;
              } else if (isSemOrg) {
                statusText = org.totalMembers > 0 ? "Pendente" : "OK";
                statusColor = org.totalMembers > 0 ? theme.colors.warningText : theme.colors.textMuted;
              }

              const isZebra = index % 2 === 1;

              return (
                <View
                  key={org.organizationName}
                  style={[styles.orgTableRow, isZebra ? { backgroundColor: '#FAFAFA' } : undefined]}
                >
                  <Text style={[styles.orgTableCell, { width: '36%', fontFamily: isSemOrg ? 'Helvetica' : 'Helvetica-Bold' }]}>
                    {displayName}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '12%', textAlign: 'right' }]}>
                    {org.totalMembers}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '14%', textAlign: 'right' }]}>
                    {avgText}
                  </Text>
                  <View style={{ width: '24%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 6 }}>
                    <View style={{ flex: 1 }}>
                      {pct !== null ? <PdfMiniProgressBar percentage={pct} /> : null}
                    </View>
                    <Text style={[styles.orgTableCell, { width: 26, textAlign: 'right' }]}>
                      {avgPartText}
                    </Text>
                  </View>
                  <Text style={[styles.orgTableCell, { width: '14%', textAlign: 'center', fontFamily: 'Helvetica-Bold', color: statusColor, fontSize: 7 }]}>
                    {statusText}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Bloco Estratégico: Grupos Familiares e Chamados da Unidade */}
        {(hasFamilies || hasCallings) && (
          <View style={styles.twoColumns} wrap={false}>
            {hasFamilies && (
              <View style={[hasCallings ? styles.column : { width: '100%' }]}>
                <View style={[styles.strategicCard, { borderLeftColor: theme.colors.primary }]}>
                  <Text style={styles.strategicTitle}>Grupos Familiares ({data.familySummary!.totalFamilies} famílias)</Text>
                  <Text style={styles.strategicText}>
                    Plenas: {data.familySummary!.fullCount} ({data.familySummary!.fullPercentage}%) • Parciais: {data.familySummary!.partialCount} • Ausentes: {data.familySummary!.absentCount}
                  </Text>
                  {data.familySummary!.families.filter(f => f.status !== 'full').length > 0 && (
                    <Text style={styles.strategicSub}>
                      Acompanhar: {data.familySummary!.families.filter(f => f.status !== 'full').slice(0, 3).map(f => f.name).join(', ')}
                      {data.familySummary!.families.filter(f => f.status !== 'full').length > 3 ? '...' : ''}
                    </Text>
                  )}
                </View>
              </View>
            )}

            {hasCallings && (
              <View style={[hasFamilies ? styles.column : { width: '100%' }]}>
                <View style={[styles.strategicCard, { borderLeftColor: theme.colors.info }]}>
                  <Text style={styles.strategicTitle}>Chamados da Unidade ({data.callingsSummary!.occupancyRate}% ocupação)</Text>
                  <Text style={styles.strategicText}>
                    Ocupados: {data.callingsSummary!.occupiedCallings}/{data.callingsSummary!.totalCallings} • Vagas: {data.callingsSummary!.vacantCallings} • Múltiplos: {data.callingsSummary!.membersWithMultipleCallingsCount}
                  </Text>
                  <Text style={styles.strategicSub}>
                    Presentes sem chamado designado: {data.callingsSummary!.presentWithoutCallingCount} membro(s)
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Integridade Cadastral e Qualidade dos Registros */}
        <View style={[styles.cadastralBox, { borderLeftColor: semOrg.totalMembers > 0 || (data.qualityStats?.notRecorded ?? 0) > 0 ? theme.colors.warning : theme.colors.success }]} wrap={false}>
          <Text style={styles.cadastralTitle}>Integridade cadastral e qualidade dos registros</Text>
          <Text style={styles.cadastralText}>
            {semOrg.totalMembers > 0
              ? `${semOrg.totalMembers} ${semOrg.totalMembers === 1 ? 'membro sem organização identificada' : 'membros sem organização identificada'}. `
              : 'Organizações cadastrais 100% atribuídas. '}
            {data.qualityStats
              ? `Domingos no período: ${data.qualityStats.completed} registradas, ${data.qualityStats.noMeeting} sem reunião, ${data.qualityStats.notRecorded} pendentes${data.qualityStats.avgManualDiff && data.qualityStats.avgManualDiff > 0 ? ` (dif. manual média: ${data.qualityStats.avgManualDiff.toFixed(1)})` : ''}.`
              : ''}
          </Text>
        </View>

        {/* Deliberações da Reunião com Pauta Pautada */}
        <View style={styles.section} wrap={false}>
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

            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={styles.deliberationRow}>
                <View style={styles.deliberationColAction} />
                <View style={styles.deliberationColResponsible} />
                <View style={styles.deliberationColDeadline} />
              </View>
            ))}
          </View>
        </View>

        {/* Encerramento Formal e Campo de Assinatura */}
        <View style={styles.signatureArea} wrap={false}>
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

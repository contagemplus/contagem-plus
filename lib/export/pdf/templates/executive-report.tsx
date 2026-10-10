import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { ExecutiveReportData, ExecutiveLimitedList, MemberParticipationData, OrganizationSummaryData } from '../../reports/types';
import { theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfMetricCard } from '../components/PdfMetricCard';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 46,
    paddingHorizontal: 36,
    backgroundColor: theme.colors.surface,
    fontFamily: 'Helvetica',
  },
  docIdentifier: {
    marginTop: -16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 4,
  },
  docIdentifierText: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 8,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },

  // Constancy Grid (Page 1)
  constancyGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  constancyCard: {
    width: '23.5%',
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 3,
  },
  constancyLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  constancyValue: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  constancySub: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  unclassifiedNote: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },

  // Retention Compact Card (Page 1)
  retentionCompactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
    marginTop: 6,
  },
  retentionCompactLabel: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  retentionCompactSubtext: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  retentionCompactRight: {
    alignItems: 'flex-end',
  },
  retentionCompactRate: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
  },
  retentionCompactRatio: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginTop: 1,
  },

  // Summary Strip (Page 2)
  summaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  summaryPill: {
    flex: 1,
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: theme.colors.border,
    paddingHorizontal: 4,
  },
  summaryPillLast: {
    borderRightWidth: 0,
  },
  summaryPillLabel: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  summaryPillValue: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
  },

  // New Members Alert Box (Page 2)
  newMembersAlertBox: {
    backgroundColor: theme.colors.background,
    padding: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.warning,
    marginBottom: 10,
  },
  newMembersAlertHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  newMembersAlertTitle: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  newMembersAlertBadge: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
  },
  newMembersAlertBody: {
    flexDirection: 'column',
  },
  newMembersAlertText: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    lineHeight: 1.3,
  },

  // Two columns layout (Page 2)
  twoColumns: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  column: {
    width: '49%',
  },

  // Executive List Box (Page 2)
  listBox: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 6,
    marginBottom: 10,
    overflow: 'hidden',
  },
  listBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    borderLeftWidth: 3,
  },
  listBoxTitle: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  listBoxBadge: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
  },
  listTableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.border,
  },
  listTableHeaderText: {
    fontSize: 7,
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
    borderBottomColor: '#F1F5F9',
  },
  listRowName: {
    fontSize: 8,
    color: theme.colors.textDark,
    flex: 1,
    paddingRight: 6,
  },
  listRowPresences: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
  },
  listEmpty: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    textAlign: 'center',
  },
  listEmptyText: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
  },
  listOverflow: {
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    backgroundColor: '#FAF5FF',
    borderTopWidth: 0.5,
    borderTopColor: theme.colors.border,
  },
  listOverflowText: {
    fontSize: 7.5,
    color: '#6B21A8',
    fontFamily: 'Helvetica-Bold',
  },

  // Organizations Table (Page 3)
  orgTable: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 10,
  },
  orgTableHeader: {
    flexDirection: 'row',
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1.5,
    borderBottomColor: theme.colors.border,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  orgTableHeaderCell: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  orgTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.border,
    paddingVertical: 4.5,
    paddingHorizontal: 8,
  },
  orgTableCell: {
    fontSize: 8,
    color: theme.colors.textDark,
  },

  // Status badges
  badgeOk: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.success,
  },
  badgeWarning: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.warning,
  },
  badgeMuted: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
  },

  // Cadastral Integrity Box (Page 3)
  cadastralBox: {
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 3,
    marginBottom: 14,
  },
  cadastralTitle: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  cadastralText: {
    fontSize: 8,
    color: theme.colors.textMuted,
  },

  // Deliberations Table (Page 3)
  deliberationsHelper: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    marginBottom: 6,
  },
  deliberationsTable: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 6,
    overflow: 'hidden',
  },
  deliberationRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    height: 40,
  },
  deliberationRowLast: {
    borderBottomWidth: 0,
  },
  deliberationColAction: {
    width: '54%',
    borderRightWidth: 0.5,
    borderRightColor: theme.colors.border,
    padding: 4,
  },
  deliberationColResponsible: {
    width: '26%',
    borderRightWidth: 0.5,
    borderRightColor: theme.colors.border,
    padding: 4,
  },
  deliberationColDeadline: {
    width: '20%',
    padding: 4,
  },
  overlapNote: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    marginTop: 6,
  },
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
          <Text style={styles.listEmptyText}>Nenhum caso identificado.</Text>
        </View>
      )}

      {list.remaining > 0 && (
        <View style={styles.listOverflow}>
          <Text style={styles.listOverflowText}>+{list.remaining} outros no Relatório Analítico/Excel</Text>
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
  // Page 1 data preparations
  const avgDiffText = data.summary.averageDifference !== null
    ? `${data.summary.averageDifference > 0 ? '+' : ''}${data.summary.averageDifference}% vs. período anterior`
    : "Sem período anterior comparável";

  const peakSubtext = data.summary.peakDate 
    ? `pessoas • em ${data.summary.peakDate}` 
    : "pessoas • pico no período";

  // Page 3 data preparations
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
      {/* PÁGINA 1 — PANORAMA GERAL                                                 */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
        />
        <View style={styles.docIdentifier}>
          <Text style={styles.docIdentifierText}>RELATÓRIO EXECUTIVO DE REUNIÃO</Text>
          <Text style={{ fontSize: 8, color: theme.colors.textMuted }}>Página 1 • Panorama Geral</Text>
        </View>

        {/* Indicadores Principais */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Indicadores principais</Text>
          <View style={styles.cardRow}>
            <PdfMetricCard 
              label="Média por reunião" 
              value={data.summary.averageAttendance} 
              subtext={avgDiffText} 
            />
            <PdfMetricCard 
              label="ALCANÇADOS" 
              value={data.summary.uniqueParticipants} 
              subtext={`de ${data.summary.totalMembers} membros analisados`} 
            />
            <PdfMetricCard 
              label="Maior participação" 
              value={data.summary.peakAttendance} 
              subtext={peakSubtext} 
            />
            <PdfMetricCard 
              label="Reuniões analisadas" 
              value={data.summary.completedMeetings} 
              subtext="Reuniões realizadas" 
              isLast 
            />
          </View>

          {/* Indicador compacto de retenção de membros novos */}
          {data.retention && (
            <View style={styles.retentionCompactCard}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.retentionCompactLabel}>Retenção de membros novos</Text>
                <Text style={styles.retentionCompactSubtext}>
                  {data.retention.totalBaptized > 0
                    ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado permanece ativo' : 'membros batizados permanecem ativos'}`
                    : 'Nenhum membro batizado nos últimos 12 meses'}
                </Text>
              </View>
              <View style={styles.retentionCompactRight}>
                <Text style={styles.retentionCompactRate}>{data.retention.retentionRate}%</Text>
                <Text style={styles.retentionCompactRatio}>
                  {data.retention.activeCount} / {data.retention.totalBaptized} ativos
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Evolução da Participação */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Evolução da participação</Text>
          <PdfEvolutionChart data={data.evolution} compact={true} />
        </View>

        {/* Distribuição de Constância */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Distribuição de constância</Text>
          <View style={styles.constancyGrid}>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.success }]}>
              <Text style={styles.constancyLabel}>Alta constância</Text>
              <Text style={styles.constancyValue}>{data.constancy.high.count}</Text>
              <Text style={styles.constancySub}>{Math.round(data.constancy.high.percentage)}% dos classificados</Text>
            </View>
            <View style={[styles.constancyCard, { borderLeftColor: theme.colors.primary }]}>
              <Text style={styles.constancyLabel}>Constância variável</Text>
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

        <PdfFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>

      {/* ========================================================================= */}
      {/* PÁGINA 2 — ACOMPANHAMENTO ATUAL                                           */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
        />
        <View style={styles.docIdentifier}>
          <Text style={styles.docIdentifierText}>RELATÓRIO EXECUTIVO DE REUNIÃO</Text>
          <Text style={{ fontSize: 8, color: theme.colors.textMuted }}>Página 2 • Acompanhamento Atual</Text>
        </View>

        {/* Resumo dos Sinais */}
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

        {/* Pequeno bloco: Membros novos que precisam acompanhamento */}
        {data.retention && (
          <View style={styles.newMembersAlertBox}>
            <View style={styles.newMembersAlertHeader}>
              <Text style={styles.newMembersAlertTitle}>Membros novos que precisam acompanhamento</Text>
              <Text style={[styles.newMembersAlertBadge, { color: data.retention.inactiveCount > 0 ? theme.colors.warning : theme.colors.success }]}>
                {data.retention.inactiveCount} {data.retention.inactiveCount === 1 ? 'membro' : 'membros'}
              </Text>
            </View>
            <View style={styles.newMembersAlertBody}>
              <Text style={styles.newMembersAlertText}>
                {data.retention.inactiveCount > 0
                  ? `${data.retention.inactiveCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado sem presença registrada' : 'membros batizados sem presença registrada'} nas reuniões recentes (${data.retention.criteriaDescription}).`
                  : (data.retention.totalBaptized > 0
                      ? `Todos os ${data.retention.totalBaptized} membros novos batizados nos últimos 12 meses atenderam ao critério de frequência ativa.`
                      : 'Nenhum membro novo batizado nos últimos 12 meses nesta unidade.')}
              </Text>
            </View>
          </View>
        )}

        {/* Duas Colunas de Listas Nominais */}
        <View style={styles.twoColumns}>
          {/* Coluna Esquerda */}
          <View style={styles.column}>
            <ExecutiveListCard 
              title="Redução recente" 
              list={data.alerts.dropRecent} 
              accentColor={theme.colors.warning} 
            />
            <ExecutiveListCard 
              title="Retornos recentes" 
              list={data.alerts.returnedRecent} 
              accentColor={theme.colors.success} 
            />
          </View>

          {/* Coluna Direita */}
          <View style={styles.column}>
            <ExecutiveListCard 
              title="Baixa constância" 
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
          Um mesmo membro pode aparecer em mais de um sinal de acompanhamento, pois os critérios são independentes.
        </Text>

        <PdfFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>

      {/* ========================================================================= */}
      {/* PÁGINA 3 — ORGANIZAÇÕES E DELIBERAÇÕES                                   */}
      {/* ========================================================================= */}
      <Page size="A4" style={styles.page}>
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
        />
        <View style={styles.docIdentifier}>
          <Text style={styles.docIdentifierText}>RELATÓRIO EXECUTIVO DE REUNIÃO</Text>
          <Text style={{ fontSize: 8, color: theme.colors.textMuted }}>Página 3 • Organizações e Deliberações</Text>
        </View>

        {/* Tabela de Organizações */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Organizações da unidade</Text>
          <View style={styles.orgTable}>
            <View style={styles.orgTableHeader}>
              <Text style={[styles.orgTableHeaderCell, { width: '40%' }]}>Organização</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'center' }]}>Membros</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'center' }]}>Média/reunião</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'center' }]}>Part. média</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '15%', textAlign: 'center' }]}>Status</Text>
            </View>

            {data.organizations.map((org, index) => {
              const isSemOrg = org.organizationName === 'Sem organização identificada' || org.averageAttendance === -1;
              const avgText = isSemOrg ? '—' : (org.averageAttendance > 0 ? org.averageAttendance.toFixed(1) : '0');
              const avgPartText = isSemOrg || org.participationRate == null
                ? '—'
                : `${Math.round(org.participationRate * 100)}%`;

              let statusNode = <Text style={styles.badgeOk}>OK</Text>;
              if (isSemOrg) {
                if (org.totalMembers > 0) {
                  statusNode = <Text style={styles.badgeWarning}>Revisar cadastro</Text>;
                } else {
                  statusNode = <Text style={styles.badgeMuted}>Nenhuma pendência</Text>;
                }
              }

              const isLast = index === data.organizations.length - 1;

              return (
                <View 
                  key={org.organizationName} 
                  style={[styles.orgTableRow, isLast ? { borderBottomWidth: 0 } : undefined]}
                >
                  <Text style={[styles.orgTableCell, { width: '40%', fontFamily: isSemOrg ? 'Helvetica' : 'Helvetica-Bold' }]}>
                    {org.organizationName}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '15%', textAlign: 'center' }]}>
                    {org.totalMembers}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '15%', textAlign: 'center' }]}>
                    {avgText}
                  </Text>
                  <Text style={[styles.orgTableCell, { width: '15%', textAlign: 'center' }]}>
                    {avgPartText}
                  </Text>
                  <View style={{ width: '15%', alignItems: 'center' }}>
                    {statusNode}
                  </View>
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
              ? `${semOrg.totalMembers} ${semOrg.totalMembers === 1 ? 'membro está' : 'membros estão'} sem organização identificada. Recomenda-se revisar o cadastro.`
              : 'Nenhuma pendência de organização identificada.'}
          </Text>
        </View>

        {/* Deliberações da Reunião */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Deliberações da reunião</Text>
          <Text style={styles.deliberationsHelper}>
            Espaço para anotações manuais de ações acordadas, responsáveis e prazos durante a reunião de conselho ou liderança.
          </Text>
          <View style={styles.deliberationsTable}>
            <View style={styles.orgTableHeader}>
              <Text style={[styles.orgTableHeaderCell, { width: '54%' }]}>Ação / Próximo passo</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '26%' }]}>Responsável</Text>
              <Text style={[styles.orgTableHeaderCell, { width: '20%' }]}>Prazo</Text>
            </View>

            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <View 
                key={idx} 
                style={[styles.deliberationRow, idx === 5 ? styles.deliberationRowLast : undefined]}
              >
                <View style={styles.deliberationColAction} />
                <View style={styles.deliberationColResponsible} />
                <View style={styles.deliberationColDeadline} />
              </View>
            ))}
          </View>
        </View>

        <PdfFooter title="Relatório Executivo de Reunião • Contagem+" />
      </Page>
    </Document>
  );
};

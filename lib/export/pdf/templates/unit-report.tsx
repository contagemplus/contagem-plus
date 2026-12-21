import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { UnitReportData } from '../../reports/types';
import { globalStyles, theme, normalizeOrgDisplayName } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfStatStrip } from '../components/PdfMetricCard';
import { PdfTable, ColumnDef } from '../components/PdfTable';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';
import { PdfMiniProgressBar, PdfSegmentedBar } from '../components/PdfProgressBar';

const styles = StyleSheet.create({
  alertText: {
    fontSize: 7.5,
    color: theme.colors.textBody,
    marginBottom: 4,
  },
  retentionPanoramaCard: {
    backgroundColor: theme.colors.primarySoft,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
    borderWidth: 0.75,
    borderColor: theme.colors.primaryBorder,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  retentionPanoramaLabel: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  retentionPanoramaSubtext: {
    fontSize: 7.5,
    color: theme.colors.textBody,
  },
  retentionPanoramaRight: {
    alignItems: 'flex-end',
  },
  retentionPanoramaRate: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
  },
  retentionPanoramaRatio: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  infoBox: {
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  infoLabel: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    width: 130,
  },
  infoValue: {
    fontSize: 7.5,
    color: theme.colors.textBody,
    flex: 1,
  },
  subSectionHeading: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 5,
    marginTop: 6,
  },
  emptyBox: {
    backgroundColor: theme.colors.background,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  noteText: {
    fontSize: 7,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    marginTop: 4,
  },
});

interface UnitReportPdfProps {
  data: UnitReportData;
  generationDate: string;
}

export const UnitReportPdf = ({ data, generationDate }: UnitReportPdfProps) => {
  const maxAttendance = data.maxAttendance ? data.maxAttendance.value : 0;
  const maxAttendanceDate = data.maxAttendance ? `em ${data.maxAttendance.date}` : '';
  const showPhones = Boolean(data.includeContactInfo);

  const classifiedMembers =
    data.constancyDistribution.high.count +
    data.constancyDistribution.medium.count +
    data.constancyDistribution.low.count +
    data.constancyDistribution.zero.count;
  const unclassifiedCount = Math.max(0, data.unclassifiedCount ?? (data.totalMembers - classifiedMembers));

  const avgDisplay =
    typeof data.averageAttendance === 'number'
      ? Number.isInteger(data.averageAttendance)
        ? data.averageAttendance
        : data.averageAttendance.toFixed(1)
      : data.averageAttendance;

  const avgSubtext =
    data.averageDifference !== undefined && data.averageDifference !== null
      ? `${data.averageDifference > 0 ? '+' : ''}${data.averageDifference}% vs. anterior`
      : 'Frequência média';

  const hasMultipleLocations = Boolean(data.meetingBreakdown && data.meetingBreakdown.length > 1);
  const familySummary = data.familySummary;
  const callingsSummary = data.callingsSummary;
  const aaronic = data.aaronicPriesthood;

  const attentionColumns: ColumnDef[] = [
    { key: 'name', header: 'Nome', width: showPhones ? '34%' : '44%' },
    {
      key: 'status',
      header: 'Status',
      width: showPhones ? '28%' : '36%',
      render: (row) => (
        <Text
          style={{
            fontSize: 8,
            fontFamily: 'Helvetica-Bold',
            color:
              row.category === 'zero' || row.attentionStatus === 'drop'
                ? theme.colors.error
                : theme.colors.warningText,
          }}
        >
          {row.context || 'Acompanhar'}
        </Text>
      ),
    },
    ...(showPhones ? [{ key: 'phone', header: 'Telefone', width: '18%' }] : []),
    {
      key: 'presence',
      header: 'Presenças',
      width: showPhones ? '20%' : '20%',
      align: 'center',
      render: (row) => (
        <Text style={{ fontSize: 8, color: theme.colors.textBody }}>
          {row.presentMeetings} de {row.eligibleMeetings}
        </Text>
      ),
    },
  ];

  return (
    <Document
      title={`Relatório Analítico - ${data.unitName} (${data.periodLabel})`}
      author="Contagem+"
      subject="Relatório Analítico Completo da Unidade"
      creator="Contagem+"
    >
      <Page size="A4" style={globalStyles.page} wrap>
        <PdfHeader
          unitName={data.unitName}
          periodLabel={data.periodLabel}
          generationDate={generationDate}
          reportType="Relatório Analítico Completo"
          fixed
        />

        {/* Resumo do período */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Resumo do período</Text>
            <Text style={globalStyles.sectionSubtitle}>{data.totalEligibleMeetings} reuniões concluídas</Text>
          </View>

          <PdfStatStrip
            items={[
              {
                label: 'Média por reunião',
                value: avgDisplay,
                subtext: avgSubtext,
                highlight: true,
              },
              {
                label: 'Distintos presentes',
                value: data.uniqueParticipants ?? '—',
                subtext: `de ${data.totalMembers} cadastrados`,
              },
              {
                label: 'Reuniões no período',
                value: data.totalEligibleMeetings,
                subtext: 'Concluídas',
              },
              {
                label: 'Maior participação',
                value: maxAttendance,
                subtext: maxAttendanceDate || 'Pico de presença',
              },
            ]}
          />

          {data.retention && (
            <View style={styles.retentionPanoramaCard} wrap={false}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.retentionPanoramaLabel}>
                  Retenção de membros novos ({data.retention.periodLabel})
                </Text>
                <Text style={styles.retentionPanoramaSubtext}>
                  {data.retention.totalBaptized > 0
                    ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado permanece ativo' : 'membros batizados permanecem ativos'}`
                    : `Nenhum membro batizado no período (${data.retention.periodLabel})`}
                </Text>
              </View>
              <View style={styles.retentionPanoramaRight}>
                <Text style={styles.retentionPanoramaRate}>
                  {data.retention.totalBaptized > 0 ? `${data.retention.retentionRate}%` : '—'}
                </Text>
                <Text style={styles.retentionPanoramaRatio}>
                  {data.retention.activeCount} / {data.retention.totalBaptized} ativos
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Locais de reunião (Sede + Grupos Vinculados) */}
        {hasMultipleLocations && (
          <View style={globalStyles.section} wrap={false}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Locais de reunião</Text>
              <Text style={globalStyles.sectionSubtitle}>Quebra entre reunião principal e grupos vinculados</Text>
            </View>
            <PdfTable
              fixedHeader
              columns={[
                { key: 'name', header: 'Local de reunião', width: '46%' },
                { key: 'sessionsCount', header: 'Reuniões', width: '18%', align: 'right' },
                { key: 'average', header: 'Média', width: '18%', align: 'right' },
                { key: 'peak', header: 'Únicos no período', width: '18%', align: 'right' },
              ]}
              data={data.meetingBreakdown!}
            />
          </View>
        )}

        {/* Evolução da participação */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Evolução da participação</Text>
            <Text style={globalStyles.sectionSubtitle}>Frequência consolidada por domingo</Text>
          </View>
          <PdfEvolutionChart data={data.evolutionChart} />
        </View>

        {/* Distribuição de constância (unificada em barra segmentada + tabela única) */}
        <View style={globalStyles.section} wrap={false}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Distribuição de constância</Text>
            <Text style={globalStyles.sectionSubtitle}>Base de {classifiedMembers} membros classificados</Text>
          </View>

          <PdfSegmentedBar
            segments={[
              { label: 'Alta', count: data.constancyDistribution.high.count, color: theme.colors.success },
              { label: 'Variável', count: data.constancyDistribution.medium.count, color: theme.colors.primary },
              { label: 'Baixa', count: data.constancyDistribution.low.count, color: theme.colors.warning },
              { label: 'Sem part.', count: data.constancyDistribution.zero.count, color: theme.colors.error },
            ]}
          />

          <PdfTable
            fixedHeader
            columns={[
              { key: 'category', header: 'Categoria', width: '44%' },
              { key: 'count', header: 'Pessoas', width: '28%', align: 'right' },
              { key: 'percentage', header: 'Proporção', width: '28%', align: 'right' },
            ]}
            data={[
              {
                category: 'Alta constância (>= 75%)',
                count: data.constancyDistribution.high.count,
                percentage: `${data.constancyDistribution.high.percentage.toFixed(1)}%`,
              },
              {
                category: 'Constância variável (40% - 74%)',
                count: data.constancyDistribution.medium.count,
                percentage: `${data.constancyDistribution.medium.percentage.toFixed(1)}%`,
              },
              {
                category: 'Baixa constância (1% - 39%)',
                count: data.constancyDistribution.low.count,
                percentage: `${data.constancyDistribution.low.percentage.toFixed(1)}%`,
              },
              {
                category: 'Sem participação recente (0%)',
                count: data.constancyDistribution.zero.count,
                percentage: `${data.constancyDistribution.zero.percentage.toFixed(1)}%`,
              },
            ]}
          />
          {unclassifiedCount > 0 && (
            <Text style={styles.noteText}>
              {unclassifiedCount} {unclassifiedCount === 1 ? 'membro sem histórico suficiente' : 'membros sem histórico suficiente'} para classificação neste período.
            </Text>
          )}
        </View>

        {/* Participação por organização */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Participação por organização</Text>
            <Text style={globalStyles.sectionSubtitle}>Média por reunião vs. cadastro atual</Text>
          </View>
          <PdfTable
            fixedHeader
            columns={[
              { key: 'organizationName', header: 'Organização', width: '34%' },
              { key: 'totalMembers', header: 'Membros', width: '12%', align: 'right' },
              { key: 'averageAttendance', header: 'Média', width: '12%', align: 'right' },
              {
                key: 'averagePercentage',
                header: 'Partic. média',
                width: '26%',
                align: 'center',
                render: (row) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}>
                    <View style={{ flex: 1 }}>
                      {row.pctNumber !== null ? <PdfMiniProgressBar percentage={row.pctNumber} /> : null}
                    </View>
                    <Text style={{ fontSize: 8, width: 26, textAlign: 'right', color: theme.colors.textDark }}>
                      {row.averagePercentage}
                    </Text>
                  </View>
                ),
              },
              { key: 'cadastralStatus', header: 'Status', width: '16%', align: 'center' },
            ]}
            data={data.organizations.map(org => {
              const displayName = normalizeOrgDisplayName(org.organizationName);
              if (displayName === 'Sem organização identificada') {
                return {
                  ...org,
                  organizationName: displayName,
                  averageAttendance: '—',
                  averagePercentage: '—',
                  pctNumber: null,
                  cadastralStatus: org.totalMembers > 0 ? 'Revisar cadastro' : 'OK',
                };
              }
              const isOverflow = typeof org.averageAttendance === 'number' && org.totalMembers > 0 && org.averageAttendance > org.totalMembers;
              const calcPct = org.totalMembers > 0 ? Math.min(100, Math.round(((org.averageAttendance as number) / org.totalMembers) * 100)) : 0;
              return {
                ...org,
                organizationName: displayName,
                averageAttendance: typeof org.averageAttendance === 'number' ? org.averageAttendance.toFixed(1) : org.averageAttendance,
                averagePercentage: org.totalMembers > 0 ? `${calcPct}%` : '0%',
                pctNumber: calcPct,
                cadastralStatus: isOverflow ? 'Revisar base' : 'OK',
              };
            })}
          />
        </View>

        {/* Membros novos + Sacerdócio Aarônico */}
        {data.retention && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Membros novos e retenção</Text>
              <Text style={globalStyles.sectionSubtitle}>{data.retention.periodLabel}</Text>
            </View>

            <View style={styles.infoBox} wrap={false}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Período analisado:</Text>
                <Text style={styles.infoValue}>
                  {data.retention.periodLabel || `${data.retention.startDate} a ${data.retention.endDate}`}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Critério de atividade:</Text>
                <Text style={styles.infoValue}>{data.retention.criteriaDescription}</Text>
              </View>
              <View style={[styles.infoRow, { marginBottom: 0 }]}>
                <Text style={styles.infoLabel}>Reuniões consideradas:</Text>
                <Text style={styles.infoValue}>
                  {data.retention.consideredMeetingsCount} reuniões sacramentais concluídas
                </Text>
              </View>
            </View>

            {data.retention.members.length === 0 ? (
              <View style={styles.emptyBox} wrap={false}>
                <Text style={styles.emptyText}>Nenhum membro batizado no período analisado.</Text>
              </View>
            ) : (
              <PdfTable
                fixedHeader
                columns={[
                  { key: 'name', header: 'Nome', width: '28%' },
                  { key: 'baptismDate', header: 'Batismo', width: '16%', align: 'center' },
                  { key: 'organization', header: 'Organização', width: '26%' },
                  {
                    key: 'status',
                    header: 'Status',
                    width: '14%',
                    align: 'center',
                    render: (row) => (
                      <Text
                        style={{
                          fontSize: 8,
                          fontFamily: 'Helvetica-Bold',
                          color: row.isActive ? theme.colors.success : theme.colors.error,
                        }}
                      >
                        {row.status}
                      </Text>
                    ),
                  },
                  {
                    key: 'lastPresenceDate',
                    header: 'Últ. presença',
                    width: '16%',
                    align: 'center',
                    render: (row) => (
                      <Text
                        style={{
                          fontSize: 8,
                          color: row.lastPresenceDate && row.lastPresenceDate !== '—' ? theme.colors.textDark : theme.colors.textMuted,
                        }}
                      >
                        {row.lastPresenceDate || '—'}
                      </Text>
                    ),
                  },
                ]}
                data={data.retention.members.map((m) => ({
                  ...m,
                  organization: normalizeOrgDisplayName(m.organization),
                }))}
              />
            )}

            {aaronic && aaronic.totalMen > 0 && (
              <View style={{ marginTop: 8 }}>
                <Text style={styles.subSectionHeading}>
                  Sacerdócio Aarônico em novos membros ({aaronic.withPriesthoodCount}/{aaronic.totalMen} ordenados • {aaronic.percentage}%)
                </Text>
                {aaronic.awaitingList.length > 0 ? (
                  <PdfTable
                    fixedHeader
                    columns={[
                      { key: 'name', header: 'Aguardando ordenação', width: '46%' },
                      { key: 'organization', header: 'Organização', width: '34%' },
                      { key: 'baptismDate', header: 'Data do batismo', width: '20%', align: 'center' },
                    ]}
                    data={aaronic.awaitingList.map((m) => ({
                      ...m,
                      organization: normalizeOrgDisplayName(m.organization),
                    }))}
                  />
                ) : (
                  <View style={styles.emptyBox} wrap={false}>
                    <Text style={styles.emptyText}>Todos os homens recém-batizados deste período já receberam o Sacerdócio Aarônico.</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* Presença por Grupos Familiares */}
        {familySummary && familySummary.totalFamilies > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Presença por grupos familiares</Text>
              <Text style={globalStyles.sectionSubtitle}>{familySummary.totalFamilies} famílias cadastradas</Text>
            </View>

            <PdfStatStrip
              items={[
                { label: 'Total de famílias', value: familySummary.totalFamilies, subtext: 'Na unidade' },
                { label: 'Presença plena', value: familySummary.fullCount, subtext: `${familySummary.fullPercentage}% das famílias`, highlight: true },
                { label: 'Presença parcial', value: familySummary.partialCount, subtext: 'Com ausentes no lar' },
                { label: 'Ausentes no período', value: familySummary.absentCount, subtext: 'Prioridade de ministração' },
              ]}
            />

            {familySummary.families.filter(f => f.status !== 'full').length > 0 ? (
              <PdfTable
                fixedHeader
                columns={[
                  { key: 'name', header: 'Família', width: '28%' },
                  {
                    key: 'statusLabel',
                    header: 'Situação',
                    width: '16%',
                    align: 'center',
                    render: (row) => (
                      <Text
                        style={{
                          fontSize: 8,
                          fontFamily: 'Helvetica-Bold',
                          color: row.status === 'absent' ? theme.colors.error : theme.colors.warningText,
                        }}
                      >
                        {row.statusLabel}
                      </Text>
                    ),
                  },
                  { key: 'ratio', header: 'Presentes', width: '16%', align: 'center' },
                  { key: 'absentText', header: 'Integrantes sem presença no período', width: '40%' },
                ]}
                data={familySummary.families
                  .filter(f => f.status !== 'full')
                  .map(f => ({
                    ...f,
                    statusLabel: f.status === 'absent' ? 'Ausente' : 'Parcial',
                    ratio: `${f.presentMembers}/${f.totalMembers} (${f.attendancePercentage}%)`,
                    absentText: f.absentNames.length > 0 ? f.absentNames.join(', ') : '—',
                  }))}
              />
            ) : (
              <View style={styles.emptyBox} wrap={false}>
                <Text style={styles.emptyText}>Todas as famílias cadastradas registraram presença plena no período.</Text>
              </View>
            )}
          </View>
        )}

        {/* Chamados da Unidade */}
        {callingsSummary && callingsSummary.totalCallings > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Chamados da unidade</Text>
              <Text style={globalStyles.sectionSubtitle}>Ocupação e disponibilidade para liderança</Text>
            </View>

            <PdfStatStrip
              items={[
                { label: 'Chamados cadastrados', value: callingsSummary.totalCallings, subtext: `${callingsSummary.occupancyRate}% ocupação` },
                { label: 'Ocupados', value: callingsSummary.occupiedCallings, subtext: `${callingsSummary.membersWithCallingCount} membros`, highlight: true },
                { label: 'Em aberto (vagas)', value: callingsSummary.vacantCallings, subtext: `${callingsSummary.membersWithMultipleCallingsCount} c/ múltiplos` },
                { label: 'Presentes sem chamado', value: callingsSummary.presentWithoutCallingCount, subtext: 'Ativos disponíveis' },
              ]}
            />

            {callingsSummary.presentWithoutCalling.length > 0 && (
              <View style={{ marginBottom: 6 }}>
                <Text style={styles.subSectionHeading}>Membros presentes sem chamado designado (ordenado por frequência)</Text>
                <PdfTable
                  fixedHeader
                  columns={[
                    { key: 'name', header: 'Nome', width: showPhones ? '38%' : '48%' },
                    { key: 'organization', header: 'Organização', width: showPhones ? '28%' : '32%' },
                    ...(showPhones ? [{ key: 'phone', header: 'Telefone', width: '16%' }] : []),
                    { key: 'freq', header: 'Presenças', width: showPhones ? '18%' : '20%', align: 'center' },
                  ]}
                  data={callingsSummary.presentWithoutCalling.slice(0, 20).map(m => ({
                    name: m.name,
                    organization: normalizeOrgDisplayName(m.organization),
                    phone: m.phone || '—',
                    freq: `${m.presentCount} de ${m.eligibleCount}`,
                  }))}
                />
                {callingsSummary.presentWithoutCalling.length > 20 && (
                  <Text style={styles.noteText}>
                    Exibindo os 20 membros mais frequentes de {callingsSummary.presentWithoutCalling.length}. A lista integral encontra-se na planilha Excel.
                  </Text>
                )}
              </View>
            )}
          </View>
        )}

        {/* Qualidade dos registros */}
        {data.qualityStats && (
          <View style={globalStyles.section} wrap={false}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Qualidade dos registros</Text>
              <Text style={globalStyles.sectionSubtitle}>Consistência do lançamento dominical</Text>
            </View>
            <PdfStatStrip
              items={[
                { label: 'Reuniões registradas', value: data.qualityStats.completed, subtext: 'Concluídas no período', highlight: true },
                { label: 'Sem reunião', value: data.qualityStats.noMeeting, subtext: 'Conferência / outro' },
                { label: 'Não registradas', value: data.qualityStats.notRecorded, subtext: 'Domingos em aberto' },
                {
                  label: 'Dif. contagem manual',
                  value: data.qualityStats.avgManualDiff !== null ? data.qualityStats.avgManualDiff.toFixed(1) : '—',
                  subtext: 'Desvio médio nominal',
                },
              ]}
            />
          </View>
        )}

        {/* Retornos recentes */}
        {data.returnedMembers && data.returnedMembers.length > 0 && (
          <View style={globalStyles.section}>
            <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
              <Text style={globalStyles.sectionTitle}>Retornos recentes à reunião</Text>
              <Text style={globalStyles.sectionSubtitle}>{data.returnedMembers.length} membro(s) para acolhimento</Text>
            </View>
            <PdfTable
              fixedHeader
              columns={[
                { key: 'name', header: 'Nome', width: showPhones ? '38%' : '48%' },
                { key: 'organization', header: 'Organização', width: showPhones ? '28%' : '32%' },
                ...(showPhones ? [{ key: 'phone', header: 'Telefone', width: '16%' }] : []),
                { key: 'freq', header: 'Presenças', width: '20%', align: 'center' },
              ]}
              data={data.returnedMembers.map(m => ({
                name: m.name,
                organization: normalizeOrgDisplayName(m.organization),
                phone: m.phone || '—',
                freq: `${m.presentMeetings} de ${m.eligibleMeetings}`,
              }))}
            />
          </View>
        )}

        {/* Pontos de acompanhamento */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Pontos de acompanhamento</Text>
            <Text style={globalStyles.sectionSubtitle}>{data.attentionMembers.length} membro(s) identificados</Text>
          </View>
          <Text style={styles.alertText}>
            Membros ordenados por prioridade: redução recente primeiro, seguidos por sem participação e baixa constância.
          </Text>

          {data.attentionMembers.length === 0 ? (
            <View style={styles.emptyBox} wrap={false}>
              <Text style={styles.emptyText}>Nenhum membro identificado com redução recente, ausência ou baixa constância no período.</Text>
            </View>
          ) : (
            <View style={{ marginTop: 6 }}>
              {data.organizations.map((org, i) => {
                const needsAttentionMembers = data.attentionMembers.filter(m => m.organization === org.organizationName);
                if (needsAttentionMembers.length === 0) return null;

                return (
                  <View key={i} style={{ marginBottom: 10 }}>
                    <Text style={styles.subSectionHeading}>
                      {normalizeOrgDisplayName(org.organizationName)} ({needsAttentionMembers.length})
                    </Text>
                    <PdfTable
                      fixedHeader
                      columns={attentionColumns}
                      data={needsAttentionMembers}
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Destaques positivos */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Destaques positivos</Text>
            <Text style={globalStyles.sectionSubtitle}>{data.highlightMembers.length} membro(s) com alta constância</Text>
          </View>

          {data.highlightMembers.length === 0 ? (
            <View style={styles.emptyBox} wrap={false}>
              <Text style={styles.emptyText}>Nenhum membro classificado com alta constância no período.</Text>
            </View>
          ) : (
            <View style={{ marginTop: 6 }}>
              {data.organizations.map((org, i) => {
                const highlightMembers = data.highlightMembers.filter(m => m.organization === org.organizationName);
                if (highlightMembers.length === 0) return null;

                return (
                  <View key={i} style={{ marginBottom: 10 }}>
                    <Text style={styles.subSectionHeading}>
                      {normalizeOrgDisplayName(org.organizationName)} ({highlightMembers.length})
                    </Text>
                    <PdfTable
                      fixedHeader
                      columns={[
                        { key: 'name', header: 'Nome', width: '44%' },
                        {
                          key: 'status',
                          header: 'Status',
                          width: '36%',
                          render: (row) => (
                            <Text style={{ fontSize: 8, fontFamily: 'Helvetica-Bold', color: theme.colors.success }}>
                              {row.context}
                            </Text>
                          ),
                        },
                        {
                          key: 'presence',
                          header: 'Presenças',
                          width: '20%',
                          align: 'center',
                          render: (row) => (
                            <Text style={{ fontSize: 8, color: theme.colors.textBody }}>
                              {row.presentMeetings} de {row.eligibleMeetings}
                            </Text>
                          ),
                        },
                      ]}
                      data={highlightMembers}
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <PdfFooter title="Relatório Analítico • Contagem+" />
      </Page>
    </Document>
  );
};

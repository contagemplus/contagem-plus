import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { UnitReportData } from '../../reports/types';
import { globalStyles, theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfMetricCard } from '../components/PdfMetricCard';
import { PdfTable } from '../components/PdfTable';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';

const styles = StyleSheet.create({
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  alertCard: {
    backgroundColor: theme.colors.background,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    marginBottom: 8,
  },
  alertTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 4,
  },
  alertText: {
    fontSize: 9,
    color: theme.colors.textMuted,
  },
  warningCard: {
    borderLeftColor: theme.colors.warning,
  },
  errorCard: {
    borderLeftColor: theme.colors.error,
  },
  successCard: {
    borderLeftColor: theme.colors.success,
  },
  infoCard: {
    borderLeftColor: theme.colors.primary,
  },
  retentionPanoramaCard: {
    backgroundColor: theme.colors.background,
    padding: 10,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: theme.colors.border,
    borderRightColor: theme.colors.border,
    borderBottomColor: theme.colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: -8,
    marginBottom: 8,
  },
  retentionPanoramaLabel: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  retentionPanoramaSubtext: {
    fontSize: 9,
    color: theme.colors.textDark,
  },
  retentionPanoramaRight: {
    alignItems: 'flex-end',
  },
  retentionPanoramaRate: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
  },
  retentionPanoramaRatio: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  retentionInfoBox: {
    backgroundColor: theme.colors.background,
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 10,
  },
  retentionInfoRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  retentionInfoLabel: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    width: 150,
  },
  retentionInfoValue: {
    fontSize: 9,
    color: theme.colors.textMuted,
    flex: 1,
  }
});

interface UnitReportPdfProps {
  data: UnitReportData;
  generationDate: string;
}

export const UnitReportPdf = ({ data, generationDate }: UnitReportPdfProps) => {
  const maxAttendance = data.maxAttendance ? data.maxAttendance.value : 0;
  const maxAttendanceDate = data.maxAttendance ? `em ${data.maxAttendance.date}` : '';

  const classifiedMembers = data.constancyDistribution.high.count + data.constancyDistribution.medium.count + data.constancyDistribution.low.count + data.constancyDistribution.zero.count;
  const unclassifiedCount = data.totalMembers - classifiedMembers;
  return (
    <Document>
      <Page size="A4" style={globalStyles.page} wrap>
        
        <PdfHeader 
          unitName={data.unitName} 
          periodLabel={data.periodLabel} 
          generationDate={generationDate} 
          fixed
        />

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Resumo do período</Text>
          <View style={styles.cardRow}>
            <PdfMetricCard 
              label="Membros analisados" 
              value={`${data.totalMembers} pessoas`} 
              subtext="Total de membros elegíveis" 
            />
            <PdfMetricCard 
              label="Média" 
              value={`${data.averageAttendance} pessoas`} 
              subtext="Média por reunião" 
            />
            <PdfMetricCard 
              label="Reuniões" 
              value={`${data.totalEligibleMeetings} realizadas`} 
              subtext="No período analisado" 
            />
            <PdfMetricCard 
              label="Maior participação" 
              value={`${maxAttendance} pessoas`} 
              subtext={maxAttendanceDate}
              isLast 
            />
          </View>
          {data.retention && (
            <View style={styles.retentionPanoramaCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.retentionPanoramaLabel}>Retenção de membros novos</Text>
                <Text style={styles.retentionPanoramaSubtext}>
                  {data.retention.totalBaptized > 0
                    ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ${data.retention.totalBaptized === 1 ? 'membro batizado permanece ativo' : 'membros batizados permanecem ativos'}`
                    : 'Nenhum membro batizado nos últimos 12 meses'}
                </Text>
              </View>
              <View style={styles.retentionPanoramaRight}>
                <Text style={styles.retentionPanoramaRate}>
                  {data.retention.totalBaptized > 0 ? `${data.retention.retentionRate}%` : '0%'}
                </Text>
                <Text style={styles.retentionPanoramaRatio}>
                  {data.retention.activeCount} / {data.retention.totalBaptized} ativos
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Evolução da participação</Text>
          <PdfEvolutionChart data={data.evolutionChart} />
        </View>

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Destaques de constância</Text>
          
          <View style={[styles.alertCard, styles.errorCard]}>
            <Text style={[styles.alertTitle, { color: theme.colors.error }]}>Sem participação recente</Text>
            <Text style={styles.alertText}>{data.constancyDistribution.zero.count} pessoas sem presença (0%)</Text>
          </View>
          
          <View style={[styles.alertCard, styles.warningCard]}>
            <Text style={[styles.alertTitle, { color: theme.colors.warning }]}>Baixa constância</Text>
            <Text style={styles.alertText}>{data.constancyDistribution.low.count} pessoas participam de forma irregular (1% a 39%)</Text>
          </View>

          <View style={[styles.alertCard, styles.infoCard]}>
            <Text style={[styles.alertTitle, { color: theme.colors.primary }]}>Constância variável</Text>
            <Text style={styles.alertText}>{data.constancyDistribution.medium.count} pessoas participam com frequência média (40% a 74%)</Text>
          </View>
          
          <View style={[styles.alertCard, styles.successCard]}>
            <Text style={[styles.alertTitle, { color: theme.colors.success }]}>Alta constância</Text>
            <Text style={styles.alertText}>{data.constancyDistribution.high.count} pessoas participam ativamente (mais de 75%)</Text>
          </View>
        </View>

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Distribuição de constância</Text>
          <PdfTable 
            columns={[
              { key: 'category', header: 'Categoria', width: '40%' },
              { key: 'count', header: 'Pessoas', width: '30%', align: 'center' },
              { key: 'percentage', header: 'Proporção', width: '30%', align: 'center' },
            ]}
            data={[
              { 
                category: 'Alta constância (≥ 75%)', 
                count: data.constancyDistribution.high.count, 
                percentage: `${data.constancyDistribution.high.percentage.toFixed(1)}%` 
              },
              { 
                category: 'Constância variável (40% - 74%)', 
                count: data.constancyDistribution.medium.count, 
                percentage: `${data.constancyDistribution.medium.percentage.toFixed(1)}%` 
              },
              { 
                category: 'Baixa constância (1% - 39%)', 
                count: data.constancyDistribution.low.count, 
                percentage: `${data.constancyDistribution.low.percentage.toFixed(1)}%` 
              },
              { 
                category: 'Sem participação recente (0%)', 
                count: data.constancyDistribution.zero.count, 
                percentage: `${data.constancyDistribution.zero.percentage.toFixed(1)}%` 
              }
            ]}
          />
          {unclassifiedCount > 0 && (
            <Text style={{ fontSize: 9, color: theme.colors.textMuted, marginTop: 4 }}>{unclassifiedCount} membros sem histórico suficiente para classificação neste período.</Text>
          )}
        </View>

        {data.retention && (
          <View style={globalStyles.section}>
            <Text style={globalStyles.sectionTitle}>Membros novos</Text>
            
            <View style={styles.retentionInfoBox}>
              <View style={styles.retentionInfoRow}>
                <Text style={styles.retentionInfoLabel}>Período:</Text>
                <Text style={styles.retentionInfoValue}>
                  {data.retention.periodLabel || `${data.retention.startDate} a ${data.retention.endDate}`}
                </Text>
              </View>
              <View style={styles.retentionInfoRow}>
                <Text style={styles.retentionInfoLabel}>Critério:</Text>
                <Text style={styles.retentionInfoValue}>
                  {data.retention.criteriaDescription}
                </Text>
              </View>
              <View style={[styles.retentionInfoRow, { marginBottom: 0 }]}>
                <Text style={styles.retentionInfoLabel}>Reuniões consideradas:</Text>
                <Text style={styles.retentionInfoValue}>
                  {data.retention.consideredMeetingsCount} reuniões sacramentais concluídas
                </Text>
              </View>
            </View>

            {data.retention.members.length === 0 ? (
              <View style={[styles.retentionInfoBox, { alignItems: 'center', paddingVertical: 14 }]}>
                <Text style={{ fontSize: 9, color: theme.colors.textMuted }}>
                  Nenhum membro batizado no período analisado.
                </Text>
              </View>
            ) : (
              <PdfTable 
                columns={[
                  { key: 'name', header: 'Nome', width: '28%' },
                  { key: 'baptismDate', header: 'Data do batismo', width: '18%', align: 'center' },
                  { key: 'organization', header: 'Organização', width: '24%' },
                  { 
                    key: 'status', 
                    header: 'Status', 
                    width: '14%', 
                    align: 'center',
                    render: (row) => (
                      <Text style={{
                        fontSize: 9,
                        fontFamily: 'Helvetica-Bold',
                        color: row.isActive ? theme.colors.success : theme.colors.error
                      }}>
                        {row.status}
                      </Text>
                    )
                  },
                  { 
                    key: 'lastPresenceDate', 
                    header: 'Última presença', 
                    width: '16%', 
                    align: 'center',
                    render: (row) => (
                      <Text style={{ 
                        fontSize: 9, 
                        color: row.lastPresenceDate && row.lastPresenceDate !== '—' ? theme.colors.textDark : theme.colors.textMuted 
                      }}>
                        {row.lastPresenceDate || '—'}
                      </Text>
                    )
                  },
                ]}
                data={data.retention.members}
              />
            )}
          </View>
        )}

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Participação por organização</Text>
          <PdfTable 
            columns={[
              { key: 'organizationName', header: 'Organização', width: '35%' },
              { key: 'totalMembers', header: 'Membros', width: '15%', align: 'center' },
              { key: 'averageAttendance', header: 'Média', width: '15%', align: 'center' },
              { key: 'averagePercentage', header: 'Partic. média', width: '15%', align: 'center' },
              { key: 'cadastralStatus', header: 'Status cadastral', width: '20%', align: 'center' },
            ]}
            data={data.organizations.map(org => {
              if (org.organizationName === "Sem organização identificada") {
                return {
                  ...org,
                  averageAttendance: '—',
                  averagePercentage: '—',
                  cadastralStatus: org.totalMembers > 0 ? 'Revisar cadastro' : 'Nenhuma pendência'
                };
              }
              return {
                ...org,
                averageAttendance: typeof org.averageAttendance === 'number' ? org.averageAttendance.toFixed(1) : org.averageAttendance,
                averagePercentage: org.totalMembers > 0 ? `${Math.round(((org.averageAttendance as number) / org.totalMembers) * 100)}%` : '0%',
                cadastralStatus: 'OK'
              };
            })}
          />
        </View>

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Pontos de acompanhamento</Text>
          <Text style={styles.alertText}>
            Esta seção lista membros com redução recente, sem participação recente ou baixa constância.
          </Text>
          <View style={{ marginTop: 16 }}>
            {data.organizations.map((org, i) => {
              const needsAttentionMembers = data.attentionMembers.filter(m => m.organization === org.organizationName);
              
              if (needsAttentionMembers.length === 0) return null;
              
              return (
                <View key={i} style={{ marginBottom: 16 }}>
                  <Text style={{ fontSize: 10, fontFamily: 'Helvetica-Bold', marginBottom: 8, color: theme.colors.textDark }}>
                    {org.organizationName}
                  </Text>
                  <PdfTable 
                    columns={[
                      { key: 'name', header: 'Nome', width: '40%' },
                      { 
                        key: 'status', 
                        header: 'Status', 
                        width: '40%',
                        render: (row) => (
                          <Text style={{ 
                            fontSize: 9, 
                            color: row.category === 'zero' || row.attentionStatus === 'drop' ? theme.colors.error : theme.colors.warning 
                          }}>
                            {row.context}
                          </Text>
                        )
                      },
                      { 
                        key: 'presence', 
                        header: 'Presenças', 
                        width: '20%',
                        align: 'center',
                        render: (row) => (
                          <Text style={{ fontSize: 9, color: theme.colors.textMuted }}>
                            {row.presentMeetings} de {row.eligibleMeetings}
                          </Text>
                        )
                      }
                    ]}
                    data={needsAttentionMembers}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <View style={globalStyles.section}>
          <Text style={globalStyles.sectionTitle}>Destaques positivos</Text>
          <Text style={styles.alertText}>
            Esta seção lista membros com alta constância na unidade.
          </Text>
          <View style={{ marginTop: 16 }}>
            {data.organizations.map((org, i) => {
              const highlightMembers = data.highlightMembers.filter(m => m.organization === org.organizationName);
              
              if (highlightMembers.length === 0) return null;
              
              return (
                <View key={i} style={{ marginBottom: 16 }}>
                  <Text style={{ fontSize: 10, fontFamily: 'Helvetica-Bold', marginBottom: 8, color: theme.colors.textDark }}>
                    {org.organizationName}
                  </Text>
                  <PdfTable 
                    columns={[
                      { key: 'name', header: 'Nome', width: '40%' },
                      { 
                        key: 'status', 
                        header: 'Status', 
                        width: '40%',
                        render: (row) => (
                          <Text style={{ 
                            fontSize: 9, 
                            color: theme.colors.success
                          }}>
                            {row.context}
                          </Text>
                        )
                      },
                      { 
                        key: 'presence', 
                        header: 'Presenças', 
                        width: '20%',
                        align: 'center',
                        render: (row) => (
                          <Text style={{ fontSize: 9, color: theme.colors.textMuted }}>
                            {row.presentMeetings} de {row.eligibleMeetings}
                          </Text>
                        )
                      }
                    ]}
                    data={highlightMembers}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <PdfFooter />
      </Page>
    </Document>
  );
};

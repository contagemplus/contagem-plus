import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import type { StakeReportData } from '../../reports/stake-report';
import { globalStyles, theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfStatStrip } from '../components/PdfMetricCard';
import { PdfTable, ColumnDef } from '../components/PdfTable';
import { PdfEvolutionChart } from '../components/PdfEvolutionChart';
import { PdfHorizontalBarChart } from '../components/PdfHorizontalBarChart';
import { PdfCohortChart } from '../components/PdfCohortChart';
import { PdfMiniProgressBar, PdfSegmentedBar } from '../components/PdfProgressBar';

const STAKE_PRIMARY = theme.colors.stakePrimary; // #004F92
const STAKE_DARK = theme.colors.stakePrimaryDark; // #003B6F
const STAKE_LIGHT = theme.colors.stakePrimaryLight; // #BFDBFE
const STAKE_SOFT = theme.colors.stakePrimarySoft; // #E5EDF4
const STAKE_BORDER = theme.colors.stakePrimaryBorder; // #93C5FD

const styles = StyleSheet.create({
  secondaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: STAKE_SOFT,
    borderWidth: 0.75,
    borderColor: STAKE_BORDER,
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 8,
    gap: 8,
  },
  secondaryPill: {
    flex: 1,
    alignItems: 'center',
  },
  secondaryLabel: {
    fontSize: 6,
    fontFamily: 'Helvetica-Bold',
    color: STAKE_DARK,
    textTransform: 'uppercase',
    marginBottom: 1.5,
  },
  secondaryValue: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  secondarySub: {
    fontSize: 6,
    color: theme.colors.textMuted,
    marginTop: 1,
    textAlign: 'center',
  },
  noticeBox: {
    backgroundColor: theme.colors.warningBg,
    borderWidth: 0.75,
    borderColor: theme.colors.warning,
    borderLeftWidth: 3,
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  noticeText: {
    fontSize: 7.5,
    color: theme.colors.warningText,
    fontFamily: 'Helvetica-Bold',
  },
  constancyGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  constancyCard: {
    width: '23.5%',
    backgroundColor: theme.colors.background,
    paddingVertical: 6,
    paddingHorizontal: 7,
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
    marginTop: 3,
  },
  subSectionHeading: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: STAKE_DARK,
    marginTop: 4,
    marginBottom: 4,
  },
});

interface StakeReportPdfProps {
  data: StakeReportData;
  generationDate: string;
}

export const StakeReportPdf = ({ data, generationDate }: StakeReportPdfProps) => {
  const isCompact = data.mode === 'compact';

  const avgDiffText =
    data.summary.avgDiff !== null
      ? `${data.summary.avgDiff > 0 ? '+' : ''}${data.summary.avgDiff}% em domingos comparáveis`
      : 'Sem base anterior';

  const retentionValue =
    data.retention.retentionRate !== null ? `${data.retention.retentionRate}%` : '—';
  const retentionSub =
    data.retention.totalBaptized > 0
      ? `${data.retention.activeCount} de ${data.retention.totalBaptized} ativos`
      : 'Sem batismos no período';

  const coverageValue =
    data.summary.launchCompletionRate !== null ? `${data.summary.launchCompletionRate}%` : '—';
  const coverageSub =
    data.summary.launchCompletionRate !== null
      ? `${data.summary.sundaysCount} ${data.isSingleUnitFilter ? 'reuniões' : 'domingos'} analisados`
      : 'Sem base no período';

  const aaronicValue =
    data.aaronicPriesthood.percentage !== null ? `${data.aaronicPriesthood.percentage}%` : '—';
  const aaronicSub =
    data.aaronicPriesthood.totalMen > 0
      ? `${data.aaronicPriesthood.withPriesthoodCount}/${data.aaronicPriesthood.totalMen} ordenados`
      : 'Sem homens elegíveis';

  const familiesValue =
    data.families.totalFamilies > 0 ? `${Math.round(data.families.plenasPercentage)}%` : '—';
  const familiesSub =
    data.families.totalFamilies > 0
      ? `${data.families.plenasCount}/${data.families.totalFamilies} plenas`
      : 'Sem base no período';

  const callingsValue =
    data.callings.totalCallings > 0 ? `${data.callings.occupancyRate}%` : '—';
  const callingsSub =
    data.callings.totalCallings > 0
      ? `${data.callings.occupiedCallings}/${data.callings.totalCallings} ocup. • ${data.callings.stakeActiveCallingsCount} estaca`
      : `${data.callings.stakeActiveCallingsCount} chamados na estaca`;

  const orgTableColumns: ColumnDef[] = [
    { key: 'name', header: 'Organização', width: '36%' },
    { key: 'totalMembers', header: 'Membros', width: '13%', align: 'right' },
    { key: 'avg', header: 'Média', width: '13%', align: 'right' },
    {
      key: 'percent',
      header: 'Participação',
      width: '26%',
      align: 'center',
      render: (row) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}>
          <View style={{ flex: 1 }}>
            <PdfMiniProgressBar percentage={row.percentNum} color={STAKE_PRIMARY} />
          </View>
          <Text style={{ fontSize: 8, width: 26, textAlign: 'right', color: theme.colors.textDark }}>
            {row.percentText}
          </Text>
        </View>
      ),
    },
    { key: 'sessionsCount', header: 'Sessões', width: '12%', align: 'right' },
  ];

  const orgTableRows = data.organizations.items.map((o) => ({
    name: o.name,
    totalMembers: o.totalMembers,
    avg: o.avg,
    percentNum: o.totalMembers > 0 ? Math.min(100, Math.round(o.percent)) : 0,
    percentText: o.totalMembers > 0 ? `${Math.round(o.percent)}%` : '—',
    sessionsCount: o.sessionsCount,
  }));

  const unitBarsItems = data.unitParticipation.map((u) => ({
    label: u.unitName,
    value: u.avg,
    diff: u.meetingsCount > 0 ? u.avgDiff : null,
    secondaryText: `(${u.unique} dist.)`,
    badge: [
      !u.isActive ? 'Encerrada' : null,
      u.linkedGroupsCount > 0
        ? `+${u.linkedGroupsCount} ${u.linkedGroupsCount === 1 ? 'grupo' : 'grupos'}`
        : null,
    ]
      .filter(Boolean)
      .join(' • '),
  }));

  const reportTypeLabel = isCompact
    ? 'Resumo Executivo da Estaca'
    : 'Painel Analítico da Estaca';

  return (
    <Document
      title={`${reportTypeLabel} - ${data.stakeName} (${data.periodLabel})`}
      author="Contagem+"
      subject={`Indicadores Consolidados da Estaca - ${data.periodLabel}`}
      creator="Contagem+"
    >
      <Page size="A4" style={globalStyles.page} wrap>
        <PdfHeader
          unitName={data.stakeName}
          subtitle={`${data.periodLabel} • ${data.scopeLabel}`}
          periodLabel={
            data.isRestrictedScope
              ? 'Visualização com escopo delegado'
              : `${data.visibleUnitsCount} ${data.visibleUnitsCount === 1 ? 'unidade no recorte' : 'unidades no recorte'}`
          }
          generationDate={generationDate}
          reportType={reportTypeLabel}
          accentColor={STAKE_PRIMARY}
          fixed
        />

        {/* BLOCO 1 — PANORAMA GERAL E EVOLUÇÃO */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Panorama consolidado da Estaca</Text>
            <Text style={globalStyles.sectionSubtitle}>
              {data.summary.sundaysCount > 0
                ? `Pico: ${data.summary.peakAttendance} em ${data.summary.peakDate || '—'}`
                : 'Sem reuniões no período'}
            </Text>
          </View>

          <PdfStatStrip
            accentColor={STAKE_PRIMARY}
            items={[
              {
                label: 'Média sacramental',
                value: data.summary.avg,
                subtext: avgDiffText,
                highlight: true,
              },
              {
                label: 'Pessoas distintas',
                value: data.summary.unique,
                subtext: 'membros únicos alcançados',
              },
              {
                label: 'Retenção recém-conv.',
                value: retentionValue,
                subtext: retentionSub,
              },
              {
                label: 'Cobertura',
                value: coverageValue,
                subtext: coverageSub,
              },
            ]}
          />

          <View style={styles.secondaryStrip} wrap={false}>
            <View style={styles.secondaryPill}>
              <Text style={styles.secondaryLabel}>Sacerdócio Aarônico</Text>
              <Text style={styles.secondaryValue}>{aaronicValue}</Text>
              <Text style={styles.secondarySub}>{aaronicSub}</Text>
            </View>
            <View style={styles.secondaryPill}>
              <Text style={styles.secondaryLabel}>Famílias Plenas</Text>
              <Text style={styles.secondaryValue}>{familiesValue}</Text>
              <Text style={styles.secondarySub}>{familiesSub}</Text>
            </View>
            <View style={styles.secondaryPill}>
              <Text style={styles.secondaryLabel}>Chamados Ocup.</Text>
              <Text style={styles.secondaryValue}>{callingsValue}</Text>
              <Text style={styles.secondarySub}>{callingsSub}</Text>
            </View>
            <View style={styles.secondaryPill}>
              <Text style={styles.secondaryLabel}>Sinais Atenção</Text>
              <Text style={styles.secondaryValue}>
                {data.alerts.noRecentPresence} / {data.alerts.dropRecent}
              </Text>
              <Text style={styles.secondarySub}>
                aus. 4+ / queda • {data.alerts.returnedRecent} ret.
              </Text>
            </View>
          </View>

          {data.summary.incompleteSundaysCount > 0 && !data.isSingleUnitFilter && (
            <View style={styles.noticeBox} wrap={false}>
              <Text style={styles.noticeText}>
                Atenção de leitura: {data.summary.incompleteSundaysCount}{' '}
                {data.summary.incompleteSundaysCount === 1
                  ? 'domingo possui unidade pendente de lançamento'
                  : 'domingos possuem unidades pendentes de lançamento'}{' '}
                no período (os totais consolidados podem crescer quando lançados).
              </Text>
            </View>
          )}
        </View>

        {/* Gráfico SVG de Evolução da Estaca */}
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Evolução da frequência na Estaca</Text>
            <Text style={globalStyles.sectionSubtitle}>
              Membros nominais + Visitantes + Transmissão por domingo
            </Text>
          </View>
          <PdfEvolutionChart
            data={data.evolution}
            compact={isCompact}
            accentColor={STAKE_PRIMARY}
            accentDarkColor={STAKE_DARK}
            accentLightColor={STAKE_LIGHT}
            accentSoftColor={STAKE_SOFT}
            accentBorderColor={STAKE_BORDER}
          />
        </View>

        {/* Distribuição de Constância da Estaca */}
        <View style={globalStyles.section} wrap={false}>
          <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
            <Text style={globalStyles.sectionTitle}>Distribuição de constância</Text>
            <Text style={globalStyles.sectionSubtitle}>
              {data.constancy.totalClassified} membros classificados
            </Text>
          </View>
          <PdfSegmentedBar
            segments={[
              { label: 'Alta', count: data.constancy.high.count, color: theme.colors.success },
              { label: 'Variável', count: data.constancy.variable.count, color: STAKE_PRIMARY },
              { label: 'Baixa', count: data.constancy.low.count, color: theme.colors.warning },
              { label: 'Sem part.', count: data.constancy.noRecent.count, color: theme.colors.error },
            ]}
          />
          {!isCompact && (
            <View style={styles.constancyGrid}>
              <View style={[styles.constancyCard, { borderLeftColor: theme.colors.success }]}>
                <Text style={styles.constancyLabel}>Alta ({'>='} 75%)</Text>
                <Text style={styles.constancyValue}>{data.constancy.high.count}</Text>
                <Text style={styles.constancySub}>{Math.round(data.constancy.high.percentage)}%</Text>
              </View>
              <View style={[styles.constancyCard, { borderLeftColor: STAKE_PRIMARY }]}>
                <Text style={styles.constancyLabel}>Variável (40–74%)</Text>
                <Text style={styles.constancyValue}>{data.constancy.variable.count}</Text>
                <Text style={styles.constancySub}>{Math.round(data.constancy.variable.percentage)}%</Text>
              </View>
              <View style={[styles.constancyCard, { borderLeftColor: theme.colors.warning }]}>
                <Text style={styles.constancyLabel}>Baixa (1–39%)</Text>
                <Text style={styles.constancyValue}>{data.constancy.low.count}</Text>
                <Text style={styles.constancySub}>{Math.round(data.constancy.low.percentage)}%</Text>
              </View>
              <View style={[styles.constancyCard, { borderLeftColor: theme.colors.error }]}>
                <Text style={styles.constancyLabel}>Sem part. (0%)</Text>
                <Text style={styles.constancyValue}>{data.constancy.noRecent.count}</Text>
                <Text style={styles.constancySub}>{Math.round(data.constancy.noRecent.percentage)}%</Text>
              </View>
            </View>
          )}
          {data.constancy.membersWithoutBase > 0 && (
            <Text style={styles.noteText}>
              {data.constancy.membersWithoutBase} membro(s) sem base histórica suficiente neste período.
            </Text>
          )}
        </View>

        {/* MODO COMPACTO — PÁGINA 2 ENXUTA (PROGRESSO POR UNIDADE + RESUMO DE ORGANIZAÇÕES) */}
        {isCompact ? (
          <>
            <View style={globalStyles.section} break>
              <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                <Text style={globalStyles.sectionTitle}>Progresso por unidade</Text>
                <Text style={globalStyles.sectionSubtitle}>Ordem alfabética (sem ranking competitivo)</Text>
              </View>
              <PdfHorizontalBarChart items={unitBarsItems} accentColor={STAKE_PRIMARY} />

              <PdfTable
                fixedHeader
                columns={[
                  { key: 'unitName', header: 'Unidade', width: '25%' },
                  { key: 'avg', header: 'Média', width: '10%', align: 'right' },
                  { key: 'diffText', header: 'Var.', width: '10%', align: 'right' },
                  { key: 'unique', header: 'Dist.', width: '10%', align: 'right' },
                  { key: 'retText', header: 'Retenção', width: '12%', align: 'right' },
                  { key: 'famText', header: 'Fam. Plenas', width: '12%', align: 'right' },
                  { key: 'calText', header: 'Chamados', width: '11%', align: 'right' },
                  { key: 'notRecordedCount', header: 'Pend.', width: '10%', align: 'right' },
                ]}
                data={data.unitParticipation.map((u) => ({
                  ...u,
                  diffText:
                    u.meetingsCount > 0 && u.avgDiff !== null
                      ? `${u.avgDiff > 0 ? '+' : ''}${u.avgDiff}%`
                      : '—',
                  retText: u.retentionRate !== null ? `${u.retentionRate}%` : '—',
                  famText: u.familiesPlenasPct !== null ? `${u.familiesPlenasPct}%` : '—',
                  calText: u.callingsOccupancyPct !== null ? `${u.callingsOccupancyPct}%` : '—',
                }))}
              />
            </View>

            <View style={globalStyles.section} wrap={false}>
              <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                <Text style={globalStyles.sectionTitle}>Organizações na Estaca</Text>
                <Text style={globalStyles.sectionSubtitle}>Consolidado do recorte</Text>
              </View>
              <PdfTable fixedHeader columns={orgTableColumns} data={orgTableRows} />
            </View>
          </>
        ) : (
          <>
            {/* MODO ANALÍTICO — BLOCO 2: PROGRESSO COMPARATIVO POR UNIDADE */}
            <View style={globalStyles.section} break>
              <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                <Text style={globalStyles.sectionTitle}>Progresso por unidade</Text>
                <Text style={globalStyles.sectionSubtitle}>
                  Média sacramental, variação e sinais em ordem alfabética
                </Text>
              </View>
              <PdfHorizontalBarChart items={unitBarsItems} accentColor={STAKE_PRIMARY} />

              <PdfTable
                fixedHeader
                columns={[
                  { key: 'unitName', header: 'Unidade', width: '24%' },
                  { key: 'meetingsCount', header: 'Reun.', width: '8%', align: 'right' },
                  { key: 'avg', header: 'Média', width: '9%', align: 'right' },
                  { key: 'diffText', header: 'Var.%', width: '9%', align: 'right' },
                  { key: 'unique', header: 'Dist.', width: '9%', align: 'right' },
                  { key: 'highText', header: 'Alta Const.', width: '11%', align: 'right' },
                  { key: 'absent4Plus', header: 'Aus. 4+', width: '10%', align: 'right' },
                  { key: 'dropRecent', header: 'Queda', width: '10%', align: 'right' },
                  { key: 'returnedRecent', header: 'Retornos', width: '10%', align: 'right' },
                ]}
                data={data.unitParticipation.map((u) => ({
                  ...u,
                  diffText:
                    u.meetingsCount > 0 && u.avgDiff !== null
                      ? `${u.avgDiff > 0 ? '+' : ''}${u.avgDiff}%`
                      : '—',
                  highText: `${u.highConstancyPct}%`,
                }))}
              />
            </View>

            {/* BLOCO 3: BATISMOS, RECÉM-CONVERSOS, RETENÇÃO E SACERDÓCIO AARÔNICO */}
            {data.options.includeRetention && (
              <View style={globalStyles.section} break>
                <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                  <Text style={globalStyles.sectionTitle}>
                    Batismos, retenção de recém-conversos e Sacerdócio Aarônico
                  </Text>
                  <Text style={globalStyles.sectionSubtitle}>{data.retention.periodLabel}</Text>
                </View>

                <PdfStatStrip
                  accentColor={STAKE_PRIMARY}
                  items={[
                    {
                      label: 'Batizados no recorte',
                      value: data.retention.totalBaptized,
                      subtext: `${data.retention.consideredMeetingsCount} reuniões na janela`,
                    },
                    {
                      label: 'Ativos vs. Inativos',
                      value: `${data.retention.activeCount} / ${data.retention.inactiveCount}`,
                      subtext: 'critério pós-batismo',
                    },
                    {
                      label: 'Taxa de retenção',
                      value: retentionValue,
                      subtext: retentionSub,
                      highlight: true,
                    },
                    {
                      label: 'Sacerdócio Aarônico',
                      value: aaronicValue,
                      subtext:
                        data.aaronicPriesthood.totalMen > 0
                          ? `${data.aaronicPriesthood.withoutPriesthoodCount} aguardando`
                          : 'sem homens elegíveis',
                    },
                  ]}
                />

                <PdfCohortChart cohorts={data.retention.monthlyCohorts} />

                <Text style={styles.subSectionHeading}>Detalhamento por unidade</Text>
                <PdfTable
                  fixedHeader
                  columns={[
                    { key: 'unitName', header: 'Unidade', width: '26%' },
                    { key: 'baptized', header: 'Batiz.', width: '9%', align: 'right' },
                    { key: 'active', header: 'Ativos', width: '9%', align: 'right' },
                    { key: 'inactive', header: 'Inat.', width: '9%', align: 'right' },
                    { key: 'retText', header: 'Retenção', width: '12%', align: 'right' },
                    { key: 'totalMen', header: 'Homens', width: '10%', align: 'right' },
                    { key: 'withPriesthoodCount', header: 'Orden.', width: '10%', align: 'right' },
                    { key: 'priesthoodText', header: 'Sacerd. %', width: '15%', align: 'right' },
                  ]}
                  data={data.retention.byUnit.map((u) => ({
                    ...u,
                    retText: u.retentionRate !== null ? `${u.retentionRate}%` : '—',
                    priesthoodText: u.priesthoodPct !== null ? `${u.priesthoodPct}%` : '—',
                  }))}
                />
              </View>
            )}

            {/* BLOCO 4: ORGANIZAÇÕES, GRUPOS FAMILIARES E CHAMADOS */}
            {data.options.includeOrgFamiliesCallings && (
              <>
                <View style={globalStyles.section} break>
                  <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                    <Text style={globalStyles.sectionTitle}>Organizações na Estaca</Text>
                    <Text style={globalStyles.sectionSubtitle}>
                      Média e participação sobre o cadastro de cada organização
                    </Text>
                  </View>

                  <PdfTable fixedHeader columns={orgTableColumns} data={orgTableRows} />

                  {data.organizations.naoDefinidoCount > 0 && (
                    <Text style={styles.noteText}>
                      Nota cadastral: {data.organizations.naoDefinidoCount} membro(s) ainda sem organização definida nas unidades.
                    </Text>
                  )}

                  {data.organizations.matrixByUnit.length > 0 && (
                    <View style={{ marginTop: 8 }}>
                      <Text style={styles.subSectionHeading}>
                        Participação por organização e unidade (média / cadastro)
                      </Text>
                      <PdfTable
                        fixedHeader
                        columns={[
                          { key: 'unitName', header: 'Unidade', width: '25%' },
                          { key: 'primaria', header: 'Primária', width: '15%', align: 'right' },
                          { key: 'mocas', header: 'Moças', width: '15%', align: 'right' },
                          { key: 'qsa', header: 'Sac. Aar.', width: '15%', align: 'right' },
                          { key: 'ss', header: 'Soc. Soc.', width: '15%', align: 'right' },
                          { key: 'qe', header: 'Q. Élderes', width: '15%', align: 'right' },
                        ]}
                        data={data.organizations.matrixByUnit.map((row) => {
                          const fmtCell = (key: string) => {
                            const cell = row.byOrg[key];
                            if (!cell || (cell.totalMembers === 0 && cell.avg === 0)) return '—';
                            return `${cell.avg}/${cell.totalMembers}`;
                          };
                          return {
                            unitName: row.unitName,
                            primaria: fmtCell('Primária'),
                            mocas: fmtCell('Moças'),
                            qsa: fmtCell('Quóruns do Sacerdócio Aarônico'),
                            ss: fmtCell('Sociedade de Socorro'),
                            qe: fmtCell('Quórum de Élderes'),
                          };
                        })}
                      />
                    </View>
                  )}
                </View>

                {/* Grupos Familiares e Chamados */}
                <View style={globalStyles.section}>
                  <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                    <Text style={globalStyles.sectionTitle}>Grupos Familiares por unidade</Text>
                    <Text style={globalStyles.sectionSubtitle}>
                      {data.families.totalFamilies} famílias analisadas ({data.families.totalMembersInFamilies} integrantes)
                    </Text>
                  </View>

                  <PdfStatStrip
                    accentColor={STAKE_PRIMARY}
                    items={[
                      {
                        label: 'Famílias analisadas',
                        value: data.families.totalFamilies,
                        subtext: `${data.families.totalMembersInFamilies} integrantes`,
                      },
                      {
                        label: 'Plenas (100%)',
                        value: `${data.families.plenasCount} (${Math.round(data.families.plenasPercentage)}%)`,
                        subtext: 'todos compareceram',
                        highlight: true,
                      },
                      {
                        label: 'Parciais',
                        value: `${data.families.parciaisCount} (${Math.round(data.families.parciaisPercentage)}%)`,
                        subtext: 'com ausentes no lar',
                      },
                      {
                        label: 'Ausentes (0%)',
                        value: `${data.families.ausentesCount} (${Math.round(data.families.ausentesPercentage)}%)`,
                        subtext: 'prioridade de apoio',
                      },
                    ]}
                  />

                  <PdfTable
                    fixedHeader
                    columns={[
                      { key: 'unitName', header: 'Unidade', width: '28%' },
                      { key: 'totalText', header: 'Famílias', width: '12%', align: 'right' },
                      { key: 'plenasCount', header: 'Plenas', width: '12%', align: 'right' },
                      { key: 'parciaisCount', header: 'Parciais', width: '12%', align: 'right' },
                      { key: 'ausentesCount', header: 'Ausentes', width: '12%', align: 'right' },
                      { key: 'statusText', header: '% Plenas / Situação', width: '24%', align: 'right' },
                    ]}
                    data={data.families.byUnit.map((f) => ({
                      ...f,
                      totalText: f.totalFamilies > 0 ? f.totalFamilies : f.registeredFamiliesCount,
                      statusText:
                        f.totalFamilies > 0
                          ? `${Math.round(f.plenasPercentage)}% plenas`
                          : f.registeredFamiliesCount === 0
                            ? 'Sem famílias cad.'
                            : 'Sem reun. período',
                    }))}
                  />
                </View>

                <View style={globalStyles.section}>
                  <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                    <Text style={globalStyles.sectionTitle}>Chamados nas unidades e na Estaca</Text>
                    <Text style={globalStyles.sectionSubtitle}>
                      {data.callings.stakeActiveCallingsCount} chamados ativos na Estaca
                    </Text>
                  </View>

                  <PdfStatStrip
                    accentColor={STAKE_PRIMARY}
                    items={[
                      {
                        label: 'Taxa de ocupação',
                        value: callingsValue,
                        subtext: `${data.callings.occupiedCallings} de ${data.callings.totalCallings} chamados`,
                        highlight: true,
                      },
                      {
                        label: 'Vagas em aberto',
                        value: data.callings.vacantCallings,
                        subtext: 'nas unidades',
                      },
                      {
                        label: 'Múltiplos chamados',
                        value: data.callings.membersWithMultipleCallingsCount,
                        subtext: `${data.callings.membersWithCallingCount} com chamado`,
                      },
                      {
                        label: 'Presentes sem chamado',
                        value: data.callings.presentWithoutCallingCount,
                        subtext: `de ${data.callings.uniquePresentMembers} distintos`,
                      },
                    ]}
                  />

                  <PdfTable
                    fixedHeader
                    columns={[
                      { key: 'unitName', header: 'Unidade', width: '28%' },
                      { key: 'ocupText', header: 'Ocupados', width: '16%', align: 'right' },
                      { key: 'rateText', header: 'Ocupação', width: '14%', align: 'right' },
                      { key: 'vacantCallings', header: 'Vagas', width: '12%', align: 'right' },
                      { key: 'membersWithMultipleCallingsCount', header: 'Múltiplos', width: '14%', align: 'right' },
                      { key: 'presentWithoutCallingCount', header: 'Sem chamado', width: '16%', align: 'right' },
                    ]}
                    data={data.callings.byUnit.map((c) => ({
                      ...c,
                      ocupText: `${c.occupiedCallings}/${c.totalCallings}`,
                      rateText: c.totalCallings > 0 ? `${c.occupancyRate}%` : '—',
                    }))}
                  />
                </View>
              </>
            )}

            {/* BLOCO 5: QUALIDADE E COBERTURA DOS REGISTROS */}
            {data.options.includeQuality && (
              <View style={globalStyles.section}>
                <View style={globalStyles.sectionHeader} minPresenceAhead={45}>
                  <Text style={globalStyles.sectionTitle}>Qualidade e cobertura dos registros</Text>
                  <Text style={globalStyles.sectionSubtitle}>
                    Adesão dominical e comparação com contagem manual
                  </Text>
                </View>

                <PdfStatStrip
                  accentColor={STAKE_PRIMARY}
                  items={[
                    {
                      label: 'Reuniões registradas',
                      value: data.quality.completed,
                      subtext: 'concluídas no período',
                      highlight: true,
                    },
                    {
                      label: 'Sem reunião',
                      value: data.quality.noMeeting,
                      subtext: 'conferência / sem sacr.',
                    },
                    {
                      label: 'Não registradas',
                      value: data.quality.notRecorded,
                      subtext: 'domingos pendentes',
                    },
                    {
                      label: 'Dif. manual média',
                      value: data.quality.avgDifference?.toFixed(1) ?? "—",
                      subtext:
                        data.quality.completionRate !== null
                          ? `${data.quality.completionRate}% cobertura`
                          : 'sem base no período',
                    },
                  ]}
                />

                <PdfTable
                  fixedHeader
                  columns={[
                    { key: 'unitName', header: 'Unidade', width: '32%' },
                    { key: 'completed', header: 'Registradas', width: '14%', align: 'right' },
                    { key: 'noMeeting', header: 'Sem reun.', width: '14%', align: 'right' },
                    { key: 'notRecorded', header: 'Pendentes', width: '14%', align: 'right' },
                    { key: 'covText', header: 'Cobertura', width: '13%', align: 'right' },
                    { key: 'diffText', header: 'Dif. manual', width: '13%', align: 'right' },
                  ]}
                  data={data.quality.byUnit.map((q) => ({
                    ...q,
                    covText: q.completionRate !== null ? `${q.completionRate}%` : '—',
                    diffText: q.avgDifference?.toFixed(1) ?? "—",
                  }))}
                />
              </View>
            )}
          </>
        )}

        <PdfFooter title={`Indicadores da Estaca • ${data.stakeName}`} />
      </Page>
    </Document>
  );
};

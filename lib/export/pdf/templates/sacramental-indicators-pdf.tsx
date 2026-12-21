import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import {
  GroupedParticipationSection,
  ParticipationEntryRow,
  SacramentalReportData,
} from '../../sacramental-reports-data';
import { globalStyles, theme } from '../components/styles';
import { PdfHeader } from '../components/PdfHeader';
import { PdfFooter } from '../components/PdfFooter';
import { PdfStatStrip } from '../components/PdfMetricCard';
import { ColumnDef, PdfTable } from '../components/PdfTable';

const styles = StyleSheet.create({
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
    borderWidth: 0.5,
    borderColor: theme.colors.borderLight,
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginTop: 4,
    marginBottom: 5,
  },
  groupHeaderYouth: {
    borderLeftColor: theme.colors.accentBlue,
    backgroundColor: '#F0F9FF',
  },
  groupHeaderConvert: {
    borderLeftColor: theme.colors.primaryDark,
    backgroundColor: theme.colors.primarySoft,
  },
  groupHeaderTitle: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  groupHeaderBadge: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
  },
  emptyGroupBox: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 8,
    borderWidth: 0.5,
    borderColor: theme.colors.borderLight,
    borderRadius: 3,
    backgroundColor: '#FAFAFA',
  },
  emptyGroupText: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
  },
  noteBanner: {
    backgroundColor: theme.colors.primarySoft,
    borderWidth: 0.75,
    borderColor: theme.colors.primaryBorder,
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 10,
  },
  noteText: {
    fontSize: 7.5,
    color: theme.colors.primaryDark,
    lineHeight: 1.35,
  },
  cellText: {
    fontSize: 7.8,
    color: theme.colors.textBody,
  },
  cellBold: {
    fontSize: 7.8,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  cellMuted: {
    fontSize: 7.3,
    color: theme.colors.textMuted,
  },
  pageDividerBadge: {
    backgroundColor: theme.colors.primarySoft,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 10,
  },
  pageDividerTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

const speechColumns: ColumnDef[] = [
  {
    key: 'formattedDate',
    header: 'Data',
    width: '13%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellText}>{row.formattedDate}</Text>
    ),
  },
  {
    key: 'person',
    header: 'Nome',
    width: '29%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellBold}>{row.person}</Text>
    ),
  },
  {
    key: 'detail',
    header: 'Tipo',
    width: '13%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellText}>{row.detail}</Text>
    ),
  },
  {
    key: 'theme',
    header: 'Tema',
    width: '25%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellMuted}>{row.theme}</Text>
    ),
  },
  {
    key: 'organization',
    header: 'Organização',
    width: '20%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellMuted}>{row.organization}</Text>
    ),
  },
];

const prayerColumns: ColumnDef[] = [
  {
    key: 'formattedDate',
    header: 'Data',
    width: '15%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellText}>{row.formattedDate}</Text>
    ),
  },
  {
    key: 'person',
    header: 'Nome',
    width: '37%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellBold}>{row.person}</Text>
    ),
  },
  {
    key: 'detail',
    header: 'Momento',
    width: '22%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellText}>{row.detail}</Text>
    ),
  },
  {
    key: 'organization',
    header: 'Organização',
    width: '26%',
    render: (row: ParticipationEntryRow) => (
      <Text style={styles.cellMuted}>{row.organization}</Text>
    ),
  },
];

const participantSummaryColumns: ColumnDef[] = [
  {
    key: 'name',
    header: 'Nome',
    width: '28%',
    render: (row) => <Text style={styles.cellBold}>{row.name}</Text>,
  },
  {
    key: 'profileLabel',
    header: 'Perfil',
    width: '18%',
    render: (row) => <Text style={styles.cellText}>{row.profileLabel}</Text>,
  },
  {
    key: 'organization',
    header: 'Organização',
    width: '20%',
    render: (row) => <Text style={styles.cellMuted}>{row.organization}</Text>,
  },
  {
    key: 'speechesCount',
    header: 'Disc.',
    width: '8%',
    align: 'center',
  },
  {
    key: 'prayersCount',
    header: 'Orac.',
    width: '8%',
    align: 'center',
  },
  {
    key: 'totalParticipations',
    header: 'Total',
    width: '8%',
    align: 'center',
    render: (row) => (
      <Text style={[styles.cellBold, { textAlign: 'center' }]}>
        {row.totalParticipations}
      </Text>
    ),
  },
  {
    key: 'lastDate',
    header: 'Última',
    width: '10%',
    align: 'right',
    render: (row) => (
      <Text style={[styles.cellMuted, { textAlign: 'right' }]}>{row.lastDate}</Text>
    ),
  },
];

const hymnRankingColumns: ColumnDef[] = [
  {
    key: 'rank',
    header: '#',
    width: '7%',
    align: 'center',
    render: (row) => (
      <Text style={[styles.cellBold, { textAlign: 'center' }]}>{row.rank}º</Text>
    ),
  },
  {
    key: 'numberLabel',
    header: 'Nº',
    width: '10%',
    render: (row) => <Text style={styles.cellBold}>{row.numberLabel}</Text>,
  },
  {
    key: 'title',
    header: 'Hino',
    width: '32%',
    render: (row) => <Text style={styles.cellBold}>{row.title}</Text>,
  },
  {
    key: 'slotsSummary',
    header: 'Categorias',
    width: '24%',
    render: (row) => <Text style={styles.cellMuted}>{row.slotsSummary}</Text>,
  },
  {
    key: 'count',
    header: 'Vezes',
    width: '9%',
    align: 'center',
    render: (row) => (
      <Text style={[styles.cellBold, { textAlign: 'center' }]}>{row.count}x</Text>
    ),
  },
  {
    key: 'datesLabel',
    header: 'Datas',
    width: '18%',
    render: (row) => <Text style={styles.cellMuted}>{row.datesLabel}</Text>,
  },
];

const hymnCategoryColumns: ColumnDef[] = [
  {
    key: 'numberLabel',
    header: 'Nº',
    width: '11%',
    render: (row) => <Text style={styles.cellBold}>{row.numberLabel}</Text>,
  },
  {
    key: 'title',
    header: 'Hino',
    width: '49%',
    render: (row) => <Text style={styles.cellBold}>{row.title}</Text>,
  },
  {
    key: 'count',
    header: 'Execuções',
    width: '12%',
    align: 'center',
    render: (row) => (
      <Text style={[styles.cellBold, { textAlign: 'center' }]}>{row.count}x</Text>
    ),
  },
  {
    key: 'datesLabel',
    header: 'Datas no Período',
    width: '28%',
    render: (row) => <Text style={styles.cellMuted}>{row.datesLabel}</Text>,
  },
];

const hymnHistoryColumns: ColumnDef[] = [
  {
    key: 'date',
    header: 'Data',
    width: '14%',
    render: (row) => (
      <Text style={styles.cellBold}>
        {row.date}
        {row.isFastAndTestimony ? ' (Jejum)' : ''}
      </Text>
    ),
  },
  {
    key: 'opening',
    header: 'Abertura',
    width: '22%',
    render: (row) => <Text style={styles.cellText}>{row.opening}</Text>,
  },
  {
    key: 'sacrament',
    header: 'Sacramento',
    width: '22%',
    render: (row) => <Text style={styles.cellText}>{row.sacrament}</Text>,
  },
  {
    key: 'intermediate',
    header: 'Intermediário',
    width: '20%',
    render: (row) => <Text style={styles.cellMuted}>{row.intermediate}</Text>,
  },
  {
    key: 'closing',
    header: 'Encerramento',
    width: '22%',
    render: (row) => <Text style={styles.cellText}>{row.closing}</Text>,
  },
];

function GroupedProfileTables({
  group,
  columns,
  emptyNoun,
}: {
  group: GroupedParticipationSection;
  columns: ColumnDef[];
  emptyNoun: string;
}) {
  const blocks: {
    key: string;
    title: string;
    rows: ParticipationEntryRow[];
    styleVariant?: 'youth' | 'convert';
    emptyText: string;
  }[] = [
    {
      key: 'youth',
      title: 'Jovens (Moças e Rapazes)',
      rows: group.youth,
      styleVariant: 'youth',
      emptyText: `Nenhum jovem registrado em ${emptyNoun} neste período.`,
    },
    {
      key: 'converts',
      title: 'Novos Conversos (Membros Novos)',
      rows: group.newConverts,
      styleVariant: 'convert',
      emptyText: `Nenhum membro novo registrado em ${emptyNoun} neste período.`,
    },
    {
      key: 'others',
      title: 'Demais Membros',
      rows: group.otherMembers,
      emptyText: `Nenhum outro membro registrado em ${emptyNoun} neste período.`,
    },
  ];

  return (
    <View>
      {blocks.map((block) => (
        <View key={block.key} style={{ marginBottom: 4 }}>
          <View
            style={[
              styles.groupHeaderRow,
              block.styleVariant === 'youth' ? styles.groupHeaderYouth : undefined,
              block.styleVariant === 'convert' ? styles.groupHeaderConvert : undefined,
            ]}
            wrap={false}
          >
            <Text style={styles.groupHeaderTitle}>{block.title}</Text>
            <Text style={styles.groupHeaderBadge}>
              {block.rows.length} {block.rows.length === 1 ? 'registro' : 'registros'}
            </Text>
          </View>
          {block.rows.length > 0 ? (
            <PdfTable columns={columns} data={block.rows} fixedHeader />
          ) : (
            <View style={styles.emptyGroupBox} wrap={false}>
              <Text style={styles.emptyGroupText}>{block.emptyText}</Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function ParticipationSectionContent({ data }: { data: SacramentalReportData }) {
  const { participation, options } = data;

  return (
    <>
      {data.scope === 'complete' && (
        <View style={styles.pageDividerBadge} wrap={false}>
          <Text style={styles.pageDividerTitle}>Parte 1 - Participação nas Reuniões</Text>
        </View>
      )}

      <View wrap={false}>
        <PdfStatStrip
          items={[
            {
              label: 'Reuniões no Período',
              value: participation.totalMeetings,
              subtext:
                participation.totalMeetings === 1
                  ? 'ata analisada'
                  : 'atas analisadas',
            },
            {
              label: 'Membros Participantes',
              value: participation.uniqueParticipantsCount,
              subtext: `${participation.youthAndConvertsCount} jovens / novos`,
              highlight: true,
            },
            {
              label: 'Discursos / Testemunhos',
              value: participation.totalSpeechesCount,
              subtext: `${participation.uniqueSpeakersCount} pessoas distintas`,
            },
            {
              label: 'Orações Proferidas',
              value: participation.totalPrayersCount,
              subtext: `${participation.uniquePrayersCount} pessoas distintas`,
            },
          ]}
        />
      </View>

      <View style={styles.noteBanner} wrap={false}>
        <Text style={styles.noteText}>
          Separação de perfil: Jovens ({participation.youthCount} participantes) e Novos Conversos ({participation.newConvertsCount} participantes) são destacados separadamente dos demais membros em discursos e orações.
        </Text>
      </View>

      {options.includeSpeeches && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>1. Discursos e Testemunhos no Período</Text>
            <Text style={globalStyles.sectionSubtitle}>
              Total: {participation.speeches.totalCount} registros
            </Text>
          </View>
          <GroupedProfileTables
            group={participation.speeches}
            columns={speechColumns}
            emptyNoun="discursos"
          />
        </View>
      )}

      {options.includePrayers && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>2. Orações no Período</Text>
            <Text style={globalStyles.sectionSubtitle}>
              Total: {participation.prayers.totalCount} registros
            </Text>
          </View>
          <GroupedProfileTables
            group={participation.prayers}
            columns={prayerColumns}
            emptyNoun="orações"
          />
        </View>
      )}

      {options.includeParticipantSummary && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>3. Resumo Consolidado por Participante</Text>
            <Text style={globalStyles.sectionSubtitle}>
              {participation.participantsSummary.length} participantes únicos
            </Text>
          </View>
          <PdfTable
            columns={participantSummaryColumns}
            data={participation.participantsSummary}
            fixedHeader
          />
        </View>
      )}
    </>
  );
}

function HymnsSectionContent({ data }: { data: SacramentalReportData }) {
  const { hymns, options } = data;
  const topRow = hymns.ranking[0];
  const topShortValue = topRow
    ? topRow.numberLabel !== '-'
      ? `${topRow.numberLabel} (${topRow.count}x)`
      : `${topRow.count}x`
    : '-';
  const topSubtext = topRow ? topRow.title : 'Sem execuções';

  return (
    <>
      {data.scope === 'complete' && (
        <View style={styles.pageDividerBadge} wrap={false}>
          <Text style={styles.pageDividerTitle}>Parte 2 - Hinos nas Reuniões</Text>
        </View>
      )}

      <View wrap={false}>
        <PdfStatStrip
          items={[
            {
              label: 'Execuções de Hinos',
              value: hymns.totalExecutions,
              subtext: `${hymns.sacramentExecutionsCount} do sacramento`,
            },
            {
              label: 'Hinos Únicos',
              value: hymns.uniqueHymnsCount,
              subtext: `em ${hymns.totalMeetings} ${hymns.totalMeetings === 1 ? 'reunião' : 'reuniões'}`,
            },
            {
              label: 'Variedade Musical',
              value: `${hymns.varietyRate}%`,
              subtext: 'hinos distintos / execuções',
              highlight: true,
            },
            {
              label: 'Hino Mais Cantado',
              value: topShortValue,
              subtext: topSubtext,
            },
          ]}
        />
      </View>

      {options.includeHymnRanking && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>1. Hinos Mais Cantados no Período</Text>
            <Text style={globalStyles.sectionSubtitle}>
              Ordenados por frequência de uso
            </Text>
          </View>
          <PdfTable columns={hymnRankingColumns} data={hymns.ranking} fixedHeader />
        </View>
      )}

      {options.includeHymnsByCategory && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>2. Hinos Separados por Categoria</Text>
            <Text style={globalStyles.sectionSubtitle}>
              Sacramento, Abertura, Intermediário e Encerramento
            </Text>
          </View>

          {hymns.byCategory.map((cat) => (
            <View key={cat.slot} style={{ marginBottom: 6 }}>
              <View style={styles.groupHeaderRow} wrap={false}>
                <Text style={styles.groupHeaderTitle}>{cat.label}</Text>
                <Text style={styles.groupHeaderBadge}>
                  {cat.totalExecutions} {cat.totalExecutions === 1 ? 'execução' : 'execuções'} - {cat.uniqueHymns} {cat.uniqueHymns === 1 ? 'título' : 'títulos'}
                </Text>
              </View>
              {cat.items.length > 0 ? (
                <PdfTable columns={hymnCategoryColumns} data={cat.items} fixedHeader />
              ) : (
                <View style={styles.emptyGroupBox} wrap={false}>
                  <Text style={styles.emptyGroupText}>
                    Nenhum hino registrado na categoria {cat.label} neste período.
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {options.includeHymnHistory && (
        <View style={globalStyles.section}>
          <View style={globalStyles.sectionHeader} wrap={false}>
            <Text style={globalStyles.sectionTitle}>3. Programação Musical por Reunião</Text>
            <Text style={globalStyles.sectionSubtitle}>
              {hymns.meetingHistory.length} {hymns.meetingHistory.length === 1 ? 'reunião' : 'reuniões'}
            </Text>
          </View>
          <PdfTable
            columns={hymnHistoryColumns}
            data={hymns.meetingHistory}
            fixedHeader
          />
        </View>
      )}
    </>
  );
}

interface SacramentalIndicatorsPdfProps {
  data: SacramentalReportData;
  generationDate: string;
}

export const SacramentalIndicatorsPdf = ({
  data,
  generationDate,
}: SacramentalIndicatorsPdfProps) => {
  const reportType =
    data.scope === 'participation'
      ? 'PARTICIPAÇÃO NAS REUNIÕES SACRAMENTAIS'
      : data.scope === 'hymns'
        ? 'HINOS NAS REUNIÕES SACRAMENTAIS'
        : 'RELATÓRIO DE ATAS: PARTICIPAÇÃO E HINOS';

  return (
    <Document
      title={`${reportType} - ${data.unitName} (${data.periodLabel})`}
      author="Contagem+"
    >
      {(data.scope === 'participation' || data.scope === 'complete') && (
        <Page size="A4" style={globalStyles.page}>
          <PdfHeader
            unitName={data.unitName}
            periodLabel={data.periodLabel}
            generationDate={generationDate}
            reportType={reportType}
            fixed
          />
          <ParticipationSectionContent data={data} />
          <PdfFooter title="Contagem+ - Relatório de Reuniões Sacramentais" />
        </Page>
      )}

      {(data.scope === 'hymns' || data.scope === 'complete') && (
        <Page size="A4" style={globalStyles.page}>
          <PdfHeader
            unitName={data.unitName}
            periodLabel={data.periodLabel}
            generationDate={generationDate}
            reportType={reportType}
            fixed
          />
          <HymnsSectionContent data={data} />
          <PdfFooter title="Contagem+ - Relatório de Reuniões Sacramentais" />
        </Page>
      )}
    </Document>
  );
};

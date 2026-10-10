import React from 'react';
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { SacramentalMeetingRecord } from '@/lib/types';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface SacramentalAtaPdfProps {
  ata: SacramentalMeetingRecord;
  mode?: 'standard' | 'simplified';
}

function formatAtaDate(dateStr?: string) {
  if (!dateStr) return '';
  try {
    const safeStr = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
    return format(parseISO(safeStr), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  } catch {
    return dateStr;
  }
}

function parseHymnInfo(num?: string | number | null, name?: string | null) {
  let resolvedNumber = num ? String(num).trim() : '';
  let resolvedTitle = name ? String(name).trim() : '';
  
  if (!resolvedNumber && resolvedTitle) {
    const match = resolvedTitle.match(/^(?:n[º°.]?\s*)?(\d+)\s*[-–—]\s*(.*)$/i);
    if (match) {
      resolvedNumber = match[1];
      resolvedTitle = match[2].trim();
    }
  }
  return { number: resolvedNumber, title: resolvedTitle };
}

function formatHymn(num?: string | number | null, name?: string | null) {
  const { number, title } = parseHymnInfo(num, name);
  if (number && title) return `Nº ${number} — ${title}`;
  if (number) return `Nº ${number}`;
  if (title) return title;
  return '—';
}

function formatSpeakerTime(expectedTime?: string) {
  if (!expectedTime) return '';
  const numMatch = expectedTime.match(/\d+/);
  if (numMatch) {
    const val = parseInt(numMatch[0], 10);
    if (val > 0) return ` (${val} min.)`;
  }
  const clean = expectedTime.replace(/minutos?/gi, '').replace(/min\.?/gi, '').trim();
  if (clean && clean !== '0') return ` (${clean} min.)`;
  return '';
}

// -------------------------------------------------------------
// ESTILOS: MODELO PADRÃO (Layout editorial executivo balanceado)
// -------------------------------------------------------------
const standardStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 32,
    paddingHorizontal: 38,
    backgroundColor: '#FFFFFF',
    fontFamily: 'Helvetica',
    fontSize: 9.5,
    color: '#0F172A',
    lineHeight: 1.4,
  },
  headerContainer: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2d48',
    paddingBottom: 7,
    marginBottom: 10,
  },
  subHeaderBadge: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#0D9488',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
    color: '#0c2d48',
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 1,
    marginBottom: 4,
  },
  metaText: {
    fontSize: 9.5,
    color: '#334155',
    fontFamily: 'Helvetica-Bold',
  },
  fastBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 3,
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#92400E',
  },
  leadersGrid: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 5,
    padding: 6,
    marginTop: 4,
  },
  leaderCol: {
    flex: 1,
  },
  leaderLabel: {
    fontSize: 7.2,
    fontFamily: 'Helvetica-Bold',
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 1.5,
  },
  leaderName: {
    fontSize: 10.8,
    fontFamily: 'Helvetica-Bold',
    color: '#0F172A',
  },
  section: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: '#0c2d48',
    textTransform: 'uppercase',
    borderBottomWidth: 1.2,
    borderBottomColor: '#CBD5E1',
    paddingBottom: 2.5,
    marginBottom: 5,
  },
  grid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItem: {
    width: '50%',
    paddingRight: 10,
    marginBottom: 4.5,
  },
  itemLabel: {
    fontSize: 7.2,
    fontFamily: 'Helvetica-Bold',
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 1.5,
  },
  itemValue: {
    fontSize: 9.5,
    color: '#0F172A',
  },
  itemValueBold: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: '#0F172A',
  },
  textBox: {
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 2.5,
    borderLeftColor: '#0c2d48',
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 4,
  },
  quoteBox: {
    backgroundColor: '#F0FDFA',
    borderLeftWidth: 2,
    borderLeftColor: '#0D9488',
    paddingHorizontal: 5,
    paddingVertical: 3.5,
    borderRadius: 3,
    fontFamily: 'Helvetica-Oblique',
    fontSize: 7.8,
    color: '#134E4A',
    marginTop: 2.5,
    marginBottom: 2.5,
    lineHeight: 1.35,
  },
  bulletItem: {
    flexDirection: 'row',
    marginBottom: 2.5,
  },
  bulletDot: {
    width: 9,
    fontSize: 9,
    color: '#0D9488',
    fontFamily: 'Helvetica-Bold',
  },
  bulletContent: {
    flex: 1,
    fontSize: 9.5,
    color: '#1E293B',
    lineHeight: 1.38,
  },
  footer: {
    position: 'absolute',
    bottom: 14,
    left: 38,
    right: 38,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 4,
  },
  footerText: {
    fontSize: 8,
    color: '#64748B',
  },
});

// -------------------------------------------------------------
// ESTILOS: MODELO SIMPLIFICADO / PÚLPITO (Alta Legibilidade A4)
// -------------------------------------------------------------
const simplifiedStyles = StyleSheet.create({
  page: {
    paddingTop: 26,
    paddingBottom: 30,
    paddingHorizontal: 34,
    backgroundColor: '#FFFFFF',
    fontFamily: 'Helvetica',
    fontSize: 11,
    color: '#000000',
    lineHeight: 1.45,
  },
  headerContainer: {
    borderBottomWidth: 1.8,
    borderBottomColor: '#000000',
    paddingBottom: 7,
    marginBottom: 10,
  },
  subHeaderBadge: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
    marginBottom: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 1,
    marginBottom: 5,
  },
  metaText: {
    fontSize: 11.5,
    color: '#000000',
    fontFamily: 'Helvetica-Bold',
  },
  fastBadge: {
    borderWidth: 1.2,
    borderColor: '#000000',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 3,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
  },
  leadersGrid: {
    flexDirection: 'row',
    borderTopWidth: 1.2,
    borderTopColor: '#000000',
    paddingTop: 5,
    marginTop: 3,
  },
  leaderCol: {
    flex: 1,
  },
  leaderLabel: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    color: '#1E293B',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  leaderName: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
  },
  section: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 12.5,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
    textTransform: 'uppercase',
    borderBottomWidth: 1.5,
    borderBottomColor: '#000000',
    paddingBottom: 3,
    marginBottom: 6,
  },
  grid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItem: {
    width: '50%',
    paddingRight: 10,
    marginBottom: 5,
  },
  itemLabel: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    color: '#1E293B',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  itemValue: {
    fontSize: 11.5,
    color: '#000000',
  },
  itemValueBold: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
  },
  textBox: {
    borderLeftWidth: 2.5,
    borderLeftColor: '#000000',
    paddingLeft: 6,
    paddingVertical: 3,
  },
  quoteBox: {
    borderLeftWidth: 2,
    borderLeftColor: '#000000',
    paddingLeft: 6,
    paddingVertical: 3,
    fontFamily: 'Helvetica-Oblique',
    fontSize: 9.5,
    color: '#000000',
    marginTop: 3,
    marginBottom: 3,
  },
  bulletItem: {
    flexDirection: 'row',
    marginBottom: 3.5,
  },
  bulletDot: {
    width: 12,
    fontSize: 12,
    color: '#000000',
    fontFamily: 'Helvetica-Bold',
  },
  bulletContent: {
    flex: 1,
    fontSize: 11.5,
    color: '#000000',
    lineHeight: 1.35,
  },
  footer: {
    position: 'absolute',
    bottom: 12,
    left: 34,
    right: 34,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 4,
  },
  footerText: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
  },
});

interface AssuntoItem {
  id: string;
  primary: string;
  secondary?: string;
  fullText?: string;
}

interface AssuntoBlock {
  key: string;
  title: string;
  items: AssuntoItem[];
  quote?: string;
}

export const SacramentalAtaPdf = ({ ata, mode = 'standard' }: SacramentalAtaPdfProps) => {
  const isSimplified = mode === 'simplified';
  const styles = isSimplified ? simplifiedStyles : standardStyles;

  const unitName = ata.groupName || ata.unitName || 'Unidade';

  // Montagem dos blocos dinâmicos de assuntos
  const assuntosBlocks: AssuntoBlock[] = [];

  if (ata.releases && ata.releases.length > 0) {
    assuntosBlocks.push({
      key: 'releases',
      title: 'Desobrigações',
      items: ata.releases.map(r => ({
        id: r.id,
        primary: r.person,
        secondary: r.calling,
        fullText: `${r.person} está sendo ${r.gender === 'F' ? 'desobrigada' : 'desobrigado'} como ${r.calling}.`
      })),
      quote: '“Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.”'
    });
  }

  if (ata.sustainings && ata.sustainings.length > 0) {
    assuntosBlocks.push({
      key: 'sustainings',
      title: 'Apoios',
      items: ata.sustainings.map(s => ({
        id: s.id,
        primary: s.person,
        secondary: s.calling,
        fullText: `${s.person} foi ${s.gender === 'F' ? 'chamada' : 'chamado'} para servir como ${s.calling}.`
      })),
      quote: '“Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.”'
    });
  }

  if (ata.ordinations && ata.ordinations.length > 0) {
    assuntosBlocks.push({
      key: 'ordinations',
      title: 'Ordenações ao Sacerdócio Aarônico',
      items: ata.ordinations.map(o => ({
        id: o.id,
        primary: o.name,
        secondary: o.office,
        fullText: `É proposto que ${o.name} receba o Sacerdócio Aarônico e seja ordenado ao ofício de ${o.office}.`
      })),
      quote: '“Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.”'
    });
  }

  if (ata.welcomes && ata.welcomes.length > 0) {
    assuntosBlocks.push({
      key: 'welcomes',
      title: 'Boas-vindas a Novos Membros',
      items: ata.welcomes.map(w => {
        const category = w.type === 'novo_membro' ? 'Recém-Converso (Batismo)' : 'Mudança para a Ala';
        return {
          id: w.id,
          primary: w.personFamily,
          secondary: category,
          fullText: w.finalGeneratedText || `Gostaríamos de dar as boas-vindas a ${w.personFamily}, que passou a fazer parte de nossa unidade.`
        };
      }),
      quote: ata.welcomeSupportText ? `“${ata.welcomeSupportText}”` : '“Aqueles que desejarem demonstrar apoio, manifestem-se.”'
    });
  }

  const hasAssuntos = assuntosBlocks.length > 0;
  const numAssuntos = assuntosBlocks.length;

  let stepCounter = 1;
  stepCounter++; // 1 reservado para identificação de liderança no topo
  const stepAbertura = stepCounter++;
  const stepAssuntos = hasAssuntos ? stepCounter++ : null;
  const stepSacramento = stepCounter++;
  const stepMensagens = stepCounter++;
  const hasMusicaEspecial = Boolean(ata.specialHymn || ata.specialHymnNumber);
  const stepEncerramento = stepCounter++;

  // Estilo de coluna dinâmica para a seção 3
  const getAssuntoColumnWidth = () => {
    if (numAssuntos === 1) return '100%';
    if (numAssuntos === 2) return '48.5%';
    if (numAssuntos === 3) {
      if (isSimplified || ata.simplifiedAffairs) return '31.5%';
      return '48.5%'; // No modelo padrão completo com citações, 48.5% evita quebras feias de texto
    }
    return '48.5%'; // 4 blocos em grid 2x2
  };

  const getAssuntoBlockMarginBottom = () => {
    if (numAssuntos > 3) return 6;
    if (!isSimplified && !ata.simplifiedAffairs && numAssuntos === 3) return 6;
    return 0;
  };

  return (
    <Document title={`Ata Sacramental - ${unitName}`}>
      <Page size="A4" style={styles.page} wrap>
        
        {/* CABEÇALHO */}
        <View style={styles.headerContainer}>
          <Text style={styles.subHeaderBadge}>
            A Igreja de Jesus Cristo dos Santos dos Últimos Dias
          </Text>
          <Text style={styles.title}>Reunião Sacramental</Text>
          
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {unitName} • {formatAtaDate(ata.date)} • {ata.time || '10:00'}
            </Text>
            {ata.isFastAndTestimony && (
              <Text style={styles.fastBadge}>Domingo de Jejum e Testemunhos</Text>
            )}
          </View>

          {/* LIDERANÇA PRESIDIDA / DIRIGIDA */}
          <View style={styles.leadersGrid}>
            <View style={styles.leaderCol}>
              <Text style={styles.leaderLabel}>Presidida por</Text>
              <Text style={styles.leaderName}>{ata.presidedBy || '—'}</Text>
            </View>
            <View style={styles.leaderCol}>
              <Text style={styles.leaderLabel}>Dirigida por</Text>
              <Text style={styles.leaderName}>{ata.conductedBy || '—'}</Text>
            </View>
          </View>
        </View>

        {/* SEÇÃO 2: ABERTURA */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>{stepAbertura}. Abertura</Text>
          
          <View style={styles.grid2Col}>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Hino de Abertura</Text>
              <Text style={styles.itemValueBold}>{formatHymn(ata.openingHymnNumber, ata.openingHymn)}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Oração de Abertura</Text>
              <Text style={styles.itemValueBold}>{ata.openingPrayer || '—'}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Regente</Text>
              <Text style={styles.itemValueBold}>{ata.chorister || '—'}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Pianista / Organista</Text>
              <Text style={styles.itemValueBold}>{ata.organist || '—'}</Text>
            </View>
          </View>

          {/* BOAS-VINDAS E ANÚNCIOS DIVIDIDOS EM 2 COLUNAS LADO A LADO */}
          {(ata.welcomeAndAcknowledgments || ata.announcements) ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }}>
              {ata.welcomeAndAcknowledgments && ata.announcements ? (
                <>
                  <View style={[{ width: '48.5%' }, !isSimplified ? standardStyles.textBox : styles.textBox]}>
                    <Text style={styles.itemLabel}>Boas-vindas e Reconhecimentos</Text>
                    <Text style={styles.itemValue}>{ata.welcomeAndAcknowledgments}</Text>
                  </View>
                  <View style={[{ width: '48.5%' }, !isSimplified ? standardStyles.textBox : styles.textBox]}>
                    <Text style={styles.itemLabel}>Anúncios</Text>
                    <Text style={styles.itemValue}>{ata.announcements}</Text>
                  </View>
                </>
              ) : (
                <View style={[{ width: '100%' }, !isSimplified ? standardStyles.textBox : styles.textBox]}>
                  <Text style={styles.itemLabel}>
                    {ata.welcomeAndAcknowledgments ? 'Boas-vindas e Reconhecimentos' : 'Anúncios'}
                  </Text>
                  <Text style={styles.itemValue}>
                    {ata.welcomeAndAcknowledgments || ata.announcements}
                  </Text>
                </View>
              )}
            </View>
          ) : null}
        </View>

        {/* SEÇÃO 3: ASSUNTOS DA ALA E DA ESTACA EM COLUNAS DINÂMICAS LADO A LADO */}
        {hasAssuntos && (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>{stepAssuntos}. Assuntos da Ala e da Estaca</Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              {assuntosBlocks.map((block) => (
                <View 
                  key={block.key} 
                  style={{ 
                    width: getAssuntoColumnWidth(), 
                    marginBottom: getAssuntoBlockMarginBottom() 
                  }}
                >
                  <Text style={[styles.itemLabel, { color: isSimplified ? '#1E293B' : '#0D9488', marginBottom: 2.5 }]}>
                    {block.title}
                  </Text>

                  {block.items.map((item) => (
                    <View key={item.id} style={styles.bulletItem}>
                      <Text style={styles.bulletDot}>•</Text>
                      {isSimplified || ata.simplifiedAffairs ? (
                        <Text style={styles.bulletContent}>
                          <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: isSimplified ? 13.5 : 10.5, color: '#0F172A' }}>
                            {item.primary}
                          </Text>
                          {item.secondary ? (
                            <Text style={{ fontSize: isSimplified ? 11.5 : 9.5, color: isSimplified ? '#000000' : '#475569' }}>
                              {` — ${item.secondary}`}
                            </Text>
                          ) : ''}
                        </Text>
                      ) : (
                        <Text style={styles.bulletContent}>
                          {item.fullText}
                        </Text>
                      )}
                    </View>
                  ))}

                  {!isSimplified && !ata.simplifiedAffairs && block.quote && (
                    <Text style={standardStyles.quoteBox}>
                      {block.quote}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* SEÇÃO 4: SACRAMENTO (APENAS O HINO SACRAMENTAL) */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>{stepSacramento}. Sacramento</Text>
          <View style={!isSimplified ? { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 5 } : {}}>
            <Text style={styles.itemLabel}>Hino Sacramental</Text>
            <Text style={styles.itemValueBold}>{formatHymn(ata.sacramentHymnNumber, ata.sacramentHymn)}</Text>
          </View>
        </View>

        {/* SEÇÃO 5: MENSAGENS DO EVANGELHO / TESTEMUNHOS */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>
            {stepMensagens}. {ata.isFastAndTestimony ? 'Testemunhos' : 'Mensagens do Evangelho'}
          </Text>

          {/* MÚSICA ESPECIAL ANTES DAS MENSAGENS (SE CONFIGURADA) */}
          {hasMusicaEspecial && ata.specialHymnAfterMessageIndex === -1 && (
            <View style={!isSimplified ? { backgroundColor: '#F8FAFC', padding: 5, borderRadius: 4, marginBottom: 5 } : { marginBottom: 5 }} wrap={false}>
              <Text style={styles.itemLabel}>Música Especial (Antes dos Discursos)</Text>
              <Text style={styles.itemValueBold}>{formatHymn(ata.specialHymnNumber, ata.specialHymn)}</Text>
            </View>
          )}

          {ata.isFastAndTestimony ? (
            <View style={!isSimplified ? standardStyles.textBox : styles.textBox} wrap={false}>
              <Text style={styles.itemValue}>
                Reunião de Jejum e Testemunhos: Tempo reservado para testemunhos voluntários da congregação sob a direção do dirigente da reunião.
              </Text>
            </View>
          ) : (
            <View>
              {ata.messages && ata.messages.length > 0 ? (
                ata.messages.map((m, idx) => {
                  const showSpecialAfter = hasMusicaEspecial && ata.specialHymnAfterMessageIndex === idx;
                  const timeLabel = formatSpeakerTime(m.expectedTime);
                  return (
                    <View key={m.id} style={{ marginBottom: isSimplified ? 4 : 4.5 }} wrap={false}>
                      <View style={styles.bulletItem}>
                        <Text style={styles.bulletDot}>•</Text>
                        <Text style={styles.bulletContent}>
                          <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: isSimplified ? 13.5 : 10.5, color: '#0F172A' }}>
                            {m.person || 'Discursante a definir'}
                          </Text>
                          {timeLabel ? (
                            <Text style={{ color: isSimplified ? '#1E293B' : '#64748B', fontSize: isSimplified ? 11 : 9 }}>
                              {timeLabel}
                            </Text>
                          ) : null}
                          {m.theme ? (
                            <Text style={{ fontSize: isSimplified ? 11.5 : 9.5, color: isSimplified ? '#000000' : '#334155' }}>
                              {` — Tema: \u201C${m.theme}\u201D`}
                            </Text>
                          ) : null}
                        </Text>
                      </View>

                      {showSpecialAfter && (
                        <View style={!isSimplified ? { backgroundColor: '#F8FAFC', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, marginLeft: 14, marginTop: 3, marginBottom: 3 } : { marginLeft: 14, marginTop: 3, marginBottom: 3 }} wrap={false}>
                          <Text style={styles.itemLabel}>Música Especial / Intermediária</Text>
                          <Text style={styles.itemValueBold}>
                            {formatHymn(ata.specialHymnNumber, ata.specialHymn)}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={[styles.itemValue, { fontStyle: 'italic', color: '#64748B' }]}>
                  Nenhuma mensagem registrada antecipadamente.
                </Text>
              )}
            </View>
          )}
        </View>

        {/* SEÇÃO 6: ENCERRAMENTO */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>{stepEncerramento}. Encerramento</Text>
          
          {ata.closingMessage ? (
            <View style={[!isSimplified ? standardStyles.textBox : styles.textBox, { marginBottom: 5 }]}>
              <Text style={styles.itemLabel}>Última Mensagem / Testemunho</Text>
              <Text style={styles.itemValue}>{ata.closingMessage}</Text>
            </View>
          ) : null}

          <View style={styles.grid2Col}>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Último Hino</Text>
              <Text style={styles.itemValueBold}>{formatHymn(ata.closingHymnNumber, ata.closingHymn)}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.itemLabel}>Oração de Encerramento</Text>
              <Text style={styles.itemValueBold}>{ata.closingPrayer || '—'}</Text>
            </View>
          </View>
        </View>

        {/* RODAPÉ COM NUMERAÇÃO AUTOMÁTICA */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            Ata da Reunião Sacramental • {unitName}
          </Text>
          <Text 
            style={styles.footerText} 
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} 
          />
        </View>

      </Page>
    </Document>
  );
};

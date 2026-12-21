import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  headerContainer: {
    marginBottom: 10,
  },
  topStripe: {
    height: 2.5,
    backgroundColor: theme.colors.primary,
    marginBottom: 6,
    borderRadius: 1,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
  },
  leftCol: {
    flex: 1,
    paddingRight: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  appName: {
    fontSize: 12.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    letterSpacing: 0.5,
  },
  appSub: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
    marginLeft: 6,
  },
  reportTypeBadge: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  subtitleBadge: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginTop: 2,
  },
  rightCol: {
    alignItems: 'flex-end',
    maxWidth: '48%',
  },
  unitName: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
    textAlign: 'right',
  },
  period: {
    fontSize: 8,
    color: theme.colors.textBody,
    marginBottom: 1,
    textAlign: 'right',
  },
  dateValue: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    textAlign: 'right',
  }
});

interface PdfHeaderProps {
  unitName: string;
  periodLabel: string;
  generationDate: string;
  reportType?: string;
  subtitle?: string;
  fixed?: boolean;
  accentColor?: string;
}

export const PdfHeader = ({
  unitName,
  periodLabel,
  generationDate,
  reportType,
  subtitle,
  fixed,
  accentColor = theme.colors.primary,
}: PdfHeaderProps) => (
  <View style={[styles.headerContainer, fixed ? { position: 'absolute', top: 18, left: 36, right: 36 } : undefined]} fixed={fixed}>
    <View style={[styles.topStripe, { backgroundColor: accentColor }]} />
    <View style={styles.headerContent}>
      <View style={styles.leftCol}>
        <View style={styles.brandRow}>
          <Text style={styles.appName}>CONTAGEM+</Text>
          <Text style={styles.appSub}>• Acompanhamento Congregacional</Text>
        </View>
        {Boolean(reportType) && (
          <Text style={[styles.reportTypeBadge, { color: accentColor }]}>{reportType}</Text>
        )}
        {Boolean(subtitle) && <Text style={styles.subtitleBadge}>{subtitle}</Text>}
      </View>
      <View style={styles.rightCol}>
        <Text style={styles.unitName}>{unitName}</Text>
        <Text style={styles.period}>{periodLabel}</Text>
        <Text style={styles.dateValue}>Emitido em {generationDate}</Text>
      </View>
    </View>
  </View>
);


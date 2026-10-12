import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  headerContainer: {
    marginBottom: 14,
  },
  topStripe: {
    height: 2.5,
    backgroundColor: theme.colors.primary,
    marginBottom: 8,
    borderRadius: 1,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 8,
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
  },
  leftCol: {
    flex: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  appName: {
    fontSize: 13,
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
    letterSpacing: 0.8,
    marginTop: 2,
  },
  rightCol: {
    alignItems: 'flex-end',
  },
  unitName: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  period: {
    fontSize: 8,
    color: theme.colors.textBody,
    marginBottom: 1,
  },
  dateValue: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  }
});

interface PdfHeaderProps {
  unitName: string;
  periodLabel: string;
  generationDate: string;
  reportType?: string;
  fixed?: boolean;
}

export const PdfHeader = ({ unitName, periodLabel, generationDate, reportType, fixed }: PdfHeaderProps) => (
  <View style={[styles.headerContainer, fixed ? { position: 'absolute', top: 20, left: 36, right: 36 } : undefined]} fixed={fixed}>
    <View style={styles.topStripe} />
    <View style={styles.headerContent}>
      <View style={styles.leftCol}>
        <View style={styles.brandRow}>
          <Text style={styles.appName}>CONTAGEM+</Text>
          <Text style={styles.appSub}>• Acompanhamento Congregacional</Text>
        </View>
        {Boolean(reportType) && <Text style={styles.reportTypeBadge}>{reportType}</Text>}
      </View>
      <View style={styles.rightCol}>
        <Text style={styles.unitName}>{unitName}</Text>
        <Text style={styles.period}>{periodLabel}</Text>
        <Text style={styles.dateValue}>Emitido em {generationDate}</Text>
      </View>
    </View>
  </View>
);


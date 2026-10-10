import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 32,
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.primary,
    paddingBottom: 16,
  },
  leftCol: {
    flex: 1,
  },
  rightCol: {
    alignItems: 'flex-end',
  },
  appName: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  unitName: {
    fontSize: 24,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 4,
  },
  period: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  dateLabel: {
    fontSize: 8,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  dateValue: {
    fontSize: 10,
    color: theme.colors.textDark,
  }
});

interface PdfHeaderProps {
  unitName: string;
  periodLabel: string;
  generationDate: string;
  fixed?: boolean;
}

export const PdfHeader = ({ unitName, periodLabel, generationDate, fixed }: PdfHeaderProps) => (
  <View style={[styles.header, fixed ? { position: 'absolute', top: 40, left: 40, right: 40 } : {}]} fixed={fixed}>
    <View style={styles.leftCol}>
      <Text style={styles.appName}>Contagem+</Text>
      <Text style={styles.unitName}>{unitName}</Text>
      <Text style={styles.period}>{periodLabel}</Text>
    </View>
    <View style={styles.rightCol}>
      <Text style={styles.dateLabel}>Gerado em</Text>
      <Text style={styles.dateValue}>{generationDate}</Text>
    </View>
  </View>
);

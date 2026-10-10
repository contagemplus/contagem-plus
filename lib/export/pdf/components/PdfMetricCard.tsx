import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: theme.colors.background,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: 10,
  },
  lastCard: {
    marginRight: 0,
  },
  label: {
    fontSize: 9,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  value: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
  },
  subtext: {
    fontSize: 8,
    color: theme.colors.textMuted,
    marginTop: 4,
  }
});

interface PdfMetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  isLast?: boolean;
}

export const PdfMetricCard = ({ label, value, subtext, isLast }: PdfMetricCardProps) => (
  <View style={[styles.card, isLast ? styles.lastCard : undefined]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
    {Boolean(subtext) && <Text style={styles.subtext}>{subtext}</Text>}
  </View>
);

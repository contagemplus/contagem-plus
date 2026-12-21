import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    marginRight: 8,
  },
  lastCard: {
    marginRight: 0,
  },
  label: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  value: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  subtext: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  },

  // Stat Strip
  stripContainer: {
    flexDirection: 'row',
    backgroundColor: theme.colors.background,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    marginBottom: 10,
  },
  stripItem: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRightWidth: 0.75,
    borderRightColor: theme.colors.borderLight,
  },
  stripItemLast: {
    borderRightWidth: 0,
  },
  stripLabel: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  stripValue: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  stripSubtext: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 2,
  }
});

export interface PdfMetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  isLast?: boolean;
  highlight?: boolean;
  accentColor?: string;
}

export const PdfMetricCard = ({
  label,
  value,
  subtext,
  isLast,
  highlight,
  accentColor = theme.colors.primary,
}: PdfMetricCardProps) => (
  <View style={[styles.card, isLast ? styles.lastCard : undefined, highlight ? { borderLeftWidth: 2.5, borderLeftColor: accentColor } : undefined]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={[styles.value, highlight ? { color: accentColor } : undefined]}>{value}</Text>
    {Boolean(subtext) && <Text style={styles.subtext}>{subtext}</Text>}
  </View>
);

export interface StatStripItem {
  label: string;
  value: string | number;
  subtext?: string;
  highlight?: boolean;
}

export const PdfStatStrip = ({
  items,
  accentColor = theme.colors.primary,
}: {
  items: StatStripItem[];
  accentColor?: string;
}) => (
  <View style={styles.stripContainer}>
    {items.map((item, idx) => {
      const isLast = idx === items.length - 1;
      return (
        <View key={idx} style={[styles.stripItem, isLast ? styles.stripItemLast : undefined]}>
          <Text style={styles.stripLabel}>{item.label}</Text>
          <Text style={[styles.stripValue, item.highlight ? { color: accentColor } : undefined]}>
            {item.value}
          </Text>
          {Boolean(item.subtext) && <Text style={styles.stripSubtext}>{item.subtext}</Text>}
        </View>
      );
    })}
  </View>
);


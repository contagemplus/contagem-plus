import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  segmentedContainer: {
    marginBottom: 8,
  },
  barTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.borderLight,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 5,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  legendText: {
    fontSize: 6.5,
    color: theme.colors.textBody,
  },
  miniTrack: {
    width: '100%',
    height: 5,
    borderRadius: 2.5,
    backgroundColor: theme.colors.borderLight,
    overflow: 'hidden',
    flexDirection: 'row',
  },
});

export interface ConstancySegment {
  label: string;
  count: number;
  color: string;
}

export const PdfSegmentedBar = ({ segments }: { segments: ConstancySegment[] }) => {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.count), 0);

  return (
    <View style={styles.segmentedContainer} wrap={false}>
      <View style={styles.barTrack}>
        {total > 0 &&
          segments.map((seg) => {
            const pct = (Math.max(0, seg.count) / total) * 100;
            if (pct <= 0) return null;
            return (
              <View
                key={seg.label}
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  backgroundColor: seg.color,
                }}
              />
            );
          })}
      </View>
      <View style={styles.legendRow}>
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <View key={seg.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: seg.color }]} />
              <Text style={styles.legendText}>
                {seg.label}: {seg.count} ({pct}%)
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

export const PdfMiniProgressBar = ({
  percentage,
  color = theme.colors.primary,
}: {
  percentage: number;
  color?: string;
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  return (
    <View style={styles.miniTrack}>
      {clamped > 0 && (
        <View
          style={{
            width: `${clamped}%`,
            height: '100%',
            backgroundColor: color,
          }}
        />
      )}
    </View>
  );
};

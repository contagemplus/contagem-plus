import React from 'react';
import { View, Text, StyleSheet, Svg, Rect } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    backgroundColor: theme.colors.background,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3.5,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderHairline,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  labelCol: {
    width: '32%',
    paddingRight: 6,
  },
  labelText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  badgeText: {
    fontSize: 6,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  barCol: {
    width: '40%',
    paddingHorizontal: 4,
  },
  valueCol: {
    width: '28%',
    paddingLeft: 6,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'baseline',
    gap: 4,
  },
  mainValue: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  diffText: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
  },
  secondaryText: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  },
  emptyBox: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: theme.colors.background,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
  },
});

export interface HorizontalBarItem {
  label: string;
  value: number;
  diff?: number | null;
  secondaryText?: string;
  badge?: string;
}

interface PdfHorizontalBarChartProps {
  items: HorizontalBarItem[];
  accentColor?: string;
  maxValue?: number;
  emptyMessage?: string;
}

export const PdfHorizontalBarChart = ({
  items,
  accentColor = theme.colors.stakePrimary,
  maxValue,
  emptyMessage = 'Nenhuma unidade encontrada no período.',
}: PdfHorizontalBarChartProps) => {
  if (!items || items.length === 0) {
    return (
      <View style={styles.emptyBox} wrap={false}>
        <Text style={styles.emptyText}>{emptyMessage}</Text>
      </View>
    );
  }

  const computedMax = Math.max(maxValue ?? Math.max(...items.map((i) => i.value), 1), 1);

  return (
    <View style={styles.wrapper}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        const ratio = Math.max(0, Math.min(1, item.value / computedMax));
        const fillWidth = item.value > 0 ? Math.max(4, Math.round(ratio * 200)) : 0;

        let diffColor = theme.colors.textMuted;
        let diffStr = '';
        if (item.diff !== undefined && item.diff !== null) {
          diffStr = `${item.diff > 0 ? '+' : ''}${item.diff}%`;
          if (item.diff > 0) diffColor = theme.colors.success;
          else if (item.diff < 0) diffColor = theme.colors.error;
        }

        return (
          <View
            key={`${item.label}-${idx}`}
            style={[styles.row, isLast ? styles.rowLast : undefined]}
            wrap={false}
          >
            <View style={styles.labelCol}>
              <Text style={styles.labelText}>{item.label}</Text>
              {Boolean(item.badge) && <Text style={styles.badgeText}>{item.badge}</Text>}
            </View>

            <View style={styles.barCol}>
              <Svg width="100%" height={10} viewBox="0 0 200 10">
                <Rect
                  x={0}
                  y={2}
                  width={200}
                  height={6}
                  rx={3}
                  fill={theme.colors.borderLight}
                />
                {fillWidth > 0 && (
                  <Rect
                    x={0}
                    y={2}
                    width={fillWidth}
                    height={6}
                    rx={3}
                    fill={accentColor}
                  />
                )}
              </Svg>
            </View>

            <View style={styles.valueCol}>
              <Text style={styles.mainValue}>{item.value}</Text>
              {diffStr !== '' && (
                <Text style={[styles.diffText, { color: diffColor }]}>{diffStr}</Text>
              )}
              {Boolean(item.secondaryText) && (
                <Text style={styles.secondaryText}>{item.secondaryText}</Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

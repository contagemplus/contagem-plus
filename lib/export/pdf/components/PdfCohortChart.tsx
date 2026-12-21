import React from 'react';
import { View, Text, StyleSheet, Svg, Rect, Line } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  legendGroup: {
    flexDirection: 'row',
    alignItems: 'center',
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
    marginRight: 3,
  },
  legendText: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  },
  svgFrame: {
    position: 'relative',
    width: '100%',
  },
  topOverlay: {
    position: 'absolute',
    alignItems: 'center',
  },
  topLabel: {
    fontSize: 6,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  xAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 2,
  },
  xAxisSlot: {
    flex: 1,
    alignItems: 'center',
  },
  xAxisText: {
    fontSize: 6,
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
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
  },
});

export interface CohortBarPoint {
  label: string;
  totalBaptized: number;
  activeCount: number;
  inactiveCount: number;
  retentionRate: number;
}

interface PdfCohortChartProps {
  cohorts: CohortBarPoint[];
  emptyMessage?: string;
}

export const PdfCohortChart = ({
  cohorts,
  emptyMessage = 'Nenhum batismo registrado nas coortes mensais deste recorte.',
}: PdfCohortChartProps) => {
  if (!cohorts || cohorts.length === 0) {
    return (
      <View style={styles.emptyBox} wrap={false}>
        <Text style={styles.emptyText}>{emptyMessage}</Text>
      </View>
    );
  }

  // Limita a até 12 coortes mais recentes para legibilidade em folha A4
  const items = cohorts.slice(-12);
  const svgWidth = 520;
  const svgHeight = 96;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 4;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const plotBottom = padTop + plotH;

  const maxTotal = Math.max(...items.map((c) => c.totalBaptized), 1);
  const yMax = Math.max(1, Math.ceil(maxTotal * 1.15));
  const slotW = plotW / items.length;
  const barW = Math.min(24, Math.max(10, slotW * 0.56));

  return (
    <View style={styles.wrapper} wrap={false}>
      <View style={styles.legendRow}>
        <View style={styles.legendGroup}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.colors.success }]} />
            <Text style={styles.legendText}>Ativos</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.colors.error }]} />
            <Text style={styles.legendText}>Inativos</Text>
          </View>
        </View>
        <Text style={styles.legendText}>Batizados por mês de batismo</Text>
      </View>

      <View style={styles.svgFrame}>
        <Svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
          <Line
            x1={padLeft}
            y1={plotBottom}
            x2={svgWidth - padRight}
            y2={plotBottom}
            stroke={theme.colors.border}
            strokeWidth={0.8}
          />
          <Line
            x1={padLeft}
            y1={padTop}
            x2={svgWidth - padRight}
            y2={padTop}
            stroke={theme.colors.borderHairline}
            strokeWidth={0.5}
          />

          {items.map((c, idx) => {
            const slotX = padLeft + idx * slotW;
            const barX = slotX + (slotW - barW) / 2;
            const totalH =
              c.totalBaptized > 0 ? Math.max(4, (c.totalBaptized / yMax) * plotH) : 0;
            const activeH =
              c.totalBaptized > 0 ? (c.activeCount / c.totalBaptized) * totalH : 0;
            const inactiveH = Math.max(0, totalH - activeH);

            const activeY = plotBottom - activeH;
            const inactiveY = plotBottom - totalH;

            return (
              <React.Fragment key={`cohort-${idx}`}>
                {activeH > 0 && (
                  <Rect
                    x={barX}
                    y={activeY}
                    width={barW}
                    height={activeH}
                    rx={inactiveH > 0 ? 0 : 2}
                    fill={theme.colors.success}
                  />
                )}
                {inactiveH > 0 && (
                  <Rect
                    x={barX}
                    y={inactiveY}
                    width={barW}
                    height={inactiveH}
                    rx={1.5}
                    fill={theme.colors.error}
                  />
                )}
              </React.Fragment>
            );
          })}
        </Svg>

        {items.map((c, idx) => {
          const leftPct = ((padLeft + idx * slotW) / svgWidth) * 100;
          const widthPct = (slotW / svgWidth) * 100;
          const totalH =
            c.totalBaptized > 0 ? Math.max(4, (c.totalBaptized / yMax) * plotH) : 0;
          const labelTop = Math.max(0, plotBottom - totalH - 11);
          return (
            <View
              key={`clbl-${idx}`}
              style={[
                styles.topOverlay,
                { left: `${leftPct}%`, width: `${widthPct}%`, top: labelTop },
              ]}
            >
              <Text style={styles.topLabel}>
                {c.totalBaptized} ({c.retentionRate}%)
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.xAxisRow}>
        {items.map((c, idx) => (
          <View key={`cx-${idx}`} style={styles.xAxisSlot}>
            <Text style={styles.xAxisText}>{c.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

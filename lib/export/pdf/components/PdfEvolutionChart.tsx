import React from 'react';
import { View, Text, StyleSheet, Svg, Rect, Line, Path, Circle } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 8,
  },
  headerMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  legendRow: {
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
  legendDash: {
    width: 10,
    height: 0,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.primaryDark,
    borderStyle: 'dashed',
    marginRight: 3,
  },
  legendText: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  },
  avgBadge: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 2,
    borderWidth: 0.5,
    borderColor: theme.colors.primaryBorder,
  },
  svgFrame: {
    position: 'relative',
    width: '100%',
  },
  barValueOverlay: {
    position: 'absolute',
    alignItems: 'center',
  },
  barValueText: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  xAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginTop: 2,
  },
  xAxisSlot: {
    flex: 1,
    alignItems: 'center',
  },
  xAxisLabel: {
    fontSize: 6,
    color: theme.colors.textMuted,
  },
  emptyContainer: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: theme.colors.background,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  summaryGrid: {
    marginTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: theme.colors.borderLight,
    borderLeftWidth: 2.5,
    borderLeftColor: theme.colors.primary,
  },
  summaryLabel: {
    fontSize: 6,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 1.5,
  },
  summaryValue: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  summarySub: {
    fontSize: 6,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
});

export interface EvolutionDataPoint {
  date: string;
  total: number;
  members?: number;
  visitors?: number;
  online?: number;
}

interface PdfEvolutionChartProps {
  data: EvolutionDataPoint[];
  compact?: boolean;
  accentColor?: string;
  accentDarkColor?: string;
  accentLightColor?: string;
  accentSoftColor?: string;
  accentBorderColor?: string;
}

export const PdfEvolutionChart = ({
  data,
  compact = false,
  accentColor = theme.colors.primary,
  accentDarkColor = theme.colors.primaryDark,
  accentLightColor = theme.colors.primaryLight,
  accentSoftColor = theme.colors.primarySoft,
  accentBorderColor = theme.colors.primaryBorder,
}: PdfEvolutionChartProps) => {
  if (!data || data.length === 0) {
    return (
      <View style={styles.emptyContainer} wrap={false}>
        <Text style={styles.emptyText}>
          Nenhuma reunião registrada no período selecionado.
        </Text>
      </View>
    );
  }

  const svgWidth = 520;
  const svgHeight = compact ? 86 : 104;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 4;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const plotBottom = padTop + plotH;

  const maxRaw = Math.max(...data.map((d) => d.total), 1);
  const yMax = Math.max(1, Math.ceil(maxRaw * 1.12));
  const totalSum = data.reduce((acc, d) => acc + d.total, 0);
  const avgValue = Math.round(totalSum / data.length);
  const avgY = plotBottom - (avgValue / yMax) * plotH;

  const hasExtraSeries = data.some((d) => (d.visitors ?? 0) + (d.online ?? 0) > 0);
  const isBarMode = data.length <= 14;

  // Pico e menor presença para legenda e faixa resumo
  const peakPoint = data.reduce((best, cur) => (cur.total > best.total ? cur : best), data[0]);
  const valleyPoint = data.reduce((low, cur) => (cur.total < low.total ? cur : low), data[0]);
  const avgExtra = Math.round(
    data.reduce((acc, d) => acc + (d.visitors ?? 0) + (d.online ?? 0), 0) / data.length
  );

  // Índices de rótulos X para modo linha/área (evita sobreposição em 52 semanas)
  const lineTickIndices = new Set<number>();
  if (!isBarMode) {
    const targetTicks = Math.min(8, data.length);
    for (let i = 0; i < targetTicks; i++) {
      const idx =
        targetTicks === 1
          ? 0
          : Math.round((i * (data.length - 1)) / (targetTicks - 1));
      lineTickIndices.add(idx);
    }
  }

  // Geometria modo linha/área
  const linePoints = !isBarMode
    ? data.map((d, idx) => {
        const x =
          data.length === 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (data.length - 1)) * plotW;
        const y = plotBottom - (d.total / yMax) * plotH;
        return { x, y, d, idx };
      })
    : [];

  const linePathD =
    linePoints.length > 0
      ? linePoints
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ')
      : '';

  const areaPathD =
    linePoints.length > 1
      ? `${linePathD} L ${linePoints[linePoints.length - 1].x.toFixed(1)} ${plotBottom.toFixed(1)} L ${linePoints[0].x.toFixed(1)} ${plotBottom.toFixed(1)} Z`
      : '';

  const slotW = plotW / data.length;
  const barW = Math.min(26, Math.max(9, slotW * 0.56));

  return (
    <View style={[styles.wrapper, compact ? { marginBottom: 4 } : undefined]} wrap={false}>
      <View style={styles.headerMetaRow}>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: accentColor }]} />
            <Text style={styles.legendText}>
              {hasExtraSeries ? 'Membros nominais' : 'Presentes'}
            </Text>
          </View>
          {hasExtraSeries && (
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.colors.accentBlue }]} />
              <Text style={styles.legendText}>Visitantes / Transmissão</Text>
            </View>
          )}
          <View style={styles.legendItem}>
            <View style={[styles.legendDash, { borderBottomColor: accentDarkColor }]} />
            <Text style={styles.legendText}>Média do período</Text>
          </View>
        </View>
        <Text
          style={[
            styles.avgBadge,
            {
              color: accentDarkColor,
              backgroundColor: accentSoftColor,
              borderColor: accentBorderColor,
            },
          ]}
        >
          Média: {avgValue}
        </Text>
      </View>

      <View style={styles.svgFrame}>
        <Svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
          {/* Linha de base (eixo X) e linha guia superior */}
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

          {isBarMode ? (
            <>
              {data.map((item, idx) => {
                const slotX = padLeft + idx * slotW;
                const barX = slotX + (slotW - barW) / 2;
                const totalH = Math.max(item.total > 0 ? 3 : 0, (item.total / yMax) * plotH);

                const extraRaw = Math.max(0, (item.visitors ?? 0) + (item.online ?? 0));
                const membersVal =
                  item.members !== undefined
                    ? Math.max(0, Math.min(item.total, item.members))
                    : Math.max(0, item.total - extraRaw);
                const membersH =
                  item.total > 0 ? (membersVal / item.total) * totalH : 0;
                const extraH = Math.max(0, totalH - membersH);

                const baseY = plotBottom - membersH;
                const topY = plotBottom - totalH;

                return (
                  <React.Fragment key={`bar-${idx}`}>
                    {membersH > 0 && (
                      <Rect
                        x={barX}
                        y={baseY}
                        width={barW}
                        height={membersH}
                        rx={extraH > 0 ? 0 : 2}
                        fill={accentColor}
                      />
                    )}
                    {extraH > 0 && (
                      <Rect
                        x={barX}
                        y={topY}
                        width={barW}
                        height={extraH}
                        rx={1.5}
                        fill={theme.colors.accentBlue}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </>
          ) : (
            <>
              {areaPathD !== '' && (
                <Path d={areaPathD} fill={accentLightColor} fillOpacity={0.45} />
              )}
              {linePathD !== '' && (
                <Path
                  d={linePathD}
                  stroke={accentColor}
                  strokeWidth={1.8}
                  fill="none"
                />
              )}
              {linePoints.map((pt) => {
                const isPeak = pt.d === peakPoint;
                const isValley = pt.d === valleyPoint && data.length > 2;
                if (!isPeak && !isValley) return null;
                return (
                  <Circle
                    key={`pt-${pt.idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={3}
                    fill={isPeak ? accentDarkColor : theme.colors.warning}
                    stroke={theme.colors.surface}
                    strokeWidth={1}
                  />
                );
              })}
            </>
          )}

          {/* Linha tracejada da média desenhada por cima */}
          {avgValue > 0 && (
            <Line
              x1={padLeft}
              y1={avgY}
              x2={svgWidth - padRight}
              y2={avgY}
              stroke={accentDarkColor}
              strokeWidth={1}
              strokeDasharray="3,3"
            />
          )}
        </Svg>

        {/* Rótulos numéricos posicionados sobre cada barra no modo barras */}
        {isBarMode &&
          data.map((item, idx) => {
            const leftPct = ((padLeft + idx * slotW) / svgWidth) * 100;
            const widthPct = (slotW / svgWidth) * 100;
            const totalH = Math.max(item.total > 0 ? 3 : 0, (item.total / yMax) * plotH);
            const labelTop = Math.max(0, plotBottom - totalH - 10);
            return (
              <View
                key={`val-${idx}`}
                style={[
                  styles.barValueOverlay,
                  { left: `${leftPct}%`, width: `${widthPct}%`, top: labelTop },
                ]}
              >
                <Text style={styles.barValueText}>{item.total}</Text>
              </View>
            );
          })}
      </View>

      {/* Eixo X com datas */}
      {isBarMode ? (
        <View style={styles.xAxisRow}>
          {data.map((item, idx) => (
            <View key={`lbl-${idx}`} style={styles.xAxisSlot}>
              <Text style={styles.xAxisLabel}>
                {data.length <= 10 || idx % 2 === 0 || idx === data.length - 1 ? item.date : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.xAxisRow}>
          {Array.from(lineTickIndices)
            .sort((a, b) => a - b)
            .map((idx) => (
              <Text key={`tick-${idx}`} style={styles.xAxisLabel}>
                {data[idx]?.date}
              </Text>
            ))}
        </View>
      )}

      {!compact && (
        <View style={styles.summaryGrid} wrap={false}>
          <View style={[styles.summaryCard, { borderLeftColor: accentColor }]}>
            <Text style={styles.summaryLabel}>Média no período</Text>
            <Text style={styles.summaryValue}>{avgValue} pessoas</Text>
            <Text style={styles.summarySub}>{data.length} reuniões analisadas</Text>
          </View>
          <View style={[styles.summaryCard, { borderLeftColor: theme.colors.success }]}>
            <Text style={styles.summaryLabel}>Maior presença</Text>
            <Text style={styles.summaryValue}>{peakPoint.total} pessoas</Text>
            <Text style={styles.summarySub}>em {peakPoint.date}</Text>
          </View>
          <View style={[styles.summaryCard, { borderLeftColor: theme.colors.warning }]}>
            <Text style={styles.summaryLabel}>Menor presença</Text>
            <Text style={styles.summaryValue}>{valleyPoint.total} pessoas</Text>
            <Text style={styles.summarySub}>em {valleyPoint.date}</Text>
          </View>
          <View style={[styles.summaryCard, { borderLeftColor: theme.colors.accentBlue }]}>
            <Text style={styles.summaryLabel}>Visitantes / Online</Text>
            <Text style={styles.summaryValue}>{avgExtra} / dom.</Text>
            <Text style={styles.summarySub}>média complementar</Text>
          </View>
        </View>
      )}
    </View>
  );
};

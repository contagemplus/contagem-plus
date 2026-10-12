import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 8,
  },
  chartContainer: {
    position: 'relative',
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
    paddingBottom: 2,
    marginTop: 6,
  },
  barContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    zIndex: 2,
  },
  bar: {
    backgroundColor: theme.colors.primary,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  value: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 3,
  },
  label: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
    marginTop: 4,
  },
  avgLineWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 5,
  },
  avgLineDashed: {
    flex: 1,
    height: 1,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.primaryDark,
    borderStyle: 'dashed',
  },
  avgLabel: {
    fontSize: 6,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primaryDark,
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
    borderWidth: 0.5,
    borderColor: theme.colors.primaryBorder,
    marginLeft: 4,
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
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  insightsContainer: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  insightCard: {
    width: '32%',
    backgroundColor: theme.colors.background,
    padding: 6,
    borderRadius: 4,
    borderLeftWidth: 2.5,
    borderLeftColor: theme.colors.primary,
  },
  insightDate: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 1,
  },
  insightTotal: {
    fontSize: 7,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  insightTrend: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
  }
});

interface PdfEvolutionChartProps {
  data: Array<{ 
    date: string; 
    total: number;
    members?: number;
    visitors?: number;
    online?: number;
  }>;
  compact?: boolean;
}

export const PdfEvolutionChart = ({ data, compact = false }: PdfEvolutionChartProps) => {
  if (!data || data.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          Nenhuma reunião registrada no período selecionado.
        </Text>
      </View>
    );
  }
  
  const chartHeight = compact ? 80 : 96;
  const barWidth = compact ? 16 : 22;
  const maxValue = Math.max(...data.map(d => d.total), 1);
  const totalSum = data.reduce((acc, d) => acc + d.total, 0);
  const avgValue = Math.round(totalSum / data.length);
  const avgBottom = Math.min(chartHeight - 14, Math.max(8, Math.round((avgValue / maxValue) * (chartHeight * 0.82))));
  
  return (
    <View style={[styles.wrapper, compact ? { marginBottom: 4 } : undefined]}>
      <View style={[styles.chartContainer, { height: chartHeight }]}>
        {/* Linha Analítica de Média */}
        {avgValue > 0 && (
          <View style={[styles.avgLineWrapper, { bottom: avgBottom }]}>
            <View style={styles.avgLineDashed} />
            <Text style={styles.avgLabel}>Média: {avgValue}</Text>
          </View>
        )}

        {/* Barras semanais */}
        {data.map((item, index) => {
          const heightPercent = (item.total / maxValue) * 100;
          const barHeight = `${Math.max(4, heightPercent * 0.82)}%`;
          
          return (
            <View key={index} style={styles.barContainer}>
              <Text style={styles.value}>{item.total}</Text>
              <View style={[styles.bar, { width: barWidth, height: barHeight }]} />
              <Text style={styles.label}>{item.date}</Text>
            </View>
          );
        })}
      </View>
      
      {!compact && data.length > 1 && (
        <View style={styles.insightsContainer}>
          {data.slice(1).map((item, index) => {
            const prev = data[index].total;
            const diff = item.total - prev;
            let trendText = "Estável";
            let trendColor = theme.colors.textMuted;
            
            if (diff > 0) {
              const perc = prev > 0 ? (diff / prev) * 100 : 100;
              trendText = `+${Math.round(perc)}% vs. anterior`;
              trendColor = theme.colors.primaryDark;
            } else if (diff < 0) {
              const perc = prev > 0 ? (Math.abs(diff) / prev) * 100 : 0;
              trendText = `-${Math.round(perc)}% vs. anterior`;
              trendColor = theme.colors.error;
            }

            return (
              <View key={`insight-${index}`} style={styles.insightCard}>
                <Text style={styles.insightDate}>{item.date}</Text>
                <Text style={styles.insightTotal}>{item.total} presentes</Text>
                <Text style={[styles.insightTrend, { color: trendColor }]}>{trendText}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};


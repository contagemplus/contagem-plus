import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 10,
  },
  container: {
    height: 120,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 4,
    marginTop: 10,
  },
  barContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  bar: {
    width: 20,
    backgroundColor: theme.colors.primaryLight,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  value: {
    fontSize: 8,
    color: theme.colors.primary,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 4,
  },
  label: {
    fontSize: 7,
    color: theme.colors.textMuted,
    marginTop: 6,
  },
  insightsContainer: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  insightCard: {
    width: '31%',
    backgroundColor: theme.colors.background,
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primaryLight,
  },
  insightDate: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  insightTotal: {
    fontSize: 8,
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  insightTrend: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
  }
});

interface PdfEvolutionChartProps {
  data: Array<{ 
    date: string; 
    total: number;
    members: number;
    visitors: number;
    online: number;
  }>;
  compact?: boolean;
}

export const PdfEvolutionChart = ({ data, compact = false }: PdfEvolutionChartProps) => {
  if (!data || data.length === 0) return null;
  
  const maxValue = Math.max(...data.map(d => d.total), 1); // Avoid division by zero
  
  return (
    <View style={[styles.wrapper, compact ? { marginBottom: 4 } : undefined]}>
      <View style={[styles.container, compact ? { height: 90, marginTop: 4 } : undefined]}>
        {data.map((item, index) => {
          const heightPercent = (item.total / maxValue) * 100;
          // Limit height to 90% so value text fits on top
          const barHeight = `${Math.max(5, heightPercent * 0.85)}%`;
          
          return (
            <View key={index} style={styles.barContainer}>
              <Text style={styles.value}>{item.total}</Text>
              <View style={[styles.bar, { height: barHeight }]} />
              <Text style={styles.label}>{item.date}</Text>
            </View>
          );
        })}
      </View>
      
      {!compact && (
        <View style={styles.insightsContainer}>
          {data.map((item, index) => {
            if (index === 0) return null;
            
            const prev = data[index - 1].total;
            const diff = item.total - prev;
            let trendText = "Estável";
            let trendColor = theme.colors.textMuted;
            
            if (diff > 0) {
              const perc = prev > 0 ? (diff / prev) * 100 : 100;
              trendText = `+${Math.round(perc)}% vs. reunião anterior`;
              trendColor = theme.colors.success;
            } else if (diff < 0) {
              const perc = prev > 0 ? (Math.abs(diff) / prev) * 100 : 0;
              trendText = `-${Math.round(perc)}% vs. reunião anterior`;
              trendColor = theme.colors.error;
            }

            return (
              <View key={`insight-${index}`} style={styles.insightCard}>
                <Text style={styles.insightDate}>{item.date}</Text>
                <Text style={styles.insightTotal}>{item.total} participantes</Text>
                <Text style={[styles.insightTrend, { color: trendColor }]}>{trendText}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

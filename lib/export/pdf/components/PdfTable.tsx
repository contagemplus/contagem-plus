import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  table: {
    width: '100%',
    flexDirection: 'column',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.colors.textDark,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.textDark,
    paddingVertical: 5,
    paddingHorizontal: 6,
    backgroundColor: theme.colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.borderHairline,
    minHeight: 20,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  zebraRow: {
    backgroundColor: '#FAFAFA',
  },
  lastRow: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.textDark,
  },
  headerCell: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cell: {
    fontSize: 8,
    color: theme.colors.textBody,
  },
  emptyRow: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
  },
  emptyText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textMuted,
  }
});

export interface ColumnDef {
  key: string;
  header: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  render?: (row: any) => React.ReactNode;
}

export interface PdfTableProps {
  columns: ColumnDef[];
  data: any[];
  fixedHeader?: boolean;
}

export const PdfTable = ({ columns, data, fixedHeader = true }: PdfTableProps) => {
  return (
    <View style={styles.table}>
      {/* Header Estilo Booktabs */}
      <View style={styles.headerRow} fixed={fixedHeader}>
        {columns.map((col, idx) => (
          <View key={col.key || idx} style={{ width: col.width || `${100 / columns.length}%` }}>
            <Text style={[styles.headerCell, { textAlign: col.align || 'left' }]}>
              {col.header}
            </Text>
          </View>
        ))}
      </View>
      
      {/* Linhas de Dados */}
      {data.map((row, rowIdx) => {
        const isLast = rowIdx === data.length - 1;
        const isZebra = rowIdx % 2 === 1;

        return (
          <View 
            key={row.id || rowIdx} 
            style={[styles.row, isZebra ? styles.zebraRow : undefined, isLast ? styles.lastRow : undefined]} 
            wrap={false}
          >
            {columns.map((col, colIdx) => (
              <View key={col.key || colIdx} style={{ width: col.width || `${100 / columns.length}%` }}>
                {col.render ? (
                  col.render(row)
                ) : (
                  <Text style={[styles.cell, { textAlign: col.align || 'left' }]}>
                    {row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '-'}
                  </Text>
                )}
              </View>
            ))}
          </View>
        );
      })}
      
      {data.length === 0 && (
        <View style={styles.emptyRow} wrap={false}>
          <Text style={styles.emptyText}>Nenhum registro encontrado no período.</Text>
        </View>
      )}
    </View>
  );
};


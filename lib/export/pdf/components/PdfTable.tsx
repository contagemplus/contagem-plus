import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  table: {
    width: '100%',
    flexDirection: 'column',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 4,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    alignItems: 'center',
    minHeight: 24,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  headerRow: {
    backgroundColor: theme.colors.background,
    borderBottomWidth: 2,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  headerCell: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  cell: {
    fontSize: 9,
    color: theme.colors.textDark,
  }
});

interface ColumnDef {
  key: string;
  header: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  render?: (row: any) => React.ReactNode;
}

interface PdfTableProps {
  columns: ColumnDef[];
  data: any[];
}

export const PdfTable = ({ columns, data }: PdfTableProps) => {
  return (
    <View style={styles.table}>
      {/* Header */}
      <View style={[styles.row, styles.headerRow]} wrap={false}>
        {columns.map((col, idx) => (
          <View key={col.key || idx} style={{ width: col.width || `${100 / columns.length}%`, textAlign: col.align || 'left' }}>
            <Text style={styles.headerCell}>{col.header}</Text>
          </View>
        ))}
      </View>
      
      {/* Body */}
      {data.map((row, rowIdx) => (
        <View key={row.id || rowIdx} style={[styles.row, rowIdx === data.length - 1 ? styles.lastRow : undefined]} wrap={false}>
          {columns.map((col, colIdx) => (
            <View key={col.key || colIdx} style={{ width: col.width || `${100 / columns.length}%`, textAlign: col.align || 'left' }}>
              {col.render ? (
                col.render(row)
              ) : (
                <Text style={styles.cell}>{row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '-'}</Text>
              )}
            </View>
          ))}
        </View>
      ))}
      
      {data.length === 0 && (
        <View style={[styles.row, styles.lastRow]} wrap={false}>
          <View style={{ width: '100%', textAlign: 'center', padding: 10 }}>
            <Text style={styles.cell}>Nenhum registro encontrado.</Text>
          </View>
        </View>
      )}
    </View>
  );
};

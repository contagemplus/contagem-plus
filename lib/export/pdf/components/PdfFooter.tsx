import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: 8,
  },
  text: {
    fontSize: 8,
    color: theme.colors.textMuted,
  }
});

export const PdfFooter = ({ title = "Relatório Analítico da Unidade • Contagem+" }: { title?: string }) => (
  <View style={styles.footer} fixed>
    <Text style={styles.text}>{title}</Text>
    <Text style={styles.text} render={({ pageNumber, totalPages }) => (
      `Página ${pageNumber} de ${totalPages}`
    )} />
  </View>
);

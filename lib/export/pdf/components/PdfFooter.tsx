import React from 'react';
import { View, Text, StyleSheet } from '@react-pdf/renderer';
import { theme } from './styles';

const styles = StyleSheet.create({
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 0.75,
    borderTopColor: theme.colors.border,
    paddingTop: 6,
  },
  text: {
    fontSize: 6.5,
    color: theme.colors.textMuted,
  },
  confidential: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Oblique',
    color: theme.colors.textLight,
  },
  pageNumber: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textBody,
  }
});

interface PdfFooterProps {
  title?: string;
}

export const PdfFooter = ({ title = "Contagem+ • Relatório Congregacional" }: PdfFooterProps) => (
  <View style={styles.footer} fixed>
    <Text style={styles.text}>{title}</Text>
    <Text style={styles.confidential}>Documento confidencial para uso exclusivo da liderança</Text>
    <Text 
      style={styles.pageNumber} 
      render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} 
    />
  </View>
);


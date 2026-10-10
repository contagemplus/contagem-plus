import { StyleSheet } from '@react-pdf/renderer';

export const theme = {
  colors: {
    primary: '#0D9488', // Turquesa Contagem+
    primaryLight: '#CCFBF1',
    textDark: '#0F172A',
    textMuted: '#475569',
    border: '#E2E8F0',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    success: '#047857',
    warning: '#D97706',
    error: '#DC2626',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  }
};

export const globalStyles = StyleSheet.create({
  page: {
    paddingTop: 120,
    paddingBottom: 60,
    paddingHorizontal: 40,
    backgroundColor: theme.colors.surface,
    fontFamily: 'Helvetica',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.primary,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 4,
  },
  text: {
    fontSize: 10,
    color: theme.colors.textDark,
    lineHeight: 1.5,
  }
});

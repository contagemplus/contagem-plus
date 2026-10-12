import { StyleSheet } from '@react-pdf/renderer';

export const theme = {
  colors: {
    primary: '#0D9488', // Turquesa Institucional Contagem+ (Teal 600)
    primaryDark: '#0F766E', // Teal 700 (Linha analítica da média, títulos)
    primaryLight: '#CCFBF1', // Teal 100
    primarySoft: '#F0FDFA', // Teal 50 (Fundos suaves de destaque)
    primaryBorder: '#99F6E4', // Teal 200
    accentBlue: '#0284C7', // Azul Céu (Reuniões especiais)
    textDark: '#0F172A', // Slate 900 (Títulos de alto contraste, KPIs)
    textBody: '#334155', // Slate 700 (Corpo de texto e linhas de dados)
    textMuted: '#64748B', // Slate 500 (Rótulos, subtítulos, legendas)
    textLight: '#94A3B8', // Slate 400
    border: '#CBD5E1', // Slate 300 (Divisórias estruturais)
    borderLight: '#E2E8F0', // Slate 200 (Bordas de cards e separadores)
    borderHairline: '#F1F5F9', // Slate 100 (Linhas internas de tabelas)
    background: '#F8FAFC', // Slate 50 (Fundos de destaque suave)
    surface: '#FFFFFF',
    success: '#0D9488',
    successBg: '#F0FDFA',
    warning: '#D97706', // Amber 600
    warningBg: '#FFFBEB', // Amber 50
    warningText: '#B45309', // Amber 700
    error: '#DC2626', // Red 600
    errorBg: '#FEF2F2', // Red 50
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 14,
    lg: 20,
    xl: 28,
  },
  typography: {
    titleLarge: 16,
    kpi: 17,
    sectionTitle: 10.5,
    body: 8,
    bodySmall: 7,
    caption: 6.5,
  }
};

export const globalStyles = StyleSheet.create({
  page: {
    paddingTop: 74,
    paddingBottom: 44,
    paddingHorizontal: 36,
    backgroundColor: theme.colors.surface,
    fontFamily: 'Helvetica',
  },
  section: {
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: 0.75,
    borderBottomColor: theme.colors.border,
    paddingBottom: 4,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: theme.colors.textDark,
  },
  sectionSubtitle: {
    fontSize: 7.5,
    color: theme.colors.textMuted,
  },
  text: {
    fontSize: 8,
    color: theme.colors.textBody,
    lineHeight: 1.4,
  }
});

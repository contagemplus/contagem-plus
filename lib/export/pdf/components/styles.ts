import { StyleSheet } from '@react-pdf/renderer';

/**
 * Paleta oficial Base Unidade (Material Design 3 + WCAG 2.2 AA).
 * Garante contraste >= 4,5:1 para texto normal em fundo claro e distinção visual clara
 * entre `primary` (#0F766E) e `success` (#15803D).
 */
export const theme = {
  colors: {
    primary: '#0F766E', // Teal 700 (Ação Principal Unidade — 5,45:1 em #FFFFFF)
    primaryDark: '#115E59', // Teal 800 (Títulos/ênfase sobre fundos suaves)
    primaryLight: '#CCFBF1', // Teal 100
    primarySoft: '#F0FDFA', // Teal 50
    primaryBorder: '#99F6E4', // Teal 200
    accentBlue: '#0284C7', // Azul para visitantes/transmissão em séries empilhadas
    info: '#004F92', // Azul informativo Estaca
    infoBg: '#E5EDF4',
    infoText: '#004F92',
    textDark: '#0F172A', // Slate 900
    textBody: '#334155', // Slate 700
    textMuted: '#475569', // Slate 600 (7,58:1 em #FFFFFF)
    textLight: '#64748B', // Slate 500 (>= 4,6:1 em #FFFFFF para rodapés)
    border: '#CBD5E1', // Slate 300
    borderLight: '#E2E8F0', // Slate 200
    borderHairline: '#F1F5F9', // Slate 100
    background: '#F8FAFC', // Slate 50
    surface: '#FFFFFF',
    success: '#15803D', // Green 700 (distinto de primary)
    successBg: '#DCFCE7',
    successText: '#166534',
    warning: '#B45309', // Amber 700 (AA em branco)
    warningBg: '#FFF4DF',
    warningText: '#92400E',
    error: '#B91C1C', // Red 700
    errorBg: '#FEE2E2',
    // Identidade Base Estaca (MD3 + WCAG 2.2 AA/AAA)
    stakePrimary: '#004F92',
    stakePrimaryDark: '#003B6F',
    stakePrimarySoft: '#E5EDF4',
    stakePrimaryLight: '#BFDBFE',
    stakePrimaryBorder: '#93C5FD',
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

export function normalizeOrgDisplayName(name?: string | null): string {
  if (!name) return 'Sem organização identificada';
  const trimmed = name.trim();
  if (trimmed.toLowerCase() === 'quórum de élderes') return 'Quórum de Élderes';
  if (trimmed.toLowerCase() === 'não definido') return 'Sem organização identificada';
  return trimmed;
}

export const globalStyles = StyleSheet.create({
  page: {
    paddingTop: 88,
    paddingBottom: 46,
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

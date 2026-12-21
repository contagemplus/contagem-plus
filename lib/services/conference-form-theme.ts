export type ConferenceFormBackgroundTone =
  | 'soft'
  | 'medium'
  | 'tinted'
  | 'neutral';

export type ConferenceFormHeaderImageFit = 'cover' | 'contain';

export const CONFERENCE_HEADER_RECOMMENDED_SIZE = '1200 × 400 px';
export const DEFAULT_CONFERENCE_THEME_COLOR = '#004F92';
export const DEFAULT_CONFERENCE_BACKGROUND_TONE: ConferenceFormBackgroundTone = 'soft';

export const GOOGLE_FORMS_THEME_PRESETS: Array<{ hex: string; name: string }> = [
  { hex: '#004F92', name: 'Azul Estaca (Padrão)' },
  { hex: '#673AB7', name: 'Roxo' },
  { hex: '#3F51B5', name: 'Índigo' },
  { hex: '#1A73E8', name: 'Azul' },
  { hex: '#0277BD', name: 'Azul Celeste' },
  { hex: '#00838F', name: 'Ciano' },
  { hex: '#00796B', name: 'Verde-água' },
  { hex: '#2E7D32', name: 'Verde' },
  { hex: '#C62828', name: 'Vermelho' },
  { hex: '#D84315', name: 'Laranja' },
  { hex: '#B45309', name: 'Âmbar' },
  { hex: '#455A64', name: 'Azul Acinzentado' },
];

export function normalizeHexColor(input?: string | null): string {
  const raw = String(input || '').trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(raw)) {
    return raw;
  }
  const shortMatch = /^#([0-9A-F])([0-9A-F])([0-9A-F])$/.exec(raw);
  if (shortMatch) {
    return `#${shortMatch[1]}${shortMatch[1]}${shortMatch[2]}${shortMatch[2]}${shortMatch[3]}${shortMatch[3]}`;
  }
  return DEFAULT_CONFERENCE_THEME_COLOR;
}

export function clampImagePosition(pos?: number | null): number {
  if (typeof pos !== 'number' || !Number.isFinite(pos)) return 50;
  return Math.max(0, Math.min(100, Math.round(pos)));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex);
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0').toUpperCase())
    .join('')}`;
}

function mixHexWithWhite(hex: string, whiteWeight: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(
    r * (1 - whiteWeight) + 255 * whiteWeight,
    g * (1 - whiteWeight) + 255 * whiteWeight,
    b * (1 - whiteWeight) + 255 * whiteWeight
  );
}

function mixHexWithBlack(hex: string, blackWeight: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(
    r * (1 - blackWeight),
    g * (1 - blackWeight),
    b * (1 - blackWeight)
  );
}

function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Escurece o tom até atingir contraste >= 4,5:1 contra o fundo especificado.
 */
function ensureAccessibleForegroundOnBg(fgHex: string, bgHex: string): string {
  let candidate = normalizeHexColor(fgHex);
  for (let step = 0; step <= 16; step++) {
    if (getContrastRatio(candidate, bgHex) >= 4.5) {
      return candidate;
    }
    candidate = mixHexWithBlack(fgHex, Math.min(0.92, (step + 1) * 0.06));
  }
  return '#0F172A';
}

export function pickAccessibleOnPrimary(primaryHex: string): string {
  const norm = normalizeHexColor(primaryHex);
  const contrastWhite = getContrastRatio('#FFFFFF', norm);
  const contrastDark = getContrastRatio('#0F172A', norm);
  return contrastWhite >= 4.5 || contrastWhite >= contrastDark
    ? '#FFFFFF'
    : '#0F172A';
}

export interface ConferenceThemeBackgroundOption {
  tone: ConferenceFormBackgroundTone;
  label: string;
  hex: string;
}

/**
 * Gera os 4 tons de fundo derivados da cor principal escolhida (padrão Google Forms).
 */
export function buildConferenceThemeBackgroundOptions(
  themeHex?: string | null
): ConferenceThemeBackgroundOption[] {
  const norm = normalizeHexColor(themeHex);
  return [
    { tone: 'soft', label: 'Suave', hex: mixHexWithWhite(norm, 0.94) },
    { tone: 'medium', label: 'Médio', hex: mixHexWithWhite(norm, 0.88) },
    { tone: 'tinted', label: 'Realçado', hex: mixHexWithWhite(norm, 0.82) },
    { tone: 'neutral', label: 'Neutro', hex: '#F6F6F6' },
  ];
}

export function buildConferenceThemeCssVars(
  themeHex?: string | null,
  tone: ConferenceFormBackgroundTone = DEFAULT_CONFERENCE_BACKGROUND_TONE
): Record<string, string> {
  const primary = normalizeHexColor(themeHex);
  const primaryHover = mixHexWithBlack(primary, 0.15);
  const primaryDeep = mixHexWithBlack(primary, 0.28);
  const primaryContainer = mixHexWithWhite(primary, 0.88);
  const primarySoft = mixHexWithWhite(primary, 0.94);
  const onPrimary = pickAccessibleOnPrimary(primary);
  const onPrimaryContainer = ensureAccessibleForegroundOnBg(primary, primaryContainer);
  const bgOptions = buildConferenceThemeBackgroundOptions(primary);
  const background =
    bgOptions.find((opt) => opt.tone === tone)?.hex || bgOptions[0].hex;

  return {
    '--color-primary': primary,
    '--color-primary-hover': primaryHover,
    '--color-primary-deep': primaryDeep,
    '--color-primary-container': primaryContainer,
    '--color-primary-soft': primarySoft,
    '--color-on-primary': onPrimary,
    '--color-on-primary-container': onPrimaryContainer,
    '--color-background': background,
  };
}

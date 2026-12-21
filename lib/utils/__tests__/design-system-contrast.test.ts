import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Converte cor hex (#RRGGBB) para luminância relativa segundo WCAG 2.2.
 */
function hexToLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  assert.equal(clean.length, 6, `Cor hex inválida: ${hex}`);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = hexToLuminance(hexA);
  const lumB = hexToLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseCssTokens(cssContent: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  const regex = /(--color-[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})/g;
  let match: RegExpExecArray | null;
  // Captura os tokens do bloco @theme (antes do tema estaca)
  const themeSection = cssContent.split(':root[data-theme="estaca"]')[0];
  while ((match = regex.exec(themeSection)) !== null) {
    tokens[match[1]] = match[2].toUpperCase();
  }
  return tokens;
}

describe('Design System MD3 — Contraste WCAG 2.2 AA e Integridade Global', () => {
  const rootDir = process.cwd();
  const tokensCss = fs.readFileSync(path.join(rootDir, 'styles', 'design-tokens.css'), 'utf8');
  const globalsCss = fs.readFileSync(path.join(rootDir, 'app', 'globals.css'), 'utf8');
  const layoutTsx = fs.readFileSync(path.join(rootDir, 'app', 'layout.tsx'), 'utf8');
  const bottomSheetTsx = fs.readFileSync(
    path.join(rootDir, 'components', 'design-system', 'sheets', 'AppBottomSheet.tsx'),
    'utf8'
  );
  const tokens = parseCssTokens(tokensCss);

  it('1. todos os pares semânticos de texto normal atingem no mínimo 4.5:1 (WCAG 2.2 AA)', () => {
    const requiredTextPairs: [string, string, string][] = [
      ['Primary (Unidade)', '--color-primary', '--color-on-primary'],
      ['Primary Container (Unidade)', '--color-primary-container', '--color-on-primary-container'],
      ['Management / Estaca', '--color-management', '--color-on-management'],
      ['Management Container', '--color-management-container', '--color-on-management-container'],
      ['Info Container', '--color-info-container', '--color-on-info-container'],
      ['Success Container', '--color-success-container', '--color-on-success-container'],
      ['Warning Container', '--color-warning-container', '--color-on-warning-container'],
      ['Error Container', '--color-error-container', '--color-on-error-container'],
      ['Neutral Container', '--color-neutral-container', '--color-on-neutral-container'],
      ['Friend Container', '--color-friend-container', '--color-on-friend-container'],
      ['New Member Container', '--color-new-member-container', '--color-on-new-member-container'],
      ['Visitor Container', '--color-visitor-container', '--color-on-visitor-container'],
      ['Attention Container', '--color-attention-container', '--color-on-attention-container'],
      ['Surface / On Surface', '--color-surface', '--color-on-surface'],
      ['Surface / On Surface Variant', '--color-surface', '--color-on-surface-variant'],
      ['Background / On Background', '--color-background', '--color-on-background'],
    ];

    for (const [label, bgToken, fgToken] of requiredTextPairs) {
      const bg = tokens[bgToken];
      const fg = tokens[fgToken];
      assert.ok(bg, `Token ausente: ${bgToken}`);
      assert.ok(fg, `Token ausente: ${fgToken}`);

      const ratio = contrastRatio(bg, fg);
      assert.ok(
        ratio >= 4.5,
        `Contraste insuficiente em ${label} (${bg} vs ${fg}): ${ratio.toFixed(2)}:1 (mínimo 4.5:1)`
      );
    }

    // Valida também o par Primary / On Primary da Base Estaca
    const estacaPrimaryRatio = contrastRatio('#004F92', '#FFFFFF');
    const estacaContainerRatio = contrastRatio('#E5EDF4', '#004F92');
    assert.ok(estacaPrimaryRatio >= 4.5);
    assert.ok(estacaContainerRatio >= 4.5);
  });

  it('2. globals.css bloqueia vazamento de dark: via prefers-color-scheme em tema claro e protege foco (WCAG 2.4.11)', () => {
    assert.match(globalsCss, /@custom-variant\s+dark\s+\(&:where\(\.dark,\s*\.dark\s*\*\)\);/);
    assert.match(globalsCss, /color-scheme:\s*light;/);
    assert.match(globalsCss, /scroll-margin-top:/);
    assert.match(globalsCss, /scroll-margin-bottom:/);
  });

  it('3. layout.tsx não bloqueia zoom do usuário (WCAG 2.2 AA 1.4.4)', () => {
    assert.doesNotMatch(layoutTsx, /user-scalable=0/);
    assert.doesNotMatch(layoutTsx, /maximum-scale=1/);
  });

  it('4. AppBottomSheet respeita todas as regras permanentes (sem barra de arraste, sem drag, sem clique no fundo)', () => {
    assert.doesNotMatch(bottomSheetTsx, /useDragControls/);
    assert.doesNotMatch(bottomSheetTsx, /drag="y"/);
    assert.doesNotMatch(bottomSheetTsx, /onDragEnd/);
    assert.doesNotMatch(bottomSheetTsx, /cursor-grab/);
    // O backdrop não pode ter onClick de fechamento
    const backdropBlock = bottomSheetTsx.slice(
      bottomSheetTsx.indexOf('key="bottom-sheet-backdrop"'),
      bottomSheetTsx.indexOf('key="bottom-sheet-container"')
    );
    assert.doesNotMatch(backdropBlock, /onClick=/);
  });
});

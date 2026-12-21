import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('01.09 — Responsividade e acessibilidade (WCAG 2.2 AA)', () => {
  const allFiles = [
    ...collectSourceFiles(path.resolve('app')),
    ...collectSourceFiles(path.resolve('components')),
  ];

  it('usa dvh em vez de min-h-screen/h-screen/w-screen/100vw em app/ e components/', () => {
    const hits: string[] = [];
    const re = /\b(min-h-screen|h-screen|max-h-screen|w-screen|100vw)\b/;
    for (const file of allFiles) {
      const rel = path.relative(process.cwd(), file);
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (re.test(line)) {
          hits.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    assert.deepEqual(hits, [], `Encontradas unidades de viewport antigas:\n${hits.join('\n')}`);
  });

  it('não possui tabIndex positivo nem <img> sem atributo alt', () => {
    const tabHits: string[] = [];
    const imgHits: string[] = [];
    for (const file of allFiles) {
      const rel = path.relative(process.cwd(), file);
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/tabIndex=\{?\s*['"]?[1-9]/.test(line)) {
          tabHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
      });
      const imgTags = content.match(/<img\b[\s\S]*?>/g) || [];
      for (const tag of imgTags) {
        if (!/\balt\s*=/.test(tag)) {
          imgHits.push(`${rel}: ${tag.slice(0, 80)}`);
        }
      }
    }
    assert.deepEqual(tabHits, [], `Encontrados tabIndex positivos:\n${tabHits.join('\n')}`);
    assert.deepEqual(imgHits, [], `Encontrados <img> sem alt:\n${imgHits.join('\n')}`);
  });

  it('todos os elementos <nav> possuem nome acessível (aria-label ou aria-labelledby)', () => {
    const navHits: string[] = [];
    for (const file of allFiles) {
      const rel = path.relative(process.cwd(), file);
      const content = fs.readFileSync(file, 'utf8');
      const navTags = content.match(/<nav\b[^>]*>/g) || [];
      for (const tag of navTags) {
        if (!/aria-label=|aria-labelledby=/.test(tag)) {
          navHits.push(`${rel}: ${tag.replace(/\s+/g, ' ').trim()}`);
        }
      }
    }
    assert.deepEqual(navHits, [], `Encontrados <nav> sem nome acessível:\n${navHits.join('\n')}`);
  });

  it('shell autenticado contém skip link e <main id="main-content"> com scroll-padding', () => {
    const layout = fs.readFileSync(path.resolve('app/(app)/layout.tsx'), 'utf8');
    assert.equal(layout.includes('href="#main-content"'), true, 'skip link obrigatório');
    assert.equal(layout.includes('id="main-content"'), true, 'main#main-content obrigatório');
    assert.equal(layout.includes('scroll-pt-'), true, 'scroll-padding-top para foco não obscurecido (2.4.11)');
    assert.equal(layout.includes('scroll-pb-'), true, 'scroll-padding-bottom para foco não obscurecido (2.4.11)');
  });

  it('controles de formulário, AppDialog, Switch e SlidingTabs implementam contratos ARIA obrigatórios', () => {
    for (const rel of [
      'components/design-system/forms/Input.tsx',
      'components/design-system/forms/Select.tsx',
      'components/design-system/forms/TextArea.tsx',
      'components/design-system/forms/DateInput.tsx',
    ]) {
      const content = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.equal(content.includes('aria-invalid'), true, `${rel} deve expor aria-invalid`);
      assert.equal(content.includes('aria-describedby'), true, `${rel} deve expor aria-describedby`);
    }

    const appDialog = fs.readFileSync(path.resolve('components/design-system/modals/AppDialog.tsx'), 'utf8');
    assert.equal(appDialog.includes("e.key !== 'Tab'"), true, 'AppDialog deve manter focus trap com Tab');
    assert.equal(appDialog.includes('previousFocus'), true, 'AppDialog deve restaurar foco ao fechar');

    const switchSrc = fs.readFileSync(path.resolve('components/design-system/forms/Switch.tsx'), 'utf8');
    assert.equal(switchSrc.includes('role="switch"'), true, 'Switch deve expor role="switch"');

    const slidingTabs = fs.readFileSync(path.resolve('components/design-system/SlidingTabs.tsx'), 'utf8');
    assert.equal(slidingTabs.includes("e.key === 'ArrowRight'"), true, 'SlidingTabs deve suportar ArrowRight');
    assert.equal(slidingTabs.includes("e.key === 'ArrowLeft'"), true, 'SlidingTabs deve suportar ArrowLeft');
    assert.equal(slidingTabs.includes('min-h-[44px]'), true, 'SlidingTabs deve ter alvo mínimo 44px');
  });
});

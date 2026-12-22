import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();

describe('01.13 — Organização, limpeza e higienização do projeto', () => {
  it('1. .vercelignore e .gitignore contêm regras essenciais de isolamento de deploy e segurança', () => {
    const vercelIgnore = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8');
    for (const entry of [
      'node_modules',
      '.next',
      '.turbo',
      '.swc',
      '.cache',
      'out',
      'dist',
      '.env*',
      '!.env.example',
      '.agents',
      '_reversa_sdd',
      '.reversa',
      '.data',
      'Contagem-plus-prompts',
      'docs',
      'scratch',
      'tests',
    ]) {
      assert.ok(vercelIgnore.includes(entry), `.vercelignore deve excluir ${entry}`);
    }

    assert.ok(vercelIgnore.includes('/supabase'), '.vercelignore deve ancorar /supabase na raiz para preservar lib/supabase/');
    assert.equal(
      vercelIgnore.split(/\r?\n/).some((line) => line.trim() === 'supabase'),
      false,
      '.vercelignore não deve conter supabase sem barra inicial (removeria lib/supabase/)'
    );

    const gitIgnore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    for (const entry of [
      'node_modules/',
      '.next/',
      '.turbo/',
      '.swc/',
      '.cache/',
      'out/',
      'dist/',
      'build/',
      '.vercel/',
      '.env*',
      '!.env.example',
      '.data/',
      '.bug-hunter/',
      'docs/auditoria/eslint_warnings.json',
      'artifacts/',
      'Contagem-plus-prompts/',
      'prompts/',
    ]) {
      assert.ok(gitIgnore.includes(entry), `.gitignore deve cobrir ${entry}`);
    }

    // Arquivos essenciais para reconstrução permanecem presentes
    for (const essential of [
      'package.json',
      'package-lock.json',
      'tsconfig.json',
      'next.config.ts',
      'postcss.config.mjs',
      'eslint.config.mjs',
      '.env.example',
    ]) {
      assert.equal(fs.existsSync(path.join(ROOT, essential)), true, `Arquivo essencial ausente: ${essential}`);
    }
  });

  it('2. raiz está higienizada sem logs/resquícios AI Studio e README.md está atualizado', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'tsc_errors.txt')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'tsc_errors_utf8.txt')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'metadata.json')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'auditoria_matematica_indicadores.md')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'docs', 'auditoria', 'auditoria_matematica_indicadores.md')), true);
    assert.equal(fs.existsSync(path.join(ROOT, 'docs', 'auditoria', 'eslint_warnings.json')), false);

    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert.match(readme, /Contagem\+/);
    assert.equal(readme.includes('GEMINI_API_KEY'), false);
    assert.equal(readme.includes('\\n'), false, 'README.md não deve conter quebras literais \\n');
    assert.match(readme, /LocalStorage/);
  });

  it('3. package.json não contém dependências diretas não utilizadas removidas em 01.13', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    for (const removed of ['redux', 'redux-thunk', 'tapable', 'lightningcss', 'vitest']) {
      assert.equal(removed in allDeps, false, `Dependência não utilizada deveria ter sido removida: ${removed}`);
    }
    // Dependências diretas necessárias permanecem presentes
    assert.equal('autoprefixer' in allDeps, true);
    assert.equal('d3-scale' in allDeps, true);
    assert.equal('d3-shape' in allDeps, true);
  });

  it('4. arquivos essenciais do Reversa permanecem íntegros (e prompts locais, quando presentes)', () => {
    const ordemPath = path.join(ROOT, 'Contagem-plus-prompts', 'ORDEM.json');
    if (fs.existsSync(ordemPath)) {
      const ordem = JSON.parse(fs.readFileSync(ordemPath, 'utf8'));
      assert.ok(ordem && typeof ordem === 'object');
    }

    const checklistPath = path.join(ROOT, 'Contagem-plus-prompts', 'CHECKLIST.md');
    if (fs.existsSync(checklistPath)) {
      const checklist = fs.readFileSync(checklistPath, 'utf8');
      assert.match(checklist, /01\.13/);
    }

    const reversaState = JSON.parse(fs.readFileSync(path.join(ROOT, '.reversa', 'state.json'), 'utf8'));
    assert.ok(reversaState && typeof reversaState === 'object');

    assert.equal(fs.existsSync(path.join(ROOT, '.agents', 'rules', 'governanca-e-execucao-contagem-plus.md')), true);
    assert.equal(fs.existsSync(path.join(ROOT, '.agents', 'rules', 'design-system-md3.md')), true);
  });
});

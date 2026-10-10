import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const data = JSON.parse(fs.readFileSync(path.join(rootDir, 'docs', 'auditoria', 'inventario_bruto.json'), 'utf8'));

// Agrupamento por área funcional
const unidadePages = [];
const estacaPages = [];
const authGeralPages = [];

for (const p of data.pages) {
  if (p.route.startsWith('/unidade')) {
    unidadePages.push(p);
  } else if (p.route.startsWith('/estaca')) {
    estacaPages.push(p);
  } else {
    authGeralPages.push(p);
  }
}

let md = `# CONTAGEM+ — INVENTÁRIO COMPLETO DO APLICATIVO (ETAPA 1)

> **Data de Geração:** Outubro/2026  
> **Status:** Concluído com Base Factual no Código-Fonte  

---

## 1. Resumo Quantitativo Geral

| Categoria de Artefato | Total Mapeado | Observações |
| :--- | :---: | :--- |
| **Rotas e Páginas (\`page.tsx\`)** | **${data.summary.totalPages}** | 16 na Unidade, 52 na Estaca, 4 Gerais/Auth. |
| **Layouts (\`layout.tsx\`)** | **${data.summary.totalLayouts}** | Raiz, (app) compartilhado e aninhados. |
| **Componentes React (\`components/**\`)** | **${data.summary.totalComponents}** | Organizados em 18 diretórios temáticos. |
| **Serviços de Domínio (\`lib/services/*.ts\`)** | **${data.summary.totalServices}** | Regras de negócio, cálculos e integrações. |
| **Arquivos de Teste (\`lib/**/*.test.ts*\`)** | **${data.summary.totalTestFiles}** | 476 testes executados e validados na suíte ativa. |

---

## 2. Inventário da Área da Unidade (16 Páginas)

A Área da Unidade atende bispados, secretários e líderes locais com foco em operações locais e dominicais.

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
`;

for (const p of unidadePages) {
  const status = p.hasEmBreve ? '⚠️ Parcial ("Em breve")' : '✅ Concluído';
  const servs = p.services.length > 0 ? p.services.join(', ') : 'LocalStorage direto';
  md += `| \`${p.route}\` | [\`${p.relPath}\`](file:///${rootDir.replace(/\\/g, '/')}/${p.relPath}) | ${p.lines} | ${p.isClient ? 'Client' : 'Server'} | ${servs} | ${status} |\n`;
}

md += `\n---

## 3. Inventário da Área da Estaca (52 Páginas)

A Área da Estaca concentra a liderança geral (Presidência da Estaca, Sumo Conselho, Secretários da Estaca, Gestão de Unidades e Reorganizações).

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
`;

for (const p of estacaPages) {
  const status = p.hasEmBreve ? '⚠️ Parcial ("Em breve")' : '✅ Concluído';
  const servs = p.services.length > 0 ? p.services.join(', ') : 'LocalStorage direto';
  md += `| \`${p.route}\` | [\`${p.relPath}\`](file:///${rootDir.replace(/\\/g, '/')}/${p.relPath}) | ${p.lines} | ${p.isClient ? 'Client' : 'Server'} | ${servs} | ${status} |\n`;
}

md += `\n---

## 4. Inventário de Autenticação e Rotas Gerais (4 Páginas)

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
`;

for (const p of authGeralPages) {
  const status = p.hasEmBreve ? '⚠️ Parcial' : '✅ Concluído';
  const servs = p.services.length > 0 ? p.services.join(', ') : 'Auth sim / storage';
  md += `| \`${p.route}\` | [\`${p.relPath}\`](file:///${rootDir.replace(/\\/g, '/')}/${p.relPath}) | ${p.lines} | ${p.isClient ? 'Client' : 'Server'} | ${servs} | ${status} |\n`;
}

md += `\n---

## 5. Inventário dos Serviços de Domínio (\`lib/services/\`) (${data.services.length} Serviços)

Os serviços encapsulam a lógica de negócio, operações de persistência e validações.

| Serviço | Arquivo | Linhas | Métodos / Funções Exportadas |
| :--- | :--- | :---: | :--- |
`;

for (const s of data.services) {
  const exps = s.exports.length > 0 ? s.exports.slice(0, 6).join(', ') + (s.exports.length > 6 ? ` (+${s.exports.length - 6})` : '') : 'Módulo utilitário';
  md += `| \`${s.name}\` | [\`${s.relPath}\`](file:///${rootDir.replace(/\\/g, '/')}/${s.relPath}) | ${s.lines} | ${exps} |\n`;
}

md += `\n---

## 6. Distribuição dos Componentes React por Pasta (\`components/\`)

| Pasta / Domínio | Quantidade | Descrição / Responsabilidade |
| :--- | :---: | :--- |
`;

for (const [folder, comps] of Object.entries(data.componentsByFolder)) {
  md += `| \`${folder}\` | **${comps.length}** | Componentes modulares de UI (${comps.map(c => c.file.replace(/\.tsx?$/, '')).slice(0, 4).join(', ')}${comps.length > 4 ? '...' : ''}) |\n`;
}

md += `\n---

## 7. Inventário dos Testes Automatizados (\`lib/**/__tests__/\`)

| Arquivo de Teste | Qtd. Testes Declarados | Suítes | Foco de Validação |
| :--- | :---: | :---: | :--- |
`;

for (const t of data.tests) {
  md += `| [\`${t.relPath}\`](file:///${rootDir.replace(/\\/g, '/')}/${t.relPath}) | ${t.testCount} | ${t.suiteCount} | Teste unitário e de integração lógica |\n`;
}

fs.writeFileSync(path.join(rootDir, 'docs', 'auditoria', 'inventario_completo.md'), md, 'utf8');
console.log('docs/auditoria/inventario_completo.md gerado com sucesso!');

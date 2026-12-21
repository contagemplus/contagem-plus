---
name: contagem-plus-exports
description: >-
  Padrões oficiais do Contagem+ para geração, revisão e evolução de exportações em PDF
  (@react-pdf/renderer) e Excel (.xlsx via ExcelJS) nos módulos de Indicadores, Atas
  Sacramentais e Listas de Frequência (Base Unidade e Base Estaca). Use obrigatoriamente
  sempre que criar, corrigir, auditar ou expandir relatórios em PDF, planilhas Excel,
  templates em lib/export/, preparadores em lib/export/reports/ ou lib/export/excel/, ou
  modais/sheets de exportação na interface.
---

# Contagem+ Exports (PDF & Excel)

Esta skill complementa `contagem-plus-core` com regras específicas da arquitetura client-side de exportação em **TypeScript / Next.js** do Contagem+:
- **PDFs:** `@react-pdf/renderer` (`lib/export/pdf/`).
- **Planilhas (`.xlsx`):** `ExcelJS` (`lib/export/excel/`).
- **Preparadores:** `lib/export/reports/` e `lib/export/excel/preparers.ts`.

---

## 1. Regras Permanentes de Design, Privacidade e Negócio

1. **Paleta Oficial MD3 (Modo Claro + Contraste WCAG 2.2 AA `>= 4,5:1`):**
   - **Base Unidade:** `primary` = `#0F766E` (`primaryDark` `#115E59`, `primarySoft` `#F0FDFA`, `primaryLight` `#CCFBF1`).
   - **Base Estaca:** `primary` = `#004F92` (`infoBg` `#E5EDF4`).
   - **Semânticas obrigatórias (NUNCA reutilizar a cor `primary` para `success`!):**
     - `success`: `#15803D` (`successBg`: `#DCFCE7`, `successText`: `#166534`).
     - `warning`: `#B45309` (`warningBg`: `#FFF4DF`, `warningText`: `#92400E`).
     - `error`: `#B91C1C` (`errorBg`: `#FEE2E2`).
     - Textos neutros / rodapés: nunca usar `#94A3B8` sobre branco (`2,56:1`); usar `#475569` ou `#64748B` (`>= 4,6:1`).
2. **Terminologia Oficial:**
   - **PROIBIDO** usar "pastoral", "visita pastoral" ou "cuidado pastoral". Usar **"ministração"**, **"acompanhamento"** ou **"liderança"**.
   - Normalizar exibição de `"Quórum de élderes"` para `"Quórum de Élderes"` apenas na camada de renderização (preservando chaves canônicas internas dos dados/testes).
3. **Privacidade e LGPD (Telefones de Contato):**
   - Telefones NUNCA devem sair habilitados silenciosamente em planilhas ou PDFs analíticos.
   - Toda interface de exportação com dados nominais de contato DEVE expor um controle explícito **opt-in** (`includeContactInfo = false` por padrão), usando `<Checkbox />` do design system.
   - Sempre formatar via `formatarTelefoneBrasil` e sanitizar contra Formula Injection antes de gravar no Excel.
4. **Paridade Numérica Tela × PDF × Excel:**
   - Consumir diretamente os resultados consolidados (`getUnitAnalytics`, `getUnitNewMemberRetention`, `calculateFamilyAttendanceSummary`) — nunca recalcular frequência paralela em componentes de UI ou templates.
   - Períodos vazios (`0` reuniões concluídas) ou sem base (`totalBaptized === 0`, `prevAvg === 0`) devem exibir `"—"` ou estado vazio claro, nunca `"0%"` enganoso.
   - Na ordenação de listas de acompanhamento, priorizar `attentionStatus === 'drop'` ("Redução recente") no topo — nunca checar `category === 'drop'`, pois `"drop"` fica exclusivamente em `attentionStatus`.
5. **Higiene de Geração no Navegador:**
   - Usar `import()` dinâmico nos handlers da página para não inflar o bundle inicial do App Router.
   - Nunca usar `require(...)` síncrono para `date-fns/locale` ou módulos analíticos.
   - Sanitizar nomes de arquivo removendo acentos (`NFD`) e caracteres inválidos (`formatSafeUnitName`).
   - Sempre atrasar `URL.revokeObjectURL(url)` com `setTimeout(..., 4000)` para evitar falha de download em Safari/iOS e WebViews mobile.

---

## 2. Guias Especializados

Leia o guia correspondente antes de editar cada tipo de saída:
- **Geração e layout em `@react-pdf/renderer`:** `references/react-pdf-guide.md`
- **Planilhas, fórmulas e impressão em `ExcelJS`:** `references/exceljs-guide.md`

---

## 3. Fluxo de Interface e Acessibilidade de Exportação

- Preferir um componente dedicado (ex.: `components/unit/ExportUnitIndicatorsSheet.tsx`) com **um único `<AppBottomSheet>`** e `<StepTransition>` entre etapas, evitando múltiplos `AppBottomSheet` encadeados com `setTimeout`.
- Todas as opções clicáveis devem ser `<button type="button">` com `min-h-[44px]`, ícones em círculos `rounded-full` e sem classes `dark:*`.
- Validar guards de exportação usando sessões concluídas (`filteredSessions.length`), não sessões apenas de calendário (`no_meeting`/`not_recorded`).

---

## 4. Checklist de Validação Obrigatória

1. Rodar `npx.cmd tsx --test lib/analytics/__tests__/*.test.ts lib/export/__tests__/*.test.ts` — **0 falhas** (gerando Blobs reais de PDF em cenários de 0, 4 e 52 semanas e validando fórmulas/abas do Excel).
2. Rodar `npm run lint` e `npm run build` — **0 erros**.
3. Sempre que ferramentas de renderização visual estiverem disponíveis localmente (Poppler `pdftoppm` / LibreOffice `soffice`), renderizar amostras em PNG para inspecionar alinhamento de cabeçalhos, gráficos e larguras de coluna.

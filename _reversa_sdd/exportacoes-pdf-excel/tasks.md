# Exportações PDF e Excel (`exportacoes-pdf-excel`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`) e otimização de bundle (`01.08`).

## Pré-requisitos
- [ ] `indicadores-e-dados`, `atas-sacramentais` e `conferencias-e-formularios-publicos` disponíveis.

## Tarefas

- [ ] T-01, Preservar preparadores puros (`lib/export/reports/*`, `attendance-report-data.ts`, `sacramental-reports-data.ts`)
  - Origem no legado: `lib/export/reports/unit-report.ts`, `executive-report.ts`, `stake-report.ts`
  - Critério de pronto: Todos os `12` testes em `lib/export/__tests__/` passam sem regressão.
  - Confiança: 🟢

- [ ] T-02, Preservar templates PDF (`@react-pdf/renderer`) e componentes compartilhados
  - Origem no legado: `lib/export/pdf/generator.tsx`, `lib/export/pdf/components/*`, `lib/export/pdf/templates/*`
  - Critério de pronto: Todos os templates geram PDF válido sem erros de fonte ou quebra de paginação.
  - Confiança: 🟢

- [ ] T-03, Preservar geradores ExcelJS (`.xlsx`) com estilos centralizados
  - Origem no legado: `lib/export/excel/generator.ts`, `stake-generator.ts`, `organization-generator.ts`, `conference-confirmations-generator.ts`, `reorganization-checklist.ts`, `styles.ts`
  - Critério de pronto: Workbooks mantêm colunas, títulos e formatação esperados.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar paridade numérica entre `getUnitReportData` / `getStakeReportData` e `lib/analytics/*` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar exportação com período vazio e nomes sintéticos longos

## Tarefas de Migração de Dados

- [ ] TM-01, Garantir carregamento sob demanda (dynamic import) dos bundles pesados de PDF/Excel na etapa `01.08` e compatibilidade com DTOs vindos do Supabase na etapa `02.05`

## Ordem Sugerida
1. `T-01` → `T-02` e `T-03`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna funcional crítica; decisão de consolidação futura de `jspdf` → `@react-pdf/renderer` fica sujeita a aprovação de escopo.

# ADR-006 — Camada Analítica Pura e Exportação PDF/Excel em Duas Etapas

- **Status:** Implementado | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `lib/analytics/*.ts`, `lib/export/reports/*.ts`, `lib/export/pdf/*`, `lib/export/excel/*`

## Contexto
Os mesmos cálculos de frequência, retenção de novos membros e indicadores sacramentais alimentam a UI interativa, os relatórios em PDF e as planilhas Excel.

## Decisão
Isolar toda a matemática em funções puras em `lib/analytics/` (desacopladas do `localStorage`) e estruturar exportações em duas camadas: preparadores puros em `lib/export/reports/` (produzindo DTOs tipados) consumidos por templates `@react-pdf/renderer` e geradores `exceljs`.

## Consequências
- **Positivas:** Alta testabilidade (`85` arquivos `*.test.*` rodando via `npm run test:logic`), paridade entre tela/PDF/Excel e facilidade de reaproveitamento na migração para Supabase.
- **Negativas / Dívida:** Coexistem `@react-pdf/renderer` e `jspdf` (`attendance-pdf.ts`), exigindo atenção na etapa de refatoração (`01.04`).

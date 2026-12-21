# Geração de Relatórios PDF e Excel (`exportacoes-pdf-excel/geracao-relatorios-pdf-excel`), Tarefas de Implementação

> Tarefas extraídas para manutenção e performance.

## Pré-requisitos
- [ ] `exportacoes-pdf-excel` base disponível.

## Tarefas

- [ ] T-01, Preservar pipeline preparador → PDF/Excel em todas as modalidades (Unidade, Executivo, Estaca, Organização, Frequência, Atas, Conferências, Reorganização)
  - Origem no legado: `lib/export/reports/*`, `lib/export/pdf/*`, `lib/export/excel/*`
  - Critério de pronto: Todos os formatos geram saída válida e consistente com os testes existentes.
  - Confiança: 🟢

- [ ] T-02, Manter carregamento assíncrono/sob demanda das dependências pesadas (`@react-pdf/renderer`, `exceljs`, `jspdf`) e converter import estático remanescente de reorganização (`01.08`)
  - Origem no legado: `components/attendance/ExportAttendanceSheet.tsx:53,75`, `components/unit/ExportSacramentalReportsSheet.tsx:109`, `app/(app)/estaca/dados/client.tsx:434-469`, `app/(app)/unidade/dados/client.tsx:975-1160`, exceção estática em `app/(app)/estaca/gestao/unidades/reorganizacoes/page.tsx:21` e `reorganizar/page.tsx:36`
  - Critério de pronto: Páginas principais não carregam renderizadores PDF/Excel no bundle inicial sem necessidade.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar geração completa de `UnitReportData` e `StakeReportData` com fixture sintética (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar exportação de confirmações de conferência e checklist de reorganização

## Tarefas de Migração de Dados

- [ ] TM-01, Manter compatibilidade dos preparadores puros quando a origem de dados migrar para Supabase na etapa `02.05`

## Ordem Sugerida
1. `T-01` → `T-02`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica pendente.

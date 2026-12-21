# Geração de Relatórios PDF e Excel (`exportacoes-pdf-excel/geracao-relatorios-pdf-excel`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getUnitReportData` | `(...)` | `UnitReportData` | `lib/export/reports/unit-report.ts` |
| `getStakeReportData` | `(...)` | `StakeReportData` | `lib/export/reports/stake-report.ts` |
| `attendance-report-data.ts` | Preparadores Base Unidade / Estaca | Dados tabulares | `lib/export/attendance-report-data.ts` |
| `sacramental-reports-data.ts` | Preparadores de atas e indicadores sacramentais | Dados tabulares | `lib/export/sacramental-reports-data.ts` |

## Fluxo Principal
1. Componente de sheet/modal coleta opções de exportação (período, unidade/estaca, seções).
2. Invoca preparador correspondente em `lib/export/reports/` ou `lib/export/*-data.ts`.
3. Passa o objeto preparado para o renderizador PDF (`lib/export/pdf/*`) ou ExcelJS (`lib/export/excel/*`).
4. Dispara download no navegador com nome sanitizado de arquivo.

## Fluxos Alternativos
- **Ata individual:** `sacramental-minute-pdf.tsx` renderiza diretamente um `SacramentalMeetingRecord` único.

## Dependências
- `exportacoes-pdf-excel`, `indicadores-e-dados`, `atas-sacramentais`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Renderização exclusivamente client-side com importação das libs PDF/Excel | `lib/export/pdf/generator.tsx`, `lib/export/excel/generator.ts` | 🟢 |

## Estado Interno
- Stateless; buffers transitórios liberados após download.

## Observabilidade
- Validação automatizada nos `12` arquivos de teste em `lib/export/__tests__/`. 🟢

## Riscos e Lacunas
- 🟢 **Carregamento inicial de bundle (mapeado):** `ExportAttendanceSheet.tsx:53,75`, `ExportSacramentalReportsSheet.tsx:109`, `app/(app)/estaca/dados/client.tsx:434-469` e `app/(app)/unidade/dados/client.tsx:975-1160` já utilizam `import()` dinâmico; exceção confirmada em `app/(app)/estaca/gestao/unidades/reorganizacoes/page.tsx:21` e `reorganizar/page.tsx:36` (import estático de `downloadReorganizationExcel`, candidato a otimização em `01.08`).

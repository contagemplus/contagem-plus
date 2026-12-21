# Exportações PDF e Excel (`exportacoes-pdf-excel`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getUnitReportData` | `(...)` | `UnitReportData` | Preparador puro de relatório da unidade (`lib/export/reports/unit-report.ts`) |
| `getStakeReportData` | `(...)` | `StakeReportData` | Preparador puro de relatório da estaca (`lib/export/reports/stake-report.ts`) |
| `PdfHeader` / `PdfTable` / `PdfCohortChart` | Componentes React-PDF | JSX `@react-pdf/renderer` | Primitivas compartilhadas em `lib/export/pdf/components/*` |
| `excel/styles.ts` | Tokens e estilos ExcelJS | Objetos de estilo | Paleta e bordas reutilizáveis em `lib/export/excel/` |

## Fluxo Principal
1. O usuário abre o modal/sheet de exportação em `unidade/dados`, `estaca/dados`, `unidade/atas`, `conferencias` ou `reorganizacoes` e seleciona escopo/seções (`UnitExportOptions`, etc.).
2. O preparador em `lib/export/reports/` (ou `attendance-report-data.ts` / `sacramental-reports-data.ts`) agrega métricas via `lib/analytics/*` em um DTO puro.
3. Para PDF, `lib/export/pdf/generator.tsx` instancia o template `@react-pdf/renderer` correspondente e gera o `Blob` para download.
4. Para Excel, o gerador correspondente em `lib/export/excel/` cria workbook `ExcelJS` aplicando `excel/styles.ts` e faz download `.xlsx`.

## Fluxos Alternativos
- **Exportação auxiliar com `jspdf` / `jspdf-autotable`:** usada em fluxos legados/específicos (`attendance-pdf.ts`, `5` ocorrências) — manter compatibilidade até eventual consolidação.

## Dependências
- `indicadores-e-dados` (`lib/analytics/*`).
- `atas-sacramentais` (`SacramentalMeetingRecord`).
- `conferencias-e-formularios-publicos` (`ConferenceConfirmationResponse`).
- Bibliotecas externas: `@react-pdf/renderer`, `exceljs`, `jspdf`, `jspdf-autotable`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Preparação de dados puros separada de renderização PDF/XLSX (ADR-006) | `lib/export/reports/*` vs `lib/export/pdf/*` e `lib/export/excel/*` | 🟢 |
| Componentes gráficos vetoriais nativos em `@react-pdf/renderer` (sem captura de canvas DOM) | `lib/export/pdf/components/Pdf*Chart.tsx` | 🟢 |

## Estado Interno
- Stateless; apenas leitura de dados preparados e geração de `Blob` em memória para download client-side.

## Observabilidade
- Tratamento de erro na UI de exportação com feedback de toast; `12` arquivos de teste automatizado validam preparação e geração. 🟢

## Riscos e Lacunas
- 🟡 **Duplicação de engines PDF:** coexistência de `@react-pdf/renderer` e `jspdf` aumenta peso do bundle client-side (`01.08` / `01.13`).
- 🟡 **Tamanho de memória no browser:** exportações muito grandes de toda a Estaca executam no navegador; monitorar em `01.08`.

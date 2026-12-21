# Exportações PDF e Excel (`exportacoes-pdf-excel`)

> Especificação executável do módulo `exportacoes-pdf-excel` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Implementa a geração client-side de relatórios em PDF (`@react-pdf/renderer` e `jspdf`) e planilhas `.xlsx` (`exceljs`) para indicadores da Unidade/Estaca, relatórios executivos, atas sacramentais, listas de frequência, confirmações de conferências e checklists de reorganização.

## Responsabilidades
- Preparar estruturas de dados puros (`lib/export/reports/*`, `attendance-report-data.ts`, `sacramental-reports-data.ts`) consumindo `lib/analytics/*`.
- Renderizar PDFs declarativos via `@react-pdf/renderer` usando componentes e gráficos compartilhados (`PdfHeader`, `PdfFooter`, `PdfTable`, `PdfMetricCard`, `PdfCohortChart`, `PdfEvolutionChart`, `PdfHorizontalBarChart`).
- Renderizar planilhas Excel estruturadas e estilizadas via `exceljs` (`lib/export/excel/*`).
- Gerar PDFs/planilhas de listas de frequência e atas sacramentais.

## Regras de Negócio
- Separação obrigatória em duas etapas: preparadores puros em `lib/export/reports/` e renderizadores visuais em `lib/export/pdf/` e `lib/export/excel/` (ADR-006, skill `contagem-plus-exports`). 🟢
- Todas as exportações executam no navegador do usuário e produzem download local sem envio automático para serviços externos. 🟢
- Todos os relatórios numéricos reutilizam as funções de `lib/analytics/*` para garantir paridade exata entre tela, PDF e Excel (`_reversa_sdd/adrs/006-camada-analitica-pura-e-exportacao-em-duas-etapas.md`). 🟢
- Coexistem `@react-pdf/renderer` (templates principais) e `jspdf` / `jspdf-autotable` (uso auxiliar/legado em `5` ocorrências) (`_reversa_sdd/dependencies.md:29-32`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Preparar dados puros de relatórios de Unidade, Executivo, Estaca, Organização, Frequência e Atas | Must | Preparadores retornam DTOs completos consistentes com `lib/analytics/*` |
| RF-02 | Gerar relatórios PDF com gráficos vetoriais, cabeçalho institucional e tabelas paginadas | Must | `generator.tsx` e templates PDF geram `Blob` válido sem erro de layout ou quebra de texto |
| RF-03 | Gerar planilhas Excel `.xlsx` com abas, formatação e fórmulas/totais consistentes | Should | Geradores em `lib/export/excel/` produzem buffer `.xlsx` legível por Excel/LibreOffice |
| RF-04 | Exportar listas de confirmações de conferência e checklist de reorganização | Should | `conference-confirmations-generator.ts` e `reorganization-checklist.ts` geram arquivos compatíveis |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Manutenibilidade | Desacoplamento preparador → renderizador e estilos centralizados (`excel/styles.ts`) | `lib/export/reports/unit-report.ts`, `lib/export/excel/styles.ts` | 🟢 |
| Testabilidade | Cobertura por `12` arquivos de teste em `lib/export/__tests__/` | `_reversa_sdd/inventory.md:39` | 🟢 |

> Inferido a partir do código. Validar se `jspdf` pode ser unificado em `@react-pdf/renderer` em refatoração futura.

## Critérios de Aceitação

```gherkin
Dado dados sintéticos válidos da Unidade Exemplo 1
Quando `getUnitReportData` prepara o relatório e o gerador PDF/Excel é acionado
Então os totais e médias do arquivo gerado coincidem exatamente com os KPIs de `getUnitAnalytics`

Dado um conjunto vazio de sessões no período filtrado
Quando o preparador de relatório é executado
Então gera estrutura válida com valores zerados sem lançar exceções
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Principal meio de prestação de contas e impressão nas unidades e estaca |
| RF-03, RF-04 | Should | Planilhas operacionais para conferências, reorganizações e listas |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/export/reports/unit-report.ts`, `executive-report.ts`, `stake-report.ts` | `getUnitReportData`, `getStakeReportData` | 🟢 |
| `lib/export/pdf/generator.tsx` | Gerador PDF `@react-pdf/renderer` | 🟢 |
| `lib/export/pdf/templates/*` | Templates PDF (`unit-report`, `stake-report`, `sacramental-minute-pdf`, etc.) | 🟢 |
| `lib/export/excel/generator.ts`, `stake-generator.ts`, `organization-generator.ts` | Geradores `.xlsx` via `exceljs` | 🟢 |
| `lib/export/excel/conference-confirmations-generator.ts`, `reorganization-checklist.ts` | Planilhas de conferências e reorganização | 🟢 |
| `lib/export/attendance-pdf.ts`, `attendance-excel.ts` | Listas de frequência base Unidade/Estaca | 🟢 |

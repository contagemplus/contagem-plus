# Geração de Relatórios PDF e Excel (`exportacoes-pdf-excel/geracao-relatorios-pdf-excel`)

> Caso de uso aninhado de `exportacoes-pdf-excel` (`granularity = hybrid`).

## Visão Geral
Cobre o fluxo completo do usuário ao configurar opções de exportação e gerar relatórios em PDF ou planilhas Excel nos módulos de Indicadores, Atas Sacramentais, Listas de Frequência, Conferências e Reorganização.

## Responsabilidades
- Aplicar filtros e opções selecionadas pelo usuário (`UnitExportOptions`, filtros de frequência/conferência).
- Orquestrar preparação pura → renderização PDF ou ExcelJS → download no navegador.
- Garantir ausência de vazamento de dados fora do escopo autorizado e consistência com a skill `contagem-plus-exports`.

## Regras de Negócio
- Todo relatório deve ser gerado a partir de dados preparados sem cálculos duplicados dentro do componente JSX/PDF ou da planilha (`lib/export/reports/*`). 🟢
- Gráficos em PDF utilizam SVG vetorial nativo do `@react-pdf/renderer` (`PdfCohortChart`, `PdfEvolutionChart`, `PdfHorizontalBarChart`). 🟢
- Planilhas de frequência distinguem Base Unidade e Base Estaca (`attendance-excel.ts`, `attendance-report-data.ts`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Exportar relatório completo ou executivo em PDF conforme opções marcadas | Must | Seções desmarcadas são omitidas e seções marcadas aparecem com dados exatos |
| RF-02 | Exportar planilha `.xlsx` de indicadores, frequência, confirmações ou reorganização | Should | Arquivo baixado abre corretamente com múltiplas abas formatadas |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Consistência | Padronização de estilos via `lib/export/excel/styles.ts` e componentes `lib/export/pdf/components/*` | `lib/export/excel/styles.ts`, `lib/export/pdf/components/*` | 🟢 |

> Inferido a partir do código. Validar tempo de geração em dispositivos mobile de entrada na etapa `01.08`.

## Critérios de Aceitação

```gherkin
Dado um usuário em `/unidade/dados` com filtros de período aplicados
Quando aciona a exportação em PDF selecionando apenas indicadores de frequência
Então o preparador `getUnitReportData` inclui somente as seções solicitadas e gera o PDF correspondente

Dado uma conferência com respostas registradas em `/confirmar-presenca/[token]`
Quando o administrador exporta a planilha de confirmações
Então `conference-confirmations-generator.ts` gera um `.xlsx` listando participantes e sessões confirmadas
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Principal entregável documental para reuniões de conselho |
| RF-02 | Should | Uso administrativo complementar em planilhas |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/export/reports/unit-report.ts` | `getUnitReportData` | 🟢 |
| `lib/export/reports/executive-report.ts` | `getExecutiveReportData` | 🟢 |
| `lib/export/reports/stake-report.ts` | `getStakeReportData` | 🟢 |
| `lib/export/pdf/generator.tsx` | Gerador principal PDF | 🟢 |
| `lib/export/excel/generator.ts` | Gerador principal Excel | 🟢 |

# Guia Técnico — Planilhas Excel no Contagem+ (`ExcelJS`)

## 1. Configuração do Workbook e Recálculo
- Sempre configurar `workbook.calcProperties = { fullCalcOnLoad: true }`.
- Em **toda célula com fórmula**, fornecer sempre `{ formula: '...', result: valorCalculado }` para compatibilidade imediata com pré-visualizadores móveis, iOS QuickLook e Google Sheets.
- Não usar funções de matriz dinâmica (`FILTER`, `XLOOKUP`, `SORT`, `SEQUENCE`) nem funções voláteis (`INDIRECT`, `OFFSET`).
- Proteger todas as divisões contra `#DIV/0!` usando `IF(denominador>0, numerador/denominador, 0)`.

## 2. AutoFilter, Rodapés e Ordenação Segura
- **Nunca** aplicar `autoFilter = 'A1:H1'` sem definir a linha final quando houver rodapé abaixo da tabela — o Excel inclui o rodapé no intervalo filtrável e corrompe ordenações.
- Padrão obrigatório para qualquer aba tabular com rodapé:
  1. Dados nas linhas `2..lastDataRow`.
  2. Adicionar **1 linha em branco** (`ws.addRow([])`) separando os dados do rodapé.
  3. Usar **`SUBTOTAL(101, ...)`** (média visível) ou **`SUBTOTAL(109, ...)`** (soma visível) no rodapé, para que filtrar por organização atualize os totais corretamente.
  4. Definir `ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: lastDataRow, column: ws.columns.length } }`.
- Nunca usar células mescladas em abas de dados (`Participantes`, `Histórico`, `Acompanhamento`, `Evolução`, `Grupos Familiares`, `Chamados`). Reserve mesclagens apenas para blocos visuais do `Resumo` e títulos de banner.

## 3. Tipos Nativos, Datas e Fórmulas Limpas
- **Datas reais:** converter `YYYY-MM-DD` ao **meio-dia local** (`new Date(year, month - 1, day, 12, 0, 0)`) com `cell.numFmt = 'dd/mm/yyyy'` (evita shift de 1 dia em UTC-3 e habilita ordenação/filtros nativos do Excel).
- **Nunca misturar número com texto** em colunas analíticas:
  - Em vez de `"2 de 12"` ou `"25%"` como string, usar colunas numéricas separadas (`Presenças`, `Reuniões elegíveis`, `% Participação` com fórmula e `0.0%`).
  - Separar métricas híbridas (ex.: `Maior participação` numérico e `Data da maior participação` em linhas ou colunas distintas).
- **Histórico domingo a domingo (`Percentual`):** dividir `COUNTIF(range, "✓")` exclusivamente pelas **reuniões elegíveis** (`COUNTIF(range,"✓")+COUNTIF(range,"×")`), ignorando células `"-"`.
- Em cabeçalhos de data do `Histórico`, formatar sempre como `dd/MM/yyyy` (nunca ISO cru `YYYY-MM-DD`).

## 4. Segurança (Anti-Formula Injection) e Impressão
- Passar **toda string vinda do usuário/cadastro** (nomes, telefones, títulos de chamados, famílias, unidade) por `sanitizeExcelString` antes de gravar na célula — prefixando `'`, quando iniciar com `=`, `+`, `-`, `@`, `\t` ou `\r` (mantendo `'-'` e `'—'` isolados).
- Definir largura `>= 32` para a coluna `Organização` para não truncar `"Quóruns do Sacerdócio Aarônico"`.
- Para matrizes de `Histórico` com `dates.length > 14` (ex.: ano inteiro, até 52 semanas), configurar `pageSetup.fitToWidth = 0` e `pageSetup.printTitlesColumn = 'A:B'` (ou `'A:A'` por organização) para manter a impressão legível em múltiplas páginas horizontais.

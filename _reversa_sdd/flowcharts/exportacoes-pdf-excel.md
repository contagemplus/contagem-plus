# Fluxograma — `exportacoes-pdf-excel` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Solicitacao de exportacao na UI (Unidade, Estaca, Atas ou Conferencia)"] --> B["Camada Preparadora (lib/export/reports/* ou attendance-report-data.ts)"]
    B --> C["Consultar lib/analytics/* e formatar DTO puro (UnitReportData / StakeReportData / ExecutiveReportData)"]
    C --> D{"Formato selecionado?"}
    D -- PDF --> E["Templates @react-pdf/renderer (lib/export/pdf/templates/*) + componentes PdfHeader/PdfTable/Charts"]
    E --> F["Gerar Blob PDF (ou fluxo auxiliar jspdf em attendance-pdf.ts) e iniciar download"]
    D -- Excel --> G["Geradores ExcelJS (lib/export/excel/*) com estilos padronizados (styles.ts)"]
    G --> H["Gerar buffer .xlsx e iniciar download"]
```

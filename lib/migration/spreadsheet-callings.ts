import ExcelJS from 'exceljs';
import { validateUploadedSpreadsheetBuffer } from '@/lib/migration/spreadsheet-members';
import {
  MAX_CALLINGS_SPREADSHEET_ROWS,
  decodeCsvBuffer,
  detectCsvDelimiter,
  parseCallingsRows,
  parseCsvLine,
  type ParsedCallingsSpreadsheet,
} from '@/lib/migration/spreadsheet-callings-core';

export * from '@/lib/migration/spreadsheet-callings-core';

/**
 * Lê e interpreta uma planilha LCR de chamados (Estaca ou Unidade) em buffer `.xlsx` ou `.csv`.
 */
export async function parseCallingsSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string
): Promise<
  | { ok: true; data: ParsedCallingsSpreadsheet }
  | { ok: false; status: 400 | 413; error: string }
> {
  const validation = validateUploadedSpreadsheetBuffer(buffer, fileName);
  if (!validation.ok) return validation;

  let rawRows: unknown[][];
  try {
    if (validation.ext === '.csv') {
      const content = decodeCsvBuffer(buffer);
      const lines = content.split(/\r?\n/);
      if (lines.length > MAX_CALLINGS_SPREADSHEET_ROWS + 50) {
        return {
          ok: false,
          status: 400,
          error: `A planilha excede o limite de ${MAX_CALLINGS_SPREADSHEET_ROWS} linhas por importação.`,
        };
      }
      const delimiter = detectCsvDelimiter(lines);
      rawRows = lines.map((line) => (line.trim() === '' ? [] : parseCsvLine(line, delimiter)));
    } else {
      const workbook = new ExcelJS.Workbook();
      const arrayBuffer = buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength
      ) as ArrayBuffer;
      await workbook.xlsx.load(arrayBuffer);
      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        return { ok: false, status: 400, error: 'A planilha .xlsx não possui nenhuma aba.' };
      }
      if (worksheet.rowCount > MAX_CALLINGS_SPREADSHEET_ROWS + 50) {
        return {
          ok: false,
          status: 400,
          error: `A planilha excede o limite de ${MAX_CALLINGS_SPREADSHEET_ROWS} linhas por importação.`,
        };
      }
      rawRows = [];
      worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        if (rawRows.length > MAX_CALLINGS_SPREADSHEET_ROWS + 20) return;
        const values: unknown[] = [];
        for (let c = 1; c <= Math.max(row.cellCount, 4); c += 1) {
          values.push(row.getCell(c).value);
        }
        while (rawRows.length < rowNumber - 1) rawRows.push([]);
        rawRows.push(values);
      });
    }
  } catch (err) {
    return {
      ok: false,
      status: 400,
      error: err instanceof Error ? err.message : 'Não foi possível ler a planilha enviada.',
    };
  }

  return {
    ok: true,
    data: parseCallingsRows(rawRows),
  };
}

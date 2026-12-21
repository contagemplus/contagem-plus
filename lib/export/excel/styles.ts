import * as ExcelJS from 'exceljs';

export const EXCEL_COLORS = {
  primary: 'FF0F766E', // Teal 700 (Base Unidade — >= 4,5:1 em branco)
  primaryDark: 'FF115E59', // Teal 800
  textDark: 'FF0F172A', // Slate 900
  textMuted: 'FF475569', // Slate 600
  bgZebra: 'FFF8FAFC', // Slate 50
  bgTotal: 'FFF1F5F9', // Slate 100
  borderLight: 'FFE2E8F0', // Slate 200
  borderStrong: 'FFCBD5E1', // Slate 300
  statusSuccess: 'FF15803D', // Green 700
  statusWarning: 'FFB45309', // Amber 700
  statusDanger: 'FFB91C1C', // Red 700
} as const;

export const DEFAULT_EXCEL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
  left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
  bottom: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
  right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
};

export const TOTAL_EXCEL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: EXCEL_COLORS.borderStrong } },
  left: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
  bottom: { style: 'double', color: { argb: EXCEL_COLORS.borderStrong } },
  right: { style: 'thin', color: { argb: EXCEL_COLORS.borderLight } },
};

export function normalizeOrgLabel(name?: string | null): string {
  if (!name) return 'Sem organização identificada';
  const trimmed = name.trim();
  if (trimmed.toLowerCase() === 'quórum de élderes') return 'Quórum de Élderes';
  if (trimmed.toLowerCase() === 'não definido') return 'Sem organização identificada';
  return trimmed;
}

/**
 * Converte data YYYY-MM-DD (ou ISO) em objeto Date ao meio-dia local para evitar
 * deslocamento de dia em fusos negativos (ex: UTC-3) ao formatar no Excel.
 */
export function parseIsoToExcelDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const clean = String(dateStr).split('T')[0].trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day, 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function applyExcelHeaderStyle(
  row: ExcelJS.Row,
  bgArgb: string = EXCEL_COLORS.primary
) {
  row.height = 26;
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
    cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFFFFFFF' }, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = DEFAULT_EXCEL_BORDER;
  });
}

export function applyExcelDataRowStyle(row: ExcelJS.Row, isEven: boolean, wrapText = false) {
  if (!wrapText) {
    row.height = 20;
  }
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.border = DEFAULT_EXCEL_BORDER;
    if (!cell.font) {
      cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    }
    if (!cell.fill) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? EXCEL_COLORS.bgZebra : 'FFFFFFFF' },
      };
    }
    cell.alignment = {
      ...(cell.alignment || {}),
      vertical: 'middle',
      ...(wrapText ? { wrapText: true } : {}),
    };
  });
}

export function applyExcelTotalRowStyle(row: ExcelJS.Row) {
  row.height = 22;
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.border = TOTAL_EXCEL_BORDER;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.bgTotal } };
    cell.font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark }, bold: true };
    if (!cell.alignment) {
      cell.alignment = { vertical: 'middle' };
    }
  });
}

export async function triggerExcelDownload(workbook: ExcelJS.Workbook, fileName: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      window.URL.revokeObjectURL(url);
    }, 4000);
  }
}

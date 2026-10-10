import * as ExcelJS from 'exceljs';
import { UnitReorganization } from '../../types';
import { normalizeUnitSlug } from '../../utils/string';

/**
 * Gera a planilha oficial de conferência para a Reorganização de Unidades.
 * Contém estritamente os campos autorizados para leitura e registro de ata:
 * - Nome do Membro
 * - Família
 * - Unidade Anterior
 * - Unidade de Destino
 * - Data Efetiva
 *
 * Não inclui: frequência, endereços, notas confidenciais ou chamados.
 */
export async function buildReorganizationExcelWorkbook(
  reorganization: UnitReorganization
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.title = 'Reorganização de Unidades - Conferência';
  workbook.created = new Date();

  // Cores da identidade visual Contagem+
  const THEME_PRIMARY = 'FF0D9488'; // #0D9488 Teal
  const TEXT_DARK = 'FF0F172A';     // Slate 900
  const TEXT_MUTED = 'FF64748B';    // Slate 500
  const BG_LIGHT = 'FFF8FAFC';      // Slate 50
  const BORDER_COLOR = 'FFE2E8F0';  // Slate 200

  const defaultBorderStyle: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: BORDER_COLOR } },
    left: { style: 'thin', color: { argb: BORDER_COLOR } },
    bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
    right: { style: 'thin', color: { argb: BORDER_COLOR } },
  };

  const ws = workbook.addWorksheet('Reorganização', {
    views: [{ showGridLines: true }],
  });

  // Configuração das colunas
  ws.columns = [
    { key: 'index', width: 8 },
    { key: 'fullName', width: 38 },
    { key: 'family', width: 24 },
    { key: 'sourceUnit', width: 24 },
    { key: 'destinationUnit', width: 24 },
    { key: 'effectiveDate', width: 18 },
  ];

  // 1. Cabeçalho Geral
  ws.mergeCells('A1:F1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'CONTAGEM+ | CONFERÊNCIA DE REORGANIZAÇÃO DE UNIDADES';
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: THEME_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 30;

  ws.mergeCells('A2:F2');
  const subCell = ws.getCell('A2');
  subCell.value = `Unidade de Destino: ${reorganization.destinationUnitName}  •  Data Efetiva: ${reorganization.effectiveDate}  •  Total: ${reorganization.transferredMembersSnapshot?.length || reorganization.selectedMemberIds.length} membros`;
  subCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: TEXT_MUTED } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(2).height = 20;

  // Linha em branco
  ws.addRow([]);

  // 2. Cabeçalho da Tabela (Linha 4)
  const headerRow = ws.addRow([
    'Item',
    'Nome do Membro',
    'Família',
    'Unidade Anterior',
    'Unidade de Destino',
    'Data Efetiva',
  ]);
  headerRow.height = 26;

  headerRow.eachCell(cell => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: THEME_PRIMARY },
    };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = defaultBorderStyle;
  });

  // 3. Linhas de Dados
  const snapshots = reorganization.transferredMembersSnapshot || [];
  
  if (snapshots.length === 0) {
    const emptyRow = ws.addRow(['', 'Nenhum membro registrado nesta transferência.', '', '', '', '']);
    emptyRow.getCell(2).font = { italic: true, color: { argb: TEXT_MUTED } };
  } else {
    // Ordena alfabeticamente por nome para conferência
    const sorted = [...snapshots].sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

    sorted.forEach((item, index) => {
      const row = ws.addRow([
        index + 1,
        item.fullName,
        item.familyName ? `Família ${item.familyName}` : '—',
        item.sourceUnitName,
        item.destinationUnitName,
        reorganization.effectiveDate,
      ]);
      row.height = 22;

      row.eachCell((cell, colNumber) => {
        cell.border = defaultBorderStyle;
        cell.font = { name: 'Arial', size: 10, color: { argb: TEXT_DARK } };

        if (index % 2 === 1) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: BG_LIGHT },
          };
        }

        if (colNumber === 1 || colNumber === 6) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      });
    });
  }

  // Linha final com totalizador
  const totalRow = ws.addRow([
    '',
    `Total de Membros: ${snapshots.length}`,
    '',
    '',
    '',
    '',
  ]);
  totalRow.height = 24;
  totalRow.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: THEME_PRIMARY } };

  return workbook;
}

/**
 * Dispara o download imediato no navegador da planilha formatada.
 */
export async function downloadReorganizationExcel(reorganization: UnitReorganization): Promise<void> {
  const workbook = await buildReorganizationExcelWorkbook(reorganization);
  const buffer = await workbook.xlsx.writeBuffer();

  const destSlug = normalizeUnitSlug(reorganization.destinationUnitName || 'Unidade');
  const dateStr = reorganization.effectiveDate || 'reorganizacao';
  const filename = `Reorganizacao_${destSlug}_${dateStr}.xlsx`;

  if (typeof window !== 'undefined') {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }
}

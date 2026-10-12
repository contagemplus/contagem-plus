import fs from 'fs';
import path from 'path';
import * as ExcelJS from 'exceljs';

const TEST_DIR = path.join(__dirname, 'test_excels');

async function inspectWorkbook(filename: string) {
  const filePath = path.join(TEST_DIR, filename);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);

  console.log(`\n================================================================================`);
  console.log(`ARQUIVO: ${filename} | ABAS: ${wb.worksheets.length}`);
  console.log(`================================================================================`);

  for (const ws of wb.worksheets) {
    console.log(`\n--- ABA: "${ws.name}" (id: ${ws.id}) ---`);
    console.log(`Linhas: ${ws.rowCount} | Colunas: ${ws.columnCount}`);
    
    // View config
    console.log(`Views:`, JSON.stringify(ws.views));
    console.log(`AutoFilter:`, ws.autoFilter || 'NENHUM');
    console.log(`PageSetup:`, JSON.stringify(ws.pageSetup || {}));

    // Columns
    const cols = ws.columns || [];
    console.log(`Colunas (${cols.length}):`);
    cols.forEach((c, idx) => {
      const colLetter = ws.getColumn(idx + 1).letter;
      const headerVal = ws.getRow(1).getCell(idx + 1).value;
      console.log(`  [${colLetter}] header: "${headerVal}" | width: ${c?.width || ws.getColumn(idx + 1).width || 'auto'} | numFmt: ${c?.numFmt || ws.getColumn(idx + 1).numFmt || 'none'}`);
    });

    // Sample data inspection
    console.log(`Amostra de Células (primeiras 5 linhas e colunas):`);
    const maxRowInspect = Math.min(ws.rowCount, 8);
    for (let r = 1; r <= maxRowInspect; r++) {
      const row = ws.getRow(r);
      const cellsInfo: string[] = [];
      const maxColInspect = Math.min(ws.columnCount, 8);
      for (let c = 1; c <= maxColInspect; c++) {
        const cell = row.getCell(c);
        let val = cell.value;
        if (typeof val === 'object' && val !== null) {
          val = JSON.stringify(val);
        }
        const type = cell.type; // 0=null, 1=merge, 2=number, 3=string, 4=date, 5=hyperlink, 6=formula, 7=sharedString, 8=boolean, 9=error
        const numFmt = cell.numFmt || '';
        const fill = cell.fill ? 'fill' : 'no-fill';
        cellsInfo.push(`C${c}(t:${type},fmt:"${numFmt}",${fill}): "${val}"`);
      }
      console.log(`  Linha ${r}: ${cellsInfo.slice(0, 4).join(' | ')}`);
    }

    // Checking formula usage
    let formulaCount = 0;
    let numberCount = 0;
    let stringCount = 0;
    let dateCount = 0;
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.type === ExcelJS.ValueType.Formula) formulaCount++;
        else if (cell.type === ExcelJS.ValueType.Number) numberCount++;
        else if (cell.type === ExcelJS.ValueType.String) stringCount++;
        else if (cell.type === ExcelJS.ValueType.Date) dateCount++;
      });
    });
    console.log(`Estatísticas de Tipos na Aba: Fórmulas: ${formulaCount} | Números: ${numberCount} | Strings: ${stringCount} | Datas: ${dateCount}`);
  }
}

async function run() {
  const files = fs.readdirSync(TEST_DIR).filter(f => f.endsWith('.xlsx'));
  for (const f of files) {
    await inspectWorkbook(f);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildReorganizationExcelWorkbook } from '../excel/reorganization-checklist';
import { UnitReorganization } from '../../types';

describe('Reorganization Excel Checklist Exporter', () => {
  it('1. gera workbook com cabeçalho correto e apenas colunas autorizadas', async () => {
    const mockReorg: UnitReorganization = {
      id: 'reorg_test_1',
      stakeId: 's1',
      destinationUnitId: 'u2',
      destinationUnitName: 'Ala Eldorado',
      sourceUnitIds: ['u1'],
      sourceUnitNames: ['Ala Barreiro'],
      effectiveDate: '2026-10-18',
      status: 'completed',
      selectedMemberIds: ['m1', 'm2'],
      transferredMembersSnapshot: [
        {
          memberId: 'm1',
          fullName: 'Carlos Silva',
          sourceUnitId: 'u1',
          sourceUnitName: 'Ala Barreiro',
          destinationUnitId: 'u2',
          destinationUnitName: 'Ala Eldorado',
          familyName: 'Silva',
        },
        {
          memberId: 'm2',
          fullName: 'Mariana Santos',
          sourceUnitId: 'u1',
          sourceUnitName: 'Ala Barreiro',
          destinationUnitId: 'u2',
          destinationUnitName: 'Ala Eldorado',
        },
      ],
      createdAt: '2026-10-08T00:00:00.000Z',
      updatedAt: '2026-10-08T00:00:00.000Z',
    };

    const workbook = await buildReorganizationExcelWorkbook(mockReorg);
    assert.ok(workbook);

    const sheet = workbook.getWorksheet('Reorganização');
    assert.ok(sheet);

    // Linha 4 é o cabeçalho
    const headerRow = sheet.getRow(4);
    assert.equal(headerRow.getCell(1).value, 'Item');
    assert.equal(headerRow.getCell(2).value, 'Nome do Membro');
    assert.equal(headerRow.getCell(3).value, 'Família');
    assert.equal(headerRow.getCell(4).value, 'Unidade Anterior');
    assert.equal(headerRow.getCell(5).value, 'Unidade de Destino');
    assert.equal(headerRow.getCell(6).value, 'Data Efetiva');

    // Linha 5 é o primeiro membro (ordenado alfabeticamente: Carlos Silva)
    const row5 = sheet.getRow(5);
    assert.equal(row5.getCell(2).value, 'Carlos Silva');
    assert.equal(row5.getCell(3).value, 'Família Silva');
    assert.equal(row5.getCell(4).value, 'Ala Barreiro');
    assert.equal(row5.getCell(5).value, 'Ala Eldorado');
    assert.equal(row5.getCell(6).value, '2026-10-18');

    // Linha 6 é o segundo membro (Mariana Santos sem família -> '—')
    const row6 = sheet.getRow(6);
    assert.equal(row6.getCell(2).value, 'Mariana Santos');
    assert.equal(row6.getCell(3).value, '—');

    // Buffer é gerado com sucesso
    const buffer = await workbook.xlsx.writeBuffer();
    assert.ok(buffer.byteLength > 0);
  });
});

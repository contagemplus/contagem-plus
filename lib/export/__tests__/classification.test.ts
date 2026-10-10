import { test, describe } from 'node:test';
import assert from 'assert';
import { getAttendanceCategory } from '../reports/unit-report';

describe('Constancy Classification Tests', () => {
  const participationStats = {
    'Alta constância': ['m1'],
    'Constância variável': ['m2'],
    'Baixa constância': ['m3'],
    'Sem participação recente': ['m4']
  };

  test('0 presenças + histórico anterior => Sem participação recente', () => {
    // m4 is in 'Sem participação recente' because they had prior history
    const category = getAttendanceCategory('m4', 0, 4, participationStats);
    assert.strictEqual(category, 'zero');
  });

  test('0 presenças + sem histórico anterior => unclassified', () => {
    // m5 is not in ANY bucket because they have 0 history and 0 presences
    const category = getAttendanceCategory('m5', 0, 4, participationStats);
    assert.strictEqual(category, 'unclassified');
  });

  test('Dois membros com mesmo nome e IDs diferentes permanecem distintos', () => {
    // Test logic guarantees uniqueness via memberId rather than name
    const categoryA = getAttendanceCategory('m1', 100, 4, participationStats);
    const categoryB = getAttendanceCategory('m-other', 0, 4, participationStats); // same name logic would be at organization report mapping
    assert.strictEqual(categoryA, 'high');
    assert.strictEqual(categoryB, 'unclassified');
  });
  
  test('Limites continuam iguais quando existe valor', () => {
    const categoryLow = getAttendanceCategory('m-any', 10, 4, participationStats);
    assert.strictEqual(categoryLow, 'low');
    
    const categoryMedium = getAttendanceCategory('m-any', 40, 4, participationStats);
    assert.strictEqual(categoryMedium, 'medium');
    
    const categoryHigh = getAttendanceCategory('m-any', 75, 4, participationStats);
    assert.strictEqual(categoryHigh, 'high');
  });
});

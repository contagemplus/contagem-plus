import { describe, it } from 'node:test';
import assert from 'node:assert';
import { normalizeUnitSlug } from '../string';

describe('normalizeUnitSlug', () => {
  it('should normalize Ala São João correctly', () => {
    assert.strictEqual(normalizeUnitSlug('Ala São João'), 'Ala-Sao-Joao');
  });
});

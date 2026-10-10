import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateId } from '../id';

describe('Centralized generateId utility', () => {
  it('1. deve gerar UUID v4 no formato padrão xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx', () => {
    const id = generateId();
    assert.equal(typeof id, 'string');
    assert.equal(id.length, 36);
    // Verifica formato UUID v4
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    assert.ok(uuidRegex.test(id), `ID gerado não é um UUID v4 válido: ${id}`);
  });

  it('2. deve funcionar com fallback quando crypto.randomUUID não existe (ex: Chrome Android por IP local)', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

    try {
      // Simula ambiente onde crypto.randomUUID é undefined
      Object.defineProperty(globalThis, 'crypto', {
        value: {
          getRandomValues: originalDescriptor?.value?.getRandomValues?.bind(originalDescriptor?.value),
          randomUUID: undefined,
        },
        configurable: true,
        writable: true,
      });

      const fallbackId = generateId();
      assert.equal(typeof fallbackId, 'string');
      assert.equal(fallbackId.length, 36);
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      assert.ok(uuidRegex.test(fallbackId), `Fallback ID não é válido: ${fallbackId}`);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'crypto', originalDescriptor);
      }
    }
  });

  it('3. deve funcionar mesmo se globalThis.crypto for completamente indefinido', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

    try {
      Object.defineProperty(globalThis, 'crypto', {
        value: undefined,
        configurable: true,
        writable: true,
      });

      const mathRandomId = generateId();
      assert.equal(typeof mathRandomId, 'string');
      assert.equal(mathRandomId.length, 36);
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      assert.ok(uuidRegex.test(mathRandomId), `Math.random fallback ID não é válido: ${mathRandomId}`);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'crypto', originalDescriptor);
      }
    }
  });

  it('4. deve gerar IDs únicos sem colisões em lote', () => {
    const set = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = generateId();
      assert.equal(set.has(id), false, `Colisão detectada para o ID: ${id}`);
      set.add(id);
    }
    assert.equal(set.size, 1000);
  });
});

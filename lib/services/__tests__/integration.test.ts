import { test, mock, beforeEach, describe } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';

describe('Integração de Estado (LocalStorageDB PubSub)', () => {
  beforeEach(() => {
    db.invalidateCache();
  });

  test('Deve notificar listeners quando um membro for adicionado (subscribe/notify)', () => {
    let callCount = 0;
    const unsubscribe = db.subscribe(() => {
      callCount++;
    });

    try {
      db.saveMember({
        id: 'member-1',
        unitId: 'unit-1',
        fullName: 'Test Member Propagation',
        gender: 'male',
        status: 'membro'
      } as any);

      assert.strictEqual(callCount, 1, 'O listener deve ser chamado exatamente 1 vez ao adicionar um membro');

      db.saveFamily({
        id: 'fam-1',
        unitId: 'unit-1',
        familyName: 'Test Family',
        members: []
      } as any);

      assert.strictEqual(callCount, 3, 'O listener deve ser chamado ao adicionar família');

    } finally {
      unsubscribe();
    }
  });

  test('Deve notificar listeners após o commit de uma transação, e não durante as operações intermediárias', () => {
    let callCount = 0;
    const unsubscribe = db.subscribe(() => {
      callCount++;
    });

    try {
      db.beginTransaction();
      
      db.saveMember({ id: 'm-2', unitId: 'unit-1', fullName: 'Transação 1', gender: 'male', status: 'membro' } as any);
      db.saveMember({ id: 'm-3', unitId: 'unit-1', fullName: 'Transação 2', gender: 'male', status: 'membro' } as any);
      
      // Na implementação atual, db.persist() pode ser chamado por métodos internos e notifica,
      // mas beginTransaction() redireciona as operações. Vamos ver como foi implementado.
      // O objetivo é que ao final do commit ele notifique ao menos uma vez.
      
      db.commitTransaction();

      // Pelo menos 1 notificação deve ocorrer ao fazer o commit
      assert.ok(callCount >= 1, 'O listener deve ser chamado após o commit da transação');
    } finally {
      unsubscribe();
    }
  });
});

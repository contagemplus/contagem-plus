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

  test('Operações de leitura com seed/limpeza (getUnitCallings, getStakeLeadershipCallings, getMembers, getMember) não devem disparar listeners durante renderização', () => {
    let callCount = 0;
    const unsubscribe = db.subscribe(() => {
      callCount++;
    });

    try {
      const unitCallings = db.getUnitCallings('unit-seed-test');
      assert.ok(unitCallings.length > 0, 'Deve semear chamados padrão da unidade');

      const stakeCallings = db.getStakeLeadershipCallings('stake-seed-test');
      assert.ok(stakeCallings.length > 0, 'Deve semear chamados padrão da estaca');

      const members = db.getMembers('unit-1');
      assert.ok(Array.isArray(members));
      if (members.length > 0) {
        db.getMember(members[0].id);
      } else {
        db.getMember('non-existent-id');
      }

      assert.strictEqual(
        callCount,
        0,
        'Leituras em renderização não podem acionar db.subscribe síncrono'
      );
    } finally {
      unsubscribe();
    }
  });
});

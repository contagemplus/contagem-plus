import { describe, it } from 'node:test';
import assert from 'node:assert';
import { calculateMemberStatus } from '../../analytics/member-status';
import { calculateAge, formatAddressLines } from '../../utils';
import { normalizarTelefoneBrasil } from '../../utils/phone';

describe('Member Status & Formatting Tests', () => {
  it('1. batismo recente resulta em status novo_membro', () => {
    const status = calculateMemberStatus({ baptismDate: '2026-01-01' });
    assert.strictEqual(status, 'novo_membro');
  });

  it('2. batismo antigo resulta em status membro', () => {
    const status = calculateMemberStatus({ baptismDate: '2024-01-01' });
    assert.strictEqual(status, 'membro');
  });

  it('3. amigo da Igreja sem batismo resulta em amigo_da_igreja', () => {
    const status = calculateMemberStatus({ isFriendOfChurch: true });
    assert.strictEqual(status, 'amigo_da_igreja');
  });

  it('4. batismo informado como mês/ano resulta em membro', () => {
    const status = calculateMemberStatus({ baptismDate: '05/2023' });
    assert.strictEqual(status, 'membro');
  });

  it('5. batismo sem ano informado resulta em membro', () => {
    const status = calculateMemberStatus({ baptismDate: '15/03' });
    assert.strictEqual(status, 'membro');
  });

  it('6. idade sem ano de nascimento resulta em null', () => {
    const age = calculateAge({ birthDay: 10, birthMonth: 5 });
    assert.strictEqual(age, null);
  });

  it('7. formatação de endereço com complemento', () => {
    const address = formatAddressLines({ street: 'Rua A', number: '123', complement: 'Apto 101' });
    assert.deepStrictEqual(address, {
      streetLine: 'Rua A, 123, Apto 101',
      neighborhood: undefined,
      cityState: undefined,
      fullText: 'Rua A, 123, Apto 101',
    });
  });

  it('8. normalização de telefone brasileiro com DDD', () => {
    assert.strictEqual(normalizarTelefoneBrasil('(31) 97777-7777'), '31977777777');
    assert.strictEqual(normalizarTelefoneBrasil('(31)3333-3333'), '3133333333');
  });
});


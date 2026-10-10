import { describe, it } from 'node:test';
import assert from 'node:assert';
import { 
  formatarTelefoneBrasil, 
  formatarMascaraTelefone, 
  isFakeOrPlaceholderPhone,
  classifyBrazilPhone
} from '../phone';

describe('formatarMascaraTelefone', () => {
  it('should return empty string when value is empty, null, or undefined', () => {
    assert.strictEqual(formatarMascaraTelefone(''), '');
    assert.strictEqual(formatarMascaraTelefone(null), '');
    assert.strictEqual(formatarMascaraTelefone(undefined), '');
  });

  it('should return empty string when non-digit characters only are typed or deleted', () => {
    assert.strictEqual(formatarMascaraTelefone('('), '');
    assert.strictEqual(formatarMascaraTelefone('() -'), '');
    assert.strictEqual(formatarMascaraTelefone('   '), '');
  });

  it('should format 11-digit mobile phone correctly', () => {
    assert.strictEqual(formatarMascaraTelefone('31985253175'), '(31) 98525-3175');
    assert.strictEqual(formatarMascaraTelefone('11987654321'), '(11) 98765-4321');
    assert.strictEqual(formatarMascaraTelefone('85912345678'), '(85) 91234-5678');
  });

  it('should format 10-digit landline phone correctly', () => {
    assert.strictEqual(formatarMascaraTelefone('3132321234'), '(31) 3232-1234');
    assert.strictEqual(formatarMascaraTelefone('1122223333'), '(11) 2222-3333');
  });

  it('should format progressive input without injecting unwanted characters', () => {
    assert.strictEqual(formatarMascaraTelefone('3'), '(3');
    assert.strictEqual(formatarMascaraTelefone('31'), '(31');
    assert.strictEqual(formatarMascaraTelefone('319'), '(31) 9');
    assert.strictEqual(formatarMascaraTelefone('319852'), '(31) 9852');
    assert.strictEqual(formatarMascaraTelefone('3198525'), '(31) 9852-5');
    assert.strictEqual(formatarMascaraTelefone('3198525317'), '(31) 9852-5317');
    assert.strictEqual(formatarMascaraTelefone('31985253175'), '(31) 98525-3175');
  });

  it('should allow changing DDD freely without fixing to 31', () => {
    const formattedSP = formatarMascaraTelefone('11988887777');
    assert.strictEqual(formattedSP, '(11) 98888-7777');
    const formattedRJ = formatarMascaraTelefone('21977776666');
    assert.strictEqual(formattedRJ, '(21) 97777-6666');
  });
});

describe('isFakeOrPlaceholderPhone', () => {
  it('should identify dummy or placeholder phones', () => {
    assert.strictEqual(isFakeOrPlaceholderPhone('(31) 99999-9999'), true);
    assert.strictEqual(isFakeOrPlaceholderPhone('31999999999'), true);
    assert.strictEqual(isFakeOrPlaceholderPhone('99999999999'), true);
    assert.strictEqual(isFakeOrPlaceholderPhone('(11) 99999-9999'), true);
    assert.strictEqual(isFakeOrPlaceholderPhone('(31) 00000-0000'), true);
    assert.strictEqual(isFakeOrPlaceholderPhone(''), true);
    assert.strictEqual(isFakeOrPlaceholderPhone(null), true);
  });

  it('should not mark legitimate phone numbers as fake', () => {
    assert.strictEqual(isFakeOrPlaceholderPhone('31985253175'), false);
    assert.strictEqual(isFakeOrPlaceholderPhone('(31) 98525-3175'), false);
    assert.strictEqual(isFakeOrPlaceholderPhone('(11) 98765-4321'), false);
    assert.strictEqual(isFakeOrPlaceholderPhone('(31) 3232-1234'), false);
    assert.strictEqual(isFakeOrPlaceholderPhone('(31) 3333-3333'), false);
  });
});

describe('classifyBrazilPhone', () => {
  it('should classify empty and placeholder phones as empty', () => {
    assert.strictEqual(classifyBrazilPhone(''), 'empty');
    assert.strictEqual(classifyBrazilPhone(null), 'empty');
    assert.strictEqual(classifyBrazilPhone(undefined), 'empty');
    assert.strictEqual(classifyBrazilPhone('(31) 99999-9999'), 'empty');
    assert.strictEqual(classifyBrazilPhone('31999999999'), 'empty');
  });

  it('should classify real mobile numbers as mobile', () => {
    assert.strictEqual(classifyBrazilPhone('31985253175'), 'mobile');
    assert.strictEqual(classifyBrazilPhone('(31) 98525-3175'), 'mobile');
  });

  it('should classify landline numbers as landline', () => {
    assert.strictEqual(classifyBrazilPhone('(31) 3232-1234'), 'landline');
    assert.strictEqual(classifyBrazilPhone('(31)3333-3333'), 'landline');
  });
});

describe('formatarTelefoneBrasil', () => {
  it('should format 11 digits properly', () => {
    assert.strictEqual(formatarTelefoneBrasil('31996828799'), '(31) 99682-8799');
  });

  it('should return original if not matched', () => {
    assert.strictEqual(formatarTelefoneBrasil('123'), '123');
  });

  it('should return empty string for placeholder/fake numbers', () => {
    assert.strictEqual(formatarTelefoneBrasil('(31) 99999-9999'), '');
    assert.strictEqual(formatarTelefoneBrasil('31999999999'), '');
  });

  it('should return empty string for empty input', () => {
    assert.strictEqual(formatarTelefoneBrasil(''), '');
    assert.strictEqual(formatarTelefoneBrasil(null), '');
  });
});

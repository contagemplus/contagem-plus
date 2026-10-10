import { describe, it } from 'node:test';
import assert from 'node:assert';
import { cancelNoMeetingConfirmation } from '../../attendance-save-flow';

describe('Confirmação de ausência de reunião', () => {
  it('cancela integralmente o estado de ausência ao continuar o lançamento', () => {
    assert.deepStrictEqual(cancelNoMeetingConfirmation(), {
      justifyingAbsence: false,
      textoJustificativa: '',
      justificationError: false,
      showConfirmJustify: false,
    });
  });
});

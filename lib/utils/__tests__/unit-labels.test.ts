import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getLeadershipGroupName, getLeadershipPositionTitle, shouldDisplayLeadershipPosition } from '../unit-labels';

describe('unit-labels test', () => {
  it('correctly maps leadership group names for Ala, Ramo, and Grupo', () => {
    assert.strictEqual(getLeadershipGroupName('Bispado', 'ala'), 'Bispado');
    assert.strictEqual(getLeadershipGroupName('Bispado', 'ramo'), 'Presidência do Ramo');
    assert.strictEqual(getLeadershipGroupName('Bispado', 'grupo'), 'Presidência do Ramo');

    assert.strictEqual(getLeadershipGroupName('Secretarias', 'ala'), 'Secretários');
    assert.strictEqual(getLeadershipGroupName('Secretaria', 'ramo'), 'Secretários');
    assert.strictEqual(getLeadershipGroupName('Secretários', 'grupo'), 'Secretários');

    assert.strictEqual(getLeadershipGroupName('Conselho da Ala', 'ala'), 'Conselho da Ala');
    assert.strictEqual(getLeadershipGroupName('Conselho da Ala', 'ramo'), 'Conselho do Ramo');
    assert.strictEqual(getLeadershipGroupName('Conselho da Ala', 'grupo'), 'Conselho do Grupo');

    assert.strictEqual(getLeadershipGroupName('Obra Missionária', 'ala'), 'Conselho da Ala');
    assert.strictEqual(getLeadershipGroupName('Obra Missionária', 'ramo'), 'Conselho do Ramo');
    assert.strictEqual(getLeadershipGroupName('Obra Missionária', 'grupo'), 'Conselho do Grupo');

    assert.strictEqual(getLeadershipGroupName('Quórum de Élderes', 'ala'), 'Quórum de Élderes');
  });

  it('correctly maps leadership position titles for Ala, Ramo, and Grupo', () => {
    assert.strictEqual(getLeadershipPositionTitle('Bispo', 'ala'), 'Bispo');
    assert.strictEqual(getLeadershipPositionTitle('Bispo', 'ramo'), 'Presidente do Ramo');

    assert.strictEqual(getLeadershipPositionTitle('Líder da Missão da Ala', 'ala'), 'Líder da Missão da Ala');
    assert.strictEqual(getLeadershipPositionTitle('Líder da Missão da Ala', 'ramo'), 'Líder da Missão do Ramo');
    assert.strictEqual(getLeadershipPositionTitle('Líder da Missão da Ala', 'grupo'), 'Líder da Missão do Grupo');

    assert.strictEqual(getLeadershipPositionTitle('Presidente da Sociedade de Socorro', 'ala'), 'Presidente da Sociedade de Socorro');
    assert.strictEqual(getLeadershipPositionTitle('Presidente das Moças', 'ala'), 'Presidente das Moças');
    assert.strictEqual(getLeadershipPositionTitle('Presidente da Primária', 'ala'), 'Presidente da Primária');
    assert.strictEqual(getLeadershipPositionTitle('Presidente da Escola Dominical', 'ala'), 'Presidente da Escola Dominical');
  });

  it('correctly determines whether positions should be displayed when open or filled', () => {
    // 1. Filled positions always display regardless of group
    assert.strictEqual(shouldDisplayLeadershipPosition('Bispado', { title: 'Bispo', name: 'João Silva', isOpen: false }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário da Ala', name: 'Carlos', isOpen: false }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Sociedade de Socorro', name: 'Maria', isOpen: false }), true);

    // 2. Bispado / Presidência - mandatory even when open
    assert.strictEqual(shouldDisplayLeadershipPosition('Bispado', { title: 'Bispo', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Bispado', { title: 'Primeiro Conselheiro', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Bispado', { title: 'Segundo Conselheiro', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Presidência do Ramo', { title: 'Presidente do Ramo', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Presidência do Ramo', { title: 'Primeiro Conselheiro', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Presidência do Ramo', { title: 'Segundo Conselheiro', name: '', isOpen: true }), true);

    // 3. Quórum de Élderes - mandatory even when open: Presidente, Primeiro Conselheiro, Segundo Conselheiro
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Presidente', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Presidente do Quórum de Élderes', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Primeiro Conselheiro', name: '', isOpen: true }), true);
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Segundo Conselheiro', name: '', isOpen: true }), true);

    // Secretário in Quórum de Élderes must NOT appear when open
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Secretário', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Secretário', name: 'Marcos', isOpen: false }), true);

    // 4. Secretários / Secretarias - must NOT appear when open
    assert.strictEqual(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário da Ala', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário Executivo da Ala', name: '', isOpen: true }), false);

    // 5. Conselho da Ala - must NOT appear when open
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Líder da Missão da Ala', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Sociedade de Socorro', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente das Moças', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Primária', name: '', isOpen: true }), false);
    assert.strictEqual(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Escola Dominical', name: '', isOpen: true }), false);
  });
});


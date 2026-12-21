import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../storage';
import { UnitGroup, UnitProfile } from '../../types';

test('Unit Profile Improvements: Counselor Designation, Group Online Link, Missionary Coordination', async (t) => {
  const testUnitId = 'unit_test_improvements';

  // Ensure unit exists in storage
  db.saveUnit({
    id: testUnitId,
    name: 'Ala Teste Melhorias',
    active: true,
  });

  await t.test('1. Counselor Designation persistence and cleanup', () => {
    const profile: UnitProfile = {
      unitId: testUnitId,
      unitType: 'ala',
      location: {
        street: 'Rua Principal',
        number: '100',
        neighborhood: 'Centro',
        city: 'Contagem',
        state: 'MG',
      },
      sacramentMeeting: {
        dayOfWeek: 'Domingo',
        time: '09:00',
      },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_bispado',
          groupName: 'Bispado',
          positions: [
            {
              id: 'pos_bispo',
              title: 'Bispo',
              name: 'Bispo Silva',
              isOpen: false,
            },
            {
              id: 'pos_1cons',
              title: 'Primeiro Conselheiro',
              name: 'Conselheiro Santos',
              designation: 'Obra Missionária',
              isOpen: false,
            },
            {
              id: 'pos_2cons',
              title: 'Segundo Conselheiro',
              name: 'Conselheiro Oliveira',
              designation: 'Templo e História da Família',
              isOpen: false,
            },
            {
              id: 'pos_open_counselor',
              title: 'Primeiro Conselheiro',
              isOpen: true,
              designation: undefined,
            }
          ],
        },
        {
          id: 'lg_quorum',
          groupName: 'Quórum de Élderes',
          positions: [
            {
              id: 'pos_q_pres',
              title: 'Presidente',
              name: 'Presidente Élderes',
              isOpen: false,
            },
            {
              id: 'pos_q_1cons',
              title: 'Primeiro Conselheiro',
              name: 'Conselheiro Élderes 1',
              designation: 'Obra Missionária',
              isOpen: false,
            },
            {
              id: 'pos_q_2cons',
              title: 'Segundo Conselheiro',
              name: 'Conselheiro Élderes 2',
              designation: 'Templo e História da Família',
              isOpen: false,
            },
            {
              id: 'pos_q_sec',
              title: 'Secretário',
              name: 'Secretário Élderes',
              isOpen: false,
            }
          ],
        },
      ],
      updatedAt: new Date().toISOString(),
    };

    db.saveUnitProfile(profile);

    const retrieved = db.getUnitProfile(testUnitId);
    assert.ok(retrieved);
    const bispado = retrieved.leadership.find(g => g.groupName === 'Bispado');
    assert.ok(bispado);

    const c1 = bispado.positions.find(p => p.id === 'pos_1cons');
    assert.equal(c1?.designation, 'Obra Missionária');

    const c2 = bispado.positions.find(p => p.id === 'pos_2cons');
    assert.equal(c2?.designation, 'Templo e História da Família');

    const cOpen = bispado.positions.find(p => p.id === 'pos_open_counselor');
    assert.equal(cOpen?.designation, undefined);

    const quorum = retrieved.leadership.find(g => g.groupName === 'Quórum de Élderes');
    assert.ok(quorum);
    const qc1 = quorum.positions.find(p => p.id === 'pos_q_1cons');
    assert.equal(qc1?.designation, 'Obra Missionária');
    const qc2 = quorum.positions.find(p => p.id === 'pos_q_2cons');
    assert.equal(qc2?.designation, 'Templo e História da Família');
    const qPres = quorum.positions.find(p => p.id === 'pos_q_pres');
    assert.equal(qPres?.designation, undefined);
    const qSec = quorum.positions.find(p => p.id === 'pos_q_sec');
    assert.equal(qSec?.designation, undefined);
  });

  await t.test('2. Group onlineUrl update and retrieval', () => {
    const group = db.createOrReactivateGroup({
      responsibleUnitId: testUnitId,
      name: 'Grupo Teste Online',
      dayOfWeek: 'Domingo',
      time: '18:00',
      location: 'Capela Auxiliar',
    });

    assert.equal(group.group.onlineUrl, undefined);

    const updated = db.updateGroupForUnit(group.group.id, testUnitId, {
      name: group.group.name,
      dayOfWeek: group.group.dayOfWeek,
      time: group.group.time,
      location: group.group.location,
      onlineUrl: 'https://zoom.us/j/123456789',
    });

    assert.equal(updated.onlineUrl, 'https://zoom.us/j/123456789');

    const retrieved = db.getGroup(group.group.id);
    assert.equal(retrieved?.onlineUrl, 'https://zoom.us/j/123456789');
  });

  await t.test('3. Missionary Coordination section persistence and isolation', () => {
    const profile = db.getUnitProfile(testUnitId);
    assert.ok(profile);

    profile.missionaryCoordination = {
      dayOfWeek: 'Domingo',
      time: '08:00',
      location: 'Sala do Bispado',
      onlineUrl: 'https://meet.google.com/abc-defg-hij',
    };

    db.saveUnitProfile(profile);

    const updated = db.getUnitProfile(testUnitId);
    assert.ok(updated?.missionaryCoordination);
    assert.equal(updated.missionaryCoordination.dayOfWeek, 'Domingo');
    assert.equal(updated.missionaryCoordination.time, '08:00');
    assert.equal(updated.missionaryCoordination.location, 'Sala do Bispado');
    assert.equal(updated.missionaryCoordination.onlineUrl, 'https://meet.google.com/abc-defg-hij');
  });

  await t.test('4. Unit profile editor locks name/type to Stake and hides sacrament day input', () => {
    const editorSource = fs.readFileSync(
      path.join(process.cwd(), 'app', '(app)', 'unidade', 'perfil', 'editar', 'client.tsx'),
      'utf8'
    );

    // Nome e tipo da unidade não são editáveis pela unidade nem salvam db.saveUnit
    assert.doesNotMatch(editorSource, /setUnit\(\{\s*\.\.\.unit,\s*name:/);
    assert.doesNotMatch(editorSource, /p\.unitType\s*=\s*e\.target\.value/);
    assert.doesNotMatch(editorSource, /db\.saveUnit\(/);

    // Campo de dia da Reunião Sacramental fica oculto na edição e fixa 'Domingo'
    assert.doesNotMatch(editorSource, /id="sacramentDay"/);
    assert.doesNotMatch(editorSource, /sacramentMeeting\.dayOfWeek\s*=\s*e\.target\.value/);
    assert.match(editorSource, /dayOfWeek:\s*'Domingo'/);
    assert.match(editorSource, /Realizada aos domingos/);
  });
});

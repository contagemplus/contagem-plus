import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AttendanceSession, UnitGroup } from '../../types';
import { seedDemoData } from '../../demo-data';
import {
  activateGroup,
  findSessionByDateInMeetingScope,
  getActiveGroupsForUnit,
  getGroupsForUnit,
  getLinkedGroup,
  hasActiveGroups,
  inactivateGroup,
  validateGroupSessionScope,
} from '../groups';

const activeGroup: UnitGroup = {
  id: 'g1',
  name: "Grupo Olhos d'Água",
  responsibleUnitId: 'u1',
  dayOfWeek: 'Domingo',
  time: '18:00',
  location: '',
  status: 'active',
  createdAt: '2026-09-19T00:00:00.000Z',
  updatedAt: '2026-09-19T00:00:00.000Z',
};

const secondGroup: UnitGroup = {
  ...activeGroup,
  id: 'g2',
  name: 'Grupo Sarzedo',
};

const mainSession: AttendanceSession = {
  id: 's-main',
  unitId: 'u1',
  sessionDate: '2026-09-20',
  visitorsCount: 0,
  createdAt: '2026-09-20T10:00:00.000Z',
  updatedAt: '2026-09-20T10:00:00.000Z',
};

const groupSession: AttendanceSession = {
  ...mainSession,
  id: 's-group',
  groupId: 'g1',
};

describe('grupos vinculados a unidades', () => {
  it("configura Grupo Olhos d'Água como reunião da Ala Barreiro", () => {
    const data = seedDemoData();
    const barreiro = data.units.find(unit => unit.name === 'Ala Barreiro');
    const olhosDagua = data.groups.find(group => group.name === "Grupo Olhos d'Água");

    assert.ok(barreiro);
    assert.ok(olhosDagua);
    assert.strictEqual(olhosDagua.responsibleUnitId, barreiro.id);
    assert.strictEqual(olhosDagua.dayOfWeek, 'Domingo');
    assert.strictEqual(olhosDagua.time, '18:00');
    assert.strictEqual(olhosDagua.status, 'active');
  });

  it('preserva compatibilidade com unidade sem grupos', () => {
    assert.deepStrictEqual(getActiveGroupsForUnit([], 'u1'), []);
    assert.strictEqual(hasActiveGroups([], 'u1'), false);
  });

  it('suporta um ou vários grupos ativos na mesma unidade', () => {
    const groups = [activeGroup, secondGroup];

    assert.deepStrictEqual(
      getActiveGroupsForUnit(groups, 'u1').map(group => group.id),
      ['g1', 'g2']
    );
    assert.strictEqual(hasActiveGroups(groups, 'u1'), true);
    assert.strictEqual(hasActiveGroups(groups, 'u2'), false);
  });

  it('oculta grupo inativo da operação e o preserva para histórico', () => {
    const inactivated = inactivateGroup(activeGroup, '2026-10-01T12:00:00.000Z');

    assert.deepStrictEqual(getActiveGroupsForUnit([inactivated], 'u1'), []);
    assert.deepStrictEqual(getGroupsForUnit([inactivated], 'u1', { includeInactive: true }), [inactivated]);
    assert.strictEqual(getLinkedGroup([inactivated], 'g1')?.responsibleUnitId, 'u1');
    assert.strictEqual(inactivated.inactivatedAt, '2026-10-01T12:00:00.000Z');
  });

  it('reativa o mesmo grupo sem trocar seu identificador ou unidade', () => {
    const inactivated = inactivateGroup(activeGroup, '2026-10-01T12:00:00.000Z');
    const reactivated = activateGroup(inactivated, '2026-10-02T12:00:00.000Z');

    assert.strictEqual(reactivated.id, activeGroup.id);
    assert.strictEqual(reactivated.responsibleUnitId, activeGroup.responsibleUnitId);
    assert.strictEqual(reactivated.status, 'active');
    assert.strictEqual(reactivated.inactivatedAt, undefined);
  });

  it('distingue reunião principal e reunião de grupo na mesma data', () => {
    const sessions = [mainSession, groupSession];

    assert.strictEqual(
      findSessionByDateInMeetingScope(sessions, 'u1', '2026-09-20')?.id,
      's-main'
    );
    assert.strictEqual(
      findSessionByDateInMeetingScope(sessions, 'u1', '2026-09-20', 'g1')?.id,
      's-group'
    );
  });

  it('recusa frequência associada a grupo de outra unidade', () => {
    assert.throws(
      () => validateGroupSessionScope(
        [activeGroup],
        { ...groupSession, unitId: 'u2' }
      ),
      /não pertence à unidade/
    );
  });

  it('permite consultar ou corrigir histórico de grupo inativo, mas não criar novo registro', () => {
    const inactivated = inactivateGroup(activeGroup, '2026-10-01T12:00:00.000Z');

    assert.throws(
      () => validateGroupSessionScope([inactivated], groupSession),
      /grupo inativo/
    );
    assert.strictEqual(
      validateGroupSessionScope([inactivated], groupSession, { allowInactive: true })?.id,
      'g1'
    );
  });
});

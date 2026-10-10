import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { AttendanceSession, Member, UnitProfile } from '../../types';

const sunday = '2026-09-06';

function member(id: string, unitId: string): Member {
  return {
    id,
    unitId,
    fullName: `Membro ${id}`,
    gender: 'M',
    participatesInAttendance: true,
    isFriendOfChurch: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('Preparação arquitetural para múltiplas unidades', () => {
  beforeEach(() => db.resetDemoData());

  it('impede uma unidade de carregar ou alterar membro de outra unidade', () => {
    const foreignMember = member('member-u2-scope', 'u2');
    db.saveMember(foreignMember);

    assert.strictEqual(db.getMemberForUnit(foreignMember.id, 'u1'), undefined);
    assert.throws(
      () => db.saveMemberForUnit({ ...foreignMember, unitId: 'u1' }, 'u1'),
      /outra unidade/
    );
    assert.strictEqual(db.getMember(foreignMember.id)?.unitId, 'u2');
  });

  it('encerra grupo sem apagar histórico e reativa o mesmo ID', () => {
    const created = db.createOrReactivateGroup({
      responsibleUnitId: 'u1',
      name: 'Grupo Histórico Seguro',
      dayOfWeek: 'Domingo',
      time: '17:00',
      location: 'Contagem',
    }, '2026-01-01T00:00:00.000Z');

    const session: AttendanceSession = {
      id: 'session-history-safe',
      unitId: 'u1',
      groupId: created.group.id,
      sessionDate: sunday,
      visitorsCount: 0,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-06T17:00:00.000Z',
      updatedAt: '2026-09-06T17:00:00.000Z',
    };
    db.saveSessionForUnit(session, [], 'u1');
    db.inactivateGroupForUnit(created.group.id, 'u1', '2026-10-01T00:00:00.000Z');

    assert.strictEqual(db.getGroupSessions(created.group.id).length, 1);
    assert.strictEqual(db.getGroup(created.group.id)?.status, 'inactive');

    const reactivated = db.createOrReactivateGroup({
      responsibleUnitId: 'u1',
      name: '  grupo histórico seguro ',
      dayOfWeek: 'Domingo',
      time: '18:00',
      location: 'Novo local',
    }, '2026-11-01T00:00:00.000Z');

    assert.strictEqual(reactivated.reactivated, true);
    assert.strictEqual(reactivated.group.id, created.group.id);
    assert.strictEqual(db.getGroupSessions(created.group.id).length, 1);
  });

  it('não oferece grupo inativo para operação nem permite novo lançamento', () => {
    const group = db.createOrReactivateGroup({
      responsibleUnitId: 'u1',
      name: 'Grupo Encerrado',
      dayOfWeek: 'Domingo',
      time: '16:00',
      location: '',
    }).group;
    db.inactivateGroupForUnit(group.id, 'u1');

    assert.ok(!db.getActiveGroupsForUnit('u1').some(item => item.id === group.id));
    assert.throws(() => db.saveSessionForUnit({
      id: 'new-inactive-session',
      unitId: 'u1',
      groupId: group.id,
      sessionDate: sunday,
      visitorsCount: 0,
      onlineCount: 0,
      status: 'completed',
      createdAt: '',
      updatedAt: '',
    }, [], 'u1'), /grupo inativo/i);
  });

  it('bloqueia a criação de novo perfil de unidade do tipo grupo', () => {
    const profile: UnitProfile = {
      unitId: 'u2',
      unitType: 'grupo',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
      otherMeetings: [],
      leadership: [],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    assert.throws(() => db.saveUnitProfile(profile), /UnitGroup/);
  });
});

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { seedDemoData } from '../../demo-data';
import { db } from '../../storage';
import { DashboardService } from '../dashboard';
import { AttendanceSession, Member, Unit } from '../../types';
import { CONTAGEM_STAKE_ID, migrateLegacyUnitsToContagem } from '../stakes';

const sunday = '2026-09-06';

function withLocalStorage(raw: string, run: (store: Map<string, string>) => void): void {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map([['contagem_plus_data_v3', raw]]);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
  try {
    run(store);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

describe('fundação organizacional da Estaca', () => {
  beforeEach(() => db.resetDemoData());

  it('cria a Estaca Contagem e vincula as unidades demonstrativas', () => {
    const stake = db.getStake(CONTAGEM_STAKE_ID);
    assert.ok(stake);
    assert.equal(stake.name, 'Estaca Contagem');
    assert.equal(stake.status, 'active');
    assert.ok(stake.createdAt);
    assert.equal(db.getStakes().length, 1);
    assert.equal(db.getUnitsByStake(stake.id).length, db.getUnits().length);
    assert.equal(db.getUser('estaca')?.stakeId, stake.id);
  });

  it('migra dados antigos em localStorage uma vez e não modifica listas nominais ou históricos', () => {
    const legacy = seedDemoData();
    const original = {
      members: JSON.stringify(legacy.members),
      groups: JSON.stringify(legacy.groups),
      sessions: JSON.stringify(legacy.sessions),
      records: JSON.stringify(legacy.records),
      profiles: JSON.stringify(legacy.unitProfiles),
      users: JSON.stringify(legacy.users),
    };
    const previous = {
      ...legacy,
      stakes: undefined,
      units: legacy.units.map(({ stakeId: _stakeId, ...unit }) => unit),
    };
    withLocalStorage(JSON.stringify(previous), store => {
      assert.equal(db.getStake(CONTAGEM_STAKE_ID)?.name, 'Estaca Contagem');
      const first = store.get('contagem_plus_data_v3');
      assert.ok(first);
      const migrated = JSON.parse(first);
      assert.equal(migrated.stakes.length, 1);
      assert.ok(migrated.units.every((unit: Unit) => unit.stakeId === CONTAGEM_STAKE_ID));
      assert.equal(JSON.stringify(migrated.members), original.members);
      assert.equal(JSON.stringify(migrated.groups), original.groups);
      assert.equal(JSON.stringify(migrated.sessions), original.sessions);
      assert.equal(JSON.stringify(migrated.records), original.records);
      assert.equal(JSON.stringify(migrated.unitProfiles), original.profiles);
      assert.equal(JSON.stringify(migrated.users), original.users);
      db.getUnits();
      assert.equal(store.get('contagem_plus_data_v3'), first);
    });
  });

  it('preserva um vínculo explícito de outra estaca ao migrar e aceita novas estacas', () => {
    const data = { units: [{ id: 'a', name: 'Ala legada', active: true }, { id: 'b', name: 'Outra Ala', active: true, stakeId: 'stake_outra' }] as Unit[] };
    assert.equal(migrateLegacyUnitsToContagem(data, '2026-09-21T00:00:00.000Z'), true);
    assert.equal(data.units[0].stakeId, CONTAGEM_STAKE_ID);
    assert.equal(data.units[1].stakeId, 'stake_outra');
    assert.equal(migrateLegacyUnitsToContagem(data), false);

    db.saveStake({ id: 'stake_outra', name: 'Outra Estaca', status: 'active', createdAt: '', updatedAt: '' });
    db.saveUnit(data.units[1]);
    assert.deepEqual(db.getUnitsByStake('stake_outra').map(unit => unit.id), ['b']);
    assert.throws(() => db.saveUnit({ id: 'c', name: 'Unidade inválida', active: true, stakeId: 'inexistente' }), /estaca vinculada/);
  });

  it('resolve a estaca do grupo exclusivamente pela unidade responsável', () => {
    const group = db.getGroup('g_olhos_dagua');
    assert.ok(group);
    assert.equal(group.responsibleUnitId, 'u1');
    assert.equal(db.getStakeForGroup(group.id)?.id, CONTAGEM_STAKE_ID);
    assert.equal(Object.hasOwn(group, 'stakeId'), false);
    assert.equal(db.getStakeForGroup('desconhecido'), undefined);
    assert.equal(db.getStakeForUnit('u1')?.id, CONTAGEM_STAKE_ID);
  });

  it('preserva histórico de grupo encerrado com a Estaca identificável', () => {
    const group = db.getGroup('g_olhos_dagua');
    assert.ok(group);
    const session: AttendanceSession = {
      id: 's-stake-history', unitId: 'u1', groupId: group.id,
      sessionDate: sunday, visitorsCount: 0, status: 'completed',
      createdAt: '2026-09-06T18:00:00.000Z', updatedAt: '2026-09-06T18:00:00.000Z',
    };
    db.saveSessionForUnit(session, [], 'u1');
    db.inactivateGroupForUnit(group.id, 'u1');
    assert.equal(db.getGroupSessions(group.id).some(item => item.id === session.id), true);
    assert.equal(db.getStakeForGroup(group.id)?.id, CONTAGEM_STAKE_ID);
    assert.equal(db.getGroup(group.id)?.status, 'inactive');
  });

  it('mantém unidade legada sem stakeId apta a membros, grupo, frequência e dashboard', () => {
    db.saveUnit({ id: 'legacy', name: 'Ramo legado', active: true });
    assert.equal(db.getStakeForUnit('legacy'), undefined);
    assert.deepEqual(db.getUnitsByStake(CONTAGEM_STAKE_ID).some(unit => unit.id === 'legacy'), false);
    const member: Member = {
      id: 'm-legacy', unitId: 'legacy', fullName: 'Membro legado', gender: 'M',
      participatesInAttendance: true, createdAt: '', updatedAt: '',
    };
    db.saveMemberForUnit(member, 'legacy');
    const group = db.createOrReactivateGroup({ responsibleUnitId: 'legacy', name: 'Grupo legado', dayOfWeek: 'Domingo', time: '18:00', location: '' }).group;
    const session: AttendanceSession = {
      id: 's-legacy', unitId: 'legacy', groupId: group.id,
      sessionDate: sunday, visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '',
    };
    db.saveSessionForUnit(session, [{ id: 'r-legacy', sessionId: session.id, memberId: member.id, present: true, memberNameSnapshot: member.fullName }], 'legacy');
    assert.equal(db.getMemberForUnit(member.id, 'legacy')?.unitId, 'legacy');
    assert.equal(db.getAllSessionsForUnit('legacy').length, 1);
    assert.equal(db.getStakeForGroup(group.id), undefined);
    assert.equal(db.getConsolidatedAttendanceForDate('legacy', sunday).uniquePresentMemberIds.includes(member.id), true);
    assert.equal(db.getStakeForUnit('legacy'), undefined);
    assert.ok(DashboardService.getUnitDashboardData('legacy'));
  });
});

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import type { AttendanceSession, Member, UnitProfile } from '../../types';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  createUnit, createUnitGroup, inactivateUnit, inactivateUnitGroup, listStakeUnits,
  listUnitGroups, reactivateUnit, reactivateUnitGroup, requireUnitForStake,
  updateUnit, updateUnitGroup, transferMemberBetweenUnits,
  updateUnitFromAdministrativeForm, getBishopricCallingsForUnit, saveBishopricCallingAssignments,
} from '../stake-management';
import { updateUserAccount } from '../account-management';

const sunday = '2026-09-06';
const secondSunday = '2026-09-13';
const futureSunday = '2030-01-06';
const groupInput = { name: 'Grupo da Vila', dayOfWeek: 'Domingo', time: '18:00', location: 'Casa de reuniões' };
const profileInput = {
  location: { city: 'Contagem' },
  sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
  otherMeetings: [],
  leadership: [],
};

function makeSession(id: string, unitId: string, groupId?: string, sessionDate = sunday): AttendanceSession {
  return { id, unitId, groupId, sessionDate, visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '' };
}

function anotherStake(): void {
  db.saveStake({ id: 'stake_b', name: 'Outra Estaca', status: 'active', createdAt: '', updatedAt: '' });
  db.saveUnit({ id: 'unit_b', name: 'Ala Vizinha', active: true, stakeId: 'stake_b' });
}

describe('fundação lógica do módulo GESTÃO', () => {
  beforeEach(() => db.resetDemoData());

  it('cria unidade e perfil juntos, com tipo Ala/Ramo e vínculo obrigatório à Estaca', () => {
    const unit = createUnit(CONTAGEM_STAKE_ID, { name: '  Ramo Jardim  ', unitType: 'ramo', profile: profileInput });
    assert.equal(unit.name, 'Ramo Jardim');
    assert.equal(unit.stakeId, CONTAGEM_STAKE_ID);
    assert.equal(unit.active, true);
    assert.equal(db.getUnitProfile(unit.id)?.unitType, 'ramo');
    assert.equal(db.getUnitProfile(unit.id)?.parentUnitName, 'Estaca Contagem');
    assert.equal(listStakeUnits(CONTAGEM_STAKE_ID).some(item => item.id === unit.id), true);
    assert.throws(() => createUnit('stake_ausente', { name: 'Ala sem Estaca', unitType: 'ala', profile: profileInput }), /Estaca ativa/);
    const initialCount = db.getUnitsByStake(CONTAGEM_STAKE_ID).length;
    assert.throws(() => createUnit(CONTAGEM_STAKE_ID, { name: 'Grupo inválido', unitType: 'grupo' as 'ala', profile: profileInput }), /UnitGroup/);
    assert.throws(() => createUnit(CONTAGEM_STAKE_ID, { name: 'Sem perfil', unitType: 'ala', profile: undefined as never }), /perfil completo/);
    assert.equal(db.getUnitsByStake(CONTAGEM_STAKE_ID).length, initialCount);
  });

  it('impede leituras e operações administrativas fora do escopo da Estaca e preserva a unidade alheia', () => {
    anotherStake();
    assert.equal(listStakeUnits(CONTAGEM_STAKE_ID).some(unit => unit.id === 'unit_b'), false);
    assert.throws(() => requireUnitForStake(CONTAGEM_STAKE_ID, 'unit_b'), /escopo/);
    assert.throws(() => updateUnit(CONTAGEM_STAKE_ID, 'unit_b', { name: 'Alterada' }), /escopo/);
    assert.throws(() => inactivateUnit(CONTAGEM_STAKE_ID, 'unit_b'), /escopo/);
    assert.throws(() => createUnitGroup(CONTAGEM_STAKE_ID, 'unit_b', groupInput), /escopo/);
    const group = createUnitGroup('stake_b', 'unit_b', groupInput).group;
    assert.throws(() => updateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id, groupInput), /escopo/);
    assert.throws(() => inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id), /escopo/);
    assert.throws(() => reactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id), /escopo/);
    assert.equal(listUnitGroups('stake_b', 'unit_b').some(item => item.id === group.id), true);
    assert.equal(db.getUnit('unit_b')?.name, 'Ala Vizinha');
    assert.equal(db.getGroup(group.id)?.status, 'active');
  });

  it('inativa e reativa uma unidade sem excluir seus membros, grupos ou sessões e impede lançamentos novos', () => {
    const member: Member = { id: 'member-managed', unitId: 'u1', fullName: 'João', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMemberForUnit(member, 'u1');
    const group = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupInput).group;
    const past = makeSession('historic-managed', 'u1', group.id);
    const record = { id: `r_${past.id}_${member.id}`, sessionId: past.id, memberId: member.id, present: true, memberNameSnapshot: member.fullName };
    db.saveSessionForUnit(past, [record], 'u1');
    const before = db.getConsolidatedAttendanceForDate('u1', sunday).uniquePresentMemberIds;

    inactivateUnit(CONTAGEM_STAKE_ID, 'u1');
    assert.equal(db.getUnit('u1')?.active, false);
    assert.equal(listStakeUnits(CONTAGEM_STAKE_ID).some(unit => unit.id === 'u1'), false);
    assert.equal(listStakeUnits(CONTAGEM_STAKE_ID, { includeInactive: true }).some(unit => unit.id === 'u1'), true);
    assert.deepEqual(db.getActiveGroupsForUnit('u1'), []);
    assert.equal(listUnitGroups(CONTAGEM_STAKE_ID, 'u1', { includeInactive: true }).some(item => item.id === group.id), true);
    assert.throws(() => createUnitGroup(CONTAGEM_STAKE_ID, 'u1', { ...groupInput, name: 'Novo Grupo' }), /inativa/);
    assert.throws(() => reactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id), /inativa/);
    assert.throws(() => updateUnit(CONTAGEM_STAKE_ID, 'u1', { name: 'Outra' }), /inativa/);
    assert.throws(() => db.saveSessionForUnit(makeSession('new-managed', 'u1', undefined, futureSunday), [], 'u1'), /inativa/);
    assert.throws(() => db.createOrReactivateGroup({ responsibleUnitId: 'u1', ...groupInput }), /inativa/);
    assert.equal(db.getMemberForUnit(member.id, 'u1')?.id, member.id);
    assert.equal(db.getGroupSessions(group.id).some(item => item.id === past.id), true);
    assert.deepEqual(db.getRecordsForSession(past.id), [record]);
    assert.deepEqual(db.getConsolidatedAttendanceForDate('u1', sunday).uniquePresentMemberIds, before);
    // Corrigir uma sessão antiga não equivale a criar novo lançamento.
    db.saveSessionForUnit(past, [record], 'u1');
    assert.equal(reactivateUnit(CONTAGEM_STAKE_ID, 'u1').active, true);
    assert.equal(db.getActiveGroupsForUnit('u1').some(item => item.id === group.id), true);
  });

  it('encerrar grupo mantém frequência/designações e reativar conserva o ID', () => {
    const group = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupInput).group;
    const member: Member = {
      id: 'designated', unitId: 'u1', assignedGroupId: group.id, fullName: 'Maria', gender: 'F',
      participatesInAttendance: true, createdAt: '', updatedAt: '',
    };
    db.saveMemberForUnit(member, 'u1');
    const past = makeSession('group-managed', 'u1', group.id);
    const record = { id: `r_${past.id}_${member.id}`, sessionId: past.id, memberId: member.id, present: true, memberNameSnapshot: member.fullName };
    db.saveSessionForUnit(past, [record], 'u1');
    inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id);
    assert.equal(db.getMemberForUnit(member.id, 'u1')?.assignedGroupId, group.id);
    assert.equal(db.getGroupSessions(group.id)[0]?.id, past.id);
    assert.deepEqual(db.getRecordsForSession(past.id), [record]);
    assert.throws(() => db.saveSessionForUnit(makeSession('new-group', 'u1', group.id, secondSunday), [], 'u1'), /grupo inativo/);
    const restored = reactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id);
    assert.equal(restored.id, group.id);
    assert.equal(restored.status, 'active');
    assert.equal(db.getGroupSessions(group.id)[0]?.id, past.id);
    inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id);
    const byName = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', { ...groupInput, name: ' GRUPO DA VILA ' });
    assert.equal(byName.reactivated, true);
    assert.equal(byName.group.id, group.id);
  });

  it('mantém grupo separado de unidade e valida designação de membro na escrita central', () => {
    const group = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupInput).group;
    assert.equal(db.getUnit(group.id), undefined);
    assert.equal(Object.hasOwn(group, 'stakeId'), false);
    const member: Member = { id: 'person-foreign', unitId: 'u2', fullName: 'Pedro', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    assert.throws(() => db.saveMemberForUnit({ ...member, assignedGroupId: group.id }, member.unitId), /não pertence/);
    db.saveMemberForUnit(member, member.unitId);
    const sameUnit = { ...member, unitId: 'u1', id: 'person-own', assignedGroupId: group.id };
    db.saveMemberForUnit(sameUnit, sameUnit.unitId);
    inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', group.id);
    assert.throws(() => db.saveMemberForUnit({ ...member, id: 'new-person', unitId: 'u1', assignedGroupId: group.id }, 'u1'), /grupo inativo/);
    db.saveMemberForUnit({ ...sameUnit, fullName: 'Pedro Atualizado' }, 'u1');
    assert.equal(db.getMemberForUnit(sameUnit.id, 'u1')?.assignedGroupId, group.id);
    assert.equal(db.getMembers(group.id).length, 0);
  });

  it('atualiza nome e perfil juntos sem transferência de Estaca nem escrita parcial', () => {
    anotherStake();
    const unit = createUnit(CONTAGEM_STAKE_ID, { name: 'Ala Administrada', unitType: 'ala', profile: profileInput });
    const previous = db.getUnitProfile(unit.id);
    assert.ok(previous);
    const invalid = { ...previous, unitId: 'unit_b' } as UnitProfile;
    assert.throws(() => updateUnit(CONTAGEM_STAKE_ID, unit.id, { name: 'Nome indevido', profile: invalid }), /perfil/);
    assert.equal(db.getUnit(unit.id)?.name, unit.name);
    assert.deepEqual(db.getUnitProfile(unit.id), previous);
    const updated = updateUnit(CONTAGEM_STAKE_ID, unit.id, { name: 'Ala Atualizada', profile: { ...previous, sacramentMeeting: { ...previous.sacramentMeeting, time: '11:00' } } });
    assert.equal(updated.name, 'Ala Atualizada');
    assert.equal(db.getUnitProfile(unit.id)?.sacramentMeeting.time, '11:00');
    assert.equal(db.getUnit(unit.id)?.stakeId, CONTAGEM_STAKE_ID);
  });

  it('transfere membro entre unidades da Estaca atualizando unitId e limpando grupo antigo', () => {
    const group = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupInput).group;
    const member: Member = {
      id: 'm_transfer_test',
      unitId: 'u1',
      fullName: 'Irmão Transferência',
      gender: 'M',
      assignedGroupId: group.id,
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveMember(member);

    // Tentativa de transferir para a mesma unidade deve falhar
    assert.throws(
      () => transferMemberBetweenUnits(CONTAGEM_STAKE_ID, member.id, 'u1'),
      /já pertence/
    );

    // Tentativa de transferir membro inexistente deve falhar
    assert.throws(
      () => transferMemberBetweenUnits(CONTAGEM_STAKE_ID, 'm_inexistente', 'u2'),
      /não encontrado/
    );

    // Transferência válida para u2
    const result = transferMemberBetweenUnits(CONTAGEM_STAKE_ID, member.id, 'u2');
    assert.equal(result.member.unitId, 'u2');
    assert.equal(result.member.assignedGroupId, undefined);
    assert.equal(result.toUnitName, db.getUnit('u2')?.name);

    // Verifica persistência no storage
    const saved = db.getMember('m_transfer_test');
    assert.ok(saved);
    assert.equal(saved.unitId, 'u2');
    assert.equal(saved.assignedGroupId, undefined);
  });

  it('salva endereço completo com Rua, Número, Bairro, Cidade, UF, CEP e Complemento via updateUnitFromAdministrativeForm', () => {
    const unit = createUnit(CONTAGEM_STAKE_ID, { name: 'Ala Central de Teste', unitType: 'ala', profile: profileInput });
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, unit.id, {
      name: 'Ala Central Atualizada',
      unitType: 'ala',
      meetingTime: '09:00',
      location: {
        street: 'Rua das Palmeiras',
        number: '120',
        neighborhood: 'Jardim Riacho',
        city: 'Contagem',
        state: 'MG',
        zipCode: '32280-000',
        complement: 'Esquina com Av. Principal',
      },
    });

    const reloaded = db.getUnitProfile(unit.id);
    assert.ok(reloaded);
    assert.equal(reloaded.location?.street, 'Rua das Palmeiras');
    assert.equal(reloaded.location?.number, '120');
    assert.equal(reloaded.location?.neighborhood, 'Jardim Riacho');
    assert.equal(reloaded.location?.city, 'Contagem');
    assert.equal(reloaded.location?.state, 'MG');
    assert.equal(reloaded.location?.zipCode, '32280-000');
    assert.equal(reloaded.location?.complement, 'Esquina com Av. Principal');
    assert.equal(reloaded.sacramentMeeting?.location, 'Rua das Palmeiras, 120');
  });

  it('lista o Bispado e Secretários na ordem canônica e puxa contas de Gerenciamento de Contas', () => {
    // Garante chamados da unidade u1
    const callings = getBishopricCallingsForUnit('u1', 'ala');
    assert.ok(callings.length >= 3);

    // O primeiro chamado canônico deve ser o Bispo
    assert.equal(callings[0].title, 'Bispo');
    assert.equal(callings[1].title, 'Primeiro Conselheiro no Bispado');
    assert.equal(callings[2].title, 'Segundo Conselheiro no Bispado');

    // Se houver uma conta criada em Gerenciamento de Contas para o membro designado, deve vincular
    const bispoCalling = callings[0];
    if (bispoCalling.memberId) {
      const account = db.getUserAccountByMemberId(bispoCalling.memberId);
      if (account) {
        assert.equal(bispoCalling.account?.id, account.id);
      }
    }
  });

  it('sincroniza alterações de chamados bidirecionalmente entre Edição de Unidades, base da unidade e Gerenciamento de Contas', () => {
    // 1. Cadastra membro novo na Ala Barreiro (u1)
    const newLeader: Member = {
      id: 'mem_novo_bispo',
      unitId: 'u1',
      fullName: 'Novo Bispo da Silva',
      gender: 'M',
      participatesInAttendance: true,
      phone: '31999990000',
      createdAt: '',
      updatedAt: '',
    };
    db.saveMember(newLeader);

    // 2. Cadastra conta para o novo líder em Gerenciamento de Contas
    db.saveUserAccount({
      id: 'acc_novo_bispo',
      memberId: newLeader.id,
      memberName: newLeader.fullName,
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'novo.bispo',
      accessArea: 'unidade',
      callingTitle: 'Secretário', // título inicial
      unitId: 'u1',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      createdAt: '',
      updatedAt: '',
    });

    // 3. Obtém os chamados do Bispado da unidade
    const callings = getBishopricCallingsForUnit('u1', 'ala');
    const bispoCalling = callings.find(c => c.title === 'Bispo');
    assert.ok(bispoCalling);

    // 4. Salva a nova designação na Edição de Unidades
    saveBishopricCallingAssignments('u1', [
      { callingId: bispoCalling.id, memberId: newLeader.id, memberName: newLeader.fullName },
    ], { isRamo: false });

    // 5. Verifica se alterou na base da unidade (UnitCalling)
    const updatedCallings = db.getUnitCallings('u1');
    const updatedBispo = updatedCallings.find(c => c.id === bispoCalling.id);
    assert.equal(updatedBispo?.memberId, newLeader.id);
    assert.equal(updatedBispo?.memberName, newLeader.fullName);

    // 6. Verifica sincronização automática com o perfil da liderança da unidade (UnitProfile.leadership)
    const profile = db.getUnitProfile('u1');
    const bispadoGroup = profile?.leadership.find(g => g.groupName === 'Bispado');
    const bispoPosition = bispadoGroup?.positions.find(p => p.title === 'Bispo');
    assert.equal(bispoPosition?.name, newLeader.fullName);
    assert.equal(bispoPosition?.memberId, newLeader.id);

    // 7. Verifica sincronização automática com Presidente do Quórum de Sacerdotes (sameAsBispo)
    const priestQuorum = updatedCallings.find(c => c.sameAsBispo || c.title.toLowerCase().includes('presidente do quórum de sacerdotes'));
    if (priestQuorum) {
      assert.equal(priestQuorum.memberId, newLeader.id);
      assert.equal(priestQuorum.memberName, newLeader.fullName);
    }

    // 8. Verifica sincronização com o Gerenciamento de Contas (UserAccount.callingTitle atualizado para Bispo)
    const reloadedAccount = db.getUserAccount('acc_novo_bispo');
    assert.ok(reloadedAccount);
    assert.equal(reloadedAccount.callingTitle, 'Bispo');

    // 9. Sincronização inversa: alteração no Gerenciamento de Contas reflete na base da unidade
    updateUserAccount('acc_novo_bispo', {
      callingTitle: 'Primeiro Conselheiro',
    });
    const callingsAfterAccountEdit = db.getUnitCallings('u1');
    const firstCounselorCalling = callingsAfterAccountEdit.find(c => c.title.includes('Primeiro Conselheiro'));
    assert.ok(firstCounselorCalling);
    assert.equal(firstCounselorCalling.memberId, newLeader.id);
    assert.equal(firstCounselorCalling.memberName, newLeader.fullName);
  });
});


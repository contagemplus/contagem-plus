import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import type { AttendanceSession, Member, UnitProfile, UnitCalling, UnitFamily, StakeCalling } from '../../types';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  createUnit, createUnitGroup, inactivateUnit, inactivateUnitGroup, listStakeUnits,
  listUnitGroups, reactivateUnit, reactivateUnitGroup, requireUnitForStake,
  updateUnit, updateUnitGroup, transferMemberBetweenUnits, transferFamilyBetweenUnits,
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

  describe('Regras Definitivas de Transferências, Famílias e Chamados', () => {
    it('1. Transferência individual: remove membro da família de origem, preserva restantes e não cria família no destino', () => {
      // Cria membros e família na u1
      const mPai: Member = { id: 'm_ind_pai', unitId: 'u1', fullName: 'Marcos Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mMae: Member = { id: 'm_ind_mae', unitId: 'u1', fullName: 'Helena Silva', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mFilho: Member = { id: 'm_ind_filho', unitId: 'u1', fullName: 'Lucas Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mPai);
      db.saveMember(mMae);
      db.saveMember(mFilho);

      const fam: UnitFamily = {
        id: 'fam_ind_1',
        unitId: 'u1',
        name: 'Silva',
        leaderMemberId: mPai.id,
        members: [
          { memberId: mPai.id, role: 'pai' },
          { memberId: mMae.id, role: 'mae' },
          { memberId: mFilho.id, role: 'filho' },
        ],
        createdAt: '',
        updatedAt: '',
      };
      db.saveFamily(fam);

      // Transfere o filho individualmente para u2
      const result = transferMemberBetweenUnits(CONTAGEM_STAKE_ID, mFilho.id, 'u2');
      assert.equal(result.member.unitId, 'u2');

      // Verifica família na u1: filho removido, pai e mãe preservados com seus vínculos e id
      const origFam = db.getFamily('fam_ind_1');
      assert.ok(origFam);
      assert.equal(origFam.unitId, 'u1');
      assert.equal(origFam.leaderMemberId, mPai.id);
      assert.equal(origFam.members.length, 2);
      assert.deepEqual(origFam.members.map(m => m.memberId).sort(), [mMae.id, mPai.id].sort());

      // Verifica que nenhuma família foi criada na u2
      const familiesU2 = db.getFamilies('u2');
      assert.equal(familiesU2.length, 0);
    });

    it('2. Transferência individual: líder sai com múltiplos restantes e NÃO recebe líder arbitrário', () => {
      const mPai: Member = { id: 'm_lead_pai', unitId: 'u1', fullName: 'Rogério Dias', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mMae: Member = { id: 'm_lead_mae', unitId: 'u1', fullName: 'Clara Dias', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mFilho: Member = { id: 'm_lead_filho', unitId: 'u1', fullName: 'Felipe Dias', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mPai);
      db.saveMember(mMae);
      db.saveMember(mFilho);

      const fam: UnitFamily = {
        id: 'fam_lead_multi',
        unitId: 'u1',
        name: 'Dias',
        leaderMemberId: mPai.id,
        members: [
          { memberId: mPai.id, role: 'pai' },
          { memberId: mMae.id, role: 'mae' },
          { memberId: mFilho.id, role: 'filho' },
        ],
        createdAt: '',
        updatedAt: '',
      };
      db.saveFamily(fam);

      // Transfere o pai (líder) sem especificar newLeaderId
      transferMemberBetweenUnits(CONTAGEM_STAKE_ID, mPai.id, 'u2');

      const origFam = db.getFamily('fam_lead_multi');
      assert.ok(origFam);
      assert.equal(origFam.members.length, 2);
      // Não atribui arbitrariamente: líder deve ficar vazio / em aberto
      assert.equal(origFam.leaderMemberId, '');
    });

    it('3. Transferência individual: líder sai e resta apenas 1 membro, este assume automaticamente', () => {
      const mPai: Member = { id: 'm_single_pai', unitId: 'u1', fullName: 'Jorge Costa', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mFilho: Member = { id: 'm_single_filho', unitId: 'u1', fullName: 'Caio Costa', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mPai);
      db.saveMember(mFilho);

      const fam: UnitFamily = {
        id: 'fam_single_remaining',
        unitId: 'u1',
        name: 'Costa',
        leaderMemberId: mPai.id,
        members: [
          { memberId: mPai.id, role: 'pai' },
          { memberId: mFilho.id, role: 'filho' },
        ],
        createdAt: '',
        updatedAt: '',
      };
      db.saveFamily(fam);

      // Transfere o pai (líder)
      transferMemberBetweenUnits(CONTAGEM_STAKE_ID, mPai.id, 'u2');

      const origFam = db.getFamily('fam_single_remaining');
      assert.ok(origFam);
      assert.equal(origFam.members.length, 1);
      assert.equal(origFam.members[0].memberId, mFilho.id);
      // Como restou apenas 1 membro, assume automaticamente
      assert.equal(origFam.leaderMemberId, mFilho.id);
    });

    it('4. Transferência individual do último membro: família de origem é removida e nenhuma família no destino', () => {
      const mSozinho: Member = { id: 'm_alone', unitId: 'u1', fullName: 'Samuel Souza', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mSozinho);

      const fam: UnitFamily = {
        id: 'fam_alone',
        unitId: 'u1',
        name: 'Souza',
        leaderMemberId: mSozinho.id,
        members: [{ memberId: mSozinho.id, role: 'outro' }],
        createdAt: '',
        updatedAt: '',
      };
      db.saveFamily(fam);

      // Transfere o único membro individualmente
      transferMemberBetweenUnits(CONTAGEM_STAKE_ID, mSozinho.id, 'u2');

      // Família na origem foi excluída pois ficou vazia
      assert.equal(db.getFamily('fam_alone'), undefined);

      // Nenhuma família foi criada no destino (não vira retroativamente transferência de família)
      const familiesU2 = db.getFamilies('u2');
      assert.equal(familiesU2.length, 0);
    });

    it('5. Transferência de família completa: transfere todos os integrantes juntos preservando organização exclusivamente no destino', () => {
      const mPai: Member = { id: 'm_full_pai', unitId: 'u1', fullName: 'Eduardo Martins', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mMae: Member = { id: 'm_full_mae', unitId: 'u1', fullName: 'Beatriz Martins', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      const mFilho: Member = { id: 'm_full_filho', unitId: 'u1', fullName: 'Enzo Martins', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mPai);
      db.saveMember(mMae);
      db.saveMember(mFilho);

      const fam: UnitFamily = {
        id: 'fam_full_martins',
        unitId: 'u1',
        name: 'Martins',
        leaderMemberId: mPai.id,
        members: [
          { memberId: mPai.id, role: 'pai' },
          { memberId: mMae.id, role: 'mae' },
          { memberId: mFilho.id, role: 'filho' },
        ],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      };
      db.saveFamily(fam);

      // Executa a operação explícita de transferência de família completa para u2
      const res = transferFamilyBetweenUnits(CONTAGEM_STAKE_ID, fam.id, 'u2');
      assert.equal(res.family.unitId, 'u2');
      assert.equal(res.transferredMembers.length, 3);

      // Todos os membros agora pertencem à u2
      for (const mId of [mPai.id, mMae.id, mFilho.id]) {
        assert.equal(db.getMember(mId)?.unitId, 'u2');
      }

      // Família pertence exclusivamente à u2, mantendo id, composição e líder
      const updatedFam = db.getFamily('fam_full_martins');
      assert.ok(updatedFam);
      assert.equal(updatedFam.unitId, 'u2');
      assert.equal(updatedFam.leaderMemberId, mPai.id);
      assert.equal(updatedFam.members.length, 3);
      assert.equal(updatedFam.members.find(m => m.memberId === mPai.id)?.role, 'pai');
      assert.equal(updatedFam.members.find(m => m.memberId === mMae.id)?.role, 'mae');
      assert.equal(updatedFam.members.find(m => m.memberId === mFilho.id)?.role, 'filho');

      // Não existe família restante em u1
      const familiesU1 = db.getFamilies('u1');
      assert.equal(familiesU1.find(f => f.id === 'fam_full_martins'), undefined);
    });

    it('6. Transferência de líder: chamado local na unidade de origem fica em aberto/vago e chamado de estaca permanece ativo', () => {
      const leader: Member = {
        id: 'm_pres_elders',
        unitId: 'u1',
        fullName: 'Gustavo Santos',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      };
      db.saveMember(leader);

      // Cria chamado local na u1 (Presidente do Quórum de Élderes)
      const localCalling: UnitCalling = {
        id: 'calling_local_elders',
        unitId: 'u1',
        title: 'Presidente do Quórum de Élderes',
        organization: 'elderes',
        memberId: leader.id,
        memberName: leader.fullName,
        createdAt: '',
        updatedAt: '',
      };
      db.saveUnitCalling(localCalling);

      // Cria chamado da Estaca para o mesmo membro (Membro do Sumo Conselho)
      const stakeCalling: StakeCalling = {
        id: 'calling_stake_high_council',
        stakeId: CONTAGEM_STAKE_ID,
        organizationId: 'presidencia_estaca',
        title: 'Membro do Sumo Conselho',
        memberId: leader.id,
        status: 'active',
        createdAt: '',
        updatedAt: '',
      };
      db.saveStakeCalling(stakeCalling);

      // Registra líder no perfil da unidade u1
      const profileU1 = db.getUnitProfile('u1');
      if (profileU1) {
        db.saveUnitProfile({
          ...profileU1,
          leadership: [
            {
              id: 'group_elders',
              groupName: 'Quórum de Élderes',
              positions: [
                { id: 'pos_eld_1', title: 'Presidente', memberId: leader.id, name: leader.fullName, isOpen: false },
              ],
            },
          ],
        });
      }

      // Transfere o líder para u2
      transferMemberBetweenUnits(CONTAGEM_STAKE_ID, leader.id, 'u2');

      // Chamado local da u1 deve ter sido desocupado e deixado vago
      const callingsU1 = db.getUnitCallings('u1');
      const updatedLocal = callingsU1.find(c => c.id === 'calling_local_elders');
      assert.ok(updatedLocal);
      assert.equal(updatedLocal.memberId, undefined);
      assert.equal(updatedLocal.memberName, undefined);

      // No perfil da unidade de origem, a posição de liderança ficou com isOpen: true
      const updatedProfile = db.getUnitProfile('u1');
      const elderGroup = updatedProfile?.leadership.find(g => g.groupName === 'Quórum de Élderes');
      const elderPresPos = elderGroup?.positions.find(p => p.title === 'Presidente');
      assert.ok(elderPresPos);
      assert.equal(elderPresPos.memberId, undefined);
      assert.equal(elderPresPos.isOpen, true);

      // Chamado da Estaca deve permanecer intacto associado ao membro
      const updatedStakeCalling = db.getStakeCallings(CONTAGEM_STAKE_ID).find(c => c.id === 'calling_stake_high_council');
      assert.ok(updatedStakeCalling);
      assert.equal(updatedStakeCalling.memberId, leader.id);
      assert.equal(updatedStakeCalling.status, 'active');
    });

    it('7. getFamilyForMember: respeita estritamente o unitId informado e retorna undefined para outra unidade', () => {
      const m1: Member = { id: 'm_unit_filter_1', unitId: 'u1', fullName: 'Carlos Pereira', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(m1);

      const fam: UnitFamily = {
        id: 'fam_pereira_u1',
        unitId: 'u1',
        name: 'Pereira',
        leaderMemberId: m1.id,
        members: [{ memberId: m1.id, role: 'pai' }],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      };
      db.saveFamily(fam);

      // Consulta no contexto correto (u1) -> retorna a família
      const famInU1 = db.getFamilyForMember('u1', m1.id);
      assert.ok(famInU1);
      assert.equal(famInU1.id, 'fam_pereira_u1');
      assert.equal(famInU1.unitId, 'u1');

      // Consulta no contexto de OUTRA unidade (u2) -> retorna undefined
      const famInU2 = db.getFamilyForMember('u2', m1.id);
      assert.equal(famInU2, undefined);

      // Consulta com unitId inválido/vazio -> retorna undefined
      assert.equal(db.getFamilyForMember('', m1.id), undefined);
    });

    it('8. Transferência explícita de família com somente uma pessoa: mantém composição na nova unidade', () => {
      const mSolo: Member = { id: 'm_solo_exp', unitId: 'u1', fullName: 'Marina Costa', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
      db.saveMember(mSolo);

      const famSolo: UnitFamily = {
        id: 'fam_solo_costa',
        unitId: 'u1',
        name: 'Costa',
        leaderMemberId: mSolo.id,
        members: [{ memberId: mSolo.id, role: 'mae' }],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      };
      db.saveFamily(famSolo);

      // Operação explícita de transferência da família de 1 pessoa para u2
      const res = transferFamilyBetweenUnits(CONTAGEM_STAKE_ID, famSolo.id, 'u2');
      assert.equal(res.family.unitId, 'u2');
      assert.equal(res.family.leaderMemberId, mSolo.id);
      assert.equal(res.family.members.length, 1);
      assert.equal(res.family.members[0].memberId, mSolo.id);

      // Família existe exclusivamente na u2
      const famInU2 = db.getFamilyForMember('u2', mSolo.id);
      assert.ok(famInU2);
      assert.equal(famInU2.id, 'fam_solo_costa');
      assert.equal(famInU2.unitId, 'u2');

      // Não existe mais na u1
      assert.equal(db.getFamilyForMember('u1', mSolo.id), undefined);
      assert.equal(db.getFamilies('u1').find(f => f.id === 'fam_solo_costa'), undefined);
    });
  });

  it('atualiza o dia da coordenação missionária preservando horário/local/link e mantém inalterado quando omitido', () => {
    const unit = createUnit(CONTAGEM_STAKE_ID, {
      name: 'Ala Coordenação Teste',
      unitType: 'ala',
      profile: {
        ...profileInput,
        missionaryCoordination: {
          dayOfWeek: 'Quarta-feira',
          time: '20:00',
          location: 'Sala do Bispado',
          onlineUrl: 'https://meet.example.com/u-coord',
          notes: 'Pauta semanal',
        },
      },
    });

    // 1. Atualiza o dia e preserva os demais metadados
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, unit.id, {
      name: 'Ala Coordenação Teste',
      unitType: 'ala',
      meetingTime: '09:00',
      missionaryCoordinationDay: 'Quinta-feira',
    });

    const afterUpdate = db.getUnitProfile(unit.id);
    assert.equal(afterUpdate?.missionaryCoordination?.dayOfWeek, 'Quinta-feira');
    assert.equal(afterUpdate?.missionaryCoordination?.time, '20:00');
    assert.equal(afterUpdate?.missionaryCoordination?.location, 'Sala do Bispado');
    assert.equal(afterUpdate?.missionaryCoordination?.onlineUrl, 'https://meet.example.com/u-coord');
    assert.equal(afterUpdate?.missionaryCoordination?.notes, 'Pauta semanal');

    // 2. Quando omitido (undefined), preserva o dia configurado
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, unit.id, {
      name: 'Ala Coordenação Teste 2',
      unitType: 'ala',
      meetingTime: '09:30',
    });
    assert.equal(db.getUnitProfile(unit.id)?.missionaryCoordination?.dayOfWeek, 'Quinta-feira');

    // 3. Quando enviado como string vazia, limpa dayOfWeek preservando os demais campos
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, unit.id, {
      name: 'Ala Coordenação Teste 2',
      unitType: 'ala',
      meetingTime: '09:30',
      missionaryCoordinationDay: '',
    });
    const afterClear = db.getUnitProfile(unit.id);
    assert.equal(afterClear?.missionaryCoordination?.dayOfWeek, undefined);
    assert.equal(afterClear?.missionaryCoordination?.time, '20:00');
  });
});


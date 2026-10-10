import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDateOnly,
  getMemberUnitHistory,
  getMemberUnitAtDate,
  getMembersForUnitAtDate,
  recordMemberUnitTransfer,
  getMemberUnitPeriodsSummary,
} from '../unit-history';
import { Member } from '../../types';

describe('Vínculo Histórico de Unidade — unit-history service', () => {
  const baseMember: Member = {
    id: 'm1',
    unitId: 'u1', // Ala Barreiro
    fullName: 'Lucas Silva',
    gender: 'M',
    participatesInAttendance: true,
    createdAt: '2025-01-01T10:00:00.000Z',
    updatedAt: '2025-01-01T10:00:00.000Z',
  };

  it('1. normalizeDateOnly extrai corretamente apenas YYYY-MM-DD', () => {
    assert.equal(normalizeDateOnly('2026-03-15T14:30:00.000Z'), '2026-03-15');
    assert.equal(normalizeDateOnly('2026-03-15'), '2026-03-15');
    assert.equal(normalizeDateOnly(''), '');
    assert.equal(normalizeDateOnly(null), '');
  });

  it('2. getMemberUnitHistory retorna período implícito para membro legado', () => {
    const history = getMemberUnitHistory(baseMember);
    assert.equal(history.length, 1);
    assert.equal(history[0].unitId, 'u1');
    assert.equal(history[0].startDate, '2025-01-01');
    assert.equal(history[0].endDate, undefined);
  });

  it('3. getMemberUnitAtDate identifica unidade correta antes e depois de transferência', () => {
    // Membro transferido de u1 para u2 em 2026-03-01
    const transferred = recordMemberUnitTransfer(baseMember, 'u2', {
      effectiveDate: '2026-03-01',
      notes: 'Mudança de endereço para Eldorado',
    });

    assert.equal(transferred.unitId, 'u2');
    assert.equal(transferred.unitHistory?.length, 2);

    // Data antes da transferência: pertencia a u1 (Barreiro)
    assert.equal(getMemberUnitAtDate(transferred, '2026-01-15'), 'u1');
    assert.equal(getMemberUnitAtDate(transferred, '2026-02-28'), 'u1');

    // Data da transferência e depois: pertence a u2 (Eldorado)
    assert.equal(getMemberUnitAtDate(transferred, '2026-03-01'), 'u2');
    assert.equal(getMemberUnitAtDate(transferred, '2026-04-10'), 'u2');
    assert.equal(getMemberUnitAtDate(transferred, '2026-10-01'), 'u2');
  });

  it('4. suporta múltiplas transferências sem perder nenhum período passado', () => {
    // u1 -> u2 em 2025-06-01
    const t1 = recordMemberUnitTransfer(baseMember, 'u2', { effectiveDate: '2025-06-01' });
    // u2 -> u3 em 2026-01-01
    const t2 = recordMemberUnitTransfer(t1, 'u3', { effectiveDate: '2026-01-01' });

    assert.equal(t2.unitId, 'u3');
    assert.equal(t2.unitHistory?.length, 3);

    // Verificação dos períodos
    assert.equal(getMemberUnitAtDate(t2, '2025-03-01'), 'u1');
    assert.equal(getMemberUnitAtDate(t2, '2025-05-30'), 'u1');
    assert.equal(getMemberUnitAtDate(t2, '2025-08-15'), 'u2');
    assert.equal(getMemberUnitAtDate(t2, '2025-12-31'), 'u2');
    assert.equal(getMemberUnitAtDate(t2, '2026-01-01'), 'u3');
    assert.equal(getMemberUnitAtDate(t2, '2026-08-01'), 'u3');
  });

  it('5. getMembersForUnitAtDate filtra membros presentes na unidade na data correta', () => {
    const m1Transferred = recordMemberUnitTransfer(baseMember, 'u2', { effectiveDate: '2026-03-01' });
    const m2AlwaysU1: Member = {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Carlos Barreiro',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    const m3AlwaysU2: Member = {
      id: 'm3',
      unitId: 'u2',
      fullName: 'Marcos Eldorado',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };

    const allMembers = [m1Transferred, m2AlwaysU1, m3AlwaysU2];

    // Em fevereiro de 2026 (antes da transferência de m1):
    // u1 possui m1 e m2
    const u1Feb = getMembersForUnitAtDate(allMembers, 'u1', '2026-02-15');
    assert.equal(u1Feb.length, 2);
    assert.ok(u1Feb.some(m => m.id === 'm1'));
    assert.ok(u1Feb.some(m => m.id === 'm2'));

    // u2 possui apenas m3 em fevereiro
    const u2Feb = getMembersForUnitAtDate(allMembers, 'u2', '2026-02-15');
    assert.equal(u2Feb.length, 1);
    assert.equal(u2Feb[0].id, 'm3');

    // Em abril de 2026 (depois da transferência de m1):
    // u1 possui apenas m2
    const u1Apr = getMembersForUnitAtDate(allMembers, 'u1', '2026-04-15');
    assert.equal(u1Apr.length, 1);
    assert.equal(u1Apr[0].id, 'm2');

    // u2 possui m1 e m3 em abril
    const u2Apr = getMembersForUnitAtDate(allMembers, 'u2', '2026-04-15');
    assert.equal(u2Apr.length, 2);
    assert.ok(u2Apr.some(m => m.id === 'm1'));
    assert.ok(u2Apr.some(m => m.id === 'm3'));
  });

  it('6. preserva dados de Amigo da Igreja, inclusive endereço, durante a transferência', () => {
    const friend: Member = {
      id: 'f1',
      unitId: 'u1',
      fullName: 'Visitante Amigo',
      gender: 'M',
      isFriendOfChurch: true,
      address: {
        street: 'Rua das Flores',
        number: '123',
        neighborhood: 'Centro',
        city: 'Contagem',
        state: 'MG',
        zipCode: '32000-000',
      },
      friendInfo: {
        howMet: 'Missionários',
        notes: 'Gostou da reunião',
      },
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };

    const transferredFriend = recordMemberUnitTransfer(friend, 'u2', { effectiveDate: '2026-02-01' });

    assert.equal(transferredFriend.unitId, 'u2');
    assert.equal(transferredFriend.isFriendOfChurch, true);
    assert.deepEqual(transferredFriend.address, friend.address);
    assert.deepEqual(transferredFriend.friendInfo, friend.friendInfo);
  });

  it('7. getMemberUnitPeriodsSummary resume os períodos com nomes de unidade', () => {
    const transferred = recordMemberUnitTransfer(baseMember, 'u2', { effectiveDate: '2026-03-01' });
    const unitsMap = new Map([
      ['u1', { id: 'u1', name: 'Ala Barreiro' }],
      ['u2', { id: 'u2', name: 'Ala Eldorado' }],
    ]);

    const summary = getMemberUnitPeriodsSummary(transferred, unitsMap);
    assert.equal(summary.length, 2);
    assert.equal(summary[0].unitName, 'Ala Barreiro');
    assert.equal(summary[0].endDate, '2026-03-01');
    assert.equal(summary[0].isCurrent, false);

    assert.equal(summary[1].unitName, 'Ala Eldorado');
    assert.equal(summary[1].startDate, '2026-03-01');
    assert.equal(summary[1].endDate, undefined);
    assert.equal(summary[1].isCurrent, true);
  });

  it('8. desvincula chamados da unidade de origem mas preserva responsabilidades da Estaca', () => {
    const unitCalling: any = {
      id: 'uc1',
      unitId: 'u1',
      organization: 'Bispado',
      title: 'Secretário da Ala',
      memberId: 'm1',
      memberName: 'Lucas Silva',
    };
    const stakeCalling: any = {
      id: 'sc1',
      stakeId: 's1',
      organizationId: 'so_sumo',
      memberId: 'm1',
      title: 'Membro do Sumo Conselho',
      status: 'active',
    };

    const mockStore = {
      unitCallings: [unitCalling],
      stakeCallings: [stakeCalling],
      getUnitCallings(uId: string) {
        return this.unitCallings.filter(c => c.unitId === uId);
      },
      saveUnitCalling(calling: any) {
        const idx = this.unitCallings.findIndex(c => c.id === calling.id);
        if (idx >= 0) this.unitCallings[idx] = calling;
      },
      getStakeCallings() {
        return this.stakeCallings;
      },
    };

    const res = require('../unit-history').handleMemberCallingsOnTransfer(mockStore, 'm1', 'u1');

    assert.equal(res.releasedUnitCallingsCount, 1);
    assert.equal(res.preservedStakeCallingsCount, 1);

    // Chamado da unidade de origem fica sem membro designado (em aberto)
    assert.equal(mockStore.unitCallings[0].memberId, undefined);
    assert.equal(mockStore.unitCallings[0].memberName, undefined);

    // Chamado da Estaca permanece ativo e intacto
    assert.equal(mockStore.stakeCallings[0].memberId, 'm1');
    assert.equal(mockStore.stakeCallings[0].status, 'active');
  });

  it('9. db.getMembersForUnitAtDate e getConsolidatedAttendanceForDate preservam passado de frequência', () => {
    const { db } = require('../../storage');
    db.resetDemoData();

    // Cria duas unidades de teste
    const mAlpha: Member = {
      id: 'm_hist_1',
      unitId: 'u1',
      fullName: 'Membro Teste Passado',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    db.saveMember(mAlpha);

    // Registra uma sessão no passado em u1 (2026-05-10) com mAlpha presente
    const pastSession = {
      id: 's_past_1',
      unitId: 'u1',
      sessionDate: '2026-05-10',
      status: 'completed' as const,
      visitorsCount: 0,
      rosterSnapshot: ['m_hist_1'],
      createdAt: '2026-05-10T10:00:00Z',
      updatedAt: '2026-05-10T10:00:00Z',
    };
    const pastRecord = {
      id: 'r_past_1',
      sessionId: 's_past_1',
      memberId: 'm_hist_1',
      present: true,
      memberNameSnapshot: 'Membro Teste Passado',
    };
    db.saveSessionForUnit(pastSession, [pastRecord], 'u1');

    // Verifica que em 2026-05-10 mAlpha pertencia a u1 e aparecia na frequência consolidada
    const membersBeforeTransfer = db.getMembersForUnitAtDate('u1', '2026-05-10');
    assert.ok(membersBeforeTransfer.some((m: Member) => m.id === 'm_hist_1'));

    const consolidatedBefore = db.getConsolidatedAttendanceForDate('u1', '2026-05-10');
    assert.equal(consolidatedBefore.members['m_hist_1']?.present, true);

    // Transfere mAlpha para u2 em 2026-06-01
    const transferred = recordMemberUnitTransfer(mAlpha, 'u2', { effectiveDate: '2026-06-01' });
    db.saveMember(transferred);

    // Agora mAlpha tem unitId = 'u2' atualmente
    assert.equal(db.getMember('m_hist_1')?.unitId, 'u2');

    // Porém, na data passada (2026-05-10):
    // 1. u1 continua contendo mAlpha
    const membersAfterTransfer = db.getMembersForUnitAtDate('u1', '2026-05-10');
    assert.ok(membersAfterTransfer.some((m: Member) => m.id === 'm_hist_1'));

    // 2. A frequência consolidada da unidade anterior NÃO muda!
    const consolidatedAfter = db.getConsolidatedAttendanceForDate('u1', '2026-05-10');
    assert.equal(consolidatedAfter.members['m_hist_1']?.present, true);

    // 3. Na nova unidade em 2026-05-10, mAlpha NÃO pertence e não ganha frequência passada
    const membersU2Past = db.getMembersForUnitAtDate('u2', '2026-05-10');
    assert.ok(!membersU2Past.some((m: Member) => m.id === 'm_hist_1'));
  });

  it('10. histórico individual multi-unidade identifica as unidades corretas', () => {
    const { getComprehensiveMemberAttendanceHistory } = require('../../analytics/member-unit-attendance');
    const { db } = require('../../storage');

    const mMulti: Member = {
      id: 'm_multi_1',
      unitId: 'u2',
      fullName: 'Viajante Entre Alas',
      gender: 'M',
      participatesInAttendance: true,
      unitHistory: [
        { unitId: 'u1', startDate: '2025-01-01', endDate: '2026-06-01', notes: 'Período no Barreiro' },
        { unitId: 'u2', startDate: '2026-06-01', notes: 'Transferência para Eldorado' },
      ],
      createdAt: '2025-01-01',
      updatedAt: '2026-06-01',
    };

    const history = getComprehensiveMemberAttendanceHistory(mMulti);
    assert.ok(Array.isArray(history));

    // Todo item do histórico traz unitId e unitName
    history.forEach((item: any) => {
      assert.ok(item.unitId, 'Item deve possuir unitId');
      assert.ok(item.unitName, 'Item deve possuir unitName');
      assert.notEqual(item.unitName, '', 'unitName não deve ser vazio');
    });
  });

  it('11. distingue contas da Estaca e contas da Unidade na transferência', () => {
    const { evaluateMemberAccountsOnTransfer, handleMemberAccountTransfer } = require('../account-management');
    const { db } = require('../../storage');

    // Conta da Estaca: deve ser preservada na Estaca
    const stakeAccount = {
      id: 'acc_stake_1',
      memberId: 'm_stake_lead',
      memberName: 'Líder da Estaca',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'lider.estaca',
      accessArea: 'estaca' as const,
      callingTitle: 'Membro do Sumo Conselho',
      stakeId: 's1',
      status: 'active' as const,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    db.saveUserAccount(stakeAccount);

    const stakeEval = evaluateMemberAccountsOnTransfer('m_stake_lead', 'u1', 'u2', 'Ala Eldorado');
    assert.equal(stakeEval.isStakeAccount, true);
    assert.equal(stakeEval.actionRequired, 'update_home_unit');

    const stakeResult = handleMemberAccountTransfer('m_stake_lead', 'u1', 'u2', 'Ala Eldorado');
    assert.equal(stakeResult.status, 'stake_preserved');
    assert.equal(stakeResult.updatedAccount?.memberUnitId, 'u2');
    assert.equal(stakeResult.updatedAccount?.memberUnitName, 'Ala Eldorado');
    assert.equal(stakeResult.updatedAccount?.accessArea, 'estaca');

    // Conta de Unidade: permissão da unidade anterior deve ser inativada
    const unitAccount = {
      id: 'acc_unit_1',
      memberId: 'm_unit_sec',
      memberName: 'Secretário Barreiro',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'sec.barreiro',
      accessArea: 'unidade' as const,
      callingTitle: 'Secretário da Ala',
      stakeId: 's1',
      unitId: 'u1',
      status: 'active' as const,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    db.saveUserAccount(unitAccount);

    const unitEval = evaluateMemberAccountsOnTransfer('m_unit_sec', 'u1', 'u2', 'Ala Eldorado');
    assert.equal(unitEval.isUnitAccount, true);
    assert.equal(unitEval.actionRequired, 'release_unit_access');

    const unitResult = handleMemberAccountTransfer('m_unit_sec', 'u1', 'u2', 'Ala Eldorado');
    assert.equal(unitResult.status, 'unit_released');
    assert.equal(unitResult.updatedAccount?.status, 'inactive');
  });

  it('12. preserva integralmente o cadastro e vínculos de família durante a transferência', () => {
    const { db } = require('../../storage');
    const { getFamilyWithDetails } = require('../families');

    const mPai: Member = {
      id: 'm_fam_pai',
      unitId: 'u1',
      fullName: 'Carlos Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    const mFilho: Member = {
      id: 'm_fam_filho',
      unitId: 'u1',
      fullName: 'Lucas Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    db.saveMember(mPai);
    db.saveMember(mFilho);

    const family = {
      id: 'fam_silva_1',
      unitId: 'u1',
      name: 'Silva',
      leaderMemberId: 'm_fam_pai',
      members: [
        { memberId: 'm_fam_pai', role: 'pai' as const },
        { memberId: 'm_fam_filho', role: 'filho' as const },
      ],
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    db.saveFamily(family);

    // Transfere o filho para outra unidade
    const transferredFilho = recordMemberUnitTransfer(mFilho, 'u2', { effectiveDate: '2026-07-01' });
    db.saveMember(transferredFilho);

    // Regra definitiva:
    // 1. O filho foi removido da composição da família na Unidade u1
    // 2. A família original em u1 é preservada com o pai restante, mesmo id e líder
    const membersMap = new Map(db.getMembers().map((m: any) => [m.id, m]));
    const famU1 = db.getFamily(family.id);
    assert.ok(famU1);
    assert.equal(famU1.unitId, 'u1');
    assert.equal(famU1.members.length, 1);
    assert.equal(famU1.members[0].memberId, 'm_fam_pai');
    assert.equal(famU1.leaderMemberId, 'm_fam_pai');

    const retrieved = getFamilyWithDetails(famU1, [famU1], membersMap);
    assert.equal(retrieved.family.leaderMemberId, 'm_fam_pai');
    assert.equal(retrieved.members.length, 1);
    assert.equal(retrieved.members[0].member.id, 'm_fam_pai');
    assert.equal(retrieved.members[0].role, 'pai');

    // 3. Na Unidade u2, o membro chega sem vínculo familiar e nenhuma família foi criada automaticamente
    const familiesU2 = db.getFamilies('u2');
    assert.equal(familiesU2.length, 0);
  });
});

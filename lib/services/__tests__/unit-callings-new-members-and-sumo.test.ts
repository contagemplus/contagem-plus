import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getAvailableTopics,
  isSumoCallingTopic,
  OFFICIAL_CALLING_TEMPLATES,
} from '../callings';
import { getSyncedUnitSumoAssignments } from '../stake-leadership-callings';
import { formatNewMemberMembershipDuration } from '../../analytics/member-status';
import { getNewMembersCallingOverview } from '../new-member-callings';
import type { Member, UnitCalling, UserAccount } from '../../types';

describe('Chamados da Unidade — Bloqueio de Membros do Sumo e Caixa Membros Novos', () => {
  beforeEach(() => {
    (db as any).data = undefined;
    (db as any).memoryData = null;
  });

  it('1. isSumoCallingTopic identifica variações de Membros do Sumo sem afetar outros tópicos', () => {
    assert.equal(isSumoCallingTopic('Membros do Sumo'), true);
    assert.equal(isSumoCallingTopic('Membros do Sumo Conselho'), true);
    assert.equal(isSumoCallingTopic('Sumo Conselho'), true);
    assert.equal(isSumoCallingTopic('Bispado e Secretários'), false);
    assert.equal(isSumoCallingTopic('Sociedade de Socorro'), false);
    assert.equal(isSumoCallingTopic(''), false);
  });

  it('2. getAvailableTopics com excludeSumo remove Membros do Sumo sem alterar catálogo oficial', () => {
    assert.ok(
      OFFICIAL_CALLING_TEMPLATES.some((t) => t.topic === 'Membros do Sumo'),
      'Catálogo oficial deve preservar Membros do Sumo'
    );

    const mockCallings: UnitCalling[] = [
      {
        id: 'c_sumo_1',
        unitId: 'u_test',
        organization: 'Membros do Sumo',
        title: 'UNIDADE',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c_bisp_1',
        unitId: 'u_test',
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const allTopics = getAvailableTopics(mockCallings);
    assert.ok(allTopics.includes('Membros do Sumo'));

    const unitEditableTopics = getAvailableTopics(mockCallings, { excludeSumo: true });
    assert.equal(unitEditableTopics.includes('Membros do Sumo'), false);
    assert.equal(unitEditableTopics[0], 'Bispado e Secretários');
  });

  it('3. getSyncedUnitSumoAssignments sincroniza Membros do Sumo a partir das escolhas da área da Estaca', () => {
    const unitId = 'u1'; // Ala Barreiro no demo-data
    const now = new Date().toISOString();

    const hcUnidade: UserAccount = {
      id: 'acc_hc_unidade_test',
      memberId: 'mem_hc_u_test',
      memberName: 'Ricardo Sumo Unidade',
      memberUnitId: 'u2',
      memberUnitName: 'Ala Central',
      username: 'ricardo.sumo.teste',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      supportDate: '2026-08-10',
      highCouncilDetails: {
        responsibleUnitId: unitId,
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: 'Conselheiro Teste',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    const hcQuorum: UserAccount = {
      id: 'acc_hc_quorum_test',
      memberId: 'mem_hc_q_test',
      memberName: 'Paulo Sumo Quórum',
      memberUnitId: 'u3',
      memberUnitName: 'Ala Eldorado',
      username: 'paulo.sumo.teste',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      supportDate: '2026-09-01',
      highCouncilDetails: {
        responsibleUnitId: unitId,
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'quorum_elderes',
        responsibleCounselorTitle: 'Segundo Conselheiro',
        responsibleCounselorName: 'Conselheiro Teste 2',
        responsibilities: ['RT4'],
        isAuditor: false,
      },
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    for (const acc of db.getUserAccounts()) {
      if (
        acc.accessArea === 'estaca' &&
        acc.highCouncilDetails?.responsibleUnitId === unitId
      ) {
        db.saveUserAccount({ ...acc, status: 'inactive' });
      }
    }
    db.saveUserAccount(hcUnidade);
    db.saveUserAccount(hcQuorum);

    const synced = getSyncedUnitSumoAssignments(unitId, CONTAGEM_STAKE_ID);

    assert.equal(synced.unidade?.memberName, 'Ricardo Sumo Unidade');
    assert.equal(synced.unidade?.memberId, 'mem_hc_u_test');
    assert.equal(synced.unidade?.dateAssigned, '2026-08-10');

    assert.equal(synced.quorumElderes?.memberName, 'Paulo Sumo Quórum');
    assert.equal(synced.quorumElderes?.memberId, 'mem_hc_q_test');
    assert.equal(synced.quorumElderes?.dateAssigned, '2026-09-01');
  });

  it('4. formatNewMemberMembershipDuration formata dias e meses até 1 ano e exclui membros com 1 ano ou mais', () => {
    const refDate = '2026-11-25';

    const makeMember = (id: string, baptismDate: string): Member => ({
      id,
      unitId: 'u1',
      fullName: `Membro ${id}`,
      gender: 'M',
      baptismDate,
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    });

    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m0', '2026-11-25'), refDate),
      'Hoje'
    );
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m1', '2026-11-24'), refDate),
      '1 dia'
    );
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m20', '2026-11-05'), refDate),
      '20 dias'
    );
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m1m', '2026-10-20'), refDate),
      '1 mês'
    );
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m10m', '2026-01-10'), refDate),
      '10 meses'
    );
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m11m', '2025-12-01'), refDate),
      '11 meses'
    );
    // 1 ano completo -> não é mais membro novo
    assert.equal(
      formatNewMemberMembershipDuration(makeMember('m12m', '2025-11-25'), refDate),
      null
    );
  });

  it('5. getNewMembersCallingOverview lista membros novos ordenados e indica chamado ou "sem chamado"', () => {
    const refDate = '2026-11-25';

    const members: Member[] = [
      {
        id: 'nm_10m',
        unitId: 'u1',
        fullName: 'Lucas Oliveira',
        gender: 'M',
        baptismDate: '2026-01-15', // 10 meses
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'nm_20d',
        unitId: 'u1',
        fullName: 'Ana Clara Souza',
        gender: 'F',
        baptismDate: '2026-11-05', // 20 dias
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'nm_1m',
        unitId: 'u1',
        fullName: 'Marcos Lima',
        gender: 'M',
        baptismDate: '2026-10-10', // 1 mês
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'old_member',
        unitId: 'u1',
        fullName: 'Pedro Veterano',
        gender: 'M',
        baptismDate: '2020-05-10', // > 1 ano -> fora
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const unitCallings: UnitCalling[] = [
      {
        id: 'c_1',
        unitId: 'u1',
        organization: 'Sociedade de Socorro',
        title: 'Secretária',
        memberId: 'nm_20d',
        memberName: 'Ana Clara Souza',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c_2',
        unitId: 'u1',
        organization: 'Primária',
        title: 'Professor(a) da Primária',
        memberId: 'nm_10m',
        memberName: 'Lucas Oliveira',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const overview = getNewMembersCallingOverview({
      members,
      unitCallings,
      isRamo: false,
      referenceDate: refDate,
    });

    assert.equal(overview.length, 3);
    // Ordem do batismo mais recente para o mais antigo
    assert.equal(overview[0].memberId, 'nm_20d');
    assert.equal(overview[0].durationLabel, '20 dias');
    assert.equal(overview[0].hasCalling, true);
    assert.equal(overview[0].callings[0].displayLabel, 'Secretária — Sociedade de Socorro');

    assert.equal(overview[1].memberId, 'nm_1m');
    assert.equal(overview[1].durationLabel, '1 mês');
    assert.equal(overview[1].hasCalling, false);
    assert.equal(overview[1].callings.length, 0);

    assert.equal(overview[2].memberId, 'nm_10m');
    assert.equal(overview[2].durationLabel, '10 meses');
    assert.equal(overview[2].hasCalling, true);
    assert.equal(overview[2].callings[0].displayLabel, 'Professor da Primária');
  });
});

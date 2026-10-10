import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { getStakeLeadershipSummary } from '../stake-leadership';
import { createStakeOrganization } from '../stake-organizations';
import { createStakeCalling, releaseStakeCalling } from '../stake-callings';
import { createStakeAssignment, completeStakeAssignment } from '../stake-assignments';
import { Stake } from '../../types';

describe('SUMO - Liderança da Estaca (Stake Leadership)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Liderança sem dados retorna listas vazias de presidência, sumo conselho e designações', () => {
    const cleanStakeId = 'stake_vazia_test';
    const cleanStake: Stake = {
      id: cleanStakeId,
      name: 'Estaca Vazia de Teste',
      status: 'active',
      createdAt: '2026-09-22T00:00:00.000Z',
      updatedAt: '2026-09-22T00:00:00.000Z',
    };
    db.saveStake(cleanStake);

    const summary = getStakeLeadershipSummary(cleanStakeId);

    assert.deepEqual(summary.presidency, []);
    assert.deepEqual(summary.highCouncil, []);
    assert.deepEqual(summary.assignments, []);
  });

  it('2. Liderança com chamados ativos carrega corretamente Presidência e Sumo Conselho com hierarquia e origem', () => {
    const members = (db as any).data.members;
    assert.ok(members.length >= 4);

    const m1 = members[0];
    const m2 = members[1];
    const m3 = members[2];
    const m4 = members[3];

    // Presidência da Estaca e Sumo Conselho já existem na base demo
    const orgs = (db as any).data.stakeOrganizations;
    const orgPresidencia = orgs.find((o: any) => o.type === 'presidencia_estaca');
    const orgSumo = orgs.find((o: any) => o.type === 'sumo_conselho');
    assert.ok(orgPresidencia);
    assert.ok(orgSumo);

    // Cria chamados da Presidência fora de ordem intencionalmente
    createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: m2.id,
      title: '2º Conselheiro na Presidência da Estaca',
      sustainedAt: '2026-01-15',
    });

    createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: m1.id,
      title: 'Presidente da Estaca',
      sustainedAt: '2026-01-15',
    });

    createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: m3.id,
      title: '1º Conselheiro na Presidência da Estaca',
      sustainedAt: '2026-01-15',
    });

    // Cria membro do Sumo Conselho
    createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgSumo.id,
      memberId: m4.id,
      title: 'Membro do Sumo Conselho',
      sustainedAt: '2026-02-01',
    });

    const summary = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);

    // Valida Presidência e sua ordenação canônica
    assert.equal(summary.presidency.length, 3);
    assert.equal(summary.presidency[0].title, 'Presidente da Estaca');
    assert.equal(summary.presidency[0].memberName, m1.fullName);
    assert.equal(summary.presidency[1].title, '1º Conselheiro na Presidência da Estaca');
    assert.equal(summary.presidency[1].memberName, m3.fullName);
    assert.equal(summary.presidency[2].title, '2º Conselheiro na Presidência da Estaca');
    assert.equal(summary.presidency[2].memberName, m2.fullName);

    // Valida Sumo Conselho
    assert.equal(summary.highCouncil.length, 1);
    assert.equal(summary.highCouncil[0].title, 'Membro do Sumo Conselho');
    assert.equal(summary.highCouncil[0].memberName, m4.fullName);
    assert.ok(summary.highCouncil[0].unitName.length > 0);
  });

  it('3. Chamados liberados (released) não aparecem na liderança ativa', () => {
    const members = (db as any).data.members;
    const m1 = members[0];
    const m2 = members[1];

    const orgs = (db as any).data.stakeOrganizations;
    const orgPresidencia = orgs.find((o: any) => o.type === 'presidencia_estaca');
    assert.ok(orgPresidencia);

    const callingAtivo = createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: m1.id,
      title: 'Presidente da Estaca',
    });

    const callingLiberado = createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: m2.id,
      title: '1º Conselheiro na Presidência da Estaca',
    });

    // Desobriga m2
    releaseStakeCalling(CONTAGEM_STAKE_ID, callingLiberado.id, {
      releasedAt: '2026-09-20',
    });

    const summary = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);

    assert.equal(summary.presidency.length, 1);
    assert.equal(summary.presidency[0].id, callingAtivo.id);
    assert.equal(summary.presidency[0].memberName, m1.fullName);
    assert.equal(summary.presidency.some(p => p.id === callingLiberado.id), false);
  });

  it('4. Designações aparecem com responsável, unidade acompanhada e organização, e concluídas somem', () => {
    const members = (db as any).data.members;
    const units = (db as any).data.units;
    const m1 = members[0];
    const unit1 = units[0];

    const orgs = (db as any).data.stakeOrganizations;
    const orgQuorum = orgs.find((o: any) => o.type === 'quorum_elderes');
    assert.ok(orgQuorum);

    const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
      title: 'Acompanhamento do Quórum de Élderes',
      memberId: m1.id,
      relatedUnitIds: [unit1.id],
      relatedOrganizationId: orgQuorum.id,
      notes: 'Visita mensal e apoio às lideranças',
    });

    const summary = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);

    assert.equal(summary.assignments.length, 1);
    assert.equal(summary.assignments[0].memberName, m1.fullName);
    assert.equal(summary.assignments[0].unitAccompaniedDisplay, unit1.name);
    assert.equal(summary.assignments[0].organizationName, 'Quórum de Élderes da Estaca');

    // Conclui designação
    completeStakeAssignment(CONTAGEM_STAKE_ID, assignment.id);

    const summaryAfter = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);
    assert.equal(summaryAfter.assignments.length, 0);
  });

  it('5. Membros continuam pertencendo às unidades originais sem nenhuma mutação', () => {
    const members = (db as any).data.members;
    const candidate = members[0];
    const originalUnitId = candidate.unitId;

    const orgs = (db as any).data.stakeOrganizations;
    const orgPresidencia = orgs.find((o: any) => o.type === 'presidencia_estaca');
    assert.ok(orgPresidencia);

    createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: orgPresidencia.id,
      memberId: candidate.id,
      title: 'Presidente da Estaca',
    });

    createStakeAssignment(CONTAGEM_STAKE_ID, {
      title: 'Apoio Administrativo',
      memberId: candidate.id,
    });

    const summary = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);
    assert.equal(summary.presidency[0].memberId, candidate.id);

    // Verifica que o membro original no banco não foi modificado
    const memberInDb = db.getMember(candidate.id);
    assert.ok(memberInDb);
    assert.equal(memberInDb.unitId, originalUnitId, 'Membro não pode ter sua unidade de origem alterada');
  });

  it('6. Nenhuma operação de liderança altera frequência (sessões e registros) ou grupos vinculados', () => {
    const rawDataBefore = (db as any).data;
    const sessionsBefore = JSON.stringify(rawDataBefore.sessions);
    const recordsBefore = JSON.stringify(rawDataBefore.records);
    const groupsBefore = JSON.stringify(rawDataBefore.groups);

    // Consulta resumo de liderança
    const summary = getStakeLeadershipSummary(CONTAGEM_STAKE_ID);
    assert.ok(summary);

    const rawDataAfter = (db as any).data;
    const sessionsAfter = JSON.stringify(rawDataAfter.sessions);
    const recordsAfter = JSON.stringify(rawDataAfter.records);
    const groupsAfter = JSON.stringify(rawDataAfter.groups);

    assert.equal(sessionsAfter, sessionsBefore, 'Frequência permanece estritamente intacta');
    assert.equal(recordsAfter, recordsBefore, 'Registros de frequência permanecem intactos');
    assert.equal(groupsAfter, groupsBefore, 'Grupos vinculados permanecem intactos');
  });
});

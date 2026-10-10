import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  createStakeOrganization,
  listStakeOrganizations,
  getStakeOrganization,
  updateStakeOrganization,
  inactivateStakeOrganization,
  reactivateStakeOrganization,
} from '../stake-organizations';
import {
  createStakeCalling,
  listStakeCallings,
  getStakeCalling,
  releaseStakeCalling,
  getMemberCallingHistory,
  updateStakeCalling,
} from '../stake-callings';
import {
  createStakeAssignment,
  listStakeAssignments,
  getStakeAssignment,
  completeStakeAssignment,
  updateStakeAssignment,
} from '../stake-assignments';
import {
  createStakeCouncilMeeting,
  listStakeCouncilMeetings,
  getStakeCouncilMeeting,
  updateStakeCouncilMeeting,
  completeStakeCouncilMeeting,
  cancelStakeCouncilMeeting,
} from '../stake-council';
import { Stake, Unit, Member } from '../../types';

describe('SUMO - Fundação Lógica da Estaca Contagem', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  // 1. Criar organização da Estaca
  describe('1. Stake Organizations (Organizações da Estaca)', () => {
    it('deve criar uma nova organização ativa na Estaca com sucesso', () => {
      const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Comitê de Bem-Estar da Estaca',
        type: 'outro',
      });

      assert.ok(org.id.startsWith('so_'));
      assert.equal(org.stakeId, CONTAGEM_STAKE_ID);
      assert.equal(org.name, 'Comitê de Bem-Estar da Estaca');
      assert.equal(org.status, 'active');
      assert.ok(org.createdAt);
      assert.ok(org.updatedAt);

      const retrieved = getStakeOrganization(CONTAGEM_STAKE_ID, org.id);
      assert.deepEqual(retrieved, org);
    });

    it('deve impedir criação de organização com nome vazio ou somente espaços', () => {
      assert.throws(
        () => createStakeOrganization(CONTAGEM_STAKE_ID, { name: '   ' }),
        /nome da organização da Estaca é obrigatório/
      );
    });

    it('deve impedir criação de organização duplicada ativa com o mesmo nome na mesma Estaca', () => {
      assert.throws(
        () => createStakeOrganization(CONTAGEM_STAKE_ID, { name: 'Sociedade de Socorro da Estaca' }),
        /Já existe uma organização ativa com o nome/
      );
    });

    it('deve permitir atualizar os dados de uma organização existente', () => {
      const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Comitê de Jovens Adultos',
        type: 'jovens_adultos',
      });

      const updated = updateStakeOrganization(CONTAGEM_STAKE_ID, org.id, {
        name: 'Comitê Ampliado de Jovens Adultos',
      });

      assert.equal(updated.name, 'Comitê Ampliado de Jovens Adultos');
      assert.equal(getStakeOrganization(CONTAGEM_STAKE_ID, org.id)?.name, 'Comitê Ampliado de Jovens Adultos');
    });

    it('deve inativar organização mantendo-a na base para histórico', () => {
      const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Organização Temporária',
      });

      const inactivated = inactivateStakeOrganization(CONTAGEM_STAKE_ID, org.id);
      assert.equal(inactivated.status, 'inactive');

      // Não aparece na lista padrão de ativas
      const activeList = listStakeOrganizations(CONTAGEM_STAKE_ID, { status: 'active' });
      assert.ok(!activeList.some(o => o.id === org.id));

      // Aparece na lista com status 'all' ou 'inactive'
      const allList = listStakeOrganizations(CONTAGEM_STAKE_ID, { status: 'all' });
      assert.ok(allList.some(o => o.id === org.id && o.status === 'inactive'));

      // Pode ser reativada
      const reactivated = reactivateStakeOrganization(CONTAGEM_STAKE_ID, org.id);
      assert.equal(reactivated.status, 'active');
    });

    it('deve listar organizações ordenando primeiro por displayOrder institucional e depois por nome', () => {
      const orgs = listStakeOrganizations(CONTAGEM_STAKE_ID, { status: 'active' });
      assert.ok(orgs.length >= 8);
      // Presidência da Estaca (displayOrder: 1) deve vir antes do Sumo Conselho (displayOrder: 2)
      assert.equal(orgs[0].name, 'Presidência da Estaca');
      assert.equal(orgs[1].name, 'Sumo Conselho');
      assert.equal(orgs[2].name, 'Sociedade de Socorro da Estaca');

      // Cria uma organização sem displayOrder e outra com displayOrder prioritário (0)
      const orgSemOrdem = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Z - Comissão Sem Ordem',
      });
      const orgComOrdem = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'A - Comissão Prioritária',
        displayOrder: 0,
      });

      const updatedList = listStakeOrganizations(CONTAGEM_STAKE_ID, { status: 'active' });
      assert.equal(updatedList[0].id, orgComOrdem.id);
      assert.equal(updatedList[updatedList.length - 1].id, orgSemOrdem.id);
    });
  });

  // 2. Criar chamado utilizando membro existente & 3. Impedir referência a membro inexistente
  describe('2 e 3. Stake Callings (Chamados da Estaca)', () => {
    it('deve criar chamado na Estaca referenciando membro existente sem duplicar ou alterar o membro', () => {
      const allMembers = (db as any).data.members as Member[];
      const candidateMember = allMembers.find(m => m.unitId === 'u1')!;
      assert.ok(candidateMember, 'Deveria existir membro na Ala Barreiro');

      const originalMemberSnapshot = JSON.stringify(candidateMember);

      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_rapazes',
        memberId: candidateMember.id,
        title: 'Presidente dos Rapazes da Estaca',
        notes: 'Aprovado pelo Sumo Conselho',
      });

      assert.ok(calling.id.startsWith('sc_'));
      assert.equal(calling.stakeId, CONTAGEM_STAKE_ID);
      assert.equal(calling.organizationId, 'so_rapazes');
      assert.equal(calling.memberId, candidateMember.id);
      assert.equal(calling.title, 'Presidente dos Rapazes da Estaca');
      assert.equal(calling.status, 'active');
      assert.equal(calling.notes, 'Aprovado pelo Sumo Conselho');

      // O SUMO NÃO altera o cadastro do membro
      const memberAfter = db.getMember(candidateMember.id);
      assert.equal(JSON.stringify(memberAfter), originalMemberSnapshot);

      // Quantidade total de membros no banco NÃO pode ser alterada
      assert.equal((db as any).data.members.length, allMembers.length);
    });

    it('deve impedir criação de chamado com referência a membro inexistente', () => {
      assert.throws(
        () =>
          createStakeCalling(CONTAGEM_STAKE_ID, {
            organizationId: 'so_rapazes',
            memberId: 'membro_inexistente_999',
            title: 'Secretário',
          }),
        /Membro não encontrado no cadastro/
      );
    });

    it('deve impedir criação de chamado referenciando membro de outra Estaca', () => {
      // Cria uma outra estaca e uma unidade externa
      const otherStake: Stake = {
        id: 'stake_bh_leste',
        name: 'Estaca Belo Horizonte Leste',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveStake(otherStake);

      const foreignUnit: Unit = {
        id: 'unit_leste_1',
        name: 'Ala Saudade',
        active: true,
        stakeId: otherStake.id,
      };
      db.saveUnit(foreignUnit);

      const foreignMember: Member = {
        id: 'mem_foreign_1',
        unitId: foreignUnit.id,
        fullName: 'Carlos Estrangeiro',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveMember(foreignMember);

      // Tentar associar o membro da Estaca Leste a um chamado da Estaca Contagem deve falhar
      assert.throws(
        () =>
          createStakeCalling(CONTAGEM_STAKE_ID, {
            organizationId: 'so_sumo_conselho',
            memberId: foreignMember.id,
            title: 'Membro do Sumo Conselho',
          }),
        /O membro selecionado não pertence a uma unidade desta Estaca/
      );
    });

    it('deve impedir criação de chamado em organização inexistente ou pertencente a outra Estaca', () => {
      const member = ((db as any).data.members as Member[])[0];

      assert.throws(
        () =>
          createStakeCalling(CONTAGEM_STAKE_ID, {
            organizationId: 'so_fantasma_999',
            memberId: member.id,
            title: 'Líder',
          }),
        /Organização não encontrada no escopo da Estaca/
      );
    });

    it('deve permitir atualizar título ou anotações de um chamado ativo', () => {
      const member = ((db as any).data.members as Member[])[0];
      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_primaria',
        memberId: member.id,
        title: '1ª Conselheira',
      });

      const updated = updateStakeCalling(CONTAGEM_STAKE_ID, calling.id, {
        title: 'Presidente da Primária da Estaca',
        notes: 'Apoiada em conferência',
      });

      assert.equal(updated.title, 'Presidente da Primária da Estaca');
      assert.equal(updated.notes, 'Apoiada em conferência');
    });

    it('deve armazenar sustainedAt diferenciando da data técnica createdAt', () => {
      const member = ((db as any).data.members as Member[])[1];
      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_sociedade_socorro',
        memberId: member.id,
        title: 'Conselheira da Sociedade de Socorro da Estaca',
        sustainedAt: '2026-08-15',
      });

      assert.equal(calling.sustainedAt, '2026-08-15');
      assert.ok(calling.createdAt);
      assert.notEqual(calling.sustainedAt, calling.createdAt);
    });

    it('deve impedir criação de chamado duplicado ativo para o mesmo membro na mesma organização e cargo', () => {
      const member = ((db as any).data.members as Member[])[2];
      createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_rapazes',
        memberId: member.id,
        title: 'Presidente dos Rapazes',
      });

      // Tentar criar exatamente o mesmo chamado ativo para o mesmo membro deve falhar
      assert.throws(
        () =>
          createStakeCalling(CONTAGEM_STAKE_ID, {
            organizationId: 'so_rapazes',
            memberId: member.id,
            title: 'Presidente dos Rapazes',
          }),
        /já possui o chamado ativo de "Presidente dos Rapazes" nesta organização/
      );
    });

    it('deve permitir novo chamado ativo para o mesmo membro após desobrigação do chamado anterior (histórico)', () => {
      const member = ((db as any).data.members as Member[])[3];
      // 2025: Presidente Rapazes
      const calling2025 = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_rapazes',
        memberId: member.id,
        title: 'Presidente dos Rapazes Especial',
        sustainedAt: '2025-01-10',
      });

      // Desobriga em 2025
      releaseStakeCalling(CONTAGEM_STAKE_ID, calling2025.id, {
        releasedAt: '2025-12-31T23:59:59.000Z',
      });

      // 2026: Novo chamado ativo no mesmo cargo - permitido com sucesso
      const calling2026 = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_rapazes',
        memberId: member.id,
        title: 'Presidente dos Rapazes Especial',
        sustainedAt: '2026-01-15',
      });

      assert.ok(calling2026.id);
      assert.equal(calling2026.status, 'active');
      assert.notEqual(calling2026.id, calling2025.id);

      // Ambos constam no histórico do membro
      const history = getMemberCallingHistory(CONTAGEM_STAKE_ID, member.id);
      assert.equal(history.filter(h => h.calling.title === 'Presidente dos Rapazes Especial').length, 2);
    });
  });

  // 4. Encerrar chamado mantendo histórico
  describe('4. Encerramento de Chamado e Histórico', () => {
    it('deve desobrigar chamado registrando data de encerramento sem excluir registro', () => {
      const member = ((db as any).data.members as Member[])[0];
      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_sociedade_socorro',
        memberId: member.id,
        title: 'Secretária da Sociedade de Socorro da Estaca',
      });

      const releaseDate = '2026-09-20T10:00:00.000Z';
      const released = releaseStakeCalling(CONTAGEM_STAKE_ID, calling.id, {
        releasedAt: releaseDate,
        notes: 'Desobrigada com voto de louvor.',
      });

      assert.equal(released.status, 'released');
      assert.equal(released.releasedAt, releaseDate);
      assert.match(released.notes || '', /Desobrigada com voto de louvor/);

      // Chamado continua no banco
      const stored = getStakeCalling(CONTAGEM_STAKE_ID, calling.id);
      assert.ok(stored);
      assert.equal(stored?.status, 'released');
      assert.equal(stored?.releasedAt, releaseDate);

      // Não consta na lista de chamados ativos
      const activeList = listStakeCallings(CONTAGEM_STAKE_ID, { status: 'active' });
      assert.ok(!activeList.some(item => item.calling.id === calling.id));

      // Consta na lista com status 'all' e no histórico nominal do membro
      const history = getMemberCallingHistory(CONTAGEM_STAKE_ID, member.id);
      assert.ok(history.some(item => item.calling.id === calling.id && item.calling.status === 'released'));
    });

    it('deve preservar sustainedAt ao desobrigar o chamado mantendo o registro histórico intacto', () => {
      const member = ((db as any).data.members as Member[])[0];
      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: 'so_mocas',
        memberId: member.id,
        title: 'Secretária das Moças da Estaca',
        sustainedAt: '2026-02-01',
      });

      const released = releaseStakeCalling(CONTAGEM_STAKE_ID, calling.id, {
        releasedAt: '2026-09-22T00:00:00.000Z',
      });

      assert.equal(released.sustainedAt, '2026-02-01');
      assert.equal(released.releasedAt, '2026-09-22T00:00:00.000Z');
      assert.equal(released.status, 'released');
    });
  });

  // 5. Criar designação administrativa
  describe('5. Stake Assignments (Designações Administrativas)', () => {
    it('deve criar uma designação administrativa com unidade relacionada e membro existente', () => {
      const member = ((db as any).data.members as Member[])[0];

      const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: member.id,
        title: 'Membro do Sumo Conselho Responsável pela Ala Barreiro',
        responsibilityType: 'acompanhamento_unidade',
        relatedUnitIds: ['u1'],
        relatedOrganizationId: 'so_sumo_conselho',
        notes: 'Visita mensal e apoio à liderança da ala',
      });

      assert.ok(assignment.id.startsWith('sa_'));
      assert.equal(assignment.stakeId, CONTAGEM_STAKE_ID);
      assert.equal(assignment.memberId, member.id);
      assert.equal(assignment.title, 'Membro do Sumo Conselho Responsável pela Ala Barreiro');
      assert.equal(assignment.status, 'active');
      assert.deepEqual(assignment.relatedUnitIds, ['u1']);
      assert.equal(assignment.relatedOrganizationId, 'so_sumo_conselho');

      const details = listStakeAssignments(CONTAGEM_STAKE_ID, { status: 'active' });
      const found = details.find(d => d.assignment.id === assignment.id);
      assert.ok(found);
      assert.equal(found?.relatedUnits[0]?.id, 'u1');
      assert.equal(found?.relatedOrganization?.id, 'so_sumo_conselho');
    });

    it('deve impedir criação de designação vinculando unidade de outra Estaca', () => {
      const member = ((db as any).data.members as Member[])[0];

      // Cria unidade externa em outra estaca
      db.saveStake({ id: 'stake_ext', name: 'Estaca Externa', status: 'active', createdAt: '', updatedAt: '' });
      db.saveUnit({ id: 'u_ext', name: 'Ala Externa', active: true, stakeId: 'stake_ext' });

      assert.throws(
        () =>
          createStakeAssignment(CONTAGEM_STAKE_ID, {
            memberId: member.id,
            title: 'Designação Inválida',
            relatedUnitIds: ['u_ext'],
          }),
        /não pertence a esta Estaca/
      );
    });

    it('deve concluir uma designação mantendo histórico administrativo', () => {
      const member = ((db as any).data.members as Member[])[0];

      const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: member.id,
        title: 'Responsável pelo Relatório Trimestral',
        responsibilityType: 'relatorio_trimestral',
      });

      const completed = completeStakeAssignment(CONTAGEM_STAKE_ID, assignment.id, {
        endDate: '2026-09-22',
        notes: 'Concluído com entrega ao conselho.',
      });

      assert.equal(completed.status, 'completed');
      assert.equal(completed.endDate, '2026-09-22');

      const stored = getStakeAssignment(CONTAGEM_STAKE_ID, assignment.id);
      assert.equal(stored?.status, 'completed');
    });
  });

  // 6. Garantir isolamento por stakeId
  describe('6. Isolamento Estrito por stakeId', () => {
    it('não deve vazar organizações, chamados ou designações entre Estacas distintas', () => {
      const otherStake: Stake = {
        id: 'stake_betim',
        name: 'Estaca Betim Brasil',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveStake(otherStake);

      const unitBetim: Unit = {
        id: 'u_betim_1',
        name: 'Ala Betim',
        active: true,
        stakeId: otherStake.id,
      };
      db.saveUnit(unitBetim);

      const memberBetim: Member = {
        id: 'm_betim_1',
        unitId: unitBetim.id,
        fullName: 'Pedro Betim',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveMember(memberBetim);

      // Cria organização na Estaca Betim
      const orgBetim = createStakeOrganization(otherStake.id, {
        name: 'Primária da Estaca Betim',
        type: 'primaria',
      });

      // Cria chamado na Estaca Betim
      const callingBetim = createStakeCalling(otherStake.id, {
        organizationId: orgBetim.id,
        memberId: memberBetim.id,
        title: 'Presidente da Primária de Betim',
      });

      // Cria designação na Estaca Betim
      const assignmentBetim = createStakeAssignment(otherStake.id, {
        memberId: memberBetim.id,
        title: 'Auditor de Finanças Betim',
        relatedUnitIds: [unitBetim.id],
      });

      // 1. Organizações de Contagem NÃO contém a de Betim
      const orgsContagem = listStakeOrganizations(CONTAGEM_STAKE_ID, { status: 'all' });
      assert.ok(!orgsContagem.some(o => o.id === orgBetim.id));

      // 2. Chamados de Contagem NÃO contém o de Betim
      const callingsContagem = listStakeCallings(CONTAGEM_STAKE_ID, { status: 'all' });
      assert.ok(!callingsContagem.some(c => c.calling.id === callingBetim.id));

      // 3. Designações de Contagem NÃO contém a de Betim
      const assignmentsContagem = listStakeAssignments(CONTAGEM_STAKE_ID, { status: 'all' });
      assert.ok(!assignmentsContagem.some(a => a.assignment.id === assignmentBetim.id));

      // 4. Tentativa de acessar entidade de Betim usando stakeId de Contagem deve retornar undefined ou falhar
      assert.equal(getStakeOrganization(CONTAGEM_STAKE_ID, orgBetim.id), undefined);
      assert.equal(getStakeCalling(CONTAGEM_STAKE_ID, callingBetim.id), undefined);
      assert.equal(getStakeAssignment(CONTAGEM_STAKE_ID, assignmentBetim.id), undefined);
    });
  });

  // Reuniões do Sumo Conselho (StakeCouncilMeeting)
  describe('Reuniões do Sumo Conselho (Stake Council Meetings)', () => {
    it('deve agendar, atualizar, concluir e cancelar reuniões do Sumo Conselho', () => {
      const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-10-15',
        agendaTopics: ['Aprovação de chamados', 'Análise de frequência trimestral'],
        notes: 'Pauta preliminar',
      });

      assert.ok(meeting.id.startsWith('scm_'));
      assert.equal(meeting.status, 'scheduled');
      assert.equal(meeting.date, '2026-10-15');
      assert.deepEqual(meeting.agendaTopics, ['Aprovação de chamados', 'Análise de frequência trimestral']);

      // Atualiza reunião
      const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
        notes: 'Pauta atualizada com designações de bem-estar',
      });
      assert.equal(updated.notes, 'Pauta atualizada com designações de bem-estar');

      // Conclui reunião
      const completed = completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
        notes: 'Reunião realizada com quórum total.',
      });
      assert.equal(completed.status, 'completed');
      assert.match(completed.notes || '', /Reunião realizada com quórum total/);

      // Cancela reunião agendada
      const meeting2 = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-11-20',
      });
      const canceled = cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting2.id, {
        notes: 'Transferida devido a treinamento de liderança.',
      });
      assert.equal(canceled.status, 'canceled');
    });

    it('deve rejeitar formato de data inválido', () => {
      assert.throws(
        () => createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '15/10/2026' }),
        /formato AAAA-MM-DD/
      );
    });

    it('deve registrar membros presentes (attendeeMemberIds) na reunião do Sumo Conselho e suportar atas futuras', () => {
      const members = ((db as any).data.members as Member[]).slice(0, 3);
      const attendeeIds = members.map(m => m.id);

      const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-10-20',
        attendeeMemberIds: attendeeIds,
        agendaTopics: ['Deliberação de chamada', 'Revisão de metas'],
      });

      assert.deepEqual(meeting.attendeeMemberIds, attendeeIds);

      // Atualiza lista de presentes
      const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
        attendeeMemberIds: [attendeeIds[0], attendeeIds[1]],
      });
      assert.deepEqual(updated.attendeeMemberIds, [attendeeIds[0], attendeeIds[1]]);
    });

    it('deve manter total compatibilidade com reuniões antigas sem o campo attendeeMemberIds', () => {
      const legacyMeeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-08-10',
        notes: 'Reunião prévia sem lista de presentes',
      });

      assert.equal(legacyMeeting.attendeeMemberIds, undefined);

      const completed = completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, legacyMeeting.id);
      assert.equal(completed.status, 'completed');
      assert.equal(completed.attendeeMemberIds, undefined);
    });
  });

  // 7. Confirmar que nenhum dado de frequência foi alterado
  describe('7. Confirmação de Integridade de Frequência e Preservação de Dados', () => {
    it('nenhuma operação do módulo SUMO altera sessões ou registros de frequência das unidades', () => {
      const dataBefore = (db as any).data;
      const sessionsCountBefore = dataBefore.sessions.length;
      const recordsCountBefore = dataBefore.records.length;
      const serializedSessionsBefore = JSON.stringify(dataBefore.sessions);
      const serializedRecordsBefore = JSON.stringify(dataBefore.records);

      const member = dataBefore.members[0];

      // Executa múltiplas operações administrativas do SUMO
      const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Departamento de Música da Estaca',
        type: 'outro',
      });
      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: org.id,
        memberId: member.id,
        title: 'Diretora de Música da Estaca',
      });
      releaseStakeCalling(CONTAGEM_STAKE_ID, calling.id, { notes: 'Serviço prestado' });

      const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: member.id,
        title: 'Coordenação de Festival Cultural',
        relatedUnitIds: ['u1', 'u2'],
      });
      completeStakeAssignment(CONTAGEM_STAKE_ID, assignment.id);

      createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-12-01' });

      const dataAfter = (db as any).data;
      assert.equal(dataAfter.sessions.length, sessionsCountBefore);
      assert.equal(dataAfter.records.length, recordsCountBefore);
      assert.equal(JSON.stringify(dataAfter.sessions), serializedSessionsBefore);
      assert.equal(JSON.stringify(dataAfter.records), serializedRecordsBefore);
    });

    it('nenhuma operação do módulo SUMO altera Member, Unit ou UnitGroup', () => {
      const dataBefore = (db as any).data;
      const serializedMembersBefore = JSON.stringify(dataBefore.members);
      const serializedUnitsBefore = JSON.stringify(dataBefore.units);
      const serializedGroupsBefore = JSON.stringify(dataBefore.groups);

      const candidateMember = dataBefore.members[0];

      // Operações com novos campos
      const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
        name: 'Comissão Especial de Jovens',
        displayOrder: 12,
      });

      const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
        organizationId: org.id,
        memberId: candidateMember.id,
        title: 'Coordenador Geral de Jovens',
        sustainedAt: '2026-09-01',
      });

      releaseStakeCalling(CONTAGEM_STAKE_ID, calling.id, {
        releasedAt: '2026-09-22T00:00:00.000Z',
      });

      createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-11-01',
        attendeeMemberIds: [candidateMember.id],
      });

      const dataAfter = (db as any).data;
      assert.equal(JSON.stringify(dataAfter.members), serializedMembersBefore);
      assert.equal(JSON.stringify(dataAfter.units), serializedUnitsBefore);
      assert.equal(JSON.stringify(dataAfter.groups), serializedGroupsBefore);
    });
  });
});

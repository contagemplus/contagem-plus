import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getStakeSumoHomeOverview,
  formatRelativeDays,
  getCouncilMeetingStatusLabel,
  buildCouncilMeetingInviteMessage,
  type StakeSumoSmartNextMeeting,
} from '../stake-sumo-home';
import { createStakeCalling } from '../stake-callings';
import { createStakeAssignment } from '../stake-assignments';
import { createStakeCouncilMeeting } from '../stake-council';
import { Stake } from '../../types';

describe('SUMO - Painel Executivo Oficial da Liderança (getStakeSumoHomeOverview)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. carregamento da Home sem dados: retorna estrutura segura sem quebras ou campos nulos inesperados', () => {
    const emptyStakeId = 'estaca_vazia_sumo_teste';
    const emptyStake: Stake = {
      id: emptyStakeId,
      name: 'Estaca Vazia de Teste',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveStake(emptyStake);

    const overview = getStakeSumoHomeOverview(emptyStakeId);

    // Identificação
    assert.equal(overview.stake.id, emptyStakeId);
    assert.equal(overview.stake.name, 'Estaca Vazia de Teste');

    // Métricas zeradas
    assert.equal(overview.metrics.activeCallingsCount, 0);
    assert.equal(overview.metrics.activeAssignmentsCount, 0);
    assert.equal(overview.metrics.activeOrganizationsCount, 0);
    assert.equal(overview.metrics.nextMeetingInfo, undefined);

    // Cards de navegação (6 presentes - reuniões consolidada no card principal)
    assert.equal(overview.navigationCards.length, 6);
    const liderancaCard = overview.navigationCards.find(c => c.id === 'lideranca');
    assert.ok(liderancaCard);
    assert.equal(liderancaCard.available, true);
    assert.equal(liderancaCard.statusBadge, 'Acessar');

    // Card de reuniões não compete mais na lista inferior
    const reunioesCard = overview.navigationCards.find(c => c.id === 'reunioes');
    assert.equal(reunioesCard, undefined);

    const guiaCard = overview.navigationCards[1];
    assert.ok(guiaCard);
    assert.equal(guiaCard.id, 'guia');
    assert.equal(guiaCard.title, 'Guia de Atuação');
    assert.equal(guiaCard.href, '/estaca/sumo/guia-atuacao');
    assert.equal(guiaCard.available, true);
    assert.equal(guiaCard.statusBadge, 'Acessar');

    const mordomiasCard = overview.navigationCards[2];
    assert.ok(mordomiasCard);
    assert.equal(mordomiasCard.id, 'mordomias');
    assert.equal(mordomiasCard.title, 'Mordomia e Designações');
    assert.equal(mordomiasCard.href, '/estaca/sumo/mordomias');
    assert.equal(mordomiasCard.available, true);
    assert.equal(mordomiasCard.statusBadge, 'Acessar');

    const escalasCard = overview.navigationCards.find(c => c.id === 'escalas');
    assert.ok(escalasCard);
    assert.equal(escalasCard.title, 'Oradores de 4° domingo');
    assert.equal(escalasCard.available, true);
    assert.equal(escalasCard.statusBadge, 'Acessar');

    const conferenciasCard = overview.navigationCards.find(c => c.id === 'conferencias');
    assert.ok(conferenciasCard);
    assert.equal(conferenciasCard.title, 'Conferências da Estaca');
    assert.equal(conferenciasCard.available, true);
    assert.equal(conferenciasCard.statusBadge, 'Acessar');

    const confUnidadesCard = overview.navigationCards.find(c => c.id === 'conferencias-unidades');
    assert.ok(confUnidadesCard);
    assert.equal(confUnidadesCard.title, 'Conferências das Unidades');
    assert.equal(confUnidadesCard.available, true);
    assert.equal(confUnidadesCard.statusBadge, 'Acessar');

    // Card de recursos foi removido
    const recursosCard = overview.navigationCards.find(c => c.id === 'recursos');
    assert.equal(recursosCard, undefined);

    // Smart cards nulos quando não há dados (não exibe cards vazios)
    assert.equal(overview.smartCards.nextMeeting, null);
    assert.equal(overview.smartCards.myAssignments, null);
    assert.equal(overview.smartCards.fourthSundaySchedule, null);
    assert.equal(overview.smartCards.upcomingConference, null);
  });

  it('2. carregamento com dados: calcula métricas e próximos eventos da Estaca com precisão', () => {
    const member = db.getMembers('u1')[0];
    const org = db.getStakeOrganizations(CONTAGEM_STAKE_ID)[0];

    // Criar chamado
    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      organizationId: org.id,
      title: 'Secretário Executivo da Estaca',
    });

    // Criar designação
    createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      title: 'Acompanhamento da Ala Barreiro',
      responsibilityType: 'unidade',
      relatedUnitIds: ['u1'],
      startDate: '2026-09-01',
    });

    // Criar reunião futura do Sumo Conselho
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-15',
      agendaTopics: ['Planejamento da Conferência de Estaca', 'Relatório das Moças'],
      notes: 'Trazer atas da visita pastoral.',
    });

    const overview = getStakeSumoHomeOverview(CONTAGEM_STAKE_ID, {
      referenceDateIso: '2026-10-01',
      currentMemberId: member.id,
    });

    assert.equal(overview.stake.id, CONTAGEM_STAKE_ID);
    assert.equal(overview.metrics.activeCallingsCount, 1);
    assert.equal(overview.metrics.activeAssignmentsCount, 1);
    assert.ok(overview.metrics.activeOrganizationsCount > 0);

    // Próxima reunião identificada
    assert.ok(overview.metrics.nextMeetingInfo);
    assert.equal(overview.metrics.nextMeetingInfo.date, '2026-10-15');
    assert.equal(overview.metrics.nextMeetingInfo.displayDate, '15/10/2026');
    assert.equal(overview.metrics.nextMeetingInfo.statusLabel, 'Agendada');

    // Smart card de próxima reunião
    assert.ok(overview.smartCards.nextMeeting);
    assert.equal(overview.smartCards.nextMeeting.date, '2026-10-15');
    assert.equal(overview.smartCards.nextMeeting.relativeDays, 'Em 14 dias');
    assert.equal(overview.smartCards.nextMeeting.agendaTopics.length, 2);
    assert.equal(overview.smartCards.nextMeeting.agendaTopics[0], 'Planejamento da Conferência de Estaca');

    // Smart card de Minhas Mordomias
    assert.ok(overview.smartCards.myAssignments);
    assert.equal(overview.smartCards.myAssignments.memberId, member.id);
    assert.equal(overview.smartCards.myAssignments.assignments.length, 1);
    assert.equal(overview.smartCards.myAssignments.assignments[0].title, 'Acompanhamento da Ala Barreiro');
    assert.ok(overview.smartCards.myAssignments.assignments[0].relatedUnitNames.includes('Ala Barreiro'));
  });

  it('3. isolamento por stakeId: bloqueia acesso de estaca inexistente e não vaza reuniões de outra estaca', () => {
    // 1. Estaca inexistente lança erro
    assert.throws(() => {
      getStakeSumoHomeOverview('estaca_inexistente_xyz');
    }, /Estaca ativa não encontrada/);

    // 2. Criação de outra Estaca
    const otherStakeId = 'estaca_bh_leste';
    const otherStake: Stake = {
      id: otherStakeId,
      name: 'Estaca Belo Horizonte Leste',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveStake(otherStake);

    // Reunião cadastrada exclusivamente na Estaca Contagem
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-20',
      agendaTopics: ['Reunião Exclusiva de Contagem'],
    });

    const otherOverview = getStakeSumoHomeOverview(otherStakeId);

    // Estaca BH Leste não deve enxergar reunião da Estaca Contagem
    assert.equal(otherOverview.metrics.nextMeetingInfo, undefined);
    assert.equal(otherOverview.smartCards.nextMeeting, null);
    assert.equal(otherOverview.metrics.activeCallingsCount, 0);
  });

  it('4. próxima reunião correta: seleciona a reunião agendada mais próxima no futuro', () => {
    // Criar reunião já passada
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-09-01',
      status: 'completed',
    });

    // Criar reunião futura distante
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-11-20',
      status: 'scheduled',
      agendaTopics: ['Reunião de Novembro'],
    });

    // Criar reunião futura mais próxima
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-05',
      status: 'scheduled',
      agendaTopics: ['Reunião de Outubro'],
    });

    const overview = getStakeSumoHomeOverview(CONTAGEM_STAKE_ID, {
      referenceDateIso: '2026-09-22',
    });

    assert.ok(overview.metrics.nextMeetingInfo);
    assert.equal(overview.metrics.nextMeetingInfo.date, '2026-10-05');
    assert.equal(overview.metrics.nextMeetingInfo.displayDate, '05/10/2026');
    assert.equal(overview.smartCards.nextMeeting?.agendaTopics[0], 'Reunião de Outubro');
    assert.equal(overview.smartCards.nextMeeting?.relativeDays, 'Em 13 dias');
  });

  it('5. cards condicionais: não exibe cards de mordomia ou conferência quando não há dados', () => {
    // Membro sem designações
    const member = db.getMembers('u1')[0];

    const overview = getStakeSumoHomeOverview(CONTAGEM_STAKE_ID, {
      currentMemberId: member.id,
    });

    // Como o membro não possui designações ativas, myAssignments deve ser null (não mostra card vazio)
    assert.equal(overview.smartCards.myAssignments, null);
    // Escala e conferência permanecem nulos
    assert.equal(overview.smartCards.fourthSundaySchedule, null);
    assert.equal(overview.smartCards.upcomingConference, null);
  });

  it('6. frequência e membros permanecem intactos: chamadas da home do SUMO não alteram registros nem unidades', () => {
    const membersBefore = JSON.stringify(db.getMembers('u1'));
    const sessionsBefore = JSON.stringify(db.getAllSessions());
    const recordsBefore = JSON.stringify(db.getRecordsForSession('s1'));
    const unitsBefore = JSON.stringify(db.getUnits());
    const groupsBefore = JSON.stringify(db.getGroupsForUnit('u1'));

    // Executa sucessivas chamadas da home do SUMO
    getStakeSumoHomeOverview(CONTAGEM_STAKE_ID);
    getStakeSumoHomeOverview(CONTAGEM_STAKE_ID, { currentMemberId: 'm1' });
    getStakeSumoHomeOverview(CONTAGEM_STAKE_ID, { referenceDateIso: '2026-12-01' });

    const membersAfter = JSON.stringify(db.getMembers('u1'));
    const sessionsAfter = JSON.stringify(db.getAllSessions());
    const recordsAfter = JSON.stringify(db.getRecordsForSession('s1'));
    const unitsAfter = JSON.stringify(db.getUnits());
    const groupsAfter = JSON.stringify(db.getGroupsForUnit('u1'));

    assert.equal(membersBefore, membersAfter, 'Membros devem permanecer estritamente intactos');
    assert.equal(sessionsBefore, sessionsAfter, 'Sessões de frequência devem permanecer intactas');
    assert.equal(recordsBefore, recordsAfter, 'Registros nominais de presença devem permanecer intactos');
    assert.equal(unitsBefore, unitsAfter, 'Unidades devem permanecer inalteradas');
    assert.equal(groupsBefore, groupsAfter, 'Grupos vinculados devem permanecer inalterados');
  });

  it('7. formatação auxiliar: formatRelativeDays e getCouncilMeetingStatusLabel', () => {
    assert.equal(formatRelativeDays('2026-09-22', '2026-09-22'), 'Hoje');
    assert.equal(formatRelativeDays('2026-09-23', '2026-09-22'), 'Amanhã');
    assert.equal(formatRelativeDays('2026-09-21', '2026-09-22'), 'Ontem');
    assert.equal(formatRelativeDays('2026-09-27', '2026-09-22'), 'Em 5 dias');

    assert.equal(getCouncilMeetingStatusLabel('scheduled'), 'Agendada');
    assert.equal(getCouncilMeetingStatusLabel('completed'), 'Realizada');
    assert.equal(getCouncilMeetingStatusLabel('canceled'), 'Cancelada');
  });

  it('8. buildCouncilMeetingInviteMessage: saudações dinâmicas conforme a hora e formatação para WhatsApp', () => {
    const mockMeeting: StakeSumoSmartNextMeeting = {
      id: 'm-teste',
      date: '2026-09-27',
      displayDate: '27 de Setembro de 2026',
      relativeDays: 'Amanhã',
      status: 'scheduled',
      statusLabel: 'Agendada',
      time: '06:30',
      format: 'online',
      onlineUrl: 'https://zoom.us/j/123456789',
      agendaTopics: ['Membros Participantes', 'X'],
    };

    // Manhã (00:00 - 11:59)
    const morningMsg = buildCouncilMeetingInviteMessage(mockMeeting, 8);
    assert.ok(morningMsg.startsWith('Bom dia amigos, segue abaixo as informações da nossa reunião de amanhã!'));

    // Tarde (12:00 - 17:59)
    const afternoonMsg = buildCouncilMeetingInviteMessage(mockMeeting, 15);
    assert.ok(afternoonMsg.startsWith('Boa tarde amigos, segue abaixo as informações da nossa reunião de amanhã!'));

    // Noite (18:00 - 23:59)
    const nightMsg = buildCouncilMeetingInviteMessage(mockMeeting, 20);
    assert.ok(nightMsg.startsWith('Boa noite amigos, segue abaixo as informações da nossa reunião de amanhã!'));

    // Cabeçalho da reunião com data DD/MM/AAAA e horário
    assert.ok(nightMsg.includes('REUNIÃO DO SUMO CONSELHO'));
    assert.ok(nightMsg.includes('Dia: 27/09/2026'));
    assert.ok(nightMsg.includes('Horário: 06:30'));

    // Link e instrução de ingresso no Zoom
    assert.ok(nightMsg.includes('Link para o Zoom:\nhttps://zoom.us/j/123456789'));
    assert.ok(nightMsg.includes('Ao entrar no link clique no botão "Ingressar"'));

    // Assuntos numerados dinamicamente
    assert.ok(nightMsg.includes('Assunto da Reunião:\n\n1. Membros Participantes\n2. X'));

    // Encerramento
    assert.ok(nightMsg.endsWith('Aguardamos a presença de todos!'));
  });

  it('9. buildCouncilMeetingInviteMessage: reunião presencial substitui link do Zoom por Local da reunião', () => {
    const mockPresencial: StakeSumoSmartNextMeeting = {
      id: 'm-presencial',
      date: '2026-09-27',
      displayDate: '27 de Setembro de 2026',
      relativeDays: 'Amanhã',
      status: 'scheduled',
      statusLabel: 'Agendada',
      time: '07:00',
      format: 'in_person',
      location: 'Capela Sede da Estaca - Sala do Sumo Conselho',
      agendaTopics: ['Apoios de Desobrigações'],
    };

    const msg = buildCouncilMeetingInviteMessage(mockPresencial, 10);
    assert.ok(!msg.includes('Link para o Zoom'));
    assert.ok(!msg.includes('Ingressar'));
    assert.ok(msg.includes('Local da reunião:\nCapela Sede da Estaca - Sala do Sumo Conselho'));
    assert.ok(msg.includes('Assunto da Reunião:\n\n1. Apoios de Desobrigações'));
  });

  it('10. buildCouncilMeetingInviteMessage: adapta saudação para Hoje/futuro e não rotula Google Meet como Zoom', () => {
    const mockHojeMeet: StakeSumoSmartNextMeeting = {
      id: 'm-hoje-meet',
      date: '2026-09-27',
      displayDate: '27/09/2026',
      relativeDays: 'Hoje',
      status: 'scheduled',
      statusLabel: 'Agendada',
      time: '06:30',
      format: 'online',
      onlineUrl: 'https://meet.google.com/abc-defg-hij',
      agendaTopics: ['Alinhamento'],
    };

    const msgHoje = buildCouncilMeetingInviteMessage(mockHojeMeet, 6);
    assert.ok(msgHoje.startsWith('Bom dia amigos, segue abaixo as informações da nossa reunião de hoje!'));
    assert.ok(msgHoje.includes('Link da reunião:\nhttps://meet.google.com/abc-defg-hij'));
    assert.ok(!msgHoje.includes('Zoom'));

    const msgFuturo = buildCouncilMeetingInviteMessage(
      { ...mockHojeMeet, relativeDays: 'Em 5 dias' },
      14
    );
    assert.ok(msgFuturo.startsWith('Boa tarde amigos, segue abaixo as informações da nossa próxima reunião!'));
  });
});


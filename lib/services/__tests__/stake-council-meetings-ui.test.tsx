import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../storage';
import type { Stake } from '../../types';
import { CouncilMeetingList } from '@/components/stake/council/council-meeting-list';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import StakeCouncilMeetingsPage from '../../../app/(app)/estaca/sumo/reunioes/page';
import {
  cancelStakeCouncilMeeting,
  canEditCouncilSchedule,
  canManageCouncilMeetings,
  completeStakeCouncilMeeting,
  createStakeCouncilMeeting,
  DEFAULT_COUNCIL_REGULAR_SCHEDULE,
  getCouncilPotentialAttendees,
  getDayOfWeekName,
  getMemberCurrentCallingsForRelease,
  getStakeCouncilMeeting,
  getStakeCouncilMeetingOverview,
  getStakeCouncilRegularSchedule,
  saveStakeCouncilRegularSchedule,
  updateStakeCouncilMeeting,
} from '../stake-council';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { createStakeOrganization } from '../stake-organizations';
import { createStakeCalling } from '../stake-callings';
import { CouncilRegularScheduleCard } from '@/components/stake/council/council-regular-schedule-card';
import { CouncilNextMeetingCard } from '@/components/stake/council/council-next-meeting-card';
import { CouncilMeetingMinuteEditor } from '@/components/stake/council/council-meeting-minute-editor';
import { CouncilMeetingInteractiveMinute } from '@/components/stake/council/council-meeting-interactive-minute';
import { stakeNavigation } from '../../../components/layout/navigation-items';

const noop = () => {};

describe('SUMO - módulo Reuniões do Sumo Conselho', () => {
  beforeEach(() => db.resetDemoData());

  it('lista e classifica reuniões, selecionando corretamente a próxima reunião', () => {
    const past = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-09-01', time: '19:00' });
    const later = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-11-15', time: '18:00' });
    const next = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-04', time: '17:30', location: 'Centro da Estaca',
      agendaTopics: ['Chamados', 'Calendário'], attendeeMemberIds: ['m1', 'm2'],
    });
    const farther = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-12-06', time: '18:00', agendaTopics: ['Planejamento anual'],
    });
    completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, past.id);
    cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, later.id);

    const overview = getStakeCouncilMeetingOverview(CONTAGEM_STAKE_ID, { referenceDateIso: '2026-09-22' });
    assert.equal(overview.nextMeeting?.id, next.id);
    assert.deepEqual(overview.upcomingMeetings.map(meeting => meeting.id), [next.id, farther.id]);
    assert.deepEqual(overview.completedMeetings.map(meeting => meeting.id), [past.id]);
    assert.deepEqual(overview.canceledMeetings.map(meeting => meeting.id), [later.id]);

    const html = renderToStaticMarkup(
      <CouncilMeetingList
        title="Próximas"
        meetings={overview.upcomingMeetings}
        emptyTitle="Nenhuma reunião agendada"
        emptyDescription="Sem agenda"
        operational
        onEdit={noop}
        onComplete={noop}
        onCancel={noop}
      />
    );
    assert.match(html, /04\/10\/2026/);
    assert.match(html, /17:30/);
    assert.match(html, /2 assuntos/);
    assert.match(html, /2 participantes/);
    assert.match(html, /Centro da Estaca/);
  });

  it('cria e edita data, horário, local, link, tópicos e notas sem trocar o ID', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-10', time: '18:00', location: 'Sala do Sumo',
      onlineUrl: 'https://example.org/reuniao', agendaTopics: ['Primeiro tópico'], notes: 'Preparação',
    });
    const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
      date: '2026-10-11', time: '19:30', location: 'Centro da Estaca', onlineUrl: '',
      agendaTopics: ['Primeiro tópico', 'Segundo tópico'], notes: 'Pauta revisada',
    });
    assert.equal(updated.id, meeting.id);
    assert.equal(updated.date, '2026-10-11');
    assert.equal(updated.time, '19:30');
    assert.equal(updated.location, 'Centro da Estaca');
    assert.equal(updated.onlineUrl, undefined);
    assert.deepEqual(updated.agendaTopics, ['Primeiro tópico', 'Segundo tópico']);
    assert.equal(updated.notes, 'Pauta revisada');
    assert.throws(
      () => createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-10-12', time: '25:00' }),
      /formato HH:MM/
    );
  });

  it('concluir e cancelar preserva pauta, notas e participantes', () => {
    const completeCandidate = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-20', agendaTopics: ['Apoio às unidades'], notes: 'Nota original', attendeeMemberIds: ['m1'],
    });
    const canceledCandidate = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-27', agendaTopics: ['Calendário'], notes: 'Nota de cancelamento', attendeeMemberIds: ['m2'],
    });
    const completed = completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, completeCandidate.id);
    const canceled = cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, canceledCandidate.id);
    assert.equal(completed.status, 'completed');
    assert.deepEqual(completed.agendaTopics, ['Apoio às unidades']);
    assert.deepEqual(completed.attendeeMemberIds, ['m1']);
    assert.equal(completed.notes, 'Nota original');
    assert.equal(canceled.status, 'canceled');
    assert.deepEqual(canceled.agendaTopics, ['Calendário']);
    assert.deepEqual(canceled.attendeeMemberIds, ['m2']);
    assert.equal(canceled.notes, 'Nota de cancelamento');
  });

  it('isola reuniões por stakeId e bloqueia alteração de outra Estaca', () => {
    const otherStake: Stake = {
      id: 'stake_outra', name: 'Outra Estaca', status: 'active', createdAt: '', updatedAt: '',
    };
    db.saveStake(otherStake);
    const foreign = createStakeCouncilMeeting(otherStake.id, { date: '2026-12-01' });
    assert.equal(getStakeCouncilMeeting(CONTAGEM_STAKE_ID, foreign.id), undefined);
    assert.equal(getStakeCouncilMeetingOverview(CONTAGEM_STAKE_ID).upcomingMeetings.some(item => item.id === foreign.id), false);
    assert.throws(
      () => updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, foreign.id, { notes: 'Acesso indevido' }),
      /escopo da Estaca/
    );
    assert.throws(
      () => completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, foreign.id),
      /escopo da Estaca/
    );
    assert.throws(
      () => cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, foreign.id),
      /escopo da Estaca/
    );
  });

  it('carrega a rota oficial no escopo da Estaca e mantém estado vazio amigável', () => {
    const scope = { stake: db.getStake(CONTAGEM_STAKE_ID)!, units: db.getUnitsByStake(CONTAGEM_STAKE_ID) };
    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={scope}><StakeCouncilMeetingsPage /></StakeScopeProvider>
    );
    assert.match(html, /Reuniões do Sumo Conselho/);
    assert.doesNotMatch(html, /Ata interativa, pauta, deliberações e presença/);
    assert.match(html, /Voltar/);
    assert.match(html, /Nova Ata \/ Reunião/);
    assert.match(html, /1º Domingo/);
  });

  it('opera apenas em entidades administrativas e mantém o domínio das unidades intacto', () => {
    const dataBefore = (db as any).data;
    const snapshots = {
      members: JSON.stringify(dataBefore.members),
      units: JSON.stringify(dataBefore.units),
      groups: JSON.stringify(dataBefore.groups),
      sessions: JSON.stringify(dataBefore.sessions),
      records: JSON.stringify(dataBefore.records),
    };
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-11-08', time: '18:00', agendaTopics: ['Planejamento'],
    });
    updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, { notes: 'Preparação concluída' });
    completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id);
    getStakeCouncilMeetingOverview(CONTAGEM_STAKE_ID, { referenceDateIso: '2026-09-22' });

    const dataAfter = (db as any).data;
    assert.equal(JSON.stringify(dataAfter.members), snapshots.members);
    assert.equal(JSON.stringify(dataAfter.units), snapshots.units);
    assert.equal(JSON.stringify(dataAfter.groups), snapshots.groups);
    assert.equal(JSON.stringify(dataAfter.sessions), snapshots.sessions);
    assert.equal(JSON.stringify(dataAfter.records), snapshots.records);
  });

  // Novos testes para as Melhorias 1 a 7
  it('ALTERAÇÃO 1: gerencia programação regular fixa (1º a 4º domingo) e controle de permissões', () => {
    const schedule = getStakeCouncilRegularSchedule(CONTAGEM_STAKE_ID);
    assert.equal(schedule.length, 4);
    assert.equal(schedule[0].sunday, 1);
    assert.equal(schedule[0].hasMeeting, false);
    assert.equal(schedule[1].sunday, 2);
    assert.equal(schedule[1].time, '06:30');
    assert.equal(schedule[1].format, 'online');
    assert.equal(schedule[2].sunday, 3);
    assert.equal(schedule[2].time, '06:30');
    assert.equal(schedule[2].format, 'online');
    assert.equal(schedule[3].sunday, 4);
    assert.equal(schedule[3].time, '16:00');
    assert.equal(schedule[3].format, 'in_person');

    // Permissão: usuário de estaca tem permissão, usuário de unidade não
    const stakeUser = { id: 'u_stake', username: 'estaca_lider', role: 'estaca' as const, stakeId: CONTAGEM_STAKE_ID };
    const unitUser = { id: 'u_ward', username: 'bispo', role: 'unidade' as const };
    assert.equal(canEditCouncilSchedule(stakeUser, CONTAGEM_STAKE_ID), true);
    assert.equal(canEditCouncilSchedule(unitUser, CONTAGEM_STAKE_ID), false);

    // Renderização do Card de Programação Regular
    const html = renderToStaticMarkup(
      <CouncilRegularScheduleCard stakeId={CONTAGEM_STAKE_ID} canEdit={true} />
    );
    assert.match(html, /Programação das reuniões/);
    assert.match(html, /1º domingo/);
    assert.match(html, /Sem reunião/);
    assert.match(html, /2º domingo/);
    assert.match(html, /06:30/);
    assert.match(html, /4º domingo/);
    assert.match(html, /16:00/);
    assert.match(html, /Editar programação/);
  });

  it('ALTERAÇÃO 2: exibe Card da próxima reunião com formato, link e assuntos planejados', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-09-27',
      time: '06:30',
      meetingFormat: 'online',
      onlineUrl: 'https://meet.google.com/abc-def-ghi',
      agendaTopics: ['Acompanhamento das unidades', 'Conferência da Estaca'],
    });

    const day = getDayOfWeekName(meeting.date);
    assert.equal(day, 'Domingo');

    const html = renderToStaticMarkup(
      <CouncilNextMeetingCard meeting={meeting} onEdit={noop} />
    );
    assert.match(html, /Próximo Sumo Conselho/);
    assert.doesNotMatch(html, /Domingo/);
    assert.doesNotMatch(html, /Agendada/);
    assert.match(html, /27\/09\/2026/);
    assert.match(html, /06:30/);
    assert.match(html, /Copiar/);
    assert.match(html, /Online/);
    assert.match(html, /Entrar na reunião/);
    assert.match(html, /Acompanhamento das unidades/);
    assert.match(html, /Conferência da Estaca/);
  });

  it('ALTERAÇÃO 3: registra múltiplos assuntos planejados sem exigir dados pós-reunião', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-18',
      time: '06:30',
      meetingFormat: 'online',
      onlineUrl: 'https://meet.google.com/xyz',
      agendaTopics: ['Assunto 1', 'Assunto 2', 'Assunto 3'],
    });

    assert.equal(meeting.agendaTopics?.length, 3);
    assert.equal(meeting.firstPrayer, undefined);
    assert.equal(meeting.spiritualMessage, undefined);
    assert.equal(meeting.conclusions, undefined);
  });

  it('ALTERAÇÃO 4: edita ata com liderança, orações, mensagem espiritual e deliberações sem tarefas', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-25',
      time: '16:00',
      location: 'Centro da Estaca',
    });

    const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
      presidedBy: 'Presidente Silva',
      conductedBy: 'Irmão Souza (1º Conselheiro)',
      firstPrayer: 'Élder Oliveira',
      closingPrayer: 'Élder Pereira',
      spiritualMessageSpeaker: 'Élder Marcos',
      spiritualMessage: 'Discurso sobre o fortalecimento dos quóruns e zelo pelas famílias.',
      minuteTopics: [
        {
          title: 'Reorganização do Quórum de Élderes',
          discussion: 'Conselho discutiu as necessidades da Ala Barreiro e as visitas realizadas.',
          direction: 'Aprovar o novo presidente e alinhar treinamento de integração.',
        },
      ],
    });

    assert.equal(updated.presidedBy, 'Presidente Silva');
    assert.equal(updated.conductedBy, 'Irmão Souza (1º Conselheiro)');
    assert.equal(updated.firstPrayer, 'Élder Oliveira');
    assert.equal(updated.closingPrayer, 'Élder Pereira');
    assert.equal(updated.spiritualMessageSpeaker, 'Élder Marcos');
    assert.match(updated.spiritualMessage || '', /fortalecimento dos quóruns/);
    assert.equal(updated.minuteTopics?.length, 1);
    assert.equal(updated.minuteTopics?.[0].title, 'Reorganização do Quórum de Élderes');
    assert.equal(updated.minuteTopics?.[0].direction, 'Aprovar o novo presidente e alinhar treinamento de integração.');
  });

  it('ALTERAÇÃO 5: registra apoios e desobrigações de chamados da unidade e estaca', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-11-01' });

    const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
      callingsSustained: [
        {
          personName: 'João Silva',
          callingName: 'Presidente do Quórum de Élderes',
          type: 'unit',
          unitId: 'unit_barreiro',
          unitName: 'Ala Barreiro',
        },
        {
          personName: 'Carlos Santos',
          callingName: 'Membro do Sumo Conselho',
          type: 'stake',
        },
      ],
      callingsReleased: [
        {
          personName: 'Pedro Alves',
          callingName: '1º Conselheiro no Bispado',
          type: 'unit',
          unitId: 'unit_barreiro',
          unitName: 'Ala Barreiro',
        },
      ],
    });

    assert.equal(updated.callingsSustained?.length, 2);
    assert.equal(updated.callingsSustained?.[0].personName, 'João Silva');
    assert.equal(updated.callingsSustained?.[0].unitName, 'Ala Barreiro');
    assert.equal(updated.callingsSustained?.[1].type, 'stake');
    assert.equal(updated.callingsReleased?.length, 1);
    assert.equal(updated.callingsReleased?.[0].personName, 'Pedro Alves');
  });

  it('ALTERAÇÃO 6: obtém participantes dinâmicos da liderança e registra presenças', () => {
    const allMembers = db.getMembers();
    const m1 = allMembers[0];
    const m2 = allMembers[1] || allMembers[0];

    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID);
    const presOrg = orgs.find(o => o.type === 'presidencia_estaca') || orgs[0];
    const highOrg = orgs.find(o => o.type === 'sumo_conselho') || orgs[1];

    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: m1.id,
      organizationId: presOrg.id,
      title: 'Presidente da Estaca',
    });

    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: m2.id,
      organizationId: highOrg.id,
      title: 'Membro do Sumo Conselho',
    });

    const attendees = getCouncilPotentialAttendees(CONTAGEM_STAKE_ID);
    assert.ok(Array.isArray(attendees));
    assert.ok(attendees.length >= 2);
    const hasPresidency = attendees.some(a => a.group === 'presidencia');
    const hasCouncil = attendees.some(a => a.group === 'sumo_conselho');
    assert.ok(hasPresidency);
    assert.ok(hasCouncil);

    // Marcação de presença
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, { date: '2026-11-15' });
    const markedIds = [m1.id, m2.id];
    const withAttendees = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
      attendeeMemberIds: markedIds,
    });
    assert.deepEqual(withAttendees.attendeeMemberIds, markedIds);
  });

  it('ALTERAÇÃO 7: exibe reunião concluída no histórico em card expansível com ata detalhada', () => {
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-09-20',
      time: '06:30',
      meetingFormat: 'online',
      presidedBy: 'Presidente da Estaca',
      spiritualMessageSpeaker: 'Élder Carvalho',
      spiritualMessage: 'Mensagem de fé e dedicação.',
      minuteTopics: [
        {
          title: 'Visitas às unidades',
          discussion: 'Acompanhamento do progresso das famílias.',
          direction: 'Sumo conselheiros visitarão suas unidades designadas.',
        },
      ],
      callingsSustained: [
        {
          personName: 'Roberto Lima',
          callingName: 'Secretário Executivo da Ala',
          type: 'unit',
          unitName: 'Ala Eldorado',
        },
      ],
      attendeeMemberIds: ['leader_1', 'leader_2'],
    });

    completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id);
    const completed = getStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id)!;
    assert.equal(completed.status, 'completed');

    const html = renderToStaticMarkup(
      <CouncilMeetingList
        title="Histórico"
        meetings={[completed]}
        emptyTitle="Sem reuniões"
        emptyDescription="Nenhum histórico"
      />
    );

    assert.match(html, /Histórico/);
    assert.match(html, /20\/09\/2026/);
    assert.match(html, /Concluída/);
    assert.match(html, /Online/);
    assert.match(html, /1 assunto/);
    assert.match(html, /2 presentes/);
    assert.match(html, /1 apoio/);
    assert.match(html, /Visitas às unidades/);
    assert.match(html, /Sumo conselheiros visitarão suas unidades designadas/);
    assert.match(html, /Roberto Lima/);
    assert.match(html, /Ala Eldorado/);
    assert.match(html, /Élder Carvalho/);
  });

  it('AUDITORIA: oculta estritamente blocos vazios no histórico (sem exibir "Apoios: nenhum" ou seções vazias)', () => {
    // Reunião concluída sem apoios, sem desobrigações, sem mensagem espiritual e sem orações
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-08-30',
      time: '16:00',
      meetingFormat: 'in_person',
      location: 'Centro da Estaca',
      minuteTopics: [
        {
          title: 'Alinhamento geral',
          discussion: 'Discussão realizada sem necessidade de deliberações extras.',
        },
      ],
    });

    completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id);
    const completed = getStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id)!;

    const html = renderToStaticMarkup(
      <CouncilMeetingList
        title="Histórico"
        meetings={[completed]}
        emptyTitle="Sem reuniões"
        emptyDescription="Nenhum histórico"
        canManage={false}
      />
    );

    // Deve exibir data e tópico
    assert.match(html, /30\/08\/2026/);
    assert.match(html, /Alinhamento geral/);

    // NÃO deve conter blocos vazios nem textos de "nenhum"
    assert.doesNotMatch(html, /Chamados tratados na reunião/);
    assert.doesNotMatch(html, /Nenhum apoio registrado/);
    assert.doesNotMatch(html, /Nenhuma desobrigação registrada/);
    assert.doesNotMatch(html, /Liderança e orações/);
    assert.doesNotMatch(html, /Mensagem Espiritual/);
    assert.doesNotMatch(html, /Líderes presentes/);
    // Como canManage é false, não deve exibir botão de editar ata
    assert.doesNotMatch(html, /Editar ata desta reunião/);
  });

  it('AUDITORIA: valida controle estrito de permissões (Membros do Sumo Conselho têm acesso somente leitura)', () => {
    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID);
    const presOrg = orgs.find(o => o.type === 'presidencia_estaca') || orgs[0];
    const highOrg = orgs.find(o => o.type === 'sumo_conselho') || orgs[1];

    const allMembers = db.getMembers();
    const presMember = allMembers[0];
    const councilMember = allMembers[1];

    const presUser = { id: presMember.id, username: 'pres_silva', role: 'estaca' as const, stakeId: CONTAGEM_STAKE_ID };
    const councilUser = { id: councilMember.id, username: 'elder_souza', role: 'estaca' as const, stakeId: CONTAGEM_STAKE_ID };
    const unitUser = { id: 'u_ward', username: 'bispo', role: 'unidade' as const };

    // Registra Presidente da Estaca
    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: presMember.id,
      organizationId: presOrg.id,
      title: 'Presidente da Estaca',
    });

    // Registra Membro do Sumo Conselho
    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: councilMember.id,
      organizationId: highOrg.id,
      title: 'Membro do Sumo Conselho',
    });

    // Membro da Presidência: canManage === true
    assert.equal(canManageCouncilMeetings(presUser, CONTAGEM_STAKE_ID), true);

    // Membro do Sumo Conselho: canManage === false (apenas leitura)
    assert.equal(canManageCouncilMeetings(councilUser, CONTAGEM_STAKE_ID), false);

    // Usuário de unidade: canManage === false
    assert.equal(canManageCouncilMeetings(unitUser, CONTAGEM_STAKE_ID), false);
  });

  it('REFINAMENTO UX: valida navbar, botões do card de reunião, filtros de histórico e campos de oração', () => {
    // 1. Barra de navegação inferior: CONSELHO e INDICADORES
    const sumoNav = stakeNavigation.find(n => n.href === '/estaca/sumo');
    const dadosNav = stakeNavigation.find(n => n.href === '/estaca/dados');
    assert.equal(sumoNav?.label, 'Conselho');
    assert.equal(dadosNav?.label, 'Indicadores');

    // 2. Card de Próxima Reunião: botões padronizados (Entrar, Editar programação, Ata da reunião)
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-10-18',
      time: '06:30',
      meetingFormat: 'online',
      onlineUrl: 'https://zoom.us/j/123456',
      agendaTopics: ['Assunto 1'],
    });
    const cardHtml = renderToStaticMarkup(
      <CouncilNextMeetingCard
        meeting={meeting}
        canManage={true}
        onEdit={noop}
        onOpenMinute={noop}
      />
    );
    assert.match(cardHtml, /Entrar na reunião/);
    assert.match(cardHtml, /Editar programação/);
    assert.match(cardHtml, /Ata da reunião/);
    // Verifica a classe padronizada w-full sm:w-[175px] e h-11
    assert.match(cardHtml, /sm:w-\[175px\]/);
    assert.match(cardHtml, /h-11/);

    // 3. Card de Programação Regular: sem duplicação de texto de formato ao lado da hora
    const scheduleHtml = renderToStaticMarkup(
      <CouncilRegularScheduleCard stakeId={CONTAGEM_STAKE_ID} canEdit={false} />
    );
    assert.match(scheduleHtml, />Online</);
    assert.doesNotMatch(scheduleHtml, /·.*Online/);

    // 4. Histórico de Reuniões: campos de oração simplificados (sem "Primeira oração" / "Última oração")
    const completedMeeting = {
      ...meeting,
      status: 'completed' as const,
      firstPrayer: 'Irmão Lucas',
      closingPrayer: 'Irmã Maria',
    };
    const listHtml = renderToStaticMarkup(
      <CouncilMeetingList
        title="Histórico"
        meetings={[completedMeeting]}
        canManage={true}
      />
    );
    assert.match(listHtml, /Orou na abertura:/);
    assert.match(listHtml, /Orou no encerramento:/);
    assert.doesNotMatch(listHtml, /Primeira oração:/);
    assert.doesNotMatch(listHtml, /Última oração:/);
  });

  it('REQUISITO: visualização da ata exibe texto inteligente de unidades para desobrigações e apoios e botão de copiar no topo dos cards', () => {
    const units = [
      { id: 'u1', name: 'Ala Barreiro', active: true, stakeId: CONTAGEM_STAKE_ID },
      { id: 'u2', name: 'Ala Eldorado', active: true, stakeId: CONTAGEM_STAKE_ID },
      { id: 'u3', name: 'Ala Industrial', active: true, stakeId: CONTAGEM_STAKE_ID },
      { id: 'u4', name: 'Ala Riacho', active: true, stakeId: CONTAGEM_STAKE_ID },
      { id: 'u5', name: 'Ramo Amazonas', active: true, stakeId: CONTAGEM_STAKE_ID },
      { id: 'u6', name: 'Ala Central', active: true, stakeId: CONTAGEM_STAKE_ID },
    ];

    // Reunião com desobrigação anunciada em quase todas as alas (exceto Barreiro e Riacho)
    // e apoio anunciado somente na Ala Barreiro e Ala Riacho
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-11-22',
      time: '16:00',
      meetingFormat: 'in_person',
      location: 'Centro da Estaca',
      releasesNote: 'Aprovadas em conselho.',
      callingsReleased: [
        {
          personName: 'Irmão Carlos',
          callingName: 'Consultor de História da Família',
          gender: 'M',
          type: 'stake',
          targetUnitNames: ['Ala Eldorado', 'Ala Industrial', 'Ramo Amazonas', 'Ala Central'],
        },
      ],
      sustainingsNote: 'Apoios propostos.',
      callingsSustained: [
        {
          personName: 'Irmã Beatriz',
          callingName: 'Presidente das Moças da Estaca',
          gender: 'F',
          type: 'stake',
          responsibleLeaderName: 'Presidente da Silva',
          targetUnitNames: ['Ala Barreiro', 'Ala Riacho'],
        },
      ],
    });

    const html = renderToStaticMarkup(
      <CouncilMeetingInteractiveMinute
        meeting={meeting}
        units={units}
        stakeId={CONTAGEM_STAKE_ID}
        onEdit={() => {}}
      />
    );

    // 1. Desobrigações: maioria selecionada => "Anunciar em: todas as alas, exceto Ala Barreiro e Ala Riacho"
    assert.match(html, /Anunciar em:/);
    assert.match(html, /todas as alas, exceto Ala Barreiro e Ala Riacho/);

    // 2. Apoios: minoria selecionada => "Anunciar somente em: Ala Barreiro e Ala Riacho"
    assert.match(html, /Anunciar somente em:/);
    assert.match(html, /Ala Barreiro e Ala Riacho/);

    // 3. Botão de copiar no topo de cada card da área de visualização
    assert.match(html, /Copiar somente desobrigações/);
    assert.match(html, /Copiar somente apoios/);
    assert.match(html, /content_copy/);
  });

  it('REQUISITO: getMemberCurrentCallingsForRelease puxa primeiro chamado atual (ou lista múltipla) e ata exibe edição inline de presença', () => {
    const member = db.getMembers('u1')[0];
    assert.ok(member, 'Deve existir membro em u1 no seed');

    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID);
    const sumoOrg = orgs.find((o) => o.type === 'sumo_conselho') || orgs[0];

    // Membro com 2 chamados ativos: 1 na Estaca e 1 na Unidade
    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      organizationId: sumoOrg.id,
      title: 'Coordenador de THF da Estaca',
    });

    db.saveUnitCalling({
      id: 'cal_rel_auto_u1',
      unitId: 'u1',
      organization: 'Escola Dominical',
      title: 'Presidente da Escola Dominical',
      memberId: member.id,
      memberName: member.fullName,
      createdAt: '',
      updatedAt: '',
    });

    const currentCallings = getMemberCurrentCallingsForRelease(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      personName: member.fullName,
      unitId: member.unitId,
    });

    assert.ok(currentCallings.length >= 2);
    assert.equal(currentCallings[0], 'Coordenador de THF da Estaca');
    assert.ok(currentCallings.includes('Presidente da Escola Dominical'));

    // Verifica integração no formulário de nova ata / edição
    const formSource = fs.readFileSync(
      path.join(process.cwd(), 'components', 'stake', 'council', 'council-meeting-form.tsx'),
      'utf8'
    );
    assert.match(formSource, /getMemberCurrentCallingsForRelease/);
    assert.match(formSource, /callingName: autoCallings\[0\] \|\| ''/);
    assert.match(formSource, /priorityCallings=/);

    // Verifica botão Editar presença na visualização da ata apenas quando canManage === true
    const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: '2026-11-29',
      time: '06:30',
      attendeeMemberIds: [member.id],
    });

    const htmlCanManage = renderToStaticMarkup(
      <CouncilMeetingInteractiveMinute
        meeting={meeting}
        units={db.getUnitsByStake(CONTAGEM_STAKE_ID)}
        stakeId={CONTAGEM_STAKE_ID}
        onEdit={noop}
        canManage={true}
      />
    );
    assert.match(htmlCanManage, /Presença de Líderes/);
    assert.match(htmlCanManage, /id="btn-editar-presenca-lideres"/);
    assert.match(htmlCanManage, /Editar presença/);

    const htmlReadOnly = renderToStaticMarkup(
      <CouncilMeetingInteractiveMinute
        meeting={meeting}
        units={db.getUnitsByStake(CONTAGEM_STAKE_ID)}
        stakeId={CONTAGEM_STAKE_ID}
        onEdit={noop}
        canManage={false}
      />
    );
    assert.doesNotMatch(htmlReadOnly, /btn-editar-presenca-lideres/);

    // Atualização inline altera somente attendeeMemberIds mantendo os demais campos intactos
    const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
      attendeeMemberIds: [member.id, 'outro_lider'],
    });
    assert.deepEqual(updated.attendeeMemberIds, [member.id, 'outro_lider']);
    assert.equal(updated.date, '2026-11-29');
    assert.equal(updated.time, '06:30');
  });

  it('AUDITORIA UI: histórico exibe canceladas e renderiza texto formatado sem marcações cruas', () => {
    const completedFormatted = completeStakeCouncilMeeting(
      CONTAGEM_STAKE_ID,
      createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-08-10',
        time: '06:30',
        spiritualMessageSpeaker: 'Élder Silva',
        spiritualMessage: 'Estudo sobre **fé** e <u>serviço</u>.',
        minuteTopics: [
          { title: 'Meta da Estaca', discussion: '1. Ponto **principal** discutido.' },
        ],
      }).id
    );

    const canceledItem = cancelStakeCouncilMeeting(
      CONTAGEM_STAKE_ID,
      createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
        date: '2026-08-17',
        time: '06:30',
      }).id
    );

    const html = renderToStaticMarkup(
      <CouncilMeetingList
        title="Histórico de Reuniões"
        hideHeader
        meetings={[completedFormatted, canceledItem]}
      />
    );

    assert.match(html, /Cancelada/);
    assert.match(html, /17\/08\/2026/);
    assert.doesNotMatch(html, /\*\*fé\*\*/);
    assert.doesNotMatch(html, /&lt;u&gt;serviço&lt;\/u&gt;/);
  });
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSundayMeetingDefault,
  getSundayOfMonth,
  getDefaultCouncilMeetingUrl,
  saveDefaultCouncilMeetingUrl,
  getCouncilPotentialAttendees,
  createStakeCouncilMeeting,
  updateStakeCouncilMeeting,
  deleteStakeCouncilMeeting,
  getStakeCouncilMeeting,
} from '../stake-council';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';

test('Stake Council Sunday Calculation & Default Auto-Fill', () => {
  const defaultZoomUrl = 'https://zoom.us/j/123456789';

  // 1º Domingo de Novembro de 2026: 01/11/2026 é domingo
  const d1 = calculateSundayMeetingDefault('2026-11-01', defaultZoomUrl);
  assert.equal(d1.isSunday, true);
  assert.equal(d1.sundayIndex, 1);
  assert.equal(d1.hasMeeting, false);
  assert.match(d1.message || '', /1º Domingo = Sem reunião/);

  // 2º Domingo de Novembro de 2026: 08/11/2026
  const d2 = calculateSundayMeetingDefault('2026-11-08', defaultZoomUrl);
  assert.equal(d2.isSunday, true);
  assert.equal(d2.sundayIndex, 2);
  assert.equal(d2.hasMeeting, true);
  assert.equal(d2.time, '06:30');
  assert.equal(d2.format, 'online');
  assert.equal(d2.onlineUrl, defaultZoomUrl);

  // 3º Domingo de Novembro de 2026: 15/11/2026
  const d3 = calculateSundayMeetingDefault('2026-11-15', defaultZoomUrl);
  assert.equal(d3.isSunday, true);
  assert.equal(d3.sundayIndex, 3);
  assert.equal(d3.hasMeeting, true);
  assert.equal(d3.time, '06:30');
  assert.equal(d3.format, 'online');
  assert.equal(d3.onlineUrl, defaultZoomUrl);

  // 4º Domingo de Novembro de 2026: 22/11/2026
  const d4 = calculateSundayMeetingDefault('2026-11-22', defaultZoomUrl);
  assert.equal(d4.isSunday, true);
  assert.equal(d4.sundayIndex, 4);
  assert.equal(d4.hasMeeting, true);
  assert.equal(d4.time, '16:00');
  assert.equal(d4.format, 'in_person');
  assert.equal(d4.location, 'Centro da Estaca');
});

test('Stake Council Default Transmission URL Storage', () => {
  const testUrl = 'https://meet.google.com/abc-defg-hij';
  saveDefaultCouncilMeetingUrl(CONTAGEM_STAKE_ID, testUrl);
  const retrieved = getDefaultCouncilMeetingUrl(CONTAGEM_STAKE_ID);
  assert.equal(retrieved, testUrl);
});

test('Occupied Leaders for Council Attendance', () => {
  const attendees = getCouncilPotentialAttendees(CONTAGEM_STAKE_ID);
  assert.ok(Array.isArray(attendees));
  assert.ok(attendees.length > 0);

  // Deve mostrar apenas chamados ocupados (nome preenchido, sem placeholder ou 'em aberto')
  for (const attendee of attendees) {
    assert.ok(attendee.name && attendee.name.trim().length > 0);
    assert.ok(!attendee.name.toLowerCase().includes('placeholder'));
    assert.ok(!attendee.name.toLowerCase().includes('aberto'));
    assert.ok(attendee.callingTitle && attendee.callingTitle.trim().length > 0);
    assert.ok(attendee.group === 'presidencia' || attendee.group === 'sumo_conselho');
  }
});

test('Create Stake Council Meeting Unified with Desobrigações before Apoios & Announcements', () => {
  const meeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
    date: '2026-11-08',
    time: '06:30',
    meetingFormat: 'online',
    onlineUrl: 'https://zoom.us/j/123456789',
    presidedBy: 'Presidente da Silva',
    conductedBy: '1º Conselheiro Oliveira',
    firstPrayer: 'Irmão Lucas Santos',
    spiritualMessageSpeaker: 'Sumo Conselheiro Roberto',
    spiritualMessage: 'Ensinamento sobre Doutrina e Convênios 84.',
    releasesNote: 'Observação preliminar de desobrigações aprovadas.',
    callingsReleased: [
      {
        personName: 'Irmão Carlos Eduardo',
        callingName: 'Consultor de História da Família',
        gender: 'M',
        type: 'stake',
        responsibleLeaderName: 'Sumo Conselheiro Roberto',
      },
    ],
    sustainingsNote: 'Observação preliminar de apoios propostos.',
    callingsSustained: [
      {
        personName: 'Irmão Gustavo Bonifácio',
        callingName: 'Secretário de Comunicação da Estaca',
        gender: 'M',
        type: 'stake',
        responsibleLeaderName: 'Presidente da Silva',
      },
    ],
    announcements: [
      'Ponto 1: Conferência de Estaca no próximo mês.',
      'Ponto 2: Treinamento de liderança no sábado.',
    ],
    minuteTopics: [
      {
        title: 'Metas Missionárias 2026',
        discussion: '1. Alinhamento com as alas.\n  1.1. Batismos previstos.',
      },
    ],
    closingPrayer: 'Irmã Ana Paula',
  });

  assert.ok(meeting.id);
  assert.equal(meeting.date, '2026-11-08');
  assert.equal(meeting.callingsReleased?.length, 1);
  assert.equal(meeting.callingsReleased?.[0].responsibleLeaderName, 'Sumo Conselheiro Roberto');
  assert.equal(meeting.callingsSustained?.length, 1);
  assert.equal(meeting.callingsSustained?.[0].responsibleLeaderName, 'Presidente da Silva');
  assert.equal(meeting.announcements?.length, 2);

  // Test update
  const updated = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id, {
    notes: 'Anotação adicional testada.',
  });
  assert.equal(updated.notes, 'Anotação adicional testada.');

  // Test delete
  deleteStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id);
  const deleted = getStakeCouncilMeeting(CONTAGEM_STAKE_ID, meeting.id);
  assert.equal(deleted, undefined);
});

test('formatListWithAnd formats list elements with Portuguese conjunction', async () => {
  const { formatListWithAnd } = await import('../stake-council');
  assert.equal(formatListWithAnd([]), '');
  assert.equal(formatListWithAnd(['Ala Barreiro']), 'Ala Barreiro');
  assert.equal(formatListWithAnd(['Ala Barreiro', 'Ala Riacho']), 'Ala Barreiro e Ala Riacho');
  assert.equal(
    formatListWithAnd(['Ala Barreiro', 'Ala Riacho', 'Ala Central']),
    'Ala Barreiro, Ala Riacho e Ala Central'
  );
});

test('formatAnnouncementUnits smart unit announcement display', async () => {
  const { formatAnnouncementUnits } = await import('../stake-council');

  const stakeUnits = [
    { name: 'Ala Barreiro', active: true },
    { name: 'Ala Eldorado', active: true },
    { name: 'Ala Industrial', active: true },
    { name: 'Ala Riacho', active: true },
    { name: 'Ala Central', active: true },
    { name: 'Ramo Amazonas', active: true },
    { name: 'Ala Antiga Inativa', active: false },
  ];

  // 1. Vazio ou nulo -> null
  assert.equal(formatAnnouncementUnits([], stakeUnits), null);
  assert.equal(formatAnnouncementUnits(undefined, stakeUnits), null);

  // 2. Todas as 6 unidades ativas selecionadas -> "Anunciar em: todas as alas"
  const allActiveNames = [
    'Ala Barreiro',
    'Ala Eldorado',
    'Ala Industrial',
    'Ala Riacho',
    'Ala Central',
    'Ramo Amazonas',
  ];
  const allResult = formatAnnouncementUnits(allActiveNames, stakeUnits);
  assert.ok(allResult);
  assert.equal(allResult.prefix, 'Anunciar em: ');
  assert.equal(allResult.body, 'todas as alas');
  assert.equal(allResult.full, 'Anunciar em: todas as alas');

  // 3. Maioria selecionada (4 de 6): Ala Barreiro e Ala Riacho não selecionadas
  // Deve gerar: "Anunciar em: todas as alas, exceto Ala Barreiro e Ala Riacho"
  const mostResult = formatAnnouncementUnits(
    ['Ala Eldorado', 'Ala Industrial', 'Ala Central', 'Ramo Amazonas'],
    stakeUnits
  );
  assert.ok(mostResult);
  assert.equal(mostResult.prefix, 'Anunciar em: ');
  assert.equal(mostResult.body, 'todas as alas, exceto Ala Barreiro e Ala Riacho');
  assert.equal(mostResult.full, 'Anunciar em: todas as alas, exceto Ala Barreiro e Ala Riacho');

  // 4. Quase todas (5 de 6, exceto Ala Riacho)
  const singleExceptionResult = formatAnnouncementUnits(
    ['Ala Barreiro', 'Ala Eldorado', 'Ala Industrial', 'Ala Central', 'Ramo Amazonas'],
    stakeUnits
  );
  assert.ok(singleExceptionResult);
  assert.equal(singleExceptionResult.body, 'todas as alas, exceto Ala Riacho');

  // 5. Minoria/metade selecionada (2 de 6: Ala Barreiro e Ala Riacho)
  // Deve gerar: "Anunciar somente em: Ala Barreiro e Ala Riacho"
  const minorityResult = formatAnnouncementUnits(
    ['Ala Barreiro', 'Ala Riacho'],
    stakeUnits
  );
  assert.ok(minorityResult);
  assert.equal(minorityResult.prefix, 'Anunciar somente em: ');
  assert.equal(minorityResult.body, 'Ala Barreiro e Ala Riacho');
  assert.equal(minorityResult.full, 'Anunciar somente em: Ala Barreiro e Ala Riacho');

  // 6. Apenas 1 selecionada (1 de 6: Ala Barreiro)
  // Deve gerar: "Anunciar somente em: Ala Barreiro"
  const singleResult = formatAnnouncementUnits(['Ala Barreiro'], stakeUnits);
  assert.ok(singleResult);
  assert.equal(singleResult.prefix, 'Anunciar somente em: ');
  assert.equal(singleResult.body, 'Ala Barreiro');
  assert.equal(singleResult.full, 'Anunciar somente em: Ala Barreiro');

  // 7. Fallback quando lista de unidades da estaca é vazia
  const fallbackResult = formatAnnouncementUnits(['Ala Barreiro', 'Ala Riacho'], []);
  assert.ok(fallbackResult);
  assert.equal(fallbackResult.prefix, 'Anunciar somente em: ');
  assert.equal(fallbackResult.body, 'Ala Barreiro e Ala Riacho');
  assert.equal(fallbackResult.full, 'Anunciar somente em: Ala Barreiro e Ala Riacho');
});

test('AUDITORIA REUNIÕES: programação customizada, limpeza de campos na edição e permanência no dia', async () => {
  const {
    getStakeCouncilMeetingOverview,
    cancelStakeCouncilMeeting,
  } = await import('../stake-council');

  // 1. calculateSundayMeetingDefault respeita programação regular customizada da Estaca
  const customSchedule = [
    { sunday: 1, hasMeeting: true, time: '07:00', format: 'in_person' as const },
    { sunday: 2, hasMeeting: false, time: '06:30', format: 'online' as const },
  ];
  const s1Custom = calculateSundayMeetingDefault('2026-11-01', 'https://meet.google.com/abc', customSchedule);
  assert.equal(s1Custom.hasMeeting, true);
  assert.equal(s1Custom.time, '07:00');
  assert.equal(s1Custom.format, 'in_person');

  const s2Custom = calculateSundayMeetingDefault('2026-11-08', 'https://meet.google.com/abc', customSchedule);
  assert.equal(s2Custom.hasMeeting, false);

  // 2. updateStakeCouncilMeeting permite limpar strings e arrays e sincroniza agendaTopics
  const created = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
    date: '2026-11-08',
    time: '06:30',
    meetingFormat: 'online',
    onlineUrl: 'https://zoom.us/j/123',
    firstPrayer: 'Irmão João',
    notes: 'Nota inicial',
    minuteTopics: [{ title: 'Pauta Inicial', discussion: '**Detalhes**' }],
    announcements: ['Aviso 1'],
    attendeeMemberIds: ['m1'],
  });
  assert.deepEqual(created.agendaTopics, ['Pauta Inicial']);

  const cleared = updateStakeCouncilMeeting(CONTAGEM_STAKE_ID, created.id, {
    onlineUrl: '',
    firstPrayer: '',
    notes: '',
    minuteTopics: [{ title: 'Pauta Revisada', discussion: '' }],
    announcements: [],
    attendeeMemberIds: [],
  });
  assert.equal(cleared.onlineUrl, undefined);
  assert.equal(cleared.firstPrayer, undefined);
  assert.equal(cleared.notes, undefined);
  assert.equal(cleared.announcements, undefined);
  assert.equal(cleared.attendeeMemberIds, undefined);
  assert.deepEqual(cleared.agendaTopics, ['Pauta Revisada']);

  // 3. Reunião agendada às 06:30 permanece ativa como nextMeeting às 07:30 (janela de +3h)
  const overviewSameMorning = getStakeCouncilMeetingOverview(CONTAGEM_STAKE_ID, {
    referenceDateIso: '2026-11-08T07:30:00',
  });
  assert.equal(overviewSameMorning.nextMeeting?.id, created.id);

  // 4. Reunião cancelada continua classificada em canceledMeetings
  cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, created.id);
  const afterCancel = getStakeCouncilMeetingOverview(CONTAGEM_STAKE_ID);
  assert.ok(afterCancel.canceledMeetings.some((m) => m.id === created.id));

  deleteStakeCouncilMeeting(CONTAGEM_STAKE_ID, created.id);
});



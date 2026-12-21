import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import {
  getYearlyConferences,
  getDefaultConferenceWeekendDates,
  createStakeConference,
  createConferenceWithStandardSessions,
  saveStakeConferenceAttendance,
  applyStakeConferenceAttendanceDeltas,
  getStakeConferenceAttendanceOverview,
  syncSundayConferenceAttendance,
  saveStakeConferenceTransmission,
  saveConferenceAssignment,
  formatConferenceResponsibilitiesShareText,
  formatConferenceSessionShareText,
  getStakeConferenceDetail,
  getStakeConferenceSessionSummaryMeta,
  canManageStakeConference,
  canRecordStakeConferenceAttendance,
  CONFERENCE_VISITORS_UNIT_ID,
  findDuplicateUnitColors,
} from '../stake-conferences';
import {
  listPermissionCallingGroups,
  updateAccountPermissions,
} from '../account-permissions';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  calculateAverageParticipation,
  getTotalParticipationCount,
  isCompleted,
  isNoMeeting,
  isStakeConferenceSession,
} from '../../analytics/core';
import { calculateConsolidatedAttendanceForDate } from '../../analytics/consolidated-attendance';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { computeStakeAnalytics } from '../../analytics/stake-metrics';
import type { User } from '../../types';

describe('Módulo Conferências da Estaca', () => {
  const STAKE_ID = 's_test_stake';
  const YEAR = 2026;

  beforeEach(() => {
    // Limpa dados de teste
    (db as any).data.stakeConferences = [];
    (db as any).data.stakeConferenceSessions = [];
    (db as any).data.conferenceAttendances = [];
    (db as any).data.stakeConferenceTransmissions = [];
    (db as any).data.conferenceAssignments = [];
    (db as any).data.sessions = [];
  });

  it('1. Deve listar conferências de Maio e Novembro com status planejado/não planejado', () => {
    const initial = getYearlyConferences(STAKE_ID, YEAR);
    assert.strictEqual(initial.may.isPlanned, false);
    assert.strictEqual(initial.november.isPlanned, false);

    // Planeja a de novembro
    createStakeConference(STAKE_ID, {
      title: 'Conferência da Estaca — Novembro de 2026',
      year: YEAR,
      month: 11,
      theme: 'Prosseguir com Firmeza em Cristo',
      scripture: '2 Néfi 31:20',
      presidingAuthority: 'Élder Silva',
      presidingAuthorityRole: 'Setenta de Área',
    });

    const updated = getYearlyConferences(STAKE_ID, YEAR);
    assert.strictEqual(updated.may.isPlanned, false);
    assert.strictEqual(updated.november.isPlanned, true);
    assert.strictEqual(updated.november.theme, 'Prosseguir com Firmeza em Cristo');
  });

  it('2. Deve criar conferência assistida com as sessões padrão do Manual Geral', () => {
    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      title: 'Conferência de Novembro 2026',
      year: YEAR,
      month: 11,
      theme: 'Vinde a Mim',
    });

    const detail = getStakeConferenceDetail(conf.id);
    assert.ok(detail.conference);
    // Deve conter 4 sessões padrão: Sexta (abertura), Sábado (liderança), Sábado (adultos), Domingo (geral)
    assert.strictEqual(detail.sessions.length, 4);

    const types = detail.sessions.map((s) => s.type);
    assert.ok(types.includes('opening_event'));
    assert.ok(types.includes('leadership_session'));
    assert.ok(types.includes('adult_session'));
    assert.ok(types.includes('general_session'));

    // Deve conter responsabilidades padrão pré-carregadas
    assert.ok(detail.assignments.length >= 6);
  });

  it('3. Integração Dominical: Deve sincronizar a contagem da Sessão Geral nas unidades e evitar duplicidades', () => {
    // 15 de Novembro de 2026 é um Domingo
    const sundayDate = '2026-11-15';

    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      year: YEAR,
      month: 11,
    });

    const generalSession = db
      .getStakeConferenceSessions(conf.id)
      .find((s) => s.type === 'general_session');
    assert.ok(generalSession);

    // Garante que a data é o domingo
    generalSession.date = sundayDate;
    db.saveStakeConferenceSession(generalSession);

    // Configura uma unidade presencial (Ala Barreiro = u1) e uma com transmissão (Ala Eldorado = u2)
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u1',
      isTransmission: false,
    });
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u2',
      isTransmission: true,
      responsibleLeaderName: 'Élder Santos',
    });

    // Registra frequências na conferência
    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId: 'u1',
      quantity: 120,
    });
    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId: 'u2',
      quantity: 95,
    });

    // Executa a sincronização com a frequência dominical
    const syncResult = syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(syncResult.synced, true);
    assert.strictEqual(syncResult.count, 2);

    // Valida u1 (Ala Barreiro - presencial)
    const u1Sessions = db.getSessions('u1').filter((s) => s.sessionDate === sundayDate);
    assert.strictEqual(u1Sessions.length, 1, 'Não deve duplicar a sessão dominical da unidade');
    assert.strictEqual(u1Sessions[0].numericCount, 120);
    assert.strictEqual(u1Sessions[0].onlineCount, 0);
    assert.ok(u1Sessions[0].notes?.includes('Conferência da Estaca'));

    const u1Total = getTotalParticipationCount(u1Sessions[0], []);
    assert.strictEqual(u1Total, 120, 'O total analítico da reunião deve refletir a contagem da conferência');
    assert.strictEqual(calculateAverageParticipation([u1Sessions[0]], []), 120);

    // Valida u2 (Ala Eldorado - transmissão): não deve duplicar (95 presencial + 95 online)
    const u2Sessions = db.getSessions('u2').filter((s) => s.sessionDate === sundayDate);
    assert.strictEqual(u2Sessions.length, 1);
    assert.strictEqual(u2Sessions[0].numericCount, 0, 'Unidade por transmissão não deve duplicar em numericCount');
    assert.strictEqual(u2Sessions[0].onlineCount, 95, 'Unidade por transmissão deve ter contagem online registrada');
    assert.strictEqual(getTotalParticipationCount(u2Sessions[0], []), 95);
    assert.strictEqual(
      calculateConsolidatedAttendanceForDate(sundayDate, 'u2', u2Sessions, [], []).totalParticipation,
      95
    );
    assert.strictEqual(calculateAverageParticipation([u2Sessions[0]], []), 95);

    // TESTE DE CORREÇÃO / IDEMPOTÊNCIA:
    // Se a contagem for atualizada de 120 para 128
    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId: 'u1',
      quantity: 128,
    });

    const resync = syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(resync.synced, true);

    const u1SessionsAfter = db.getSessions('u1').filter((s) => s.sessionDate === sundayDate);
    assert.strictEqual(u1SessionsAfter.length, 1, 'Continua havendo apenas 1 sessão dominical (sem duplicidade)');
    assert.strictEqual(u1SessionsAfter[0].numericCount, 128, 'Número deve ser corrigido in-place');
  });

  it('4. Outras sessões (Sábado/Sexta) não devem ser sincronizadas para a frequência dominical das unidades', () => {
    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      year: YEAR,
      month: 11,
    });

    const leadershipSession = db
      .getStakeConferenceSessions(conf.id)
      .find((s) => s.type === 'leadership_session');
    assert.ok(leadershipSession);

    // 14 de Novembro de 2026 é um Sábado
    leadershipSession.date = '2026-11-14';
    db.saveStakeConferenceSession(leadershipSession);

    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: leadershipSession.id,
      unitId: 'u1',
      quantity: 45,
    });

    const syncResult = syncSundayConferenceAttendance(conf.id, leadershipSession.id);
    assert.strictEqual(syncResult.synced, false);

    const u1Sessions = db.getSessions('u1').filter((s) => s.sessionDate === '2026-11-14');
    assert.strictEqual(u1Sessions.length, 0, 'Sessão de sábado não deve entrar no histórico dominical da unidade');
  });

  it('5. Hinos, Oradores e Atas: deve registrar hinos congregação/coral, discursantes e salvar ata', () => {
    const conf = createStakeConference(STAKE_ID, {
      title: 'Conferência de Teste',
      year: YEAR,
      month: 11,
    });

    const session = db.getStakeConferenceSessions(conf.id)[0] || {
      id: 'sess_test_1',
      conferenceId: conf.id,
      title: 'Sessão Especial',
      date: '2026-11-15',
      type: 'general_session' as const,
      createdAt: '',
      updatedAt: '',
    };

    // Adiciona hinos (um congregacional e um de coral)
    session.hymns = [
      {
        id: 'h1',
        sessionId: session.id,
        type: 'opening',
        hymnNumber: 1,
        hymnTitle: 'A Alva Rompe',
        performerType: 'congregation',
        order: 1,
      },
      {
        id: 'h2',
        sessionId: session.id,
        type: 'special',
        hymnTitle: 'Ele Vive!',
        performerType: 'choir',
        performerName: 'Coral da Estaca',
        order: 2,
      },
    ];

    // Registra ata
    session.minuteNotes = 'Ata registrada: Oração de abertura pelo Ir. Silva. Discursos inspiradores.';
    db.saveStakeConferenceSession(session);

    const reloaded = db.getStakeConferenceSession(session.id);
    assert.ok(reloaded);
    assert.strictEqual(reloaded.hymns?.length, 2);
    assert.strictEqual(reloaded.hymns?.[0].performerType, 'congregation');
    assert.strictEqual(reloaded.hymns?.[1].performerType, 'choir');
    assert.strictEqual(reloaded.hymns?.[1].performerName, 'Coral da Estaca');
    assert.ok(reloaded.minuteNotes?.includes('Ata registrada'));
  });

  it('6. Responsabilidades e Cores: deve suportar múltiplos líderes e cores de adesivos por unidade', () => {
    const conf = createStakeConference(STAKE_ID, {
      title: 'Conferência de Cores',
      year: YEAR,
      month: 11,
      unitColors: {
        u1: 'Azul',
        u2: 'Verde',
        u3: 'Amarelo',
      },
    });

    assert.strictEqual(conf.unitColors?.['u1'], 'Azul');
    assert.strictEqual(conf.unitColors?.['u2'], 'Verde');

    // Salva responsabilidade com múltiplos líderes
    const resp = saveConferenceAssignment({
      conferenceId: conf.id,
      type: 'Organização das cadeiras',
      leaderIds: ['lead_1', 'lead_2'],
      leaderNames: ['Élder Souza', 'Élder Lima'],
      notes: 'Chegar às 08:30',
    });

    assert.strictEqual(resp.leaderNames?.length, 2);
    assert.ok(resp.leaderNames?.includes('Élder Souza'));
    assert.ok(resp.leaderNames?.includes('Élder Lima'));
  });

  it('7. Permissões de Conferências: Presidência gerencia tudo; Sumo Conselho apenas visualiza planejamento/responsabilidades/ata e pode lançar frequência', () => {
    db.resetDemoData();
    const { stakeGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const presidencyGroup = stakeGroups.find(
      (g) => g.id === 'calling_presidencia_estaca'
    )!;
    const sumoGroup = stakeGroups.find((g) => g.id === 'calling_sumo_conselho')!;

    const daniloAcc = presidencyGroup.members[0].account;
    const robertoAcc = sumoGroup.members[0].account;

    const presidencyUser: User = {
      id: daniloAcc.memberId,
      username: daniloAcc.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const sumoUser: User = {
      id: robertoAcc.memberId,
      username: robertoAcc.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const unitUser: User = {
      id: 'usr_u1',
      username: 'u1',
      role: 'unidade',
      unitId: 'u1',
      stakeId: CONTAGEM_STAKE_ID,
    };

    // Presidência: gerencia conferências, sessões, responsabilidades, atas e frequência
    assert.strictEqual(canManageStakeConference(presidencyUser, CONTAGEM_STAKE_ID), true);
    assert.strictEqual(
      canRecordStakeConferenceAttendance(presidencyUser, CONTAGEM_STAKE_ID),
      true
    );

    // Sumo Conselho: não planeja, não edita conferência/sessão/responsabilidades/ata, mas lança frequência irrestritamente
    assert.strictEqual(canManageStakeConference(sumoUser, CONTAGEM_STAKE_ID), false);
    assert.strictEqual(
      canRecordStakeConferenceAttendance(sumoUser, CONTAGEM_STAKE_ID),
      true
    );

    // Unidade não acessa conferências da estaca
    assert.strictEqual(canManageStakeConference(unitUser, CONTAGEM_STAKE_ID), false);
    assert.strictEqual(
      canRecordStakeConferenceAttendance(unitUser, CONTAGEM_STAKE_ID),
      false
    );

    // Liberação explícita em /estaca/gestao/contas/permissoes atualiza imediatamente
    updateAccountPermissions(robertoAcc.id, {
      accessMode: 'restrito',
      modules: { conselho: { conferencias: 'alterar' } },
    });
    assert.strictEqual(canManageStakeConference(sumoUser, CONTAGEM_STAKE_ID), true);
  });

  it('8. Datas padrão de conferências (inclusive Maio de 2027) devem sempre cair em Sexta, Sábado e Domingo reais', () => {
    const may2027 = getDefaultConferenceWeekendDates(2027, 5);
    assert.deepStrictEqual(may2027, {
      fridayDate: '2027-05-14',
      saturdayDate: '2027-05-15',
      sundayDate: '2027-05-16',
    });

    const checks = [
      { year: 2026, month: 5 },
      { year: 2026, month: 11 },
      { year: 2027, month: 5 },
      { year: 2027, month: 11 },
    ];

    for (const { year, month } of checks) {
      const conf = createConferenceWithStandardSessions(STAKE_ID, { year, month });
      const { sessions } = getStakeConferenceDetail(conf.id);

      const opening = sessions.find((s) => s.type === 'opening_event')!;
      const leadership = sessions.find((s) => s.type === 'leadership_session')!;
      const adult = sessions.find((s) => s.type === 'adult_session')!;
      const general = sessions.find((s) => s.type === 'general_session')!;

      assert.strictEqual(new Date(`${opening.date}T12:00:00`).getDay(), 5); // Sexta-feira
      assert.strictEqual(new Date(`${leadership.date}T12:00:00`).getDay(), 6); // Sábado
      assert.strictEqual(new Date(`${adult.date}T12:00:00`).getDay(), 6); // Sábado
      assert.strictEqual(new Date(`${general.date}T12:00:00`).getDay(), 0); // Domingo
    }
  });

  it('9. Preserva líder da transmissão ao re-salvar modalidade, zera onlineCount ao voltar para Sede e formata escala WhatsApp', () => {
    const sundayDate = '2026-11-15';
    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      title: 'Conferência Novembro 2026',
      year: YEAR,
      month: 11,
    });

    const generalSession = db
      .getStakeConferenceSessions(conf.id)
      .find((s) => s.type === 'general_session')!;
    generalSession.date = sundayDate;
    db.saveStakeConferenceSession(generalSession);

    // Define transmissão com líder
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u2',
      isTransmission: true,
      responsibleLeaderId: 'lead_1',
      responsibleLeaderName: 'Élder Roberto',
    });

    // Alternar/salvar novamente sem passar campos de líder NÃO deve apagar o líder
    const reSaved = saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u2',
      isTransmission: true,
    });
    assert.strictEqual(reSaved.responsibleLeaderId, 'lead_1');
    assert.strictEqual(reSaved.responsibleLeaderName, 'Élder Roberto');

    // Sincroniza domingo como transmissão -> onlineCount === 80
    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId: 'u2',
      quantity: 80,
    });
    syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(
      db.getSessions('u2').find((s) => s.sessionDate === sundayDate)?.onlineCount,
      80
    );

    // Muda para Presencial na Sede e re-sincroniza -> onlineCount deve zerar para 0
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u2',
      isTransmission: false,
    });
    syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(
      db.getSessions('u2').find((s) => s.sessionDate === sundayDate)?.onlineCount,
      0
    );

    // Limpa explicitamente o líder ao passar undefined
    const clearedLeader = saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: 'u2',
      isTransmission: true,
      responsibleLeaderId: undefined,
      responsibleLeaderName: undefined,
    });
    assert.strictEqual(clearedLeader.responsibleLeaderId, undefined);
    assert.strictEqual(clearedLeader.responsibleLeaderName, undefined);

    // Testa formatação da escala para WhatsApp
    saveConferenceAssignment({
      conferenceId: conf.id,
      type: 'Recepção',
      leaderIds: ['l1'],
      leaderNames: ['Élder Marcos'],
      notes: 'Chegar 30 min antes',
    });
    const text = formatConferenceResponsibilitiesShareText({
      conferenceTitle: conf.title,
      assignments: [
        ...getStakeConferenceDetail(conf.id).assignments,
      ],
      units: [
        { id: 'u1', name: 'Ala Barreiro' },
        { id: 'u2', name: 'Ala Eldorado' },
      ],
      transmissions: getStakeConferenceDetail(conf.id).transmissions,
    });
    assert.ok(text.includes('*Conferência Novembro 2026 — Responsabilidades e Designações*'));
    assert.ok(text.includes('Recepção:* Élder Marcos'));
    assert.ok(text.includes('_Chegar 30 min antes_'));
    assert.ok(text.includes('Ala Eldorado — Responsável: Não designado'));
    assert.ok(text.includes('*Presencial na Sede (1):* Ala Barreiro'));
  });

  it('10. Deltas aditivos, visitantes fora de unidades, sessão geral fora de domingo, legado 2x e cores duplicadas', () => {
    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      title: 'Conferência Novembro 2026',
      year: YEAR,
      month: 11,
    });
    const generalSession = db
      .getStakeConferenceSessions(conf.id)
      .find((s) => s.type === 'general_session')!;

    // Deltas aditivos acumulam sem sobrescrever e respeitam piso >= 0
    applyStakeConferenceAttendanceDeltas({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      deltas: { u1: 12, [CONFERENCE_VISITORS_UNIT_ID]: 5 },
    });
    const secondSave = applyStakeConferenceAttendanceDeltas({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      deltas: { u1: 8, [CONFERENCE_VISITORS_UNIT_ID]: -20 },
    });
    assert.strictEqual(secondSave.u1, 20);
    assert.strictEqual(secondSave[CONFERENCE_VISITORS_UNIT_ID], 0);

    // Visitantes entram no total da sessão, mas NÃO inflam unitsCount nem criam sessão de unidade
    applyStakeConferenceAttendanceDeltas({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      deltas: { [CONFERENCE_VISITORS_UNIT_ID]: 7 },
    });
    const overview = getStakeConferenceAttendanceOverview(conf.id);
    assert.strictEqual(overview.total, 27);
    assert.strictEqual(overview.unitsCount, 1);

    generalSession.date = '2026-11-15';
    db.saveStakeConferenceSession(generalSession);
    const synced = syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(synced.synced, true);
    assert.strictEqual(synced.count, 1);
    assert.strictEqual(db.getSessions(CONFERENCE_VISITORS_UNIT_ID).length, 0);

    // Sessão Geral com data em dia de semana não lança exceção no saveSession
    generalSession.date = '2026-11-14'; // Sábado
    db.saveStakeConferenceSession(generalSession);
    const nonSundaySync = syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(nonSundaySync.synced, false);

    // Registro legado que possuía numericCount === onlineCount === 95 não dobra para 190
    const legacySession = {
      id: 'legacy_conf_u2',
      unitId: 'u2',
      sessionDate: '2026-05-17',
      visitorsCount: 0,
      numericCount: 95,
      onlineCount: 95,
      status: 'completed' as const,
      notes: 'Conferência da Estaca',
      createdAt: '',
      updatedAt: '',
    };
    assert.strictEqual(getTotalParticipationCount(legacySession, []), 95);
    assert.strictEqual(
      calculateConsolidatedAttendanceForDate('2026-05-17', 'u2', [legacySession], [], []).totalParticipation,
      95
    );

    // Detecção de cores repetidas nos adesivos
    const dups = findDuplicateUnitColors(
      { u1: 'Azul', u2: 'Azul', u3: 'Verde' },
      [
        { id: 'u1', name: 'Ala Barreiro' },
        { id: 'u2', name: 'Ala Eldorado' },
        { id: 'u3', name: 'Ala Lindéia' },
      ]
    );
    assert.strictEqual(dups.length, 1);
    assert.strictEqual(dups[0].color, 'Azul');
    assert.deepStrictEqual(dups[0].unitNames, ['Ala Barreiro', 'Ala Eldorado']);
  });

  it('11. Resumo canônico da ata (hinos, oradores, preenchimento) e formatação WhatsApp da sessão', () => {
    const emptySession = {
      id: 'sess_empty',
      conferenceId: 'conf_1',
      type: 'general_session' as const,
      title: 'Sessão Geral',
      date: '2026-11-15',
      startTime: '10:00',
      createdAt: '',
      updatedAt: '',
    };
    const emptyMeta = getStakeConferenceSessionSummaryMeta(emptySession);
    assert.strictEqual(emptyMeta.hymnsCount, 0);
    assert.strictEqual(emptyMeta.speakersCount, 0);
    assert.strictEqual(emptyMeta.hasMinuteData, false);

    // Sessão com hinos canônicos (mesmo sem minuteNotes) e música especial
    const filledSession = {
      ...emptySession,
      id: 'sess_filled',
      presidingAuthority: 'Élder Silva',
      presidingAuthorityRole: 'Setenta de Área',
      conductingLeader: 'Presidente Souza',
      openingHymnNumber: 1,
      openingHymnTitle: 'A Alva Rompe',
      intermediateHymnNumber: 85,
      intermediateHymnTitle: 'Onde Encontrar a Paz',
      intermediateHymnType: 'special' as const,
      intermediatePerformer: 'Quarteto da Estaca',
      closingHymnNumber: 2,
      closingHymnTitle: 'Tal Como Um Facho',
      openingPrayer: 'Irmão Pedro',
      closingPrayer: 'Irmã Maria',
      speakersList: [
        { id: 's1', name: 'Ana Costa', role: 'Presidente das Moças', topic: 'Fé', expectedTime: '10 min', block: 'first' as const },
        { id: 's2', name: 'Élder Silva', role: 'Setenta de Área', expectedTime: '25 min', block: 'second' as const },
      ],
    };

    const filledMeta = getStakeConferenceSessionSummaryMeta(filledSession);
    assert.strictEqual(filledMeta.hymnsCount, 3);
    assert.strictEqual(filledMeta.speakersCount, 2);
    assert.strictEqual(filledMeta.hasMinuteData, true);

    const shareText = formatConferenceSessionShareText({
      conferenceTitle: 'Conferência de Novembro 2026',
      session: filledSession,
      totalAttendance: 310,
    });
    assert.ok(shareText.includes('*Sessão Geral*'));
    assert.ok(shareText.includes('15/11/2026 · 10:00'));
    assert.ok(shareText.includes('Quarteto da Estaca'));
    assert.ok(shareText.includes('1. *Ana Costa*'));
    assert.ok(shareText.includes('2. *Élder Silva*'));
    assert.ok(shareText.includes('310 participantes'));

    // Atividade de abertura com tema e organizações
    const openingShare = formatConferenceSessionShareText({
      conferenceTitle: 'Conferência de Novembro 2026',
      session: {
        id: 'sess_open',
        conferenceId: 'conf_1',
        type: 'opening_event',
        title: 'Atividade de Abertura',
        date: '2026-11-13',
        startTime: '19:30',
        activityTheme: 'Noite de Louvor',
        responsibleOrganizations: ['Rapazes', 'Moças'],
        createdAt: '',
        updatedAt: '',
      },
    });
    assert.ok(openingShare.includes('Noite de Louvor'));
    assert.ok(openingShare.includes('Rapazes, Moças'));
  });

  it('12. Sincronização deve sobrescrever sessão prévia com noSacrament=true e registros nominais residuais (ex: 2026-11-15)', () => {
    const sundayDate = '2026-11-15';
    const unitId = 'u_barreiro_test';

    // Simula sessão prévia de domingo marcada como "Sem reunião" com registros nominais residuais e visitantes
    db.saveSession(
      {
        id: 's_prev_2026_11_15',
        unitId,
        sessionDate: sundayDate,
        visitorsCount: 8,
        noSacrament: true,
        status: 'no_meeting',
        justificationReason: 'Conferência da Estaca',
        rosterSnapshot: ['m1', 'm2'],
        callListCountAtMeeting: 2,
        createdAt: '2026-11-15T10:00:00Z',
        updatedAt: '2026-11-15T10:00:00Z',
      },
      [
        {
          id: 'rec_stale_1',
          sessionId: 's_prev_2026_11_15',
          memberId: 'm1',
          present: true,
          memberNameSnapshot: 'Membro Antigo 1',
        },
        {
          id: 'rec_stale_2',
          sessionId: 's_prev_2026_11_15',
          memberId: 'm2',
          present: false,
          memberNameSnapshot: 'Membro Antigo 2',
        },
      ]
    );

    const conf = createConferenceWithStandardSessions(STAKE_ID, {
      year: YEAR,
      month: 11,
    });
    const generalSession = db
      .getStakeConferenceSessions(conf.id)
      .find((s) => s.type === 'general_session');
    assert.ok(generalSession);
    generalSession.date = sundayDate;
    db.saveStakeConferenceSession(generalSession);

    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId,
      quantity: 110,
    });
    // Outra unidade sem presença registrada (0) não deve ganhar sessão completed zerada
    saveStakeConferenceAttendance({
      conferenceId: conf.id,
      sessionId: generalSession.id,
      unitId: 'u_central_empty',
      quantity: 0,
    });

    const syncResult = syncSundayConferenceAttendance(conf.id, generalSession.id);
    assert.strictEqual(syncResult.synced, true);
    assert.strictEqual(syncResult.count, 1, 'Somente a unidade com quantidade > 0 deve ser sincronizada');

    const syncedSession = db.getSessionByDate(unitId, sundayDate);
    assert.ok(syncedSession);
    assert.strictEqual(syncedSession.status, 'completed');
    assert.strictEqual(syncedSession.noSacrament, false);
    assert.strictEqual(syncedSession.isStakeConference, true);
    assert.strictEqual(syncedSession.numericCount, 110);
    assert.strictEqual(syncedSession.visitorsCount, 0);
    assert.strictEqual(syncedSession.justificationReason, undefined);
    assert.strictEqual(syncedSession.rosterSnapshot, undefined);
    assert.strictEqual(db.getRecordsForSession(syncedSession.id).length, 0);

    assert.strictEqual(isStakeConferenceSession(syncedSession), true);
    assert.strictEqual(isNoMeeting(syncedSession), false);
    assert.strictEqual(isCompleted(syncedSession), true);
    assert.strictEqual(getTotalParticipationCount(syncedSession, []), 110);

    // Unidade com quantity=0 não deve ganhar sessão fantasma
    assert.strictEqual(db.getSessionByDate('u_central_empty', sundayDate), undefined);
  });

  it('13. Indicadores da Unidade e da Estaca devem exibir domingo de Conferência da Estaca com isStakeConference=true e sem inflar membros nominais', () => {
    const unitId = 'u1_conf_ind';
    const sundayNormal = '2026-11-08';
    const sundayConference = '2026-11-15';
    const sundayAfter = '2026-11-22';

    const members = [
      {
        id: 'm_a',
        unitId,
        fullName: 'João Silva',
        gender: 'M' as const,
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'm_b',
        unitId,
        fullName: 'Maria Souza',
        gender: 'F' as const,
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const sessions = [
      {
        id: 's_1108',
        unitId,
        sessionDate: sundayNormal,
        visitorsCount: 1,
        status: 'completed' as const,
        rosterSnapshot: ['m_a', 'm_b'],
        createdAt: '2026-11-08T10:00:00Z',
        updatedAt: '2026-11-08T10:00:00Z',
      },
      {
        id: `s_conf_c1_${unitId}`,
        unitId,
        sessionDate: sundayConference,
        visitorsCount: 0,
        numericCount: 110,
        onlineCount: 0,
        noSacrament: false,
        isStakeConference: true,
        status: 'completed' as const,
        notes: 'Frequência sincronizada da Conferência da Estaca (Sessão Geral)',
        createdAt: '2026-11-15T12:00:00Z',
        updatedAt: '2026-11-15T12:00:00Z',
      },
      {
        id: 's_1122',
        unitId,
        sessionDate: sundayAfter,
        visitorsCount: 2,
        status: 'completed' as const,
        rosterSnapshot: ['m_a', 'm_b'],
        createdAt: '2026-11-22T10:00:00Z',
        updatedAt: '2026-11-22T10:00:00Z',
      },
    ];

    const recordsBySession: Record<string, any[]> = {
      s_1108: [
        { id: 'r1', sessionId: 's_1108', memberId: 'm_a', present: true, memberNameSnapshot: 'João Silva' },
        { id: 'r2', sessionId: 's_1108', memberId: 'm_b', present: true, memberNameSnapshot: 'Maria Souza' },
      ],
      [`s_conf_c1_${unitId}`]: [],
      s_1122: [
        { id: 'r3', sessionId: 's_1122', memberId: 'm_a', present: true, memberNameSnapshot: 'João Silva' },
        { id: 'r4', sessionId: 's_1122', memberId: 'm_b', present: false, memberNameSnapshot: 'Maria Souza' },
      ],
    };

    const getRecs = (sid: string) => recordsBySession[sid] || [];
    const startD = new Date(2026, 10, 1);
    const endD = new Date(2026, 10, 30);
    const prevBounds = { start: new Date(2026, 9, 1), end: new Date(2026, 9, 31) };

    const unitAnalytics = getUnitAnalytics(
      sessions,
      [],
      sessions,
      unitId,
      startD,
      endD,
      getRecs,
      members,
      [],
      'Ala Barreiro',
      prevBounds
    );

    const unitConfRow = unitAnalytics.comparison?.rows.find((r) => r.date === sundayConference);
    assert.ok(unitConfRow?.current, 'Dia da Conferência deve existir na série dos Indicadores da Unidade');
    assert.strictEqual(unitConfRow.current.total, 110);
    assert.strictEqual(unitConfRow.current.conferencia, 110);
    assert.strictEqual(unitConfRow.current.membros, 0);
    assert.strictEqual(unitConfRow.current.isStakeConference, true);
    assert.strictEqual(unitAnalytics.summary.unique, 2, 'Não deve criar membros nominais falsos');

    const stakeResult = computeStakeAnalytics(
      {
        stakeId: STAKE_ID,
        units: [
          {
            id: unitId,
            stakeId: STAKE_ID,
            name: 'Ala Barreiro',
            active: true,
          },
        ],
        members,
        groupsByUnit: { [unitId]: [] },
        sessionsByUnit: { [unitId]: sessions },
        getRecordsForSession: getRecs,
        familiesByUnit: { [unitId]: [] },
        unitCallingsByUnit: { [unitId]: [] },
        stakeCallings: [],
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 4,
        month: 10,
      }
    );

    const stakeConfRow = stakeResult.comparison.rows.find((r) => r.date === sundayConference);
    assert.ok(stakeConfRow?.current, 'Dia da Conferência deve existir na série dos Indicadores da Estaca');
    assert.strictEqual(stakeConfRow.current.total, 110);
    assert.strictEqual(stakeConfRow.current.conferencia, 110);
    assert.strictEqual(stakeConfRow.current.isStakeConference, true);
  });
});


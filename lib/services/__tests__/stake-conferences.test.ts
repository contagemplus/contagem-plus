import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import {
  getYearlyConferences,
  createStakeConference,
  createConferenceWithStandardSessions,
  saveStakeConferenceAttendance,
  syncSundayConferenceAttendance,
  saveStakeConferenceTransmission,
  saveConferenceAssignment,
  getStakeConferenceDetail,
} from '../stake-conferences';
import { getTotalParticipationCount } from '../../analytics/core';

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

    // Valida u2 (Ala Eldorado - transmissão)
    const u2Sessions = db.getSessions('u2').filter((s) => s.sessionDate === sundayDate);
    assert.strictEqual(u2Sessions.length, 1);
    assert.strictEqual(u2Sessions[0].numericCount, 95);
    assert.strictEqual(u2Sessions[0].onlineCount, 95, 'Unidade por transmissão deve ter contagem online registrada');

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
});


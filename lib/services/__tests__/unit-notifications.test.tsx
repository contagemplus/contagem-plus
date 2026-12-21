import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '@/lib/storage';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import { setMemoryStakeUser } from '@/lib/services/access-switching';
import {
  DEFAULT_AFTER_SACRAMENT_MINUTES,
  DEFAULT_BEFORE_SACRAMENT_MINUTES,
  DEFAULT_DAILY_BIRTHDAY_TIME,
  getUnitNotificationPreferences,
  resetUnitNotificationPreferences,
  saveUnitNotificationPreferences,
} from '@/lib/services/unit-notification-preferences';
import {
  canReceiveUnitNotifications,
  evaluateUnitDailyBirthdayNotification,
  evaluateUnitSacramentAttendanceReminders,
  getSundayConferenceException,
  getTodayCallListBirthdays,
} from '@/lib/services/unit-notifications';
import UnidadeNotificacoesPage from '../../../app/(app)/unidade/notificacoes/page';

const UNIT_ID = 'u1';

describe('Notificações da Base da Unidade (/unidade/notificacoes)', () => {
  beforeEach(() => {
    db.resetDemoData();
    setMemoryStakeUser(null);
    resetUnitNotificationPreferences(UNIT_ID);
  });

  it('1. inicializa preferências padrão da unidade corretamente', () => {
    const prefs = getUnitNotificationPreferences(UNIT_ID);

    assert.equal(prefs.enabled, true);
    assert.equal(prefs.sacramentAttendance.beforeMeetingEnabled, true);
    assert.equal(
      prefs.sacramentAttendance.minutesBeforeMeeting,
      DEFAULT_BEFORE_SACRAMENT_MINUTES
    );
    assert.equal(prefs.sacramentAttendance.afterMeetingStartEnabled, true);
    assert.equal(
      prefs.sacramentAttendance.minutesAfterMeetingStart,
      DEFAULT_AFTER_SACRAMENT_MINUTES
    );
    assert.equal(prefs.dailyBirthdays.enabled, true);
    assert.equal(prefs.dailyBirthdays.time, DEFAULT_DAILY_BIRTHDAY_TIME);
    assert.equal(prefs.channels.inAppToast, true);
    assert.equal(prefs.channels.browserNotification, true);
  });

  it('2. bloqueia estritamente líderes com acesso na Estaca mesmo visitando a unidade', () => {
    const unitUser = db.getUsers().find((u) => u.role === 'unidade' && u.unitId === UNIT_ID);
    const stakeUser = db.getUsers().find((u) => u.role === 'estaca');
    assert.ok(unitUser, 'Usuário da unidade deve existir no seed');
    assert.ok(stakeUser, 'Usuário da estaca deve existir no seed');

    // Usuário normal da unidade recebe notificações
    assert.equal(canReceiveUnitNotifications(unitUser), true);

    // Usuário diretamente na role estaca não recebe
    assert.equal(canReceiveUnitNotifications(stakeUser), false);

    // Líder da Estaca visitando unidade pelo login da Estaca (com troca de unidade) NÃO recebe
    setMemoryStakeUser(stakeUser);
    assert.equal(canReceiveUnitNotifications(unitUser), false);
    setMemoryStakeUser(null);

    // Conta da Estaca ou usuário compartilhando memberId com conta ativa da Estaca NÃO recebe
    db.saveUserAccount({
      id: 'acc_stake_leader_test',
      memberId: 'm_stake_dual',
      memberName: 'Líder Duplo Acesso',
      memberUnitId: UNIT_ID,
      memberUnitName: 'Ala Teste',
      username: 'lider_estaca_duplo',
      accessArea: 'estaca',
      callingTitle: 'Membro do Sumo Conselho',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    db.saveUserAccount({
      id: 'acc_unit_dual_test',
      memberId: 'm_stake_dual',
      memberName: 'Líder Duplo Acesso',
      memberUnitId: UNIT_ID,
      memberUnitName: 'Ala Teste',
      username: 'lider_unidade_duplo',
      accessArea: 'unidade',
      callingTitle: 'Secretário',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: UNIT_ID,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    assert.equal(
      canReceiveUnitNotifications({
        id: 'u_dual_test',
        username: 'lider_unidade_duplo',
        role: 'unidade',
        unitId: UNIT_ID,
      }),
      false
    );
  });

  it('3. dispara lembretes dominicais 30 min antes e 20 min após o início da Sacramental', () => {
    const unitUser = db.getUsers().find((u) => u.role === 'unidade' && u.unitId === UNIT_ID)!;
    const profile = db.getUnitProfile(UNIT_ID)!;
    db.saveUnitProfile({
      ...profile,
      sacramentMeeting: { ...profile.sacramentMeeting, time: '09:00' },
    });

    // Segunda-feira 2026-06-08 às 08:30 -> não é domingo
    const monday = new Date(2026, 5, 8, 8, 30, 0);
    const mondayEval = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: monday,
    });
    assert.equal(mondayEval[0].shouldNotify, false);
    assert.equal(mondayEval[0].suppressedReason, 'not_sunday');

    // Domingo comum 2026-06-14 às 08:29 (antes da janela)
    const sundayBeforeWindow = new Date(2026, 5, 14, 8, 29, 0);
    const beforeWinEval = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: sundayBeforeWindow,
    });
    assert.equal(beforeWinEval[0].shouldNotify, false);
    assert.equal(beforeWinEval[0].suppressedReason, 'before_window');
    assert.equal(beforeWinEval[1].shouldNotify, false);

    // Domingo comum 2026-06-14 às 08:30 -> dispara lembrete "antes"
    const sunday830 = new Date(2026, 5, 14, 8, 30, 0);
    const eval830 = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: sunday830,
    });
    assert.equal(eval830[0].phase, 'before_meeting');
    assert.equal(eval830[0].shouldNotify, true);
    assert.equal(eval830[0].offsetMinutes, 30);
    assert.equal(eval830[1].shouldNotify, false);

    // Domingo comum 2026-06-14 às 09:20 -> dispara lembrete "depois"
    const sunday920 = new Date(2026, 5, 14, 9, 20, 0);
    const eval920 = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: sunday920,
    });
    assert.equal(eval920[0].shouldNotify, false);
    assert.equal(eval920[0].suppressedReason, 'past_before_window');
    assert.equal(eval920[1].phase, 'after_meeting_start');
    assert.equal(eval920[1].shouldNotify, true);
    assert.equal(eval920[1].offsetMinutes, 20);
  });

  it('4. respeita configuração customizada de minutos/ativação e suprime após frequência registrada', () => {
    const unitUser = db.getUsers().find((u) => u.role === 'unidade' && u.unitId === UNIT_ID)!;
    const profile = db.getUnitProfile(UNIT_ID)!;
    db.saveUnitProfile({
      ...profile,
      sacramentMeeting: { ...profile.sacramentMeeting, time: '10:00' },
    });

    saveUnitNotificationPreferences(UNIT_ID, {
      sacramentAttendance: {
        beforeMeetingEnabled: false,
        minutesBeforeMeeting: 45,
        afterMeetingStartEnabled: true,
        minutesAfterMeetingStart: 15,
      },
    });

    const sunday1015 = new Date(2026, 5, 14, 10, 15, 0);
    const evalCustom = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: sunday1015,
    });
    assert.equal(evalCustom[0].shouldNotify, false);
    assert.equal(evalCustom[0].suppressedReason, 'disabled');
    assert.equal(evalCustom[1].shouldNotify, true);
    assert.equal(evalCustom[1].offsetMinutes, 15);
    assert.equal(evalCustom[1].triggerTime, '10:15');

    // Após salvar a frequência da data, ambos são suprimidos
    db.saveSession(
      {
        id: 'sess_2026_06_14',
        unitId: UNIT_ID,
        sessionDate: '2026-06-14',
        visitorsCount: 2,
        status: 'completed',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      []
    );

    const evalAfterSave = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: sunday1015,
    });
    assert.equal(evalAfterSave[0].shouldNotify, false);
    assert.equal(evalAfterSave[0].suppressedReason, 'already_recorded');
    assert.equal(evalAfterSave[1].shouldNotify, false);
    assert.equal(evalAfterSave[1].suppressedReason, 'already_recorded');
  });

  it('5. suprime lembrete dominical em Conferência da Estaca ou Conferência Geral', () => {
    const unitUser = db.getUsers().find((u) => u.role === 'unidade' && u.unitId === UNIT_ID)!;
    const profile = db.getUnitProfile(UNIT_ID)!;
    db.saveUnitProfile({
      ...profile,
      sacramentMeeting: { ...profile.sacramentMeeting, time: '09:00' },
    });

    // Conferência Geral canônica (1º domingo de abril: 2026-04-05)
    const generalConfSunday = new Date(2026, 3, 5, 8, 35, 0);
    const generalEval = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: generalConfSunday,
    });
    assert.equal(generalEval[0].shouldNotify, false);
    assert.equal(generalEval[0].suppressedReason, 'general_conference');
    assert.equal(generalEval[1].suppressedReason, 'general_conference');

    // Conferência da Estaca cadastrada na base da Estaca para 2026-06-21
    db.saveStakeConference({
      id: 'conf_teste_jun',
      stakeId: CONTAGEM_STAKE_ID,
      title: 'Conferência da Estaca Junho',
      year: 2026,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    db.saveStakeConferenceSession({
      id: 'conf_sess_dom_jun',
      conferenceId: 'conf_teste_jun',
      type: 'general_session',
      title: 'Sessão Geral',
      date: '2026-06-21',
      startTime: '10:00',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    assert.equal(
      getSundayConferenceException(CONTAGEM_STAKE_ID, '2026-06-21')?.type,
      'stake_conference'
    );

    const stakeConfSunday = new Date(2026, 5, 21, 8, 35, 0);
    const stakeConfEval = evaluateUnitSacramentAttendanceReminders({
      unitId: UNIT_ID,
      user: unitUser,
      now: stakeConfSunday,
    });
    assert.equal(stakeConfEval[0].shouldNotify, false);
    assert.equal(stakeConfEval[0].suppressedReason, 'stake_conference');
    assert.equal(stakeConfEval[1].shouldNotify, false);
    assert.equal(stakeConfEval[1].suppressedReason, 'stake_conference');
  });

  it('6. filtra aniversariantes do dia apenas da lista de chamada, omite idade ausente e respeita horário', () => {
    const unitUser = db.getUsers().find((u) => u.role === 'unidade' && u.unitId === UNIT_ID)!;
    const targetDateIso = '2026-07-15';

    // Membro da lista de chamada COM ano de nascimento (1996 -> 30 anos)
    db.saveMember({
      id: 'm_bday_with_age',
      unitId: UNIT_ID,
      fullName: 'Ana Clara Costa',
      gender: 'F',
      birthDate: '1996-07-15',
      birthDay: 15,
      birthMonth: 7,
      birthYear: 1996,
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Membro da lista de chamada SEM ano de nascimento (idade não deve ser escrita)
    db.saveMember({
      id: 'm_bday_no_age',
      unitId: UNIT_ID,
      fullName: 'Bruno Henrique Lima',
      gender: 'M',
      birthDay: 15,
      birthMonth: 7,
      birthYear: null,
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Membro aniversariante FORA da lista de chamada (não deve aparecer)
    db.saveMember({
      id: 'm_bday_not_in_call_list',
      unitId: UNIT_ID,
      fullName: 'Carlos Eduardo Fora Lista',
      gender: 'M',
      birthDate: '1990-07-15',
      birthDay: 15,
      birthMonth: 7,
      birthYear: 1990,
      participatesInAttendance: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const list = getTodayCallListBirthdays(UNIT_ID, targetDateIso);
    const ana = list.find((item) => item.memberId === 'm_bday_with_age');
    const bruno = list.find((item) => item.memberId === 'm_bday_no_age');
    assert.ok(ana, 'Membro com idade na lista de chamada deve aparecer');
    assert.ok(bruno, 'Membro sem ano de nascimento na lista de chamada deve aparecer');
    assert.equal(ana.displayText, 'Ana Clara Costa (30 anos)');
    assert.equal(bruno.displayText, 'Bruno Henrique Lima');
    assert.ok(!list.some((item) => item.memberId === 'm_bday_not_in_call_list'));

    // Antes das 08:00 padrão -> não dispara
    const eval755 = evaluateUnitDailyBirthdayNotification({
      unitId: UNIT_ID,
      user: unitUser,
      now: new Date(2026, 6, 15, 7, 55, 0),
    });
    assert.equal(eval755.shouldNotify, false);
    assert.equal(eval755.suppressedReason, 'before_time');

    // Às 08:00 padrão -> dispara com nomes corretos e sem texto de idade para quem não tem ano
    const eval800 = evaluateUnitDailyBirthdayNotification({
      unitId: UNIT_ID,
      user: unitUser,
      now: new Date(2026, 6, 15, 8, 0, 0),
    });
    assert.equal(eval800.shouldNotify, true);
    assert.match(eval800.message, /Ana Clara Costa \(30 anos\)/);
    assert.match(eval800.message, /Bruno Henrique Lima(?! \()/);
    assert.doesNotMatch(eval800.message, /Carlos Eduardo/);
    assert.match(eval800.message, /^Aniversariantes de hoje: /);
    assert.doesNotMatch(eval800.message, /lista de chamada|adicionad/i);

    // Horário customizado para 09:30 e líder da estaca bloqueado
    saveUnitNotificationPreferences(UNIT_ID, {
      dailyBirthdays: { enabled: true, time: '09:30' },
    });
    const eval830 = evaluateUnitDailyBirthdayNotification({
      unitId: UNIT_ID,
      user: unitUser,
      now: new Date(2026, 6, 15, 8, 30, 0),
    });
    assert.equal(eval830.shouldNotify, false);
    assert.equal(eval830.suppressedReason, 'before_time');

    const eval930 = evaluateUnitDailyBirthdayNotification({
      unitId: UNIT_ID,
      user: unitUser,
      now: new Date(2026, 6, 15, 9, 30, 0),
    });
    assert.equal(eval930.shouldNotify, true);

    const stakeUser = db.getUsers().find((u) => u.role === 'estaca')!;
    setMemoryStakeUser(stakeUser);
    const evalStakeVisiting = evaluateUnitDailyBirthdayNotification({
      unitId: UNIT_ID,
      user: unitUser,
      now: new Date(2026, 6, 15, 9, 30, 0),
    });
    assert.equal(evalStakeVisiting.shouldNotify, false);
    assert.equal(evalStakeVisiting.suppressedReason, 'blocked_stake_leader');
    setMemoryStakeUser(null);
  });

  it('7. página /unidade/notificacoes, layout e cabeçalho atendem MD3 e exposição correta', () => {
    const markup = renderToStaticMarkup(<UnidadeNotificacoesPage />);
    assert.match(markup, /Notificações da Unidade/);
    assert.match(markup, /Lembrete de frequência \(Domingos\)/);
    assert.match(markup, /Aniversariantes do dia/);
    assert.match(markup, /Canais de entrega/);
    assert.doesNotMatch(markup, /\bdark:/, 'Não deve usar classes dark:* no app em modo claro');

    const topBarSource = fs.readFileSync(
      path.join(process.cwd(), 'components/layout/top-bar.tsx'),
      'utf8'
    );
    assert.match(topBarSource, /\/estaca\/notificacoes/);
    assert.match(topBarSource, /\/unidade\/notificacoes/);
    assert.match(topBarSource, /id="btn-menu-notificacoes"/);

    const unitLayoutSource = fs.readFileSync(
      path.join(process.cwd(), 'app/(app)/unidade/layout.tsx'),
      'utf8'
    );
    assert.match(unitLayoutSource, /UnitNotificationsRunner/);
  });
});

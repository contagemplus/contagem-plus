import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import ExcelJS from 'exceljs';
import { format, subDays } from 'date-fns';
import { db, DB_KEY } from '../../lib/storage';
import {
  RETROACTIVE_EXPIRATION_MS,
  createRetroactiveLink,
  listRetroactivePermissions,
  validateRetroactivePermission,
} from '../../lib/services/retroactive-attendance';
import { recordMemberUnitTransfer } from '../../lib/services/unit-history';
import { executeUnitReorganization } from '../../lib/services/unit-reorganization';
import { SacramentalMinutesService } from '../../lib/services/sacramental-minutes';
import {
  buildPersonMissionaryHistory,
  saveGuidedMeeting,
} from '../../lib/services/missionary-guided-service';
import { deleteMissionaryCoordinationMeeting } from '../../lib/services/stake-mission-coordination';
import { syncCallingToLeadership } from '../../lib/services/callings';
import {
  activateAccount,
  createPasswordResetToken,
  createPendingAccount,
  deactivateUserAccount,
  getPasswordResetByToken,
  reactivateUserAccount,
  updateUserAccount,
} from '../../lib/services/account-management';
import { getUserAccessSwitchInfo } from '../../lib/services/access-switching';
import { getCouncilPotentialAttendees } from '../../lib/services/stake-council';
import { createStakeConference } from '../../lib/services/stake-conferences';
import { getSundayConferenceException } from '../../lib/services/unit-notifications';
import { getMonthSpeakingSchedule, saveMonthSpeakingSchedule } from '../../lib/services/stake-schedules';
import { getUnitQuickSummary } from '../../lib/analytics/unit-metrics';
import { calculateParticipationAnalytics, isMemberNewConvert } from '../../lib/analytics/sacramental-indicators';
import { calculateMeetingBreakdown } from '../../lib/analytics/consolidated-attendance';
import { computeStakeAnalytics } from '../../lib/analytics/stake-metrics';
import { getQualityStats } from '../../lib/analytics/attendance-quality';
import { buildAttendanceReportData } from '../../lib/export/attendance-report-data';
import { generateAttendanceExcel } from '../../lib/export/attendance-excel';
import { getUnitReportData } from '../../lib/export/reports/unit-report';
import { getStakeReportData } from '../../lib/export/reports/stake-report';
import { buildUnitReportExcelWorkbook } from '../../lib/export/excel/generator';
import { buildStakeReportExcelWorkbook } from '../../lib/export/excel/stake-generator';
import { parseLocalDate } from '../../lib/attendance-utils';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
  UnitCalling,
  UnitGroup,
  UnitProfile,
  User,
} from '../../lib/types';
import {
  createIsolatedBrowserEnv,
  type IsolatedBrowserEnv,
  type SyntheticSeedResult,
} from './helpers/isolated-storage';

describe('Regressões Bug Hunter (01.03) — dados 100% sintéticos', () => {
  let env: IsolatedBrowserEnv;
  let seed: SyntheticSeedResult;

  beforeEach(() => {
    env = createIsolatedBrowserEnv();
    seed = env.seedSyntheticBase();
  });

  afterEach(() => {
    env.restore();
  });

  it('BH-02: RetroactivePermission expira em 48h, bloqueia reuso após used e db.getUser(unitId) não retorna estaca', () => {
    const targetSunday = seed.sundays[0];
    const created = createRetroactiveLink({
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      targetSunday,
      reason: 'Autorização sintética de teste',
    });

    const validNow = validateRetroactivePermission(created.permission.token, {
      unitId: seed.unit.id,
      targetSunday,
    });
    assert.equal(validNow.valid, true);

    const wrongUnit = validateRetroactivePermission(created.permission.token, {
      unitId: 'unit_outra',
      targetSunday,
    });
    assert.equal(wrongUnit.valid, false);
    assert.equal(wrongUnit.reason, 'unit_mismatch');

    const expiredCheck = validateRetroactivePermission(created.permission.token, {
      unitId: seed.unit.id,
      targetSunday,
      nowMs: Date.parse(created.permission.createdAt) + RETROACTIVE_EXPIRATION_MS + 1000,
    });
    assert.equal(expiredCheck.valid, false);
    assert.equal(expiredCheck.reason, 'expired');
    assert.equal(db.getRetroactivePermissionByToken(created.permission.token)?.status, 'expired');

    const listed = listRetroactivePermissions(seed.stake.id);
    assert.equal(listed[0]?.isExpired, true);

    const created2 = createRetroactiveLink({
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      targetSunday,
      reason: 'Segunda autorização',
    });
    db.markRetroactivePermissionUsed(created2.permission.token);
    const usedCheck = validateRetroactivePermission(created2.permission.token, {
      unitId: seed.unit.id,
      targetSunday,
    });
    assert.equal(usedCheck.valid, false);
    assert.equal(usedCheck.reason, 'used');

    // Conta da estaca associada a unitId não deve ser retornada por db.getUser(unitId)
    db.saveUser({
      id: 'usr_sumo_with_unit',
      username: 'sumo_sintetico',
      role: 'estaca',
      stakeId: seed.stake.id,
      unitId: 'unit_sem_usuario_proprio',
    });
    const resolvedForUnit = db.getUser('unit_sem_usuario_proprio');
    assert.notEqual(resolvedForUnit?.role, 'estaca');
  });

  it('BH-04: Histórico após transferência, OCC em set data, rollback idempotente e reorganização com grupo vinculado', () => {
    const unitB: Unit = {
      id: 'unit_synth_b',
      name: 'Ala Aurora Sintética',
      active: true,
      stakeId: seed.stake.id,
    };
    db.saveUnit(unitB);

    // Histórico após transferência: usa membro sem conta vinculada para não conflitar na reorganização abaixo
    const memberInGroup: Member = {
      ...seed.members[2],
      assignedGroupId: seed.group.id,
      unitHistory: [{ unitId: seed.unit.id, startDate: '2025-01-01' }],
    };
    db.saveMember(memberInGroup);

    // Transfere para Unit B com data posterior ao domingo histórico
    const pastSunday = seed.sundays[0];
    const laterDate = format(new Date(), 'yyyy-MM-dd');
    const transferred = recordMemberUnitTransfer(memberInGroup, unitB.id, {
      effectiveDate: laterDate,
    });
    assert.equal(transferred.assignedGroupId, undefined);
    db.saveMember(transferred, { skipFamilyCleanup: true });

    // saveSessionForUnit na unidade antiga para o domingo anterior deve aceitar o membro histórico
    const histSession: AttendanceSession = {
      id: 'sess_hist_transfer',
      unitId: seed.unit.id,
      sessionDate: pastSunday,
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const histRecord: AttendanceRecord = {
      id: 'rec_hist_transfer',
      sessionId: histSession.id,
      memberId: memberInGroup.id,
      present: true,
      memberNameSnapshot: memberInGroup.fullName,
    };
    assert.doesNotThrow(() => db.saveSessionForUnit(histSession, [histRecord], seed.unit.id));

    // set data incrementa _version e restaura memoryData em QuotaExceededError
    const rawBefore = JSON.parse(env.store.get(DB_KEY) || '{}');
    const versionBefore = rawBefore._version || 0;
    db.saveUnit({ id: 'unit_ver_bump', name: 'Ala Versão', active: true, stakeId: seed.stake.id });
    const rawAfter = JSON.parse(env.store.get(DB_KEY) || '{}');
    assert.equal(rawAfter._version, versionBefore + 1);

    env.simulateQuotaExceeded(true);
    db.saveUnit({ id: 'unit_quota_fail', name: 'Ala Quota Falha', active: true, stakeId: seed.stake.id });
    assert.equal(db.getUnit('unit_quota_fail'), undefined);
    env.simulateQuotaExceeded(false);

    // rollbackTransaction é idempotente e não mascara CONCURRENCY_CONFLICT
    assert.doesNotThrow(() => db.rollbackTransaction());

    // Reorganização transfere membro com assignedGroupId, ignora duplicados e limpa lock após erro
    const groupMember2: Member = {
      id: 'mem_reorg_no_acc',
      unitId: seed.unit.id,
      fullName: 'Membro Reorg Sem Conta',
      gender: 'M',
      ageRange: '31-45',
      participatesInAttendance: true,
      assignedGroupId: seed.group.id,
      createdAt: laterDate,
      updatedAt: laterDate,
    };
    db.saveMember(groupMember2);

    const reorg = executeUnitReorganization({
      stakeId: seed.stake.id,
      destinationUnitId: unitB.id,
      sourceUnitIds: [seed.unit.id],
      effectiveDate: laterDate,
      selectedMemberIds: [groupMember2.id, groupMember2.id, memberInGroup.id], // duplicado + já no destino
    });
    assert.equal(reorg.transferredCount, 1);
    assert.equal(db.getMember(groupMember2.id)?.unitId, unitB.id);
    assert.equal(db.getMember(groupMember2.id)?.assignedGroupId, undefined);
    assert.equal(env.store.get('contagem_plus_reorg_lock'), undefined);
  });

  it('BH-05: Escritas concorrentes em conference-forms-store.ts não perdem confirmações nem colidem tmpFile', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-store-lock-'));
    try {
      const projectRoot = path.resolve(process.cwd()).replace(/\\/g, '/');
      fs.writeFileSync(
        path.join(tmpDir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            baseUrl: projectRoot,
            paths: { '@/*': [`${projectRoot}/*`] },
          },
        })
      );
      const storeModuleUrl = pathToFileURL(
        path.resolve(process.cwd(), 'lib/server/conference-forms-store.ts')
      ).href;
      const script = `
        import { upsertServerForm, addServerResponsesBatch, readServerConferenceFormsStore } from '${storeModuleUrl}';
        const form = {
          id: 'form_conc_1',
          stakeId: 'stake_1',
          conferenceId: 'conf_1',
          title: 'Conferência Sintética',
          token: 'tok_conc_1',
          status: 'open',
          sessionsSnapshot: [],
          fields: [],
          unitNames: ['Ala Horizonte'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await upsertServerForm(form);
        await Promise.all(
          Array.from({ length: 12 }, (_, idx) =>
            addServerResponsesBatch([
              {
                id: 'resp_' + idx,
                formId: form.id,
                conferenceId: form.conferenceId,
                token: form.token,
                unitName: 'Ala Horizonte',
                memberName: 'Participante ' + idx,
                selectedSessionIds: [],
                answers: {},
                submittedAt: new Date().toISOString(),
              },
            ])
          )
        );
        const finalStore = await readServerConferenceFormsStore();
        console.log(JSON.stringify({ count: finalStore.responses.length }));
      `;
      const tsxLoaderUrl = pathToFileURL(
        path.resolve(process.cwd(), 'node_modules/tsx/dist/loader.mjs')
      ).href;
      const stdout = execFileSync(
        process.execPath,
        ['--import', tsxLoaderUrl, '--input-type=module', '-e', script],
        { cwd: tmpDir, encoding: 'utf8' }
      );
      const parsed = JSON.parse(stdout.trim().split('\n').pop() || '{}');
      assert.equal(parsed.count, 12);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('BH-08: SacramentalMinutesService impede ata duplicada no mesmo escopo/data e propaga erro de escrita', () => {
    const baseAta: SacramentalMeetingRecord = {
      id: 'ata_synth_1',
      unitId: seed.unit.id,
      date: seed.sundays[0],
      isFastAndTestimony: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      releases: [],
      sustainings: [],
      ordinations: [],
      welcomes: [],
      messages: [],
    };
    SacramentalMinutesService.save(baseAta);

    assert.throws(
      () =>
        SacramentalMinutesService.save({
          ...baseAta,
          id: 'ata_synth_2_dup',
        }),
      /Já existe uma ata sacramental/
    );

    env.simulateQuotaExceeded(true);
    assert.throws(() =>
      SacramentalMinutesService.save({
        ...baseAta,
        id: 'ata_synth_quota',
        date: seed.sundays[1],
      })
    );
    env.simulateQuotaExceeded(false);
  });

  it('BH-09: Rascunho missionário não muta ação anterior, descarte/exclusão limpa órfãs e chamado ativo não é removível', () => {
    db.saveMissionaryAction({
      id: 'act_prev_1',
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      meetingId: 'meet_prev_1',
      relatedPersonId: seed.members[0].id,
      what: 'Visita de acompanhamento',
      who: 'Líder Teste',
      when: 'Até o próximo domingo',
      status: 'planned',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const draft = saveGuidedMeeting({
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      date: seed.sundays[2],
      time: '19:30',
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [
        {
          actionId: 'act_prev_1',
          status: 'completed',
          outcome: 'achieved',
          notes: 'Alteração apenas de rascunho',
        },
      ],
      discussions: [],
      generalTopics: {},
      newActions: [
        {
          id: 'act_draft_new',
          relatedPersonId: seed.members[0].id,
          what: 'Ação temporária de rascunho',
          who: 'Líder Teste',
          when: 'Hoje',
          status: 'planned',
        },
      ],
    });

    assert.equal(db.getMissionaryAction('act_prev_1')?.status, 'planned');
    assert.equal(db.getMissionaryAction('act_prev_1')?.completedAt, undefined);

    deleteMissionaryCoordinationMeeting(seed.stake.id, draft.id);
    assert.equal(db.getMissionaryAction('act_draft_new'), undefined);

    // Chamado ativo na ala deve vir com removable: false
    const calling: UnitCalling = {
      id: 'cal_active_test',
      unitId: seed.unit.id,
      organization: 'Quórum de Élderes',
      title: 'Presidente',
      memberId: seed.members[0].id,
      memberName: seed.members[0].fullName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUnitCalling(calling);
    const history = buildPersonMissionaryHistory({
      personId: seed.members[0].id,
      category: 'novo_membro',
      covenantProgress: { callingProgressStatus: 'chamado_ativo' },
      callings: ['Presidente (Quórum de Élderes)'],
      previousMeetings: [],
      allFinalizedActions: [],
      includeFullJourney: true,
    });
    const serviceTopic = history.topics.find((t) => t.key === 'convenio_servico');
    const callingItem = serviceTopic?.items.find((i) => i.id === 'active-callings');
    assert.ok(callingItem);
    assert.equal(callingItem.removable, false);
  });

  it('BH-10/11/12: Escopo Estaca, syncCallingToLeadership, Sumo em Conselho, Reset Token e 4º domingo notificações', () => {
    db.saveStake({
      id: 'stake_outra',
      name: 'Estaca Outra Sintética',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const otherStakeUnit: Unit = {
      id: 'unit_outra_estaca',
      name: 'Ala Outra Estaca',
      active: true,
      stakeId: 'stake_outra',
    };
    db.saveUnit(otherStakeUnit);
    const conf = createStakeConference(seed.stake.id, { title: 'Conferência Isolada', year: 2026, month: 5 });
    assert.equal(conf.unitColors?.[otherStakeUnit.id], undefined);

    // syncCallingToLeadership não deve sobrescrever Presidente das Moças nem Líder da Missão
    const profile: UnitProfile = {
      unitId: seed.unit.id,
      unitType: 'ala',
      location: { city: 'Cidade Sintética' },
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_conselho',
          groupName: 'Conselho da Ala',
          positions: [
            { id: 'p_mocas', title: 'Presidente das Moças', name: 'Líder Adulta', isOpen: false },
            { id: 'p_missao', title: 'Líder da Missão da Ala', name: 'Líder Missão', isOpen: false },
          ],
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    db.saveUnitProfile(profile);

    assert.equal(
      syncCallingToLeadership(
        {
          id: 'c_jovem',
          unitId: seed.unit.id,
          organization: 'Moças',
          subtopic: 'Guardiãs da Luz',
          title: 'Presidente',
          memberId: seed.members[1].id,
          memberName: seed.members[1].fullName,
          createdAt: '',
          updatedAt: '',
        },
        profile.leadership
      ),
      false
    );
    assert.equal(
      syncCallingToLeadership(
        {
          id: 'c_assist',
          unitId: seed.unit.id,
          organization: 'Obra Missionária',
          title: 'Assistente do Líder da Missão da Ala',
          memberId: seed.members[0].id,
          memberName: seed.members[0].fullName,
          createdAt: '',
          updatedAt: '',
        },
        profile.leadership
      ),
      false
    );

    // Sumo Conselheiro não deve ser classificado como presidencia; reset token anterior deve expirar
    const sumoMember: Member = {
      id: 'mem_sumo_reg_01',
      unitId: seed.unit.id,
      fullName: 'Sumo Conselheiro Sintético',
      gender: 'M',
      ageRange: '31-45',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveMember(sumoMember);
    const { account: sumoAcc, invite } = createPendingAccount({
      memberId: sumoMember.id,
      memberName: sumoMember.fullName,
      memberUnitId: seed.unit.id,
      memberUnitName: seed.unit.name,
      username: 'sumo.reg.01',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: seed.stake.id,
    });
    // Sumo com 0 unidades não recebe todas as unidades
    const sumoUser: User = { id: sumoAcc.id, username: sumoAcc.username, role: 'estaca', stakeId: seed.stake.id };
    assert.equal(getUserAccessSwitchInfo(sumoUser).responsibleUnits.length, 0);

    activateAccount(invite.token, { email: 'sumo.reg@exemplo.com', password: 'Password123' });
    const attendees = getCouncilPotentialAttendees(seed.stake.id);
    const sumoEntry = attendees.find((a) => a.memberId === sumoMember.id);
    assert.equal(sumoEntry?.group, 'sumo_conselho');

    const firstReset = createPasswordResetToken(sumoAcc.id);
    const secondReset = createPasswordResetToken(sumoAcc.id);
    assert.equal(getPasswordResetByToken(firstReset.resetToken.token)?.resetToken.status, 'Expirado');
    assert.equal(getPasswordResetByToken(secondReset.resetToken.token)?.resetToken.status, 'Pendente');

    // Reativação de conta sem senha não pode virar active com fallback 1234
    const { account: pendingAcc } = createPendingAccount({
      memberId: seed.members[2].id,
      memberName: seed.members[2].fullName,
      memberUnitId: seed.unit.id,
      memberUnitName: seed.unit.name,
      username: 'pendente.reg',
      accessArea: 'unidade',
      callingTitle: 'Secretário da Ala',
      unitId: seed.unit.id,
      stakeId: seed.stake.id,
    });
    deactivateUserAccount(pendingAcc.id);
    reactivateUserAccount(pendingAcc.id);
    assert.equal(db.getUserAccount(pendingAcc.id)?.status, 'pending');

    // Update callingTitle na mesma unidade limpa o chamado anterior
    updateUserAccount(pendingAcc.id, { callingTitle: 'Segundo Conselheiro no Bispado' });
    assert.equal(db.getUserAccount(pendingAcc.id)?.callingTitle, 'Segundo Conselheiro no Bispado');

    // BH-12: 4º domingo de Abril/Outubro/Maio/Novembro salvo em StakeSpeakingProgram não cancela Sacramental
    saveMonthSpeakingSchedule(seed.stake.id, {
      stakeId: seed.stake.id,
      year: 2026,
      month: 4,
      monthName: 'Abril',
      date: '2026-04-26',
      formattedDate: '26 de abril',
      formattedDateWithYear: '26 de abril de 2026',
      programId: `speaking_${seed.stake.id}_2026_04`,
      status: 'published',
      specialType: 'general_conference',
      specialDescription: 'Mês de Conferência Geral — Sem discursos de 4º domingo nas unidades.',
      topics: [],
      generalNotes: '',
      assignments: [],
    });
    const fourthSundayApril = '2026-04-26';
    assert.equal(getSundayConferenceException(seed.stake.id, fourthSundayApril), null);

    // BH-12: getMonthSpeakingSchedule lê db como fonte primária após restauração
    const sched = getMonthSpeakingSchedule(seed.stake.id, 2026, 4);
    assert.equal(sched.specialType, 'general_conference');
  });

  it('BH-13/14/15/16/17: Cálculos sem NaN, fórmulas Excel, sacramental-indicators, meetingBreakdown e attendance-quality', async () => {
    const today = new Date();
    const firstDayCurMonth = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0);
    while (firstDayCurMonth.getDay() !== 0) {
      firstDayCurMonth.setDate(firstDayCurMonth.getDate() + 1);
    }
    const lastDayPrevMonth = new Date(today.getFullYear(), today.getMonth(), 0, 12, 0, 0);
    while (lastDayPrevMonth.getDay() !== 0) {
      lastDayPrevMonth.setDate(lastDayPrevMonth.getDate() - 1);
    }
    const prevMonthSunday = format(lastDayPrevMonth, 'yyyy-MM-dd');
    const curMonthSunday = format(firstDayCurMonth, 'yyyy-MM-dd');
    // Garante duas sessões válidas: 1 no mês anterior com 100 e 1 no mês atual com 0
    const sPrev: AttendanceSession = {
      id: 's_prev_zero',
      unitId: seed.unit.id,
      sessionDate: prevMonthSunday,
      status: 'completed',
      visitorsCount: 100,
      onlineCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const sCur: AttendanceSession = {
      id: 's_cur_zero',
      unitId: seed.unit.id,
      sessionDate: curMonthSunday,
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      numericCount: 25,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveSession(sPrev, []);
    db.saveSession(sCur, []);

    const quick = getUnitQuickSummary([sPrev, sCur], seed.members, () => [], { unitId: seed.unit.id });
    assert.equal(Number.isFinite(quick.previousMonthAverage), true);
    assert.equal(Number.isNaN(quick.previousMonthAverage), false);

    // BH-14: Total Consolidado da planilha de frequência aponta para a própria linha total
    const excelSunday =
      seed.sundays.find((d) => d !== prevMonthSunday && d !== curMonthSunday) ??
      seed.sundays[seed.sundays.length - 1];
    const attSession: AttendanceSession = {
      id: 's_excel_formula',
      unitId: seed.unit.id,
      sessionDate: excelSunday,
      status: 'completed',
      visitorsCount: 1,
      onlineCount: 0,
      numericCount: 10,
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const attRecords: AttendanceRecord[] = seed.members.map((m, idx) => ({
      id: `r_ex_${idx}`,
      sessionId: attSession.id,
      memberId: m.id,
      present: idx === 0,
      memberNameSnapshot: m.fullName,
      attendanceGroupSnapshot: m.attendanceGroup,
    }));
    db.saveSession(attSession, attRecords);
    const attReport = buildAttendanceReportData(attSession.id, seed.unit.id)!;
    const attBuffer = await generateAttendanceExcel(
      attReport,
      { includeNotes: false, includeNominalList: true, includePhone: false },
      seed.unit.name
    );
    const wbAtt = new ExcelJS.Workbook();
    await wbAtt.xlsx.load(attBuffer as unknown as ArrayBuffer);
    const wsResumo = wbAtt.getWorksheet('Resumo Executivo')!;
    let foundFormula = '';
    let totalRowNumber = 0;
    wsResumo.eachRow((row, rowNumber) => {
      if (row.getCell(1).value === 'Total Consolidado') {
        totalRowNumber = rowNumber;
        const val = row.getCell(4).value as { formula?: string } | null;
        foundFormula = val?.formula || '';
      }
    });
    assert.ok(totalRowNumber > 0);
    assert.equal(foundFormula, `IF(C${totalRowNumber}>0, B${totalRowNumber}/C${totalRowNumber}, 0)`);

    // BH-17: sacramental-indicators sem dupla contagem por ID vs nome e isMemberNewConvert com DD/MM/AAAA
    const mConvertBr: Member = {
      ...seed.members[0],
      baptismDate: format(subDays(new Date(), 30), 'dd/MM/yyyy'),
    };
    assert.equal(isMemberNewConvert(mConvertBr), true);
    const atas: SacramentalMeetingRecord[] = [
      {
        id: 'ata_1',
        unitId: seed.unit.id,
        date: seed.sundays[0],
        isFastAndTestimony: false,
        openingPrayer: seed.members[0].fullName,
        openingPrayerId: seed.members[0].id,
        releases: [],
        sustainings: [],
        ordinations: [],
        welcomes: [],
        messages: [],
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'ata_2',
        unitId: seed.unit.id,
        date: seed.sundays[1],
        isFastAndTestimony: false,
        openingPrayer: seed.members[0].fullName, // sem ID!
        releases: [],
        sustainings: [],
        ordinations: [],
        welcomes: [],
        messages: [],
        createdAt: '',
        updatedAt: '',
      },
    ];
    const sacPart = calculateParticipationAnalytics(atas, seed.members);
    assert.equal(sacPart.uniqueParticipantsCount, 1);

    // BH-17: calculateMeetingBreakdown não duplica sessão com groupId legado ausente de groups
    const legacyGroupSession: AttendanceSession = {
      id: 's_legacy_grp',
      unitId: seed.unit.id,
      groupId: 'grp_legado_inexistente',
      sessionDate: seed.sundays[2],
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const breakdown = calculateMeetingBreakdown(
      [legacyGroupSession],
      () => [
        {
          id: 'rl1',
          sessionId: 's_legacy_grp',
          memberId: seed.members[0].id,
          present: true,
          memberNameSnapshot: seed.members[0].fullName,
        },
      ],
      seed.members,
      [seed.group],
      seed.unit.name
    );
    const mainBreakdown = breakdown.find((b) => b.isMainMeeting);
    assert.equal(mainBreakdown?.meetingsCount ?? 0, 0);

    // BH-16: getQualityStats tolera UnitGroup sem createdAt
    const groupNoCreatedAt = { ...seed.group, createdAt: undefined as unknown as string };
    assert.doesNotThrow(() =>
      getQualityStats(
        seed.unit.id,
        [attSession],
        [attSession],
        parseLocalDate(seed.sundays[0]),
        parseLocalDate(seed.sundays[3]),
        () => attRecords,
        seed.members,
        undefined,
        [groupNoCreatedAt as UnitGroup]
      )
    );

    // BH-15/17: Stake Excel e Unit Excel compilam limpos mesmo com Conferência numérica pura e members inativos
    const unitRep = getUnitReportData(
      seed.unit.name,
      'Período Teste',
      {
        summary: { avg: 10, unique: 5, count: 1, avgDiff: 0, prevAvg: 10 },
        retention: {
          participationStats: {
            'Alta constância': [],
            'Constância variável': [],
            'Baixa constância': [],
            'Sem participação recente': [],
          },
          memberStats: {},
          membersWithoutBase: 2,
          neverAttendedCount: 0,
          neverAttendedIds: [],
          totalClassified: 0,
        },
        groupAttendance: { orgAverages: [], naoDefinidoCount: 0, classifiedPresent: 0 },
        distribution: { presencesCountArr: [], activePresencesCountArr: [], zeroPresenceCount: 0, memberIdsByCount: {} },
        evolutionChart: [{ label: '01/11', total: 100, membros: 0, amigos: 0, transmissao: 10, diffTotal: 0, diffMembros: 0, diffVisitantes: 0, diffTransmissao: 0, prevTotal: 0, prevMembros: 0, prevVisitantes: 0, prevTransmissao: 0, session: attSession, fullDate: seed.sundays[0] }],
        flowPairs: [],
        insights: { completeSundaysCount: 0, both: 0, onlyFirst: 0, onlySecond: 0, bothIds: [], onlyFirstIds: [], onlySecondIds: [], activeOnlyFirstIds: [], firstHalfCounts: {}, lastFirstHalfDate: {}, firstDates: [], secondDates: [], continuityPercent: null },
        quality: { completed: 1, noMeeting: 0, notRecorded: 0, partial: 0, expectedLocations: 1, recordedLocations: 1, avgDifference: '0', manualComparisons: 0, manualDifferenceSum: 0, sessionsWithManualCount: 0, sessionsWithNominalList: 0, completedSessions: 1, sundaysDetail: [] },
        comparison: undefined,
        previousQuality: undefined,
        previousConsolidatedResults: [],
        rosterByDate: undefined,
        alerts: { absent4PlusMembers: [], returnedMembers: [], dropMembers: [] },
        meetingBreakdown: [],
        consolidatedResults: [],
      },
      seed.members
    );
    assert.ok((unitRep.unclassifiedCount ?? 0) <= unitRep.totalMembers);

    const stakeAnalytics = computeStakeAnalytics(
      {
        stakeId: seed.stake.id,
        units: [seed.unit],
        members: seed.members,
        groupsByUnit: { [seed.unit.id]: [seed.group] },
        sessionsByUnit: { [seed.unit.id]: [attSession] },
        getRecordsForSession: () => attRecords,
        familiesByUnit: { [seed.unit.id]: [seed.family] },
        unitCallingsByUnit: {},
      },
      { year: 2026, periodType: 'year', quarter: 4, month: 11 }
    );
    const stakeRep = getStakeReportData(seed.stake.name, '2026', stakeAnalytics);
    const stakeWb = await buildStakeReportExcelWorkbook(stakeRep);
    const stakeBuf = await stakeWb.xlsx.writeBuffer();
    const unitWb = await buildUnitReportExcelWorkbook({
      unitName: seed.unit.name,
      periodLabel: '2026',
      unclassifiedCount: unitRep.unclassifiedCount ?? 0,
      summary: {
        unitName: seed.unit.name,
        periodLabel: '2026',
        totalMembers: unitRep.totalMembers,
        averageAttendance: unitRep.averageAttendance,
        averageDifference: unitRep.averageDifference ?? null,
        uniqueParticipants: unitRep.uniqueParticipants,
        totalEligibleMeetings: unitRep.totalEligibleMeetings,
        maxAttendance: 100,
        maxAttendanceDate: '01/11',
      },
      evolution: [{ dateLabel: '01/11', dateIso: seed.sundays[0], members: 0, visitors: 0, online: 10, total: 100 }],
      participants: [],
      attendanceHistory: { dates: [], records: [] },
      constancy: [],
      organizations: [],
      followUp: [],
    });
    const unitBuf = await unitWb.xlsx.writeBuffer();
    const wsEvolUnit = unitWb.getWorksheet('Evolução');
    const evolTotalCell = wsEvolUnit?.getRow(2).getCell(5).value as { formula?: string; result?: number } | undefined;
    assert.equal(evolTotalCell?.formula, 'SUM(B2:D2)+90');
    assert.equal(evolTotalCell?.result, 100);
    assert.ok(stakeBuf.byteLength > 1000);
    assert.ok(unitBuf.byteLength > 1000);
  });
});

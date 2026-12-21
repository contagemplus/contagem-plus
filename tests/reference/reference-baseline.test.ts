import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { format, startOfDay, addDays } from 'date-fns';
import { db } from '../../lib/storage';
import { evaluateNewFrequencyFlow } from '../../lib/attendance-new-flow';
import { validateSave } from '../../lib/attendance-save-flow';
import { calculateConsolidatedAttendanceForDate } from '../../lib/analytics/consolidated-attendance';
import { getUnitAnalytics } from '../../lib/analytics/unit-metrics';
import { computeStakeAnalytics } from '../../lib/analytics/stake-metrics';
import { buildAttendanceReportData } from '../../lib/export/attendance-report-data';
import { generateAttendanceExcel } from '../../lib/export/attendance-excel';
import { getUnitReportData } from '../../lib/export/reports/unit-report';
import { getStakeReportData } from '../../lib/export/reports/stake-report';
import { SacramentalMinutesService } from '../../lib/services/sacramental-minutes';
import {
  discardGuidedMeetingDraft,
  getGuidedMeetingData,
  saveGuidedMeeting,
} from '../../lib/services/missionary-guided-service';
import { createRetroactiveLink } from '../../lib/services/retroactive-attendance';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
} from '../../lib/types';
import {
  createIsolatedBrowserEnv,
  type IsolatedBrowserEnv,
  type SyntheticSeedResult,
} from './helpers/isolated-storage';

function buildSessionRecords(
  sessionId: string,
  members: Member[],
  presentIds: Set<string>
): AttendanceRecord[] {
  return members.map((m) => ({
    id: `rec_${sessionId}_${m.id}`,
    sessionId,
    memberId: m.id,
    present: presentIds.has(m.id),
    memberNameSnapshot: m.fullName,
    memberGenderSnapshot: m.gender,
    memberBirthYearSnapshot: m.birthYear ?? null,
    memberBirthMonthSnapshot: m.birthMonth ?? null,
    memberAdultOrganizationSnapshot: m.adultOrganizationManual ?? null,
    attendanceGroupSnapshot: m.attendanceGroup ?? 'Não definido',
  }));
}

describe('Linha de base 01.02 — Persistência local isolada, regras, cálculos e relatórios', () => {
  let env: IsolatedBrowserEnv;
  let seed: SyntheticSeedResult;

  beforeEach(() => {
    env = createIsolatedBrowserEnv();
    seed = env.seedSyntheticBase();
  });

  afterEach(() => {
    env.restore();
  });

  it('1. Cadastros, famílias e grupos vinculados persistem no LocalStorage real após recarga e operação repetida', () => {
    const newMember: Member = {
      id: 'mem_synth_extra',
      unitId: seed.unit.id,
      fullName: 'Membro Extra Sintético',
      gender: 'F',
      ageRange: '18-30',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.saveMember(newMember);
    // Operação repetida com mesmo ID não deve duplicar
    db.saveMember({ ...newMember, fullName: 'Membro Extra Atualizado' });
    db.saveFamily({ ...seed.family, name: 'Família Sintética Atualizada' });
    db.saveGroup({ ...seed.group, location: 'Rua Atualizada, 200' });

    env.simulateReload();

    const reloadedMembers = db.getMembers(seed.unit.id);
    const matchingExtra = reloadedMembers.filter((m) => m.id === newMember.id);
    assert.equal(matchingExtra.length, 1);
    assert.equal(matchingExtra[0].fullName, 'Membro Extra Atualizado');

    const reloadedFamilies = db.getFamilies(seed.unit.id);
    assert.equal(reloadedFamilies.length, 1);
    assert.equal(reloadedFamilies[0].name, 'Família Sintética Atualizada');

    const reloadedGroups = db.getGroupsForUnit(seed.unit.id);
    assert.equal(reloadedGroups.length, 1);
    assert.equal(reloadedGroups[0].location, 'Rua Atualizada, 200');
  });

  it('2. Fluxo de datas, frequência dominical, visitantes, consolidação e idempotência após recarga', () => {
    const targetSunday = seed.sundays[2];
    const distantSunday = seed.sundays[0];

    // Sábado (dia anterior ao domingo alvo) deve retornar not-sunday
    const saturdayStr = format(addDays(new Date(`${targetSunday}T12:00:00`), -1), 'yyyy-MM-dd');
    const nonSundayValidation = validateSave(seed.unit.id, saturdayStr, false, null);
    assert.equal(nonSundayValidation.type, 'not-sunday');

    // Avaliação de nova frequência com grupo ativo retorna select-meeting
    const flow = evaluateNewFrequencyFlow(seed.unit.id, undefined, targetSunday);
    assert.equal(flow.type, 'select-meeting');
    if (flow.type === 'select-meeting') {
      assert.equal(flow.allMeetings.length, 2);
    }

    // Salva sessão principal com visitantes anônimos + nominal + online
    const mainSession: AttendanceSession = {
      id: 'sess_synth_main_1',
      unitId: seed.unit.id,
      sessionDate: targetSunday,
      visitorsCount: 2,
      identifiedVisitorIds: [seed.friend.id],
      onlineCount: 1,
      status: 'completed',
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const mainPresent = new Set([seed.members[0].id, seed.members[1].id, seed.members[2].id]);
    db.saveSession(mainSession, buildSessionRecords(mainSession.id, seed.members, mainPresent));

    // Salva sessão no grupo vinculado na mesma data com membro designado (mem_synth_03) presente em ambos
    const groupSession: AttendanceSession = {
      id: 'sess_synth_grp_1',
      unitId: seed.unit.id,
      groupId: seed.group.id,
      sessionDate: targetSunday,
      visitorsCount: 1,
      onlineCount: 0,
      status: 'completed',
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const groupPresent = new Set([seed.members[2].id, seed.members[3].id]);
    db.saveSession(groupSession, buildSessionRecords(groupSession.id, seed.members, groupPresent));

    // Operação repetida na mesma sessão principal não deve duplicar sessão nem registros
    db.saveSession(
      { ...mainSession, notes: 'Atualização idempotente' },
      buildSessionRecords(mainSession.id, seed.members, mainPresent)
    );

    env.simulateReload();

    const unitSessions = db.getSessions(seed.unit.id);
    assert.equal(unitSessions.filter((s) => s.id === mainSession.id).length, 1);
    assert.equal(db.getRecordsForSession(mainSession.id).length, seed.members.length);

    // Tentativa de criar segunda sessão na mesma data/unidade sem isEditing bloqueia por duplicidade
    const dupCheck = validateSave(seed.unit.id, targetSunday, false, null);
    assert.equal(dupCheck.type, 'duplicate');

    // Domingo distante com domingo intermediário pendente (sundays[1]) pede confirmação, liberado com bypassDistant
    const distantCheck = validateSave(seed.unit.id, distantSunday, false, null, false);
    assert.equal(distantCheck.type, 'distant');
    const bypassCheck = validateSave(seed.unit.id, distantSunday, false, null, true);
    assert.equal(bypassCheck.type, 'valid');

    // Consolidação deduplica mem_synth_03 (presente na Ala e no Grupo): 4 membros únicos + 3 visitantes
    const consolidated = calculateConsolidatedAttendanceForDate({
      unitId: seed.unit.id,
      date: targetSunday,
      sessions: [db.getSession(mainSession.id)!, db.getSession(groupSession.id)!],
      records: (sid) => db.getRecordsForSession(sid),
      members: [...seed.members, seed.friend],
      groups: [seed.group],
    });
    assert.equal(consolidated.totalNominalPresent, 4);
    assert.equal(consolidated.totalVisitors, 3);
    assert.equal(consolidated.totalOnline, 1);
    assert.equal(consolidated.totalParticipation, 8);
  });

  it('3. Rascunho de coordenação missionária, atas sacramentais e links retroativos persistem após recarga', () => {
    // Rascunho de reunião guiada
    const draft = saveGuidedMeeting(
      {
        stakeId: seed.stake.id,
        unitId: seed.unit.id,
        date: seed.sundays[3],
        format: 'presencial',
        location: 'Sala Sintética',
        isDraft: true,
        participants: [{ name: seed.members[0].fullName, callingTitle: 'Bispo Teste', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [
          {
            what: 'Visitar membro sintético',
            who: seed.members[0].fullName,
            when: 'Próximo domingo',
            status: 'planned',
          },
        ],
        generalTopics: {},
      },
      seed.unitUser
    );

    env.simulateReload();

    const loadedDraft = db.getMissionaryCoordinationMeeting(draft.id);
    assert.ok(loadedDraft);
    assert.equal(loadedDraft.isDraft, true);

    const guidedData = getGuidedMeetingData(seed.stake.id, seed.unit.id, draft.id, seed.unitUser);
    assert.equal(guidedData.existingDraft?.id, draft.id);

    const discarded = discardGuidedMeetingDraft(seed.stake.id, draft.id, seed.unitUser);
    assert.equal(discarded, true);
    env.simulateReload();
    assert.equal(db.getMissionaryCoordinationMeeting(draft.id), undefined);

    // Ata sacramental em chave isolada + idempotência
    const ata: SacramentalMeetingRecord = {
      id: 'ata_synth_01',
      unitId: seed.unit.id,
      date: seed.sundays[3],
      unitName: seed.unit.name,
      openingHymn: 'Hino Sintético 1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    SacramentalMinutesService.save(ata);
    SacramentalMinutesService.save({ ...ata, openingHymn: 'Hino Sintético 2' });
    const atas = SacramentalMinutesService.getAll(seed.unit.id);
    assert.equal(atas.length, 1);
    assert.equal(atas[0].openingHymn, 'Hino Sintético 2');

    // Permissão retroativa
    const retro = createRetroactiveLink({
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      targetSunday: seed.sundays[1],
      reason: 'Teste de linha de base',
      originUrl: 'http://127.0.0.1:3199',
    });
    db.markRetroactivePermissionUsed(retro.permission.token);

    env.simulateReload();
    const persistedRetro = db.getRetroactivePermissionByToken(retro.permission.token);
    assert.equal(persistedRetro?.status, 'used');
  });

  it('4. Cálculos analíticos e geração real de relatório Excel funcionam com dados sintéticos', async () => {
    const d1 = seed.sundays[2];
    const d2 = seed.sundays[3];

    const s1: AttendanceSession = {
      id: 'sess_rep_1',
      unitId: seed.unit.id,
      sessionDate: d1,
      visitorsCount: 1,
      onlineCount: 1,
      status: 'completed',
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const s2: AttendanceSession = {
      id: 'sess_rep_2',
      unitId: seed.unit.id,
      sessionDate: d2,
      visitorsCount: 2,
      onlineCount: 0,
      status: 'completed',
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveSession(s1, buildSessionRecords(s1.id, seed.members, new Set([seed.members[0].id, seed.members[1].id])));
    db.saveSession(
      s2,
      buildSessionRecords(s2.id, seed.members, new Set([seed.members[0].id, seed.members[2].id, seed.members[3].id]))
    );

    const allSessions = db.getSessions(seed.unit.id);
    const startD = startOfDay(new Date(`${seed.sundays[0]}T12:00:00`));
    const endD = startOfDay(new Date(`${seed.sundays[3]}T12:00:00`));

    const unitAnalytics = getUnitAnalytics(
      allSessions,
      null,
      allSessions,
      seed.unit.id,
      startD,
      endD,
      (sid) => db.getRecordsForSession(sid),
      [...seed.members, seed.friend],
      [seed.group],
      seed.unit.name
    );

    const unitReport = getUnitReportData(
      seed.unit.name,
      'Últimas 4 semanas',
      unitAnalytics,
      [...seed.members, seed.friend]
    );
    assert.equal(unitReport.unitName, seed.unit.name);
    assert.ok(unitReport.organizations.length >= 1);

    const stakeAnalytics = computeStakeAnalytics(
      {
        stakeId: seed.stake.id,
        units: [seed.unit],
        members: [...seed.members, seed.friend],
        groupsByUnit: { [seed.unit.id]: [seed.group] },
        sessionsByUnit: { [seed.unit.id]: allSessions },
        getRecordsForSession: (sid) => db.getRecordsForSession(sid),
        familiesByUnit: { [seed.unit.id]: [seed.family] },
        unitCallingsByUnit: { [seed.unit.id]: [] },
      },
      {
        year: Number(d2.slice(0, 4)),
        periodType: 'year',
        quarter: 1,
        month: 0,
      }
    );
    const stakeReport = getStakeReportData(seed.stake.name, 'Ano atual', stakeAnalytics);
    assert.equal(stakeReport.stakeName, seed.stake.name);
    assert.equal(stakeReport.unitParticipation.length, 1);

    const attReport = buildAttendanceReportData(s2.id, seed.unit.id);
    assert.ok(attReport);
    assert.equal(attReport.participation.membersPresent, 3);
    assert.equal(attReport.participation.visitors, 2);

    const excelBuffer = await generateAttendanceExcel(
      attReport,
      { includeNotes: true, includeNominalList: true, includePhone: false },
      seed.unit.name
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelBuffer as unknown as ArrayBuffer);
    assert.ok(wb.worksheets.length >= 1);
  });

  it('5. Falha de escrita (QuotaExceededError), conflito OCC entre abas e transação aninhada preservam integridade', () => {
    const initialCount = db.getMembers(seed.unit.id).length;

    // 5a. QuotaExceededError dispara contagem_storage_error e preserva estado anterior no LocalStorage
    env.simulateQuotaExceeded(true);
    db.saveMember({
      id: 'mem_quota_fail',
      unitId: seed.unit.id,
      fullName: 'Membro Falha Quota',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    assert.equal(env.capturedStorageErrors.length >= 1, true);

    env.simulateQuotaExceeded(false);
    env.simulateReload();
    assert.equal(db.getMembers(seed.unit.id).length, initialCount);

    // 5b. Conflito OCC entre abas faz rollback e lança CONCURRENCY_CONFLICT
    db.beginTransaction();
    assert.throws(() => db.beginTransaction(), /já está em andamento/i);

    db.saveMember({
      id: 'mem_occ_abort',
      unitId: seed.unit.id,
      fullName: 'Membro Abortado OCC',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    env.simulateExternalTabBump();
    assert.throws(() => db.commitTransaction(), /CONCURRENCY_CONFLICT/);

    env.simulateReload();
    assert.equal(db.getMember('mem_occ_abort'), undefined);
    assert.equal(db.getMembers(seed.unit.id).length, initialCount);
  });
});

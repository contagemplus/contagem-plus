import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import {
  calculateAverageParticipation,
  calculateAveragePresence,
  getPhysicalPresentCount,
  getTotalParticipationCount,
} from '@/lib/analytics/core';
import { generateAttendanceExcel } from '@/lib/export/attendance-excel';
import { buildAttendanceReportData } from '@/lib/export/attendance-report-data';
import {
  assertSafeDatabaseUrl,
  parseMigrationCliArgs,
} from '@/lib/migration/cli-runner';
import { parseAndValidateMigrationBundle } from '@/lib/migration/sanitize-and-validate';
import { ConflictError } from '@/lib/repositories/types';
import { db } from '@/lib/storage';
import {
  ATTENDANCE_DRAFT_PREFIX,
  buildAttendanceDraftKey,
  clearAttendanceDraft,
  loadAttendanceDraft,
  saveAttendanceDraft,
} from '@/lib/storage/attendance-draft';
import {
  OfflineSyncEngine,
  getOutboxStorageKey,
  listOutboxItems,
} from '@/lib/sync';
import type { AttendanceRecord, AttendanceSession, Member, Unit } from '@/lib/types';
import { auditWorkspaceHygiene } from '../../scripts/verify-ai-workspace-hygiene-03.11.mjs';
import {
  createIsolatedBrowserEnv,
  type IsolatedBrowserEnv,
  type SyntheticSeedResult,
} from './helpers/isolated-storage';

const ROOT = process.cwd();

function buildRecords(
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
    attendanceGroupSnapshot: m.attendanceGroup ?? 'Não definido',
  }));
}

describe('03.12 — Simulação de domingo com membros fictícios e gate de prontidão', () => {
  let env: IsolatedBrowserEnv;
  let seed: SyntheticSeedResult;

  beforeEach(() => {
    env = createIsolatedBrowserEnv();
    seed = env.seedSyntheticBase();
  });

  afterEach(() => {
    env.restore();
  });

  it('1. rascunho dominical: autosave, restauração pós-recarga e limpeza ao salvar', () => {
    const sunday = seed.sundays[3];
    const now = Date.now();
    const key = buildAttendanceDraftKey(seed.unit.id, null);
    assert.ok(key.startsWith(ATTENDANCE_DRAFT_PREFIX));

    const saved = saveAttendanceDraft(
      key,
      {
        date: sunday,
        visitors: 3,
        numericCount: 4,
        onlineCount: 2,
        attendanceMap: {
          [seed.members[0].id]: true,
          [seed.members[1].id]: true,
          [seed.members[2].id]: false,
        },
        justifyingAbsence: false,
        textoJustificativa: '',
        addingObservation: true,
        textoObservacao: 'Rascunho dominical sintético 03.12',
      },
      now
    );
    assert.equal(saved, true);

    env.simulateReload();

    const restored = loadAttendanceDraft(key, now + 5_000);
    assert.ok(restored);
    assert.equal(restored.date, sunday);
    assert.equal(restored.visitors, 3);
    assert.equal(restored.onlineCount, 2);
    assert.equal(restored.attendanceMap[seed.members[0].id], true);
    assert.equal(restored.attendanceMap[seed.members[2].id], false);
    assert.equal(restored.textoObservacao, 'Rascunho dominical sintético 03.12');

    clearAttendanceDraft(key);
    assert.equal(loadAttendanceDraft(key, now + 10_000), null);
  });

  it('2. frequência dominical, filtros, cálculos, edição sem inflar e isolamento entre alas', () => {
    const sunday = seed.sundays[3];
    const unitBeta: Unit = {
      id: 'unit_synth_beta',
      name: 'Ala Sintética Beta',
      active: true,
      stakeId: seed.stake.id,
    };
    const memberBeta: Member = {
      id: 'mem_synth_beta_01',
      unitId: unitBeta.id,
      fullName: 'Pessoa Restrita Beta',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      memberStatus: 'membro',
      ministrationNotes: 'NOTA_PASTORAL_SECRETA_BETA',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUnit(unitBeta);
    db.saveMember(memberBeta);

    // Adiciona nota pastoral sensível a membro da ala principal para validar proteção na exportação
    db.saveMember({
      ...seed.members[0],
      ministrationNotes: 'NOTA_MINISTRACAO_CONFIDENCIAL_0312',
    });

    const unitMembers = db.getMembers(seed.unit.id);
    // Filtro por unidade nunca deve misturar membro da Ala Beta
    assert.equal(
      unitMembers.some((m) => m.id === memberBeta.id),
      false
    );

    const elders = unitMembers.filter(
      (m) => !m.isFriendOfChurch && m.attendanceGroup === 'Quórum de élderes'
    );
    const reliefSociety = unitMembers.filter(
      (m) => !m.isFriendOfChurch && m.attendanceGroup === 'Sociedade de Socorro'
    );
    assert.equal(elders.length, 1);
    assert.equal(reliefSociety.length, 1);

    const sessionId = 'sess_0312_sunday';
    const session: AttendanceSession = {
      id: sessionId,
      unitId: seed.unit.id,
      sessionDate: sunday,
      visitorsCount: 2,
      identifiedVisitorIds: [seed.friend.id],
      onlineCount: 1,
      status: 'completed',
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const presentIds = new Set([seed.members[0].id, seed.members[1].id, seed.members[3].id]);
    const records = buildRecords(sessionId, seed.members, presentIds);
    db.saveSession(session, records);

    // Edição da mesma sessão (salva novamente com mesmo ID) não pode duplicar sessão nem inflar média
    db.saveSession(
      { ...session, updatedAt: new Date().toISOString() },
      records
    );

    env.simulateReload();

    const persistedSessions = db.getSessions(seed.unit.id).filter((s) => s.id === sessionId);
    assert.equal(persistedSessions.length, 1);

    const persistedRecords = db.getRecordsForSession(sessionId);
    assert.equal(persistedRecords.length, seed.members.length);

    const physical = getPhysicalPresentCount(session, persistedRecords, unitMembers);
    const total = getTotalParticipationCount(session, persistedRecords, unitMembers);
    // 3 membros nominais presentes + 2 visitantes = 5 físico; + 1 online = 6 total
    assert.equal(physical, 5);
    assert.equal(total, 6);
    assert.equal(calculateAveragePresence([session], persistedRecords, unitMembers), 5);
    assert.equal(calculateAverageParticipation([session], persistedRecords, unitMembers), 6);
  });

  it('3. exportação autorizada (.xlsx real): números consistentes, anti-formula injection e zero notas pastorais', async () => {
    const sunday = seed.sundays[3];
    const secretNote = 'NOTA_MINISTRACAO_NAO_EXPORTAR_0312';
    const formulaName = '=CMD|"/C calc"!A0';
    const specialMember: Member = {
      id: 'mem_0312_formula',
      unitId: seed.unit.id,
      fullName: formulaName,
      gender: 'F',
      ageRange: '18-30',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      memberStatus: 'membro',
      ministrationNotes: secretNote,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveMember(specialMember);

    const sessionMembers = [...seed.members, specialMember];
    const sessionId = 'sess_0312_export';
    const session: AttendanceSession = {
      id: sessionId,
      unitId: seed.unit.id,
      sessionDate: sunday,
      visitorsCount: 2,
      onlineCount: 1,
      status: 'completed',
      rosterSnapshot: sessionMembers.map((m) => m.id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const records = buildRecords(
      sessionId,
      sessionMembers,
      new Set([seed.members[0].id, seed.members[1].id, specialMember.id])
    );
    db.saveSession(session, records);

    const report = buildAttendanceReportData(sessionId, seed.unit.id);
    assert.ok(report, 'Relatório dominical deve ser gerado para a unidade dona da sessão');
    assert.equal(report.participation.membersPresent, 3);
    assert.equal(report.participation.visitors, 2);
    assert.equal(report.participation.online, 1);
    assert.equal(report.participation.total, 6);

    // Tentativa de construir relatório usando outra unidade deve retornar null
    assert.equal(buildAttendanceReportData(sessionId, 'unit_outra_estaca'), null);

    const buffer = await generateAttendanceExcel(
      report,
      {
        includeNotes: true,
        includeNominalList: true,
        includePhone: false,
      },
      seed.unit.name
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheetNames = workbook.worksheets.map((ws) => ws.name);
    assert.ok(sheetNames.includes('Resumo Executivo'));
    assert.ok(sheetNames.includes('Presentes'));

    let foundRawFormula = false;
    let foundSecretNote = false;
    workbook.worksheets.forEach((ws) => {
      ws.eachRow((row) => {
        row.eachCell((cell) => {
          const val = String(cell.value ?? '');
          if (val.includes(secretNote)) foundSecretNote = true;
          if (val === formulaName) foundRawFormula = true;
        });
      });
    });
    assert.equal(foundSecretNote, false, 'Notas de ministração não podem vazar no Excel');
    assert.equal(foundRawFormula, false, 'Nome com "=" deve ser sanitizado contra Formula Injection');
  });

  it('4. sincronização offline: fila isolada por usuário, sanitização, retenção, replay idempotente e conflito 409', async () => {
    const userA = 'usr_0312_alfa';
    const userB = 'usr_0312_beta';
    let online = false;
    let forceConflict = false;
    let calls = 0;

    const engineA = new OfflineSyncEngine({
      userId: userA,
      storage: env.store
        ? {
            getItem: (k) => env.store.get(k) ?? null,
            setItem: (k, v) => env.store.set(k, v),
            removeItem: (k) => env.store.delete(k),
          }
        : undefined,
      transport: {
        saveAttendanceSession: async (input) => {
          calls += 1;
          if (!online) {
            throw new TypeError('Offline simulado');
          }
          if (forceConflict) {
            throw new ConflictError('Conflito de concorrencia (OCC): esperado 1, atual 2');
          }
          return {
            sessionId: `remote_${input.sessionDate}`,
            version: 2,
            recordsSaved: input.records.length,
            idempotentReplay: false,
          };
        },
        createMemberWithHistory: async () => 'remote_mem_1',
      },
    });

    const item = engineA.enqueueAttendanceSave({
      stakeId: seed.stake.id,
      unitId: seed.unit.id,
      sessionDate: seed.sundays[3],
      visitorsCount: 2,
      onlineCount: 1,
      expectedVersion: 1,
      records: [
        {
          memberId: seed.members[0].id,
          present: true,
          ministrationNotes: 'REMOVER_NO_OUTBOX',
        } as never,
      ],
    });

    // Isolamento por usuário + remoção de campos sensíveis
    const rawKeyA = getOutboxStorageKey(userA);
    assert.ok(env.store.has(rawKeyA));
    assert.equal(env.store.get(rawKeyA)?.includes('REMOVER_NO_OUTBOX'), false);
    assert.equal(listOutboxItems(userB).length, 0);

    // Offline mantém item pendente sem perda
    const offlineRes = await engineA.flush();
    assert.equal(offlineRes.retriedLater, 1);
    assert.equal(offlineRes.synced, 0);
    assert.equal(engineA.getSummary().pendingCount, 1);

    // Conflito 409 preserva item com status conflict sem sobrescrever silenciosamente
    online = true;
    forceConflict = true;
    const conflictRes = await engineA.flush();
    assert.equal(conflictRes.conflicts, 1);
    const afterConflict = engineA.listItems().find((i) => i.id === item.id);
    assert.equal(afterConflict?.status, 'conflict');
    assert.equal(afterConflict?.serverVersion, 2);

    // Resolução explícita reaplicando com versão atual + flush com sucesso
    forceConflict = false;
    engineA.resolveConflictReapplyWithVersion(item.id, 2);
    const syncedRes = await engineA.flush();
    assert.equal(syncedRes.synced, 1);
    assert.equal(engineA.getSummary().total, 0);
    assert.equal(calls, 3);
  });

  it('5. importador 02.05: travas CLI contra segredos, confirmação de destino e sanitização pré-carga', () => {
    // Bloqueio de segredos em argumentos CLI
    assert.throws(() => parseMigrationCliArgs(['--input', 'b.json', '--db-url', 'postgresql://x']), /proibido/i);
    assert.throws(() => parseMigrationCliArgs(['--input', 'b.json', '--password=x']), /proibido/i);
    assert.throws(() => parseMigrationCliArgs(['--input', 'b.json', '--token', 'x']), /proibido/i);
    assert.throws(() => parseMigrationCliArgs(['--input', 'b.json', '--apply']), /confirm-target/i);

    const dry = parseMigrationCliArgs(['--input', 'b.json']);
    assert.equal(dry.dryRun, true);

    assert.throws(
      () => assertSafeDatabaseUrl('http://invalid.example.test/db', 'proj-synth'),
      /postgresql/i
    );

    const now = '2026-12-27T12:00:00.000Z';
    const rawBundle = {
      schemaVersion: 2,
      storageVersion: 14,
      exportedAt: now,
      stake: { id: 'stake-0312', name: 'Estaca Sintética 0312', status: 'active', createdAt: now, updatedAt: now },
      units: [{ id: 'unit-0312', name: 'Ala Sintética', active: true, stakeId: 'stake-0312' }],
      groups: [],
      unitProfiles: [],
      members: [
        {
          id: 'mem-0312',
          unitId: 'unit-0312',
          fullName: 'Pessoa Sintética 0312',
          gender: 'M',
          participatesInAttendance: true,
          memberStatus: 'membro',
          createdAt: now,
          updatedAt: now,
        },
      ],
      families: [],
      unitCallings: [],
      sessions: [],
      records: [],
      auth_user: { id: 'legacy-forged' },
      passwordHash: 'legacy-stripped',
      userAccounts: [{ id: 'legacy-acc' }],
    };

    const validated = parseAndValidateMigrationBundle(rawBundle);
    assert.equal(validated.report.valid, true);
    assert.ok(validated.report.strippedForbiddenKeys.includes('auth_user'));
    assert.ok(validated.report.strippedForbiddenKeys.includes('passwordHash'));
    assert.ok(validated.report.strippedForbiddenKeys.includes('userAccounts'));
  });

  it('6. gate de documentação, evidências obrigatórias 03.12 e higiene do workspace IA', () => {
    const requiredDocs = [
      'docs/persistencia-e-migracao-02.05.md',
      'docs/integridade-transacional-02.07.md',
      'docs/infraestrutura-backup-monitoramento-03.06.md',
      'docs/pwa-design-mobile-03.07.md',
      'docs/teste-de-carga-k6-03.08.md',
      'docs/auditoria-privacidade-lgpd-03.09.md',
      'docs/auditoria-seguranca-integrada-03.10.md',
      'docs/auditoria-agentes-ia-03.11.md',
      'docs/parecer-prontidao-etapa-04-03.12.md',
      '_reversa_sdd/addenda/03.01-03.12-pos-deploy-e-prontidao.md',
      '_reversa_sdd/gaps.md',
    ];
    for (const rel of requiredDocs) {
      assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Documento obrigatório ausente: ${rel}`);
    }

    const hygiene = auditWorkspaceHygiene(ROOT, { checkGit: false });
    assert.equal(hygiene.ok, true, `Violações de higiene encontradas: ${JSON.stringify(hygiene.violations)}`);
  });
});

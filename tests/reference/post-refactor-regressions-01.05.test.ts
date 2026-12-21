import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import ExcelJS from 'exceljs';
import { db, DB_KEY, type DbData } from '../../lib/storage';
import {
  CONFIRMED_UNITS_SESSION_KEY,
  readSessionFlag,
  UNIT_NOTIFICATION_PREFS_PREFIX,
  writeSessionFlag,
} from '../../lib/storage/keys';
import { migrateDbData } from '../../lib/storage/migrations';
import { computeRecentSacramentWindow } from '../../lib/services/missionary-guided/recent-attendance';
import {
  buildWhatsAppPeopleMetaForUnit,
  getGuidedMeetingData,
  getOneTimeMilestoneLock,
} from '../../lib/services/missionary-guided-service';
import { mergeUnitCallingOptions, validateSupportDate } from '../../lib/utils/account-form';
import {
  formatAtaDate,
  resolveAtaUnitDisplay,
  SacramentalMinutesService,
} from '../../lib/services/sacramental-minutes';
import {
  getGuideCustomContent,
  removeGuideSectionOverrides,
  saveGuideCustomContent,
} from '../../lib/services/stake-sumo-guide';
import {
  getCompletedSessions,
  getNumericOnlyPhysicalFallback,
  isCompleted,
  isNoMeeting,
  isStakeConferenceSession,
} from '../../lib/analytics/core';
import * as sessionHelpers from '../../lib/analytics/session-helpers';
import {
  formatLocalDate,
  getPreviousSunday,
  isDateSunday,
  isFirstSundayOfMonth,
  parseLocalDate,
} from '../../lib/attendance-utils';
import * as localDateUtils from '../../lib/utils/local-date';
import {
  OFFICIAL_STAKE_CALLING_TEMPLATES,
  seedDefaultStakeCallings,
} from '../../lib/services/stake-leadership-callings';
import * as leadershipSeed from '../../lib/services/stake-leadership-callings-seed';
import { detectPlatform } from '../../lib/utils/platform-detector';
import { UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX } from '../../lib/services/unit-notification-preferences';
import { buildAttendanceReportData } from '../../lib/export/attendance-report-data';
import { generateAttendanceExcel } from '../../lib/export/attendance-excel';
import { computeStakeAnalytics } from '../../lib/analytics/stake-metrics';
import { getStakeReportData } from '../../lib/export/reports/stake-report';
import { buildStakeReportExcelWorkbook } from '../../lib/export/excel/stake-generator';
import { getUnitReportData } from '../../lib/export/reports/unit-report';
import { buildUnitReportExcelWorkbook } from '../../lib/export/excel/generator';
import type { AttendanceRecord, AttendanceSession } from '../../lib/types';
import {
  createIsolatedBrowserEnv,
  type IsolatedBrowserEnv,
  type SyntheticSeedResult,
} from './helpers/isolated-storage';

const DEAD_FILES_REMOVED_IN_01_04 = [
  'components/auth/AuthBrandBanner',
  'components/members/MemberAttendanceIntegrationCard',
  'components/members/MemberProfileInsightsCard',
  'components/members/MemberQuickStatsCard',
  'components/stake/council/council-meeting-unified-sheet',
  'components/stake/index',
  'components/ui/index',
  'components/unit/sacramental-minute-editor',
  'lib/analytics/member-attendance-profile',
  'lib/export/reports/index',
  'lib/services/stake-gestao-overview',
  'lib/services/stake-sumo-profiles',
];

function collectSourceFiles(roots: string[]): string[] {
  const results: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === '.next') {
          continue;
        }
        walk(fullPath);
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.d.ts')
      ) {
        results.push(fullPath);
      }
    }
  };
  for (const root of roots) {
    walk(path.resolve(process.cwd(), root));
  }
  return results;
}

function resolveImportTarget(fromFile: string, specifier: string, fileSet: Set<string>): string | null {
  let candidateBase: string | null = null;
  if (specifier.startsWith('@/')) {
    candidateBase = path.resolve(process.cwd(), specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    candidateBase = path.resolve(path.dirname(fromFile), specifier);
  }
  if (!candidateBase) return null;

  const candidates = [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    path.join(candidateBase, 'index.ts'),
    path.join(candidateBase, 'index.tsx'),
  ];
  for (const candidate of candidates) {
    const normalized = path.normalize(candidate);
    if (fileSet.has(normalized)) return normalized;
  }
  return null;
}

function findStronglyConnectedComponents(nodes: string[], adj: Map<string, string[]>): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const sccs: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      while (true) {
        const w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
        if (w === v) break;
      }
      if (scc.length > 1 || (adj.get(v) || []).includes(v)) {
        sccs.push(scc);
      }
    }
  };

  for (const n of nodes) {
    if (!indices.has(n)) strongConnect(n);
  }
  return sccs;
}

describe('Validação de regressões pós-refatoração (01.05) — dados 100% sintéticos', () => {
  let env: IsolatedBrowserEnv;
  let seed: SyntheticSeedResult;

  beforeEach(() => {
    env = createIsolatedBrowserEnv();
    seed = env.seedSyntheticBase();
  });

  afterEach(() => {
    env.restore();
  });

  it('Invariantes estruturais (01.04): 0 ciclos (SCC), 0 inversões lib->components e 0 imports de arquivos mortos', () => {
    const files = collectSourceFiles(['app', 'components', 'lib']);
    const fileSet = new Set(files.map((f) => path.normalize(f)));
    const adj = new Map<string, string[]>();
    const libToUiViolations: string[] = [];
    const deadImportViolations: string[] = [];
    const libRoot = path.normalize(path.resolve(process.cwd(), 'lib')) + path.sep;
    const componentsRoot = path.normalize(path.resolve(process.cwd(), 'components')) + path.sep;

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const info = ts.preProcessFile(source, true, true);
      const deps: string[] = [];

      for (const imp of info.importedFiles) {
        const spec = imp.fileName;
        for (const dead of DEAD_FILES_REMOVED_IN_01_04) {
          if (spec.endsWith(dead) || spec.includes(`${dead}.`)) {
            deadImportViolations.push(`${path.relative(process.cwd(), file)} -> ${spec}`);
          }
        }
        const resolved = resolveImportTarget(file, spec, fileSet);
        if (resolved) {
          deps.push(resolved);
          if (path.normalize(file).startsWith(libRoot) && resolved.startsWith(componentsRoot)) {
            libToUiViolations.push(
              `${path.relative(process.cwd(), file)} -> ${path.relative(process.cwd(), resolved)}`
            );
          }
        }
      }
      adj.set(path.normalize(file), deps);
    }

    const sccs = findStronglyConnectedComponents(Array.from(fileSet), adj);
    assert.deepEqual(deadImportViolations, [], 'Nenhum arquivo removido em 01.04 pode ser importado');
    assert.deepEqual(libToUiViolations, [], 'Nenhuma camada lib/* pode importar components/*');
    assert.deepEqual(
      sccs.map((group) => group.map((f) => path.relative(process.cwd(), f))),
      [],
      'O grafo estático deve permanecer acíclico (SCCs = 0)'
    );
  });

  it('Seam de persistência e storage (01.04): restoreRawData sem escrita dupla, syncIfExternalChanged, sessionFlag e migrateDbData', () => {
    const rawBefore = localStorage.getItem(DB_KEY);
    assert.ok(rawBefore);
    const parsedBefore = JSON.parse(rawBefore);
    const initialVersion = parsedBefore._version ?? 1;

    db.restoreRawData(parsedBefore);
    const parsedAfterRestore = JSON.parse(localStorage.getItem(DB_KEY)!);
    // set data incrementa _version exatamente uma vez (sem dupla escrita / duplo bump)
    assert.equal(parsedAfterRestore._version, initialVersion + 1);

    // Garante leitura/migração inicial estabilizada antes de simular outra aba
    db.invalidateCache();
    const normalizedVersion = db.getRawData()._version ?? 1;
    const snapshot = db.readRawSnapshot();
    assert.ok(snapshot);
    assert.equal(snapshot, localStorage.getItem(DB_KEY));

    // Simula alteração externa em outra aba
    const mutated = { ...JSON.parse(snapshot), _version: normalizedVersion + 5 };
    const mutatedRaw = JSON.stringify(mutated);
    localStorage.setItem(DB_KEY, mutatedRaw);

    const syncResult = db.syncIfExternalChanged(snapshot);
    assert.deepEqual(syncResult, { changed: true, nextRaw: mutatedRaw });
    assert.equal(db.getRawData()._version, mutated._version);
    // Segunda chamada com o snapshot atual não deve acusar mudança
    const postSyncRaw = db.readRawSnapshot();
    assert.deepEqual(db.syncIfExternalChanged(postSyncRaw), { changed: false, nextRaw: postSyncRaw });

    // Flags de sessão
    assert.equal(readSessionFlag(CONFIRMED_UNITS_SESSION_KEY), false);
    writeSessionFlag(CONFIRMED_UNITS_SESSION_KEY, true);
    assert.equal(readSessionFlag(CONFIRMED_UNITS_SESSION_KEY), true);
    writeSessionFlag(CONFIRMED_UNITS_SESSION_KEY, false);
    assert.equal(readSessionFlag(CONFIRMED_UNITS_SESSION_KEY), false);

    // Migração idempotente sem apagar dados sintéticos
    const { data: migratedData, migrated } = migrateDbData<Partial<DbData>>({
      stakes: [seed.stake],
      units: [seed.unit],
      members: seed.members,
    });
    assert.equal(migrated, true);
    assert.equal(migratedData.stakes?.length, 1);
    assert.ok(Array.isArray(migratedData.unitProfiles));
    assert.ok(Array.isArray(migratedData.groups));
    assert.ok(Array.isArray(migratedData.stakeLeadershipCallings));
    assert.equal(UNIT_NOTIFICATION_PREFS_STORAGE_PREFIX, UNIT_NOTIFICATION_PREFS_PREFIX);
  });

  it('Coordenação missionária modularizada (01.04): barrel preservado e janela de 4 domingos sem regressão', () => {
    const s1: AttendanceSession = {
      id: 'sess_m_01',
      unitId: seed.unit.id,
      sessionDate: seed.sundays[0],
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const s2NoMeeting: AttendanceSession = {
      id: 'sess_m_02_nm',
      unitId: seed.unit.id,
      sessionDate: seed.sundays[1],
      status: 'no_meeting',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const s3Main: AttendanceSession = {
      id: 'sess_m_03',
      unitId: seed.unit.id,
      sessionDate: seed.sundays[2],
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const s3GroupDup: AttendanceSession = {
      id: 'sess_m_03_grp',
      unitId: seed.unit.id,
      groupId: seed.group.id,
      sessionDate: seed.sundays[2],
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const recordsForS1: AttendanceRecord[] = [
      { id: 'rec_m_1', sessionId: s1.id, memberId: seed.members[0].id, present: true, memberNameSnapshot: seed.members[0].fullName },
      { id: 'rec_m_1b', sessionId: s1.id, memberId: seed.members[2].id, present: true, memberNameSnapshot: seed.members[2].fullName },
    ];
    const recordsForS3Main: AttendanceRecord[] = [
      { id: 'rec_m_2', sessionId: s3Main.id, memberId: seed.members[0].id, present: true, memberNameSnapshot: seed.members[0].fullName },
      { id: 'rec_m_2b', sessionId: s3Main.id, memberId: seed.members[2].id, present: true, memberNameSnapshot: seed.members[2].fullName },
    ];
    // Mesmo membro presente também na sessão de grupo da mesma data: deve contar apenas 1 vez por data
    const recordsForS3Grp: AttendanceRecord[] = [
      { id: 'rec_m_3', sessionId: s3GroupDup.id, memberId: seed.members[0].id, present: true, memberNameSnapshot: seed.members[0].fullName },
      { id: 'rec_m_3b', sessionId: s3GroupDup.id, memberId: seed.members[2].id, present: true, memberNameSnapshot: seed.members[2].fullName },
    ];

    db.saveSession(s1, recordsForS1);
    db.saveSession(s2NoMeeting, []);
    db.saveSession(s3Main, recordsForS3Main);
    db.saveSession(s3GroupDup, recordsForS3Grp);

    const win = computeRecentSacramentWindow(seed.unit.id, 4);
    // 2 datas únicas concluídas (s1 e s3; s2NoMeeting ignorada; s3 agrupada por data)
    assert.equal(win.recentSacramentWindow, 2);
    assert.equal(win.recentPresenceCountByMember.get(seed.members[0].id), 2);
    assert.equal(win.recentPresenceCountByMember.get(seed.members[2].id), 2);

    const guided = getGuidedMeetingData(seed.stake.id, seed.unit.id);
    const convertPerson = guided.recentConverts.find((p) => p.id === seed.members[2].id);
    assert.ok(convertPerson);
    assert.equal(convertPerson.recentSacramentCount, 2);
    assert.equal(convertPerson.recentSacramentWindow, 2);

    const wpMeta = buildWhatsAppPeopleMetaForUnit(seed.unit.id);
    assert.ok(Array.isArray(wpMeta));
    const member0Meta = wpMeta.find((item) => item.id === seed.members[0].id);
    assert.equal(member0Meta?.recentSacramentCount, 2);
    assert.equal(member0Meta?.recentSacramentWindow, 2);
    assert.equal(typeof getOneTimeMilestoneLock, 'function');
  });

  it('Helpers de contas, atas sacramentais e guia de atuação mantêm contrato exato após extração', () => {
    // account-form
    assert.deepEqual(validateSupportDate(''), { isValid: true, message: '' });
    assert.deepEqual(validateSupportDate('15/12/2026'), { isValid: true, message: '' });
    assert.equal(validateSupportDate('31/02/2026').isValid, false);

    const mergedOpts = mergeUnitCallingOptions(
      'Ala Horizonte Sintética',
      'full',
      ['Bispo', 'Líder Personalizado'],
      'Secretário Executivo'
    );
    assert.equal(mergedOpts[0], 'Secretário Executivo');
    assert.ok(mergedOpts.includes('Líder Personalizado'));

    // sacramental-minutes helpers
    assert.equal(formatAtaDate('2026-12-13'), '13 de dezembro de 2026');
    assert.equal(formatAtaDate('invalida'), 'invalida');

    const resolvedEmptyAla = resolveAtaUnitDisplay(
      { id: seed.unit.id, name: '' },
      { unitType: 'ala' }
    );
    assert.equal(resolvedEmptyAla.unitType, 'ala');
    assert.ok(resolvedEmptyAla.fullUnitName.length > 0);

    const resolvedRamo = resolveAtaUnitDisplay(
      { id: 'unit_ramo_synth', name: 'Ramo Esperança' },
      { unitType: 'ramo' }
    );
    assert.equal(resolvedRamo.unitType, 'ramo');
    assert.equal(resolvedRamo.fullUnitName, 'Ramo Esperança');
    assert.equal(typeof SacramentalMinutesService.getAll, 'function');

    // removeGuideSectionOverrides dispara contagem_plus_guide_updated e limpa só as chaves alvo
    saveGuideCustomContent(seed.stake.id, 'sec_a', { title: 'Título A Customizado' });
    saveGuideCustomContent(seed.stake.id, 'sec_b', { title: 'Título B Customizado' });
    let eventsFired = 0;
    const onGuideUpdated = () => {
      eventsFired += 1;
    };
    window.addEventListener('contagem_plus_guide_updated', onGuideUpdated);
    removeGuideSectionOverrides(seed.stake.id, ['sec_a']);
    window.removeEventListener('contagem_plus_guide_updated', onGuideUpdated);

    assert.equal(eventsFired, 1);
    const customAfter = getGuideCustomContent(seed.stake.id);
    assert.equal(customAfter.sec_a, undefined);
    assert.equal(customAfter.sec_b?.title, 'Título B Customizado');
  });

  it('Re-exportações de analytics, datas, chamados da estaca e detecção de plataforma preservam identidade', () => {
    assert.equal(isStakeConferenceSession, sessionHelpers.isStakeConferenceSession);
    assert.equal(isNoMeeting, sessionHelpers.isNoMeeting);
    assert.equal(isCompleted, sessionHelpers.isCompleted);
    assert.equal(getCompletedSessions, sessionHelpers.getCompletedSessions);
    assert.equal(getNumericOnlyPhysicalFallback, sessionHelpers.getNumericOnlyPhysicalFallback);

    assert.equal(parseLocalDate, localDateUtils.parseLocalDate);
    assert.equal(formatLocalDate, localDateUtils.formatLocalDate);
    assert.equal(isDateSunday, localDateUtils.isDateSunday);
    assert.equal(isFirstSundayOfMonth, localDateUtils.isFirstSundayOfMonth);
    assert.equal(getPreviousSunday, localDateUtils.getPreviousSunday);

    assert.equal(OFFICIAL_STAKE_CALLING_TEMPLATES, leadershipSeed.OFFICIAL_STAKE_CALLING_TEMPLATES);
    assert.equal(seedDefaultStakeCallings, leadershipSeed.seedDefaultStakeCallings);

    const yt = detectPlatform('https://youtu.be/exemplo-sintetico');
    assert.equal(yt.isValidUrl, true);
    assert.equal(yt.brandName, 'youtube');
  });

  it('Saídas de relatórios e exportações Excel (Frequência, Unidade e Estaca) mantêm integridade após refatoração', async () => {
    const sess: AttendanceSession = {
      id: 'sess_rep_01',
      unitId: seed.unit.id,
      sessionDate: seed.sundays[0],
      status: 'completed',
      visitorsCount: 2,
      onlineCount: 1,
      rosterSnapshot: seed.members.map((m) => m.id),
      createdAt: '',
      updatedAt: '',
    };
    const recs: AttendanceRecord[] = seed.members.map((m, idx) => ({
      id: `rec_rep_${idx}`,
      sessionId: sess.id,
      memberId: m.id,
      present: idx < 2,
      memberNameSnapshot: m.fullName,
      memberGenderSnapshot: m.gender,
      attendanceGroupSnapshot: m.attendanceGroup,
    }));
    db.saveSession(sess, recs);

    // 1. Attendance Excel
    const attReport = buildAttendanceReportData(sess.id, seed.unit.id);
    assert.ok(attReport);
    assert.equal(attReport.participation.membersPresent, 2);
    assert.equal(attReport.participation.total, 5); // 2 membros + 2 visitantes + 1 online
    const attBuffer = await generateAttendanceExcel(
      attReport,
      { includeNotes: true, includeNominalList: true, includePhone: false },
      seed.unit.name
    );
    const attBytes = new Uint8Array(attBuffer as ArrayBuffer);
    assert.equal(attBytes[0], 0x50);
    assert.equal(attBytes[1], 0x4b);

    const attWbCheck = new ExcelJS.Workbook();
    await attWbCheck.xlsx.load(attBuffer as ArrayBuffer);
    assert.ok(attWbCheck.worksheets.length >= 1);

    // 2. Unit Report & Excel
    const unitRep = getUnitReportData(
      seed.unit.name,
      'Período Sintético',
      {
        summary: { avg: 5, unique: 2, count: 1, avgDiff: 0, prevAvg: 5 },
        retention: {
          participationStats: {
            'Alta constância': [],
            'Constância variável': [],
            'Baixa constância': [],
            'Sem participação recente': [],
          },
          memberStats: {},
          membersWithoutBase: 0,
          neverAttendedCount: 0,
          neverAttendedIds: [],
          totalClassified: 2,
        },
        groupAttendance: { orgAverages: [], naoDefinidoCount: 0, classifiedPresent: 2 },
        distribution: {
          presencesCountArr: [],
          activePresencesCountArr: [],
          zeroPresenceCount: 0,
          memberIdsByCount: {},
        },
        evolutionChart: [
          {
            label: '01/11',
            total: 5,
            membros: 2,
            amigos: 2,
            transmissao: 1,
            diffTotal: 0,
            diffMembros: 0,
            diffVisitantes: 0,
            diffTransmissao: 0,
            prevTotal: 0,
            prevMembros: 0,
            prevVisitantes: 0,
            prevTransmissao: 0,
            session: sess,
            fullDate: seed.sundays[0],
          },
        ],
        flowPairs: [],
        insights: {
          completeSundaysCount: 1,
          both: 0,
          onlyFirst: 0,
          onlySecond: 0,
          bothIds: [],
          onlyFirstIds: [],
          onlySecondIds: [],
          activeOnlyFirstIds: [],
          firstHalfCounts: {},
          lastFirstHalfDate: {},
          firstDates: [],
          secondDates: [],
          continuityPercent: null,
        },
        quality: {
          completed: 1,
          noMeeting: 0,
          notRecorded: 0,
          partial: 0,
          expectedLocations: 1,
          recordedLocations: 1,
          avgDifference: '0',
          manualComparisons: 0,
          manualDifferenceSum: 0,
          sessionsWithManualCount: 0,
          sessionsWithNominalList: 1,
          completedSessions: 1,
          sundaysDetail: [],
        },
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
        maxAttendance: 5,
        maxAttendanceDate: '01/11',
      },
      evolution: [
        { dateLabel: '01/11', dateIso: seed.sundays[0], members: 2, visitors: 2, online: 1, total: 5 },
      ],
      participants: [],
      attendanceHistory: { dates: [], records: [] },
      constancy: [],
      organizations: [],
      followUp: [],
    });
    const unitBuf = await unitWb.xlsx.writeBuffer();
    assert.ok(unitBuf.byteLength > 1000);

    // 3. Stake Report & Excel
    const stakeAnalytics = computeStakeAnalytics(
      {
        stakeId: seed.stake.id,
        units: [seed.unit],
        members: seed.members,
        groupsByUnit: { [seed.unit.id]: [seed.group] },
        sessionsByUnit: { [seed.unit.id]: [sess] },
        getRecordsForSession: () => recs,
        familiesByUnit: { [seed.unit.id]: [seed.family] },
        unitCallingsByUnit: {},
      },
      { year: parseLocalDate(seed.sundays[0]).getFullYear(), periodType: 'year', quarter: 4, month: 11 }
    );
    const stakeRep = getStakeReportData(seed.stake.name, '2026', stakeAnalytics);
    const stakeWb = await buildStakeReportExcelWorkbook(stakeRep);
    const stakeBuf = await stakeWb.xlsx.writeBuffer();
    assert.ok(stakeBuf.byteLength > 1000);
  });
});

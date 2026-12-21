import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  Unit,
  UnitCalling,
  UnitFamily,
} from '../../types';
import {
  calculateAaronicPriesthoodAnalytics,
  calculateUnitCallingsAnalytics,
} from '../callings-and-priesthood';
import { calculateFamilyAttendanceSummary } from '../family-attendance';
import { calculateNewMemberRetention } from '../new-member-retention';
import { getUnitAnalytics } from '../unit-metrics';
import { computeStakeAnalytics } from '../stake-metrics';
import { generateStakeInsights, generateUnitInsights } from '../insights-engine';

const baseMember = (id: string, overrides: Partial<Member> = {}): Member => ({
  id,
  unitId: 'u1',
  fullName: `Membro ${id}`,
  gender: 'M',
  participatesInAttendance: true,
  isFriendOfChurch: false,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...overrides,
});

const session = (
  id: string,
  sessionDate: string,
  overrides: Partial<AttendanceSession> = {}
): AttendanceSession => ({
  id,
  unitId: 'u1',
  sessionDate,
  status: 'completed',
  visitorsCount: 0,
  onlineCount: 0,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

const rec = (sessionId: string, memberId: string, present = true): AttendanceRecord => ({
  id: `${sessionId}-${memberId}`,
  sessionId,
  memberId,
  memberNameSnapshot: `Membro ${memberId}`,
  present,
});

describe('Evolução Analítica dos Indicadores (Fase 1 a 4)', () => {
  it('1. calculateUnitCallingsAnalytics exclui sameAsBispo de +1 chamado e lista vagas em aberto', () => {
    const members = [
      baseMember('m-bispo', { fullName: 'André Bispo' }),
      baseMember('m-carla', { fullName: 'Carla Silva', gender: 'F' }),
      baseMember('m-sem', { fullName: 'Bruno Presente' }),
    ];

    const callings: UnitCalling[] = [
      {
        id: 'c1',
        unitId: 'u1',
        organization: 'Bispado',
        title: 'Bispo',
        memberId: 'm-bispo',
        memberName: 'André Bispo',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c2',
        unitId: 'u1',
        organization: 'Bispado',
        title: 'Presidente do Quórum de Sacerdotes',
        sameAsBispo: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c3',
        unitId: 'u1',
        organization: 'Sociedade de Socorro',
        title: 'Presidente',
        memberId: 'm-carla',
        memberName: 'Carla Silva',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c4',
        unitId: 'u1',
        organization: 'Escola Dominical',
        title: 'Professora',
        memberId: 'm-carla',
        memberName: 'Carla Silva',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c5',
        unitId: 'u1',
        organization: 'Quórum de Élderes',
        title: 'Secretário',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const memberStats = {
      'm-bispo': { presentCount: 4, totalEligible: 4 },
      'm-carla': { presentCount: 4, totalEligible: 4 },
      'm-sem': { presentCount: 3, totalEligible: 4 },
    };

    const res = calculateUnitCallingsAnalytics(callings, members, memberStats, 3);
    assert.equal(res.totalCallings, 5);
    assert.equal(res.occupiedCallings, 4);
    assert.equal(res.vacantCallings, 1);
    assert.equal(res.vacantCallingsList.length, 1);
    assert.equal(res.vacantCallingsList[0].title, 'Secretário');
    assert.equal(res.membersWithMultipleCallingsCount, 1);
    assert.equal(res.membersWithMultipleCallingsList[0].member.id, 'm-carla');
    assert.equal(res.presentWithoutCallingCount, 1);
    assert.equal(res.presentWithoutCallingList[0].id, 'm-sem');
    assert.equal(res.unmatchedOccupiedCallingsCount, 0);
  });

  it('1b. calculateUnitCallingsAnalytics normaliza acentos/espacos no match por nome e lista chamados sem vinculo', () => {
    const members = [
      baseMember('m1', { fullName: 'João Silva' }),
      baseMember('m2', { fullName: 'Maria Souza', gender: 'F' }),
    ];
    const callings: UnitCalling[] = [
      {
        id: 'c1',
        unitId: 'u1',
        organization: 'Bispado',
        title: 'Secretário',
        memberName: '  Joao   Silva ',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c2',
        unitId: 'u1',
        organization: 'Escola Dominical',
        title: 'Professor',
        memberName: 'Pessoa Externa',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const res = calculateUnitCallingsAnalytics(
      callings,
      members,
      { m1: { presentCount: 2, totalEligible: 2 }, m2: { presentCount: 2, totalEligible: 2 } },
      2
    );
    assert.equal(res.occupiedCallings, 2);
    assert.equal(res.membersWithCallingCount, 1);
    assert.equal(res.membersWithCallingList[0].member.id, 'm1');
    assert.equal(res.unmatchedOccupiedCallingsCount, 1);
    assert.equal(res.unmatchedOccupiedCallingsList.length, 1);
    assert.equal(res.unmatchedOccupiedCallingsList[0].id, 'c2');

    const stakeRes = computeStakeAnalytics(
      {
        stakeId: 'st-callings',
        units: [{ id: 'u1', name: 'Ala 1', active: true, stakeId: 'st-callings' }],
        members,
        groupsByUnit: {},
        sessionsByUnit: { u1: [] },
        getRecordsForSession: () => [],
        familiesByUnit: {},
        unitCallingsByUnit: { u1: callings },
      },
      { year: 2026, periodType: 'month', quarter: 4, month: 11 }
    );
    assert.equal(stakeRes.unitCallings.unmatchedOccupiedCallingsCount, 1);
  });

  it('2. calculateAaronicPriesthoodAnalytics filtra apenas homens não-amigos e ordena corretamente', () => {
    const res = calculateAaronicPriesthoodAnalytics([
      {
        memberId: '1',
        member: baseMember('1', { baptismDate: '2026-01-10', hasAaronicPriesthood: false }),
        fullName: 'Membro 1',
        baptismDate: '2026-01-10',
        cohort: '2026-01',
        cohortLabel: 'Jan/2026',
        cohortMonthName: 'Janeiro de 2026',
        isActive: true,
        ativo: true,
        attendedMeetingsCount: 1,
        eligibleMeetingsCount: 1,
        attendancePercentage: 100,
        lastPresenceDate: '2026-01-18',
        ultimaPresenca: '2026-01-18',
        lastPresence: null,
        history: [],
      },
      {
        memberId: '2',
        member: baseMember('2', { baptismDate: '2026-03-10', hasAaronicPriesthood: false }),
        fullName: 'Membro 2',
        baptismDate: '2026-03-10',
        cohort: '2026-03',
        cohortLabel: 'Mar/2026',
        cohortMonthName: 'Março de 2026',
        isActive: true,
        ativo: true,
        attendedMeetingsCount: 1,
        eligibleMeetingsCount: 1,
        attendancePercentage: 100,
        lastPresenceDate: '2026-03-15',
        ultimaPresenca: '2026-03-15',
        lastPresence: null,
        history: [],
      },
      {
        memberId: '3',
        member: baseMember('3', { gender: 'F', baptismDate: '2026-02-01' }),
        fullName: 'Membro 3',
        baptismDate: '2026-02-01',
        cohort: '2026-02',
        cohortLabel: 'Fev/2026',
        cohortMonthName: 'Fevereiro de 2026',
        isActive: true,
        ativo: true,
        attendedMeetingsCount: 1,
        eligibleMeetingsCount: 1,
        attendancePercentage: 100,
        lastPresenceDate: '2026-02-08',
        ultimaPresenca: '2026-02-08',
        lastPresence: null,
        history: [],
      },
    ]);

    assert.equal(res.totalMen, 2);
    assert.equal(res.withoutPriesthoodCount, 2);
    assert.equal(res.withoutPriesthoodList[0].id, '2');
  });

  it('3. calculateFamilyAttendanceSummary ignora amigo/inativo e calcula média de constância familiar', () => {
    const members = [
      baseMember('p1'),
      baseMember('p2', { gender: 'F' }),
      baseMember('amigo', { isFriendOfChurch: true }),
      baseMember('fora', { participatesInAttendance: false }),
    ];

    const families: UnitFamily[] = [
      {
        id: 'f1',
        unitId: 'u1',
        name: 'Almeida',
        leaderMemberId: 'p1',
        members: [
          { memberId: 'p1', role: 'pai' },
          { memberId: 'p2', role: 'mae' },
          { memberId: 'amigo', role: 'outro' },
          { memberId: 'fora', role: 'filho' },
        ],
        createdAt: '',
        updatedAt: '',
      },
    ];

    const summary = calculateFamilyAttendanceSummary(
      families,
      {
        p1: { presentCount: 4, totalEligible: 4 },
        p2: { presentCount: 2, totalEligible: 4 },
      },
      members
    );

    assert.equal(summary.totalFamilies, 1);
    assert.equal(summary.plenasCount, 1);
    assert.equal(summary.families[0].totalFamilyMembers, 2);
    assert.equal(summary.families[0].averageAttendanceRate, 75);
  });

  it('4. new-member-retention mantém followUp [1,2,3] e adiciona extendedFollowUp [1,2,3,6]', () => {
    const m = baseMember('nm1', { baptismDate: '2025-01-10' });
    const sessions = [session('s1', '2025-02-02', { rosterSnapshot: ['nm1'] })];
    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [m],
      sessions,
      records: [rec('s1', 'nm1', true)],
      groups: [],
      period: { startDate: '2025-01-01', endDate: '2025-08-31' },
    });

    assert.deepEqual(
      result.monthlyCohorts[0].followUp?.map((c) => c.offset),
      [1, 2, 3]
    );
    assert.deepEqual(
      result.monthlyCohorts[0].extendedFollowUp?.map((c) => c.offset),
      [1, 2, 3, 6]
    );
  });

  it('5. Unidade e Estaca expõem periodInsights com IDs, neverAttendedCount e distribution ativa', () => {
    const members = [
      baseMember('m1'),
      baseMember('m2'),
      baseMember('m3'), // elegível com 0 presenças e sem histórico prévio
    ];
    const sessions = [
      session('s1', '2026-04-05', { rosterSnapshot: ['m1', 'm2', 'm3'] }),
      session('s2', '2026-04-12', { rosterSnapshot: ['m1', 'm2', 'm3'] }),
    ];
    const recordsMap: Record<string, AttendanceRecord[]> = {
      s1: [rec('s1', 'm1', true), rec('s1', 'm2', true), rec('s1', 'm3', false)],
      s2: [rec('s2', 'm1', true), rec('s2', 'm2', false), rec('s2', 'm3', false)],
    };

    const unitRes = getUnitAnalytics(
      sessions,
      [],
      sessions,
      'u1',
      new Date(2026, 3, 1),
      new Date(2026, 3, 30),
      (id) => recordsMap[id] || [],
      members
    );

    assert.equal(unitRes.retention.neverAttendedCount, 1);
    assert.equal(unitRes.distribution.zeroPresenceCount, 1);
    assert.deepEqual(unitRes.distribution.activePresencesCountArr, [
      { count: 1, members: 1 },
      { count: 2, members: 1 },
    ]);
    assert.deepEqual(unitRes.insights?.bothIds, ['m1']);
    assert.deepEqual(unitRes.insights?.onlyFirstIds, ['m2']);
    assert.deepEqual(unitRes.insights?.activeOnlyFirstIds, ['m2']);
    assert.equal(unitRes.insights?.firstHalfCounts['m1'], 1);
    assert.equal(unitRes.insights?.lastFirstHalfDate['m2'], '2026-04-05');
    assert.equal(unitRes.insights?.completeSundaysCount, 2);
    assert.equal(unitRes.flowPairs[0].continuityRate, 50);

    const units: Unit[] = [{ id: 'u1', name: 'Ala Teste', active: true, stakeId: 'st1' }];
    const stakeRes = computeStakeAnalytics(
      {
        stakeId: 'st1',
        units,
        members,
        groupsByUnit: { u1: [] },
        sessionsByUnit: { u1: sessions },
        getRecordsForSession: (id) => recordsMap[id] || [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      { year: 2026, periodType: 'month', quarter: 2, month: 3 }
    );

    assert.equal(stakeRes.summary.completeAvg, 2);
    assert.equal(stakeRes.summary.completeSundaysCount, 2);
    assert.equal(stakeRes.constancy.neverAttendedCount, 1);
    assert.equal(stakeRes.distribution.zeroPresenceCount, 1);
    assert.deepEqual(stakeRes.periodInsights?.onlyFirstIds, ['m2']);
  });

  it('6. insights-engine gera até 3 insights priorizados e trata cenário vazio com segurança', () => {
    const emptyUnitInsights = generateUnitInsights({
      pendingLocations: 0,
      observedSundays: 0,
      dropRecentCount: 0,
      withoutPriesthoodCount: 0,
      presentWithoutCallingCount: 0,
    });
    assert.equal(emptyUnitInsights.length, 0);

    const richUnitInsights = generateUnitInsights({
      pendingLocations: 2,
      hasPendingBannerAbove: true,
      observedSundays: 4,
      periodInsights: {
        onlyFirst: 4,
        activeOnlyFirstCount: 4,
        completeSundaysCount: 4,
        continuityPercent: 60,
      },
      dropRecentCount: 3,
      withoutPriesthoodCount: 2,
      presentWithoutCallingCount: 8,
    });
    assert.equal(richUnitInsights.length, 2);
    assert.deepEqual(
      richUnitInsights.map((i) => i.id),
      ['unit-period-halves', 'unit-callings-opportunity']
    );

    const shortPeriodInsights = generateUnitInsights({
      pendingLocations: 1,
      hasPendingBannerAbove: false,
      observedSundays: 2,
      periodInsights: {
        onlyFirst: 4,
        activeOnlyFirstCount: 4,
        completeSundaysCount: 2,
        continuityPercent: 50,
      },
      presentWithoutCallingCount: 0,
    });
    assert.deepEqual(
      shortPeriodInsights.map((i) => i.id),
      ['unit-coverage-pending']
    );

    const stakeRes = computeStakeAnalytics(
      {
        stakeId: 'st-empty',
        units: [{ id: 'u1', name: 'Ala A', active: true, stakeId: 'st-empty' }],
        members: [],
        groupsByUnit: {},
        sessionsByUnit: { u1: [] },
        getRecordsForSession: () => [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      { year: 2026, periodType: 'month', quarter: 2, month: 3 }
    );
    const emptyStakeInsights = generateStakeInsights(stakeRes, { hasPendingBannerAbove: false });
    assert.ok(Array.isArray(emptyStakeInsights));
    assert.ok(
      !emptyStakeInsights.some(
        (i) => i.id === 'stake-drop-concentration' || i.id === 'stake-aaronic-awaiting'
      )
    );
  });
});

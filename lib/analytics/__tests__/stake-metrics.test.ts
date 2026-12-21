import { describe, it } from 'node:test';
import assert from 'node:assert';
import { computeStakeAnalytics } from '../stake-metrics';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  StakeCalling,
  Unit,
  UnitCalling,
  UnitFamily,
  UnitGroup,
} from '../../types';

describe('Stake Metrics (Indicadores Consolidados da Estaca)', () => {
  const units: Unit[] = [
    { id: 'u-centro', name: 'Ala Centro', active: true, stakeId: 'stake-1' },
    { id: 'u-norte', name: 'Ala Norte', active: true, stakeId: 'stake-1' },
    { id: 'u-antiga', name: 'Ala Antiga', active: false, stakeId: 'stake-1' },
  ];

  const groupsByUnit: Record<string, UnitGroup[]> = {
    'u-centro': [
      {
        id: 'grp-centro-1',
        name: 'Grupo Sul',
        responsibleUnitId: 'u-centro',
        dayOfWeek: 'Domingo',
        time: '18:00',
        location: 'Salão Sul',
        status: 'active',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    'u-norte': [],
    'u-antiga': [],
  };

  it('deduplica membros transferidos e grupos vinculados na média e nos distintos da Estaca', () => {
    // Membro m1 estava na Ala Centro e foi transferido para Ala Norte, comparecendo nas duas ou em domingos distintos
    const members: Member[] = [
      {
        id: 'm1',
        unitId: 'u-norte',
        fullName: 'Carlos Transferido',
        gender: 'M',
        ageRange: '31-45',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2025-01-01',
        updatedAt: '2026-08-01',
      },
      {
        id: 'm2',
        unitId: 'u-centro',
        fullName: 'Maria Centro',
        gender: 'F',
        ageRange: '31-45',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2025-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'm3',
        unitId: 'u-norte',
        fullName: 'Ana Norte',
        gender: 'F',
        ageRange: '12-17',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2025-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'm-friend',
        unitId: 'u-centro',
        fullName: 'Visitante Amigo',
        gender: 'M',
        participatesInAttendance: true,
        isFriendOfChurch: true,
        createdAt: '2026-07-01',
        updatedAt: '2026-07-01',
      },
    ];

    const sessionsByUnit: Record<string, AttendanceSession[]> = {
      'u-centro': [
        {
          id: 's-c-main-1',
          unitId: 'u-centro',
          sessionDate: '2026-08-02',
          status: 'completed',
          visitorsCount: 2,
          onlineCount: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 's-c-grp-1',
          unitId: 'u-centro',
          groupId: 'grp-centro-1',
          sessionDate: '2026-08-02',
          status: 'completed',
          visitorsCount: 1,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [
        {
          id: 's-n-main-1',
          unitId: 'u-norte',
          sessionDate: '2026-08-02',
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 's-n-main-2',
          unitId: 'u-norte',
          sessionDate: '2026-08-09',
          status: 'completed',
          visitorsCount: 1,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-antiga': [],
    };

    const recordsBySession: Record<string, AttendanceRecord[]> = {
      // Domingo 02/08: m1 presente na Ala Centro E no Grupo Sul E na Ala Norte -> deve contar 1 única vez!
      's-c-main-1': [
        { id: 'r1', sessionId: 's-c-main-1', memberId: 'm1', present: true, memberNameSnapshot: 'Carlos Transferido' },
        { id: 'r2', sessionId: 's-c-main-1', memberId: 'm2', present: true, memberNameSnapshot: 'Maria Centro' },
        { id: 'r3', sessionId: 's-c-main-1', memberId: 'm-friend', present: true, memberNameSnapshot: 'Visitante Amigo' },
      ],
      's-c-grp-1': [
        { id: 'r4', sessionId: 's-c-grp-1', memberId: 'm2', present: true, memberNameSnapshot: 'Maria Centro' },
      ],
      's-n-main-1': [
        { id: 'r5', sessionId: 's-n-main-1', memberId: 'm1', present: true, memberNameSnapshot: 'Carlos Transferido' },
        { id: 'r6', sessionId: 's-n-main-1', memberId: 'm3', present: true, memberNameSnapshot: 'Ana Norte' },
      ],
      // Domingo 09/08: apenas Ala Norte lançou (incompleto na Estaca)
      's-n-main-2': [
        { id: 'r7', sessionId: 's-n-main-2', memberId: 'm1', present: true, memberNameSnapshot: 'Carlos Transferido' },
        { id: 'r8', sessionId: 's-n-main-2', memberId: 'm3', present: false, memberNameSnapshot: 'Ana Norte' },
      ],
    };

    const result = computeStakeAnalytics(
      {
        stakeId: 'stake-1',
        units,
        members,
        groupsByUnit,
        sessionsByUnit,
        getRecordsForSession: (id) => recordsBySession[id] || [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 3,
        month: 7, // Agosto (0-indexed)
      }
    );

    // Ala Antiga (inativa sem sessões no período) não entra no escopo
    assert.strictEqual(result.unitsInScope.length, 2);
    assert.strictEqual(result.activeUnitsCount, 2);

    // 02/08: 3 nominais únicos (m1, m2, m3) + 3 visitantes (2+1+0) + 2 online (1+0+1) = 8
    // 09/08: 1 nominal único (m1) + 1 visitante + 0 online = 2
    // Média da Estaca = (8 + 2) / 2 = 5
    assert.strictEqual(result.summary.sundaysCount, 2);
    assert.strictEqual(result.summary.avg, 5);
    // Distintos na Estaca = 3 (m1, m2, m3 — m-friend ignorado como amigo da igreja, m1 deduplicado)
    assert.strictEqual(result.summary.unique, 3);
    // 09/08 teve apenas 1 de 2 unidades registradas -> 1 domingo incompleto
    assert.strictEqual(result.summary.incompleteSundaysCount, 1);

    // Ordem alfabética na lista de unidades e sinalização de grupo vinculado em Ala Centro
    assert.deepStrictEqual(
      result.unitBreakdown.map((u) => u.unitName),
      ['Ala Centro', 'Ala Norte']
    );
    assert.strictEqual(result.unitBreakdown[0].hasLinkedGroups, true);
    assert.strictEqual(result.unitBreakdown[1].hasLinkedGroups, false);

    // Evolução possui cobertura por ponto
    assert.strictEqual(result.evolutionChart.length, 2);
    assert.strictEqual(result.evolutionChart[0].Total, 8);
    assert.strictEqual(result.evolutionChart[0].recordedUnitsCount, 2);
    assert.strictEqual(result.evolutionChart[0].isIncomplete, false);
    assert.strictEqual(result.evolutionChart[1].Total, 2);
    assert.strictEqual(result.evolutionChart[1].recordedUnitsCount, 1);
    assert.strictEqual(result.evolutionChart[1].isIncomplete, true);
  });

  it('preserva histórico de unidade inativa quando há sessões dela no período filtrado', () => {
    const sessionsByUnit: Record<string, AttendanceSession[]> = {
      'u-centro': [
        {
          id: 's-c-1',
          unitId: 'u-centro',
          sessionDate: '2026-05-03',
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [],
      'u-antiga': [
        {
          id: 's-a-1',
          unitId: 'u-antiga',
          sessionDate: '2026-05-03',
          status: 'completed',
          visitorsCount: 3,
          onlineCount: 0,
          numericCount: 10,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const result = computeStakeAnalytics(
      {
        stakeId: 'stake-1',
        units,
        members: [],
        groupsByUnit,
        sessionsByUnit,
        getRecordsForSession: () => [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      {
        year: 2026,
        periodType: 'quarter',
        quarter: 2,
        month: 4,
      }
    );

    assert.strictEqual(result.hasInactiveUnitsInPeriod, true);
    assert.ok(result.unitsInScope.some((u) => u.id === 'u-antiga'));
    assert.strictEqual(result.unitBreakdown.find((u) => u.unitId === 'u-antiga')?.isActive, false);
  });

  it('consolida retenção de membros novos, sacerdócio aarônico, famílias, chamados e organizações', () => {
    const today = new Date();
    const recentSessionDate = new Date(today.getFullYear(), today.getMonth(), 2)
      .toISOString()
      .slice(0, 10);
    const recentBaptism = new Date(today.getFullYear(), today.getMonth() - 2, 10)
      .toISOString()
      .slice(0, 10);

    const members: Member[] = [
      {
        id: 'nm-1',
        unitId: 'u-centro',
        fullName: 'Lucas Novo',
        gender: 'M',
        ageRange: '18-30',
        adultOrganizationManual: 'elders_quorum',
        baptismDate: recentBaptism,
        hasAaronicPriesthood: true,
        aaronicPriesthoodDate: recentSessionDate,
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: recentBaptism,
        updatedAt: recentBaptism,
      },
      {
        id: 'nm-2',
        unitId: 'u-norte',
        fullName: 'Pedro Novo',
        gender: 'M',
        ageRange: '18-30',
        adultOrganizationManual: 'elders_quorum',
        baptismDate: recentBaptism,
        hasAaronicPriesthood: false,
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: recentBaptism,
        updatedAt: recentBaptism,
      },
      {
        id: 'm-ss',
        unitId: 'u-centro',
        fullName: 'Julia Socorro',
        gender: 'F',
        ageRange: '31-45',
        adultOrganizationManual: 'relief_society',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2024-01-01',
        updatedAt: '2024-01-01',
      },
    ];

    const sessionsByUnit: Record<string, AttendanceSession[]> = {
      'u-centro': [
        {
          id: 'sc-1',
          unitId: 'u-centro',
          sessionDate: recentSessionDate,
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [
        {
          id: 'sn-1',
          unitId: 'u-norte',
          sessionDate: recentSessionDate,
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-antiga': [],
    };

    const recordsBySession: Record<string, AttendanceRecord[]> = {
      'sc-1': [
        { id: 'r1', sessionId: 'sc-1', memberId: 'nm-1', present: true, memberNameSnapshot: 'Lucas Novo', attendanceGroupSnapshot: 'Quórum de élderes' },
        { id: 'r2', sessionId: 'sc-1', memberId: 'm-ss', present: true, memberNameSnapshot: 'Julia Socorro', attendanceGroupSnapshot: 'Sociedade de Socorro' },
      ],
      'sn-1': [
        { id: 'r3', sessionId: 'sn-1', memberId: 'nm-2', present: false, memberNameSnapshot: 'Pedro Novo', attendanceGroupSnapshot: 'Quórum de élderes' },
      ],
    };

    const familiesByUnit: Record<string, UnitFamily[]> = {
      'u-centro': [
        {
          id: 'fam-1',
          unitId: 'u-centro',
          name: 'Novo',
          leaderMemberId: 'nm-1',
          members: [
            { memberId: 'nm-1', role: 'pai' },
            { memberId: 'm-ss', role: 'mae' },
          ],
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [],
    };

    const unitCallingsByUnit: Record<string, UnitCalling[]> = {
      'u-centro': [
        {
          id: 'cal-1',
          unitId: 'u-centro',
          organization: 'Bispado',
          title: 'Bispo',
          memberId: 'nm-1',
          memberName: 'Lucas Novo',
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'cal-2',
          unitId: 'u-centro',
          organization: 'Escola Dominical',
          title: 'Presidente',
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [],
    };

    const stakeCallings: StakeCalling[] = [
      {
        id: 'sc-active',
        stakeId: 'stake-1',
        organizationId: 'org-1',
        memberId: 'nm-1',
        title: 'Sumo Conselheiro',
        status: 'active',
        createdAt: '',
      },
    ];

    const result = computeStakeAnalytics(
      {
        stakeId: 'stake-1',
        units,
        members,
        groupsByUnit,
        sessionsByUnit,
        getRecordsForSession: (id) => recordsBySession[id] || [],
        familiesByUnit,
        unitCallingsByUnit,
        stakeCallings,
      },
      {
        year: today.getFullYear(),
        periodType: 'month',
        quarter: Math.floor(today.getMonth() / 3) + 1,
        month: today.getMonth(),
      }
    );

    // Retenção: 2 batizados (nm-1 ativo, nm-2 inativo) => 50%
    assert.strictEqual(result.newMemberRetention.totalBaptized, 2);
    assert.strictEqual(result.newMemberRetention.activeCount, 1);
    assert.strictEqual(result.newMemberRetention.inactiveCount, 1);
    assert.strictEqual(result.newMemberRetention.retentionRate, 50);
    assert.strictEqual(result.newMemberRetention.units.length, 2);

    // Sacerdócio Aarônico: 2 homens (1 com, 1 aguardando) => 50%
    assert.strictEqual(result.aaronicPriesthood.totalMen, 2);
    assert.strictEqual(result.aaronicPriesthood.withPriesthoodCount, 1);
    assert.strictEqual(result.aaronicPriesthood.withoutPriesthoodCount, 1);
    assert.strictEqual(result.aaronicPriesthood.percentage, 50);

    // Famílias: 1 família plena (nm-1 e m-ss presentes)
    assert.strictEqual(result.familyAttendance.totalFamilies, 1);
    assert.strictEqual(result.familyAttendance.plenasCount, 1);
    assert.strictEqual(result.familyAttendance.plenasPercentage, 100);

    // Chamados: 1 ocupado de 2 (50%), 1 presente sem chamado (m-ss), 1 chamado ativo na Estaca
    assert.strictEqual(result.unitCallings.totalCallings, 2);
    assert.strictEqual(result.unitCallings.occupiedCallings, 1);
    assert.strictEqual(result.unitCallings.vacantCallings, 1);
    assert.strictEqual(result.unitCallings.occupancyRate, 50);
    assert.strictEqual(result.unitCallings.presentWithoutCallingCount, 1);
    assert.strictEqual(result.unitCallings.stakeActiveCallingsCount, 1);

    // Organizações: Sociedade de Socorro 100% (1/1), Quórum de Élderes 50% (1/2)
    const ss = result.organizationAttendance.items.find(
      (i) => i.originalName === 'Sociedade de Socorro'
    );
    const qe = result.organizationAttendance.items.find(
      (i) => i.originalName === 'Quórum de élderes'
    );
    assert.strictEqual(ss?.percent, 100);
    assert.strictEqual(qe?.percent, 50);
  });

  it('respeita filtro de unidade específica (selectedUnitId) e allowedUnitIds', () => {
    const members: Member[] = [
      {
        id: 'm1',
        unitId: 'u-centro',
        fullName: 'Membro Centro',
        gender: 'M',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2025-01-01',
        updatedAt: '2025-01-01',
      },
      {
        id: 'm2',
        unitId: 'u-norte',
        fullName: 'Membro Norte',
        gender: 'F',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '2025-01-01',
        updatedAt: '2025-01-01',
      },
    ];

    const sessionsByUnit: Record<string, AttendanceSession[]> = {
      'u-centro': [
        {
          id: 'sc-1',
          unitId: 'u-centro',
          sessionDate: '2026-08-02',
          status: 'completed',
          visitorsCount: 0,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-norte': [
        {
          id: 'sn-1',
          unitId: 'u-norte',
          sessionDate: '2026-08-02',
          status: 'completed',
          visitorsCount: 5,
          onlineCount: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'u-antiga': [],
    };

    const recordsBySession: Record<string, AttendanceRecord[]> = {
      'sc-1': [{ id: 'r1', sessionId: 'sc-1', memberId: 'm1', present: true, memberNameSnapshot: 'Membro Centro' }],
      'sn-1': [{ id: 'r2', sessionId: 'sn-1', memberId: 'm2', present: true, memberNameSnapshot: 'Membro Norte' }],
    };

    const result = computeStakeAnalytics(
      {
        stakeId: 'stake-1',
        units,
        members,
        groupsByUnit,
        sessionsByUnit,
        getRecordsForSession: (id) => recordsBySession[id] || [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 3,
        month: 7,
        selectedUnitId: 'u-centro',
        allowedUnitIds: ['u-centro'],
      }
    );

    assert.strictEqual(result.isSingleUnitFilter, true);
    assert.strictEqual(result.selectedUnit?.id, 'u-centro');
    assert.strictEqual(result.summary.avg, 1);
    assert.strictEqual(result.summary.unique, 1);
    assert.strictEqual(result.unitBreakdown.length, 1);
  });
});

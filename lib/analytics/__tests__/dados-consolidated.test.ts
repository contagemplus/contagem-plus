import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getUnitAnalytics } from '../unit-metrics';
import { calculateConsolidatedAttendanceForDate, getConsolidatedPeriodResults, calculateMeetingBreakdown } from '../consolidated-attendance';
import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';

describe('Dados da Unidade - Presença Consolidada', () => {
  const members: Member[] = [
    { id: 'm-joao', fullName: 'João Silva', unitId: 'u-barreiro', gender: 'M', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
    { id: 'm-pedro', fullName: 'Pedro Santos', unitId: 'u-barreiro', gender: 'M', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
    { id: 'm-maria', fullName: 'Maria Souza', unitId: 'u-barreiro', gender: 'F', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
    { id: 'm-ana', fullName: 'Ana Lima', unitId: 'u-barreiro', gender: 'F', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
  ];

  const groupOlhos: UnitGroup = {
    id: 'grp-olhos',
    responsibleUnitId: 'u-barreiro',
    name: "Grupo Olhos d'Água",
    dayOfWeek: 'Domingo',
    time: '18:00',
    location: 'Capela',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  it('Cenário 1: Unidade sem grupos (ex: Ala Eldorado) - Mantém exatamente igual e sem seções adicionais', () => {
    const eldoradoMembers: Member[] = [
      { id: 'm-e1', fullName: 'Carlos', unitId: 'u-eldorado', gender: 'M', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
      { id: 'm-e2', fullName: 'Fernanda', unitId: 'u-eldorado', gender: 'F', participatesInAttendance: true, isFriendOfChurch: false, createdAt: '', updatedAt: '' },
    ];

    const s1: AttendanceSession = {
      id: 'sess-eld-1',
      unitId: 'u-eldorado',
      sessionDate: '2026-09-06',
      status: 'completed',
      visitorsCount: 2,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const s2: AttendanceSession = {
      id: 'sess-eld-2',
      unitId: 'u-eldorado',
      sessionDate: '2026-09-13',
      status: 'completed',
      visitorsCount: 1,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const recordsMap: Record<string, AttendanceRecord[]> = {
      'sess-eld-1': [
        { id: 'r1', sessionId: 'sess-eld-1', memberId: 'm-e1', present: true, memberNameSnapshot: 'Carlos' },
        { id: 'r2', sessionId: 'sess-eld-1', memberId: 'm-e2', present: true, memberNameSnapshot: 'Fernanda' },
      ],
      'sess-eld-2': [
        { id: 'r3', sessionId: 'sess-eld-2', memberId: 'm-e1', present: true, memberNameSnapshot: 'Carlos' },
        { id: 'r4', sessionId: 'sess-eld-2', memberId: 'm-e2', present: false, memberNameSnapshot: 'Fernanda' },
      ],
    };

    const analytics = getUnitAnalytics(
      [s1, s2],
      null,
      [s1, s2],
      'u-eldorado',
      new Date(2026, 8, 1),
      new Date(2026, 8, 30),
      (sessionId) => recordsMap[sessionId] || [],
      eldoradoMembers,
      [] // Sem grupos!
    );

    // Reuniões realizadas = 2
    assert.strictEqual(analytics.summary.count, 2);
    // Domingo 1: 2 membros + 2 visitantes = 4. Domingo 2: 1 membro + 1 visitante = 2. Média = (4 + 2) / 2 = 3
    assert.strictEqual(analytics.summary.avg, 3);
    assert.strictEqual(analytics.summary.unique, 2);
    // Sem grupos vinculados: meetingBreakdown deve ser vazio
    assert.deepStrictEqual(analytics.meetingBreakdown, []);
    // Gráfico de evolução com 2 pontos
    assert.strictEqual(analytics.evolutionChart.length, 2);
  });

  it('Cenário 2: Ala com Grupo (ex: Ala Barreiro + Grupo Olhos d Agua) - Deduplica João e conta pessoas únicas', () => {
    // Domingo 2026-09-06
    // 10h: Ala Barreiro (sess-main-1) -> João e Pedro presentes, 1 visitante
    // 18h: Grupo Olhos d'Água (sess-grp-1) -> João e Maria presentes, 1 visitante
    const sMain: AttendanceSession = {
      id: 'sess-main-1',
      unitId: 'u-barreiro',
      sessionDate: '2026-09-06',
      status: 'completed',
      visitorsCount: 1,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const sGroup: AttendanceSession = {
      id: 'sess-grp-1',
      unitId: 'u-barreiro',
      groupId: 'grp-olhos',
      sessionDate: '2026-09-06',
      status: 'completed',
      visitorsCount: 1,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const recordsMap: Record<string, AttendanceRecord[]> = {
      'sess-main-1': [
        { id: 'r1', sessionId: 'sess-main-1', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' },
        { id: 'r2', sessionId: 'sess-main-1', memberId: 'm-pedro', present: true, memberNameSnapshot: 'Pedro' },
        { id: 'r3', sessionId: 'sess-main-1', memberId: 'm-maria', present: false, memberNameSnapshot: 'Maria' },
        { id: 'r4', sessionId: 'sess-main-1', memberId: 'm-ana', present: false, memberNameSnapshot: 'Ana' },
      ],
      'sess-grp-1': [
        { id: 'r5', sessionId: 'sess-grp-1', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' },
        { id: 'r6', sessionId: 'sess-grp-1', memberId: 'm-pedro', present: false, memberNameSnapshot: 'Pedro' },
        { id: 'r7', sessionId: 'sess-grp-1', memberId: 'm-maria', present: true, memberNameSnapshot: 'Maria' },
        { id: 'r8', sessionId: 'sess-grp-1', memberId: 'm-ana', present: false, memberNameSnapshot: 'Ana' },
      ],
    };

    const analytics = getUnitAnalytics(
      [sMain, sGroup],
      null,
      [sMain, sGroup],
      'u-barreiro',
      new Date(2026, 8, 1),
      new Date(2026, 8, 30),
      (sessionId) => recordsMap[sessionId] || [],
      members,
      [groupOlhos],
      'Ala Barreiro'
    );

    // 1 domingo realizado
    assert.strictEqual(analytics.summary.count, 1);

    // Pessoas nominais únicas: João (1), Pedro (1), Maria (1) = 3 membros!
    // NÃO deve contar 4 (João em ambos)
    assert.strictEqual(analytics.summary.unique, 3);

    // Participação total do domingo:
    // 3 membros nominais únicos + 1 visitante Ala + 1 visitante Grupo = 5 pessoas presentes
    // NÃO deve ser 6
    assert.strictEqual(analytics.summary.avg, 5);

    // Gráfico de evolução deve conter 1 ponto para o domingo consolidado
    assert.strictEqual(analytics.evolutionChart.length, 1);
    assert.strictEqual(analytics.evolutionChart[0].membros, 3);
    assert.strictEqual(analytics.evolutionChart[0].amigos, 2);
    assert.strictEqual(analytics.evolutionChart[0].total, 5);

    // Detalhamento por reunião deve manter os registros brutos de cada reunião
    assert.strictEqual(analytics.meetingBreakdown.length, 2);

    const mainBreakdown = analytics.meetingBreakdown.find((b) => b.isMainMeeting);
    assert.ok(mainBreakdown);
    assert.strictEqual(mainBreakdown.name, 'Ala Barreiro');
    assert.strictEqual(mainBreakdown.meetingsCount, 1);
    assert.strictEqual(mainBreakdown.totalNominalRecords, 2); // João + Pedro
    assert.strictEqual(mainBreakdown.averageAttendance, 3); // 2 membros + 1 visitante

    const groupBreakdown = analytics.meetingBreakdown.find((b) => b.id === 'grp-olhos');
    assert.ok(groupBreakdown);
    assert.strictEqual(groupBreakdown.name, "Grupo Olhos d'Água");
    assert.strictEqual(groupBreakdown.meetingsCount, 1);
    assert.strictEqual(groupBreakdown.totalNominalRecords, 2); // João + Maria
    assert.strictEqual(groupBreakdown.averageAttendance, 3); // 2 membros + 1 visitante
  });

  it('Cenário 3: Maria presente apenas no grupo - Conta na presença única da unidade', () => {
    const sMain: AttendanceSession = {
      id: 'sess-main-2',
      unitId: 'u-barreiro',
      sessionDate: '2026-09-13',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const sGroup: AttendanceSession = {
      id: 'sess-grp-2',
      unitId: 'u-barreiro',
      groupId: 'grp-olhos',
      sessionDate: '2026-09-13',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const recordsMap: Record<string, AttendanceRecord[]> = {
      'sess-main-2': [
        { id: 'r1', sessionId: 'sess-main-2', memberId: 'm-joao', present: false, memberNameSnapshot: 'João' },
        { id: 'r2', sessionId: 'sess-main-2', memberId: 'm-pedro', present: false, memberNameSnapshot: 'Pedro' },
        { id: 'r3', sessionId: 'sess-main-2', memberId: 'm-maria', present: false, memberNameSnapshot: 'Maria' },
      ],
      'sess-grp-2': [
        { id: 'r4', sessionId: 'sess-grp-2', memberId: 'm-joao', present: false, memberNameSnapshot: 'João' },
        { id: 'r5', sessionId: 'sess-grp-2', memberId: 'm-pedro', present: false, memberNameSnapshot: 'Pedro' },
        { id: 'r6', sessionId: 'sess-grp-2', memberId: 'm-maria', present: true, memberNameSnapshot: 'Maria' }, // Apenas Maria no grupo
      ],
    };

    const res = calculateConsolidatedAttendanceForDate(
      '2026-09-13',
      'u-barreiro',
      [sMain, sGroup],
      (id) => recordsMap[id] || [],
      members,
      [groupOlhos]
    );

    assert.strictEqual(res.totalNominalPresent, 1);
    assert.deepStrictEqual(res.uniquePresentMemberIds, ['m-maria']);
    assert.strictEqual(res.members['m-maria'].present, true);
    assert.strictEqual(res.members['m-maria'].selectedGroupId, 'grp-olhos');
    assert.strictEqual(res.members['m-maria'].attributionReason, 'unassigned_group');
  });

  it('Cenário 4: Grupo encerrado com histórico - Dados antigos continuam consolidados', () => {
    const inactiveGroup: UnitGroup = {
      ...groupOlhos,
      status: 'inactive',
    };

    const sMain: AttendanceSession = {
      id: 'sess-old-main',
      unitId: 'u-barreiro',
      sessionDate: '2026-02-01',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const sGroup: AttendanceSession = {
      id: 'sess-old-grp',
      unitId: 'u-barreiro',
      groupId: 'grp-olhos',
      sessionDate: '2026-02-01',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const recordsMap: Record<string, AttendanceRecord[]> = {
      'sess-old-main': [
        { id: 'r1', sessionId: 'sess-old-main', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' },
      ],
      'sess-old-grp': [
        { id: 'r2', sessionId: 'sess-old-grp', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' },
        { id: 'r3', sessionId: 'sess-old-grp', memberId: 'm-maria', present: true, memberNameSnapshot: 'Maria' },
      ],
    };

    const analytics = getUnitAnalytics(
      [sMain, sGroup],
      null,
      [sMain, sGroup],
      'u-barreiro',
      new Date(2026, 1, 1),
      new Date(2026, 1, 28),
      (id) => recordsMap[id] || [],
      members,
      [inactiveGroup],
      'Ala Barreiro'
    );

    assert.strictEqual(analytics.summary.count, 1);
    assert.strictEqual(analytics.summary.unique, 2); // João + Maria
    assert.strictEqual(analytics.summary.avg, 2);
  });

  it('Cenário 5: Constância e Retenção por domingo - Não infla eligibleCount para membros com múltiplas reuniões', () => {
    // 2 domingos: 2026-09-06 e 2026-09-13
    // Em ambos os domingos houve Ala e Grupo.
    // João foi em todas as reuniões (4 sessões no total, mas apenas 2 domingos).
    const s1Main: AttendanceSession = { id: 's1-m', unitId: 'u-barreiro', sessionDate: '2026-09-06', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' };
    const s1Grp: AttendanceSession = { id: 's1-g', unitId: 'u-barreiro', groupId: 'grp-olhos', sessionDate: '2026-09-06', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' };
    const s2Main: AttendanceSession = { id: 's2-m', unitId: 'u-barreiro', sessionDate: '2026-09-13', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' };
    const s2Grp: AttendanceSession = { id: 's2-g', unitId: 'u-barreiro', groupId: 'grp-olhos', sessionDate: '2026-09-13', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' };

    const recordsMap: Record<string, AttendanceRecord[]> = {
      's1-m': [{ id: '1', sessionId: 's1-m', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' }],
      's1-g': [{ id: '2', sessionId: 's1-g', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' }],
      's2-m': [{ id: '3', sessionId: 's2-m', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' }],
      's2-g': [{ id: '4', sessionId: 's2-g', memberId: 'm-joao', present: true, memberNameSnapshot: 'João' }],
    };

    const allSessions = [s1Main, s1Grp, s2Main, s2Grp];
    const analytics = getUnitAnalytics(
      allSessions,
      null,
      allSessions,
      'u-barreiro',
      new Date(2026, 8, 1),
      new Date(2026, 8, 30),
      (id) => recordsMap[id] || [],
      members,
      [groupOlhos],
      'Ala Barreiro'
    );

    const joaoStats = analytics.retention.memberStats['m-joao'];
    assert.ok(joaoStats);
    // Base de cálculo deve ser de 2 domingos, não 4 sessões!
    assert.strictEqual(joaoStats.totalEligible, 2);
    assert.strictEqual(joaoStats.presentCount, 2);
    assert.ok(analytics.retention.participationStats['Alta constância'].includes('m-joao'));
  });
});

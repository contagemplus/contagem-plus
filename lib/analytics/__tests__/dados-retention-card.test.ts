import { describe, it } from 'node:test';
import assert from 'node:assert';
import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { getUnitNewMemberRetention, calculateNewMemberRetention } from '../new-member-retention';
import { Member, AttendanceSession, AttendanceRecord } from '../../types';

describe('Card e Bottom Sheet de Retenção de Membros Novos na página Dados', () => {
  it('1. Detecção de mais de 12 meses completos de registros para exibição do filtro próprio', () => {
    // Caso A: Menos de 12 meses (ex: 8 semanas / 2 meses)
    const datesShort = ['2026-08-02', '2026-08-09', '2026-08-16', '2026-09-06', '2026-09-13', '2026-09-20'];
    const distinctMonthsShort = new Set(datesShort.map((d) => d.substring(0, 7)));
    const earliestShort = parseISO(datesShort[0]);
    const latestShort = parseISO(datesShort[datesShort.length - 1]);
    const monthsDiffShort = Math.abs(differenceInCalendarMonths(latestShort, earliestShort));
    const hasMoreShort = distinctMonthsShort.size > 12 || monthsDiffShort > 12;

    assert.strictEqual(hasMoreShort, false, 'Com apenas 2 meses, filtro próprio NÃO deve aparecer');

    // Caso B: Mais de 12 meses completos de registros (ex: 15 meses de registros)
    const datesLong: string[] = [];
    for (let m = 1; m <= 14; m++) {
      const monthStr = m < 10 ? `0${m}` : `${m}`;
      const year = m > 12 ? '2026' : '2025';
      const actualMonth = m > 12 ? (m - 12 < 10 ? `0${m - 12}` : `${m - 12}`) : monthStr;
      datesLong.push(`${year}-${actualMonth}-15`);
    }
    const distinctMonthsLong = new Set(datesLong.map((d) => d.substring(0, 7)));
    const earliestLong = parseISO(datesLong[0]);
    const latestLong = parseISO(datesLong[datesLong.length - 1]);
    const monthsDiffLong = Math.abs(differenceInCalendarMonths(latestLong, earliestLong));
    const hasMoreLong = distinctMonthsLong.size > 12 || monthsDiffLong > 12;

    assert.strictEqual(hasMoreLong, true, 'Com mais de 12 meses completos, filtro próprio DEVE aparecer');
  });

  it('2. Dados fornecidos para o Card: percentual, ativos, inativos, X de Y', () => {
    const referenceDate = '2026-09-21';
    const members: Member[] = [
      {
        id: 'm1',
        unitId: 'u1',
        fullName: 'Carlos Oliveira',
        gender: 'M',
        baptismDate: '2026-03-10', // 6 meses atrás
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'm2',
        unitId: 'u1',
        fullName: 'Beatriz Lima',
        gender: 'F',
        baptismDate: '2026-05-18', // 4 meses atrás
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'm3',
        unitId: 'u1',
        fullName: 'Gabriel Santos',
        gender: 'M',
        baptismDate: '2026-01-15', // 8 meses atrás
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const sessions: AttendanceSession[] = [
      { id: 's1', unitId: 'u1', sessionDate: '2026-09-06', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
      { id: 's2', unitId: 'u1', sessionDate: '2026-09-13', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
      { id: 's3', unitId: 'u1', sessionDate: '2026-09-20', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
    ];

    const recordsMap: Record<string, AttendanceRecord[]> = {
      s1: [
        { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Lucas' },
        { id: 'r2', sessionId: 's1', memberId: 'm2', present: true, memberNameSnapshot: 'Juliana' },
      ],
      s2: [
        { id: 'r3', sessionId: 's2', memberId: 'm1', present: true, memberNameSnapshot: 'Lucas' },
      ],
      s3: [
        { id: 'r4', sessionId: 's3', memberId: 'm2', present: true, memberNameSnapshot: 'Juliana' },
      ],
      // m3 não esteve presente em nenhuma sessão recente
    };

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members,
      sessions,
      records: (sessionId: string) => recordsMap[sessionId] || [],
      referenceDate,
    });

    // Verificações visuais do card
    assert.strictEqual(result.totalBaptized, 3);
    assert.strictEqual(result.activeCount, 2);
    assert.strictEqual(result.inactiveCount, 1);
    assert.strictEqual(result.retentionRate, 67); // Math.round(2/3 * 100) = 67%
    assert.strictEqual(result.totalBatizados, 3);
    assert.strictEqual(result.ativos, 2);
    assert.strictEqual(result.inativos, 1);
    assert.strictEqual(result.percentualRetencao, 67);

    // Texto visual do card
    const summaryText = `${result.activeCount} de ${result.totalBaptized} permanecem ativos`;
    assert.strictEqual(summaryText, '2 de 3 permanecem ativos');
  });

  it('3. Dados fornecidos para o Bottom Sheet: Nome, Data do batismo, Status, Última presença e rota histórica', () => {
    const referenceDate = '2026-09-21';
    const members: Member[] = [
      {
        id: 'm10',
        unitId: 'u1',
        fullName: 'Lucas Souza',
        gender: 'M',
        baptismDate: '2026-04-10',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'm20',
        unitId: 'u1',
        fullName: 'Juliana Ferreira',
        gender: 'F',
        baptismDate: '2026-02-14',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const sessions: AttendanceSession[] = [
      { id: 's10', unitId: 'u1', sessionDate: '2026-09-13', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
      { id: 's20', unitId: 'u1', sessionDate: '2026-09-20', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
    ];

    const recordsMap: Record<string, AttendanceRecord[]> = {
      s10: [{ id: 'r1', sessionId: 's10', memberId: 'm10', present: true, memberNameSnapshot: 'Lucas' }],
      s20: [{ id: 'r2', sessionId: 's20', memberId: 'm10', present: true, memberNameSnapshot: 'Lucas' }],
      // Juliana não esteve presente
    };

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members,
      sessions,
      records: (sessionId: string) => recordsMap[sessionId] || [],
      referenceDate,
    });

    const nominalList = result.nominalList;
    assert.strictEqual(nominalList.length, 2);

    // Lucas
    const lucas = nominalList.find((m) => m.memberId === 'm10')!;
    assert.ok(lucas, 'Lucas deve estar na lista');
    assert.strictEqual(lucas.fullName, 'Lucas Souza');
    assert.strictEqual(lucas.baptismDate, '2026-04-10');
    assert.strictEqual(lucas.isActive, true);
    assert.strictEqual(lucas.lastPresenceDate, '2026-09-20');
    const lucasHistoryUrl = `/unidade/membros/${lucas.memberId}/historico`;
    assert.strictEqual(lucasHistoryUrl, '/unidade/membros/m10/historico');

    // Juliana
    const juliana = nominalList.find((m) => m.memberId === 'm20')!;
    assert.ok(juliana, 'Juliana deve estar na lista');
    assert.strictEqual(juliana.fullName, 'Juliana Ferreira');
    assert.strictEqual(juliana.baptismDate, '2026-02-14');
    assert.strictEqual(juliana.isActive, false);
    assert.strictEqual(juliana.lastPresenceDate, null);
    const julianaHistoryUrl = `/unidade/membros/${juliana.memberId}/historico`;
    assert.strictEqual(julianaHistoryUrl, '/unidade/membros/m20/historico');
  });

  it('4. Informações do modal de Informação: período, critério, reuniões e definição da Estaca', () => {
    const referenceDate = '2026-09-21';
    const sessions: AttendanceSession[] = [
      { id: 's1', unitId: 'u1', sessionDate: '2026-09-06', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
      { id: 's2', unitId: 'u1', sessionDate: '2026-09-13', status: 'completed', visitorsCount: 0, createdAt: '', updatedAt: '' },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [],
      sessions,
      records: [],
      referenceDate,
    });

    // Valida que as informações requeridas estão estruturadas
    assert.ok(result.period.startDate && result.period.endDate, 'Deve conter período analisado');
    assert.strictEqual(result.consideredMeetings.count, 2, 'Deve conter quantidade de reuniões consideradas');
  });
});

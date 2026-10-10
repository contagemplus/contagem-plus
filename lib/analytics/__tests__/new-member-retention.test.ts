import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  calculateNewMemberRetention,
  getUnitNewMemberRetention,
  getMemberBaptismDate,
  resolveRetentionPeriod,
} from '../new-member-retention';
import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '../../types';
import { db } from '../../storage';

describe('New Member Retention Analytics (Analytics de Retenção de Membros Novos)', () => {
  it('1. Filtra apenas membros com baptismDate dentro do período analisado (12 meses móveis)', () => {
    const referenceDate = '2026-09-20';
    const period = resolveRetentionPeriod(undefined, referenceDate);

    // Período padrão: 12 meses antes de 2026-09-20 -> 2025-09-20 até 2026-09-20
    assert.strictEqual(period.endDate, '2026-09-20');
    assert.strictEqual(period.startDate, '2025-09-20');

    const members: Member[] = [
      {
        id: 'm_within_period',
        unitId: 'u1',
        fullName: 'Lucas Recente',
        gender: 'M',
        baptismDate: '2026-03-15',
        participatesInAttendance: true,
        createdAt: '2026-03-15T00:00:00Z',
        updatedAt: '2026-03-15T00:00:00Z',
      },
      {
        id: 'm_older_baptism',
        unitId: 'u1',
        fullName: 'João Antigo',
        gender: 'M',
        baptismDate: '2024-05-10', // Fora dos 12 meses
        participatesInAttendance: true,
        createdAt: '2024-05-10T00:00:00Z',
        updatedAt: '2024-05-10T00:00:00Z',
      },
      {
        id: 'm_no_baptism',
        unitId: 'u1',
        fullName: 'Maria Sem Batismo',
        gender: 'F',
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'm_friend_converted',
        unitId: 'u1',
        fullName: 'Priscila Amiga Convertida',
        gender: 'F',
        participatesInAttendance: true,
        friendInfo: {
          baptismDate: '2026-07-04',
        },
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-07-04T00:00:00Z',
      },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members,
      sessions: [],
      records: [],
      referenceDate,
    });

    // Apenas m_within_period e m_friend_converted devem ser considerados
    assert.strictEqual(result.totalBatizados, 2);
    assert.strictEqual(result.totalBaptized, 2);
    assert.deepStrictEqual(
      result.listaNominal.map((m) => m.memberId).sort(),
      ['m_friend_converted', 'm_within_period']
    );
  });

  it('2. Considera apenas reuniões sacramentais concluídas (exclui no_meeting, noSacrament e not_recorded)', () => {
    const referenceDate = '2026-09-20';

    const sessions: AttendanceSession[] = [
      {
        id: 's_sacrament_1',
        unitId: 'u1',
        sessionDate: '2026-08-30',
        status: 'completed',
        noSacrament: false,
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_no_sacrament', // Ex: Conferência de Estaca
        unitId: 'u1',
        sessionDate: '2026-09-06',
        status: 'completed',
        noSacrament: true,
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_no_meeting', // Ex: Conferência Geral
        unitId: 'u1',
        sessionDate: '2026-09-13',
        status: 'no_meeting',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_sacrament_2',
        unitId: 'u1',
        sessionDate: '2026-09-20',
        status: 'completed',
        noSacrament: false,
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const members: Member[] = [
      {
        id: 'm1',
        unitId: 'u1',
        fullName: 'Membro Teste',
        gender: 'M',
        baptismDate: '2026-08-01',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members,
      sessions,
      records: [],
      referenceDate,
    });

    // Apenas s_sacrament_1 e s_sacrament_2 são reuniões sacramentais concluídas válidas
    assert.strictEqual(result.reunioesConsideradas.count, 2);
    assert.deepStrictEqual(result.reunioesConsideradas.dates, ['2026-08-30', '2026-09-20']);
  });

  it('3. Critério de atividade: ativo com pelo menos 1 presença nas últimas 12 reuniões sacramentais', () => {
    const referenceDate = '2026-09-20';

    // Cria 14 domingos sacramentais
    const sessions: AttendanceSession[] = [];
    for (let i = 1; i <= 14; i++) {
      const day = i < 10 ? `0${i}` : `${i}`;
      sessions.push({
        id: `s_${i}`,
        unitId: 'u1',
        sessionDate: `2026-06-${day}`,
        status: 'completed',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      });
    }

    const memberActive: Member = {
      id: 'm_active',
      unitId: 'u1',
      fullName: 'Ativo com 1 Presença',
      gender: 'M',
      baptismDate: '2026-06-01',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };

    const memberInactive: Member = {
      id: 'm_inactive',
      unitId: 'u1',
      fullName: 'Inativo Sem Presença',
      gender: 'F',
      baptismDate: '2026-06-01',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };

    // m_active esteve presente na sessão 14 (uma das últimas 12)
    const records: AttendanceRecord[] = [
      {
        id: 'r_active_14',
        sessionId: 's_14',
        memberId: 'm_active',
        present: true,
        memberNameSnapshot: 'Ativo Últimas 12',
      },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [memberActive, memberInactive],
      sessions,
      records,
      referenceDate: '2026-06-15',
    });

    // Últimas 12 reuniões (s_3 até s_14)
    assert.strictEqual(result.reunioesConsideradas.count, 12);
    assert.strictEqual(result.totalBatizados, 2);
    assert.strictEqual(result.ativos, 1);
    assert.strictEqual(result.inativos, 1);
    assert.strictEqual(result.percentualRetencao, 50); // 1 de 2 = 50%

    const activeDetail = result.listaNominal.find((m) => m.memberId === 'm_active')!;
    const inactiveDetail = result.listaNominal.find((m) => m.memberId === 'm_inactive')!;

    assert.strictEqual(activeDetail.isActive, true);
    assert.strictEqual(activeDetail.attendedMeetingsCount, 1);
    assert.strictEqual(activeDetail.lastPresenceDate, '2026-06-14');

    assert.strictEqual(inactiveDetail.isActive, false);
    assert.strictEqual(inactiveDetail.attendedMeetingsCount, 0);
    assert.strictEqual(inactiveDetail.lastPresenceDate, null);
  });

  it('4. REGRA CRÍTICA: Presenças anteriores ao batismo NÃO contam para atividade', () => {
    // Membro batizado em 2026-06-10
    // Sessões:
    // s_1 (2026-06-01): Membro presente (era amigo/visitante) -> ANTES do batismo
    // s_2 (2026-06-08): Membro presente (era amigo/visitante) -> ANTES do batismo
    // s_3 (2026-06-15): Membro ausente -> APÓS o batismo
    // s_4 (2026-06-22): Membro ausente -> APÓS o batismo

    const member: Member = {
      id: 'm_friend_turned_member',
      unitId: 'u1',
      fullName: 'Amigo que se Batizou',
      gender: 'M',
      baptismDate: '2026-06-10',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };

    const sessions: AttendanceSession[] = [
      {
        id: 's_1',
        unitId: 'u1',
        sessionDate: '2026-06-01',
        status: 'completed',
        visitorsCount: 1,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_2',
        unitId: 'u1',
        sessionDate: '2026-06-08',
        status: 'completed',
        visitorsCount: 1,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_3',
        unitId: 'u1',
        sessionDate: '2026-06-15',
        status: 'completed',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_4',
        unitId: 'u1',
        sessionDate: '2026-06-22',
        status: 'completed',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const records: AttendanceRecord[] = [
      {
        id: 'r_1',
        sessionId: 's_1',
        memberId: member.id,
        present: true, // Antes do batismo
        memberNameSnapshot: member.fullName,
      },
      {
        id: 'r_2',
        sessionId: 's_2',
        memberId: member.id,
        present: true, // Antes do batismo
        memberNameSnapshot: member.fullName,
      },
      {
        id: 'r_3',
        sessionId: 's_3',
        memberId: member.id,
        present: false, // Pós-batismo falta
        memberNameSnapshot: member.fullName,
      },
      {
        id: 'r_4',
        sessionId: 's_4',
        memberId: member.id,
        present: false, // Pós-batismo falta
        memberNameSnapshot: member.fullName,
      },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [member],
      sessions,
      records,
      referenceDate: '2026-06-30',
    });

    assert.strictEqual(result.totalBatizados, 1);
    // Presenças anteriores ao batismo NÃO contam, portanto o membro deve ser INATIVO
    assert.strictEqual(result.ativos, 0, 'Não deve considerar presenças pré-batismo');
    assert.strictEqual(result.inativos, 1);
    assert.strictEqual(result.percentualRetencao, 0);

    const detail = result.listaNominal[0];
    assert.strictEqual(detail.isActive, false);
    assert.strictEqual(detail.attendedMeetingsCount, 0);
    assert.strictEqual(detail.eligibleMeetingsCount, 2); // 2 reuniões pós-batismo (s_3 e s_4)
    assert.strictEqual(detail.lastPresenceDate, null, 'Última presença pós-batismo deve ser nula');

    // Verifica que o histórico discrimina reuniões pré e pós batismo
    const h1 = detail.history.find((h) => h.date === '2026-06-01')!;
    const h3 = detail.history.find((h) => h.date === '2026-06-15')!;
    assert.strictEqual(h1.isBeforeBaptism, true);
    assert.strictEqual(h1.present, false, 'Presença pré-batismo deve ser descartada no histórico');
    assert.strictEqual(h3.isBeforeBaptism, false);
    assert.strictEqual(h3.isEligiblePostBaptism, true);
  });

  it('5. Reutiliza consolidação de frequência existente (não duplica presenças em grupo e reunião principal no mesmo domingo)', () => {
    const member: Member = {
      id: 'm_group_and_main',
      unitId: 'u1',
      fullName: 'Carlos Presença Dupla',
      gender: 'M',
      baptismDate: '2026-05-01',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };

    const group: UnitGroup = {
      id: 'g_povoado',
      responsibleUnitId: 'u1',
      name: 'Grupo Povoado',
      dayOfWeek: 'Domingo',
      time: '09:00',
      location: 'Capela',
      status: 'active',
      createdAt: '',
      updatedAt: '',
    };

    const sundayDate = '2026-05-10';

    // Duas sessões no mesmo domingo (Reunião Principal da Ala + Grupo)
    const sessions: AttendanceSession[] = [
      {
        id: 's_main',
        unitId: 'u1',
        sessionDate: sundayDate,
        status: 'completed',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 's_group',
        unitId: 'u1',
        groupId: 'g_povoado',
        sessionDate: sundayDate,
        status: 'completed',
        visitorsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
    ];

    // Presença registrada em ambas as sessões no mesmo domingo
    const records: AttendanceRecord[] = [
      {
        id: 'r_main',
        sessionId: 's_main',
        memberId: member.id,
        present: true,
        memberNameSnapshot: member.fullName,
      },
      {
        id: 'r_group',
        sessionId: 's_group',
        memberId: member.id,
        present: true,
        memberNameSnapshot: member.fullName,
      },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [member],
      sessions,
      records,
      groups: [group],
      referenceDate: '2026-05-20',
    });

    assert.strictEqual(result.reunioesConsideradas.count, 1, 'Domingo deve ser consolidado em 1 data sacramental');
    assert.strictEqual(result.totalBatizados, 1);
    assert.strictEqual(result.ativos, 1);

    const detail = result.listaNominal[0];
    assert.strictEqual(detail.attendedMeetingsCount, 1, 'Deve contar exatamente 1 presença consolidada');
    assert.strictEqual(detail.eligibleMeetingsCount, 1);
    assert.strictEqual(detail.attendancePercentage, 100);
    assert.strictEqual(detail.lastPresenceDate, sundayDate);
  });

  it('6. Agrupa corretamente por coortes mensais e calcula retenção por mês', () => {
    const members: Member[] = [
      // Coorte 2026-01: 2 batizados (1 ativo, 1 inativo) -> 50%
      {
        id: 'm_jan_1',
        unitId: 'u1',
        fullName: 'Janice Ativa',
        gender: 'F',
        baptismDate: '2026-01-10',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'm_jan_2',
        unitId: 'u1',
        fullName: 'Jonas Inativo',
        gender: 'M',
        baptismDate: '2026-01-20',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      // Coorte 2026-02: 1 batizado (1 ativo) -> 100%
      {
        id: 'm_fev_1',
        unitId: 'u1',
        fullName: 'Fabio Ativo',
        gender: 'M',
        baptismDate: '2026-02-15',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const session: AttendanceSession = {
      id: 's_recent',
      unitId: 'u1',
      sessionDate: '2026-03-01',
      status: 'completed',
      visitorsCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const records: AttendanceRecord[] = [
      { id: 'r1', sessionId: 's_recent', memberId: 'm_jan_1', present: true, memberNameSnapshot: 'Jan 1' },
      { id: 'r2', sessionId: 's_recent', memberId: 'm_jan_2', present: false, memberNameSnapshot: 'Jan 2' },
      { id: 'r3', sessionId: 's_recent', memberId: 'm_fev_1', present: true, memberNameSnapshot: 'Fev 1' },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members,
      sessions: [session],
      records,
      referenceDate: '2026-03-10',
    });

    assert.strictEqual(result.totalBatizados, 3);
    assert.strictEqual(result.ativos, 2);
    assert.strictEqual(result.inativos, 1);
    assert.strictEqual(result.percentualRetencao, 67); // 2 de 3 = 66.6% -> 67%

    assert.strictEqual(result.coortesMensais.length, 2);

    const janCohort = result.coortesMensais.find((c) => c.cohort === '2026-01')!;
    assert.strictEqual(janCohort.totalBatizados, 2);
    assert.strictEqual(janCohort.ativos, 1);
    assert.strictEqual(janCohort.inativos, 1);
    assert.strictEqual(janCohort.percentualRetencao, 50);
    assert.strictEqual(janCohort.label, 'Jan/2026');

    const fevCohort = result.coortesMensais.find((c) => c.cohort === '2026-02')!;
    assert.strictEqual(fevCohort.totalBatizados, 1);
    assert.strictEqual(fevCohort.ativos, 1);
    assert.strictEqual(fevCohort.inativos, 0);
    assert.strictEqual(fevCohort.percentualRetencao, 100);
    assert.strictEqual(fevCohort.label, 'Fev/2026');
  });

  it('7. Retorna todos os campos requeridos na especificação', () => {
    const member: Member = {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Ana Silva',
      gender: 'F',
      baptismDate: '2026-05-10',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };

    const session: AttendanceSession = {
      id: 's1',
      unitId: 'u1',
      sessionDate: '2026-05-17',
      status: 'completed',
      visitorsCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const records: AttendanceRecord[] = [
      { id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Ana Silva' },
    ];

    const result = calculateNewMemberRetention({
      unitId: 'u1',
      members: [member],
      sessions: [session],
      records,
      referenceDate: '2026-06-01',
    });

    // Campos solicitados:
    // - total de batizados
    assert.strictEqual(typeof result.totalBatizados, 'number');
    assert.strictEqual(result.totalBatizados, 1);

    // - ativos
    assert.strictEqual(typeof result.ativos, 'number');
    assert.strictEqual(result.ativos, 1);

    // - inativos
    assert.strictEqual(typeof result.inativos, 'number');
    assert.strictEqual(result.inativos, 0);

    // - percentual retenção
    assert.strictEqual(typeof result.percentualRetencao, 'number');
    assert.strictEqual(result.percentualRetencao, 100);

    // - reuniões consideradas
    assert.ok(result.reunioesConsideradas);
    assert.strictEqual(result.reunioesConsideradas.count, 1);
    assert.deepStrictEqual(result.reunioesConsideradas.dates, ['2026-05-17']);

    // - lista nominal
    assert.ok(Array.isArray(result.listaNominal));
    assert.strictEqual(result.listaNominal.length, 1);
    assert.strictEqual(result.listaNominal[0].fullName, 'Ana Silva');

    // - última presença
    assert.strictEqual(result.ultimaPresenca, '2026-05-17');
    assert.strictEqual(result.listaNominal[0].ultimaPresenca, '2026-05-17');

    // - coortes mensais
    assert.ok(Array.isArray(result.coortesMensais));
    assert.strictEqual(result.coortesMensais.length, 1);
    assert.strictEqual(result.coortesMensais[0].cohort, '2026-05');
  });

  it('8. getUnitNewMemberRetention lê corretamente do storage', () => {
    const unitId = `u_test_storage_unit_${Date.now()}`;

    const member: Member = {
      id: `m_storage_retention_${Date.now()}`,
      unitId,
      fullName: 'Membro Teste Storage',
      gender: 'M',
      baptismDate: '2026-04-12',
      participatesInAttendance: true,
      createdAt: '2026-04-12T00:00:00Z',
      updatedAt: '2026-04-12T00:00:00Z',
    };
    db.saveMember(member);

    const session: AttendanceSession = {
      id: `s_storage_retention_${Date.now()}`,
      unitId,
      sessionDate: '2026-04-19',
      status: 'completed',
      visitorsCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const records: AttendanceRecord[] = [
      {
        id: `r_storage_1_${Date.now()}`,
        sessionId: session.id,
        memberId: member.id,
        present: true,
        memberNameSnapshot: member.fullName,
      },
    ];
    db.saveSession(session, records);

    const result = getUnitNewMemberRetention(unitId, {
      referenceDate: '2026-05-01',
    });

    assert.strictEqual(result.totalBatizados, 1);
    assert.strictEqual(result.ativos, 1);
    assert.strictEqual(result.percentualRetencao, 100);
    assert.strictEqual(result.listaNominal[0].memberId, member.id);
  });
});

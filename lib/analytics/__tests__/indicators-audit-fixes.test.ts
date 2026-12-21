import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getUnitAnalytics, getQualityStats } from '../unit-metrics';
import { computeStakeAnalytics } from '../stake-metrics';
import { calculateConsolidatedAttendanceForDate } from '../consolidated-attendance';
import { getMemberBaptismDate } from '../new-member-retention';
import { resolveAttendanceGroupFromSnapshot } from '../../utils';
import { getExcelUnitReportData } from '../../export/excel/preparers';
import { buildUnitReportExcelWorkbook } from '../../export/excel/generator';
import type { AttendanceRecord, AttendanceSession, Member, Unit, UnitGroup } from '../../types';

describe('Indicadores (Unidade e Estaca) — Correções da Auditoria', () => {
  const unitId = 'u-audit';
  const stakeId = 'stake-audit';

  const unit: Unit = {
    id: unitId,
    stakeId,
    name: 'Ala Barreiro',
    active: true,
  };

  const groups: UnitGroup[] = [
    {
      id: 'grp-1',
      name: 'Grupo Olhos d Agua',
      responsibleUnitId: unitId,
      dayOfWeek: 'Domingo',
      time: '09:00',
      location: 'Capela Olhos d Agua',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const nominalMember: Member = {
    id: 'm-nom-1',
    unitId,
    fullName: 'Carlos Membro',
    gender: 'M',
    birthYear: 1990,
    attendanceGroup: 'Quórum de élderes',
    participatesInAttendance: true,
    isFriendOfChurch: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const friendMember: Member = {
    id: 'm-friend-1',
    unitId,
    fullName: 'Visitante Amigo',
    gender: 'M',
    birthYear: 1992,
    attendanceGroup: 'Quórum de élderes',
    participatesInAttendance: true,
    isFriendOfChurch: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('1. Período vazio retorna avgDiff null, completionRate null e meetingBreakdown vazio (Unidade e Estaca)', () => {
    const prevSession: AttendanceSession = {
      id: 's-prev',
      unitId,
      sessionDate: '2026-09-06',
      status: 'completed',
      visitorsCount: 2,
      onlineCount: 0,
      createdAt: '2026-09-06T12:00:00.000Z',
      updatedAt: '2026-09-06T12:00:00.000Z',
    };
    const prevRecords: AttendanceRecord[] = [
      {
        id: 'r-prev',
        sessionId: 's-prev',
        memberId: nominalMember.id,
        memberNameSnapshot: nominalMember.fullName,
        present: true,
      },
    ];

    const unitRes = getUnitAnalytics(
      [],
      [prevSession],
      [prevSession],
      unitId,
      new Date(2026, 9, 1),
      new Date(2026, 9, 31),
      (sid) => (sid === 's-prev' ? prevRecords : []),
      [nominalMember],
      groups,
      unit.name
    );

    assert.equal(unitRes.summary.count, 0);
    assert.equal(unitRes.summary.avgDiff, null);
    assert.deepEqual(unitRes.meetingBreakdown, []);

    const stakeRes = computeStakeAnalytics(
      {
        stakeId,
        units: [unit],
        members: [nominalMember],
        groupsByUnit: { [unitId]: groups },
        sessionsByUnit: { [unitId]: [prevSession] },
        getRecordsForSession: (sid) => (sid === 's-prev' ? prevRecords : []),
        familiesByUnit: { [unitId]: [] },
        unitCallingsByUnit: { [unitId]: [] },
        stakeCallings: [],
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 4,
        month: 9, // Outubro (vazio, período anterior Setembro tem sessão)
      }
    );

    assert.equal(stakeRes.summary.sundaysCount, 0);
    assert.equal(stakeRes.summary.avgDiff, null);
    assert.equal(stakeRes.summary.launchCompletionRate, 0);
    assert.equal(stakeRes.quality.completionRate, 0);

    const emptyStakeRes = computeStakeAnalytics(
      {
        stakeId,
        units: [unit],
        members: [nominalMember],
        groupsByUnit: { [unitId]: groups },
        sessionsByUnit: { [unitId]: [] },
        getRecordsForSession: () => [],
        familiesByUnit: { [unitId]: [] },
        unitCallingsByUnit: { [unitId]: [] },
        stakeCallings: [],
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 4,
        month: 9,
      }
    );

    assert.equal(emptyStakeRes.summary.sundaysCount, 0);
    assert.equal(emptyStakeRes.summary.avgDiff, null);
    assert.equal(emptyStakeRes.summary.launchCompletionRate, null);
    assert.equal(emptyStakeRes.quality.completionRate, null);
  });

  it('2. allowedUnitIds vazio ([]) restringe completamente as unidades em vez de liberar todas', () => {
    const stakeRes = computeStakeAnalytics(
      {
        stakeId,
        units: [unit],
        members: [nominalMember],
        groupsByUnit: {},
        sessionsByUnit: { [unitId]: [] },
        getRecordsForSession: () => [],
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      {
        year: 2026,
        periodType: 'year',
        quarter: 4,
        month: 9,
        allowedUnitIds: [],
      }
    );

    assert.equal(stakeRes.unitsInScope.length, 0);
    assert.equal(stakeRes.unitBreakdown.length, 0);
  });

  it('3. Paridade de Organizações Estaca vs Unidade exclui Amigo da Igreja em ambas', () => {
    const session: AttendanceSession = {
      id: 's-org',
      unitId,
      sessionDate: '2026-10-04',
      status: 'completed',
      visitorsCount: 0,
      onlineCount: 0,
      rosterSnapshot: [nominalMember.id, friendMember.id],
      createdAt: '2026-10-04T12:00:00.000Z',
      updatedAt: '2026-10-04T12:00:00.000Z',
    };
    const records: AttendanceRecord[] = [
      {
        id: 'r1',
        sessionId: 's-org',
        memberId: nominalMember.id,
        memberNameSnapshot: nominalMember.fullName,
        present: true,
      },
      {
        id: 'r2',
        sessionId: 's-org',
        memberId: friendMember.id,
        memberNameSnapshot: friendMember.fullName,
        present: true,
      },
    ];

    const unitRes = getUnitAnalytics(
      [session],
      [],
      [session],
      unitId,
      new Date(2026, 9, 1),
      new Date(2026, 9, 31),
      () => records,
      [nominalMember, friendMember],
      [],
      unit.name
    );

    const stakeRes = computeStakeAnalytics(
      {
        stakeId,
        units: [unit],
        members: [nominalMember, friendMember],
        groupsByUnit: {},
        sessionsByUnit: { [unitId]: [session] },
        getRecordsForSession: () => records,
        familiesByUnit: {},
        unitCallingsByUnit: {},
      },
      {
        year: 2026,
        periodType: 'month',
        quarter: 4,
        month: 9,
        selectedUnitId: unitId,
      }
    );

    const unitQuorum = unitRes.groupAttendance.orgAverages.find(
      (o) => o.originalName === 'Quórum de élderes'
    );
    const stakeQuorum = stakeRes.organizationAttendance.items.find(
      (o) => o.originalName === 'Quórum de élderes'
    );

    assert.equal(unitQuorum?.memberIds.length, 1);
    assert.equal(unitQuorum?.avg, 1);
    assert.equal(stakeQuorum?.totalMembers, 1);
    assert.equal(stakeQuorum?.avg, 1);
  });

  it('4. Sessão somente com contagem numérica (numericCount > 0 e records vazio) soma na consolidação', () => {
    const countOnlySession: AttendanceSession = {
      id: 's-num',
      unitId,
      sessionDate: '2026-10-11',
      status: 'completed',
      numericCount: 140,
      visitorsCount: 5,
      onlineCount: 10,
      createdAt: '2026-10-11T12:00:00.000Z',
      updatedAt: '2026-10-11T12:00:00.000Z',
    };

    const consolidated = calculateConsolidatedAttendanceForDate(
      '2026-10-11',
      unitId,
      [countOnlySession],
      [],
      [nominalMember],
      []
    );

    assert.equal(consolidated.totalPhysicalPresent, 145);
    assert.equal(consolidated.totalParticipation, 155);
  });

  it('5. getQualityStats classifica sessão status=not_recorded como não registrada (nunca completed)', () => {
    const sNotRecorded: AttendanceSession = {
      id: 's-nr',
      unitId,
      sessionDate: '2026-10-04',
      status: 'not_recorded',
      visitorsCount: 0,
      createdAt: '2026-10-04T12:00:00.000Z',
      updatedAt: '2026-10-04T12:00:00.000Z',
    };

    const quality = getQualityStats(
      unitId,
      [],
      [sNotRecorded],
      new Date(2026, 9, 1),
      new Date(2026, 9, 10),
      () => [],
      [nominalMember]
    );

    assert.equal(quality.notRecorded, 1);
    assert.equal(quality.sundaysDetail?.[0]?.status, 'not_recorded');
  });

  it('6. getMemberBaptismDate normaliza data DD/MM/YYYY e resolveAttendanceGroupFromSnapshot evita shift UTC', () => {
    const legacyBaptismMember: Member = {
      ...nominalMember,
      id: 'm-leg',
      baptismDate: '15/03/2026',
    };
    assert.equal(getMemberBaptismDate(legacyBaptismMember), '2026-03-15');

    // Membro nascido em 10/05/2014 faz 12 anos em 10/05/2026 -> Rapazes (não Primária) mesmo em UTC-3
    const birthdayTeen: Member = {
      id: 'm-teen',
      unitId,
      fullName: 'Jovem Aniversariante',
      gender: 'M',
      birthDate: '2014-05-10',
      participatesInAttendance: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    const resolved = resolveAttendanceGroupFromSnapshot(
      {
        id: 'rec-bday',
        sessionId: 's-bday',
        memberId: birthdayTeen.id,
        memberNameSnapshot: birthdayTeen.fullName,
        present: true,
      },
      birthdayTeen,
      '2026-05-10'
    );
    assert.equal(resolved, 'Quóruns do Sacerdócio Aarônico');
  });

  it('7. Fórmulas do Excel Resumo e Histórico referenciam células numéricas corretas', async () => {
    const session: AttendanceSession = {
      id: 's-xl',
      unitId,
      sessionDate: '2026-10-04',
      status: 'completed',
      visitorsCount: 2,
      onlineCount: 0,
      createdAt: '2026-10-04T12:00:00.000Z',
      updatedAt: '2026-10-04T12:00:00.000Z',
    };
    const records: AttendanceRecord[] = [
      {
        id: 'r-xl',
        sessionId: 's-xl',
        memberId: nominalMember.id,
        memberNameSnapshot: nominalMember.fullName,
        present: true,
      },
    ];

    const analytics = getUnitAnalytics(
      [session],
      [],
      [session],
      unitId,
      new Date(2026, 9, 1),
      new Date(2026, 9, 31),
      () => records,
      [nominalMember],
      [],
      unit.name
    );

    const reportData = getExcelUnitReportData(
      unit.name,
      'Outubro de 2026',
      analytics,
      [nominalMember],
      [session],
      records
    );

    const wb = await buildUnitReportExcelWorkbook(reportData);
    const wsResumo = wb.getWorksheet('Resumo');
    assert.ok(wsResumo, 'Aba Resumo deve existir');

    let totalMembersRowNumber = -1;
    let constancyFormula = '';
    wsResumo.eachRow((row, rowNumber) => {
      const label = String(row.getCell(1).value || '');
      if (label === 'Membros cadastrados na unidade:') {
        totalMembersRowNumber = rowNumber;
      }
      if (label === 'Alta constância') {
        const val = row.getCell(3).value as { formula?: string } | null;
        constancyFormula = val?.formula || '';
      }
    });

    assert.ok(totalMembersRowNumber > 0);
    assert.ok(
      constancyFormula.includes(`$B$${totalMembersRowNumber}`),
      `Fórmula de constância (${constancyFormula}) deve apontar para $B$${totalMembersRowNumber}`
    );
    assert.ok(
      !constancyFormula.includes('$B$11'),
      `Fórmula de constância (${constancyFormula}) não pode apontar para $B$11`
    );

    const wsHist = wb.getWorksheet('Histórico');
    assert.ok(wsHist, 'Aba Histórico deve existir');
    let histFooterFormula = '';
    wsHist.eachRow((row, rowNumber) => {
      if (String(row.getCell(1).value || '') === 'Total de Presentes no Domingo') {
        const totCell = row.getCell(4).value as { formula?: string } | null;
        histFooterFormula = totCell?.formula || '';
        assert.equal(
          histFooterFormula,
          `AVERAGE(C${rowNumber}:C${rowNumber})`,
          'Média no rodapé do histórico deve calcular média da linha de totais por domingo'
        );
      }
    });
    assert.ok(histFooterFormula.length > 0);
  });
});

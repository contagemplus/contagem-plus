import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getMissionaryCoordinationMonthlyDashboard,
  getUserMissionaryPermissions,
  canUserEditUnitMissionaryCoordination,
  saveBatchMissionaryMonthStatuses,
  createMissionaryCoordinationMeeting,
  generateWeekSummaryCopyText,
  generateMonthSummaryCopyText,
  formatWeekdayDate,
  getMissionaryHomeSummary,
  getUnitMissionaryLeader,
  getUnitMissionarySchedule,
  getWeekDateRanges,
  parseWeekdayNumber,
  doesRangeContainWeekday,
  getDateForWeekdayInRange,
  getUnitDateForWeek,
} from '../stake-mission-coordination';
import { createStakeCalling } from '../stake-callings';
import { createStakeAssignment } from '../stake-assignments';
import type { User } from '../../types';

describe('Stake Missionary Coordination Service', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. deve inicializar dashboard mensal com status not_informed para todas as unidades e semanas', () => {
    const dashboard = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 9);

    assert.equal(dashboard.month, 9);
    assert.equal(dashboard.year, 2026);
    assert.ok(dashboard.units.length > 0);

    const firstUnit = dashboard.units[0];
    assert.ok(firstUnit.unitName);
    assert.equal(firstUnit.week1, 'not_informed');
    assert.equal(firstUnit.week2, 'not_informed');
    assert.equal(firstUnit.week3, 'not_informed');
    assert.equal(firstUnit.week4, 'not_informed');
  });

  it('2. deve validar permissões da Presidência da Estaca (editar todas)', () => {
    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID);
    const presOrg = orgs.find(o => o.type === 'presidencia_estaca') || orgs[0];
    const allMembers = db.getMembers();
    const presMember = allMembers[0];

    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: presMember.id,
      organizationId: presOrg.id,
      title: 'Presidente da Estaca',
    });

    const presUser: User = {
      id: presMember.id,
      username: 'presidente',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const permissions = getUserMissionaryPermissions(presUser, CONTAGEM_STAKE_ID);
    assert.equal(permissions.canEditAll, true);
    assert.equal(permissions.canViewAll, true);

    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    for (const unit of units) {
      assert.equal(canUserEditUnitMissionaryCoordination(presUser, CONTAGEM_STAKE_ID, unit.id), true);
    }
  });

  it('3. deve validar permissões do Sumo Conselho (editar apenas unidades atribuídas)', () => {
    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID);
    const highOrg = orgs.find(o => o.type === 'sumo_conselho') || orgs[1];
    const allMembers = db.getMembers();
    const councilMember = allMembers[1];
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const assignedUnit = units[0];
    const otherUnit = units[1];

    createStakeCalling(CONTAGEM_STAKE_ID, {
      memberId: councilMember.id,
      organizationId: highOrg.id,
      title: 'Membro do Sumo Conselho',
    });

    createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: councilMember.id,
      title: 'Acompanhamento Sumo Conselho',
      relatedUnitIds: [assignedUnit.id],
    });

    const councilUser: User = {
      id: councilMember.id,
      username: 'sumo_conselheiro',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const permissions = getUserMissionaryPermissions(councilUser, CONTAGEM_STAKE_ID);
    assert.equal(permissions.canEditAll, false);
    assert.equal(permissions.canViewAll, true);
    assert.ok(permissions.editableUnitIds.includes(assignedUnit.id));

    // Pode editar sua unidade atribuída
    assert.equal(canUserEditUnitMissionaryCoordination(councilUser, CONTAGEM_STAKE_ID, assignedUnit.id), true);
    // Não pode editar outra unidade
    assert.equal(canUserEditUnitMissionaryCoordination(councilUser, CONTAGEM_STAKE_ID, otherUnit.id), false);
  });

  it('4. deve salvar status em lote no controle mensal', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const testUnit = units[0];

    saveBatchMissionaryMonthStatuses(
      CONTAGEM_STAKE_ID,
      2026,
      9,
      {
        [testUnit.id]: {
          week1: 'completed',
          week2: 'not_completed',
          week3: 'completed',
          week4: 'not_informed',
        },
      }
    );

    const dashboard = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 9);
    const row = dashboard.units.find((u) => u.unitId === testUnit.id);
    assert.ok(row);
    assert.equal(row.week1, 'completed');
    assert.equal(row.week2, 'not_completed');
    assert.equal(row.week3, 'completed');
    assert.equal(row.week4, 'not_informed');
  });

  it('5. deve lançar reunião e marcar automaticamente a semana como completed', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const testUnit = units[0];

    const meeting = createMissionaryCoordinationMeeting({
      stakeId: CONTAGEM_STAKE_ID,
      unitId: testUnit.id,
      date: '2026-09-15',
      time: '19:30',
      format: 'presencial',
      location: 'Capela - Sala do Bispado',
      notes: 'Planejamento de batismos e visitas conjuntas.',
      authorName: 'Irmão Teste',
    });

    assert.ok(meeting.id);
    assert.equal(meeting.format, 'presencial');
    assert.equal(meeting.weekNumber, 3);

    // O status da semana 3 da unidade deve ter sido atualizado para completed
    const dashboard = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 9);
    const row = dashboard.units.find((u) => u.unitId === testUnit.id);
    assert.ok(row);
    assert.equal(row.week3, 'completed');
  });

  it('6. deve gerar texto para área de transferência no formato esperado', () => {
    const text = generateWeekSummaryCopyText(CONTAGEM_STAKE_ID, 2026, 9, 3);
    assert.ok(text.includes('COORDENAÇÃO MISSIONÁRIA') || text.includes('CORRELAÇÃO'));
    assert.ok(text.includes('SETEMBRO'));
    assert.ok(text.includes('Semana 3') || text.includes('3ª semana'));
    assert.ok(text.includes(' > '));
  });

  it('7. deve formatar data no padrão DiaDaSemana DD/MM (ex: Domingo 13/09)', () => {
    const formatted = formatWeekdayDate('2026-09-13');
    assert.equal(formatted, 'Domingo 13/09');
  });

  it('8. deve gerar o resumo do Card Principal no formato UNIDADE | DATA | STATUS', () => {
    const summary = getMissionaryHomeSummary(CONTAGEM_STAKE_ID, 2026, 9);
    assert.equal(summary.monthName, 'Setembro');
    assert.equal(summary.year, 2026);
    assert.ok(summary.rows.length > 0);

    const first = summary.rows[0];
    assert.ok(first.unitName);
    assert.ok(first.displayDate.includes('/'));
    assert.ok(['completed', 'not_completed', 'not_informed'].includes(first.status));
  });

  it('9. deve gerar texto de acompanhamento mensal das 4 semanas para WhatsApp e persistir dados', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const u1 = units[0];

    saveBatchMissionaryMonthStatuses(CONTAGEM_STAKE_ID, 2026, 9, {
      [u1.id]: {
        week1: 'completed',
        week2: 'not_completed',
        week3: 'completed',
        week4: 'not_informed',
      },
    });

    const monthText = generateMonthSummaryCopyText(CONTAGEM_STAKE_ID, 2026, 9);
    assert.ok(monthText.includes('COORDENAÇÃO MISSIONÁRIA'));
    assert.ok(monthText.includes('SETEMBRO DE 2026'));
    assert.ok(monthText.includes(u1.name));
    assert.ok(monthText.includes('1: ✅'));
    assert.ok(monthText.includes('2: ❌'));
    assert.ok(monthText.includes('3: ✅'));
    assert.ok(monthText.includes('4: ❔'));
    assert.ok(monthText.includes('Legenda:'));
  });

  it('10. deve recuperar dados do líder missionário tanto de profile.leadership quanto de unitCallings com telefone', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const u1 = units[0];

    const member = {
      id: 'member-missionario-test',
      unitId: u1.id,
      fullName: 'Irmão Missionário Silva',
      phone: '(31) 98765-4321',
      active: true,
      gender: 'M',
      status: 'membro',
    };
    db.saveMember(member as any);

    // Salva chamado em unitCallings
    db.saveUnitCalling({
      id: 'calling-missionario-test',
      unitId: u1.id,
      organization: 'Quórum de Élderes',
      title: 'Líder da Obra Missionária da Ala',
      memberId: member.id,
      memberName: member.fullName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const leader = getUnitMissionaryLeader(u1.id);
    assert.ok(leader);
    assert.equal(leader.name, 'Irmão Missionário Silva');
    assert.equal(leader.cleanPhone, '31987654321');
    assert.ok(leader.title.includes('Missionária'));
  });

  it('11. deve retornar null se não houver líder cadastrado e schedule vazio se unidade não tiver programação', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const u2 = units[1];

    // Limpa liderança e chamados da unidade 2 para testar estado vazio
    const profile = db.getUnitProfile(u2.id);
    if (profile) {
      profile.leadership = [];
      delete (profile as any).missionaryCoordination;
      db.saveUnitProfile(profile);
    }
    const callings = db.getUnitCallings(u2.id);
    for (const c of callings) {
      if (c.title.toLowerCase().includes('missionár') || c.organization.toLowerCase().includes('missionár')) {
        c.memberName = undefined;
        c.memberId = undefined;
        db.saveUnitCalling(c);
      }
    }

    const leader = getUnitMissionaryLeader(u2.id);
    assert.equal(leader, null);

    const schedule = getUnitMissionarySchedule(u2.id);
    assert.equal(schedule, null);
  });

  it('12. deve dividir o mês em períodos internos sem incluir datas de outros meses', () => {
    // Fevereiro de 2026 (28 dias): exatamente 4 períodos
    const febRanges = getWeekDateRanges(2026, 2);
    assert.equal(febRanges.length, 4);
    assert.equal(febRanges[0].compactLabel, '01/02 a 07/02');
    assert.equal(febRanges[1].compactLabel, '08/02 a 14/02');
    assert.equal(febRanges[2].compactLabel, '15/02 a 21/02');
    assert.equal(febRanges[3].compactLabel, '22/02 a 28/02');

    // Setembro de 2026 (30 dias): 5 períodos
    const sepRanges = getWeekDateRanges(2026, 9);
    assert.equal(sepRanges.length, 5);
    assert.equal(sepRanges[0].compactLabel, '01/09 a 07/09');
    assert.equal(sepRanges[1].compactLabel, '08/09 a 14/09');
    assert.equal(sepRanges[2].compactLabel, '15/09 a 21/09');
    assert.equal(sepRanges[3].compactLabel, '22/09 a 28/09');
    assert.equal(sepRanges[4].compactLabel, '29/09 a 30/09');

    // Outubro de 2026 (31 dias): 5 períodos
    const octRanges = getWeekDateRanges(2026, 10);
    assert.equal(octRanges.length, 5);
    assert.equal(octRanges[0].compactLabel, '01/10 a 07/10');
    assert.equal(octRanges[4].compactLabel, '29/10 a 31/10');

    // Fevereiro bissexto (2028, 29 dias): 5 períodos (29 a 29)
    const leapFebRanges = getWeekDateRanges(2028, 2);
    assert.equal(leapFebRanges.length, 5);
    assert.equal(leapFebRanges[4].compactLabel, '29/02 a 29/02');

    // Nenhuma data de outro mês deve estar presente em Setembro
    for (const r of sepRanges) {
      assert.ok(r.startDate.startsWith('2026-09-'));
      assert.ok(r.endDate.startsWith('2026-09-'));
    }
  });

  it('13. deve resolver semana 5 como not_applicable quando a unidade tem dia habitual que não ocorre no período', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const testUnit = units[0];

    // Configura a unidade com reunião às Sextas-feiras
    const profile: any = db.getUnitProfile(testUnit.id) || {
      unitId: testUnit.id,
      unitType: 'ward' as const,
      location: {},
    };
    profile.missionaryCoordination = {
      dayOfWeek: 'Sexta-feira',
      time: '19:30',
      location: 'Capela',
    };
    db.saveUnitProfile(profile);

    // Em Setembro de 2026:
    // Semana 5 é 29/09 (terça-feira) a 30/09 (quarta-feira). Sexta-feira NÃO ocorre.
    const dashboard = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 9);
    const unitRow = dashboard.units.find(u => u.unitId === testUnit.id);
    assert.ok(unitRow);

    // Semana 1-4 contêm sexta-feira e não foram informadas -> not_informed
    assert.equal(unitRow.week1, 'not_informed');
    assert.equal(unitRow.week2, 'not_informed');
    assert.equal(unitRow.week3, 'not_informed');
    assert.equal(unitRow.week4, 'not_informed');

    // Semana 5 NÃO contém sexta-feira -> deve ser not_applicable, e NÃO not_completed
    assert.equal(unitRow.week5, 'not_applicable');
  });

  it('14. deve preservar completed caso reunião tenha sido realizada mesmo na semana 5', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const testUnit = units[0];

    // Lança reunião no dia 29 de Setembro de 2026
    createMissionaryCoordinationMeeting({
      stakeId: CONTAGEM_STAKE_ID,
      unitId: testUnit.id,
      date: '2026-09-29',
      time: '20:00',
      format: 'online',
      authorName: 'Líder Teste',
    });

    const dashboard = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 9);
    const unitRow = dashboard.units.find(u => u.unitId === testUnit.id);
    assert.ok(unitRow);
    assert.equal(unitRow.week5, 'completed');
  });

  it('15. deve formatar cópia com ⚪ para not_applicable e atualizar legenda', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const u1 = units[0];
    const u2 = units[1];

    // Configura Sexta-feira para unidade 1 (não ocorre em 29-30/09) e Quarta-feira para unidade 2 (ocorre em 30/09 -> mantém coluna 5)
    const profile1: any = db.getUnitProfile(u1.id) || { unitId: u1.id, unitType: 'ward' as const, location: {} };
    profile1.missionaryCoordination = { dayOfWeek: 'Sexta-feira' };
    db.saveUnitProfile(profile1);

    if (u2) {
      const profile2: any = db.getUnitProfile(u2.id) || { unitId: u2.id, unitType: 'ward' as const, location: {} };
      profile2.missionaryCoordination = { dayOfWeek: 'Quarta-feira' };
      db.saveUnitProfile(profile2);
    }

    const week5Text = generateWeekSummaryCopyText(CONTAGEM_STAKE_ID, 2026, 9, 5);
    assert.ok(week5Text.includes(`${u1.name} > ⚪`));

    const monthText = generateMonthSummaryCopyText(CONTAGEM_STAKE_ID, 2026, 9);
    assert.ok(monthText.includes('5: ⚪'));
    assert.ok(monthText.includes('⚪ Não aplicável'));
  });

  it('16. deve validar parseWeekdayNumber e doesRangeContainWeekday', () => {
    assert.equal(parseWeekdayNumber('Domingo'), 0);
    assert.equal(parseWeekdayNumber('Segunda-feira'), 1);
    assert.equal(parseWeekdayNumber('Terça-feira'), 2);
    assert.equal(parseWeekdayNumber('Quarta-feira'), 3);
    assert.equal(parseWeekdayNumber('Quinta-feira'), 4);
    assert.equal(parseWeekdayNumber('Sexta-feira'), 5);
    assert.equal(parseWeekdayNumber('Sábado'), 6);
    assert.equal(parseWeekdayNumber(''), null);
    assert.equal(parseWeekdayNumber(undefined), null);

    // 29/09/2026 (terça) a 30/09/2026 (quarta)
    // Contém Terça (2)? Sim.
    assert.equal(doesRangeContainWeekday('2026-09-29', '2026-09-30', 2), true);
    // Contém Quarta (3)? Sim.
    assert.equal(doesRangeContainWeekday('2026-09-29', '2026-09-30', 3), true);
    // Contém Sexta (5)? Não.
    assert.equal(doesRangeContainWeekday('2026-09-29', '2026-09-30', 5), false);
  });

  it('17. deve ocultar a 5ª semana quando nenhuma unidade tem reunião no período e exibir quando ao menos uma unidade tiver', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter(u => u.active !== false);
    assert.ok(units.length >= 2);

    // Outubro de 2026: 01/10 é Quinta; dias 29, 30, 31 são Qui, Sex, Sáb (4 Domingos no mês, 5 Quintas no mês)
    for (const u of units) {
      const p: any = db.getUnitProfile(u.id) || { unitId: u.id, unitType: 'ala', location: {} };
      p.missionaryCoordination = { dayOfWeek: 'Domingo' };
      db.saveUnitProfile(p);
    }

    const dashOnlySunday = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 10);
    assert.equal(dashOnlySunday.weeks.length, 4);
    const copy4Weeks = generateMonthSummaryCopyText(CONTAGEM_STAKE_ID, 2026, 10);
    assert.ok(!copy4Weeks.includes('Semana 5'));

    // Altera 1 unidade para Quinta-feira -> 5ª semana (29-31/10) passa a aparecer apenas aplicável para ela
    const thursdayUnit = units[0];
    const sundayUnit = units[1];
    const pThu: any = db.getUnitProfile(thursdayUnit.id) || { unitId: thursdayUnit.id, unitType: 'ala', location: {} };
    pThu.missionaryCoordination = { dayOfWeek: 'Quinta-feira' };
    db.saveUnitProfile(pThu);

    const dashMixed = getMissionaryCoordinationMonthlyDashboard(CONTAGEM_STAKE_ID, 2026, 10);
    assert.equal(dashMixed.weeks.length, 5);

    const thuRow = dashMixed.units.find(u => u.unitId === thursdayUnit.id)!;
    const sunRow = dashMixed.units.find(u => u.unitId === sundayUnit.id)!;
    assert.equal(thuRow.weekApplicable?.[5], true);
    assert.equal(thuRow.week5, 'not_informed');
    assert.equal(sunRow.weekApplicable?.[5], false);
    assert.equal(sunRow.week5, 'not_applicable');
  });

  it('18. deve resolver a data exata do dia habitual da unidade na semana via getDateForWeekdayInRange, getUnitDateForWeek e getMissionaryHomeSummary', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter(u => u.active !== false);
    const u1 = units[0];
    const p1: any = db.getUnitProfile(u1.id) || { unitId: u1.id, unitType: 'ala', location: {} };
    p1.missionaryCoordination = { dayOfWeek: 'Quinta-feira' };
    db.saveUnitProfile(p1);

    // Outubro/2026 Semana 1 (01/10 a 07/10): Domingo = 04/10, Quinta-feira = 01/10
    assert.equal(getDateForWeekdayInRange('2026-10-01', '2026-10-07', 0), '2026-10-04');
    assert.equal(getUnitDateForWeek(2026, 10, 1, 'Domingo'), '2026-10-04');
    assert.equal(getUnitDateForWeek(2026, 10, 1, 'Quinta-feira'), '2026-10-01');

    const homeSummary = getMissionaryHomeSummary(CONTAGEM_STAKE_ID, 2026, 10);
    const rowU1 = homeSummary.rows.find(r => r.unitId === u1.id);
    assert.ok(rowU1);
    assert.equal(rowU1.displayDate, 'Quinta-feira 01/10');
  });
});



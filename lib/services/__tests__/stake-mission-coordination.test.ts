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
    assert.ok(text.includes('REUNIÃO DE CORRELAÇÃO DE SETEMBRO'));
    assert.ok(text.includes('3ª semana'));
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
});



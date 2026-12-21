import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getStakeDashboardMetrics,
  formatMeetingDateDisplay,
} from '../stake-summary';
import {
  createStakeOrganization,
  inactivateStakeOrganization,
} from '../stake-organizations';
import {
  createStakeCalling,
  releaseStakeCalling,
} from '../stake-callings';
import {
  createStakeAssignment,
  completeStakeAssignment,
} from '../stake-assignments';
import {
  createStakeCouncilMeeting,
  completeStakeCouncilMeeting,
  cancelStakeCouncilMeeting,
} from '../stake-council';
import { Stake } from '../../types';

describe('SUMO - Painel Executivo e Métricas (Stake Summary)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Deve carregar com valores zerados e sem reunião quando a estaca não possuir registros', () => {
    const emptyStakeId = 'estaca-vazia-teste';
    const emptyStake: Stake = {
      id: emptyStakeId,
      name: 'Estaca Vazia de Teste',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveStake(emptyStake);

    const metrics = getStakeDashboardMetrics(emptyStakeId);

    assert.equal(metrics.activeOrganizationsCount, 0);
    assert.equal(metrics.activeCallingsCount, 0);
    assert.equal(metrics.activeAssignmentsCount, 0);
    assert.equal(metrics.nextScheduledMeeting, undefined);
    assert.equal(formatMeetingDateDisplay(metrics.nextScheduledMeeting ? (metrics.nextScheduledMeeting as any).date : undefined), 'Sem reuniões agendadas');
  });

  it('2. Deve carregar métricas corretas com dados reais da Estaca Contagem', () => {
    const orgs = db.getStakeOrganizations(CONTAGEM_STAKE_ID).filter(o => o.status === 'active');
    const callings = db.getStakeCallings(CONTAGEM_STAKE_ID).filter(c => c.status === 'active');
    const assignments = db.getStakeAssignments(CONTAGEM_STAKE_ID).filter(a => a.status === 'active');

    const metrics = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);

    assert.equal(metrics.activeOrganizationsCount, orgs.length);
    assert.equal(metrics.activeCallingsCount, callings.length);
    assert.equal(metrics.activeAssignmentsCount, assignments.length);
    assert.ok(metrics.activeOrganizationsCount > 0, 'Estaca Contagem deve possuir organizações ativas pré-carregadas');
  });

  it('3. Deve desconsiderar registros inativos, desobrigados ou concluídos no resumo executivo', () => {
    const org = createStakeOrganization(CONTAGEM_STAKE_ID, {
      name: 'Comitê Temporário',
      type: 'outro',
    });

    const members = (db as any).data.members;
    assert.ok(members.length > 0);
    const member = members[0];

    const calling = createStakeCalling(CONTAGEM_STAKE_ID, {
      organizationId: org.id,
      memberId: member.id,
      title: 'Coordenador Temporário',
    });

    const units = (db as any).data.units;
    assert.ok(units.length > 0);
    const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
      title: 'Acompanhar Reorganização',
      memberId: member.id,
      relatedUnitIds: [units[0].id],
    });

    const metricsBefore = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);

    // Inativa organização, desobriga chamado e conclui designação
    inactivateStakeOrganization(CONTAGEM_STAKE_ID, org.id);
    releaseStakeCalling(CONTAGEM_STAKE_ID, calling.id);
    completeStakeAssignment(CONTAGEM_STAKE_ID, assignment.id);

    const metricsAfter = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);

    assert.equal(metricsAfter.activeOrganizationsCount, metricsBefore.activeOrganizationsCount - 1);
    assert.equal(metricsAfter.activeCallingsCount, metricsBefore.activeCallingsCount - 1);
    assert.equal(metricsAfter.activeAssignmentsCount, metricsBefore.activeAssignmentsCount - 1);
  });

  it('4. Deve identificar a próxima reunião do Sumo Conselho agendada e ignorar concluídas e canceladas', () => {
    const formatIso = (d: Date) => d.toISOString().slice(0, 10);
    const today = new Date();
    const pastDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    const canceledDate = new Date(today.getTime() + 5 * 24 * 60 * 60 * 1000);
    const nearFutureDate = new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000);
    const farFutureDate = new Date(today.getTime() + 40 * 24 * 60 * 60 * 1000);

    const nearIso = formatIso(nearFutureDate);
    const [ny, nm, nd] = nearIso.split('-');
    const nearDisplay = `${nd}/${nm}/${ny}`;

    // Cria uma reunião concluída no passado
    const pastMeeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: formatIso(pastDate),
      agendaTopics: ['Alinhamento inicial'],
    });
    completeStakeCouncilMeeting(CONTAGEM_STAKE_ID, pastMeeting.id);

    // Cria uma reunião cancelada
    const canceledMeeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: formatIso(canceledDate),
      agendaTopics: ['Treinamento cancelado'],
    });
    cancelStakeCouncilMeeting(CONTAGEM_STAKE_ID, canceledMeeting.id);

    // Cria duas reuniões agendadas futuras
    createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: formatIso(farFutureDate),
      agendaTopics: ['Aprovação orçamentária'],
    });
    const nearestFutureMeeting = createStakeCouncilMeeting(CONTAGEM_STAKE_ID, {
      date: nearIso,
      agendaTopics: ['Apoio de lideranças'],
      notes: 'Sala do Sumo Conselho às 08h',
    });

    const metrics = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);

    assert.ok(metrics.nextScheduledMeeting);
    assert.equal(metrics.nextScheduledMeeting.id, nearestFutureMeeting.id);
    assert.equal(metrics.nextScheduledMeeting.date, nearIso);
    assert.equal(metrics.nextScheduledMeeting.status, 'scheduled');
    assert.equal(formatMeetingDateDisplay(metrics.nextScheduledMeeting.date), nearDisplay);
  });

  it('5. Não deve modificar nem interferir em frequência (sessões e registros permanecem intactos)', () => {
    const rawDataBefore = (db as any).data;
    const sessionsBefore = JSON.stringify(rawDataBefore.sessions);
    const recordsBefore = JSON.stringify(rawDataBefore.records);

    // Executa as métricas do painel executivo
    const metrics = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);
    assert.ok(metrics);

    const rawDataAfter = (db as any).data;
    const sessionsAfter = JSON.stringify(rawDataAfter.sessions);
    const recordsAfter = JSON.stringify(rawDataAfter.records);

    assert.equal(sessionsAfter, sessionsBefore, 'AttendanceSession não pode ser mutado');
    assert.equal(recordsAfter, recordsBefore, 'AttendanceRecord não pode ser mutado');
  });

  it('6. Não deve modificar membros, unidades ou grupos vinculados', () => {
    const rawDataBefore = (db as any).data;
    const membersBefore = JSON.stringify(rawDataBefore.members);
    const unitsBefore = JSON.stringify(rawDataBefore.units);
    const groupsBefore = JSON.stringify(rawDataBefore.groups);

    // Executa as métricas do painel executivo
    const metrics = getStakeDashboardMetrics(CONTAGEM_STAKE_ID);
    assert.ok(metrics);

    const rawDataAfter = (db as any).data;
    const membersAfter = JSON.stringify(rawDataAfter.members);
    const unitsAfter = JSON.stringify(rawDataAfter.units);
    const groupsAfter = JSON.stringify(rawDataAfter.groups);

    assert.equal(membersAfter, membersBefore, 'Membros devem permanecer estritamente intactos');
    assert.equal(unitsAfter, unitsBefore, 'Unidades devem permanecer estritamente intactas');
    assert.equal(groupsAfter, groupsBefore, 'Grupos vinculados devem permanecer estritamente intactos');
  });
});

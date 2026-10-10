import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import type { Member, Stake, StakeOrganization, Unit } from '../../types';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import { StewardshipAssignmentList } from '@/components/stake/management/stewardship-assignment-list';
import StakeStewardshipsPage from '../../../app/(app)/estaca/sumo/mordomias/page';
import {
  completeStakeAssignment, createStakeAssignment, getStakeAssignment,
  getStakeStewardshipOverview, updateStakeAssignment,
} from '../stake-assignments';
import { CONTAGEM_STAKE_ID } from '../stakes';

const noop = () => {};

function firstMemberForUnit(unitId: string): Member {
  const member = db.getMembers(unitId)[0];
  assert.ok(member);
  return member;
}

function createOtherStakeContext() {
  const stake: Stake = {
    id: 'stake_externa', name: 'Estaca Externa', status: 'active', createdAt: '', updatedAt: '',
  };
  const unit: Unit = { id: 'u_externa', name: 'Ala Externa', active: true, stakeId: stake.id };
  const member: Member = {
    id: 'm_externo', unitId: unit.id, fullName: 'Membro Externo', gender: 'M',
    participatesInAttendance: true, createdAt: '', updatedAt: '',
  };
  const organization: StakeOrganization = {
    id: 'so_externa', stakeId: stake.id, name: 'Organização Externa', type: 'outro',
    status: 'active', createdAt: '', updatedAt: '',
  };
  db.saveStake(stake);
  db.saveUnit(unit);
  db.saveMemberForUnit(member, unit.id);
  db.saveStakeOrganization(organization);
  return { stake, unit, member, organization };
}

describe('SUMO - Mordomias e Acompanhamento', () => {
  beforeEach(() => db.resetDemoData());

  it('carrega a visão agregada com opções limitadas à Estaca e métricas sem duplicidade', () => {
    const member = firstMemberForUnit('u1');
    createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      title: 'Acompanhamento da Ala Barreiro',
      relatedUnitIds: ['u1', 'u2'],
      relatedOrganizationId: 'so_sumo_conselho',
    });
    createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      title: 'Apoio administrativo',
      relatedUnitIds: ['u1'],
      relatedOrganizationId: 'so_sumo_conselho',
    });
    createOtherStakeContext();

    const overview = getStakeStewardshipOverview(CONTAGEM_STAKE_ID);
    assert.equal(overview.activeAssignments.length, 2);
    assert.equal(overview.metrics.activeLeadersCount, 1);
    assert.equal(overview.metrics.accompaniedUnitsCount, 2);
    assert.equal(overview.metrics.accompaniedOrganizationsCount, 1);
    assert.equal(overview.metrics.activeAssignmentsCount, 2);
    assert.ok(overview.members.every(option => option.unitId !== 'u_externa'));
    assert.ok(overview.units.every(unit => unit.stakeId === CONTAGEM_STAKE_ID));
    assert.ok(overview.organizations.every(org => org.stakeId === CONTAGEM_STAKE_ID));
  });

  it('lista designações enriquecidas com responsável, unidade e organização, sem exibir apenas IDs', () => {
    const member = firstMemberForUnit('u1');
    createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      title: 'Acompanhamento da Ala Barreiro',
      relatedUnitIds: ['u1'],
      relatedOrganizationId: 'so_sumo_conselho',
      startDate: '2026-09-22',
    });
    const overview = getStakeStewardshipOverview(CONTAGEM_STAKE_ID);
    const html = renderToStaticMarkup(
      <StewardshipAssignmentList
        assignments={overview.activeAssignments}
        onView={noop}
        onEdit={noop}
        onComplete={noop}
      />
    );
    assert.match(html, /Acompanhamento da Ala Barreiro/);
    assert.match(html, new RegExp(member.fullName));
    assert.match(html, /Unidade de origem: Ala Barreiro/);
    assert.match(html, /Unidades: Ala Barreiro/);
    assert.match(html, /Organização: Sumo Conselho/);
    assert.match(html, /22\/09\/2026/);
  });

  it('cria, edita e conclui designação preservando o mesmo registro no histórico', () => {
    const member = firstMemberForUnit('u1');
    const created = createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id,
      title: 'Acompanhamento inicial',
      responsibilityType: 'unidade',
      relatedUnitIds: ['u1'],
      notes: 'Observação inicial',
    });
    const updated = updateStakeAssignment(CONTAGEM_STAKE_ID, created.id, {
      title: 'Acompanhamento atualizado',
      relatedUnitIds: ['u1', 'u2'],
      relatedOrganizationId: 'so_sumo_conselho',
      notes: 'Observação atualizada',
    });
    assert.equal(updated.id, created.id);
    assert.deepEqual(updated.relatedUnitIds, ['u1', 'u2']);
    assert.equal(updated.relatedOrganizationId, 'so_sumo_conselho');

    const completed = completeStakeAssignment(CONTAGEM_STAKE_ID, created.id, { endDate: '2026-09-30' });
    assert.equal(completed.id, created.id);
    assert.equal(completed.status, 'completed');
    assert.equal(completed.title, 'Acompanhamento atualizado');
    assert.equal(completed.notes, 'Observação atualizada');
    assert.equal(getStakeAssignment(CONTAGEM_STAKE_ID, created.id)?.endDate, '2026-09-30');
    const overview = getStakeStewardshipOverview(CONTAGEM_STAKE_ID);
    assert.equal(overview.activeAssignments.some(item => item.assignment.id === created.id), false);
    assert.equal(overview.completedAssignments.some(item => item.assignment.id === created.id), true);
  });

  it('bloqueia membro, unidade e organização de outra Estaca em criação e edição', () => {
    const external = createOtherStakeContext();
    const member = firstMemberForUnit('u1');
    assert.throws(
      () => createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: external.member.id, title: 'Membro inválido',
      }),
      /não pertence a uma unidade desta Estaca/
    );
    assert.throws(
      () => createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: member.id, title: 'Unidade inválida', relatedUnitIds: [external.unit.id],
      }),
      /não pertence a esta Estaca/
    );
    assert.throws(
      () => createStakeAssignment(CONTAGEM_STAKE_ID, {
        memberId: member.id, title: 'Organização inválida', relatedOrganizationId: external.organization.id,
      }),
      /escopo da Estaca/
    );
    const valid = createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id, title: 'Designação válida',
    });
    assert.throws(
      () => updateStakeAssignment(CONTAGEM_STAKE_ID, valid.id, { relatedUnitIds: [external.unit.id] }),
      /não pertence a esta Estaca/
    );
    assert.throws(
      () => updateStakeAssignment(CONTAGEM_STAKE_ID, valid.id, { relatedOrganizationId: external.organization.id }),
      /escopo da Estaca/
    );
  });

  it('isola listagens por stakeId e não expõe designações de outra Estaca', () => {
    const external = createOtherStakeContext();
    const foreign = createStakeAssignment(external.stake.id, {
      memberId: external.member.id,
      title: 'Acompanhamento externo',
      relatedUnitIds: [external.unit.id],
      relatedOrganizationId: external.organization.id,
    });
    const overview = getStakeStewardshipOverview(CONTAGEM_STAKE_ID);
    assert.equal(overview.activeAssignments.some(item => item.assignment.id === foreign.id), false);
    assert.equal(getStakeAssignment(CONTAGEM_STAKE_ID, foreign.id), undefined);
    assert.throws(
      () => completeStakeAssignment(CONTAGEM_STAKE_ID, foreign.id),
      /escopo da Estaca/
    );
  });

  it('carrega a página oficial com cabeçalho, resumo e ações do módulo', () => {
    const scope = { stake: db.getStake(CONTAGEM_STAKE_ID)!, units: db.getUnitsByStake(CONTAGEM_STAKE_ID) };
    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={scope}><StakeStewardshipsPage /></StakeScopeProvider>
    );
    assert.match(html, /Mordomias e Acompanhamento/);
    assert.match(html, /Responsabilidades dos líderes e acompanhamento das unidades/);
    assert.match(html, /Voltar para Home do SUMO/);
    assert.match(html, /Nova designação/);
    assert.match(html, /Conselheiros com designações ativas/);
  });

  it('mantém Member, Unit, UnitGroup, AttendanceSession e AttendanceRecord intactos', () => {
    const dataBefore = (db as any).data;
    const snapshots = {
      members: JSON.stringify(dataBefore.members),
      units: JSON.stringify(dataBefore.units),
      groups: JSON.stringify(dataBefore.groups),
      sessions: JSON.stringify(dataBefore.sessions),
      records: JSON.stringify(dataBefore.records),
    };
    const member = firstMemberForUnit('u1');
    const assignment = createStakeAssignment(CONTAGEM_STAKE_ID, {
      memberId: member.id, title: 'Acompanhamento de integridade', relatedUnitIds: ['u1'],
    });
    updateStakeAssignment(CONTAGEM_STAKE_ID, assignment.id, { notes: 'Registro administrativo' });
    completeStakeAssignment(CONTAGEM_STAKE_ID, assignment.id);
    getStakeStewardshipOverview(CONTAGEM_STAKE_ID);

    const dataAfter = (db as any).data;
    assert.equal(JSON.stringify(dataAfter.members), snapshots.members);
    assert.equal(JSON.stringify(dataAfter.units), snapshots.units);
    assert.equal(JSON.stringify(dataAfter.groups), snapshots.groups);
    assert.equal(JSON.stringify(dataAfter.sessions), snapshots.sessions);
    assert.equal(JSON.stringify(dataAfter.records), snapshots.records);
  });
});

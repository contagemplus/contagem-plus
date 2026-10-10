import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import type { AttendanceSession, Member, Stake } from '../../types';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import { ManagedUnitList } from '@/components/stake/management/managed-unit-list';
import { ManagedUnitOverview } from '@/components/stake/management/managed-unit-overview';
import { ManagedGroupList } from '@/components/stake/management/managed-groups';
import GestaoPage from '../../../app/(app)/estaca/gestao/page';
import ManagedUnitDetailPage from '../../../app/(app)/estaca/gestao/unidades/[id]/page';
import {
  createUnitFromAdministrativeForm, createUnitGroup, getManagedUnitDetails,
  inactivateUnit, inactivateUnitGroup, listManagedUnits,
  reactivateUnit, reactivateUnitGroup, updateUnitFromAdministrativeForm,
  updateUnitGroup,
} from '../stake-management';
import { CONTAGEM_STAKE_ID } from '../stakes';

const noop = () => {};
const newUnit = { name: 'Ramo Nova Esperança', unitType: 'ramo' as const, meetingTime: '09:00', meetingLocation: 'Centro' };
const groupData = { name: 'Grupo Olhos da Serra', dayOfWeek: 'Domingo', time: '18:00', location: 'Rua do Grupo', onlineUrl: 'https://example.org/reuniao' };

function otherStake(): void {
  const stake: Stake = { id: 'stake_outro', name: 'Outra Estaca', status: 'active', createdAt: '', updatedAt: '' };
  db.saveStake(stake);
  db.saveUnit({ id: 'u_outro', name: 'Ala Externa', stakeId: stake.id, active: true });
}

describe('GESTÃO: consultas e interface administrativa', () => {
  beforeEach(() => db.resetDemoData());

  it('lista só as unidades da Estaca, renderiza nome, tipo, status e grupos ativos', () => {
    otherStake();
    const units = listManagedUnits(CONTAGEM_STAKE_ID);
    assert.ok(units.some(item => item.unit.id === 'u1' && item.unitType === 'ala' && item.activeGroupCount === 1));
    assert.ok(units.some(item => item.unit.id === 'u5' && item.unitType === 'ramo'));
    assert.ok(units.every(item => item.unit.stakeId === CONTAGEM_STAKE_ID));
    const html = renderToStaticMarkup(<ManagedUnitList units={units} status="active" />);
    assert.match(html, /Ala Barreiro/);
    assert.match(html, /Ramo Amazonas/);
    assert.match(html, /1 grupo vinculado ativo/);
    assert.match(html, /\/estaca\/gestao\/unidades\/u1/);
    assert.doesNotMatch(html, /Ala Externa/);
  });

  it('busca com normalização de nomes e separa unidades ativas e inativas', () => {
    inactivateUnit(CONTAGEM_STAKE_ID, 'u2');
    assert.deepEqual(listManagedUnits(CONTAGEM_STAKE_ID, { search: '  BARREIRO ', status: 'active' }).map(item => item.unit.id), ['u1']);
    assert.deepEqual(listManagedUnits(CONTAGEM_STAKE_ID, { search: 'Eldorado', status: 'inactive' }).map(item => item.unit.id), ['u2']);
    assert.equal(listManagedUnits(CONTAGEM_STAKE_ID, { status: 'active' }).some(item => item.unit.id === 'u2'), false);
    assert.equal(listManagedUnits(CONTAGEM_STAKE_ID, { status: 'inactive' }).some(item => item.unit.id === 'u1'), false);
    const html = renderToStaticMarkup(<ManagedUnitList units={listManagedUnits(CONTAGEM_STAKE_ID, { status: 'inactive' })} status="inactive" />);
    assert.match(html, /Inativa/);
    assert.doesNotMatch(html, /Ala Barreiro/);
  });

  it('mantém o menu administrativo e expõe a rota de detalhe', async () => {
    const scope = { stake: db.getStake(CONTAGEM_STAKE_ID)!, units: db.getUnitsByStake(CONTAGEM_STAKE_ID) };
    const html = renderToStaticMarkup(<StakeScopeProvider scope={scope}><GestaoPage /></StakeScopeProvider>);
    assert.match(html, /<h1[^>]*>Gestão<\/h1>/);
    assert.match(html, /Estaca Contagem/);
    assert.match(html, /Unidades da Estaca|Ativas|Inativas/);
    const route = await ManagedUnitDetailPage({ params: Promise.resolve({ id: 'u1' }) });
    assert.equal(route.props.unitId, 'u1');
  });

  it('exibe informações da unidade e os grupos vinculados sem criar uma unidade para o grupo', () => {
    const details = getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u1');
    const html = renderToStaticMarkup(
      <>
        <ManagedUnitOverview details={details} onEdit={noop} onInactivate={noop} onReactivate={noop} />
        <ManagedGroupList groups={details.groups} unitActive onEdit={noop} onInactivate={noop} onReactivate={noop} />
      </>
    );
    assert.match(html, /Ala Barreiro/);
    assert.match(html, /Estaca Contagem/);
    assert.match(html, /Grupo Olhos d&#x27;Água/);
    assert.match(html, /Encerrar/);
    assert.equal(db.getUnit('g_olhos_dagua'), undefined);
    assert.throws(() => getManagedUnitDetails('stake_outro', 'u1'), /Estaca/);
    otherStake();
    assert.throws(() => getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u_outro'), /escopo/);
  });

  it('encerrar e reativar grupo altera a apresentação, preservando ID, sessão, registro e membro', () => {
    const member: Member = {
      id: 'person-ui-group', unitId: 'u1', fullName: 'Joana', gender: 'F',
      participatesInAttendance: true, createdAt: '', updatedAt: '',
    };
    const created = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupData).group;
    db.saveMemberForUnit({ ...member, assignedGroupId: created.id }, 'u1');
    const session: AttendanceSession = {
      id: 'session-ui-group', unitId: 'u1', groupId: created.id,
      sessionDate: '2026-09-06', visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '',
    };
    db.saveSessionForUnit(session, [{
      id: 'r_session-ui-group_person-ui-group', sessionId: session.id,
      memberId: member.id, memberNameSnapshot: member.fullName, present: true,
    }], 'u1');
    assert.equal(db.getGroup(created.id)?.onlineUrl, groupData.onlineUrl);
    inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', created.id);
    let details = getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u1');
    let html = renderToStaticMarkup(<ManagedGroupList groups={details.groups} unitActive onEdit={noop} onInactivate={noop} onReactivate={noop} />);
    assert.match(html, /Grupo Olhos da Serra/);
    assert.match(html, /Encerrado/);
    assert.match(html, /Reativar/);
    assert.equal(db.getGroupSessions(created.id).some(item => item.id === session.id), true);
    assert.equal(db.getRecordsForSession(session.id).length, 1);
    assert.equal(db.getMemberForUnit(member.id, 'u1')?.assignedGroupId, created.id);
    reactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', created.id);
    details = getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u1');
    html = renderToStaticMarkup(<ManagedGroupList groups={details.groups} unitActive onEdit={noop} onInactivate={noop} onReactivate={noop} />);
    assert.match(html, /Grupo Olhos da Serra/);
    assert.match(html, /Encerrar/);
    assert.equal(db.getGroup(created.id)?.id, created.id);
  });

  it('edita as informações do grupo por serviço mantendo o vínculo com a unidade', () => {
    const created = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', groupData).group;
    const edited = updateUnitGroup(CONTAGEM_STAKE_ID, 'u1', created.id, {
      name: 'Grupo Serra Atualizado', dayOfWeek: 'Domingo', time: '19:00',
      location: 'Novo local', onlineUrl: '',
    });
    assert.equal(edited.id, created.id);
    assert.equal(edited.responsibleUnitId, 'u1');
    assert.equal(edited.time, '19:00');
    assert.equal(edited.onlineUrl, undefined);
    assert.throws(() => updateUnitGroup(CONTAGEM_STAKE_ID, 'u2', created.id, groupData), /escopo/);
  });

  it('cria unidade com perfil e bloqueia o tipo grupo e o acesso a outra Estaca', () => {
    const unit = createUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, newUnit);
    assert.equal(unit.stakeId, CONTAGEM_STAKE_ID);
    assert.equal(db.getUnitProfile(unit.id)?.unitType, 'ramo');
    assert.equal(db.getUnitProfile(unit.id)?.sacramentMeeting.time, '09:00');
    assert.throws(() => createUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, { ...newUnit, unitType: 'grupo' as 'ala' }), /UnitGroup/);
    assert.throws(() => createUnitFromAdministrativeForm('stake_outro', newUnit), /Estaca/);
    assert.throws(() => createUnitGroup('stake_outro', unit.id, groupData), /Estaca/);
  });

  it('edita unidade sem perder perfil existente e mantém unidade inativa consultável', () => {
    const before = db.getUnitProfile('u1');
    assert.ok(before);
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, 'u1', {
      name: 'Ala Barreiro Atualizada', unitType: 'ala', meetingTime: '11:00', meetingLocation: 'Novo local',
    });
    assert.equal(db.getUnitProfile('u1')?.leadership.length, before.leadership.length);
    assert.equal(db.getUnitProfile('u1')?.sacramentMeeting.time, '11:00');
    inactivateUnit(CONTAGEM_STAKE_ID, 'u1');
    const details = getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u1');
    const html = renderToStaticMarkup(<ManagedUnitOverview details={details} onEdit={noop} onInactivate={noop} onReactivate={noop} />);
    assert.match(html, /Inativa/);
    assert.match(html, /Reativar unidade/);
    assert.doesNotMatch(html, />Editar unidade</);
    assert.throws(() => updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, 'u1', newUnit), /inativa/);
    reactivateUnit(CONTAGEM_STAKE_ID, 'u1');
    assert.equal(getManagedUnitDetails(CONTAGEM_STAKE_ID, 'u1').unit.active, true);
  });
});

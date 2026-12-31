import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  HIGH_COUNCIL_MISSIONARY_RESPONSIBILITY_CODES,
  getMatchedMissionaryResponsibilities,
  hasMissionaryHighCouncilResponsibility,
} from '@/lib/constants/account-management';
import { db } from '@/lib/storage';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import { createPendingAccount } from '@/lib/services/account-management';
import {
  canAccessAllStakeUnits,
  canAccessAllUnitsMissionaryCoordination,
  getUserResponsibleUnitIds,
  resolveAccountPermissions,
  updateAccountPermissions,
} from '@/lib/services/account-permissions';
import { getUserAccessSwitchInfo, resolveEffectiveSupabaseUser } from '@/lib/services/access-switching';
import { getUserMissionaryPermissions } from '@/lib/services/stake-mission-coordination';
import { canManageMissionaryGuide } from '@/lib/services/stake-missionary-guide';
import {
  assertServerExportAccess,
  assertServerUnitAccess,
  type VerifiedServerSession,
} from '@/lib/server/auth-guard';
import {
  handleCreateLeaderAccount,
  handleUpdateLeaderAccount,
  type LeaderAccountsStore,
  type LeaderProfileDbRow,
} from '@/lib/server/leader-accounts';
import { buildDbDataFromSupabaseRows } from '@/lib/supabase/client-hydrator';
import type { User } from '@/lib/types';

const IDS = {
  stake: '20000000-0000-4000-8000-00000000000b',
  actor: '10000000-0000-4000-8000-000000000010',
  member: '40000000-0000-4000-8000-000000000010',
  unitA: '30000000-0000-4000-8000-0000000000b1',
  unitB: '30000000-0000-4000-8000-0000000000b2',
  unitC: '30000000-0000-4000-8000-0000000000b3',
  hcUser: '10000000-0000-4000-8000-000000000090',
};

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });

describe('Escopo de unidades e Coordenação Missionária do Sumo Conselho', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Detecta todas as 9 designações missionárias e ignora itens não missionários', () => {
    for (const code of HIGH_COUNCIL_MISSIONARY_RESPONSIBILITY_CODES) {
      assert.equal(
        hasMissionaryHighCouncilResponsibility([code]),
        true,
        `Deveria detectar "${code}" como designação missionária`
      );
    }

    assert.deepEqual(
      getMatchedMissionaryResponsibilities([
        'VA5 — Batismos de Conversos',
        'RT3 — Futuros Missionários',
        'Obra Missionária',
        'VA5',
      ]),
      ['VA5', 'RT3', 'Obra Missionária']
    );

    assert.equal(
      hasMissionaryHighCouncilResponsibility([
        'VA1',
        'VA2',
        'RT1',
        'RT9',
        'Autossuficiência',
        'Centro do FamilySearch',
        'Patrimônio',
      ]),
      false
    );
  });

  it('2. Sumo Conselheiro sem designação missionária inicia restrito à ala designada e pode ser liberado para todas', () => {
    const activeUnits = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    assert.ok(activeUnits.length >= 2);
    const assignedUnit = activeUnits[0];

    const { account } = createPendingAccount({
      memberId: 'mem_hc_sem_missao',
      memberName: 'Carlos Sintético Conselho',
      memberUnitId: assignedUnit.id,
      memberUnitName: assignedUnit.name,
      username: 'carlos.conselho',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: assignedUnit.id,
        responsibleUnitName: assignedUnit.name,
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Líder Sintético',
        responsibilities: ['VA1', 'Autossuficiência'],
        isAuditor: false,
      },
    });

    const user: User = {
      id: account.id,
      username: account.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const initialPerms = resolveAccountPermissions(account);
    assert.equal(initialPerms.accessMode, 'restrito');
    assert.equal(initialPerms.highCouncilUnitScope, 'assigned_unit');
    assert.equal(initialPerms.highCouncilMissionaryScope, 'assigned_unit');
    assert.equal(canAccessAllStakeUnits(user, CONTAGEM_STAKE_ID), false);
    assert.equal(canAccessAllUnitsMissionaryCoordination(user, CONTAGEM_STAKE_ID), false);
    assert.deepEqual(getUserResponsibleUnitIds(user, CONTAGEM_STAKE_ID), [assignedUnit.id]);
    assert.deepEqual(
      getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID).editableUnitIds,
      [assignedUnit.id]
    );
    assert.equal(canManageMissionaryGuide(user, CONTAGEM_STAKE_ID), false);

    // Libera todas as unidades da Estaca nas permissões (mantendo modo Restrito)
    const updatedAcc = updateAccountPermissions(account.id, {
      accessMode: 'restrito',
      highCouncilUnitScope: 'all_units',
    });
    const nextPerms = resolveAccountPermissions(updatedAcc);
    assert.equal(nextPerms.accessMode, 'restrito');
    assert.equal(nextPerms.highCouncilUnitScope, 'all_units');
    assert.equal(nextPerms.highCouncilMissionaryScope, 'all_units');

    assert.equal(canAccessAllStakeUnits(user, CONTAGEM_STAKE_ID), true);
    assert.equal(canAccessAllUnitsMissionaryCoordination(user, CONTAGEM_STAKE_ID), true);
    assert.equal(
      getUserResponsibleUnitIds(user, CONTAGEM_STAKE_ID).length,
      activeUnits.length
    );
    assert.equal(getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID).canEditAll, true);
    assert.equal(
      getUserAccessSwitchInfo(user).responsibleUnits.length,
      activeUnits.length
    );
    // Guia de Coordenação Missionária continua exclusivo de quem tem Acesso Geral
    assert.equal(canManageMissionaryGuide(user, CONTAGEM_STAKE_ID), false);
  });

  it('3. Sumo Conselheiro com designação missionária libera Coordenação Missionária de todas as alas por padrão e aceita restrição', () => {
    const activeUnits = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    const assignedUnit = activeUnits[0];

    const { account } = createPendingAccount({
      memberId: 'mem_hc_missao',
      memberName: 'Rafael Sintético Missão',
      memberUnitId: assignedUnit.id,
      memberUnitName: assignedUnit.name,
      username: 'rafael.missao',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: assignedUnit.id,
        responsibleUnitName: assignedUnit.name,
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Segundo Conselheiro da Estaca',
        responsibleCounselorName: 'Líder Sintético',
        responsibilities: ['VA5', 'Obra Missionária'],
        isAuditor: false,
      },
    });

    const user: User = {
      id: account.id,
      username: account.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const perms = resolveAccountPermissions(account);
    assert.equal(perms.highCouncilUnitScope, 'assigned_unit');
    assert.equal(perms.highCouncilMissionaryScope, 'all_units');
    // Não concede acesso completo às outras alas/unidades
    assert.equal(canAccessAllStakeUnits(user, CONTAGEM_STAKE_ID), false);
    assert.deepEqual(getUserResponsibleUnitIds(user, CONTAGEM_STAKE_ID), [assignedUnit.id]);
    // Mas libera Coordenação Missionária em todas as alas
    assert.equal(canAccessAllUnitsMissionaryCoordination(user, CONTAGEM_STAKE_ID), true);
    assert.equal(getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID).canEditAll, true);
    assert.equal(
      getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID).editableUnitIds.length,
      activeUnits.length
    );

    // Admin restringe explicitamente para somente a ala designada
    updateAccountPermissions(account.id, {
      accessMode: 'restrito',
      highCouncilUnitScope: 'assigned_unit',
      highCouncilMissionaryScope: 'assigned_unit',
    });
    assert.equal(canAccessAllUnitsMissionaryCoordination(user, CONTAGEM_STAKE_ID), false);
    assert.deepEqual(
      getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID).editableUnitIds,
      [assignedUnit.id]
    );
  });

  it('4. assertServerUnitAccess, assertServerExportAccess e resolveEffectiveSupabaseUser respeitam os dois escopos', () => {
    const baseSession: VerifiedServerSession = {
      backend: 'supabase',
      userId: IDS.hcUser,
      username: 'rafael.missao',
      email: 'rafael@example.test',
      role: 'estaca',
      stakeId: IDS.stake,
      unitId: null,
      accessMode: 'restrito',
      unitAccessScope: null,
      unitFullAccess: true,
      delegatedUnitIds: [IDS.unitA],
      permissionsOverride: {
        highCouncilUnitScope: 'assigned_unit',
        highCouncilMissionaryScope: 'all_units',
      },
      status: 'active',
    };

    // Com apenas Coordenação Missionária em todas as alas:
    assert.equal(assertServerUnitAccess(baseSession, IDS.stake, IDS.unitA, 'full').ok, true);
    assert.equal(assertServerUnitAccess(baseSession, IDS.stake, IDS.unitB, 'full').ok, false);
    assert.equal(
      assertServerUnitAccess(baseSession, IDS.stake, IDS.unitB, 'missionary_coordination').ok,
      true
    );
    assert.equal(
      assertServerExportAccess(baseSession, {
        scope: 'estaca',
        stakeId: IDS.stake,
        unitId: IDS.unitB,
      }).ok,
      false
    );

    // Com acesso a todas as unidades liberado:
    const allUnitsSession: VerifiedServerSession = {
      ...baseSession,
      permissionsOverride: {
        highCouncilUnitScope: 'all_units',
        highCouncilMissionaryScope: 'all_units',
      },
    };
    assert.equal(assertServerUnitAccess(allUnitsSession, IDS.stake, IDS.unitB, 'full').ok, true);
    assert.equal(
      assertServerExportAccess(allUnitsSession, {
        scope: 'estaca',
        stakeId: IDS.stake,
        unitId: IDS.unitB,
      }).ok,
      true
    );

    // resolveEffectiveSupabaseUser permite trocar para unidade B somente com highCouncilUnitScope = all_units
    const units = [
      { id: IDS.unitA, stakeId: IDS.stake, name: 'Ala Alfa', active: true },
      { id: IDS.unitB, stakeId: IDS.stake, name: 'Ala Beta', active: true },
    ];
    const storedStakeRaw = JSON.stringify({
      id: IDS.hcUser,
      username: 'rafael.missao',
      role: 'estaca',
      stakeId: IDS.stake,
    });
    const storedAuthRaw = JSON.stringify({
      id: IDS.hcUser,
      username: 'rafael.missao',
      role: 'unidade',
      stakeId: IDS.stake,
      unitId: IDS.unitB,
    });

    const restrictedSwitch = resolveEffectiveSupabaseUser(
      {
        userId: IDS.hcUser,
        username: 'rafael.missao',
        role: 'estaca',
        stakeId: IDS.stake,
        accessMode: 'restrito',
        delegatedUnitIds: [IDS.unitA],
        permissionsOverride: { highCouncilUnitScope: 'assigned_unit' },
      },
      { storedStakeRaw, storedAuthRaw, availableUnits: units }
    );
    assert.equal(restrictedSwitch.effectiveUser.role, 'estaca');

    const allowedSwitch = resolveEffectiveSupabaseUser(
      {
        userId: IDS.hcUser,
        username: 'rafael.missao',
        role: 'estaca',
        stakeId: IDS.stake,
        accessMode: 'restrito',
        delegatedUnitIds: [IDS.unitA],
        permissionsOverride: { highCouncilUnitScope: 'all_units' },
      },
      { storedStakeRaw, storedAuthRaw, availableUnits: units }
    );
    assert.equal(allowedSwitch.effectiveUser.role, 'unidade');
    assert.equal(allowedSwitch.effectiveUser.unitId, IDS.unitB);
  });

  it('5. API de contas persiste escopos, sincroniza delegações e hidrata corretamente', async () => {
    let profileRow: LeaderProfileDbRow = {
      id: IDS.hcUser,
      stake_id: IDS.stake,
      unit_id: null,
      member_id: IDS.member,
      username: 'lider.sintetico',
      email: 'lider@example.test',
      role: 'estaca',
      calling_title: 'Sumo Conselheiro',
      access_mode: 'restrito',
      unit_access_scope: null,
      unit_full_access: true,
      permissions_override: null,
      status: 'active',
      is_system_admin: false,
    };
    const delegationsHistory: string[][] = [];

    const store: LeaderAccountsStore = {
      getMemberInStake: async () => ({
        id: IDS.member,
        fullName: 'Líder Sintético API',
        unitId: IDS.unitA,
      }),
      getUnitInStake: async (uid) =>
        [IDS.unitA, IDS.unitB, IDS.unitC].includes(uid)
          ? { id: uid, name: 'Unidade Sintética' }
          : null,
      listActiveUnitIdsInStake: async () => [IDS.unitA, IDS.unitB, IDS.unitC],
      getStakeSumoProfileUnitId: async () => IDS.unitA,
      findProfileByMemberInStake: async () => null,
      findProfileByUsernameInStake: async () => null,
      getProfileByIdInStake: async () => profileRow,
      createAuthUser: async () => ({ ok: true, userId: IDS.hcUser }),
      deleteAuthUser: async () => {},
      setAuthUserBanned: async () => {},
      insertProfile: async (row) => {
        profileRow = {
          ...profileRow,
          permissions_override: row.permissions_override,
          access_mode: row.access_mode,
          unit_full_access: row.unit_full_access,
        };
        return { ok: true, createdAt: '2026-12-30T12:00:00.000Z' };
      },
      updateProfile: async (_id, _stakeId, patch) => {
        profileRow = {
          ...profileRow,
          ...patch,
        };
        return { ok: true };
      },
      replaceUserDelegations: async ({ unitIds }) => {
        delegationsHistory.push(unitIds);
        return { ok: true };
      },
      cancelPendingInvites: async () => {},
      insertInvite: async () => ({
        ok: true,
        id: '50000000-0000-4000-8000-000000000010',
        createdAt: '2026-12-30T12:00:00.000Z',
      }),
      upsertStakeSumoProfile: async () => ({ ok: true }),
      syncUnitSumoCalling: async () => {},
      writeAuditLog: async () => {},
    };

    const deps = {
      useSupabase: true,
      store,
      rateLimitChecker: ALLOW_RATE,
      getSupabaseSession: async () => ({
        userId: IDS.actor,
        email: 'admin@example.test',
        aal: 'aal1' as const,
        profile: {
          stake_id: IDS.stake,
          unit_id: null,
          username: 'estaca',
          email: 'admin@example.test',
          role: 'estaca' as const,
          access_mode: 'geral' as const,
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
    };

    // Criação com designação missionária (RT8): libera Coordenação Missionária de todas as alas por padrão
    const createReq = new NextRequest('https://contagem.local/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: IDS.member,
        username: 'lider.sintetico',
        accessArea: 'estaca',
        callingTitle: 'Sumo Conselheiro',
        highCouncilDetails: {
          responsibleUnitId: IDS.unitA,
          assignmentType: 'unidade',
          responsibleCounselorTitle: 'Primeiro Conselheiro',
          responsibilities: ['RT8'],
          isAuditor: false,
        },
      }),
    });
    const createRes = await handleCreateLeaderAccount(createReq, deps);
    assert.equal(createRes.status, 201);
    assert.equal(profileRow.permissions_override?.highCouncilUnitScope, 'assigned_unit');
    assert.equal(profileRow.permissions_override?.highCouncilMissionaryScope, 'all_units');
    assert.deepEqual(delegationsHistory[0], [IDS.unitA]);

    // update_permissions para all_units: delega todas as unidades ativas
    const grantAllReq = new NextRequest(`https://contagem.local/api/accounts/${IDS.hcUser}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_permissions',
        accessMode: 'restrito',
        highCouncilUnitScope: 'all_units',
      }),
    });
    const grantAllRes = await handleUpdateLeaderAccount(grantAllReq, IDS.hcUser, deps);
    assert.equal(grantAllRes.status, 200);
    assert.equal(profileRow.permissions_override?.highCouncilUnitScope, 'all_units');
    assert.equal(profileRow.permissions_override?.highCouncilMissionaryScope, 'all_units');
    assert.deepEqual(delegationsHistory[1], [IDS.unitA, IDS.unitB, IDS.unitC]);

    // Hidratação mantém escopos e preserva responsibleUnitId vindo de stake_sumo_profiles
    const hydrated = buildDbDataFromSupabaseRows(
      {
        userId: IDS.hcUser,
        username: 'lider.sintetico',
        role: 'estaca',
        stakeId: IDS.stake,
        accessMode: 'restrito',
        unitFullAccess: true,
        delegatedUnitIds: [IDS.unitB, IDS.unitA, IDS.unitC],
      },
      {
        stakes: [{ id: IDS.stake, name: 'Estaca Sintética', status: 'active', created_at: '', updated_at: '' }],
        units: [
          { id: IDS.unitA, stake_id: IDS.stake, name: 'Ala Alfa', active: true },
          { id: IDS.unitB, stake_id: IDS.stake, name: 'Ala Beta', active: true },
          { id: IDS.unitC, stake_id: IDS.stake, name: 'Ala Gama', active: true },
        ],
        userProfiles: [
          {
            ...profileRow,
            created_at: '2026-12-30T12:00:00.000Z',
            updated_at: '2026-12-30T12:00:00.000Z',
          },
        ],
        userDelegations: [
          { user_id: IDS.hcUser, unit_id: IDS.unitB },
          { user_id: IDS.hcUser, unit_id: IDS.unitA },
        ],
        stakeSumoProfiles: [
          {
            id: '60000000-0000-4000-8000-000000000001',
            stake_id: IDS.stake,
            member_id: IDS.member,
            unit_id: IDS.unitA,
            responsibilities: [
              { id: 'resp_rt8', type: 'RT', code: 'RT8', label: 'RT8 — Conversos Recentes' },
            ],
            is_auditor: false,
            report_sunday: null,
            support_date: null,
            quorum_type: 'unidade',
            stake_leader_id: 'Primeiro Conselheiro',
            created_at: '',
            updated_at: '',
          },
        ],
      }
    );
    const hydratedAccount = (hydrated.userAccounts || []).find((a) => a.id === IDS.hcUser);
    assert.ok(hydratedAccount);
    assert.equal(hydratedAccount.highCouncilDetails?.responsibleUnitId, IDS.unitA);
    assert.equal(hydratedAccount.permissions?.highCouncilUnitScope, 'all_units');
    assert.equal(hydratedAccount.permissions?.highCouncilMissionaryScope, 'all_units');

    // Voltar para assigned_unit restaura delegação somente para a unidade do stake_sumo_profiles
    const revokeReq = new NextRequest(`https://contagem.local/api/accounts/${IDS.hcUser}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_permissions',
        accessMode: 'restrito',
        highCouncilUnitScope: 'assigned_unit',
        highCouncilMissionaryScope: 'assigned_unit',
      }),
    });
    const revokeRes = await handleUpdateLeaderAccount(revokeReq, IDS.hcUser, deps);
    assert.equal(revokeRes.status, 200);
    assert.equal(profileRow.permissions_override?.highCouncilUnitScope, 'assigned_unit');
    assert.equal(profileRow.permissions_override?.highCouncilMissionaryScope, 'assigned_unit');
    assert.deepEqual(delegationsHistory[2], [IDS.unitA]);
  });
});

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import { db } from '@/lib/storage';
import { buildDbDataFromSupabaseRows } from '@/lib/supabase/client-hydrator';
import { listVisibleLeaderAccounts } from '@/lib/services/account-management';
import { listPermissionCallingGroups } from '@/lib/services/account-permissions';
import { handleGenerateRecoveryLink } from '@/lib/server/auth-handlers';
import type { UserAccount } from '@/lib/types';

const STAKE_ID = '20000000-0000-4000-8000-00000000000a';
const UNIT_ID = '30000000-0000-4000-8000-0000000000a1';
const SYS_ADMIN_ID = '10000000-0000-4000-8000-000000000099';
const PRES_ID = '10000000-0000-4000-8000-000000000001';
const NOW = '2026-12-29T00:00:00.000Z';

function makeAccount(overrides: Partial<UserAccount>): UserAccount {
  return {
    id: PRES_ID,
    memberId: '',
    memberName: 'Presidente da Estaca',
    memberUnitId: '',
    memberUnitName: '',
    username: 'presidencia.a',
    accessArea: 'estaca',
    callingTitle: 'Presidente da Estaca',
    stakeId: STAKE_ID,
    email: 'presidencia-a@example.test',
    status: 'active',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('04.02 — Conta superior oculta (hydrator, serviços de UI e recovery API)', () => {
  beforeEach(() => {
    db.replaceWithRemoteSnapshot({
      users: [],
      stakes: [{ id: STAKE_ID, name: 'Estaca Teste', status: 'active', createdAt: NOW, updatedAt: NOW }],
      units: [{ id: UNIT_ID, name: 'Ala Teste', active: true, stakeId: STAKE_ID }],
      groups: [],
      members: [],
      sessions: [],
      records: [],
      unitProfiles: [],
      stakeOrganizations: [],
      stakeCallings: [],
      stakeAssignments: [],
      stakeCouncilMeetings: [],
      stakeCouncilSchedules: [],
      stakeSpeakingPrograms: [],
      stakeSpeakingAssignments: [],
      stakeConferences: [],
      stakeConferenceSessions: [],
      stakeConferenceSessionSpeakers: [],
      conferenceAssignments: [],
      conferenceAttendances: [],
      stakeConferenceTransmissions: [],
      stakeConferenceContents: [],
      stakeMissionCoordinations: [],
      stakeSumoProfiles: [],
      missionaryCoordinationMeetings: [],
      missionaryCoordinationStatuses: [],
      missionaryActions: [],
      unitCallings: [],
      stakeLeadershipCallings: [],
      retroactivePermissions: [],
      userAccounts: [],
      userInvites: [],
      passwordResetTokens: [],
      families: [],
      unitReorganizations: [],
      unitConferences: [],
      stakeIndicatorSettings: [],
      conferenceConfirmationForms: [],
      conferenceConfirmationResponses: [],
      _remoteBackend: 'supabase',
    });
  });

  it('1. buildDbDataFromSupabaseRows preserva isSystemAdmin: true somente quando flag está ativa', () => {
    const snapshot = buildDbDataFromSupabaseRows(
      {
        userId: SYS_ADMIN_ID,
        username: 'admin.sistema',
        role: 'estaca',
        stakeId: STAKE_ID,
        accessMode: 'geral',
        unitFullAccess: true,
      },
      {
        stakes: [{ id: STAKE_ID, name: 'Estaca Teste', status: 'active', created_at: NOW, updated_at: NOW }],
        units: [{ id: UNIT_ID, stake_id: STAKE_ID, name: 'Ala Teste', active: true }],
        userProfiles: [
          {
            id: SYS_ADMIN_ID,
            stake_id: STAKE_ID,
            unit_id: null,
            member_id: null,
            username: 'admin.sistema',
            email: 'admin-sys@example.test',
            role: 'estaca',
            calling_title: 'Administrador do Sistema',
            access_mode: 'geral',
            unit_access_scope: null,
            unit_full_access: true,
            status: 'active',
            is_system_admin: true,
            created_at: NOW,
            updated_at: NOW,
          },
          {
            id: PRES_ID,
            stake_id: STAKE_ID,
            unit_id: null,
            member_id: null,
            username: 'presidencia.a',
            email: 'presidencia-a@example.test',
            role: 'estaca',
            calling_title: 'Presidente da Estaca',
            access_mode: 'geral',
            unit_access_scope: null,
            unit_full_access: true,
            status: 'active',
            is_system_admin: false,
            created_at: NOW,
            updated_at: NOW,
          },
        ],
      }
    );

    const sysAcc = snapshot.userAccounts?.find((a) => a.id === SYS_ADMIN_ID);
    const presAcc = snapshot.userAccounts?.find((a) => a.id === PRES_ID);
    assert.equal(sysAcc?.isSystemAdmin, true);
    assert.equal(presAcc?.isSystemAdmin, false);
  });

  it('2. listVisibleLeaderAccounts e listPermissionCallingGroups ocultam contas isSystemAdmin', () => {
    db.saveUserAccount(
      makeAccount({
        id: SYS_ADMIN_ID,
        username: 'admin.sistema',
        memberName: 'Administrador do Sistema',
        callingTitle: 'Administrador do Sistema',
        isSystemAdmin: true,
      })
    );
    db.saveUserAccount(
      makeAccount({
        id: PRES_ID,
        username: 'presidencia.a',
        memberName: 'Presidente da Estaca',
        callingTitle: 'Presidente da Estaca',
        isSystemAdmin: false,
      })
    );

    const visible = listVisibleLeaderAccounts();
    assert.equal(visible.length, 1);
    assert.equal(visible[0].id, PRES_ID);

    const { stakeGroups, unitGroups } = listPermissionCallingGroups(STAKE_ID);
    const allGroupedIds = [
      ...stakeGroups.flatMap((g) => g.members.map((m) => m.account.id)),
      ...unitGroups.flatMap((g) => g.members.map((m) => m.account.id)),
    ];
    assert.equal(allGroupedIds.includes(SYS_ADMIN_ID), false);
    assert.equal(allGroupedIds.includes(PRES_ID), true);
  });

  it('3. handleGenerateRecoveryLink retorna 404 e não gera link para is_system_admin', async () => {
    let generated = false;
    const req = new NextRequest('http://127.0.0.1:3000/api/auth/recovery/generate-link', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://127.0.0.1:3000',
      },
      body: JSON.stringify({ targetUserId: SYS_ADMIN_ID }),
    });

    const res = await handleGenerateRecoveryLink(req, {
      useSupabase: true,
      enforcePrivilegedMfa: false,
      rateLimitChecker: async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const }),
      getSupabaseSession: async () => ({
        userId: PRES_ID,
        email: 'presidencia-a@example.test',
        aal: 'aal1',
        profile: {
          stake_id: STAKE_ID,
          unit_id: null,
          username: 'presidencia.a',
          email: 'presidencia-a@example.test',
          role: 'estaca',
          access_mode: 'geral',
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active',
        },
        delegatedUnitIds: [],
      }),
      findRecoveryTarget: async () => ({
        id: SYS_ADMIN_ID,
        email: 'admin-sys@example.test',
        status: 'active',
        stake_id: STAKE_ID,
        is_system_admin: true,
      }),
      generateRecoveryLink: async () => {
        generated = true;
        return 'https://example.test/should-not-happen';
      },
    });

    assert.equal(res.status, 404);
    assert.equal(generated, false);
  });
});

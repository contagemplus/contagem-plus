import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  handleCreateLeaderAccount,
  handleUpdateLeaderAccount,
  parseSupportDateToIso,
  sanitizeHighCouncilDetails,
  type LeaderAccountsStore,
} from '@/lib/server/leader-accounts';
import { buildDbDataFromSupabaseRows } from '@/lib/supabase/client-hydrator';
import { hydrateUnitProfileLeadership } from '@/lib/storage/profile-sync';
import { getGestaoPresidencyAndCouncil } from '@/lib/services/stake-leadership-callings';
import { db } from '@/lib/storage';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import type { StakeSumoResponsibility, UnitProfile } from '@/lib/types';

const IDS = {
  stake: '20000000-0000-4000-8000-00000000000a',
  actor: '10000000-0000-4000-8000-000000000001',
  member: '40000000-0000-4000-8000-000000000001',
  originUnit: '30000000-0000-4000-8000-0000000000a1',
  respUnit: '30000000-0000-4000-8000-0000000000a2',
  newUser: '10000000-0000-4000-8000-000000000099',
};

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });

describe('Sincronização completa de Sumo Conselheiro (servidor, hidratação, perfil e chamados)', () => {
  it('parseSupportDateToIso e sanitizeHighCouncilDetails normalizam formatos PT-BR e dados', () => {
    assert.equal(parseSupportDateToIso('15/08/2026'), '2026-08-15');
    assert.equal(parseSupportDateToIso('2026-08-15'), '2026-08-15');
    assert.equal(parseSupportDateToIso('32/13/2026'), null);
    assert.equal(parseSupportDateToIso(''), null);

    const sanitized = sanitizeHighCouncilDetails({
      responsibleUnitId: IDS.respUnit,
      assignmentType: 'quorum_elderes',
      responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
      responsibilities: ['VA1', 'RT2', 'VA1', ''],
      isAuditor: true,
    });
    assert.equal(sanitized.responsibleUnitId, IDS.respUnit);
    assert.equal(sanitized.assignmentType, 'quorum_elderes');
    assert.equal(sanitized.counselorTitle, 'Primeiro Conselheiro da Estaca');
    assert.deepEqual(sanitized.responsibilities, ['VA1', 'RT2']);
    assert.equal(sanitized.isAuditor, true);
  });

  it('handleCreateLeaderAccount e handleUpdateLeaderAccount persistem stake_sumo_profiles, members.phone e unit_callings', async () => {
    const calls: {
      sumo: Array<Record<string, unknown>>;
      syncCalling: Array<Record<string, unknown>>;
      phone: Array<Record<string, unknown>>;
      delegations: string[][];
    } = { sumo: [], syncCalling: [], phone: [], delegations: [] };

    const store: LeaderAccountsStore = {
      getMemberInStake: async () => ({
        id: IDS.member,
        fullName: 'Líder Sintético Teste',
        unitId: IDS.originUnit,
      }),
      getUnitInStake: async (uid) =>
        uid === IDS.originUnit
          ? { id: IDS.originUnit, name: 'Ala Origem Teste' }
          : uid === IDS.respUnit
          ? { id: IDS.respUnit, name: 'Ala Responsável Teste' }
          : null,
      findProfileByMemberInStake: async () => null,
      findProfileByUsernameInStake: async () => null,
      getProfileByIdInStake: async () => ({
        id: IDS.newUser,
        stake_id: IDS.stake,
        unit_id: null,
        member_id: IDS.member,
        username: 'lider.sintetico',
        email: 'lider.sintetico@example.test',
        role: 'estaca',
        calling_title: 'Sumo Conselheiro',
        access_mode: 'restrito',
        unit_access_scope: null,
        unit_full_access: true,
        permissions_override: null,
        status: 'active',
        is_system_admin: false,
      }),
      createAuthUser: async () => ({ ok: true, userId: IDS.newUser }),
      deleteAuthUser: async () => {},
      setAuthUserBanned: async () => {},
      insertProfile: async () => ({ ok: true, createdAt: '2026-12-30T10:00:00.000Z' }),
      updateProfile: async () => ({ ok: true }),
      replaceUserDelegations: async ({ unitIds }) => {
        calls.delegations.push(unitIds);
        return { ok: true };
      },
      cancelPendingInvites: async () => {},
      insertInvite: async () => ({
        ok: true,
        id: '50000000-0000-4000-8000-000000000001',
        createdAt: '2026-12-30T10:00:00.000Z',
      }),
      upsertStakeSumoProfile: async (params) => {
        calls.sumo.push(params);
        return { ok: true };
      },
      syncUnitSumoCalling: async (params) => {
        calls.syncCalling.push(params);
      },
      updateMemberPhone: async (params) => {
        calls.phone.push(params);
      },
      writeAuditLog: async () => {},
    };

    const sessionDeps = {
      useSupabase: true,
      store,
      rateLimitChecker: ALLOW_RATE,
      getSupabaseSession: async () => ({
        userId: IDS.actor,
        email: 'admin@example.test',
        aal: 'aal2' as const,
        profile: {
          stake_id: IDS.stake,
          unit_id: null,
          username: 'admin_estaca',
          email: 'admin@example.test',
          role: 'estaca' as const,
          calling_title: 'Presidente da Estaca',
          access_mode: 'geral' as const,
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
    };

    const createReq = new NextRequest('https://contagem-plus.vercel.app/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        memberId: IDS.member,
        username: 'lider.sintetico',
        phone: '(31) 99999-0000',
        supportDate: '15/08/2026',
        accessArea: 'estaca',
        callingTitle: 'Sumo Conselheiro',
        highCouncilDetails: {
          responsibleUnitId: IDS.respUnit,
          assignmentType: 'quorum_elderes',
          responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
          responsibilities: ['VA1', 'RT2'],
          isAuditor: true,
        },
      }),
    });

    const createRes = await handleCreateLeaderAccount(createReq, sessionDeps);
    assert.equal(createRes.status, 201);
    assert.equal(calls.sumo.length, 1);
    assert.equal(calls.sumo[0].supportDateIso, '2026-08-15');
    assert.equal(calls.sumo[0].quorumType, 'quorum_elderes');
    assert.equal(calls.sumo[0].counselorTitle, 'Primeiro Conselheiro da Estaca');
    assert.equal(calls.sumo[0].isAuditor, true);
    assert.deepEqual(calls.sumo[0].responsibilities, ['VA1', 'RT2']);
    assert.equal(calls.syncCalling.length, 1);
    assert.equal(calls.syncCalling[0].targetUnitId, IDS.respUnit);
    assert.equal(calls.syncCalling[0].memberUnitName, 'Ala Origem Teste');
    assert.equal(calls.phone.length, 1);
    assert.equal(calls.phone[0].phone, '(31) 99999-0000');

    const updateReq = new NextRequest(`https://contagem-plus.vercel.app/api/accounts/${IDS.newUser}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'update_profile',
        accessArea: 'estaca',
        callingTitle: 'Sumo Conselheiro',
        phone: '(31) 98888-1111',
        supportDate: '20/09/2026',
        highCouncilDetails: {
          responsibleUnitId: IDS.respUnit,
          assignmentType: 'unidade',
          responsibleCounselorTitle: 'Segundo Conselheiro da Estaca',
          responsibilities: ['VA3'],
          isAuditor: false,
        },
      }),
    });

    const updateRes = await handleUpdateLeaderAccount(updateReq, IDS.newUser, sessionDeps);
    assert.equal(updateRes.status, 200);
    assert.equal(calls.sumo.length, 2);
    assert.equal(calls.sumo[1].supportDateIso, '2026-09-20');
    assert.equal(calls.sumo[1].quorumType, 'unidade');
    assert.equal(calls.syncCalling.length, 2);
    assert.equal(calls.syncCalling[1].assignmentType, 'unidade');
  });

  it('buildDbDataFromSupabaseRows hidrata supportDate, conselheiro, tipo de designação, mordomias e auditoria', () => {
    const snap = buildDbDataFromSupabaseRows(
      {
        userId: IDS.actor,
        username: 'admin_estaca',
        role: 'estaca',
        stakeId: IDS.stake,
        unitId: null,
        accessMode: 'geral',
        delegatedUnitIds: [],
      },
      {
        stakes: [
          {
            id: IDS.stake,
            name: 'Estaca Contagem Teste',
            status: 'active',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
        units: [
          { id: IDS.originUnit, stake_id: IDS.stake, name: 'Ala Origem Teste', active: true },
          { id: IDS.respUnit, stake_id: IDS.stake, name: 'Ala Responsável Teste', active: true },
        ],
        members: [
          {
            id: IDS.member,
            stake_id: IDS.stake,
            unit_id: IDS.originUnit,
            assigned_group_id: null,
            full_name: 'Líder Sintético Teste',
            gender: 'M',
            birth_date: null,
            birth_day: null,
            birth_month: null,
            birth_year: 1985,
            age_range: null,
            address: null,
            adult_organization_manual: null,
            attendance_group: null,
            phone: '(31) 99999-0000',
            contact_availability: null,
            participates_in_attendance: true,
            is_friend_of_church: false,
            baptism_date: null,
            member_status: 'membro',
            friend_info: null,
            ministration_notes: null,
            has_aaronic_priesthood: false,
            aaronic_priesthood_date: null,
            covenant_progress: null,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
        userProfiles: [
          {
            id: IDS.newUser,
            stake_id: IDS.stake,
            unit_id: null,
            member_id: IDS.member,
            username: 'lider.sintetico',
            email: 'lider.sintetico@example.test',
            role: 'estaca',
            calling_title: 'Sumo Conselheiro',
            access_mode: 'restrito',
            unit_access_scope: null,
            unit_full_access: true,
            permissions_override: null,
            status: 'active',
            is_system_admin: false,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
        userDelegations: [{ user_id: IDS.newUser, unit_id: IDS.respUnit }],
        stakeSumoProfiles: [
          {
            id: '60000000-0000-4000-8000-000000000001',
            stake_id: IDS.stake,
            member_id: IDS.member,
            unit_id: IDS.respUnit,
            responsibilities: ['VA1', 'RT2'] as unknown as StakeSumoResponsibility[],
            is_auditor: true,
            report_sunday: null,
            support_date: '2026-08-15',
            quorum_type: 'quorum_elderes',
            stake_leader_id: 'Primeiro Conselheiro da Estaca',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
      }
    );

    const acc = snap.userAccounts?.find((a) => a.id === IDS.newUser);
    assert.ok(acc);
    assert.equal(acc.supportDate, '15/08/2026');
    assert.equal(acc.phone, '(31) 99999-0000');
    assert.equal(acc.memberUnitName, 'Ala Origem Teste');
    assert.equal(acc.highCouncilDetails?.responsibleUnitId, IDS.respUnit);
    assert.equal(acc.highCouncilDetails?.responsibleUnitName, 'Ala Responsável Teste');
    assert.equal(acc.highCouncilDetails?.assignmentType, 'quorum_elderes');
    assert.equal(acc.highCouncilDetails?.responsibleCounselorTitle, 'Primeiro Conselheiro da Estaca');
    assert.deepEqual(acc.highCouncilDetails?.responsibilities, ['VA1', 'RT2']);
    assert.equal(acc.highCouncilDetails?.isAuditor, true);
  });

  it('hydrateUnitProfileLeadership exibe Membros do Sumo via unitCallings quando logado como unidade', () => {
    const profile: UnitProfile = {
      unitId: IDS.respUnit,
      unitType: 'ala',
      location: { addressLine1: '', addressLine2: '', zipCode: '' },
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00', location: '' },
      otherMeetings: [],
      leadership: [],
      updatedAt: '2026-12-30T10:00:00.000Z',
    };

    const hydrated = hydrateUnitProfileLeadership(profile, IDS.respUnit, {
      units: [{ id: IDS.respUnit, stakeId: IDS.stake, name: 'Ala Responsável Teste', active: true }],
      userAccounts: [],
      stakeSumoProfiles: [],
      unitCallings: [
        {
          id: 'uc-sumo-1',
          unitId: IDS.respUnit,
          organization: 'Membros do Sumo',
          title: 'UNIDADE',
          memberId: IDS.member,
          memberName: 'Líder Sintético Teste',
          order: 1,
          isCustom: false,
          createdAt: '2026-12-30T10:00:00.000Z',
          updatedAt: '2026-12-30T10:00:00.000Z',
        },
      ],
    });

    const sumoGroup = hydrated.leadership?.find((g) => g.groupName === 'Membros do Sumo');
    const unitSlot = sumoGroup?.positions.find((p) => p.title === 'UNIDADE');
    assert.equal(unitSlot?.name, 'Líder Sintético Teste');
    assert.equal(unitSlot?.isOpen, false);
  });

  it('getGestaoPresidencyAndCouncil mantém ala de origem e preenche designation com unidade responsável', () => {
    db.resetDemoData();
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const origin = units[0];
    const resp = units[1];
    assert.ok(origin && resp);

    db.saveUserAccount({
      id: 'hc-test-acc-1',
      memberId: 'mem-hc-test-1',
      memberName: 'Conselheiro Teste',
      memberUnitId: origin.id,
      memberUnitName: origin.name,
      username: 'conselheiro.teste',
      supportDate: '10/10/2026',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      permissions: { accessMode: 'restrito', modules: { conselho: {}, gestao: {} }, unitFullAccess: true },
      highCouncilDetails: {
        responsibleUnitId: resp.id,
        responsibleUnitName: resp.name,
        assignmentType: 'quorum_elderes',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: '',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
      createdAt: '2026-12-30T10:00:00.000Z',
      updatedAt: '2026-12-30T10:00:00.000Z',
    });

    const { highCouncilGroup } = getGestaoPresidencyAndCouncil(CONTAGEM_STAKE_ID);
    const slot = highCouncilGroup.directCallings.find((c) => c.id === 'gestao_hc-test-acc-1');
    assert.ok(slot);
    assert.equal(slot.memberUnitName, origin.name);
    assert.equal(slot.designation, `${resp.name} · Quórum de Élderes`);
  });
});

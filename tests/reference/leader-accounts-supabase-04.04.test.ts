import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import type { VerifiedServerSession } from '@/lib/server/auth-guard';
import {
  handleCreateLeaderAccount,
  handleDeleteLeaderInvite,
  handleRegenerateLeaderInvite,
  handleUpdateLeaderAccount,
  hashInviteToken,
  type LeaderAccountsDeps,
  type LeaderAccountsStore,
  type LeaderProfileDbRow,
} from '@/lib/server/leader-accounts';
import { handleInspectInvite } from '@/lib/server/auth-handlers';

const ROOT = process.cwd();
const STAKE_ID = '20000000-0000-4000-8000-000000000001';
const UNIT_ID = '30000000-0000-4000-8000-000000000001';
const MEMBER_ID = '40000000-0000-4000-8000-000000000001';
const MEMBER_2_ID = '40000000-0000-4000-8000-000000000002';
const ADMIN_ID = '10000000-0000-4000-8000-000000000001';
const HIDDEN_ADMIN_ID = '10000000-0000-4000-8000-000000000099';
const GENERATED_USER_ID = '50000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-29T15:00:00.000Z');

const STAKE_MANAGER_SESSION: VerifiedServerSession = {
  userId: ADMIN_ID,
  username: 'lider.geral',
  email: 'lider.geral@example.test',
  role: 'estaca',
  stakeId: STAKE_ID,
  unitId: null,
  accessMode: 'geral',
  unitAccessScope: null,
  unitFullAccess: true,
  permissionsOverride: null,
  status: 'active',
  delegatedUnitIds: [],
  aal: 'aal1',
  backend: 'supabase',
};

const RESTRICTED_SESSION: VerifiedServerSession = {
  ...STAKE_MANAGER_SESSION,
  userId: '10000000-0000-4000-8000-000000000002',
  username: 'sumo.restrito',
  accessMode: 'restrito',
  delegatedUnitIds: [UNIT_ID],
};

function createFakeStore(overrides?: {
  profiles?: LeaderProfileDbRow[];
  failInsertProfile?: boolean;
}) {
  const profiles = new Map<string, LeaderProfileDbRow>();
  for (const p of overrides?.profiles || []) {
    profiles.set(p.id, { ...p });
  }
  const authUsers = new Set<string>(Array.from(profiles.keys()));
  const bannedUsers = new Set<string>();
  const delegations = new Map<string, string[]>();
  const invites: Array<{
    id: string;
    stakeId: string;
    profileId: string;
    tokenHash: string;
    expiresAt: string;
    status: string;
    createdAt: string;
  }> = [];
  const auditLogs: Array<{ action: string; metadata: Record<string, unknown> }> = [];
  let inviteSeq = 1;

  const store: LeaderAccountsStore = {
    async getMemberInStake(memberId, stakeId) {
      if (stakeId !== STAKE_ID) return null;
      if (memberId === MEMBER_ID) {
        return { id: MEMBER_ID, fullName: 'Pessoa Sintetica Um', unitId: UNIT_ID };
      }
      if (memberId === MEMBER_2_ID) {
        return { id: MEMBER_2_ID, fullName: 'Pessoa Sintetica Dois', unitId: UNIT_ID };
      }
      return null;
    },
    async getUnitInStake(unitId, stakeId) {
      if (stakeId !== STAKE_ID || unitId !== UNIT_ID) return null;
      return { id: UNIT_ID, name: 'Ala Sintetica Um' };
    },
    async findProfileByMemberInStake(memberId, stakeId) {
      for (const p of profiles.values()) {
        if (p.stake_id === stakeId && p.member_id === memberId && (p.status === 'active' || p.status === 'pending')) {
          return { id: p.id, status: p.status };
        }
      }
      return null;
    },
    async findProfileByUsernameInStake(username, stakeId) {
      for (const p of profiles.values()) {
        if (p.stake_id === stakeId && p.username === username) {
          return { id: p.id };
        }
      }
      return null;
    },
    async getProfileByIdInStake(profileId, stakeId) {
      const p = profiles.get(profileId);
      if (!p || p.stake_id !== stakeId) return null;
      return { ...p };
    },
    async createAuthUser() {
      authUsers.add(GENERATED_USER_ID);
      return { ok: true, userId: GENERATED_USER_ID };
    },
    async deleteAuthUser(userId) {
      authUsers.delete(userId);
      profiles.delete(userId);
      delegations.delete(userId);
      for (let i = invites.length - 1; i >= 0; i -= 1) {
        if (invites[i].profileId === userId) invites.splice(i, 1);
      }
    },
    async setAuthUserBanned(userId, banned) {
      if (banned) bannedUsers.add(userId);
      else bannedUsers.delete(userId);
    },
    async insertProfile(row) {
      if (overrides?.failInsertProfile) {
        return { ok: false, error: 'insert profile failed' };
      }
      profiles.set(row.id, {
        ...row,
        created_at: NOW.toISOString(),
        updated_at: NOW.toISOString(),
      });
      return { ok: true, createdAt: NOW.toISOString() };
    },
    async updateProfile(profileId, stakeId, patch) {
      const existing = profiles.get(profileId);
      if (!existing || existing.stake_id !== stakeId) {
        return { ok: false, error: 'not found' };
      }
      profiles.set(profileId, { ...existing, ...patch });
      return { ok: true };
    },
    async replaceUserDelegations({ userId, unitIds }) {
      delegations.set(userId, [...unitIds]);
      return { ok: true };
    },
    async cancelPendingInvites(profileId, stakeId) {
      for (const inv of invites) {
        if (inv.profileId === profileId && inv.stakeId === stakeId && inv.status === 'Pendente') {
          inv.status = 'Cancelado';
        }
      }
    },
    async insertInvite({ stakeId, profileId, tokenHash, expiresAt }) {
      const id = `inv-${inviteSeq}`;
      inviteSeq += 1;
      invites.push({
        id,
        stakeId,
        profileId,
        tokenHash,
        expiresAt,
        status: 'Pendente',
        createdAt: NOW.toISOString(),
      });
      return { ok: true, id, createdAt: NOW.toISOString() };
    },
    async writeAuditLog(entry) {
      auditLogs.push({ action: entry.action, metadata: entry.metadata });
    },
  };

  return { store, profiles, authUsers, bannedUsers, delegations, invites, auditLogs };
}

function makeDeps(
  session: VerifiedServerSession,
  store: LeaderAccountsStore,
  token = 'synthetic_invite_token_1234567890'
): LeaderAccountsDeps {
  return {
    useSupabase: true,
    getSupabaseSession: async () => ({
      userId: session.userId,
      email: session.email,
      aal: session.aal ?? null,
      profile: {
        stake_id: session.stakeId,
        unit_id: session.unitId,
        username: session.username,
        email: session.email || 'user@example.test',
        role: session.role,
        access_mode: session.accessMode,
        unit_access_scope: session.unitAccessScope,
        unit_full_access: session.unitFullAccess,
        permissions_override: session.permissionsOverride,
        status: session.status,
      },
      delegatedUnitIds: session.delegatedUnitIds,
    }),
    rateLimitChecker: async () => ({ allowed: true, remaining: 99, retryAfterSec: 0, source: 'memory' }),
    store,
    nowDate: () => NOW,
    generateToken: () => token,
  };
}

describe('04.04 — Contas de líderes no Supabase e tamanhos de lote das listas', () => {
  it('1. POST /api/accounts cria conta unidade, gera hash SHA-256 do convite e bloqueia acesso restrito (403)', async () => {
    const fake = createFakeStore();
    const deniedReq = new NextRequest('http://127.0.0.1:3000/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
      body: JSON.stringify({
        memberId: MEMBER_ID,
        username: 'pedro.alves',
        accessArea: 'unidade',
        callingTitle: 'Bispo',
        unitId: UNIT_ID,
        unitAccessScope: 'full',
      }),
    });
    const deniedRes = await handleCreateLeaderAccount(deniedReq, makeDeps(RESTRICTED_SESSION, fake.store));
    assert.equal(deniedRes.status, 403);

    const okReq = new NextRequest('http://127.0.0.1:3000/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
      body: JSON.stringify({
        memberId: MEMBER_ID,
        username: 'pedro.alves',
        accessArea: 'unidade',
        callingTitle: 'Bispo',
        unitId: UNIT_ID,
        unitAccessScope: 'missionary_coordination',
      }),
    });
    const okRes = await handleCreateLeaderAccount(okReq, makeDeps(STAKE_MANAGER_SESSION, fake.store));
    assert.equal(okRes.status, 201);
    const json = (await okRes.json()) as {
      ok: boolean;
      account: { username: string; status: string; unitAccessScope: string; unitFullAccess: boolean };
      invite: { token: string; status: string };
    };
    assert.equal(json.ok, true);
    assert.equal(json.account.username, 'pedro.alves');
    assert.equal(json.account.status, 'pending');
    assert.equal(json.account.unitAccessScope, 'missionary_coordination');
    assert.equal(json.account.unitFullAccess, false);
    assert.equal(fake.invites.length, 1);
    assert.equal(fake.invites[0].tokenHash, hashInviteToken(json.invite.token));
    assert.notEqual(fake.invites[0].tokenHash, json.invite.token);
    // Log de auditoria nunca registra e-mail, senha ou token
    const auditSerialized = JSON.stringify(fake.auditLogs);
    assert.equal(auditSerialized.includes(json.invite.token), false);
    assert.equal(auditSerialized.includes('@'), false);
  });

  it('2. POST /api/accounts faz rollback em auth.users se insertProfile falhar e cria delegação para Sumo Conselheiro', async () => {
    const failing = createFakeStore({ failInsertProfile: true });
    const failReq = new NextRequest('http://127.0.0.1:3000/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
      body: JSON.stringify({
        memberId: MEMBER_ID,
        username: 'rollback.teste',
        accessArea: 'unidade',
        callingTitle: 'Bispo',
        unitId: UNIT_ID,
      }),
    });
    const failRes = await handleCreateLeaderAccount(failReq, makeDeps(STAKE_MANAGER_SESSION, failing.store));
    assert.equal(failRes.status, 500);
    assert.equal(failing.authUsers.size, 0, 'Usuário criado no Auth deve ser removido no rollback');

    const hcFake = createFakeStore();
    const hcReq = new NextRequest('http://127.0.0.1:3000/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
      body: JSON.stringify({
        memberId: MEMBER_2_ID,
        username: 'sumo.sintetico',
        accessArea: 'estaca',
        callingTitle: 'Sumo Conselheiro',
        highCouncilDetails: { responsibleUnitId: UNIT_ID },
      }),
    });
    const hcRes = await handleCreateLeaderAccount(hcReq, makeDeps(STAKE_MANAGER_SESSION, hcFake.store));
    assert.equal(hcRes.status, 201);
    assert.deepEqual(hcFake.delegations.get(GENERATED_USER_ID), [UNIT_ID]);
  });

  it('3. PATCH /api/accounts/[id] protege conta superior oculta (404), evita auto-bloqueio e atualiza status/permissões', async () => {
    const fake = createFakeStore({
      profiles: [
        {
          id: ADMIN_ID,
          stake_id: STAKE_ID,
          unit_id: null,
          member_id: null,
          username: 'lider.geral',
          email: 'lider.geral@example.test',
          role: 'estaca',
          calling_title: 'Presidente da Estaca',
          access_mode: 'geral',
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active',
          is_system_admin: false,
        },
        {
          id: HIDDEN_ADMIN_ID,
          stake_id: STAKE_ID,
          unit_id: null,
          member_id: null,
          username: 'admin.sistema',
          email: 'admin.sistema@example.test',
          role: 'estaca',
          calling_title: 'Administrador do Sistema',
          access_mode: 'geral',
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active',
          is_system_admin: true,
        },
        {
          id: GENERATED_USER_ID,
          stake_id: STAKE_ID,
          unit_id: UNIT_ID,
          member_id: MEMBER_ID,
          username: 'bispo.sintetico',
          email: 'bispo.sintetico@example.test',
          role: 'unidade',
          calling_title: 'Bispo',
          access_mode: 'restrito',
          unit_access_scope: 'full',
          unit_full_access: true,
          permissions_override: null,
          status: 'active',
          is_system_admin: false,
        },
      ],
    });
    const deps = makeDeps(STAKE_MANAGER_SESSION, fake.store);

    // Conta superior oculta -> 404
    const hiddenRes = await handleUpdateLeaderAccount(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${HIDDEN_ADMIN_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
        body: JSON.stringify({ action: 'deactivate' }),
      }),
      HIDDEN_ADMIN_ID,
      deps
    );
    assert.equal(hiddenRes.status, 404);

    // Auto-desativação -> 400
    const selfDeactRes = await handleUpdateLeaderAccount(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${ADMIN_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
        body: JSON.stringify({ action: 'deactivate' }),
      }),
      ADMIN_ID,
      deps
    );
    assert.equal(selfDeactRes.status, 400);

    // Desativação e reativação de conta comum
    const deactRes = await handleUpdateLeaderAccount(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${GENERATED_USER_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
        body: JSON.stringify({ action: 'deactivate' }),
      }),
      GENERATED_USER_ID,
      deps
    );
    assert.equal(deactRes.status, 200);
    assert.equal(fake.profiles.get(GENERATED_USER_ID)?.status, 'inactive');
    assert.equal(fake.bannedUsers.has(GENERATED_USER_ID), true);

    const reactRes = await handleUpdateLeaderAccount(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${GENERATED_USER_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', host: '127.0.0.1:3000' },
        body: JSON.stringify({ action: 'reactivate' }),
      }),
      GENERATED_USER_ID,
      deps
    );
    assert.equal(reactRes.status, 200);
    assert.equal(fake.profiles.get(GENERATED_USER_ID)?.status, 'active');
    assert.equal(fake.bannedUsers.has(GENERATED_USER_ID), false);
  });

  it('4. POST/DELETE /api/accounts/[id]/invite regenera cancelando o anterior e exclui conta pendente', async () => {
    const fake = createFakeStore({
      profiles: [
        {
          id: GENERATED_USER_ID,
          stake_id: STAKE_ID,
          unit_id: UNIT_ID,
          member_id: MEMBER_ID,
          username: 'pendente.teste',
          email: 'pending.123@pending.contagem.invalid',
          role: 'unidade',
          calling_title: 'Bispo',
          access_mode: 'restrito',
          unit_access_scope: 'full',
          unit_full_access: true,
          permissions_override: null,
          status: 'pending',
          is_system_admin: false,
        },
      ],
    });

    const regen1 = await handleRegenerateLeaderInvite(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${GENERATED_USER_ID}/invite`, {
        method: 'POST',
        headers: { host: '127.0.0.1:3000' },
      }),
      GENERATED_USER_ID,
      makeDeps(STAKE_MANAGER_SESSION, fake.store, 'synthetic_token_first_1234567890')
    );
    assert.equal(regen1.status, 201);

    const regen2 = await handleRegenerateLeaderInvite(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${GENERATED_USER_ID}/invite`, {
        method: 'POST',
        headers: { host: '127.0.0.1:3000' },
      }),
      GENERATED_USER_ID,
      makeDeps(STAKE_MANAGER_SESSION, fake.store, 'synthetic_token_second_1234567890')
    );
    assert.equal(regen2.status, 201);
    assert.equal(fake.invites[0].status, 'Cancelado');
    assert.equal(fake.invites[1].status, 'Pendente');

    const delRes = await handleDeleteLeaderInvite(
      new NextRequest(`http://127.0.0.1:3000/api/accounts/${GENERATED_USER_ID}/invite`, {
        method: 'DELETE',
        headers: { host: '127.0.0.1:3000' },
      }),
      GENERATED_USER_ID,
      makeDeps(STAKE_MANAGER_SESSION, fake.store)
    );
    assert.equal(delRes.status, 200);
    assert.equal(fake.authUsers.has(GENERATED_USER_ID), false);
    assert.equal(fake.profiles.has(GENERATED_USER_ID), false);
  });

  it('5. GET /api/auth/invites/accept?token=... retorna somente metadados seguros (zero e-mail/token_hash)', async () => {
    const req = new NextRequest(
      'http://127.0.0.1:3000/api/auth/invites/accept?token=synthetic_valid_invite_token_123456',
      { method: 'GET' }
    );
    const res = await handleInspectInvite(req, {
      useSupabase: true,
      rateLimitChecker: async () => ({ allowed: true, remaining: 19, retryAfterSec: 0, source: 'memory' }),
      inspectInvite: async (hash) => {
        assert.equal(hash, hashInviteToken('synthetic_valid_invite_token_123456'));
        return {
          invite: {
            id: 'inv-safe',
            status: 'Pendente',
            expiresAt: '2026-12-29T17:00:00.000Z',
            createdAt: '2026-12-29T15:00:00.000Z',
          },
          account: {
            username: 'pedro.alves',
            memberName: 'Pedro Alves Sintetico',
            callingTitle: 'Bispo',
            accessArea: 'unidade',
            unitName: 'Ala Sintetica Um',
            status: 'pending',
          },
        };
      },
    });
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.equal(text.includes('@'), false);
    assert.equal(text.includes('tokenHash'), false);
    assert.equal(text.includes('pedro.alves'), true);
  });

  it('6. Lotes otimizados aplicados em Membros (200) e Frequência (100 + cv-auto-item)', () => {
    const membersPage = fs.readFileSync(
      path.join(ROOT, 'app', '(app)', 'unidade', 'membros', 'page.tsx'),
      'utf8'
    );
    assert.match(membersPage, /const MEMBERS_BATCH_SIZE = 200;/);
    assert.match(membersPage, /useState\(MEMBERS_BATCH_SIZE\)/);
    assert.match(membersPage, /prev \+ MEMBERS_BATCH_SIZE/);

    const attendanceList = fs.readFileSync(
      path.join(ROOT, 'components', 'attendance', 'AttendanceMemberList.tsx'),
      'utf8'
    );
    assert.match(attendanceList, /const BATCH_SIZE = 100;/);
    assert.match(attendanceList, /className="cv-auto-item"/);
  });
});

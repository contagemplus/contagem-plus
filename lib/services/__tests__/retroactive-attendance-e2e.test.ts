import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  handleCreateRetroactivePermission,
  handleListRetroactivePermissions,
  handleRevokeRetroactivePermission,
  handleValidateRetroactivePermission,
  hashRetroactiveToken,
  normalizeTargetSunday,
  type RetroactivePermissionDbRow,
  type RetroactivePermissionsStore,
} from '@/lib/server/retroactive-permissions';
import { buildDbDataFromSupabaseRows } from '@/lib/supabase/client-hydrator';
import { db } from '@/lib/storage';
import {
  registerStorageMutationHandler,
  type StorageMutationEvent,
} from '@/lib/storage/mutation-bus';
import {
  REMOTE_MUTATION_QUEUE_PREFIX,
  flushRemoteMutationQueue,
} from '@/lib/supabase/remote-sync-bridge';
import {
  createRetroactiveLink,
  listRetroactivePermissions,
  revokeRetroactivePermission,
  validateRetroactivePermission,
} from '@/lib/services/retroactive-attendance';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import { createPendingAccount } from '@/lib/services/account-management';
import {
  extractUnitIdFromPath,
  resolveSafePostLoginPath,
} from '@/lib/utils/post-login-redirect';
import type { User } from '@/lib/types';

const IDS = {
  stake: '20000000-0000-4000-8000-00000000000c',
  admin: '10000000-0000-4000-8000-000000000020',
  unitLeaderA: '10000000-0000-4000-8000-000000000021',
  unitLeaderB: '10000000-0000-4000-8000-000000000022',
  missionOnlyA: '10000000-0000-4000-8000-000000000023',
  unitA: '30000000-0000-4000-8000-0000000000c1',
  unitB: '30000000-0000-4000-8000-0000000000c2',
  perm1: '60000000-0000-4000-8000-0000000000c1',
};

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });

function makeMockStore(rows: Array<RetroactivePermissionDbRow & { token_hash: string }>) {
  const audits: Array<Record<string, unknown>> = [];
  const store: RetroactivePermissionsStore = {
    getUnitInStake: async (uid, sid) => {
      if (sid !== IDS.stake) return null;
      if (uid === IDS.unitA) return { id: IDS.unitA, name: 'Ala Alfa Sintética', active: true };
      if (uid === IDS.unitB) return { id: IDS.unitB, name: 'Ala Beta Sintética', active: true };
      return null;
    },
    listUnitsByStake: async () => [
      { id: IDS.unitA, name: 'Ala Alfa Sintética' },
      { id: IDS.unitB, name: 'Ala Beta Sintética' },
    ],
    listByStake: async (sid) => rows.filter((r) => r.stake_id === sid),
    getByIdInStake: async (id, sid) =>
      rows.find((r) => r.id === id && r.stake_id === sid) ?? null,
    getByTokenHashInStake: async (tokenHash, sid) =>
      rows.find((r) => r.token_hash === tokenHash && r.stake_id === sid) ?? null,
    insertPermission: async (row) => {
      const created: RetroactivePermissionDbRow & { token_hash: string } = {
        id: IDS.perm1,
        stake_id: row.stake_id,
        unit_id: row.unit_id,
        created_by: row.created_by,
        token_hash: row.token_hash,
        target_sunday: row.target_sunday,
        reason: row.reason,
        status: row.status,
        expires_at: row.expires_at,
        used_at: null,
        created_at: '2026-12-30T12:00:00.000Z',
      };
      rows.unshift(created);
      return { ok: true, row: created };
    },
    updateStatusInStake: async (id, sid, status, expectedCurrent) => {
      const target = rows.find((r) => r.id === id && r.stake_id === sid);
      if (!target) return { ok: false, error: 'Não encontrado.' };
      if (expectedCurrent && target.status !== expectedCurrent) {
        return { ok: false, error: 'Status incompatível.' };
      }
      target.status = status;
      return { ok: true };
    },
    writeAuditLog: async (entry) => {
      audits.push(entry);
    },
  };
  return { store, audits };
}

function makeSessionDeps(
  store: RetroactivePermissionsStore,
  role: 'estaca' | 'unidade',
  opts?: {
    userId?: string;
    unitId?: string | null;
    accessMode?: 'geral' | 'restrito';
    unitAccessScope?: 'full' | 'missionary_coordination' | null;
    now?: Date;
    token?: string;
  }
) {
  return {
    useSupabase: true,
    store,
    rateLimitChecker: ALLOW_RATE,
    nowDate: () => opts?.now ?? new Date('2026-12-30T12:00:00.000Z'),
    generateToken: opts?.token ? () => opts.token! : undefined,
    getSupabaseSession: async () => ({
      userId: opts?.userId ?? IDS.admin,
      email: 'teste@example.test',
      aal: 'aal1' as const,
      profile: {
        stake_id: IDS.stake,
        unit_id: opts?.unitId ?? null,
        username: 'usuario.teste',
        email: 'teste@example.test',
        role,
        access_mode: opts?.accessMode ?? (role === 'estaca' ? 'geral' : 'restrito'),
        unit_access_scope: opts?.unitAccessScope ?? (role === 'unidade' ? 'full' : null),
        unit_full_access: opts?.unitAccessScope !== 'missionary_coordination',
        permissions_override: null,
        status: 'active' as const,
      },
      delegatedUnitIds: [],
    }),
  };
}

describe('Frequência Retroativa — Ponta a ponta (Supabase API, Hidratação, RPC e Redirect)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. normalizeTargetSunday aceita domingos passados e bloqueia dias úteis e domingos futuros', () => {
    const now = new Date('2026-12-30T12:00:00.000Z'); // Quarta-feira
    assert.deepEqual(normalizeTargetSunday('2026-12-27', now), {
      ok: true,
      value: '2026-12-27',
    });
    assert.equal(normalizeTargetSunday('2026-12-28', now).ok, false); // Segunda
    assert.equal(normalizeTargetSunday('2027-01-03', now).ok, false); // Domingo futuro
    assert.equal(normalizeTargetSunday('2026-02-30', now).ok, false); // Data inexistente
  });

  it('2. API cria com token_hash SHA-256, lista sem vazar hash, valida escopo/status e revoga', async () => {
    const rows: Array<RetroactivePermissionDbRow & { token_hash: string }> = [];
    const { store, audits } = makeMockStore(rows);
    const fixedToken = 'ret_' + 'a'.repeat(48);

    const adminDeps = makeSessionDeps(store, 'estaca', { token: fixedToken });
    const createReq = new NextRequest('https://contagem.local/api/retroactive-permissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitId: IDS.unitA,
        targetSunday: '2026-12-27',
        reason: 'Líder em viagem',
      }),
    });
    const createRes = await handleCreateRetroactivePermission(createReq, adminDeps);
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      token: string;
      directPath: string;
      permission: Record<string, unknown>;
    };
    assert.equal(createdJson.ok, true);
    assert.equal(createdJson.token, fixedToken);
    assert.ok(!('token_hash' in createdJson.permission));
    assert.equal(rows[0].token_hash, hashRetroactiveToken(fixedToken));
    assert.equal(audits.length, 1);

    // Listagem nunca vaza token_hash nem token cru
    const listRes = await handleListRetroactivePermissions(
      new NextRequest('https://contagem.local/api/retroactive-permissions'),
      adminDeps
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { permissions: Array<Record<string, unknown>> };
    assert.equal(listJson.permissions.length, 1);
    assert.equal(listJson.permissions[0].unitName, 'Ala Alfa Sintética');
    assert.ok(!('token_hash' in listJson.permissions[0]));
    assert.ok(!('token' in listJson.permissions[0]));

    // Validação válida para líder da própria unidade A
    const unitADeps = makeSessionDeps(store, 'unidade', {
      userId: IDS.unitLeaderA,
      unitId: IDS.unitA,
    });
    const valOkRes = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}&unitId=${IDS.unitA}&date=2026-12-27`
      ),
      unitADeps
    );
    assert.equal(valOkRes.status, 200);
    const valOkJson = (await valOkRes.json()) as {
      valid: boolean;
      permission?: { id: string };
    };
    assert.equal(valOkJson.valid, true);
    assert.equal(valOkJson.permission?.id, IDS.perm1);

    // Bloqueia outra unidade (403 forbidden)
    const unitBDeps = makeSessionDeps(store, 'unidade', {
      userId: IDS.unitLeaderB,
      unitId: IDS.unitB,
    });
    const valForbidden = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}`
      ),
      unitBDeps
    );
    assert.equal(valForbidden.status, 403);

    // Bloqueia conta somente Coordenação Missionária (403 forbidden)
    const missionOnlyDeps = makeSessionDeps(store, 'unidade', {
      userId: IDS.missionOnlyA,
      unitId: IDS.unitA,
      unitAccessScope: 'missionary_coordination',
    });
    const valMissionOnly = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}`
      ),
      missionOnlyDeps
    );
    assert.equal(valMissionOnly.status, 403);

    // Rejeita data divergente
    const valDateMismatch = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}&unitId=${IDS.unitA}&date=2026-12-20`
      ),
      unitADeps
    );
    assert.equal(((await valDateMismatch.json()) as { reason: string }).reason, 'date_mismatch');

    // Expiração após 48h marca como expired
    const expiredDeps = makeSessionDeps(store, 'unidade', {
      userId: IDS.unitLeaderA,
      unitId: IDS.unitA,
      now: new Date('2027-01-02T12:00:00.000Z'),
    });
    const valExpired = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}`
      ),
      expiredDeps
    );
    assert.equal(((await valExpired.json()) as { reason: string }).reason, 'expired');
    assert.equal(rows[0].status, 'expired');

    // Revogação de link ativo
    rows[0].status = 'active';
    const revokeRes = await handleRevokeRetroactivePermission(
      new NextRequest(`https://contagem.local/api/retroactive-permissions/${IDS.perm1}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke' }),
      }),
      IDS.perm1,
      adminDeps
    );
    assert.equal(revokeRes.status, 200);
    assert.equal(rows[0].status, 'revoked');

    const valRevoked = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}`
      ),
      unitADeps
    );
    assert.equal(((await valRevoked.json()) as { reason: string }).reason, 'revoked');

    // Consumo marcado como used retorna reason: 'used'
    rows[0].status = 'used';
    const valUsed = await handleValidateRetroactivePermission(
      new NextRequest(
        `https://contagem.local/api/retroactive-permissions/validate?token=${fixedToken}`
      ),
      unitADeps
    );
    assert.equal(((await valUsed.json()) as { reason: string }).reason, 'used');
  });

  it('3. Hidratação mapeia retroactivePermissions sem expor token e remote-sync envia p_retroactive_permission_id', async () => {
    const hydrated = buildDbDataFromSupabaseRows(
      {
        userId: IDS.admin,
        username: 'estaca',
        role: 'estaca',
        stakeId: IDS.stake,
        accessMode: 'geral',
      },
      {
        stakes: [{ id: IDS.stake, name: 'Estaca Sintética', status: 'active', created_at: '', updated_at: '' }],
        units: [{ id: IDS.unitA, stake_id: IDS.stake, name: 'Ala Alfa', active: true }],
        retroactivePermissions: [
          {
            id: IDS.perm1,
            stake_id: IDS.stake,
            unit_id: IDS.unitA,
            target_sunday: '2026-12-27',
            reason: 'Teste de hidratação',
            status: 'active',
            expires_at: '2027-01-01T12:00:00.000Z',
            used_at: null,
            created_at: '2026-12-30T12:00:00.000Z',
          },
        ],
      }
    );
    assert.equal(hydrated.retroactivePermissions?.length, 1);
    assert.equal(hydrated.retroactivePermissions?.[0].token, '');
    assert.equal(hydrated.retroactivePermissions?.[0].targetSunday, '2026-12-27');

    // Verifica que saveSessionForUnit propaga retroactivePermissionId para save_attendance_session_atomic
    const unit = db.getUnitsByStake(CONTAGEM_STAKE_ID)[0];
    const emitted: StorageMutationEvent[] = [];
    registerStorageMutationHandler((evt) => {
      emitted.push(evt);
    });
    try {
      db.saveSessionForUnit(
        {
          id: 's_retro_test',
          unitId: unit.id,
          sessionDate: '2026-12-27',
          visitorsCount: 0,
          numericCount: 10,
          onlineCount: 0,
          status: 'completed',
          createdAt: '2026-12-30T12:00:00.000Z',
          updatedAt: '2026-12-30T12:00:00.000Z',
        },
        [],
        unit.id,
        { retroactivePermissionId: IDS.perm1 }
      );
    } finally {
      registerStorageMutationHandler(null);
    }

    const saveSessionEvt = emitted.find((e) => e.type === 'save_session');
    assert.ok(saveSessionEvt && saveSessionEvt.type === 'save_session');
    assert.equal(saveSessionEvt.retroactivePermissionId, IDS.perm1);

    const rpcCalls: Array<{ name: string; params: Record<string, unknown> }> = [];
    const mockClient = {
      rpc(name: string, params: Record<string, unknown>) {
        rpcCalls.push({ name, params });
        return Promise.resolve({
          data: { session_id: '70000000-0000-4000-8000-000000000001', version: 1 },
          error: null,
        });
      },
      from() {
        return {
          update() {
            const builder = {
              eq() {
                return builder;
              },
              then(resolve: (v: { error: null }) => unknown) {
                return Promise.resolve({ error: null }).then(resolve);
              },
            };
            return builder;
          },
        };
      },
    } as unknown as SupabaseClient;

    const memStore = new Map<string, string>();
    const storage = {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
    };
    storage.setItem(
      `${REMOTE_MUTATION_QUEUE_PREFIX}${IDS.unitLeaderA}`,
      JSON.stringify([
        {
          id: 'mut_retro_session_1',
          stakeId: IDS.stake,
          userId: IDS.unitLeaderA,
          idempotencyKey: '80000000-0000-4000-8000-000000000001',
          event: saveSessionEvt,
          status: 'pending',
          attempts: 0,
          createdAt: '2026-12-30T12:00:00.000Z',
          updatedAt: '2026-12-30T12:00:00.000Z',
        },
      ])
    );

    const flushRes = await flushRemoteMutationQueue(IDS.unitLeaderA, {
      client: mockClient,
      storage,
    });
    assert.equal(flushRes.synced, 1);
    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0].name, 'save_attendance_session_atomic');
    assert.equal(rpcCalls[0].params.p_retroactive_permission_id, IDS.perm1);
  });

  it('4. resolveSafePostLoginPath preserva deep link retroativo e bloqueia open redirects', () => {
    const unit = db.getUnitsByStake(CONTAGEM_STAKE_ID)[0];
    const deepLink = `/unidade/frequencia/nova?date=2026-12-27&retroativo=true&unitId=${unit.id}&token=ret_abc`;
    const unitUser: User = {
      id: 'usr_unit_a',
      username: 'bispo.alfa',
      role: 'unidade',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: unit.id,
    };
    const stakeUser: User = {
      id: 'usr_estaca',
      username: 'estaca',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    assert.equal(resolveSafePostLoginPath(deepLink, unitUser), deepLink);
    assert.equal(resolveSafePostLoginPath(deepLink, stakeUser), deepLink);
    assert.equal(extractUnitIdFromPath(deepLink), unit.id);

    // Bloqueios de segurança
    assert.equal(resolveSafePostLoginPath('//evil.com/unidade/frequencia/nova', unitUser), null);
    assert.equal(resolveSafePostLoginPath('https://evil.com/unidade', unitUser), null);
    assert.equal(resolveSafePostLoginPath('/estaca/gestao', unitUser), null);
    assert.equal(resolveSafePostLoginPath('/\\evil.com', stakeUser), null);

    // Conta somente Coordenação Missionária não acessa deep link de frequência
    const { account: missionAcc } = createPendingAccount({
      memberId: 'mem_mission_only_retro',
      memberName: 'Líder Missão Sintético',
      memberUnitId: unit.id,
      memberUnitName: unit.name,
      username: 'lider.missao.retro',
      accessArea: 'unidade',
      unitId: unit.id,
      unitAccessScope: 'missionary_coordination',
      callingTitle: 'Líder da Missão da Ala',
    });
    const missionUser: User = {
      id: missionAcc.id,
      username: missionAcc.username,
      role: 'unidade',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: unit.id,
    };
    assert.equal(resolveSafePostLoginPath(deepLink, missionUser), null);
    assert.equal(
      resolveSafePostLoginPath('/unidade/membros/missao', missionUser),
      '/unidade/membros/missao'
    );
  });

  it('5. Revogação local invalida token e atualiza listRetroactivePermissions', () => {
    const unit = db.getUnitsByStake(CONTAGEM_STAKE_ID)[0];
    const created = createRetroactiveLink({
      stakeId: CONTAGEM_STAKE_ID,
      unitId: unit.id,
      targetSunday: '2026-12-27',
      reason: 'Teste revogação local',
    });

    assert.equal(validateRetroactivePermission(created.permission.token).valid, true);
    const revoked = revokeRetroactivePermission(created.permission.id);
    assert.equal(revoked?.status, 'revoked');

    const validation = validateRetroactivePermission(created.permission.token);
    assert.equal(validation.valid, false);
    assert.equal(validation.reason, 'revoked');

    const listed = listRetroactivePermissions(CONTAGEM_STAKE_ID).find(
      (i) => i.id === created.permission.id
    );
    assert.equal(listed?.isRevoked, true);
    assert.equal(listed?.isExpired, false);
    assert.equal(listed?.hasRawToken, true);
  });
});

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '@/lib/storage';
import { migrateDbData } from '@/lib/storage/migrations';
import { resolveStakeScope } from '@/lib/services/stake-scope';
import {
  getUserAccessSwitchInfo,
  resolveEffectiveSupabaseUser,
} from '@/lib/services/access-switching';
import {
  buildDbDataFromSupabaseRows,
  hydrateLocalStoreFromSupabase,
  resetSupabaseHydrationCache,
  type SupabaseHydrationSession,
} from '@/lib/supabase/client-hydrator';
import type { Unit } from '@/lib/types';

const STAKE_A_ID = '20000000-0000-4000-8000-00000000000a';
const STAKE_B_ID = '20000000-0000-4000-8000-00000000000b';
const UNIT_A1_ID = '30000000-0000-4000-8000-0000000000a1';
const UNIT_A2_ID = '30000000-0000-4000-8000-0000000000a2';
const UNIT_B1_ID = '30000000-0000-4000-8000-0000000000b1';
const USER_ID = '10000000-0000-4000-8000-000000000099';
const NOW = '2026-12-28T12:00:00.000Z';

const BASE_SESSION: SupabaseHydrationSession = {
  userId: USER_ID,
  username: 'teste_mobile',
  email: 'teste-mobile@example.test',
  role: 'estaca',
  stakeId: STAKE_A_ID,
  unitId: null,
  accessMode: 'geral',
  unitAccessScope: null,
  unitFullAccess: false,
};

function createFakeSupabaseClient(options: {
  tableResponses: Record<string, { data: unknown[] | null; error: { message: string } | null }>;
  onQuery?: (table: string) => void;
}): SupabaseClient {
  return {
    from(table: string) {
      options.onQuery?.(table);
      const response = options.tableResponses[table] ?? { data: [], error: null };
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        is() {
          return builder;
        },
        order() {
          return builder;
        },
        then<TResult1 = typeof response, TResult2 = never>(
          onfulfilled?: ((value: typeof response) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(response).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

afterEach(() => {
  resetSupabaseHydrationCache();
  db.clearRemoteSnapshot();
});

describe('Supabase client hydration e troca Estaca ↔ Unidade (regressão Android Preview)', () => {
  it('1. buildDbDataFromSupabaseRows + db.replaceWithRemoteSnapshot hidrata UUIDs reais sem vazar seedDemoData', () => {
    const snapshot = buildDbDataFromSupabaseRows(BASE_SESSION, {
      stakes: [
        {
          id: STAKE_A_ID,
          name: 'Estaca Sintetica A',
          status: 'active',
          created_at: NOW,
          updated_at: NOW,
        },
      ],
      units: [
        { id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true },
        { id: UNIT_A2_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A2', active: true },
      ],
      members: [
        {
          id: '50000000-0000-4000-8000-000000000001',
          stake_id: STAKE_A_ID,
          unit_id: UNIT_A1_ID,
          assigned_group_id: null,
          full_name: 'Pessoa Sintetica A1 Uno',
          gender: 'M',
          birth_date: '1990-05-12',
          birth_day: 12,
          birth_month: 5,
          birth_year: 1990,
          age_range: null,
          address: 'Rua Sintetica 10',
          adult_organization_manual: null,
          attendance_group: null,
          phone: null,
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
          created_at: NOW,
          updated_at: NOW,
        },
      ],
      userProfiles: [
        {
          id: USER_ID,
          stake_id: STAKE_A_ID,
          unit_id: null,
          member_id: null,
          username: 'teste_mobile',
          email: 'teste-mobile@example.test',
          role: 'estaca',
          calling_title: 'Teste Mobile Sintetico',
          access_mode: 'geral',
          unit_access_scope: null,
          unit_full_access: false,
          status: 'active',
          created_at: NOW,
          updated_at: NOW,
        },
      ],
    });

    db.replaceWithRemoteSnapshot(snapshot);

    assert.equal(snapshot._remoteBackend, 'supabase');
    assert.deepEqual(
      db.getStakes().map((s) => s.id),
      [STAKE_A_ID]
    );
    assert.deepEqual(
      db.getUnits().map((u) => u.name),
      ['Ala Sintetica A1', 'Ala Sintetica A2']
    );
    assert.equal(
      db.getUsers().some((u) => u.username === 'barreiro' || u.username === 'estaca'),
      false
    );
    assert.equal(
      db.getUserAccounts().some((a) => a.username === 'danilo.silva'),
      false
    );
    assert.equal(db.getStakes().some((s) => s.id === 'stake_contagem'), false);
    const firstMemberAddress = db.getMembers()[0]?.address;
    assert.equal(
      typeof firstMemberAddress === 'object' && firstMemberAddress !== null
        ? firstMemberAddress.street
        : undefined,
      'Rua Sintetica 10'
    );
  });

  it('2. resolveStakeScope resolve a Estaca e unidades reais para o usuário Supabase (elimina "Estaca indisponível")', () => {
    const snapshot = buildDbDataFromSupabaseRows(BASE_SESSION, {
      stakes: [
        {
          id: STAKE_A_ID,
          name: 'Estaca Sintetica A',
          status: 'active',
          created_at: NOW,
          updated_at: NOW,
        },
      ],
      units: [
        { id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true },
        { id: UNIT_A2_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A2', active: true },
      ],
    });

    db.replaceWithRemoteSnapshot(snapshot);

    const authenticatedUser = {
      id: USER_ID,
      username: 'teste_mobile',
      role: 'estaca' as const,
      stakeId: STAKE_A_ID,
    };
    const scope = resolveStakeScope(authenticatedUser);
    assert.ok(scope, 'resolveStakeScope deve retornar escopo válido');
    assert.equal(scope.stake.id, STAKE_A_ID);
    assert.equal(scope.stake.name, 'Estaca Sintetica A');
    assert.equal(scope.units.length, 2);

    const switchInfo = getUserAccessSwitchInfo(authenticatedUser);
    assert.equal(switchInfo.canSwitch, true);
    assert.equal(switchInfo.responsibleUnits.length, 2);
  });

  it('3. migrateDbData não re-injeta usuários demo (barreiro/estaca) em snapshot remoto Supabase', () => {
    const snapshot = buildDbDataFromSupabaseRows(BASE_SESSION, {
      stakes: [
        {
          id: STAKE_A_ID,
          name: 'Estaca Sintetica A',
          status: 'active',
          created_at: NOW,
          updated_at: NOW,
        },
      ],
      units: [{ id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true }],
    });

    // Simula snapshot remoto sem algumas coleções opcionais
    const raw = { ...snapshot } as Record<string, unknown>;
    delete raw.unitProfiles;
    delete raw.groups;
    delete raw.stakeOrganizations;

    const { data } = migrateDbData(raw);
    const migrated = data as unknown as typeof snapshot;

    assert.equal(migrated._remoteBackend, 'supabase');
    assert.equal(
      migrated.users.some((u) => u.username === 'barreiro' || u.username === 'estaca'),
      false
    );
    assert.equal(migrated.stakes.length, 1);
    assert.equal(migrated.stakes[0]?.id, STAKE_A_ID);
    assert.deepEqual(migrated.unitProfiles, []);
    assert.deepEqual(migrated.groups, []);
    assert.deepEqual(migrated.stakeOrganizations, []);
  });

  it('4. resolveEffectiveSupabaseUser preserva visita autorizada e bloqueia unidade cross-stake ou não delegada', () => {
    const availableUnits: Unit[] = [
      { id: UNIT_A1_ID, name: 'Ala Sintetica A1', active: true, stakeId: STAKE_A_ID },
      { id: UNIT_A2_ID, name: 'Ala Sintetica A2', active: true, stakeId: STAKE_A_ID },
      { id: UNIT_B1_ID, name: 'Ala Sintetica B1', active: true, stakeId: STAKE_B_ID },
    ];
    const storedStakeRaw = JSON.stringify({
      id: USER_ID,
      username: 'teste_mobile',
      role: 'estaca',
      stakeId: STAKE_A_ID,
    });

    // Presidência (accessMode: 'geral') visitando unidade válida da própria estaca
    const allowed = resolveEffectiveSupabaseUser(
      {
        userId: USER_ID,
        username: 'teste_mobile',
        role: 'estaca',
        stakeId: STAKE_A_ID,
        accessMode: 'geral',
      },
      {
        storedStakeRaw,
        storedAuthRaw: JSON.stringify({
          id: USER_ID,
          username: 'teste_mobile',
          role: 'unidade',
          stakeId: STAKE_A_ID,
          unitId: UNIT_A1_ID,
        }),
        availableUnits,
      }
    );
    assert.equal(allowed.effectiveUser.role, 'unidade');
    assert.equal(allowed.effectiveUser.unitId, UNIT_A1_ID);
    assert.ok(allowed.visitingStakeUser);

    // Cross-stake bloqueado
    const crossStake = resolveEffectiveSupabaseUser(
      {
        userId: USER_ID,
        username: 'teste_mobile',
        role: 'estaca',
        stakeId: STAKE_A_ID,
        accessMode: 'geral',
      },
      {
        storedStakeRaw,
        storedAuthRaw: JSON.stringify({
          id: USER_ID,
          username: 'teste_mobile',
          role: 'unidade',
          stakeId: STAKE_B_ID,
          unitId: UNIT_B1_ID,
        }),
        availableUnits,
      }
    );
    assert.equal(crossStake.effectiveUser.role, 'estaca');
    assert.equal(crossStake.visitingStakeUser, null);

    // Acesso restrito sem delegação para A2 bloqueado
    const unauthorizedRestricted = resolveEffectiveSupabaseUser(
      {
        userId: USER_ID,
        username: 'sumo_a1',
        role: 'estaca',
        stakeId: STAKE_A_ID,
        accessMode: 'restrito',
        delegatedUnitIds: [UNIT_A1_ID],
      },
      {
        storedStakeRaw: JSON.stringify({
          id: USER_ID,
          username: 'sumo_a1',
          role: 'estaca',
          stakeId: STAKE_A_ID,
        }),
        storedAuthRaw: JSON.stringify({
          id: USER_ID,
          username: 'sumo_a1',
          role: 'unidade',
          stakeId: STAKE_A_ID,
          unitId: UNIT_A2_ID,
        }),
        availableUnits,
      }
    );
    assert.equal(unauthorizedRestricted.effectiveUser.role, 'estaca');
    assert.equal(unauthorizedRestricted.visitingStakeUser, null);

    // Acesso restrito com delegação para A1 permitido
    const authorizedRestricted = resolveEffectiveSupabaseUser(
      {
        userId: USER_ID,
        username: 'sumo_a1',
        role: 'estaca',
        stakeId: STAKE_A_ID,
        accessMode: 'restrito',
        delegatedUnitIds: [UNIT_A1_ID],
      },
      {
        storedStakeRaw: JSON.stringify({
          id: USER_ID,
          username: 'sumo_a1',
          role: 'estaca',
          stakeId: STAKE_A_ID,
        }),
        storedAuthRaw: JSON.stringify({
          id: USER_ID,
          username: 'sumo_a1',
          role: 'unidade',
          stakeId: STAKE_A_ID,
          unitId: UNIT_A1_ID,
        }),
        availableUnits,
      }
    );
    assert.equal(authorizedRestricted.effectiveUser.role, 'unidade');
    assert.equal(authorizedRestricted.effectiveUser.unitId, UNIT_A1_ID);
  });

  it('5. hydrateLocalStoreFromSupabase deduplica chamadas, reseta cache e retorna erro quando stakes falha', async () => {
    let stakesCalls = 0;
    const okClient = createFakeSupabaseClient({
      tableResponses: {
        stakes: {
          data: [
            {
              id: STAKE_A_ID,
              name: 'Estaca Sintetica A',
              status: 'active',
              created_at: NOW,
              updated_at: NOW,
            },
          ],
          error: null,
        },
        units: {
          data: [{ id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true }],
          error: null,
        },
      },
      onQuery: (table) => {
        if (table === 'stakes') stakesCalls += 1;
      },
    });

    const first = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client: okClient });
    assert.deepEqual(first, { ok: true, fromCache: false });
    assert.equal(stakesCalls, 1);

    const second = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client: okClient });
    assert.deepEqual(second, { ok: true, fromCache: true });
    assert.equal(stakesCalls, 1, 'Segunda chamada deve reutilizar cache sem reconsultar');

    resetSupabaseHydrationCache();
    const third = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client: okClient });
    assert.deepEqual(third, { ok: true, fromCache: false });
    assert.equal(stakesCalls, 2, 'Após reset do cache deve reconsultar');

    const failClient = createFakeSupabaseClient({
      tableResponses: {
        stakes: { data: null, error: { message: 'permission denied' } },
        units: { data: [], error: null },
      },
    });

    resetSupabaseHydrationCache();
    const failed = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client: failClient });
    assert.equal(failed.ok, false);
  });
});

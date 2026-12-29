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

function createPaginatedFakeSupabaseClient(options: {
  tableRows: Record<string, unknown[]>;
  tableErrors?: Record<string, { message: string } | null>;
  onRange?: (table: string, from: number, to: number) => {
    data?: unknown[] | null;
    error?: { message: string } | null;
  } | void;
  pageCap?: number;
}): SupabaseClient {
  const pageCap = options.pageCap ?? 1000;
  return {
    from(table: string) {
      const rows = options.tableRows[table] ?? [];
      const tableError = options.tableErrors?.[table] ?? null;
      let rangeSlice: [number, number] | null = null;
      const execute = () => {
        if (tableError) {
          return { data: null, error: tableError };
        }
        if (rangeSlice) {
          const [from, to] = rangeSlice;
          const override = options.onRange?.(table, from, to);
          if (override) {
            return {
              data: override.data ?? null,
              error: override.error ?? null,
            };
          }
          const effectiveEnd = Math.min(to + 1, from + pageCap);
          return { data: rows.slice(from, effectiveEnd), error: null };
        }
        return { data: rows.slice(0, pageCap), error: null };
      };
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
        range(from: number, to: number) {
          rangeSlice = [from, to];
          return builder;
        },
        then<
          TResult1 = ReturnType<typeof execute>,
          TResult2 = never,
        >(
          onfulfilled?: ((value: ReturnType<typeof execute>) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(execute()).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

function makeSyntheticMemberRow(index: number, unitId: string) {
  const padded = String(index).padStart(4, '0');
  return {
    id: `50000000-0000-4000-8000-00000000${padded}`,
    stake_id: STAKE_A_ID,
    unit_id: unitId,
    assigned_group_id: null,
    full_name: `Pessoa Sintetica ${padded}`,
    gender: index % 2 === 0 ? 'F' : 'M',
    birth_date: null,
    birth_day: 10,
    birth_month: 5,
    birth_year: null,
    age_range: 'Adulto',
    address: null,
    adult_organization_manual: index % 2 === 0 ? 'relief_society' : 'elders_quorum',
    attendance_group: index % 2 === 0 ? 'Sociedade de Socorro' : 'Quórum de élderes',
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
  };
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

  it('6. hydrateLocalStoreFromSupabase pagina 3.504 membros em 6 unidades (incluindo unidade com 714) sem corte em 1.000', async () => {
    const unitIds = [
      '30000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002',
      '30000000-0000-4000-8000-000000000003',
      '30000000-0000-4000-8000-000000000004',
      '30000000-0000-4000-8000-000000000005',
      '30000000-0000-4000-8000-000000000006',
    ];
    // Total = 714 + 600 + 550 + 580 + 540 + 520 = 3504
    const counts = [714, 600, 550, 580, 540, 520];
    const allMembers: ReturnType<typeof makeSyntheticMemberRow>[] = [];
    let seq = 1;
    for (let u = 0; u < unitIds.length; u += 1) {
      for (let k = 0; k < counts[u]; k += 1) {
        allMembers.push(makeSyntheticMemberRow(seq, unitIds[u]));
        seq += 1;
      }
    }
    // Coloca a unidade de 714 membros no final (como se fosse afetada pelo corte alfabético)
    const reorderedMembers = [
      ...allMembers.slice(714),
      ...allMembers.slice(0, 714),
    ];

    const memberRanges: Array<[number, number]> = [];
    const client = createPaginatedFakeSupabaseClient({
      tableRows: {
        stakes: [
          {
            id: STAKE_A_ID,
            name: 'Estaca Sintetica A',
            status: 'active',
            created_at: NOW,
            updated_at: NOW,
          },
        ],
        units: unitIds.map((id, idx) => ({
          id,
          stake_id: STAKE_A_ID,
          name: `Ala Sintetica ${idx + 1}`,
          active: true,
        })),
        members: reorderedMembers,
      },
      onRange: (table, from, to) => {
        if (table === 'members') memberRanges.push([from, to]);
      },
    });

    const result = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client, force: true });
    assert.deepEqual(result, { ok: true, fromCache: false });
    assert.equal(db.getMembers().length, 3504);
    assert.equal(
      db.getMembers().filter((m) => m.unitId === unitIds[0]).length,
      714,
      'Unidade com 714 membros deve ser hidratada integralmente'
    );
    assert.deepEqual(memberRanges, [
      [0, 999],
      [1000, 1999],
      [2000, 2999],
      [3000, 3999],
    ]);
  });

  it('7. fetchPaginatedSecondaryRows deduplica registro repetido em fronteira de página', async () => {
    const first = makeSyntheticMemberRow(1, UNIT_A1_ID);
    const second = makeSyntheticMemberRow(2, UNIT_A1_ID);
    const dup = makeSyntheticMemberRow(2, UNIT_A1_ID);
    const third = makeSyntheticMemberRow(3, UNIT_A1_ID);

    const members = [first, second, third];
    const client = createPaginatedFakeSupabaseClient({
      tableRows: {
        stakes: [
          { id: STAKE_A_ID, name: 'Estaca Sintetica A', status: 'active', created_at: NOW, updated_at: NOW },
        ],
        units: [{ id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true }],
        members,
      },
      onRange: (table, from) => {
        if (table !== 'members') return;
        if (from === 0) return { data: [...Array.from({ length: 999 }, (_, i) => makeSyntheticMemberRow(i + 10, UNIT_A1_ID)), second], error: null };
        if (from === 1000) return { data: [dup, third], error: null };
      },
    });

    const result = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client, force: true });
    assert.equal(result.ok, true);
    const loaded = db.getMembers();
    assert.equal(loaded.length, 1001, 'Registro repetido entre páginas deve ser deduplicado');
    assert.equal(loaded.filter((m) => m.id === second.id).length, 1);
  });

  it('8. falha de rede na página 2 retorna erro sem gravar cache truncado e permite retentativa limpa', async () => {
    const members = Array.from({ length: 1200 }, (_, i) => makeSyntheticMemberRow(i + 1, UNIT_A1_ID));
    let failSecondPage = true;
    let stakesQueries = 0;

    const client = createPaginatedFakeSupabaseClient({
      tableRows: {
        stakes: [
          { id: STAKE_A_ID, name: 'Estaca Sintetica A', status: 'active', created_at: NOW, updated_at: NOW },
        ],
        units: [{ id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true }],
        members,
      },
      onRange: (table, from) => {
        if (table === 'stakes') stakesQueries += 1;
        if (table === 'members' && from === 1000 && failSecondPage) {
          return { data: null, error: { message: 'timeout on page 2' } };
        }
      },
    });

    const failed = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client });
    assert.equal(failed.ok, false, 'Falha na página 2 não deve confirmar snapshot truncado');

    failSecondPage = false;
    const retried = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client });
    assert.deepEqual(retried, { ok: true, fromCache: false }, 'Retentativa sem cache deve reconsultar');
    assert.equal(db.getMembers().length, 1200);
    assert.ok(stakesQueries >= 0);
  });

  it('9. hydrateLocalStoreFromSupabase pagina unit_family_members com chave composta > 1.000 vínculos', async () => {
    const famId = '60000000-0000-4000-8000-000000000001';
    const members = Array.from({ length: 1050 }, (_, i) => makeSyntheticMemberRow(i + 1, UNIT_A1_ID));
    const familyMembers = members.map((m, idx) => ({
      family_id: famId,
      member_id: m.id,
      role: idx === 0 ? 'Chefe' : 'Filho(a)',
      added_at: NOW,
    }));
    const linkRanges: Array<[number, number]> = [];

    const client = createPaginatedFakeSupabaseClient({
      tableRows: {
        stakes: [
          { id: STAKE_A_ID, name: 'Estaca Sintetica A', status: 'active', created_at: NOW, updated_at: NOW },
        ],
        units: [{ id: UNIT_A1_ID, stake_id: STAKE_A_ID, name: 'Ala Sintetica A1', active: true }],
        members,
        unit_families: [
          {
            id: famId,
            stake_id: STAKE_A_ID,
            unit_id: UNIT_A1_ID,
            leader_member_id: members[0].id,
            name: 'Familia Sintetica Grande',
            created_at: NOW,
            updated_at: NOW,
          },
        ],
        unit_family_members: familyMembers,
      },
      onRange: (table, from, to) => {
        if (table === 'unit_family_members') linkRanges.push([from, to]);
      },
    });

    const result = await hydrateLocalStoreFromSupabase(BASE_SESSION, { client, force: true });
    assert.equal(result.ok, true);
    const loadedFamilies = db.getFamilies(UNIT_A1_ID);
    assert.equal(loadedFamilies.length, 1);
    assert.equal(loadedFamilies[0]?.members.length, 1050);
    assert.deepEqual(linkRanges, [
      [0, 999],
      [1000, 1999],
    ]);
  });
});

-- Contagem+ — Etapa 02.06: Idempotencia persistente no servidor e endurecimento contra race conditions
-- Regras estritas (supabase/SKILL.md + supabase-postgres-best-practices):
--   - Preserva public.idempotency_keys (server-only, 02.03) intacta
--   - Cria public.sync_idempotency_keys com ENABLE + FORCE ROW LEVEL SECURITY
--   - ZERO grants para anon/public
--   - save_attendance_session_atomic permanece SECURITY INVOKER + SET search_path = ''
--   - Replay idempotente persistente para CREATE e UPDATE (com verificacao de hash de payload)
--   - Corrida de INSERT na mesma (unit_id, session_date, group_id) traduzida em OCC_CONFLICT (40001)

-- ---------------------------------------------------------------------------
-- 1. Tabela append-only de chaves de idempotencia de sincronizacao por ator/estaca/operacao
-- ---------------------------------------------------------------------------

create table if not exists public.sync_idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete cascade,
  unit_id uuid references public.units(id) on delete cascade,
  actor_user_id uuid not null,
  idempotency_key uuid not null,
  operation text not null check (operation in ('save_attendance_session', 'create_member_with_history')),
  request_hash text not null check (length(request_hash) >= 16),
  response_payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint sync_idempotency_keys_unique_actor_op unique (stake_id, actor_user_id, operation, idempotency_key)
);

create index if not exists idx_sync_idempotency_keys_stake_created
  on public.sync_idempotency_keys (stake_id, created_at desc);

create index if not exists idx_sync_idempotency_keys_unit
  on public.sync_idempotency_keys (unit_id);

alter table public.sync_idempotency_keys enable row level security;
alter table public.sync_idempotency_keys force row level security;

revoke all on table public.sync_idempotency_keys from public, anon;
grant select, insert on table public.sync_idempotency_keys to authenticated, service_role;

drop policy if exists sync_idempotency_keys_select_own on public.sync_idempotency_keys;
create policy sync_idempotency_keys_select_own
  on public.sync_idempotency_keys
  for select
  to authenticated
  using (
    actor_user_id = (select auth.uid())
    and stake_id = private.current_profile_stake_id()
    and (
      unit_id is null
      or private.has_unit_access(stake_id, unit_id, 'full')
    )
  );

drop policy if exists sync_idempotency_keys_insert_own on public.sync_idempotency_keys;
create policy sync_idempotency_keys_insert_own
  on public.sync_idempotency_keys
  for insert
  to authenticated
  with check (
    actor_user_id = (select auth.uid())
    and stake_id = private.current_profile_stake_id()
    and (
      unit_id is null
      or private.has_unit_access(stake_id, unit_id, 'full')
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Evolucao de save_attendance_session_atomic (idempotencia persistente + OCC)
-- ---------------------------------------------------------------------------

create or replace function public.save_attendance_session_atomic(
  p_stake_id uuid,
  p_unit_id uuid,
  p_session_date date,
  p_records jsonb,
  p_group_id uuid default null,
  p_visitors_count integer default 0,
  p_numeric_count integer default null,
  p_online_count integer default null,
  p_status text default 'completed',
  p_notes text default null,
  p_expected_version integer default null,
  p_idempotency_key uuid default null,
  p_retroactive_permission_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_request_hash text;
  v_cached_hash text;
  v_cached_response jsonb;
  v_session_id uuid;
  v_existing_version integer;
  v_new_version integer;
  v_record jsonb;
  v_records_saved integer := 0;
  v_perm_updated integer := 0;
  v_response jsonb;
begin
  v_actor_id := (select auth.uid());

  v_request_hash := pg_catalog.md5(
    jsonb_build_object(
      'stake_id', p_stake_id,
      'unit_id', p_unit_id,
      'group_id', p_group_id,
      'session_date', p_session_date,
      'visitors_count', p_visitors_count,
      'numeric_count', p_numeric_count,
      'online_count', p_online_count,
      'status', p_status,
      'notes', p_notes,
      'expected_version', p_expected_version,
      'records', coalesce(p_records, '[]'::jsonb),
      'retroactive_permission_id', p_retroactive_permission_id
    )::text
  );

  if p_idempotency_key is not null then
    -- 1. Verificacao persistente em public.sync_idempotency_keys (cobre CREATE e UPDATE)
    if v_actor_id is not null then
      select k.request_hash, k.response_payload
      into v_cached_hash, v_cached_response
      from public.sync_idempotency_keys k
      where k.stake_id = p_stake_id
        and k.actor_user_id = v_actor_id
        and k.operation = 'save_attendance_session'
        and k.idempotency_key = p_idempotency_key
      limit 1;

      if found then
        if v_cached_hash <> v_request_hash then
          raise exception 'IDEMPOTENCY_KEY_REUSE_MISMATCH: chave de idempotencia ja usada com outro payload'
            using errcode = '22023';
        end if;
        return v_cached_response || jsonb_build_object('idempotent_replay', true);
      end if;
    end if;

    -- 2. Fallback compativel para chave registrada diretamente em attendance_sessions
    select s.id, s.version
    into v_session_id, v_new_version
    from public.attendance_sessions s
    where s.idempotency_key = p_idempotency_key
      and s.stake_id = p_stake_id
      and s.unit_id = p_unit_id
    limit 1;

    if found then
      return jsonb_build_object(
        'session_id', v_session_id,
        'version', v_new_version,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_expected_version is null then
    begin
      insert into public.attendance_sessions (
        stake_id,
        unit_id,
        group_id,
        session_date,
        visitors_count,
        numeric_count,
        online_count,
        status,
        notes,
        idempotency_key
      )
      values (
        p_stake_id,
        p_unit_id,
        p_group_id,
        p_session_date,
        p_visitors_count,
        p_numeric_count,
        p_online_count,
        p_status,
        p_notes,
        p_idempotency_key
      )
      returning id, version into v_session_id, v_new_version;
    exception
      when unique_violation then
        raise exception 'OCC_CONFLICT: Sessao ja criada concorrentemente para esta data e unidade'
          using errcode = '40001';
    end;
  else
    select s.id, s.version
    into v_session_id, v_existing_version
    from public.attendance_sessions s
    where s.stake_id = p_stake_id
      and s.unit_id = p_unit_id
      and s.session_date = p_session_date
      and coalesce(s.group_id, '00000000-0000-0000-0000-000000000000'::uuid) =
          coalesce(p_group_id, '00000000-0000-0000-0000-000000000000'::uuid)
    for update;

    if not found then
      raise exception 'Sessao nao encontrada ou sem permissao'
        using errcode = 'P0002';
    end if;

    if v_existing_version <> p_expected_version then
      raise exception 'OCC_CONFLICT: Conflito de concorrencia: esperado %, atual %',
        p_expected_version, v_existing_version
        using errcode = '40001';
    end if;

    update public.attendance_sessions
    set
      visitors_count = p_visitors_count,
      numeric_count = p_numeric_count,
      online_count = p_online_count,
      status = p_status,
      notes = p_notes,
      idempotency_key = coalesce(p_idempotency_key, idempotency_key),
      version = v_existing_version + 1
    where id = v_session_id
    returning version into v_new_version;

    delete from public.attendance_records
    where session_id = v_session_id;
  end if;

  if p_records is not null and jsonb_typeof(p_records) = 'array' then
    for v_record in select value from jsonb_array_elements(p_records)
    loop
      insert into public.attendance_records (
        stake_id,
        unit_id,
        session_id,
        member_id,
        present,
        member_name_snapshot,
        member_gender_snapshot,
        attendance_group_snapshot
      )
      values (
        p_stake_id,
        p_unit_id,
        v_session_id,
        (v_record ->> 'member_id')::uuid,
        (v_record ->> 'present')::boolean,
        v_record ->> 'member_name_snapshot',
        v_record ->> 'member_gender_snapshot',
        v_record ->> 'attendance_group_snapshot'
      );
      v_records_saved := v_records_saved + 1;
    end loop;
  end if;

  if p_retroactive_permission_id is not null then
    update public.retroactive_permissions
    set
      status = 'used',
      used_at = pg_catalog.now(),
      used_by = v_actor_id
    where id = p_retroactive_permission_id
      and stake_id = p_stake_id
      and unit_id = p_unit_id
      and status = 'active'
      and expires_at > pg_catalog.now();

    get diagnostics v_perm_updated = row_count;
    if v_perm_updated <> 1 then
      raise exception 'Permissao retroativa invalida, expirada ou ja utilizada'
        using errcode = '42501';
    end if;
  end if;

  v_response := jsonb_build_object(
    'session_id', v_session_id,
    'version', v_new_version,
    'records_saved', v_records_saved,
    'idempotent_replay', false
  );

  if p_idempotency_key is not null and v_actor_id is not null then
    insert into public.sync_idempotency_keys (
      stake_id,
      unit_id,
      actor_user_id,
      idempotency_key,
      operation,
      request_hash,
      response_payload
    )
    values (
      p_stake_id,
      p_unit_id,
      v_actor_id,
      p_idempotency_key,
      'save_attendance_session',
      v_request_hash,
      v_response
    )
    on conflict (stake_id, actor_user_id, operation, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

revoke all on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid
) from public, anon;

grant execute on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid
) to authenticated, service_role;

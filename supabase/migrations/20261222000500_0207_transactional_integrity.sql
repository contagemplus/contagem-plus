-- Contagem+ — Etapa 02.07: Integridade transacional, concorrencia e idempotencia
-- Regras estritas (supabase/SKILL.md + supabase-postgres-best-practices):
--   - TODAS as funcoes RPC sao SECURITY INVOKER + SET search_path = '' (respeitam RLS integralmente)
--   - ZERO funcoes SECURITY DEFINER no schema public
--   - ZERO grants para public/anon
--   - Idempotencia persistente em public.sync_idempotency_keys com request_hash (22023 em payload divergente)
--   - OCC (40001) com FOR UPDATE e ordenacao deterministica de locks contra deadlocks

-- ---------------------------------------------------------------------------
-- 1. Ampliar operacoes permitidas em public.sync_idempotency_keys
-- ---------------------------------------------------------------------------

alter table public.sync_idempotency_keys
  drop constraint if exists sync_idempotency_keys_operation_check;

alter table public.sync_idempotency_keys
  add constraint sync_idempotency_keys_operation_check
  check (
    operation in (
      'save_attendance_session',
      'create_member_with_history',
      'save_sacramental_minute',
      'execute_unit_reorganization'
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Evoluir create_member_with_history com p_idempotency_key (8o param optional)
-- ---------------------------------------------------------------------------

drop function if exists public.create_member_with_history(
  uuid, uuid, text, text, date, text, text
);

create or replace function public.create_member_with_history(
  p_stake_id uuid,
  p_unit_id uuid,
  p_full_name text,
  p_gender text,
  p_start_date date,
  p_member_status text default 'membro',
  p_legacy_id text default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_request_hash text;
  v_cached_hash text;
  v_cached_response jsonb;
  v_member_id uuid;
begin
  v_actor_id := (select auth.uid());

  if p_idempotency_key is not null and v_actor_id is not null then
    v_request_hash := pg_catalog.md5(
      jsonb_build_object(
        'stake_id', p_stake_id,
        'unit_id', p_unit_id,
        'full_name', p_full_name,
        'gender', p_gender,
        'start_date', p_start_date,
        'member_status', p_member_status,
        'legacy_id', p_legacy_id
      )::text
    );

    select k.request_hash, k.response_payload
    into v_cached_hash, v_cached_response
    from public.sync_idempotency_keys k
    where k.stake_id = p_stake_id
      and k.actor_user_id = v_actor_id
      and k.operation = 'create_member_with_history'
      and k.idempotency_key = p_idempotency_key
    limit 1;

    if found then
      if v_cached_hash <> v_request_hash then
        raise exception 'IDEMPOTENCY_KEY_REUSE_MISMATCH: chave de idempotencia ja usada com outro payload'
          using errcode = '22023';
      end if;
      return (v_cached_response ->> 'member_id')::uuid;
    end if;
  end if;

  insert into public.members (
    stake_id,
    unit_id,
    full_name,
    gender,
    member_status,
    legacy_id
  )
  values (
    p_stake_id,
    p_unit_id,
    p_full_name,
    p_gender,
    p_member_status,
    p_legacy_id
  )
  returning id into v_member_id;

  insert into public.member_unit_history (
    stake_id,
    member_id,
    unit_id,
    start_date,
    notes
  )
  values (
    p_stake_id,
    v_member_id,
    p_unit_id,
    p_start_date,
    'Registro inicial'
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
      'create_member_with_history',
      v_request_hash,
      jsonb_build_object('member_id', v_member_id)
    )
    on conflict (stake_id, actor_user_id, operation, idempotency_key) do nothing;
  end if;

  return v_member_id;
end;
$$;

revoke all on function public.create_member_with_history(
  uuid, uuid, text, text, date, text, text, uuid
) from public, anon;

grant execute on function public.create_member_with_history(
  uuid, uuid, text, text, date, text, text, uuid
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. save_sacramental_minute_atomic (OCC + idempotencia persistente)
-- ---------------------------------------------------------------------------

create or replace function public.save_sacramental_minute_atomic(
  p_stake_id uuid,
  p_unit_id uuid,
  p_meeting_date date,
  p_content jsonb,
  p_group_id uuid default null,
  p_minute_id uuid default null,
  p_expected_version integer default null,
  p_idempotency_key uuid default null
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
  v_minute_id uuid;
  v_existing_version integer;
  v_new_version integer;
  v_response jsonb;
begin
  v_actor_id := (select auth.uid());

  v_request_hash := pg_catalog.md5(
    jsonb_build_object(
      'stake_id', p_stake_id,
      'unit_id', p_unit_id,
      'meeting_date', p_meeting_date,
      'group_id', p_group_id,
      'minute_id', p_minute_id,
      'expected_version', p_expected_version,
      'content', coalesce(p_content, '{}'::jsonb)
    )::text
  );

  if p_idempotency_key is not null and v_actor_id is not null then
    select k.request_hash, k.response_payload
    into v_cached_hash, v_cached_response
    from public.sync_idempotency_keys k
    where k.stake_id = p_stake_id
      and k.actor_user_id = v_actor_id
      and k.operation = 'save_sacramental_minute'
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

  if p_minute_id is null then
    insert into public.sacramental_minutes (
      stake_id,
      unit_id,
      group_id,
      meeting_date,
      content,
      updated_by
    )
    values (
      p_stake_id,
      p_unit_id,
      p_group_id,
      p_meeting_date,
      coalesce(p_content, '{}'::jsonb),
      v_actor_id
    )
    returning id, version into v_minute_id, v_new_version;
  else
    if p_expected_version is null then
      raise exception 'p_expected_version e obrigatorio ao atualizar ata sacramental existente'
        using errcode = '22023';
    end if;

    select m.id, m.version
    into v_minute_id, v_existing_version
    from public.sacramental_minutes m
    where m.id = p_minute_id
      and m.stake_id = p_stake_id
      and m.unit_id = p_unit_id
    for update;

    if not found then
      raise exception 'Ata sacramental nao encontrada ou sem permissao'
        using errcode = 'P0002';
    end if;

    if v_existing_version <> p_expected_version then
      raise exception 'OCC_CONFLICT: Conflito de concorrencia na ata: esperado %, atual %',
        p_expected_version, v_existing_version
        using errcode = '40001';
    end if;

    update public.sacramental_minutes
    set
      meeting_date = p_meeting_date,
      group_id = p_group_id,
      content = coalesce(p_content, '{}'::jsonb),
      updated_by = v_actor_id,
      version = v_existing_version + 1
    where id = v_minute_id
    returning version into v_new_version;
  end if;

  v_response := jsonb_build_object(
    'minute_id', v_minute_id,
    'version', v_new_version,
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
      'save_sacramental_minute',
      v_request_hash,
      v_response
    )
    on conflict (stake_id, actor_user_id, operation, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

revoke all on function public.save_sacramental_minute_atomic(
  uuid, uuid, date, jsonb, uuid, uuid, integer, uuid
) from public, anon;

grant execute on function public.save_sacramental_minute_atomic(
  uuid, uuid, date, jsonb, uuid, uuid, integer, uuid
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. execute_unit_reorganization_atomic (lock ordenado + rollback total + idempotencia)
-- ---------------------------------------------------------------------------

create or replace function public.execute_unit_reorganization_atomic(
  p_stake_id uuid,
  p_target_unit_id uuid,
  p_member_ids uuid[],
  p_effective_date date,
  p_payload jsonb default '{}'::jsonb,
  p_idempotency_key uuid default null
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
  v_distinct_ids uuid[];
  v_expected_count integer;
  v_locked_count integer := 0;
  v_member record;
  v_reorg_id uuid;
  v_response jsonb;
begin
  v_actor_id := (select auth.uid());

  select coalesce(array_agg(distinct mid order by mid), '{}'::uuid[])
  into v_distinct_ids
  from unnest(coalesce(p_member_ids, '{}'::uuid[])) as mid
  where mid is not null;

  v_expected_count := coalesce(array_length(v_distinct_ids, 1), 0);

  if v_expected_count = 0 then
    raise exception 'Lista de membros para reorganizacao nao pode ser vazia'
      using errcode = '22023';
  end if;

  v_request_hash := pg_catalog.md5(
    jsonb_build_object(
      'stake_id', p_stake_id,
      'target_unit_id', p_target_unit_id,
      'member_ids', v_distinct_ids,
      'effective_date', p_effective_date,
      'payload', coalesce(p_payload, '{}'::jsonb)
    )::text
  );

  if p_idempotency_key is not null and v_actor_id is not null then
    select k.request_hash, k.response_payload
    into v_cached_hash, v_cached_response
    from public.sync_idempotency_keys k
    where k.stake_id = p_stake_id
      and k.actor_user_id = v_actor_id
      and k.operation = 'execute_unit_reorganization'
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

  -- Validar unidade de destino pertencente a estaca (FOR SHARE evita remocao concorrente)
  perform 1
  from public.units u
  where u.id = p_target_unit_id
    and u.stake_id = p_stake_id
  for share;

  if not found then
    raise exception 'Unidade de destino nao encontrada ou sem permissao'
      using errcode = 'P0002';
  end if;

  -- Bloquear membros em ordem deterministica por UUID (previne deadlock)
  for v_member in
    select m.id, m.unit_id
    from public.members m
    where m.stake_id = p_stake_id
      and m.id = any(v_distinct_ids)
    order by m.id
    for update
  loop
    v_locked_count := v_locked_count + 1;
  end loop;

  if v_locked_count <> v_expected_count then
    raise exception 'Um ou mais membros nao foram encontrados na estaca ou estao sem permissao'
      using errcode = 'P0002';
  end if;

  -- Registrar reorganizacao primeiro para garantir permissao RLS de gestao/unidades_estaca antes de mutar membros
  insert into public.unit_reorganizations (
    stake_id,
    payload,
    executed_by,
    status,
    executed_at
  )
  values (
    p_stake_id,
    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object(
      'target_unit_id', p_target_unit_id,
      'member_ids', v_distinct_ids,
      'effective_date', p_effective_date
    ),
    v_actor_id,
    'executed',
    pg_catalog.now()
  )
  returning id into v_reorg_id;

  -- Transferencia atomica (fechar historico anterior + abrir novo + atualizar unidade)
  for v_member in
    select m.id, m.unit_id
    from public.members m
    where m.stake_id = p_stake_id
      and m.id = any(v_distinct_ids)
    order by m.id
  loop
    update public.member_unit_history
    set end_date = greatest(start_date, p_effective_date)
    where stake_id = p_stake_id
      and member_id = v_member.id
      and end_date is null;

    insert into public.member_unit_history (
      stake_id,
      member_id,
      unit_id,
      start_date,
      notes
    )
    values (
      p_stake_id,
      v_member.id,
      p_target_unit_id,
      p_effective_date,
      'Transferencia por reorganizacao'
    );

    update public.members
    set
      unit_id = p_target_unit_id,
      assigned_group_id = null,
      version = version + 1
    where id = v_member.id
      and stake_id = p_stake_id;
  end loop;

  v_response := jsonb_build_object(
    'reorganization_id', v_reorg_id,
    'target_unit_id', p_target_unit_id,
    'transferred_count', v_locked_count,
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
      p_target_unit_id,
      v_actor_id,
      p_idempotency_key,
      'execute_unit_reorganization',
      v_request_hash,
      v_response
    )
    on conflict (stake_id, actor_user_id, operation, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

revoke all on function public.execute_unit_reorganization_atomic(
  uuid, uuid, uuid[], date, jsonb, uuid
) from public, anon;

grant execute on function public.execute_unit_reorganization_atomic(
  uuid, uuid, uuid[], date, jsonb, uuid
) to authenticated, service_role;

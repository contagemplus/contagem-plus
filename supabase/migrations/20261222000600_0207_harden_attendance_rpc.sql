-- Contagem+ — Etapa 02.07 (Hardening): Validacao fail-fast de p_records em save_attendance_session_atomic
-- Regras estritas (supabase/SKILL.md + supabase-postgres-best-practices):
--   - SECURITY INVOKER + SET search_path = '' (respeita RLS integralmente)
--   - ZERO funcoes SECURITY DEFINER em public; ZERO grants para public/anon
--   - Valida tipo, estrutura, UUIDs, booleanos, nomes, duplicatas e pertinencia a estaca/unidade
--     ANTES de qualquer INSERT, UPDATE ou DELETE
--   - Lista vazia (`[]`) em edicao com registros existentes exige p_status in ('no_meeting', 'not_recorded')
--     OU p_allow_empty_records = true (impedindo limpeza acidental)
--   - Na edicao, remove apenas os registros fora do novo lote e faz UPSERT preservando `id`/`created_at` dos mantidos

drop function if exists public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid
);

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
  p_retroactive_permission_id uuid default null,
  p_allow_empty_records boolean default false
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
  v_existing_records_count integer := 0;
  v_incoming_count integer := 0;
  v_incoming_member_ids uuid[] := '{}'::uuid[];
  v_valid_members_count integer := 0;
  v_record jsonb;
  v_member_id uuid;
  v_gender text;
  v_records_saved integer := 0;
  v_perm_updated integer := 0;
  v_response jsonb;
  v_allow_empty boolean := coalesce(p_allow_empty_records, false);
begin
  -- 1. Validacoes fail-fast de parametros escalares (antes de qualquer escrita)
  if p_stake_id is null or p_unit_id is null or p_session_date is null then
    raise exception 'INVALID_SESSION_PARAMS: stake_id, unit_id e session_date sao obrigatorios'
      using errcode = '22023';
  end if;

  if p_status is null or p_status not in ('completed', 'no_meeting', 'not_recorded') then
    raise exception 'INVALID_SESSION_STATUS: status invalido'
      using errcode = '22023';
  end if;

  if p_visitors_count is null or p_visitors_count < 0 then
    raise exception 'INVALID_COUNT: visitors_count deve ser >= 0'
      using errcode = '22023';
  end if;

  if p_numeric_count is not null and p_numeric_count < 0 then
    raise exception 'INVALID_COUNT: numeric_count deve ser >= 0'
      using errcode = '22023';
  end if;

  if p_online_count is not null and p_online_count < 0 then
    raise exception 'INVALID_COUNT: online_count deve ser >= 0'
      using errcode = '22023';
  end if;

  -- 2. Validacao estrita de p_records ANTES de qualquer INSERT/UPDATE/DELETE
  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'INVALID_RECORDS_PAYLOAD: p_records deve ser um array JSON valido (nao nulo)'
      using errcode = '22023';
  end if;

  for v_record in select value from jsonb_array_elements(p_records)
  loop
    if jsonb_typeof(v_record) <> 'object' then
      raise exception 'INVALID_RECORD_ITEM: cada item de p_records deve ser um objeto JSON'
        using errcode = '22023';
    end if;

    v_member_id := private.try_parse_uuid(v_record ->> 'member_id');
    if v_member_id is null then
      raise exception 'INVALID_RECORD_MEMBER_ID: member_id ausente ou UUID invalido'
        using errcode = '22023';
    end if;

    if v_member_id = any(v_incoming_member_ids) then
      raise exception 'DUPLICATE_MEMBER_IN_BATCH: member_id duplicado em p_records'
        using errcode = '23505';
    end if;

    if v_record -> 'present' is null or jsonb_typeof(v_record -> 'present') <> 'boolean' then
      raise exception 'INVALID_RECORD_PRESENT: campo present deve ser booleano'
        using errcode = '22023';
    end if;

    if length(btrim(coalesce(v_record ->> 'member_name_snapshot', ''))) = 0 then
      raise exception 'INVALID_RECORD_NAME: member_name_snapshot obrigatorio'
        using errcode = '22023';
    end if;

    v_gender := v_record ->> 'member_gender_snapshot';
    if v_gender is not null and v_gender not in ('M', 'F') then
      raise exception 'INVALID_RECORD_GENDER: member_gender_snapshot invalido'
        using errcode = '22023';
    end if;

    v_incoming_member_ids := array_append(v_incoming_member_ids, v_member_id);
    v_incoming_count := v_incoming_count + 1;
  end loop;

  -- Validar que todos os membros existem na estaca E na unidade da sessao (respeitando RLS do chamador)
  if v_incoming_count > 0 then
    select count(*)::integer
    into v_valid_members_count
    from public.members m
    where m.stake_id = p_stake_id
      and m.unit_id = p_unit_id
      and m.id = any(v_incoming_member_ids);

    if v_valid_members_count <> v_incoming_count then
      raise exception 'INVALID_RECORD_MEMBER_SCOPE: um ou mais membros nao pertencem a unidade/estaca ou estao sem permissao'
        using errcode = '23503';
    end if;
  end if;

  -- 3. Idempotencia persistente (inclui allow_empty_records no hash)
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
      'records', p_records,
      'retroactive_permission_id', p_retroactive_permission_id,
      'allow_empty_records', v_allow_empty
    )::text
  );

  if p_idempotency_key is not null then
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
    else
      -- Fallback compativel apenas para chamadas service_role (sem auth.uid())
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
  end if;

  -- 4. Criacao ou atualizacao atomica com controle de concorrencia (OCC)
  if p_expected_version is null then
    if v_incoming_count = 0
       and p_status = 'completed'
       and not v_allow_empty
       and p_numeric_count is null
       and coalesce(p_visitors_count, 0) = 0 then
      raise exception 'EMPTY_RECORDS_NOT_ALLOWED: lista vazia exige status no_meeting/not_recorded, contagem numerica/visitantes ou allow_empty_records=true'
        using errcode = '22023';
    end if;

    begin
      insert into public.attendance_sessions (
        stake_id, unit_id, group_id, session_date, visitors_count,
        numeric_count, online_count, status, notes, idempotency_key
      )
      values (
        p_stake_id, p_unit_id, p_group_id, p_session_date, p_visitors_count,
        p_numeric_count, p_online_count, p_status, p_notes, p_idempotency_key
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

    select count(*)::integer
    into v_existing_records_count
    from public.attendance_records r
    where r.session_id = v_session_id;

    if v_incoming_count = 0
       and p_status = 'completed'
       and not v_allow_empty
       and not (
         v_existing_records_count = 0
         and (p_numeric_count is not null or coalesce(p_visitors_count, 0) > 0)
       ) then
      raise exception 'EMPTY_RECORDS_NOT_ALLOWED_ON_EDIT: edicao com lista vazia que removeria registros exige status no_meeting/not_recorded ou allow_empty_records=true'
        using errcode = '22023';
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

    -- Remove apenas os registros antigos que sairam da lista desta sessao
    if v_incoming_count = 0 then
      delete from public.attendance_records
      where session_id = v_session_id;
    else
      delete from public.attendance_records
      where session_id = v_session_id
        and not (member_id = any(v_incoming_member_ids));
    end if;
  end if;

  -- 5. Upsert dos registros validados (preserva id e created_at dos mantidos)
  for v_record in select value from jsonb_array_elements(p_records)
  loop
    insert into public.attendance_records (
      stake_id, unit_id, session_id, member_id, present,
      member_name_snapshot, member_gender_snapshot, attendance_group_snapshot
    )
    values (
      p_stake_id,
      p_unit_id,
      v_session_id,
      (v_record ->> 'member_id')::uuid,
      (v_record ->> 'present')::boolean,
      btrim(v_record ->> 'member_name_snapshot'),
      v_record ->> 'member_gender_snapshot',
      v_record ->> 'attendance_group_snapshot'
    )
    on conflict (session_id, member_id) do update set
      present = excluded.present,
      member_name_snapshot = excluded.member_name_snapshot,
      member_gender_snapshot = excluded.member_gender_snapshot,
      attendance_group_snapshot = excluded.attendance_group_snapshot;

    v_records_saved := v_records_saved + 1;
  end loop;

  -- 6. Consumo atomico de permissao retroativa (qualquer erro faz ROLLBACK integral)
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

  -- 7. Registro persistente de idempotencia na mesma transacao
  if p_idempotency_key is not null and v_actor_id is not null then
    insert into public.sync_idempotency_keys (
      stake_id, unit_id, actor_user_id, idempotency_key, operation, request_hash, response_payload
    )
    values (
      p_stake_id, p_unit_id, v_actor_id, p_idempotency_key, 'save_attendance_session', v_request_hash, v_response
    )
    on conflict (stake_id, actor_user_id, operation, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

revoke all on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid, boolean
) from public, anon;

grant execute on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid, boolean
) to authenticated, service_role;

-- Contagem+ — Etapa 02.03: Views security_invoker e operacoes compostas transacionais
-- Todas as views usam WITH (security_invoker = true).
-- Todas as funcoes RPC usam SECURITY INVOKER + SET search_path = '' (respeitam integralmente a RLS do chamador).

-- ---------------------------------------------------------------------------
-- 1. Views seguras (security_invoker = true)
-- ---------------------------------------------------------------------------

create or replace view public.v_unit_attendance_summary
with (security_invoker = true)
as
select
  s.id as session_id,
  s.stake_id,
  s.unit_id,
  s.group_id,
  s.session_date,
  s.status,
  s.visitors_count,
  s.numeric_count,
  s.online_count,
  count(r.id) filter (where r.present = true)::integer as present_count,
  count(r.id) filter (where r.present = false)::integer as absent_count,
  count(r.id)::integer as total_recorded_count,
  s.version,
  s.updated_at
from public.attendance_sessions s
left join public.attendance_records r on r.session_id = s.id
group by s.id;

-- Projecao minima para coordenacao missionaria (omite ministration_notes)
create or replace view public.v_unit_missionary_directory
with (security_invoker = true)
as
select
  m.id,
  m.stake_id,
  m.unit_id,
  m.full_name,
  m.gender,
  m.age_range,
  m.phone,
  m.member_status,
  m.is_friend_of_church,
  m.baptism_date,
  m.archived_at
from public.members m
where m.archived_at is null;

revoke all on public.v_unit_attendance_summary from public, anon;
revoke all on public.v_unit_missionary_directory from public, anon;
grant select on public.v_unit_attendance_summary to authenticated, service_role;
grant select on public.v_unit_missionary_directory to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Operacoes compostas atomicas / transacionais (SECURITY INVOKER)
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
  v_session_id uuid;
  v_existing_version integer;
  v_new_version integer;
  v_record jsonb;
  v_records_saved integer := 0;
  v_perm_updated integer := 0;
begin
  if p_idempotency_key is not null then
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
      raise exception 'Conflito de concorrencia (OCC): esperado %, atual %',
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
      used_by = (select auth.uid())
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

  return jsonb_build_object(
    'session_id', v_session_id,
    'version', v_new_version,
    'records_saved', v_records_saved,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.create_member_with_history(
  p_stake_id uuid,
  p_unit_id uuid,
  p_full_name text,
  p_gender text,
  p_start_date date,
  p_member_status text default 'membro',
  p_legacy_id text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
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

  return v_member_id;
end;
$$;

revoke all on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid
) from public, anon;

revoke all on function public.create_member_with_history(
  uuid, uuid, text, text, date, text, text
) from public, anon;

grant execute on function public.save_attendance_session_atomic(
  uuid, uuid, date, jsonb, uuid, integer, integer, integer, text, text, integer, uuid, uuid
) to authenticated, service_role;

grant execute on function public.create_member_with_history(
  uuid, uuid, text, text, date, text, text
) to authenticated, service_role;

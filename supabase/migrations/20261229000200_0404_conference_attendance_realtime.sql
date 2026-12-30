-- Contagem+ — Etapa 04.04: Frequência de Conferência da Estaca multi-dispositivo em tempo real
-- Regras estritas (supabase/SKILL.md + supabase-postgres-best-practices):
--   - ZERO funções SECURITY DEFINER no schema public
--   - Apenas helper mínimo `private.sync_sunday_conference_unit_session` em schema `private`
--     com `SET search_path = ''`, validação explícita de `conselho/conferencias = 'alterar'`
--     e `REVOKE ALL FROM public, anon`
--   - Toda nova tabela em `public` possui ENABLE + FORCE ROW LEVEL SECURITY,
--     ZERO grants para `anon`, policies explícitas `TO authenticated` com `(select ...)`
--   - Compatível com Postgres/Supabase Free-Tier ($0) e testes locais em PGlite

-- ---------------------------------------------------------------------------
-- 1. Persistir modalidades de transmissão em `public.stake_conferences`
-- ---------------------------------------------------------------------------

alter table public.stake_conferences
  add column if not exists transmissions jsonb not null default '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. Tabela auditável de contribuições individuais de frequência
-- ---------------------------------------------------------------------------

create table if not exists public.conference_attendance_entries (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  session_id uuid not null references public.stake_conference_sessions(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  is_visitors boolean not null default false,
  recorded_by_user_id uuid references auth.users(id) on delete set null,
  recorded_by_name text not null default '',
  sector_label text check (sector_label is null or length(sector_label) <= 80),
  delta integer not null check (delta <> 0 and delta between -50000 and 50000),
  client_operation_id uuid not null unique,
  batch_operation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((is_visitors = true and unit_id is null) or (is_visitors = false and unit_id is not null))
);

create index if not exists conference_attendance_entries_conf_sess_idx
  on public.conference_attendance_entries (conference_id, session_id, created_at desc);

create index if not exists conference_attendance_entries_conf_sess_unit_idx
  on public.conference_attendance_entries (conference_id, session_id, unit_id, is_visitors);

create index if not exists conference_attendance_entries_stake_idx
  on public.conference_attendance_entries (stake_id);

create index if not exists conference_attendance_entries_unit_idx
  on public.conference_attendance_entries (unit_id)
  where unit_id is not null;

create index if not exists conference_attendance_entries_batch_idx
  on public.conference_attendance_entries (batch_operation_id);

drop trigger if exists trg_conference_attendance_entries_updated_at
  on public.conference_attendance_entries;

create trigger trg_conference_attendance_entries_updated_at
  before update on public.conference_attendance_entries
  for each row execute function private.set_updated_at();

alter table public.conference_attendance_entries enable row level security;
alter table public.conference_attendance_entries force row level security;

revoke all on table public.conference_attendance_entries from public, anon, authenticated;
grant select, insert, update, delete on table public.conference_attendance_entries to authenticated, service_role;

drop policy if exists conference_attendance_entries_select on public.conference_attendance_entries;
create policy conference_attendance_entries_select
  on public.conference_attendance_entries
  for select
  to authenticated
  using ((select private.has_card_access(stake_id, 'conselho', 'conferencias', 'visualizar')));

drop policy if exists conference_attendance_entries_insert on public.conference_attendance_entries;
create policy conference_attendance_entries_insert
  on public.conference_attendance_entries
  for insert
  to authenticated
  with check (
    (select private.has_card_access(stake_id, 'conselho', 'conferencias', 'alterar'))
    and (recorded_by_user_id is null or recorded_by_user_id = (select auth.uid()))
  );

drop policy if exists conference_attendance_entries_update on public.conference_attendance_entries;
create policy conference_attendance_entries_update
  on public.conference_attendance_entries
  for update
  to authenticated
  using ((select private.has_card_access(stake_id, 'conselho', 'conferencias', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'conselho', 'conferencias', 'alterar')));

drop policy if exists conference_attendance_entries_delete on public.conference_attendance_entries;
create policy conference_attendance_entries_delete
  on public.conference_attendance_entries
  for delete
  to authenticated
  using ((select private.has_card_access(stake_id, 'conselho', 'conferencias', 'alterar')));

-- ---------------------------------------------------------------------------
-- 3. Publicação Realtime condicional (compatível com PGlite e Supabase Free)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conference_attendance_entries'
    ) then
      execute 'alter publication supabase_realtime add table public.conference_attendance_entries';
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conference_attendances'
    ) then
      execute 'alter publication supabase_realtime add table public.conference_attendances';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Backfill idempotente de contagens legadas existentes em conference_attendances
-- ---------------------------------------------------------------------------

insert into public.conference_attendance_entries (
  stake_id,
  conference_id,
  session_id,
  unit_id,
  is_visitors,
  recorded_by_user_id,
  recorded_by_name,
  sector_label,
  delta,
  client_operation_id,
  batch_operation_id,
  created_at,
  updated_at
)
select
  ca.stake_id,
  ca.conference_id,
  scs.id as session_id,
  ca.unit_id,
  (ca.unit_id is null) as is_visitors,
  null as recorded_by_user_id,
  coalesce(nullif(btrim(ca.payload ->> 'recordedBy'), ''), 'Registro anterior') as recorded_by_name,
  'Legado' as sector_label,
  (ca.payload ->> 'quantity')::integer as delta,
  md5('backfill:' || ca.id::text)::uuid as client_operation_id,
  md5('backfill:' || ca.id::text)::uuid as batch_operation_id,
  ca.created_at,
  ca.updated_at
from public.conference_attendances ca
join public.stake_conference_sessions scs
  on scs.conference_id = ca.conference_id
 and scs.id = private.try_parse_uuid(ca.payload ->> 'sessionId')
where coalesce(ca.payload ->> 'quantity', '') ~ '^[0-9]+$'
  and (ca.payload ->> 'quantity')::integer between 1 and 50000
  and (
    ca.unit_id is not null
    or coalesce(ca.payload ->> 'unitId', '__conference_visitors__') = '__conference_visitors__'
  )
on conflict (client_operation_id) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Helper privado mínimo para sincronizar sessão dominical das unidades
--    (permite que Sumo Conselheiro com conselho/conferencias = 'alterar'
--     sincronize todas as unidades da estaca sem afrouxar RLS de attendance_sessions)
-- ---------------------------------------------------------------------------

create or replace function private.sync_sunday_conference_unit_session(
  p_stake_id uuid,
  p_unit_id uuid,
  p_session_date date,
  p_total integer,
  p_is_transmission boolean,
  p_session_title text default 'Sessão Geral'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing record;
  v_session_id uuid;
  v_numeric integer;
  v_online integer;
  v_notes text;
  v_safe_title text;
begin
  if not private.has_card_access(p_stake_id, 'conselho', 'conferencias', 'alterar') then
    raise exception 'Sem permissão para sincronizar frequência da Conferência da Estaca'
      using errcode = '42501';
  end if;

  if p_unit_id is null or not exists (
    select 1
    from public.units u
    where u.id = p_unit_id
      and u.stake_id = p_stake_id
  ) then
    raise exception 'Unidade inválida para a estaca informada'
      using errcode = '22023';
  end if;

  if p_session_date is null or extract(dow from p_session_date) <> 0 then
    raise exception 'A sincronização dominical exige uma data de domingo'
      using errcode = '22023';
  end if;

  v_safe_title := coalesce(nullif(btrim(p_session_title), ''), 'Sessão Geral');
  v_numeric := case when coalesce(p_is_transmission, false) then 0 else greatest(0, coalesce(p_total, 0)) end;
  v_online := case when coalesce(p_is_transmission, false) then greatest(0, coalesce(p_total, 0)) else 0 end;

  select s.id, s.notes, s.is_stake_conference
  into v_existing
  from public.attendance_sessions s
  where s.unit_id = p_unit_id
    and s.session_date = p_session_date
    and s.group_id is null
  limit 1
  for update;

  if found then
    v_notes := case
      when coalesce(v_existing.notes, '') ilike '%Conferência da Estaca%' then v_existing.notes
      when nullif(btrim(coalesce(v_existing.notes, '')), '') is not null then
        v_existing.notes || ' · Conferência da Estaca'
      else
        'Frequência sincronizada da Conferência da Estaca (' || v_safe_title || ')'
    end;

    if greatest(0, coalesce(p_total, 0)) <= 0 then
      if v_existing.is_stake_conference then
        update public.attendance_sessions
        set numeric_count = 0,
            online_count = 0,
            visitors_count = 0,
            no_sacrament = false,
            is_stake_conference = true,
            status = 'not_recorded',
            justification_reason = null,
            roster_snapshot = '{}',
            call_list_count_at_meeting = null,
            notes = v_notes,
            version = version + 1
        where id = v_existing.id;
      end if;
    else
      update public.attendance_sessions
      set numeric_count = v_numeric,
          online_count = v_online,
          visitors_count = 0,
          no_sacrament = false,
          is_stake_conference = true,
          status = 'completed',
          justification_reason = null,
          roster_snapshot = '{}',
          call_list_count_at_meeting = null,
          notes = v_notes,
          version = version + 1
      where id = v_existing.id;
    end if;

    return v_existing.id;
  end if;

  if greatest(0, coalesce(p_total, 0)) <= 0 then
    return null;
  end if;

  v_notes := 'Frequência sincronizada da Conferência da Estaca (' || v_safe_title || ')';

  insert into public.attendance_sessions (
    stake_id,
    unit_id,
    group_id,
    session_date,
    visitors_count,
    numeric_count,
    online_count,
    no_sacrament,
    is_stake_conference,
    status,
    notes,
    version
  )
  values (
    p_stake_id,
    p_unit_id,
    null,
    p_session_date,
    0,
    v_numeric,
    v_online,
    false,
    true,
    'completed',
    v_notes,
    1
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

revoke all on function private.sync_sunday_conference_unit_session(uuid, uuid, date, integer, boolean, text)
  from public, anon;
grant execute on function private.sync_sunday_conference_unit_session(uuid, uuid, date, integer, boolean, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. RPC pública SECURITY INVOKER para gravação atômica + idempotente em lote
-- ---------------------------------------------------------------------------

create or replace function public.record_conference_attendance_batch(
  p_stake_id uuid,
  p_conference_id uuid,
  p_session_id uuid,
  p_batch_operation_id uuid,
  p_recorded_by_name text default '',
  p_sector_label text default null,
  p_entries jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid;
  v_conference record;
  v_session record;
  v_recorded_by_name text;
  v_sector_label text;
  v_entry jsonb;
  v_client_op_id uuid;
  v_is_visitors boolean;
  v_raw_unit_id text;
  v_unit_id uuid;
  v_delta integer;
  v_current_total integer;
  v_effective_delta integer;
  v_inserted_count integer := 0;
  v_replayed_count integer := 0;
  v_sunday_synced_units integer := 0;
  v_is_sunday_general boolean := false;
  v_is_transmission boolean := false;
  v_now_iso text;
  v_rec record;
  v_canonical_id uuid;
  v_totals jsonb := '[]'::jsonb;
  v_unit_key text;
begin
  if not private.has_card_access(p_stake_id, 'conselho', 'conferencias', 'alterar') then
    raise exception 'Sem permissão para registrar frequência da Conferência da Estaca'
      using errcode = '42501';
  end if;

  if p_batch_operation_id is null then
    raise exception 'Identificador de lote obrigatório'
      using errcode = '22023';
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Lista de contribuições inválida'
      using errcode = '22023';
  end if;

  select c.id, c.stake_id, c.transmissions
  into v_conference
  from public.stake_conferences c
  where c.id = p_conference_id
    and c.stake_id = p_stake_id
  limit 1;

  if not found then
    raise exception 'Conferência não encontrada nesta estaca'
      using errcode = '22023';
  end if;

  select s.id, s.conference_id, s.stake_id, s.session_type, s.title, s.session_date
  into v_session
  from public.stake_conference_sessions s
  where s.id = p_session_id
    and s.conference_id = p_conference_id
    and s.stake_id = p_stake_id
  limit 1;

  if not found then
    raise exception 'Sessão não encontrada nesta conferência'
      using errcode = '22023';
  end if;

  -- Serializa gravações simultâneas na mesma sessão sem sobrescrever contagens
  perform pg_advisory_xact_lock(
    hashtextextended(p_conference_id::text || ':' || p_session_id::text, 0)
  );

  v_uid := (select auth.uid());
  v_sector_label := left(nullif(btrim(coalesce(p_sector_label, '')), ''), 80);
  v_recorded_by_name := left(nullif(btrim(coalesce(p_recorded_by_name, '')), ''), 160);

  if v_recorded_by_name is null and v_uid is not null then
    select left(nullif(btrim(coalesce(p.member_name, '')), ''), 160)
    into v_recorded_by_name
    from public.user_profiles p
    where p.id = v_uid
    limit 1;
  end if;

  v_recorded_by_name := coalesce(v_recorded_by_name, 'Líder da Estaca');
  v_now_iso := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  for v_entry in select value from jsonb_array_elements(p_entries)
  loop
    v_client_op_id := private.try_parse_uuid(v_entry ->> 'client_operation_id');
    if v_client_op_id is null then
      raise exception 'client_operation_id inválido na contribuição'
        using errcode = '22023';
    end if;

    -- Deduplicação idempotente antes de qualquer cálculo
    if exists (
      select 1
      from public.conference_attendance_entries e
      where e.client_operation_id = v_client_op_id
    ) then
      v_replayed_count := v_replayed_count + 1;
      continue;
    end if;

    v_raw_unit_id := btrim(coalesce(v_entry ->> 'unit_id', ''));
    v_is_visitors := coalesce((v_entry ->> 'is_visitors')::boolean, false)
      or v_raw_unit_id = '__conference_visitors__'
      or v_raw_unit_id = '';

    if v_is_visitors then
      v_unit_id := null;
    else
      v_unit_id := private.try_parse_uuid(v_raw_unit_id);
      if v_unit_id is null or not exists (
        select 1
        from public.units u
        where u.id = v_unit_id
          and u.stake_id = p_stake_id
      ) then
        raise exception 'Unidade inválida na contribuição de frequência'
          using errcode = '22023';
      end if;
    end if;

    begin
      v_delta := (v_entry ->> 'delta')::integer;
    exception
      when others then
        raise exception 'Valor de delta inválido'
          using errcode = '22023';
    end;

    if v_delta is null or v_delta = 0 or v_delta < -50000 or v_delta > 50000 then
      continue;
    end if;

    v_effective_delta := v_delta;
    if v_delta < 0 then
      select greatest(0, coalesce(sum(e.delta), 0))::integer
      into v_current_total
      from public.conference_attendance_entries e
      where e.conference_id = p_conference_id
        and e.session_id = p_session_id
        and e.is_visitors = v_is_visitors
        and ((v_is_visitors and e.unit_id is null) or (not v_is_visitors and e.unit_id = v_unit_id));

      v_effective_delta := greatest(v_delta, -v_current_total);
      if v_effective_delta = 0 then
        continue;
      end if;
    end if;

    insert into public.conference_attendance_entries (
      stake_id,
      conference_id,
      session_id,
      unit_id,
      is_visitors,
      recorded_by_user_id,
      recorded_by_name,
      sector_label,
      delta,
      client_operation_id,
      batch_operation_id
    )
    values (
      p_stake_id,
      p_conference_id,
      p_session_id,
      v_unit_id,
      v_is_visitors,
      v_uid,
      v_recorded_by_name,
      v_sector_label,
      v_effective_delta,
      v_client_op_id,
      p_batch_operation_id
    )
    on conflict (client_operation_id) do nothing;

    if found then
      v_inserted_count := v_inserted_count + 1;
    else
      v_replayed_count := v_replayed_count + 1;
    end if;
  end loop;

  v_is_sunday_general := (
    v_session.session_type = 'general_session'
    and v_session.session_date is not null
    and extract(dow from v_session.session_date) = 0
  );

  -- Recalcula e grava 1 linha canônica por (conference_id, session_id, unit_id/visitantes)
  for v_rec in
    select
      e.unit_id,
      e.is_visitors,
      greatest(0, coalesce(sum(e.delta), 0))::integer as total_quantity
    from public.conference_attendance_entries e
    where e.conference_id = p_conference_id
      and e.session_id = p_session_id
    group by e.unit_id, e.is_visitors
  loop
    v_unit_key := case
      when v_rec.is_visitors then '__conference_visitors__'
      else v_rec.unit_id::text
    end;

    select ca.id
    into v_canonical_id
    from public.conference_attendances ca
    where ca.conference_id = p_conference_id
      and ca.payload ->> 'sessionId' = p_session_id::text
      and (
        (v_rec.is_visitors and ca.unit_id is null
          and coalesce(ca.payload ->> 'unitId', '__conference_visitors__') = '__conference_visitors__')
        or (not v_rec.is_visitors and ca.unit_id = v_rec.unit_id)
      )
    order by ca.created_at asc, ca.id asc
    limit 1;

    if v_canonical_id is not null then
      update public.conference_attendances
      set unit_id = v_rec.unit_id,
          payload = jsonb_build_object(
            'sessionId', p_session_id::text,
            'unitId', v_unit_key,
            'quantity', v_rec.total_quantity,
            'recordedBy', v_recorded_by_name,
            'recordedAt', v_now_iso
          )
      where id = v_canonical_id;

      delete from public.conference_attendances ca
      where ca.conference_id = p_conference_id
        and ca.id <> v_canonical_id
        and ca.payload ->> 'sessionId' = p_session_id::text
        and (
          (v_rec.is_visitors and ca.unit_id is null
            and coalesce(ca.payload ->> 'unitId', '__conference_visitors__') = '__conference_visitors__')
          or (not v_rec.is_visitors and ca.unit_id = v_rec.unit_id)
        );
    else
      v_canonical_id := md5(
        'conf_att:' || p_conference_id::text || ':' || p_session_id::text || ':' || v_unit_key
      )::uuid;

      insert into public.conference_attendances (
        id,
        stake_id,
        conference_id,
        unit_id,
        payload
      )
      values (
        v_canonical_id,
        p_stake_id,
        p_conference_id,
        v_rec.unit_id,
        jsonb_build_object(
          'sessionId', p_session_id::text,
          'unitId', v_unit_key,
          'quantity', v_rec.total_quantity,
          'recordedBy', v_recorded_by_name,
          'recordedAt', v_now_iso
        )
      )
      on conflict (id) do update
        set payload = excluded.payload,
            unit_id = excluded.unit_id;
    end if;

    v_totals := v_totals || jsonb_build_array(
      jsonb_build_object(
        'attendance_id', v_canonical_id,
        'unit_id', v_unit_key,
        'quantity', v_rec.total_quantity
      )
    );

    if v_is_sunday_general and not v_rec.is_visitors and v_rec.unit_id is not null then
      v_is_transmission := false;
      if jsonb_typeof(coalesce(v_conference.transmissions, '[]'::jsonb)) = 'array' then
        select exists (
          select 1
          from jsonb_array_elements(v_conference.transmissions) as t(item)
          where (t.item ->> 'unitId') = v_rec.unit_id::text
            and coalesce((t.item ->> 'isTransmission')::boolean, false) = true
        )
        into v_is_transmission;
      end if;

      perform private.sync_sunday_conference_unit_session(
        p_stake_id,
        v_rec.unit_id,
        v_session.session_date,
        v_rec.total_quantity,
        v_is_transmission,
        v_session.title
      );

      v_sunday_synced_units := v_sunday_synced_units + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'conference_id', p_conference_id,
    'session_id', p_session_id,
    'batch_operation_id', p_batch_operation_id,
    'inserted_count', v_inserted_count,
    'replayed_count', v_replayed_count,
    'idempotent_replay', (v_inserted_count = 0 and v_replayed_count > 0),
    'sunday_synced_units', v_sunday_synced_units,
    'totals', v_totals
  );
end;
$$;

revoke all on function public.record_conference_attendance_batch(
  uuid, uuid, uuid, uuid, text, text, jsonb
) from public, anon;

grant execute on function public.record_conference_attendance_batch(
  uuid, uuid, uuid, uuid, text, text, jsonb
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. RPC pública SECURITY INVOKER para re-sincronizar domingo de forma atômica
-- ---------------------------------------------------------------------------

create or replace function public.resync_conference_sunday_attendance(
  p_stake_id uuid,
  p_conference_id uuid,
  p_session_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_conference record;
  v_session record;
  v_rec record;
  v_is_transmission boolean;
  v_synced_units integer := 0;
begin
  if not private.has_card_access(p_stake_id, 'conselho', 'conferencias', 'alterar') then
    raise exception 'Sem permissão para sincronizar frequência da Conferência da Estaca'
      using errcode = '42501';
  end if;

  select c.id, c.stake_id, c.transmissions
  into v_conference
  from public.stake_conferences c
  where c.id = p_conference_id
    and c.stake_id = p_stake_id
  limit 1;

  if not found then
    raise exception 'Conferência não encontrada nesta estaca'
      using errcode = '22023';
  end if;

  select s.id, s.session_type, s.title, s.session_date
  into v_session
  from public.stake_conference_sessions s
  where s.id = p_session_id
    and s.conference_id = p_conference_id
    and s.stake_id = p_stake_id
  limit 1;

  if not found then
    raise exception 'Sessão não encontrada nesta conferência'
      using errcode = '22023';
  end if;

  if v_session.session_type <> 'general_session' then
    return jsonb_build_object(
      'synced', false,
      'synced_units', 0,
      'session_date', v_session.session_date,
      'reason', 'A sincronização com o histórico dominical é realizada para a Sessão Geral da conferência.'
    );
  end if;

  if v_session.session_date is null or extract(dow from v_session.session_date) <> 0 then
    return jsonb_build_object(
      'synced', false,
      'synced_units', 0,
      'session_date', v_session.session_date,
      'reason', 'A data da Sessão Geral precisa cair em um domingo para sincronizar com a frequência dominical das unidades.'
    );
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_conference_id::text || ':' || p_session_id::text, 0)
  );

  for v_rec in
    select
      e.unit_id,
      greatest(0, coalesce(sum(e.delta), 0))::integer as total_quantity
    from public.conference_attendance_entries e
    where e.conference_id = p_conference_id
      and e.session_id = p_session_id
      and e.is_visitors = false
      and e.unit_id is not null
    group by e.unit_id
  loop
    v_is_transmission := false;
    if jsonb_typeof(coalesce(v_conference.transmissions, '[]'::jsonb)) = 'array' then
      select exists (
        select 1
        from jsonb_array_elements(v_conference.transmissions) as t(item)
        where (t.item ->> 'unitId') = v_rec.unit_id::text
          and coalesce((t.item ->> 'isTransmission')::boolean, false) = true
      )
      into v_is_transmission;
    end if;

    perform private.sync_sunday_conference_unit_session(
      p_stake_id,
      v_rec.unit_id,
      v_session.session_date,
      v_rec.total_quantity,
      v_is_transmission,
      v_session.title
    );

    v_synced_units := v_synced_units + 1;
  end loop;

  return jsonb_build_object(
    'synced', true,
    'synced_units', v_synced_units,
    'session_date', v_session.session_date
  );
end;
$$;

revoke all on function public.resync_conference_sunday_attendance(uuid, uuid, uuid)
  from public, anon;

grant execute on function public.resync_conference_sunday_attendance(uuid, uuid, uuid)
  to authenticated, service_role;

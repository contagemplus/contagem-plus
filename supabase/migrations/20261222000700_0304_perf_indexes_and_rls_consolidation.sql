-- Etapa 03.04: Performance de API e Banco (N+1, indices de FK, consolidacao RLS e rate limit 1-RTT)
-- Escopo: idempotente, sem alteracao de dados, sem tocar em storage.objects, custo $0 (Supabase Free).

-- ---------------------------------------------------------------------------
-- 1. Indices nas 16 chaves estrangeiras reportadas pelo Performance Advisor
-- ---------------------------------------------------------------------------

create index if not exists attendance_adjustments_created_by_idx
  on public.attendance_adjustments (created_by);

create index if not exists conference_assignments_conference_idx
  on public.conference_assignments (conference_id);

create index if not exists conference_attendances_conference_idx
  on public.conference_attendances (conference_id);

create index if not exists conference_confirmation_forms_conference_idx
  on public.conference_confirmation_forms (conference_id);

create index if not exists conference_confirmation_responses_form_idx
  on public.conference_confirmation_responses (form_id);

create index if not exists idempotency_keys_actor_idx
  on public.idempotency_keys (actor_user_id);

create index if not exists members_assigned_group_idx
  on public.members (assigned_group_id);

create index if not exists missionary_meetings_created_by_idx
  on public.missionary_coordination_meetings (created_by_user_id);

create index if not exists retroactive_permissions_created_by_idx
  on public.retroactive_permissions (created_by);

create index if not exists retroactive_permissions_used_by_idx
  on public.retroactive_permissions (used_by);

create index if not exists sacramental_minutes_updated_by_idx
  on public.sacramental_minutes (updated_by);

create index if not exists stake_speaking_assignments_group_idx
  on public.stake_speaking_assignments (group_id);

create index if not exists unit_callings_unit_idx
  on public.unit_callings (unit_id);

create index if not exists unit_reorganizations_executed_by_idx
  on public.unit_reorganizations (executed_by);

create index if not exists user_invites_created_by_idx
  on public.user_invites (created_by);

create index if not exists user_unit_delegations_granted_by_idx
  on public.user_unit_delegations (granted_by);

-- ---------------------------------------------------------------------------
-- 2. Indices para consultas quentes da aplicacao (evita Sort e Seq Scan)
-- ---------------------------------------------------------------------------

create index if not exists members_unit_active_full_name_idx
  on public.members (unit_id, full_name)
  where (archived_at is null);

create index if not exists user_profiles_username_idx
  on public.user_profiles (username);

create index if not exists rate_limit_buckets_window_reset_idx
  on public.rate_limit_buckets (window_reset_at);

-- ---------------------------------------------------------------------------
-- 3. Endurecimento do trigger + Consolidacao da politica UPDATE em
--    public.retroactive_permissions
--    a) Fecha lacunas de colunas imutaveis (created_by, legacy_id, created_at,
--       updated_at) e impede forjar used_by / used_at ou consumir expirada.
--    b) Elimina warning `multiple_permissive_policies` mantendo semantica RLS
--       identica a (admin OR consume).
-- ---------------------------------------------------------------------------

create or replace function private.enforce_retroactive_consume_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_card_access(old.stake_id, 'gestao', 'frequencia_retroativa', 'alterar') then
    if new.id is distinct from old.id
       or new.stake_id is distinct from old.stake_id
       or new.unit_id is distinct from old.unit_id
       or new.created_by is distinct from old.created_by
       or new.legacy_id is distinct from old.legacy_id
       or new.token_hash is distinct from old.token_hash
       or new.target_sunday is distinct from old.target_sunday
       or new.reason is distinct from old.reason
       or new.expires_at is distinct from old.expires_at
       or new.created_at is distinct from old.created_at
       or new.updated_at is distinct from old.updated_at
       or old.status <> 'active'
       or old.expires_at <= now()
       or new.status <> 'used'
       or new.used_by is distinct from (select auth.uid())
       or new.used_at is null
       or abs(extract(epoch from (new.used_at - now()))) > 60 then
      raise exception 'Somente o consumo de permissao ativa e permitido para a unidade'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_retroactive_consume_fields() from public, anon;
grant execute on function private.enforce_retroactive_consume_fields() to authenticated, service_role;

drop policy if exists retroactive_permissions_update_admin on public.retroactive_permissions;
drop policy if exists retroactive_permissions_update_consume on public.retroactive_permissions;
drop policy if exists retroactive_permissions_update on public.retroactive_permissions;

create policy retroactive_permissions_update on public.retroactive_permissions
  for update to authenticated
  using (
    (select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar'))
    or (
      (select private.has_unit_access(stake_id, unit_id, 'full'))
      and status = 'active'
      and expires_at > now()
    )
  )
  with check (
    (select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar'))
    or (
      (select private.has_unit_access(stake_id, unit_id, 'full'))
      and status = 'used'
      and used_by = (select auth.uid())
      and used_at is not null
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Funcao atomica 1-RTT para rate limit distribuido (server-only)
--    Substitui SELECT + UPSERT (2 RTTs e TOCTOU) por 1 unica chamada atomica.
-- ---------------------------------------------------------------------------

create or replace function public.consume_rate_limit_bucket(
  p_bucket_key text,
  p_max_requests integer,
  p_window_ms bigint
)
returns table (
  allowed boolean,
  retry_after_sec integer,
  current_count integer
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_window_interval interval;
  v_count integer;
  v_reset_at timestamptz;
begin
  if p_bucket_key is null or btrim(p_bucket_key) = '' then
    raise exception 'bucket_key obrigatorio' using errcode = '22023';
  end if;
  if p_max_requests is null or p_max_requests < 1 then
    raise exception 'max_requests deve ser >= 1' using errcode = '22023';
  end if;
  if p_window_ms is null or p_window_ms < 1000 then
    raise exception 'window_ms deve ser >= 1000' using errcode = '22023';
  end if;

  v_window_interval := (p_window_ms::text || ' milliseconds')::interval;

  -- Insercao inicial ou atualizacao atomica sem estourar contador quando bloqueado
  insert into public.rate_limit_buckets (bucket_key, count, window_reset_at)
  values (p_bucket_key, 1, v_now + v_window_interval)
  on conflict (bucket_key) do update
    set
      count = case
        when public.rate_limit_buckets.window_reset_at <= v_now then 1
        when public.rate_limit_buckets.count < p_max_requests then public.rate_limit_buckets.count + 1
        else public.rate_limit_buckets.count
      end,
      window_reset_at = case
        when public.rate_limit_buckets.window_reset_at <= v_now then v_now + v_window_interval
        else public.rate_limit_buckets.window_reset_at
      end
  where
    public.rate_limit_buckets.window_reset_at <= v_now
    or public.rate_limit_buckets.count < p_max_requests
  returning public.rate_limit_buckets.count, public.rate_limit_buckets.window_reset_at
  into v_count, v_reset_at;

  if found then
    return query select true, 0, v_count;
    return;
  end if;

  select b.count, b.window_reset_at
  into v_count, v_reset_at
  from public.rate_limit_buckets b
  where b.bucket_key = p_bucket_key;

  return query select
    false,
    greatest(1, ceil(extract(epoch from (coalesce(v_reset_at, v_now) - v_now)))::integer),
    coalesce(v_count, p_max_requests);
end;
$$;

revoke all on function public.consume_rate_limit_bucket(text, integer, bigint) from public, anon, authenticated;
grant execute on function public.consume_rate_limit_bucket(text, integer, bigint) to service_role;

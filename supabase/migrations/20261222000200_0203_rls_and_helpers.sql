-- Contagem+ — Etapa 02.03: Helpers privados, Grants minimos, ENABLE/FORCE RLS e Storage privado
-- Regras estritas (supabase/SKILL.md + supabase-postgres-best-practices):
--   - ZERO funcoes SECURITY DEFINER no schema public
--   - Funcoes SECURITY DEFINER apenas no schema `private` com `SET search_path = ''` e checagem de auth.uid()
--   - `anon` possui ZERO grants e ZERO politicas em tabelas privadas e storage
--   - Sempre `TO authenticated` (nunca `auth.role()`) e `(select ...)` para cache por statement
--   - UPDATE sempre com USING + WITH CHECK
--   - Nenhuma politica permissiva (`using (true)`)

-- ---------------------------------------------------------------------------
-- 1. Revogar privilegios padrao amplos
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

grant execute on function private.set_updated_at() to authenticated, service_role;
grant execute on function private.bump_version() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Funcoes helper SECURITY DEFINER (exclusivamente em schema `private`)
-- ---------------------------------------------------------------------------

create or replace function private.try_parse_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text is null or length(p_text) = 0 then
    return null;
  end if;
  return p_text::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;

create or replace function private.current_profile_stake_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.stake_id
  from public.user_profiles p
  where p.id = (select auth.uid())
    and p.status = 'active'
  limit 1;
$$;

create or replace function private.is_stake_member(target_stake_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.stake_id = target_stake_id
      and p.role = 'estaca'
  );
$$;

create or replace function private.is_stake_general_admin(target_stake_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.stake_id = target_stake_id
      and p.role = 'estaca'
      and p.access_mode = 'geral'
  );
$$;

create or replace function private.has_card_access(
  target_stake_id uuid,
  p_module text,
  p_card_id text,
  p_required_level text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile record;
  v_override text;
  v_effective text := 'indisponivel';
  v_effective_rank int := 0;
  v_required_rank int := 0;
begin
  v_required_rank := case p_required_level
    when 'visualizar' then 1
    when 'alterar' then 2
    else 99
  end;

  select p.role, p.access_mode, p.permissions_override
  into v_profile
  from public.user_profiles p
  where p.id = (select auth.uid())
    and p.status = 'active'
    and p.stake_id = target_stake_id
    and p.role = 'estaca'
  limit 1;

  if not found then
    return false;
  end if;

  if v_profile.permissions_override is not null then
    v_override := v_profile.permissions_override -> 'modules' -> p_module ->> p_card_id;
  end if;

  if v_override in ('indisponivel', 'visualizar', 'alterar') then
    v_effective := v_override;
  elsif v_profile.access_mode = 'geral' then
    if (p_module = 'conselho' and p_card_id in (
          'reuniao_sumo', 'coordenacao_missionaria', 'lideranca', 'guia',
          'escalas', 'conferencias', 'conferencias_unidades', 'mordomias'
        ))
       or (p_module = 'gestao' and p_card_id in (
          'frequencia_retroativa', 'gerenciamento_contas', 'unidades_estaca',
          'grupos_vinculados', 'base_dados_backup'
        )) then
      v_effective := 'alterar';
    end if;
  else
    -- Perfil restrito da estaca (Sumo Conselheiro) — fiel a _reversa_sdd/permissions.md
    if p_module = 'conselho' and p_card_id = 'coordenacao_missionaria' then
      v_effective := 'alterar';
    elsif p_module = 'conselho' and p_card_id in (
          'reuniao_sumo', 'lideranca', 'guia', 'escalas',
          'conferencias', 'conferencias_unidades', 'mordomias'
        ) then
      v_effective := 'visualizar';
    else
      v_effective := 'indisponivel';
    end if;
  end if;

  v_effective_rank := case v_effective
    when 'visualizar' then 1
    when 'alterar' then 2
    else 0
  end;

  return v_effective_rank >= v_required_rank;
end;
$$;

create or replace function private.has_unit_access(
  target_stake_id uuid,
  target_unit_id uuid,
  p_required_scope text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles p
    join public.units u on u.id = target_unit_id and u.stake_id = target_stake_id
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.stake_id = target_stake_id
      and (
        -- Presidência / Secretário da Estaca (acesso geral)
        (p.role = 'estaca' and p.access_mode = 'geral')
        -- Sumo Conselheiro (DEC-01 = A): apenas unidades explicitamente delegadas com unit_full_access
        or (
          p.role = 'estaca'
          and p.access_mode = 'restrito'
          and p.unit_full_access = true
          and exists (
            select 1
            from public.user_unit_delegations d
            where d.user_id = p.id
              and d.unit_id = target_unit_id
              and d.stake_id = target_stake_id
          )
        )
        -- Conta de unidade: somente a propria unit_id respeitando unit_access_scope
        or (
          p.role = 'unidade'
          and p.unit_id = target_unit_id
          and (
            p_required_scope = 'missionary_coordination'
            or p.unit_access_scope = 'full'
          )
        )
      )
  );
$$;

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
       or new.token_hash is distinct from old.token_hash
       or new.target_sunday is distinct from old.target_sunday
       or new.expires_at is distinct from old.expires_at
       or new.reason is distinct from old.reason
       or old.status <> 'active'
       or new.status <> 'used' then
      raise exception 'Somente o consumo de permissao ativa e permitido para a unidade'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_retroactive_permissions_guard_consume
  before update on public.retroactive_permissions
  for each row execute function private.enforce_retroactive_consume_fields();

revoke all on function private.try_parse_uuid(text) from public, anon;
revoke all on function private.current_profile_stake_id() from public, anon;
revoke all on function private.is_stake_member(uuid) from public, anon;
revoke all on function private.is_stake_general_admin(uuid) from public, anon;
revoke all on function private.has_card_access(uuid, text, text, text) from public, anon;
revoke all on function private.has_unit_access(uuid, uuid, text) from public, anon;
revoke all on function private.enforce_retroactive_consume_fields() from public, anon;

grant execute on function private.try_parse_uuid(text) to authenticated, service_role;
grant execute on function private.current_profile_stake_id() to authenticated, service_role;
grant execute on function private.is_stake_member(uuid) to authenticated, service_role;
grant execute on function private.is_stake_general_admin(uuid) to authenticated, service_role;
grant execute on function private.has_card_access(uuid, text, text, text) to authenticated, service_role;
grant execute on function private.has_unit_access(uuid, uuid, text) to authenticated, service_role;
grant execute on function private.enforce_retroactive_consume_fields() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Grants minimos em public.* (anon = ZERO acesso; rate_limit/idempotency = server-only)
-- ---------------------------------------------------------------------------

grant all on all tables in schema public to service_role;

grant select, insert, update, delete on
  public.stakes,
  public.units,
  public.unit_profiles,
  public.unit_groups,
  public.members,
  public.member_unit_history,
  public.unit_families,
  public.unit_family_members,
  public.unit_callings,
  public.attendance_sessions,
  public.attendance_records,
  public.attendance_adjustments,
  public.retroactive_permissions,
  public.sacramental_minutes,
  public.welcome_member_templates,
  public.user_profiles,
  public.user_unit_delegations,
  public.user_invites,
  public.stake_organizations,
  public.stake_callings,
  public.stake_sumo_profiles,
  public.stake_assignments,
  public.stake_council_schedules,
  public.stake_council_meetings,
  public.stake_speaking_programs,
  public.stake_speaking_assignments,
  public.unit_reorganizations,
  public.stake_indicator_settings,
  public.stake_guide_overrides,
  public.missionary_coordination_status,
  public.missionary_coordination_meetings,
  public.missionary_coordination_actions,
  public.unit_conferences,
  public.stake_conferences,
  public.stake_conference_sessions,
  public.conference_assignments,
  public.conference_attendances,
  public.conference_confirmation_forms,
  public.conference_confirmation_responses,
  public.notification_preferences,
  public.push_subscriptions
to authenticated;

-- audit_logs: append-only (sem UPDATE/DELETE para authenticated)
grant select, insert on public.audit_logs to authenticated;

-- rate_limit_buckets e idempotency_keys permanecem server-only (apenas service_role)

-- ---------------------------------------------------------------------------
-- 4. ENABLE + FORCE ROW LEVEL SECURITY em 100% das tabelas de public.*
-- ---------------------------------------------------------------------------

do $$
declare
  v_table record;
begin
  for v_table in
    select tablename
    from pg_catalog.pg_tables
    where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security;', v_table.tablename);
    execute format('alter table public.%I force row level security;', v_table.tablename);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Politicas RLS explicitas (por comando, TO authenticated, sem `using (true)`)
-- ---------------------------------------------------------------------------

-- stakes
create policy stakes_select on public.stakes for select to authenticated
  using (id = (select private.current_profile_stake_id()));
create policy stakes_update on public.stakes for update to authenticated
  using ((select private.is_stake_general_admin(id)))
  with check ((select private.is_stake_general_admin(id)));

-- units
create policy units_select on public.units for select to authenticated
  using (
    (select private.is_stake_member(stake_id))
    or (select private.has_unit_access(stake_id, id, 'missionary_coordination'))
  );
create policy units_insert on public.units for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar')));
create policy units_update on public.units for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar')));
create policy units_delete on public.units for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar')));

-- unit_profiles
create policy unit_profiles_select on public.unit_profiles for select to authenticated
  using (
    (select private.is_stake_member(stake_id))
    or (select private.has_unit_access(stake_id, unit_id, 'missionary_coordination'))
  );
create policy unit_profiles_insert on public.unit_profiles for insert to authenticated
  with check (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar'))
  );
create policy unit_profiles_update on public.unit_profiles for update to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar'))
  )
  with check (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar'))
  );
create policy unit_profiles_delete on public.unit_profiles for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'unidades_estaca', 'alterar')));

-- unit_groups
create policy unit_groups_select on public.unit_groups for select to authenticated
  using (
    (select private.is_stake_member(stake_id))
    or (select private.has_unit_access(stake_id, responsible_unit_id, 'missionary_coordination'))
  );
create policy unit_groups_insert on public.unit_groups for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'grupos_vinculados', 'alterar')));
create policy unit_groups_update on public.unit_groups for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'grupos_vinculados', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'grupos_vinculados', 'alterar')));
create policy unit_groups_delete on public.unit_groups for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'grupos_vinculados', 'alterar')));

-- members (leitura minima permitida para missionary_coordination; escrita somente full)
create policy members_select on public.members for select to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'missionary_coordination')));
create policy members_insert on public.members for insert to authenticated
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy members_update on public.members for update to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')))
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy members_delete on public.members for delete to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));

-- member_unit_history
create policy member_unit_history_select on public.member_unit_history for select to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy member_unit_history_insert on public.member_unit_history for insert to authenticated
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy member_unit_history_update on public.member_unit_history for update to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')))
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy member_unit_history_delete on public.member_unit_history for delete to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));

-- unit_families / unit_family_members
create policy unit_families_select on public.unit_families for select to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_families_insert on public.unit_families for insert to authenticated
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_families_update on public.unit_families for update to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')))
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_families_delete on public.unit_families for delete to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));

create policy unit_family_members_select on public.unit_family_members for select to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_family_members_insert on public.unit_family_members for insert to authenticated
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_family_members_update on public.unit_family_members for update to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')))
  with check ((select private.has_unit_access(stake_id, unit_id, 'full')));
create policy unit_family_members_delete on public.unit_family_members for delete to authenticated
  using ((select private.has_unit_access(stake_id, unit_id, 'full')));

-- unit_callings (scope 'unit' usa unit_access full; scope 'stake' usa card lideranca)
create policy unit_callings_select on public.unit_callings for select to authenticated
  using (
    (scope = 'unit' and (select private.has_unit_access(stake_id, unit_id, 'full')))
    or (scope = 'stake' and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'visualizar')))
  );
create policy unit_callings_insert on public.unit_callings for insert to authenticated
  with check (
    (scope = 'unit' and (select private.has_unit_access(stake_id, unit_id, 'full')))
    or (scope = 'stake' and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'alterar')))
  );
create policy unit_callings_update on public.unit_callings for update to authenticated
  using (
    (scope = 'unit' and (select private.has_unit_access(stake_id, unit_id, 'full')))
    or (scope = 'stake' and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'alterar')))
  )
  with check (
    (scope = 'unit' and (select private.has_unit_access(stake_id, unit_id, 'full')))
    or (scope = 'stake' and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'alterar')))
  );
create policy unit_callings_delete on public.unit_callings for delete to authenticated
  using (
    (scope = 'unit' and (select private.has_unit_access(stake_id, unit_id, 'full')))
    or (scope = 'stake' and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'alterar')))
  );

-- attendance_sessions, attendance_records, attendance_adjustments, sacramental_minutes, welcome_member_templates
-- (somente escopo full — bloqueia missionary_coordination, unidades nao delegadas e outra estaca)
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'attendance_sessions',
    'attendance_records',
    'attendance_adjustments',
    'sacramental_minutes',
    'welcome_member_templates'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''full'')));',
      v_tbl || '_select', v_tbl
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.has_unit_access(stake_id, unit_id, ''full'')));',
      v_tbl || '_insert', v_tbl
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''full''))) with check ((select private.has_unit_access(stake_id, unit_id, ''full'')));',
      v_tbl || '_update', v_tbl
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''full'')));',
      v_tbl || '_delete', v_tbl
    );
  end loop;
end;
$$;

-- retroactive_permissions
create policy retroactive_permissions_select on public.retroactive_permissions for select to authenticated
  using (
    (select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'visualizar'))
    or (select private.has_unit_access(stake_id, unit_id, 'full'))
  );
create policy retroactive_permissions_insert on public.retroactive_permissions for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar')));
create policy retroactive_permissions_update_admin on public.retroactive_permissions for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar')));
create policy retroactive_permissions_update_consume on public.retroactive_permissions for update to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    and status = 'active'
    and expires_at > now()
  )
  with check (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    and status = 'used'
    and used_by = (select auth.uid())
    and used_at is not null
  );
create policy retroactive_permissions_delete on public.retroactive_permissions for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'frequencia_retroativa', 'alterar')));

-- user_profiles (impede auto-escalacao de papel/escopo)
create policy user_profiles_select on public.user_profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'visualizar'))
  );
create policy user_profiles_insert on public.user_profiles for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_profiles_update on public.user_profiles for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_profiles_delete on public.user_profiles for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));

-- user_unit_delegations
create policy user_unit_delegations_select on public.user_unit_delegations for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'visualizar'))
  );
create policy user_unit_delegations_insert on public.user_unit_delegations for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_unit_delegations_update on public.user_unit_delegations for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_unit_delegations_delete on public.user_unit_delegations for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));

-- user_invites
create policy user_invites_select on public.user_invites for select to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'visualizar')));
create policy user_invites_insert on public.user_invites for insert to authenticated
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_invites_update on public.user_invites for update to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')))
  with check ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));
create policy user_invites_delete on public.user_invites for delete to authenticated
  using ((select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar')));

-- Tabelas mapeadas diretamente para cards de conselho / gestao
do $$
declare
  v_item record;
begin
  for v_item in
    select * from (values
      ('stake_council_schedules', 'conselho', 'reuniao_sumo'),
      ('stake_council_meetings', 'conselho', 'reuniao_sumo'),
      ('stake_organizations', 'conselho', 'lideranca'),
      ('stake_callings', 'conselho', 'lideranca'),
      ('stake_sumo_profiles', 'conselho', 'lideranca'),
      ('stake_assignments', 'conselho', 'guia'),
      ('stake_speaking_programs', 'conselho', 'escalas'),
      ('stake_speaking_assignments', 'conselho', 'escalas'),
      ('stake_conferences', 'conselho', 'conferencias'),
      ('stake_conference_sessions', 'conselho', 'conferencias'),
      ('conference_assignments', 'conselho', 'conferencias'),
      ('conference_attendances', 'conselho', 'conferencias'),
      ('conference_confirmation_forms', 'conselho', 'conferencias'),
      ('conference_confirmation_responses', 'conselho', 'conferencias'),
      ('unit_conferences', 'conselho', 'conferencias_unidades'),
      ('unit_reorganizations', 'gestao', 'unidades_estaca'),
      ('stake_indicator_settings', 'gestao', 'base_dados_backup')
    ) as t(tbl, mod_name, card_id)
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.has_card_access(stake_id, %L, %L, ''visualizar'')));',
      v_item.tbl || '_select', v_item.tbl, v_item.mod_name, v_item.card_id
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.has_card_access(stake_id, %L, %L, ''alterar'')));',
      v_item.tbl || '_insert', v_item.tbl, v_item.mod_name, v_item.card_id
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.has_card_access(stake_id, %L, %L, ''alterar''))) with check ((select private.has_card_access(stake_id, %L, %L, ''alterar'')));',
      v_item.tbl || '_update', v_item.tbl, v_item.mod_name, v_item.card_id, v_item.mod_name, v_item.card_id
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.has_card_access(stake_id, %L, %L, ''alterar'')));',
      v_item.tbl || '_delete', v_item.tbl, v_item.mod_name, v_item.card_id
    );
  end loop;
end;
$$;

-- stake_guide_overrides (depende de guide_type)
create policy stake_guide_overrides_select on public.stake_guide_overrides for select to authenticated
  using (
    (guide_type = 'sumo' and (select private.has_card_access(stake_id, 'conselho', 'guia', 'visualizar')))
    or (guide_type = 'missionary' and (select private.has_card_access(stake_id, 'conselho', 'coordenacao_missionaria', 'visualizar')))
    or (guide_type = 'stewardships' and (select private.has_card_access(stake_id, 'conselho', 'mordomias', 'visualizar')))
  );
create policy stake_guide_overrides_insert on public.stake_guide_overrides for insert to authenticated
  with check (
    (guide_type = 'sumo' and (select private.has_card_access(stake_id, 'conselho', 'guia', 'alterar')))
    or (guide_type = 'missionary' and (select private.has_card_access(stake_id, 'conselho', 'coordenacao_missionaria', 'alterar')))
    or (guide_type = 'stewardships' and (select private.has_card_access(stake_id, 'conselho', 'mordomias', 'alterar')))
  );
create policy stake_guide_overrides_update on public.stake_guide_overrides for update to authenticated
  using (
    (guide_type = 'sumo' and (select private.has_card_access(stake_id, 'conselho', 'guia', 'alterar')))
    or (guide_type = 'missionary' and (select private.has_card_access(stake_id, 'conselho', 'coordenacao_missionaria', 'alterar')))
    or (guide_type = 'stewardships' and (select private.has_card_access(stake_id, 'conselho', 'mordomias', 'alterar')))
  )
  with check (
    (guide_type = 'sumo' and (select private.has_card_access(stake_id, 'conselho', 'guia', 'alterar')))
    or (guide_type = 'missionary' and (select private.has_card_access(stake_id, 'conselho', 'coordenacao_missionaria', 'alterar')))
    or (guide_type = 'stewardships' and (select private.has_card_access(stake_id, 'conselho', 'mordomias', 'alterar')))
  );
create policy stake_guide_overrides_delete on public.stake_guide_overrides for delete to authenticated
  using (
    (guide_type = 'sumo' and (select private.has_card_access(stake_id, 'conselho', 'guia', 'alterar')))
    or (guide_type = 'missionary' and (select private.has_card_access(stake_id, 'conselho', 'coordenacao_missionaria', 'alterar')))
    or (guide_type = 'stewardships' and (select private.has_card_access(stake_id, 'conselho', 'mordomias', 'alterar')))
  );

-- missionary_coordination_* (acesso pela unidade com missionary_coordination OU card conselho/coordenacao_missionaria)
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'missionary_coordination_status',
    'missionary_coordination_meetings',
    'missionary_coordination_actions'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''missionary_coordination'')) or (select private.has_card_access(stake_id, ''conselho'', ''coordenacao_missionaria'', ''visualizar'')));',
      v_tbl || '_select', v_tbl
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.has_unit_access(stake_id, unit_id, ''missionary_coordination'')) or (select private.has_card_access(stake_id, ''conselho'', ''coordenacao_missionaria'', ''alterar'')));',
      v_tbl || '_insert', v_tbl
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''missionary_coordination'')) or (select private.has_card_access(stake_id, ''conselho'', ''coordenacao_missionaria'', ''alterar''))) with check ((select private.has_unit_access(stake_id, unit_id, ''missionary_coordination'')) or (select private.has_card_access(stake_id, ''conselho'', ''coordenacao_missionaria'', ''alterar'')));',
      v_tbl || '_update', v_tbl
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.has_unit_access(stake_id, unit_id, ''missionary_coordination'')) or (select private.has_card_access(stake_id, ''conselho'', ''coordenacao_missionaria'', ''alterar'')));',
      v_tbl || '_delete', v_tbl
    );
  end loop;
end;
$$;

-- notification_preferences / push_subscriptions (estritamente vinculadas ao proprio auth.uid())
create policy notification_preferences_select on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy notification_preferences_insert on public.notification_preferences for insert to authenticated
  with check (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy notification_preferences_update on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()))
  with check (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy notification_preferences_delete on public.notification_preferences for delete to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));

create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()))
  with check (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()) and stake_id = (select private.current_profile_stake_id()));

-- audit_logs (append-only: somente leitura por admin geral da estaca e insert pelo proprio ator)
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select private.is_stake_general_admin(stake_id)));
create policy audit_logs_insert on public.audit_logs for insert to authenticated
  with check (
    actor_user_id = (select auth.uid())
    and stake_id = (select private.current_profile_stake_id())
  );

-- rate_limit_buckets e idempotency_keys: ZERO politicas para authenticated/anon (apenas service_role)

-- ---------------------------------------------------------------------------
-- 6. Storage privado `conference-assets` (DEC-03 = A)
--    Upsert requer SELECT + INSERT + UPDATE; DELETE separado.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'conference-assets',
      'conference-assets',
      false,
      1572864,
      array['image/jpeg', 'image/png', 'image/webp']
    )
    on conflict (id) do update set
      public = false,
      file_size_limit = 1572864,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

    alter table storage.objects enable row level security;

    revoke all on table storage.objects from public, anon;
    grant select, insert, update, delete on table storage.objects to authenticated;

    drop policy if exists conference_assets_select on storage.objects;
    drop policy if exists conference_assets_insert on storage.objects;
    drop policy if exists conference_assets_update on storage.objects;
    drop policy if exists conference_assets_delete on storage.objects;

    create policy conference_assets_select on storage.objects for select to authenticated
      using (
        bucket_id = 'conference-assets'
        and (select private.has_card_access(private.try_parse_uuid((storage.foldername(name))[1]), 'conselho', 'conferencias', 'visualizar'))
      );

    create policy conference_assets_insert on storage.objects for insert to authenticated
      with check (
        bucket_id = 'conference-assets'
        and (select private.has_card_access(private.try_parse_uuid((storage.foldername(name))[1]), 'conselho', 'conferencias', 'alterar'))
      );

    create policy conference_assets_update on storage.objects for update to authenticated
      using (
        bucket_id = 'conference-assets'
        and (select private.has_card_access(private.try_parse_uuid((storage.foldername(name))[1]), 'conselho', 'conferencias', 'alterar'))
      )
      with check (
        bucket_id = 'conference-assets'
        and (select private.has_card_access(private.try_parse_uuid((storage.foldername(name))[1]), 'conselho', 'conferencias', 'alterar'))
      );

    create policy conference_assets_delete on storage.objects for delete to authenticated
      using (
        bucket_id = 'conference-assets'
        and (select private.has_card_access(private.try_parse_uuid((storage.foldername(name))[1]), 'conselho', 'conferencias', 'alterar'))
      );
  end if;
end;
$$;

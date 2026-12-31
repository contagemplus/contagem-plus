-- 04.04 — Escopo de unidades e Coordenacao Missionaria para Sumo Conselheiros
-- Migration aditiva e idempotente (nao remove nem enfraquece politicas existentes).
-- Mantem menor privilegio estrito:
--   - highCouncilUnitScope = 'all_units': libera acesso 'full' em todas as unidades da estaca.
--   - highCouncilMissionaryScope = 'all_units':
--       * Leitura ('SELECT') de units, unit_profiles, unit_groups, members, unit_callings (scope='unit'),
--         unit_families, unit_family_members, attendance_sessions e attendance_records para
--         suportar integralmente a Coordenacao Missionaria Guiada em todas as alas/ramos.
--       * Operacao completa em missionary_coordination_*.
--       * Atualizacao ('UPDATE') em public.members restrita EXCLUSIVAMENTE aos campos de progresso
--         missionario (covenant_progress, friend_info, has_aaronic_priesthood, aaronic_priesthood_date)
--         garantida por trigger BEFORE UPDATE (42501 caso qualquer outra coluna mude).
--       * Mantem BLOQUEADAS em outras unidades: sacramental_minutes, attendance_adjustments,
--         welcome_member_templates, member_unit_history e qualquer INSERT/UPDATE/DELETE em
--         unit_callings, unit_families, unit_family_members, attendance_sessions, attendance_records,
--         bem como INSERT/DELETE em public.members.
--   - Consolida cada policy em uma unica regra por comando (sem warnings multiple_permissive_policies).

create or replace function private.has_high_council_missionary_all_units(
  target_stake_id uuid,
  p_required_level text default 'visualizar'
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
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.stake_id = target_stake_id
      and p.role = 'estaca'
      and p.access_mode = 'restrito'
      and (p.permissions_override ->> 'highCouncilMissionaryScope') = 'all_units'
  )
  and private.has_card_access(target_stake_id, 'conselho', 'coordenacao_missionaria', p_required_level);
$$;

revoke all on function private.has_high_council_missionary_all_units(uuid, text) from public, anon;
grant execute on function private.has_high_council_missionary_all_units(uuid, text) to authenticated, service_role;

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
        -- Presidencia / Secretario da Estaca (acesso geral)
        (p.role = 'estaca' and p.access_mode = 'geral')
        -- Sumo Conselheiro (DEC-01 = A): unidades delegadas OU liberacao explicita para todas as unidades
        or (
          p.role = 'estaca'
          and p.access_mode = 'restrito'
          and p.unit_full_access = true
          and (
            (p.permissions_override ->> 'highCouncilUnitScope') = 'all_units'
            or exists (
              select 1
              from public.user_unit_delegations d
              where d.user_id = p.id
                and d.unit_id = target_unit_id
                and d.stake_id = target_stake_id
            )
          )
        )
        -- Sumo Conselheiro com Coordenacao Missionaria liberada para todas as alas
        -- (nao concede acesso 'full' a atas, ajustes ou escrita geral de outras unidades)
        or (
          p_required_scope = 'missionary_coordination'
          and private.has_high_council_missionary_all_units(target_stake_id, 'visualizar')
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

revoke all on function private.has_unit_access(uuid, uuid, text) from public, anon;
grant execute on function private.has_unit_access(uuid, uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Leitura (SELECT-only) necessaria para a Coordenacao Missionaria Guiada
-- em todas as alas/ramos quando highCouncilMissionaryScope = 'all_units'.
-- ---------------------------------------------------------------------------

drop policy if exists unit_callings_select on public.unit_callings;
create policy unit_callings_select on public.unit_callings for select to authenticated
  using (
    (
      scope = 'unit'
      and (
        (select private.has_unit_access(stake_id, unit_id, 'full'))
        or (select private.has_high_council_missionary_all_units(stake_id, 'visualizar'))
      )
    )
    or (
      scope = 'stake'
      and (select private.has_card_access(stake_id, 'conselho', 'lideranca', 'visualizar'))
    )
  );

drop policy if exists unit_families_select on public.unit_families;
create policy unit_families_select on public.unit_families for select to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'visualizar'))
  );

drop policy if exists unit_family_members_select on public.unit_family_members;
create policy unit_family_members_select on public.unit_family_members for select to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'visualizar'))
  );

drop policy if exists attendance_sessions_select on public.attendance_sessions;
create policy attendance_sessions_select on public.attendance_sessions for select to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'visualizar'))
  );

drop policy if exists attendance_records_select on public.attendance_records;
create policy attendance_records_select on public.attendance_records for select to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'visualizar'))
  );

-- ---------------------------------------------------------------------------
-- Atualizacao cirurgica de progresso missionario em public.members
-- (permite alterar EXCLUSIVAMENTE covenant_progress, friend_info,
--  has_aaronic_priesthood e aaronic_priesthood_date fora das unidades delegadas).
-- ---------------------------------------------------------------------------

create or replace function private.enforce_missionary_member_update_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_unit_access(old.stake_id, old.unit_id, 'full') then
    if new.id is distinct from old.id
       or new.stake_id is distinct from old.stake_id
       or new.unit_id is distinct from old.unit_id
       or new.assigned_group_id is distinct from old.assigned_group_id
       or new.legacy_id is distinct from old.legacy_id
       or new.full_name is distinct from old.full_name
       or new.gender is distinct from old.gender
       or new.birth_date is distinct from old.birth_date
       or new.birth_day is distinct from old.birth_day
       or new.birth_month is distinct from old.birth_month
       or new.birth_year is distinct from old.birth_year
       or new.age_range is distinct from old.age_range
       or new.address is distinct from old.address
       or new.adult_organization_manual is distinct from old.adult_organization_manual
       or new.attendance_group is distinct from old.attendance_group
       or new.phone is distinct from old.phone
       or new.contact_availability is distinct from old.contact_availability
       or new.participates_in_attendance is distinct from old.participates_in_attendance
       or new.is_friend_of_church is distinct from old.is_friend_of_church
       or new.baptism_date is distinct from old.baptism_date
       or new.member_status is distinct from old.member_status
       or new.ministration_notes is distinct from old.ministration_notes
       or new.archived_at is distinct from old.archived_at
       or new.created_at is distinct from old.created_at then
      raise exception 'Somente campos de acompanhamento missionario podem ser alterados nesta unidade'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_missionary_member_update_fields() from public, anon;
grant execute on function private.enforce_missionary_member_update_fields() to authenticated, service_role;

drop trigger if exists trg_members_guard_missionary_update on public.members;
create trigger trg_members_guard_missionary_update
  before update on public.members
  for each row execute function private.enforce_missionary_member_update_fields();

drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated
  using (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'alterar'))
  )
  with check (
    (select private.has_unit_access(stake_id, unit_id, 'full'))
    or (select private.has_high_council_missionary_all_units(stake_id, 'alterar'))
  );

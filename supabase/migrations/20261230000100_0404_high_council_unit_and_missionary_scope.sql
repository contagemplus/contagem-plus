-- 04.04 — Escopo de unidades e Coordenacao Missionaria para Sumo Conselheiros
-- Migration aditiva e idempotente (nao remove nem enfraquece politicas existentes).
-- Mantem menor privilegio:
--   - highCouncilUnitScope = 'all_units': libera acesso 'full' em todas as unidades da estaca.
--   - highCouncilMissionaryScope = 'all_units': libera APENAS escopo 'missionary_coordination'
--     (leitura minima de units/unit_profiles/unit_groups/members e operacao de
--     missionary_coordination_*), bloqueando attendance_sessions, attendance_records,
--     sacramental_minutes e unit_families de unidades nao delegadas.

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
        -- (nao concede acesso 'full' a frequencia, atas ou familias de outras unidades)
        or (
          p.role = 'estaca'
          and p.access_mode = 'restrito'
          and p_required_scope = 'missionary_coordination'
          and (p.permissions_override ->> 'highCouncilMissionaryScope') = 'all_units'
          and private.has_card_access(target_stake_id, 'conselho', 'coordenacao_missionaria', 'visualizar')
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

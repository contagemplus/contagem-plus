-- Contagem+ — Etapa 02.03: Esquema principal (PostgreSQL 16/17 / Supabase)
-- Alinhado a _reversa_sdd/migration/target_data_model.md e supabase-postgres-best-practices.
-- Regras:
--   - UUID PKs via gen_random_uuid()
--   - DATE para datas de referencia; TIMESTAMPTZ para instantes de auditoria
--   - ZERO colunas de senha/hash em public.* (somente Supabase Auth em auth.users)
--   - legacy_id unico por escopo para importacao idempotente (02.05)
--   - version >= 1 para concorrência otimista (OCC)

create schema if not exists private;
-- gen_random_uuid() e nativo no PostgreSQL 13+; cria pgcrypto quando disponivel (Supabase real).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pgcrypto') then
    create extension if not exists pgcrypto;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Funcoes utilitarias de trigger (schema private, search_path vazio)
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create or replace function private.bump_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2.1 Nucleo Organizacional e Membros
-- ---------------------------------------------------------------------------

create table public.stakes (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  name text not null check (length(btrim(name)) > 0),
  status text not null default 'active' check (status in ('active', 'inactive')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  name text not null check (length(btrim(name)) > 0),
  active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index units_stake_active_idx on public.units (stake_id, active);

create table public.unit_profiles (
  unit_id uuid primary key references public.units(id) on delete cascade,
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_type text not null check (unit_type in ('ala', 'ramo', 'missao', 'grupo')),
  parent_unit_name text,
  location jsonb not null default '{}'::jsonb,
  sacrament_meeting jsonb not null default '{}'::jsonb,
  missionary_coordination jsonb not null default '{}'::jsonb,
  other_meetings jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

create index unit_profiles_stake_id_idx on public.unit_profiles (stake_id);

create table public.unit_groups (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  responsible_unit_id uuid not null references public.units(id) on delete restrict,
  legacy_id text,
  name text not null check (length(btrim(name)) > 0),
  day_of_week text,
  meeting_time text,
  location text,
  location_details text,
  online_url text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  inactivated_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (responsible_unit_id, legacy_id)
);

create index unit_groups_stake_id_idx on public.unit_groups (stake_id);
create index unit_groups_unit_status_idx on public.unit_groups (responsible_unit_id, status);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  assigned_group_id uuid references public.unit_groups(id) on delete set null,
  legacy_id text,
  full_name text not null check (length(btrim(full_name)) > 0),
  gender text not null check (gender in ('M', 'F')),
  birth_date date,
  birth_day smallint check (birth_day is null or birth_day between 1 and 31),
  birth_month smallint check (birth_month is null or birth_month between 1 and 12),
  birth_year smallint check (birth_year is null or birth_year between 1900 and 2200),
  age_range text,
  address jsonb not null default '{}'::jsonb,
  adult_organization_manual text,
  attendance_group text,
  phone text,
  contact_availability text,
  participates_in_attendance boolean not null default true,
  is_friend_of_church boolean not null default false,
  baptism_date date,
  member_status text not null default 'membro' check (member_status in ('amigo_da_igreja', 'novo_membro', 'membro')),
  friend_info jsonb,
  ministration_notes text,
  has_aaronic_priesthood boolean not null default false,
  aaronic_priesthood_date date,
  covenant_progress jsonb,
  archived_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index members_unit_active_attendance_idx
  on public.members (unit_id, participates_in_attendance)
  where archived_at is null;
create index members_unit_group_idx on public.members (unit_id, assigned_group_id);
create index members_stake_unit_idx on public.members (stake_id, unit_id);

create table public.member_unit_history (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  notes text,
  created_at timestamptz not null default now()
);

create index member_unit_history_stake_idx on public.member_unit_history (stake_id);
create index member_unit_history_member_date_idx on public.member_unit_history (member_id, start_date desc);
create index member_unit_history_unit_dates_idx on public.member_unit_history (unit_id, start_date, end_date);

create table public.unit_families (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  leader_member_id uuid references public.members(id) on delete set null,
  legacy_id text,
  name text not null check (length(btrim(name)) > 0),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create index unit_families_stake_idx on public.unit_families (stake_id);
create index unit_families_unit_idx on public.unit_families (unit_id);
create index unit_families_leader_idx on public.unit_families (leader_member_id);

create table public.unit_family_members (
  family_id uuid not null references public.unit_families(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete restrict,
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  role text not null check (role in ('pai', 'mae', 'filho', 'outro')),
  added_at timestamptz not null default now(),
  primary key (family_id, member_id)
);

create index unit_family_members_member_idx on public.unit_family_members (member_id);
create index unit_family_members_unit_idx on public.unit_family_members (unit_id);
create index unit_family_members_stake_idx on public.unit_family_members (stake_id);

create table public.unit_callings (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid references public.units(id) on delete restrict,
  member_id uuid references public.members(id) on delete set null,
  legacy_id text,
  scope text not null check (scope in ('unit', 'stake')),
  organization text not null,
  subtopic text,
  title text not null,
  member_name text,
  member_unit_id uuid references public.units(id) on delete set null,
  member_unit_name text,
  date_assigned date,
  display_order integer not null default 0,
  is_custom boolean not null default false,
  same_as_bispo boolean not null default false,
  designation text,
  archived_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'unit' and unit_id is not null) or (scope = 'stake' and unit_id is null)),
  unique (stake_id, legacy_id)
);

create index unit_callings_stake_scope_unit_idx on public.unit_callings (stake_id, scope, unit_id);
create index unit_callings_member_idx on public.unit_callings (member_id);
create index unit_callings_member_unit_idx on public.unit_callings (member_unit_id);

-- ---------------------------------------------------------------------------
-- 2.2 Frequencia, Atas Sacramentais e Permissoes Retroativas
-- ---------------------------------------------------------------------------

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  group_id uuid references public.unit_groups(id) on delete restrict,
  legacy_id text,
  session_date date not null,
  visitors_count integer not null default 0 check (visitors_count >= 0),
  identified_visitor_ids uuid[] not null default '{}',
  numeric_count integer check (numeric_count is null or numeric_count >= 0),
  online_count integer check (online_count is null or online_count >= 0),
  no_sacrament boolean not null default false,
  is_stake_conference boolean not null default false,
  status text not null default 'completed' check (status in ('completed', 'no_meeting', 'not_recorded')),
  justification_reason text,
  notes text,
  call_list_count_at_meeting integer check (call_list_count_at_meeting is null or call_list_count_at_meeting >= 0),
  roster_snapshot uuid[] not null default '{}',
  idempotency_key uuid unique,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create unique index attendance_sessions_unit_date_group_uidx
  on public.attendance_sessions (
    unit_id,
    session_date,
    coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index attendance_sessions_unit_date_idx on public.attendance_sessions (unit_id, session_date desc);
create index attendance_sessions_stake_date_idx on public.attendance_sessions (stake_id, session_date desc);
create index attendance_sessions_group_idx on public.attendance_sessions (group_id);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete restrict,
  legacy_id text,
  present boolean not null,
  member_name_snapshot text not null,
  member_gender_snapshot text check (member_gender_snapshot is null or member_gender_snapshot in ('M', 'F')),
  member_birth_year_snapshot smallint,
  member_birth_month_snapshot smallint check (member_birth_month_snapshot is null or member_birth_month_snapshot between 1 and 12),
  member_adult_organization_snapshot text,
  attendance_group_snapshot text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, member_id)
);

create index attendance_records_member_session_idx on public.attendance_records (member_id, session_id);
create index attendance_records_unit_session_idx on public.attendance_records (unit_id, session_id);
create index attendance_records_stake_idx on public.attendance_records (stake_id);

create table public.attendance_adjustments (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  session_id uuid references public.attendance_sessions(id) on delete set null,
  legacy_id text,
  payload jsonb not null,
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index attendance_adjustments_unit_created_idx on public.attendance_adjustments (unit_id, created_at desc);
create index attendance_adjustments_stake_idx on public.attendance_adjustments (stake_id);
create index attendance_adjustments_session_idx on public.attendance_adjustments (session_id);

create table public.retroactive_permissions (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  legacy_id text,
  token_hash text not null unique check (length(token_hash) >= 32),
  target_sunday date not null,
  reason text,
  status text not null default 'active' check (status in ('active', 'used', 'expired', 'revoked')),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index retroactive_permissions_unit_sunday_status_idx
  on public.retroactive_permissions (unit_id, target_sunday, status);
create index retroactive_permissions_stake_idx on public.retroactive_permissions (stake_id);

create table public.sacramental_minutes (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  group_id uuid references public.unit_groups(id) on delete restrict,
  legacy_id text,
  meeting_date date not null,
  content jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create index sacramental_minutes_unit_date_idx on public.sacramental_minutes (unit_id, meeting_date desc);
create index sacramental_minutes_stake_idx on public.sacramental_minutes (stake_id);
create index sacramental_minutes_group_idx on public.sacramental_minutes (group_id);

create table public.welcome_member_templates (
  unit_id uuid primary key references public.units(id) on delete cascade,
  stake_id uuid not null references public.stakes(id) on delete restrict,
  templates jsonb not null default '[]'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

create index welcome_member_templates_stake_idx on public.welcome_member_templates (stake_id);

-- ---------------------------------------------------------------------------
-- 2.3 Contas, Delegacoes e Acesso (Integrado ao Supabase Auth — DEC-02)
-- ---------------------------------------------------------------------------

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid references public.units(id) on delete restrict,
  member_id uuid references public.members(id) on delete set null,
  legacy_account_id text unique,
  username text not null check (length(btrim(username)) >= 3),
  email text not null check (position('@' in email) > 1 and length(btrim(email)) >= 5),
  role text not null check (role in ('estaca', 'unidade')),
  calling_title text,
  access_mode text not null default 'restrito' check (access_mode in ('geral', 'restrito')),
  unit_access_scope text check (unit_access_scope is null or unit_access_scope in ('full', 'missionary_coordination')),
  unit_full_access boolean not null default false,
  permissions_override jsonb,
  status text not null default 'pending' check (status in ('pending', 'active', 'inactive')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, username),
  check (
    (role = 'unidade' and unit_id is not null and unit_access_scope is not null and access_mode = 'restrito' and permissions_override is null)
    or (role = 'estaca')
  )
);

create index user_profiles_stake_role_status_idx on public.user_profiles (stake_id, role, status);
create index user_profiles_unit_idx on public.user_profiles (unit_id);
create index user_profiles_member_idx on public.user_profiles (member_id);

create table public.user_unit_delegations (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete cascade,
  stake_id uuid not null references public.stakes(id) on delete restrict,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, unit_id)
);

create index user_unit_delegations_unit_idx on public.user_unit_delegations (unit_id);
create index user_unit_delegations_stake_user_idx on public.user_unit_delegations (stake_id, user_id);

create table public.user_invites (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  profile_id uuid not null references public.user_profiles(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  token_hash text not null unique check (length(token_hash) >= 32),
  expires_at timestamptz not null,
  status text not null default 'Pendente' check (status in ('Pendente', 'Utilizado', 'Expirado', 'Cancelado')),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index user_invites_profile_status_idx on public.user_invites (profile_id, status);
create index user_invites_stake_idx on public.user_invites (stake_id);

-- ---------------------------------------------------------------------------
-- 2.4 Estaca, Conselho, Escalas e Guias
-- ---------------------------------------------------------------------------

create table public.stake_organizations (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  name text not null,
  org_type text not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index stake_organizations_stake_idx on public.stake_organizations (stake_id);

create table public.stake_callings (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  organization_id uuid references public.stake_organizations(id) on delete set null,
  member_id uuid references public.members(id) on delete set null,
  title text not null,
  status text not null default 'active' check (status in ('active', 'released')),
  sustained_at date,
  released_at date check (released_at is null or sustained_at is null or released_at >= sustained_at),
  notes text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stake_callings_stake_idx on public.stake_callings (stake_id);
create index stake_callings_org_idx on public.stake_callings (organization_id);
create index stake_callings_member_idx on public.stake_callings (member_id);

create table public.stake_sumo_profiles (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  member_id uuid references public.members(id) on delete set null,
  unit_id uuid references public.units(id) on delete set null,
  responsibilities jsonb not null default '[]'::jsonb,
  is_auditor boolean not null default false,
  report_sunday smallint check (report_sunday is null or report_sunday between 1 and 5),
  support_date date,
  quorum_type text,
  stake_leader_id text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stake_sumo_profiles_stake_idx on public.stake_sumo_profiles (stake_id);
create index stake_sumo_profiles_unit_idx on public.stake_sumo_profiles (unit_id);
create index stake_sumo_profiles_member_idx on public.stake_sumo_profiles (member_id);

create table public.stake_assignments (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  member_id uuid references public.members(id) on delete set null,
  title text not null,
  responsibility_type text,
  related_unit_ids uuid[] not null default '{}',
  related_organization_id uuid references public.stake_organizations(id) on delete set null,
  start_date date,
  end_date date check (end_date is null or start_date is null or end_date >= start_date),
  status text not null default 'active' check (status in ('active', 'inactive')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stake_assignments_stake_idx on public.stake_assignments (stake_id);
create index stake_assignments_member_idx on public.stake_assignments (member_id);
create index stake_assignments_org_idx on public.stake_assignments (related_organization_id);

create table public.stake_council_schedules (
  stake_id uuid primary key references public.stakes(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  default_online_url text,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

create table public.stake_council_meetings (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  meeting_date date not null,
  meeting_time text,
  location text,
  online_url text,
  meeting_format text check (meeting_format is null or meeting_format in ('presencial', 'online', 'hibrida')),
  status text not null default 'agendada' check (status in ('agendada', 'realizada', 'cancelada')),
  attendee_member_ids uuid[] not null default '{}',
  minute_topics jsonb not null default '[]'::jsonb,
  callings_sustained jsonb not null default '[]'::jsonb,
  callings_released jsonb not null default '[]'::jsonb,
  presided_by text,
  conducted_by text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index stake_council_meetings_stake_date_idx on public.stake_council_meetings (stake_id, meeting_date desc);

create table public.stake_speaking_programs (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  program_date date not null,
  program_year smallint not null check (program_year between 2000 and 2200),
  program_month smallint not null check (program_month between 1 and 12),
  status text not null default 'draft' check (status in ('draft', 'published', 'completed')),
  topics jsonb not null default '[]'::jsonb,
  special_type text,
  published_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index stake_speaking_programs_stake_date_idx on public.stake_speaking_programs (stake_id, program_date desc);

create table public.stake_speaking_assignments (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  program_id uuid not null references public.stake_speaking_programs(id) on delete cascade,
  responsible_unit_id uuid references public.units(id) on delete set null,
  group_id uuid references public.unit_groups(id) on delete set null,
  speaker_leader_id text,
  speaker_member_id uuid references public.members(id) on delete set null,
  speaker_name text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'replaced')),
  is_ward_conference boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stake_speaking_assignments_stake_idx on public.stake_speaking_assignments (stake_id);
create index stake_speaking_assignments_program_idx on public.stake_speaking_assignments (program_id);
create index stake_speaking_assignments_unit_idx on public.stake_speaking_assignments (responsible_unit_id);
create index stake_speaking_assignments_member_idx on public.stake_speaking_assignments (speaker_member_id);

create table public.unit_reorganizations (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  payload jsonb not null,
  executed_by uuid references auth.users(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'executed', 'rolled_back')),
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index unit_reorganizations_stake_idx on public.unit_reorganizations (stake_id);

create table public.stake_indicator_settings (
  stake_id uuid primary key references public.stakes(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

create table public.stake_guide_overrides (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete cascade,
  guide_type text not null check (guide_type in ('sumo', 'missionary', 'stewardships')),
  content jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now(),
  unique (stake_id, guide_type)
);

create index stake_guide_overrides_stake_idx on public.stake_guide_overrides (stake_id);

-- ---------------------------------------------------------------------------
-- 2.5 Coordenacao Missionaria
-- ---------------------------------------------------------------------------

create table public.missionary_coordination_status (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  month smallint not null check (month between 1 and 12),
  year smallint not null check (year between 2000 and 2200),
  week1 boolean not null default false,
  week2 boolean not null default false,
  week3 boolean not null default false,
  week4 boolean not null default false,
  week5 boolean not null default false,
  week6 boolean not null default false,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now(),
  unique (unit_id, year, month)
);

create index missionary_status_stake_idx on public.missionary_coordination_status (stake_id);

create table public.missionary_coordination_meetings (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  legacy_id text,
  meeting_date date not null,
  month smallint not null check (month between 1 and 12),
  week_number smallint not null check (week_number between 1 and 6),
  format text not null check (format in ('presencial', 'online')),
  is_draft boolean not null default false,
  participants jsonb not null default '[]'::jsonb,
  reviewed_action_updates jsonb not null default '[]'::jsonb,
  discussions jsonb not null default '[]'::jsonb,
  general_topics jsonb not null default '[]'::jsonb,
  new_action_item_ids uuid[] not null default '{}',
  summary_snapshot jsonb,
  created_by_user_id uuid references auth.users(id) on delete set null,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create index missionary_meetings_stake_unit_date_idx
  on public.missionary_coordination_meetings (stake_id, unit_id, meeting_date desc);

create table public.missionary_coordination_actions (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  meeting_id uuid references public.missionary_coordination_meetings(id) on delete set null,
  legacy_id text,
  what text not null,
  who text,
  who_id text,
  how text,
  when_text text,
  due_date date,
  who_follows_up text,
  related_person_id text,
  related_category text not null default 'geral' check (related_category in ('amigo', 'novo_membro', 'retornando', 'geral')),
  status text not null default 'pendente' check (status in ('pendente', 'em_andamento', 'concluido', 'cancelado')),
  outcome text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create index missionary_actions_stake_unit_idx on public.missionary_coordination_actions (stake_id, unit_id);
create index missionary_actions_meeting_idx on public.missionary_coordination_actions (meeting_id);

-- ---------------------------------------------------------------------------
-- 2.6 Conferencias e Formularios Publicos
-- ---------------------------------------------------------------------------

create table public.unit_conferences (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  legacy_id text,
  conference_date date not null,
  payload jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, legacy_id)
);

create index unit_conferences_stake_unit_idx on public.unit_conferences (stake_id, unit_id);

create table public.stake_conferences (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  legacy_id text,
  title text not null,
  conference_year smallint not null check (conference_year between 2000 and 2200),
  conference_month smallint not null check (conference_month between 1 and 12),
  semester smallint check (semester is null or semester in (1, 2)),
  unit_colors jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'active', 'completed', 'archived')),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index stake_conferences_stake_idx on public.stake_conferences (stake_id);

create table public.stake_conference_sessions (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  legacy_id text,
  session_type text not null,
  title text not null,
  session_date date not null,
  start_time text,
  payload jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conference_id, legacy_id)
);

create index stake_conference_sessions_stake_idx on public.stake_conference_sessions (stake_id);
create index stake_conference_sessions_conf_idx on public.stake_conference_sessions (conference_id);

create table public.conference_assignments (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conference_assignments_stake_conf_idx on public.conference_assignments (stake_id, conference_id);
create index conference_assignments_unit_idx on public.conference_assignments (unit_id);

create table public.conference_attendances (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conference_attendances_stake_conf_idx on public.conference_attendances (stake_id, conference_id);
create index conference_attendances_unit_idx on public.conference_attendances (unit_id);

create table public.conference_confirmation_forms (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  legacy_id text,
  token text not null unique check (length(token) >= 16),
  title text not null,
  status text not null default 'open' check (status in ('open', 'closed', 'expired')),
  public_config jsonb not null default '{}'::jsonb,
  sessions_snapshot jsonb not null default '[]'::jsonb,
  unit_directory_snapshot jsonb not null default '[]'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stake_id, legacy_id)
);

create index conference_forms_stake_conf_idx on public.conference_confirmation_forms (stake_id, conference_id);

create table public.conference_confirmation_responses (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  form_id uuid not null references public.conference_confirmation_forms(id) on delete cascade,
  conference_id uuid not null references public.stake_conferences(id) on delete cascade,
  matched_member_id uuid references public.members(id) on delete set null,
  member_name text not null check (length(btrim(member_name)) > 0),
  unit_name text not null,
  organization text,
  birth_date date,
  selected_session_ids text[] not null default '{}',
  answers jsonb not null default '{}'::jsonb,
  idempotency_key uuid unique,
  submitted_at timestamptz not null default now()
);

create index conference_responses_stake_form_idx on public.conference_confirmation_responses (stake_id, form_id);
create index conference_responses_conf_idx on public.conference_confirmation_responses (conference_id);
create index conference_responses_member_idx on public.conference_confirmation_responses (matched_member_id);

-- ---------------------------------------------------------------------------
-- 2.7 Notificacoes, Auditoria e Infraestrutura
-- ---------------------------------------------------------------------------

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  scope text not null check (scope in ('estaca', 'unidade')),
  unit_id uuid references public.units(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, scope)
);

create index notification_preferences_stake_idx on public.notification_preferences (stake_id);
create index notification_preferences_unit_idx on public.notification_preferences (unit_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid references public.units(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('estaca', 'unidade')),
  endpoint text not null unique check (length(endpoint) between 12 and 1024),
  expiration_time bigint,
  p256dh text not null check (length(p256dh) between 1 and 256),
  auth_key text not null check (length(auth_key) between 1 and 128),
  user_agent text check (user_agent is null or length(user_agent) <= 256),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_stake_idx on public.push_subscriptions (stake_id);
create index push_subscriptions_unit_idx on public.push_subscriptions (unit_id);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes(id) on delete restrict,
  unit_id uuid references public.units(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(btrim(action)) > 0),
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_stake_created_idx on public.audit_logs (stake_id, created_at desc);
create index audit_logs_unit_idx on public.audit_logs (unit_id);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id);

create table public.rate_limit_buckets (
  bucket_key text primary key,
  count integer not null default 0 check (count >= 0),
  window_reset_at timestamptz not null
);

create table public.idempotency_keys (
  key uuid primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  operation text not null,
  response_status integer not null,
  created_at timestamptz not null default now()
);

create index idempotency_keys_created_idx on public.idempotency_keys (created_at);

-- ---------------------------------------------------------------------------
-- Triggers automaticos updated_at
-- ---------------------------------------------------------------------------

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'stakes',
    'units',
    'unit_profiles',
    'unit_groups',
    'members',
    'unit_families',
    'unit_callings',
    'attendance_sessions',
    'attendance_records',
    'retroactive_permissions',
    'sacramental_minutes',
    'welcome_member_templates',
    'user_profiles',
    'stake_organizations',
    'stake_callings',
    'stake_sumo_profiles',
    'stake_assignments',
    'stake_council_schedules',
    'stake_council_meetings',
    'stake_speaking_programs',
    'stake_speaking_assignments',
    'stake_indicator_settings',
    'stake_guide_overrides',
    'missionary_coordination_status',
    'missionary_coordination_meetings',
    'missionary_coordination_actions',
    'unit_conferences',
    'stake_conferences',
    'stake_conference_sessions',
    'conference_assignments',
    'conference_attendances',
    'conference_confirmation_forms',
    'notification_preferences',
    'push_subscriptions'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at();',
      'trg_' || v_table || '_updated_at',
      v_table
    );
  end loop;
end;
$$;

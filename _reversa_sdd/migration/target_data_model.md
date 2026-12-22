---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: target_data_model
producedBy: designer
---

# Modelo de Dados Alvo (Supabase / PostgreSQL 16+) — Contagem+

> Projetado segundo `supabase-postgres-best-practices` (tipos estritos, FKs indexadas, OCC, RLS-friendly e importação idempotente por `legacy_id`).
> Não contém dados reais nem executa SQL nesta etapa.

## 1. Convenções Globais de Esquema

- **Chaves primárias:** `id uuid primary key default gen_random_uuid()`.
- **Rastreabilidade de migração:** `legacy_id text` com índice `unique` por escopo (ex.: `unique (stake_id, legacy_id)` ou `unique (unit_id, legacy_id)`), permitindo **importação idempotente** (`ON CONFLICT`) e reversão/reconciliação limpa.
- **Escopo multi-tenant:** `stake_id uuid not null references public.stakes(id)` (e `unit_id uuid references public.units(id)` quando aplicável), sempre indexados para acelerar políticas RLS.
- **Concorrência otimista (OCC):** `version integer not null default 1 check (version >= 1)`.
- **Timestamps:** `created_at timestamptz not null default now()` e `updated_at timestamptz not null default now()` (atualizado via trigger padrão `set_updated_at()`).
- **Exclusão segura:** preferir `status` / `archived_at timestamptz` em `members`, `units`, `unit_groups` e `user_profiles`, preservando histórico de `attendance_records` e snapshots (decisão `questions.md#pergunta-7`).
- **Idempotência de mutações offline:** tabelas de mutação offline aceitam `idempotency_key uuid unique` (ou tabela dedicada `idempotency_keys`).
- **Tipos:** `text` + `CHECK` (ou enums pequenos), `date` para datas de reunião/nascimento, `jsonb` apenas para estruturas variáveis de snapshot/formulário/override (nunca para substituir FKs do núcleo).

---

## 2. Tabelas por Domínio

### 2.1 Núcleo Organizacional e Membros

| Tabela | PK / FKs principais | Colunas-chave e restrições | Índices obrigatórios |
| --- | --- | --- | --- |
| `stakes` | `id uuid PK` | `legacy_id unique`, `name text not null`, `status check ('active','inactive')`, `version`, `timestamps` | `unique (legacy_id)` |
| `units` | `id PK`, `stake_id FK → stakes` | `legacy_id`, `name`, `active boolean not null`, `version`, `timestamps` | `unique (stake_id, legacy_id)`, `(stake_id, active)` |
| `unit_profiles` | `unit_id PK/FK → units`, `stake_id FK → stakes` | `unit_type check ('ala','ramo','missao','grupo')`, `parent_unit_name`, `location jsonb`, `sacrament_meeting jsonb`, `missionary_coordination jsonb`, `other_meetings jsonb`, `social_links jsonb`, `version`, `updated_at` | `(stake_id)` *(Obs.: `leadership` passa a ser derivado de `unit_callings` — `questions.md#pergunta-7`)* |
| `unit_groups` | `id PK`, `stake_id FK`, `responsible_unit_id FK → units` | `legacy_id`, `name`, `day_of_week`, `time`, `location`, `location_details`, `online_url`, `status check ('active','inactive')`, `inactivated_at`, `version`, `timestamps` | `unique (responsible_unit_id, legacy_id)`, `(responsible_unit_id, status)` |
| `members` | `id PK`, `stake_id FK`, `unit_id FK → units`, `assigned_group_id FK → unit_groups null` | `legacy_id`, `full_name`, `gender check ('M','F')`, `birth_date date null`, `birth_day smallint`, `birth_month smallint`, `birth_year smallint`, `age_range`, `address jsonb`, `adult_organization_manual`, `attendance_group`, `phone`, `contact_availability`, `participates_in_attendance boolean`, `is_friend_of_church boolean`, `baptism_date date null`, `member_status check ('amigo_da_igreja','novo_membro','membro')`, `friend_info jsonb`, `ministration_notes text`, `has_aaronic_priesthood boolean`, `aaronic_priesthood_date date null`, `covenant_progress jsonb`, `archived_at timestamptz null`, `version`, `timestamps` | `unique (stake_id, legacy_id)`, `(unit_id, participates_in_attendance) where archived_at is null`, `(unit_id, assigned_group_id)`, `(stake_id, unit_id)` |
| `member_unit_history` | `id PK`, `stake_id FK`, `member_id FK → members`, `unit_id FK → units` | `start_date date not null`, `end_date date null`, `notes text`, `created_at` | `(member_id, start_date desc)`, `(unit_id, start_date, end_date)` |
| `unit_families` | `id PK`, `stake_id FK`, `unit_id FK → units`, `leader_member_id FK → members null` | `legacy_id`, `name`, `version`, `timestamps` | `unique (unit_id, legacy_id)`, `(unit_id)` |
| `unit_family_members` | `(family_id, member_id) PK`, `stake_id FK`, `unit_id FK` | `role check ('pai','mae','filho','outro')`, `added_at timestamptz` | `(member_id)`, `(unit_id)` |
| `unit_callings` | `id PK`, `stake_id FK`, `unit_id FK → units null`, `member_id FK → members null` | `legacy_id`, `scope check ('unit','stake')`, `organization`, `subtopic`, `title`, `member_name`, `member_unit_id FK null`, `member_unit_name`, `date_assigned date`, `display_order int`, `is_custom boolean`, `same_as_bispo boolean`, `designation text`, `archived_at`, `version`, `timestamps` | `(stake_id, scope, unit_id)`, `(member_id)` |

### 2.2 Frequência, Atas Sacramentais e Permissões Retroativas

| Tabela | PK / FKs principais | Colunas-chave e restrições | Índices obrigatórios |
| --- | --- | --- | --- |
| `attendance_sessions` | `id PK`, `stake_id FK`, `unit_id FK → units`, `group_id FK → unit_groups null` | `legacy_id`, `session_date date not null`, `visitors_count int not null default 0 check (>= 0)`, `identified_visitor_ids uuid[]`, `numeric_count int check (>= 0)`, `online_count int check (>= 0)`, `no_sacrament boolean`, `is_stake_conference boolean`, `status check ('completed','no_meeting','not_recorded')`, `justification_reason text`, `notes text`, `call_list_count_at_meeting int`, `roster_snapshot uuid[]`, `idempotency_key uuid unique`, `version`, `timestamps` | `unique (unit_id, session_date, coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid))`, `(unit_id, session_date desc)`, `(stake_id, session_date desc)` |
| `attendance_records` | `id PK`, `stake_id FK`, `unit_id FK`, `session_id FK → attendance_sessions`, `member_id FK → members` | `legacy_id`, `present boolean not null`, `member_name_snapshot text not null`, `member_gender_snapshot text`, `member_birth_year_snapshot smallint`, `member_birth_month_snapshot smallint`, `member_adult_organization_snapshot text`, `attendance_group_snapshot text`, `timestamps` | `unique (session_id, member_id)`, `(member_id, session_id)`, `(unit_id, session_id)` |
| `attendance_adjustments` | `id PK`, `stake_id FK`, `unit_id FK`, `session_id FK null` | `legacy_id`, `payload jsonb not null`, `reason text`, `created_by uuid FK → auth.users`, `created_at` | `(unit_id, created_at desc)` |
| `retroactive_permissions` | `id PK`, `stake_id FK`, `unit_id FK → units`, `created_by uuid FK → auth.users` | `legacy_id`, `token_hash text not null unique` *(armazenar SHA-256 do token CSPRNG, nunca texto puro)*, `target_sunday date not null`, `reason text`, `status check ('active','used','expired','revoked')`, `expires_at timestamptz not null` (`+48h`), `used_at timestamptz`, `used_by uuid`, `timestamps` | `unique (token_hash)`, `(unit_id, target_sunday, status)` |
| `sacramental_minutes` | `id PK`, `stake_id FK`, `unit_id FK → units`, `group_id FK → unit_groups null` | `legacy_id`, `meeting_date date not null`, `content jsonb not null` (6 abas + `releases`/`sustainings`/`ordinations`/`welcomes`), `version` (OCC herdado de `_version`), `updated_by uuid`, `timestamps` | `unique (unit_id, legacy_id)`, `(unit_id, meeting_date desc)` |
| `welcome_member_templates` | `unit_id PK/FK → units`, `stake_id FK` | `templates jsonb not null`, `version`, `updated_at` | `(stake_id)` |

### 2.3 Contas, Delegações e Acesso (Integrado ao Supabase Auth)

| Tabela | PK / FKs principais | Colunas-chave e restrições | Índices obrigatórios |
| --- | --- | --- | --- |
| `user_profiles` | `id PK/FK → auth.users(id)`, `stake_id FK → stakes`, `unit_id FK → units null`, `member_id FK → members null` | `legacy_account_id text unique`, `username text not null`, `role check ('estaca','unidade')`, `calling_title text`, `access_mode check ('geral','restrito')`, `unit_access_scope check ('full','missionary_coordination') null`, `unit_full_access boolean default false`, `permissions_override jsonb null` (apenas para `role = 'estaca'`), `status check ('pending','active','inactive')`, `version`, `timestamps` | `unique (stake_id, username)`, `(stake_id, role, status)`, `(unit_id)` |
| `user_unit_delegations` | `(user_id, unit_id) PK`, `stake_id FK` | `granted_by uuid`, `created_at` | `(unit_id)`, `(stake_id, user_id)` |
| `user_invites` | `id PK`, `stake_id FK`, `profile_id FK → user_profiles`, `created_by uuid` | `token_hash text not null unique`, `expires_at timestamptz not null` (`+2h`), `status check ('Pendente','Utilizado','Expirado','Cancelado')`, `used_at`, `created_at` | `(profile_id, status)` |

> **Regra estrita de segurança:** nenhum campo de senha/hash legado é criado em `public.*`. Senhas e tokens de recuperação são gerenciados exclusivamente pelo **Supabase Auth (`auth.users`)**.

### 2.4 Estaca, Conselho, Escalas e Guias

- `stake_organizations` (`stake_id`, `legacy_id`, `name`, `type`, `status`, `display_order`)
- `stake_callings` (`stake_id`, `organization_id`, `member_id`, `title`, `status`, `sustained_at`, `released_at`, `notes`)
- `stake_sumo_profiles` (`stake_id`, `member_id`, `unit_id`, `responsibilities jsonb`, `is_auditor`, `report_sunday`, `support_date`, `quorum_type`, `stake_leader_id`)
- `stake_assignments` (`stake_id`, `member_id`, `title`, `responsibility_type`, `related_unit_ids uuid[]`, `related_organization_id`, `start_date`, `end_date`, `status`)
- `stake_council_schedules` (`stake_id PK/FK`, `items jsonb`, `default_online_url`, `version`, `updated_at`)
- `stake_council_meetings` (`stake_id`, `legacy_id`, `meeting_date`, `time`, `location`, `online_url`, `meeting_format`, `status`, `attendee_member_ids uuid[]`, `minute_topics jsonb`, `callings_sustained jsonb`, `callings_released jsonb`, `presided_by`, `conducted_by`, `version`)
- `stake_speaking_programs` (`stake_id`, `legacy_id`, `program_date`, `year`, `month`, `status`, `topics jsonb`, `special_type`, `published_at`, `version`)
- `stake_speaking_assignments` (`stake_id`, `program_id FK`, `responsible_unit_id FK`, `group_id FK null`, `speaker_leader_id`, `speaker_member_id FK null`, `speaker_name`, `status`, `is_ward_conference`)
- `unit_reorganizations` (`stake_id`, `legacy_id`, `payload jsonb`, `executed_by uuid`, `status`, `executed_at`) — executada via **função RPC transacional (`02.07`)** substituindo `contagem_plus_reorg_lock`.
- `stake_indicator_settings` (`stake_id PK/FK`, `settings jsonb`, `version`, `updated_at`)
- `stake_guide_overrides` (`stake_id FK`, `guide_type check ('sumo','missionary','stewardships')`, `content jsonb`, `version`, `updated_at`, `unique (stake_id, guide_type)`)

### 2.5 Coordenação Missionária

- `missionary_coordination_status` (`stake_id`, `unit_id`, `month 1..12`, `year`, `week1..week6`, `unique (unit_id, year, month)`, `version`)
- `missionary_coordination_meetings` (`stake_id`, `unit_id`, `legacy_id`, `meeting_date`, `month`, `week_number`, `format check ('presencial','online')`, `is_draft`, `participants jsonb`, `reviewed_action_updates jsonb`, `discussions jsonb`, `general_topics jsonb`, `new_action_item_ids uuid[]`, `summary_snapshot jsonb`, `created_by_user_id uuid`, `version`)
- `missionary_coordination_actions` (`stake_id`, `unit_id`, `meeting_id FK null`, `legacy_id`, `what`, `who`, `who_id`, `how`, `when_text`, `due_date date`, `who_follows_up`, `related_person_id`, `related_category check ('amigo','novo_membro','retornando','geral')`, `status`, `outcome`, `version`)

### 2.6 Conferências, Formulários Públicos e Storage

- `unit_conferences` (`stake_id`, `unit_id`, `legacy_id`, `conference_date`, `payload jsonb`, `version`)
- `stake_conferences` (`stake_id`, `legacy_id`, `title`, `year`, `month`, `semester`, `unit_colors jsonb`, `status`, `version`)
- `stake_conference_sessions` (`stake_id`, `conference_id FK`, `legacy_id`, `type`, `title`, `session_date`, `start_time`, `payload jsonb`, `version`)
- `conference_assignments`, `conference_attendances` (`stake_id`, `conference_id FK`, `unit_id FK null`, `payload jsonb`)
- `conference_confirmation_forms` (`stake_id`, `conference_id FK`, `legacy_id`, `token text not null unique`, `title`, `status check ('open','closed','expired')`, `public_config jsonb`, `sessions_snapshot jsonb`, `unit_directory_snapshot jsonb` *(somente server-side, nunca retornado ao cliente público)*, `version`)
- `conference_confirmation_responses` (`stake_id`, `form_id FK`, `conference_id FK`, `matched_member_id FK null`, `member_name`, `unit_name`, `organization`, `birth_date date null`, `selected_session_ids text[]`, `answers jsonb`, `idempotency_key uuid unique`, `submitted_at timestamptz`)
- **Supabase Storage bucket `conference-assets`:** imagens JPG/PNG/WebP validadas por magic bytes (`<= 1,5 MB`), limite de MIME e política controlada (`DEC-03`).

### 2.7 Notificações, Auditoria e Infraestrutura

- `notification_preferences` (`stake_id`, `scope check ('estaca','unidade')`, `unit_id FK null`, `user_id FK null`, `prefs jsonb`, `updated_at`)
- `push_subscriptions` (`stake_id`, `unit_id FK null`, `user_id FK → auth.users`, `scope check ('estaca','unidade')`, `endpoint text unique`, `expiration_time bigint`, `p256dh text`, `auth_key text`, `user_agent text`, `updated_at`)
- `audit_logs` (`id uuid PK`, `stake_id`, `unit_id`, `actor_user_id uuid`, `action text`, `entity_type text`, `entity_id uuid`, `metadata jsonb` *(sem dados sensíveis/senhas)*, `created_at`)
- `rate_limit_buckets` (`bucket_key text PK`, `count int`, `window_reset_at timestamptz`) — substitui o `Map` em memória de `conference-forms-security.ts` em ambientes serverless (`02.08`).
- `idempotency_keys` (`key uuid PK`, `actor_user_id uuid`, `operation text`, `response_status int`, `created_at`) — retenção recomendada de 7 dias (`02.07`).

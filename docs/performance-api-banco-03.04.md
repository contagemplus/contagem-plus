# Etapa 03.04 — Performance de API e Banco (N+1)

- **Data:** 2026-12-22
- **Escopo:** somente `03.04` (diagnóstico de N+1 e gargalos em banco/repositórios/APIs, índices, paginação, paralelização de RTTs, rate limit atômico 1-RTT e hardening de `retroactive_permissions`).
- **Ambiente validado:** PostgreSQL local real (PGlite) + Supabase Staging `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, `sa-east-1`, Postgres `17.12.0.012`).
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Nenhum recurso pago, nenhum deploy em produção e nenhum dado real.

---

## 1. Diagnóstico Inicial (Baseline)

| Camada | Gargalo encontrado | Impacto |
| --- | --- | --- |
| Banco (Staging Advisors) | `multiple_permissive_policies` (`WARN`, `1`) em `public.retroactive_permissions` (`retroactive_permissions_update_admin` + `retroactive_permissions_update_consume`) | Dupla avaliação de políticas `UPDATE` por linha |
| Banco (Staging Advisors) | `unindexed_foreign_keys` (`INFO`, `16`) | `Seq Scan` em `DELETE`/joins nas tabelas pais e filhas |
| Banco (Consultas quentes) | Falta de índices para `members(unit_id, full_name) WHERE archived_at IS NULL`, `user_profiles(username)` e `rate_limit_buckets(window_reset_at)` | `Sort` em memória na listagem ativa, `Seq Scan` no login por `username` e limpeza lenta de rate limit |
| Banco (Segurança / Trigger) | `private.enforce_retroactive_consume_fields()` não validava `created_by`, `legacy_id`, `created_at`, `updated_at` nem janela de `used_at` | Lacuna de auditoria durante consumo por usuário comum (identificada e corrigida na revisão antes da aplicação no Staging) |
| Repositórios | `members.listByUnit`, `attendance.listSessionsByUnit` e `sacramentalMinutes.listByUnit` usavam `.select('*')` sem paginação nem filtro de período | *Over-fetching* consumindo cota de *egress* (`5 GB/mês` Supabase Free) |
| Repositórios (N+1) | Ausência de leitura em lote para `attendance_records` por lista de sessões | Induzia 1 query por sessão (padrão N+1) |
| API (`auth-guard.ts`) | `loadDefaultSupabaseSession` fazia 4 RTTs sequenciais (`getUser` → `AAL` → `user_profiles` → `user_unit_delegations`) | Latência acumulada em toda rota protegida |
| API (`auth-handlers.ts`) | `handleAcceptInvite` fazia `update` sequencial em `user_profiles` e `user_invites` | 1 RTT extra desnecessário na ativação de convite |
| Rate Limit (`distributed-rate-limit.ts`) | `SELECT` + `UPSERT` (2 RTTs e corrida TOCTOU) | 2 chamadas ao banco por requisição |

---

## 2. Otimizações Implementadas

### 2.1 Banco de Dados (`supabase/migrations/20261222000700_0304_perf_indexes_and_rls_consolidation.sql`)
- **16 índices de chaves estrangeiras** (`CREATE INDEX IF NOT EXISTS`):
  `attendance_adjustments(created_by)`, `conference_assignments(conference_id)`, `conference_attendances(conference_id)`, `conference_confirmation_forms(conference_id)`, `conference_confirmation_responses(form_id)`, `idempotency_keys(actor_user_id)`, `members(assigned_group_id)`, `missionary_coordination_meetings(created_by_user_id)`, `retroactive_permissions(created_by)`, `retroactive_permissions(used_by)`, `sacramental_minutes(updated_by)`, `stake_speaking_assignments(group_id)`, `unit_callings(unit_id)`, `unit_reorganizations(executed_by)`, `user_invites(created_by)`, `user_unit_delegations(granted_by)`.
- **3 índices de consultas quentes:**
  - `members_unit_active_full_name_idx` (`(unit_id, full_name) WHERE archived_at IS NULL`);
  - `user_profiles_username_idx` (`(username)`);
  - `rate_limit_buckets_window_reset_idx` (`(window_reset_at)`).
- **Hardening de `private.enforce_retroactive_consume_fields()`:**
  - Preserva o vínculo do trigger ativo `trg_retroactive_permissions_guard_consume` (`tgenabled = 'O'`), que executa em ordem alfabética **antes** de `trg_retroactive_permissions_updated_at`.
  - Bloqueia (`42501`) usuários comuns que tentem alterar qualquer uma das 11 colunas imutáveis (`id`, `stake_id`, `unit_id`, `created_by`, `legacy_id`, `token_hash`, `target_sunday`, `reason`, `expires_at`, `created_at`, `updated_at`), consumir permissão não ativa/expirada, falsificar `used_by`, omitir `used_at` ou forjar `used_at` com diferença > 60s de `now()`.
- **Consolidação RLS em `public.retroactive_permissions`:**
  - Unifica `retroactive_permissions_update_admin` + `retroactive_permissions_update_consume` em `retroactive_permissions_update` com equivalência booleana exata (`admin OR consume`).
- **Rate limit atômico 1-RTT (`public.consume_rate_limit_bucket`):**
  - `SECURITY INVOKER` + `set search_path = ''` (mantém **zero** funções `SECURITY DEFINER` no schema `public`).
  - Privilégio `EXECUTE` revogado de `PUBLIC`, `anon` e `authenticated`; concedido **exclusivamente** a `service_role`.
  - Operação atômica via `INSERT ... ON CONFLICT DO UPDATE ... WHERE`, sem estourar contador quando bloqueado e eliminando a janela TOCTOU.

### 2.2 Repositórios (`lib/repositories/`)
- **Projeções explícitas** em `supabase-repository.ts`: `UNIT_COLUMNS`, `MEMBER_COLUMNS`, `ATTENDANCE_SESSION_COLUMNS`, `ATTENDANCE_RECORD_COLUMNS`, `SACRAMENTAL_MINUTE_COLUMNS` (**zero `.select('*')`**).
- **Paginação e filtro de data opcionais** (`ListPageOptions`, `ListAttendanceSessionsOptions`) com teto seguro (`DEFAULT_PAGE_LIMIT = 500`, `MAX_PAGE_LIMIT = 1000`), mantendo 100% de compatibilidade com chamadas legadas sem argumentos.
- **Anti-N+1 em lote:** adicionado `attendance.listRecordsBySessionIds(sessionIds)` (deduplicação, 0 queries para lista vazia, chunks de até 100 IDs via `.in('session_id', chunk)`), implementado com paridade em `supabase-repository.ts` e `local-repository.ts`.

### 2.3 APIs e Helpers (`lib/server/` e `app/api/`)
- `lib/server/auth-guard.ts`: extraído `loadSupabaseSessionWithClient` executando `getAuthenticatorAssuranceLevel()`, `user_profiles` e `user_unit_delegations` em paralelo via `Promise.all` (4 RTTs → **2 RTTs**), filtrando `stake_id` nas delegações em memória.
- `lib/server/auth-handlers.ts`: `handleAcceptInvite` paraleliza updates em `user_profiles` e `user_invites` via `Promise.all` e checa erro de ambos.
- `lib/server/distributed-rate-limit.ts`: prioriza `consumeBucket` (RPC atômica 1-RTT) com fallback seguro para `getBucket`/`upsertBucket` e memória local.
- `app/api/conference-forms/route.ts`: `GET` suporta paginação opcional `limit` (`1..500`) e `offset` (`>= 0`) sobre respostas já filtradas por `stakeId`, retornando `totalResponses`.

---

## 3. Métricas Antes vs Depois

| Métrica | Antes | Depois |
| --- | :---: | :---: |
| Staging Performance Advisor — `unindexed_foreign_keys` (`INFO`) | `16` | **`0`** |
| Staging Performance Advisor — `multiple_permissive_policies` (`WARN`) | `1` | **`0`** |
| Staging Security Advisor — Erros | `0` | **`0`** |
| Staging Security Advisor — `rls_enabled_no_policy` (`INFO`, server-only) | `2` | `2` (`idempotency_keys`, `rate_limit_buckets`) |
| Staging Security Advisor — `auth_leaked_password_protection` (`WARN`) | `1` | `1` (`N/A` Supabase Free; compensado por `password-policy.ts`) |
| Leituras em lote de 60 sessões (PGlite, 2.400 linhas sintéticas) | `60` queries / `177,33 ms` | **`1` query / `58,03 ms`** (~3× mais rápido mesmo sem rede; em HTTPS real o ganho escala com RTT) |
| RTTs em `loadDefaultSupabaseSession` | `4` sequenciais | **`2`** (`Promise.all`) |
| RTTs em `checkDistributedRateLimit` (Supabase) | `2` (`SELECT` + `UPSERT`, TOCTOU) | **`1`** (RPC atômica) |
| `.select('*')` em `lib/repositories/supabase-repository.ts` | `3` | **`0`** |
| Seed sintético Staging (`non_synthetic_users`) | `0` | **`0`** (`stakes=2, units=4, members=4, attendance_sessions=3, attendance_records=2, sync_idempotency_keys=0`) |

---

## 4. Decisões Arquiteturais (Free-Tier `$0`)

- **Pooling de conexões:** o runtime Next.js na Vercel Hobby acessa o Supabase exclusivamente via HTTP/PostgREST (`@supabase/supabase-js`), sem manter pool TCP persistente em Serverless Functions. Apenas o script CLI offline `scripts/migrate-local-to-supabase.ts` usa conexão direta. Não há necessidade de pooler pago nem add-ons.
- **`unused_index` (`INFO`, `101` no Staging):** resultado esperado em banco novo com apenas 4 membros e 3 sessões sintéticas (82 índices originais + 19 índices da `03.04`). **Decisão:** não remover índices estruturais de RLS (`stake_id`/`unit_id`) nem índices de FK com base em seed mínimo; reavaliar `pg_stat_user_indexes` somente após tráfego real/carga (`03.08`).
- **Compensação de limites gratuitos:** projeções explícitas e paginação protegem os `5 GB/mês` de *egress* do Supabase Free; índice em `rate_limit_buckets(window_reset_at)` viabiliza limpeza rápida para proteger os `500 MB` de banco; RPC 1-RTT e `Promise.all` reduzem consumo de `4 CPU-h/mês` da Vercel Hobby.

---

## 5. Verificação Automatizada

- `tests/db/performance-n1-03.04.test.ts` (PGlite real): catálogo (19 índices + 1 política `UPDATE`), isolamento entre unidades/estacas/inativos/missionários/expiradas, bloqueio `42501` nas 10 tentativas de alteração indevida em `retroactive_permissions`, `consume_rate_limit_bucket` (`SECURITY INVOKER`, `search_path=""`, exclusiva de `service_role`) e benchmark `EXPLAIN (ANALYZE, BUFFERS)`.
- `tests/reference/api-performance-03.04.test.ts`: projeções sem `*`, `listRecordsBySessionIds` deduplicado (0 queries vazio / 1 query lote), paginação e filtro de datas, paralelização real de `loadSupabaseSessionWithClient`, rate limit 1-RTT + fallback, e paginação de `GET /api/conference-forms` com isolamento por `stakeId`.
- Resultados: `tsc` `0`, `lint` `0` erros (10 warnings pré-existentes), `test:db` **`34/34`**, `test:reference` **`87/87`**, `test:logic` **`748/748`**, `build` **`79/79`**, `npm audit --audit-level=high` **`0`**, `opengrep` (config CI) **`0 findings`**, `gitleaks` (`dir` + `git`) **`0 leaks`**.

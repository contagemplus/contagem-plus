# Supabase — Esquema, RLS, Storage e Transações — Etapa 02.03

Data: 21/12/2026  
Status: **Concluída e validada localmente contra PostgreSQL real isolado (`@electric-sql/pglite`). Provisionamento do projeto Supabase Staging na nuvem aguarda autorização explícita do usuário.**  
Restrições respeitadas: **nenhum** projeto externo criado, **nenhum** `git push` executado, **nenhum** dado real importado (`seed.sql` 100% sintético com domínios `@example.test`), **nenhuma** chave privilegiada no cliente (`@supabase/supabase-js` e `@supabase/ssr` ficam para `02.04`).

---

## 1. Métricas medidas do esquema (PostgreSQL real via PGlite)

| Item | Quantidade | Observação de segurança |
| --- | ---: | --- |
| Tabelas em `public.*` | **`44`** | **100%** com `ENABLE` e `FORCE ROW LEVEL SECURITY` |
| Políticas RLS em `public.*` | **`165`** | Por comando (`SELECT`/`INSERT`/`UPDATE`/`DELETE`), `TO authenticated`, **0** `using (true)` |
| Políticas em `storage.objects` | **`4`** | Bucket privado `conference-assets` (`DEC-03 = A`), `1,5 MB`, JPG/PNG/WebP |
| Views em `public.*` | **`2`** | Ambas `WITH (security_invoker = true)` (`v_unit_attendance_summary`, `v_unit_missionary_directory`) |
| Índices em `public.*` | **`159`** | FKs, escopo multi-tenant (`stake_id`/`unit_id`), `legacy_id` único e índice único de expressão em `attendance_sessions` |
| Funções em `private` | **`9`** | Todas com `SET search_path = ''`; helpers `SECURITY DEFINER` exclusivamente fora da Data API |
| Funções RPC em `public` | **`2`** | Ambas `SECURITY INVOKER` + `SET search_path = ''` |
| Grants para `anon` em `public.*` | **`0`** | Acesso anônimo somente via Route Handlers server-side (futuro `02.04`/`02.05`) |
| Colunas de senha/hash em `public.*` | **`0`** | Credenciais gerenciadas exclusivamente pelo Supabase Auth (`auth.users`, `DEC-02`) |

---

## 2. Arquivos criados e migrations versionadas

1. [config.toml](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/config.toml) — `project_id = "contagem-plus"`, `db.major_version = 17`, `api.schemas = ["public"]` (mantém `private` fora da Data API).
2. [20261222000100_0203_core_schema.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/migrations/20261222000100_0203_core_schema.sql) — `44` tabelas do modelo alvo ([target_data_model.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/target_data_model.md)), separação estrita `DATE` (referência) vs `TIMESTAMPTZ` (auditoria), `CHECK`s de domínio (`version >= 1`, `visitors_count >= 0`, `month 1..12`, `email` obrigatório com `@`, papéis/escopos estritos), `ON DELETE RESTRICT` para proteger histórico de frequência, `legacy_id` único por escopo e triggers `updated_at`.
3. [20261222000200_0203_rls_and_helpers.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/migrations/20261222000200_0203_rls_and_helpers.sql) — revogação de privilégios padrão, helpers privados (`private.has_card_access`, `private.has_unit_access`, `private.is_stake_member`, `private.is_stake_general_admin`, `private.current_profile_stake_id`, `private.try_parse_uuid`), trigger `enforce_retroactive_consume_fields`, grants mínimos (`audit_logs` append-only; `rate_limit_buckets` e `idempotency_keys` server-only), `ENABLE/FORCE RLS` em `44/44` tabelas, `165` políticas RLS fiéis a [permissions.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/permissions.md) e bucket privado `conference-assets`.
4. [20261222000300_0203_transactional_rpcs_and_views.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/migrations/20261222000300_0203_transactional_rpcs_and_views.sql) — `v_unit_attendance_summary`, `v_unit_missionary_directory` (omite `ministration_notes`), `save_attendance_session_atomic` (tudo-ou-nada, OCC `40001`, replay `idempotency_key` e consumo atômico de `retroactive_permissions`) e `create_member_with_history`.
5. [seed.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/seed.sql) — 2 estacas sintéticas (`A`/`B`), 4 unidades (`A1`/`A2`/`B1`/`B2`), 6 perfis fictícios (`@example.test`), membros, sessões, atas e reuniões missionárias sintéticas.
6. [supabase-rls-02.03.test.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/tests/db/supabase-rls-02.03.test.ts) — suíte real PostgreSQL/PGlite (`npm run test:db`).

---

## 3. Matriz RLS validada (positivo + negativo)

| Perfil testado | Permitido (validado) | Negado (validado) |
| --- | --- | --- |
| **Presidência / Secretário (`Estaca A`, `geral`)** | `A1`, `A2`, `conselho`, `gestao`, `audit_logs` (`SELECT`/`INSERT`), Storage `conference-assets` da `Estaca A` | Escrita na `Estaca B` (`42501`), `DELETE` em `audit_logs` (`42501`), `rate_limit_buckets`/`idempotency_keys` (`42501`) |
| **Sumo Conselheiro (`Estaca A`, `restrito`, delegado a `A1` — `DEC-01 = A`)** | Operacional apenas de `A1`; leitura de `conselho` de `A`; edição em `coordenacao_missionaria` de `A` | `A2` (não delegada) e `B1` (`0` linhas), `gestao` (`0` linhas / `42501`), escrita em cards `visualizar` (`42501`) |
| **Líder de Unidade (`A1`, `full`)** | Membros, frequência, atas, famílias e RPCs atômicas de `A1`; consumo de `retroactive_permissions` | `A2` (`42501`), `Estaca A` (`0` linhas), auto-escalação em `user_profiles` (`0` linhas), Storage `conference-assets` (`0` linhas / `42501`) |
| **Coordenação Missionária (`A1`, `missionary_coordination`)** | `missionary_coordination_*` e `v_unit_missionary_directory` de `A1` | Frequência, atas e famílias (`0` linhas), escrita em `members`/`create_member_with_history` (`42501`), `A2` (`42501`) |
| **Usuário inativo (`status = 'inactive'`)** | Apenas própria linha em `user_profiles` | `0` linhas em `members` e `attendance_sessions` |
| **Público anônimo (`anon`)** | Zero acesso direto | `42501` em tabelas privadas e `storage.objects` |

---

## 4. Evidências de validação

| Comando | Resultado |
| --- | --- |
| `npm run test:db` | **`6/6` pass** (`0` falhas, `7,1s` em PostgreSQL real via PGlite) |
| `npx tsc --noEmit` | **`0` erros** |
| `npm run lint` | **`0` erros / `10` avisos** pré-existentes |
| `npm run test:reference` | **`61/61`** (`12` suítes, `0` falhas) |
| `npm run test:logic` | **`748/748`** (`120` suítes, `0` falhas) |
| `npm run build` (`NODE_ENV=production`) | **`72/72` páginas** (Turbopack) |
| `opengrep scan` (6 regras `ERROR`, 0 exclusões) | **`exit 0`** (`673` arquivos, `no findings`) |
| `gitleaks dir` / `gitleaks git` | **`exit 0`** (`no leaks found`) |
| `npm audit` (total e `--omit=dev --audit-level=high`) | **`0` vulnerabilidades** (`586` pacotes) |

---

## 5. Integração no CI, variáveis e aplicação futura em Staging

- `.env.example` atualizado apenas com placeholders vazios (`NEXT_PUBLIC_DATA_BACKEND="local"`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- `.vercelignore` ignora `supabase` (migrations não são enviadas no bundle da Vercel).
- `.github/workflows/ci.yml` executa `npm run test:db` no job `quality-and-build`.
- **Aplicação futura em projeto Supabase Staging isolado (somente após autorização explícita do usuário):**
  1. Autenticar Supabase CLI com token escopado (`SUPABASE_ACCESS_TOKEN`).
  2. Vincular ao projeto Staging (`supabase link --project-ref <ref-staging>`).
  3. Aplicar migrations (`supabase db push`) e rodar `supabase db advisors`.
  4. Reexecutar testes RLS contra o projeto Staging remoto antes de `02.04`.

**Reversão local desta etapa:** `git reset --hard checkpoint-02.03-pre-schema` (ou `git revert <commit>`).

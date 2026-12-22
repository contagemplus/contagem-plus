---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: target_architecture
producedBy: designer
---

# Arquitetura Alvo, Permissões/RLS, Ambientes e Offline — Contagem+

## 1. Escopo por Ala/Estaca e Permissões por Cargo (100% fiel a `_reversa_sdd/permissions.md`)

> **Nenhum cargo novo é criado e nenhum acesso é ampliado.**

| Perfil existente | `role` | `access_mode` | `unit_access_scope` | Escopo de dados (RLS) | Cards `conselho` / `gestao` padrão |
| --- | --- | --- | --- | --- | --- |
| **Presidência / Secretário da Estaca** | `'estaca'` | `'geral'` | `null` | Todas as unidades e tabelas do próprio `stake_id` | 8 cards `conselho` = `alterar`; 5 cards `gestao` = `alterar` |
| **Sumo Conselheiro** | `'estaca'` | `'restrito'` | `null` | Apenas próprio `stake_id`; acesso às unidades operacionais e `/estaca/dados` **somente** se listadas em `user_unit_delegations` (`unit_full_access = true`) — **`DEC-01 = A`** | `coordenacao_missionaria` = `alterar`; outros 7 cards `conselho` = `visualizar`; 5 cards `gestao` = `indisponivel` *(respeitando `permissions_override` explícito)* |
| **Líder de Unidade** | `'unidade'` | `'restrito'` | `'full'` | Exclusivamente a própria `unit_id` (zero acesso a outras unidades ou à Estaca) | Todos os cards `conselho`/`gestao` = `indisponivel` |
| **Coordenação Missionária da Unidade** | `'unidade'` | `'restrito'` | `'missionary_coordination'` | Exclusivamente a própria `unit_id` e apenas tabelas/rotas de coordenação missionária (`missionary_coordination_*`, leitura mínima de `members` elegíveis/visitantes) | Todos os cards `conselho`/`gestao` = `indisponivel` |
| **Público anônimo (`/confirmar-presenca/[token]`)** | `anon` | — | — | **Zero acesso direto via RLS** às tabelas privadas; somente via Route Handlers server-side com projeção mínima (`toPublicConferenceForm`, `{ ref, fullName }`), rate limit persistente e honeypot | N/A |

## 2. Padrões Obrigatórios de PostgreSQL RLS (`supabase-postgres-best-practices`)

1. **`ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY`** em **todas** as tabelas de `public.*`.
2. **Funções helper `SECURITY DEFINER` com `SET search_path = ''` e `STABLE`** (para performance e segurança contra search-path hijacking):
   - `public.current_profile()` → retorna linha de `user_profiles` onde `id = (select auth.uid())` e `status = 'active'`.
   - `public.has_stake_access(target_stake_id uuid)` → `true` se `role = 'estaca'` e `stake_id = target_stake_id`.
   - `public.is_stake_general_admin(target_stake_id uuid)` → `true` se `role = 'estaca'`, `access_mode = 'geral'` e `stake_id = target_stake_id`.
   - `public.has_unit_access(target_unit_id uuid, required_scope text)` → verifica `unit_id = target_unit_id` (para `'unidade'`), ou `is_stake_general_admin`, ou delegação explícita em `user_unit_delegations` (para Sumo Conselheiro com `unit_full_access = true`).
   - `public.has_card_access(target_stake_id uuid, module text, card_id text, required_level text)` → replica exatamente `resolveAccountPermissions` no SQL.
3. **Políticas explícitas separadas por comando** (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) usando `(select auth.uid())` para cache por statement pelo planejador do Postgres.
4. **Notas sensíveis (`ministration_notes`, `covenant_progress.coordinationNotes`, `friend_info.notes`):** nunca retornadas em endpoints públicos nem expostas fora da própria `unit_id` / perfis autorizados da Estaca (`questions.md#pergunta-8`).
5. **`SUPABASE_SERVICE_ROLE_KEY`:** restrita a Route Handlers server-side estritamente necessários (ex.: envio público `/api/conference-forms/[token]`, geração de link de recuperação assistida pelo líder via `auth.admin.generateLink({ type: 'recovery' })`, importador CLI/admin e cron de notificações), **nunca** prefixada com `NEXT_PUBLIC_` e nunca enviada ao navegador.
6. **Decisões fechadas (`DEC-01`..`DEC-06`, `21/12/2026`):**
   - `DEC-01 (A)`: `/estaca/dados` restrito via RLS às unidades delegadas ao Sumo Conselheiro.
   - `DEC-02 (A+)`: e-mail real **obrigatório** ao registrar/ativar a conta; autorrecuperação de senha por e-mail via Supabase Auth **e** link de recuperação de uso único/expiração curta gerado pelo líder autorizado da Estaca via backend server-side (`audit_logs`); senhas criptografadas exclusivamente em `auth.users`, **zero acesso dos líderes às senhas**.
   - `DEC-03 (A)`: bucket `conference-assets` privado servido via proxy/URL assinada enquanto `status = 'open'`.
   - `DEC-04 (A)`: cutover por Estaca inteira com importação idempotente e reconciliação.
   - `DEC-05 (A)`: escalas mensais, overrides de guias/mordomias e preferências incluídos já na 1ª onda (`02.05`).
   - `DEC-06 (A)`: troca reativa Estaca ↔ Unidade sem reload completo quando possível.

## 3. Ambientes, Segredos e CI/CD

| Ambiente | Branch GitHub | Projeto Supabase | Hosting Vercel | Dados permitidos |
| --- | --- | --- | --- | --- |
| **Local** | feature / `main` | Supabase local CLI (ou projeto dev isolado) | `localhost:3000` | **100% sintéticos** |
| **Preview** | PR / branch | Supabase **Staging/Preview** separado | Vercel Preview (protegido por auth) | **100% sintéticos** |
| **Produção** | `main` (protegida) | Supabase **Produção** separado | Vercel Production | Dados reais (somente após `02.08` + `03.x`) |

- **Variáveis de ambiente (`.env.example` atualizado apenas em `02.03`+):**
  - Públicas: `NEXT_PUBLIC_DATA_BACKEND` (`local` | `supabase`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
  - Privadas (somente servidor): `SUPABASE_SERVICE_ROLE_KEY`, `CONFERENCE_FORMS_SECRET` (se mantido temporariamente), `VAPID_PRIVATE_KEY`.
- **Pipeline CI GitHub Actions (`02.02`):** `npm ci` → `tsc --noEmit` → `lint` → `test:reference` → `test:logic` → `build` → `Gitleaks` → `Opengrep`.
- **Hardening Vercel (`02.08`):** substituir `Map` de rate limit por `rate_limit_buckets` no Postgres; avaliar migração de `'unsafe-inline'` na CSP para nonces por requisição; revalidar `X-Frame-Options`, `COOP`, `Permissions-Policy` e headers de `/sw.js`.

## 4. Estratégia Offline, Concorrência e Idempotência (`02.06` / `02.07`)

1. **Leitura offline:** o Service Worker `v4` (`public/sw.js`) continua servindo apenas assets imutáveis (`/_next/static/*`, ícones, `offline.html`) e app shells `"use client"` — **nunca** respostas `/api/*` nem dados pessoais em Cache Storage. Dados de leitura são mantidos em cache local estruturado (IndexedDB/LocalStorage sob escopo do usuário, limpo no `logout()`).
2. **Escrita offline (fila `outbox`):**
   - Rascunhos de chamada continuam salvos imediatamente em `attendance-draft.ts`.
   - Ao confirmar/salvar offline, a operação entra em uma **fila persistente `outbox`** com `{ idempotencyKey: uuid, entity, action, payload, baseVersion, createdAt, attempts, status }`.
   - Ao reconectar (`online` event / reabertura), o sincronizador drena a fila em ordem FIFO com *exponential backoff* e header/coluna `idempotency_key` (evitando duplicações em retry).
3. **Resolução de conflitos (OCC):**
   - Todo `UPDATE` envia `expected_version = baseVersion`.
   - Se o servidor detectar `version !== expected_version`, retorna **`409 Conflict`** com o estado atual; a UI preserva o rascunho local e solicita decisão explícita do usuário (recarregar dados do servidor ou revisar diferenças — **nunca** sobrescrita silenciosa *last-write-wins*).
4. **Transações atômicas (`02.07`):**
   - Salvamento de chamada (`attendance_sessions` + `attendance_records` + consumo de `retroactive_permissions`), reorganização de unidades (`unit_reorganizations`) e importação de backup executam via **funções RPC PostgreSQL** (tudo-ou-nada).

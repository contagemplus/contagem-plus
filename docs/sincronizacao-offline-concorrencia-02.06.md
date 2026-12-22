# Sincronização Offline e Concorrência — Etapa 02.06

Data: 22/12/2026  
Status: **Concluída e validada localmente contra PostgreSQL real isolado (`@electric-sql/pglite`). Validação remota em Supabase Staging aguarda provisionamento autorizado pelo usuário.**

---

## 1. Idempotência Persistente no Servidor (`supabase/migrations/20261222000400_0206_persistent_idempotency.sql`)

- Criada tabela append-only **`public.sync_idempotency_keys`** (preservando `public.idempotency_keys` server-only de `02.03` intacta) com:
  - Chave única `(stake_id, actor_user_id, operation, idempotency_key)`.
  - **`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`**.
  - Zero grants para `anon`/`public`; `SELECT`/`INSERT` restritos ao próprio `auth.uid()` e escopo de `stake_id`/`unit_id` (`private.current_profile_stake_id()` + `private.has_unit_access`).
- Evoluída **`public.save_attendance_session_atomic`** (preservando `SECURITY INVOKER` e `SET search_path = ''`):
  - **Replay persistente para CREATE e UPDATE** usando `request_hash` (`pg_catalog.md5`).
  - Reuso de `idempotency_key` com payload divergente é rejeitado com SQLSTATE **`22023` (`IDEMPOTENCY_KEY_REUSE_MISMATCH`)**, impedindo sobrescrita acidental.
  - Corrida simultânea de `INSERT` na mesma `(unit_id, session_date, group_id)` captura `unique_violation` (`23505`) e retorna SQLSTATE **`40001` (`OCC_CONFLICT`)** (zero sobrescrita silenciosa).
  - Atualização concorrente mantém `FOR UPDATE` + validação de `expected_version`, retornando `40001` com `atual N` para permitir resolução explícita no cliente.

---

## 2. Fila Offline (`outbox`) e Motor de Sincronização (`lib/sync/`)

- [types.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/sync/types.ts) — contratos `OutboxItem`, `SyncSummary`, `SyncTransport`, `FlushResult` e `LogoutCleanupResult`.
- [outbox-store.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/sync/outbox-store.ts):
  - **Isolamento estrito por usuário:** chave `contagem_sync_outbox_v1:<userId>`.
  - **Minimização de dados sensíveis:** remove recursivamente `password`, `passwordHash`, `ministrationNotes`, `token`, `sessionSecret`, `auth_user`, `recoveryLink`.
  - **Logout seguro (`evaluateSafeLogoutCleanup`):** remove imediatamente o outbox quando há `0` pendências; se houver pendências/conflitos, **nunca descarta silenciosamente** — marca como `auth_required` e mantém isolado na chave exclusiva daquele usuário.
- [sync-engine.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/sync/sync-engine.ts):
  - Lock single-flight contra `flush()` simultâneos.
  - Processamento FIFO com confirmação real do servidor (`idempotentReplay: true` também conclui e limpa o item).
  - Falha de rede/offline (`TypeError`/`502`/`503`/`504`) → preserva `pending` para reenvio posterior.
  - Sessão expirada (`401`) → pausa fila e marca `auth_required` (retomada após reautenticação com `{ includeAuthRequired: true }`).
  - Conflito (`409` / `40001`) → marca `conflict` com `serverVersion` extraída, **sem sobrescrita silenciosa**, oferecendo duas resoluções explícitas: `resolveConflictKeepRemote` e `resolveConflictReapplyWithVersion(id, latestServerVersion)` (gera nova `idempotencyKey`).
- [index.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/sync/index.ts) — `createRepositorySyncTransport(repos)` integrando ao `SupabaseRepository`.

---

## 3. Integração na Interface (`AuthProvider` e `PwaLifecycleBar`)

- [auth-provider.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/components/auth-provider.tsx) — chama `evaluateSafeLogoutCleanup` no logout e exibe `toast.warning` caso existam alterações pendentes preservadas com segurança.
- [PwaLifecycleBar.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/components/layout/PwaLifecycleBar.tsx) — mantém intactos `pwa-offline-banner` e `pwa-update-banner`; exibe `pwa-sync-banner` (MD3 light-first, alvo `44px`, ícone circular) quando há pendências/conflitos/`auth_required`, e tenta sincronização automática ao reconectar quando `NEXT_PUBLIC_DATA_BACKEND=supabase`.

---

## 4. Evidências de Testes (`tests/db/sync-concurrency-02.06.test.ts`)

1. Enfileiramento offline → reconexão → confirmação real no PostgreSQL → outbox zerado (`PASS`).
2. Perda de ACK após COMMIT em CREATE e UPDATE → replay idempotente `idempotentReplay: true` sem duplicatas (`PASS`).
3. Reuso de `idempotencyKey` com payload adulterado → rejeitado (`22023`) (`PASS`).
4. Corrida `CREATE` e conflito `UPDATE` entre dois líderes → `409 ConflictError` sem sobrescrita + resoluções explícitas (`PASS`).
5. Expiração de sessão (`401`) + recarga → preservado como `auth_required` e retomado após reautenticação (`PASS`).
6. Isolamento por usuário + remoção de dados sensíveis + logout seguro (`PASS`).
7. RLS em `public.sync_idempotency_keys` (próprio ator OK, cross-stake 0 linhas, INSERT forjado bloqueado, `anon` bloqueado) (`PASS`).

**Reversão local desta etapa:** `git reset --hard checkpoint-02.06-pre-sync` (ou `git revert <commit>`).

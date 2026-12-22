---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: paradigm_decision
producedBy: paradigm_advisor
---

# Decisão de Paradigma — Contagem+

## Paradigma escolhido: Evolução Incremental In-Place (Camada de Repositórios + RLS)

Em vez de uma reescrita *big bang*, o Contagem+ evoluirá de **SPA client-first com `LocalStorage`** para **arquitetura híbrida Next.js 16 App Router + Supabase (Postgres/Auth/Storage/RLS)** preservando os domínios puros já testados (`748/748`).

## Princípios inegociáveis

1. **Núcleo puro preservado:** `lib/analytics/*`, `lib/export/*`, `lib/attendance-utils.ts` e regras puras de validação continuam agnósticos de banco de dados e de `window.localStorage`.
2. **Fronteira de persistência assíncrona:** `LocalStorageDB` (`lib/storage.ts`) e os acessos a `.data/` (`lib/server/*`) serão encapsulados por **repositórios assíncronos** em `lib/repositories/`, com feature flag de transição `NEXT_PUBLIC_DATA_BACKEND` (`local` | `supabase`).
3. **Segurança no banco (Defense in Depth):** toda regra de autorização por Estaca, Unidade, escopo e card deve ser imposta **server-side e via PostgreSQL RLS** — nunca apenas por ocultação de UI ou estado client-side.
4. **Concorrência e idempotência:** operações de escrita adotam coluna `version` (OCC explícito retornando `409 Conflict` em conflito) e `idempotency_key` UUID na fila offline (`outbox`).
5. **Zero regressão de UX:** leituras rápidas via cache local hidratado em background; rascunhos de frequência (`attendance-draft.ts`) mantidos intactos.

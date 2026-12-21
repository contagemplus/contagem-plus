# Arquitetura Atual e Pontos de Integração Futura — Contagem+ (Fase 3: Architect)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Stack atual:** Next.js `16.4.6` (App Router, `output: 'standalone'`), React `19.3.0`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## 1. Visão Arquitetural Geral 🟢 CONFIRMADO

O Contagem+ opera hoje como uma aplicação **client-first híbrida**:
1. **Camada SPA/Client (Next.js App Router `'use client'`):** quase toda a lógica de domínio (`lib/services/*`, `lib/analytics/*`, `lib/export/*`) executa diretamente no navegador, lendo e gravando em `LocalStorage` por meio do singleton `db` (`LocalStorageDB` em `lib/storage.ts`) e de chaves auxiliares (`contagem_atas_sacramentais`, preferências, rascunhos).
2. **Camada Server-Side Seletiva (`app/api/*` + `lib/server/*`):** usada exclusivamente para funcionalidades que exigem persistência compartilhada fora do navegador do administrador ou recepção de visitantes externos:
   - Formulários públicos de confirmação de conferência (`/confirmar-presenca/[token]` ↔ `/api/conference-forms/*`) persistidos em `.data/conference-forms.json` + `.data/uploads/`.
   - Inscrições Web Push VAPID (`/api/notifications/push/subscribe`) persistidas em `.data/push-subscriptions.json`.
3. **Camada PWA (`public/sw.js` + `public/manifest.json`):** cache *Stale-While-Revalidate* para navegação offline em produção (desativado automaticamente em desenvolvimento), além de listener de eventos `push`.

---

## 2. Integrações Externas Observadas 🟢 CONFIRMADO

| Integração | Situação atual no código | Referência |
|---|---|---|
| **Google Fonts** | Carregamento de `Roboto` e `Material Symbols Outlined` via `<link>` | `app/layout.tsx:26-29` |
| **Web Push (VAPID)** | Opcional; condicional a `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | `.env.example`, `lib/services/pwa-notifications.ts` |
| **`picsum.photos`** | Liberado em `nextConfig.images.remotePatterns` | `next.config.ts:9-15` |
| **Dependências declaradas sem uso ativo** | `@google/genai`, `redux`, `redux-thunk`, `@hookform/resolvers`, `firebase-tools` (`0` imports em `app/`, `components/`, `lib/`) | `package.json`, `_reversa_sdd/dependencies.md` |
| **Supabase / Postgres** | Não instalado ainda; apenas comentários/tipos preparados | `lib/auth/permissions.ts:8`, `lib/types.ts:790,873` |

---

## 3. Dívidas Técnicas Mapeadas 🟢 CONFIRMADO

1. **Fragmentação de chaves no `LocalStorage`:** `SacramentalMeetingRecord` (`contagem_atas_sacramentais`), `WelcomeMemberTemplates`, overrides de guias/mordomias e preferências de notificação vivem fora de `contagem_plus_data_v3` (`DbData`), dificultando backup único, OCC global e migração atômica.
2. **Autenticação local sem segurança server-side:** `hashPassword` simula hash determinístico no navegador (`lib/services/account-management.ts:374-375`) e `POST /api/conference-forms/session` confia em `{ userId, role }` enviados pelo cliente (`app/api/conference-forms/session/route.ts:15-31`).
3. **Persistência `.data/` incompatível com Vercel Serverless:** arquivos locais `.data/conference-forms.json`, `.data/uploads/` e `.data/push-subscriptions.json` — bem como o rate limiter em `Map` em memória (`conference-forms-security.ts:159`) — serão perdidos ou não compartilhados entre instâncias serverless na Fase `02.08`.
4. **Duplicação de biblioteca PDF e pacotes ociosos:** `@react-pdf/renderer` e `jspdf` coexistem; `@google/genai`, `redux`, `redux-thunk`, `@hookform/resolvers` e `firebase-tools` ampliam superfície sem uso observado.
5. **Troca de contexto via `window.location` reload:** `switchActiveUnit` / `switchActiveToStake` reiniciam toda a árvore React por reload completo (`lib/services/access-switching.ts:300,330`).
6. **Cobertura de testes de UI/E2E:** Há `85` arquivos `*.test.*` focados em lógica/serviços/exportações (`npm run test:logic`), mas `vitest` não possui script próprio e não há suíte E2E versionada em `package.json`.

---

## 4. Pontos de Integração Futura (Mapa para Fase `02-Migracao`) 🟢 CONFIRMADO / 🟡 INFERIDO

| Camada atual | Alvo planejado (Fase `02`) | Estratégia de transição identificada |
|---|---|---|
| `LocalStorageDB` (`lib/storage.ts`) + chaves avulsas | **Supabase Postgres + RLS** | Abstrair leitura/escrita mantendo assinaturas de `lib/services/*` e mantendo `lib/analytics/*` como funções puras; unificar `contagem_atas_sacramentais` e preferências no schema relacional. |
| `AuthProvider` + `account-management.ts` (`hashPassword`) | **Supabase Auth + RLS Claims** | Substituir `auth_user` / `hashPassword` / `POST /api/conference-forms/session` por sessão JWT real verificada no servidor e políticas RLS por `stake_id` / `unit_id` / escopo. |
| `.data/conference-forms.json` + `.data/uploads/` | **Supabase Postgres + Storage** | Migrar formulários/respostas para tabelas com RLS e imagens para bucket privado/assinado preservando validação por magic bytes. |
| `rateLimitStore` em memória | **Store distribuído / Edge / Postgres** | Substituir `Map` em memória ao ir para Vercel Preview/Produção. |
| `_version` OCC + `public/sw.js` | **Fila offline + Sync idempotente** | Evoluir `_version` para controle transacional e idempotência por chave nas etapas `02.06` e `02.07`. |

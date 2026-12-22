# Autenticação e Autorização (Supabase Auth SSR) — Etapa 02.04

Data: 21/12/2026  
Status: **Concluída e validada localmente (modo dual `NEXT_PUBLIC_DATA_BACKEND=local|supabase`, sem criar recursos na nuvem, sem abrir cadastro público e sem executar `git push`).**  
SDKs fixados: `@supabase/supabase-js@2.121.0` e `@supabase/ssr@0.12.7` (`--save-exact`, `0` vulnerabilidades).

---

## 1. Arquitetura SSR e Camada de Autorização Server-Side

- **Next.js 16 `proxy.ts`** ([proxy.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/proxy.ts), sem `middleware.ts` depreciado):
  - Em modo `supabase`: valida/renova sessão via `supabase.auth.getUser()`; redireciona `/unidade/*` e `/estaca/*` deslogados para `/login`; retorna `401` para APIs privadas sem sessão.
  - Em modo `local`: `NextResponse.next()` (preserva 100% dos fluxos locais, E2E e PWA offline).
  - Matcher exclui `_next/static`, `_next/image`, ícones, `manifest.json`, `sw.js`, `sw-bootstrap.js` e `offline.html`.
- **Clientes Supabase:**
  - [config.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/supabase/config.ts) (`isSupabaseBackendEnabled()`, validação de URL `https:` ou `localhost`/`127.0.0.1`, bloqueio de `SUPABASE_SERVICE_ROLE_KEY` no navegador e origem dinâmica para CSP em `next.config.ts`).
  - [browser.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/supabase/browser.ts) (`createSupabaseBrowserClient`).
  - [server.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/supabase/server.ts) (`createSupabaseServerClient` SSR via `cookies()` e `createSupabaseAdminClient` server-only).
- **Guard server-side** ([auth-guard.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/server/auth-guard.ts)):
  - Cookie local assinado `contagem_session` (HMAC-SHA256 + `timingSafeEqual`, `HttpOnly`, `SameSite=Lax`, `Secure` em HTTPS prod, TTL `12h` ou `7d` quando `rememberMe=true`).
  - `resolveServerSession`: em modo `supabase` valida JWT via `supabase.auth.getUser()` (nunca `getSession()`), carrega `user_profiles` + `user_unit_delegations` e bloqueia imediatamente `status !== 'active'` (`403`) ou sessão ausente/expirada (`401`).
  - `resolveServerCardAccess`: replica fielmente [permissions.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/permissions.md) (`estaca`/`geral`, `estaca`/`restrito` com `coordenacao_missionaria = alterar`, demais 7 `conselho = visualizar`, 5 `gestao = indisponivel`, `unidade = indisponivel`).
  - `assertServerUnitAccess` e `assertServerExportAccess`: enforçam isolamento por estaca/unidade e `DEC-01 = A` (Sumo Conselheiro restrito às unidades em `delegatedUnitIds` com `unitFullAccess = true`).

---

## 2. Rotas `/api/auth/*` e Hardening de Rotas Existentes

Todas as rotas aplicam `Cache-Control: no-store`, checagem `sec-fetch-site` (`403` cross-site) e rate limiting (`429` + `Retry-After`):

| Endpoint | Método | Proteção / Regra |
| --- | --- | --- |
| `/api/auth/login` | `POST` | Rate limit `10/15min`; modo `supabase` autentica via `signInWithPassword` e bloqueia `status !== 'active'`; modo `local` emite cookie `HttpOnly` assinado respeitando `rememberMe` |
| `/api/auth/logout` | `POST` | `signOut({ scope: 'global' })` (modo `supabase`) + expiração imediata de `contagem_session` e `cf_admin_session` (`maxAge: 0`) |
| `/api/auth/me` | `GET` | Sessão verificada via `resolveServerSession` + avaliação de MFA (`401` se deslogado/expirado) |
| `/api/auth/recovery/request` | `POST` | `DEC-02`: autorrecuperação por e-mail via `resetPasswordForEmail`, rate limit `5/15min`, resposta genérica anti-enumeração |
| `/api/auth/recovery/generate-link` | `POST` | `DEC-02 = A+`: exige `gerenciamento_contas = 'alterar'` (`401`/`403`), rate limit `15/15min`, gera link único via `auth.admin.generateLink({ type: 'recovery' })` no servidor (zero acesso do líder às senhas) e grava `audit_logs` sem senha/token |
| `/api/auth/invites/accept` | `POST` | `DEC-02`: ativa convite existente (sem signup público!), rate limit `10/15min`, exige token (`>= 16`), e-mail real válido e senha (`>= 8` chars) |
| `/api/conference-forms/session` | `POST`/`DELETE` | Em modo `supabase` ignora `userId`/`role`/`stakeId`/`canManage` do cliente e deriva tudo de `resolveServerSession` + `conferencias` (`alterar` → `canManage`); rate limit `20/min` |
| `/api/notifications/push/subscribe` | `GET`/`POST`/`DELETE` | `GET` anônimo **não** expõe `subscriptionsCount` global; `POST`/`DELETE` exigem `resolveServerSession` (`401`) e bloqueiam `userId`/endpoint de outro usuário (`403`) |

---

## 3. Avaliação de MFA para Cargos Privilegiados

- Implementado em `evaluatePrivilegedMfaRequirement(session)`:
  - **Presidência / Secretário da Estaca (`role = 'estaca'`, `access_mode = 'geral'`):** `requiredForProduction = true`, exige `aal = 'aal2'` via **TOTP** (app autenticador) em produção.
  - **Demais perfis (Sumo Conselheiro, Líder de Unidade, Coordenação Missionária):** MFA recomendado/opcional (`requiredForProduction = false`).
- **Ativação no Supabase Staging/Prod:** habilitar TOTP em *Authentication → Multi-Factor Authentication* e exigir `aal2` em rotas administrativas críticas antes do cutover (`02.08` / `03.02`).

---

## 4. Integração de UI (`DEC-02`, `DEC-06`, "Permanecer conectado")

- [login/page.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/app/login/page.tsx): checkbox **"Permanecer conectado neste dispositivo"** (`rememberMe`, `localStorage` vs `sessionStorage`, `min-h-[44px]`), ocultação da dica `"Senha padrão: 1234"` em modo `supabase`, emissão de cookie `contagem_session` em modo `local` e autenticação via `/api/auth/login` em modo `supabase`.
- [auth-provider.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/components/auth-provider.tsx): leitura via `/api/auth/me` (modo `supabase`) ou `localStorage`/`sessionStorage` (modo `local`); `logout()` limpa ambos os storages, dispara `CLEAR_SHELL_CACHE` no SW e chama `/api/auth/logout` + `DELETE /api/conference-forms/session`.
- [esqueci-senha/page.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/app/esqueci-senha/page.tsx): aciona `POST /api/auth/recovery/request` em modo `supabase`.
- [access-switching.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/services/access-switching.ts): callbacks opcionais `{ onSessionUser, navigate }` para troca reativa Estaca ↔ Unidade sem reload completo (`DEC-06 = A`).
- [app/(app)/layout.tsx](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/app/(app)/layout.tsx): guarda defensiva impedindo `user.role !== 'estaca'` de permanecer em `/estaca/*`.

---

## 5. Evidências de validação

| Verificação | Resultado |
| --- | --- |
| `npm ci` (lockfile com `@supabase/supabase-js@2.121.0` e `@supabase/ssr@0.12.7`) | **`exit 0`** (`596` pacotes) |
| `npm audit` (total e `--omit=dev --audit-level=high`) | **`0` vulnerabilidades** |
| `npx tsc --noEmit` | **`0` erros** |
| `npm run lint` | **`0` erros / `10` avisos** pré-existentes |
| `npm run test:reference` (incl. `auth-authorization-02.04.test.ts` + contratos atualizados) | **`67/67`** (`13` suítes, `0` falhas) |
| `npm run test:logic` | **`748/748`** (`120` suítes, `0` falhas) |
| `npm run test:db` | **`6/6`** (`1` suíte, `0` falhas) |
| `npm run build` (`NODE_ENV=production`) | **`exit 0`** (Next.js 16.4.6 com `ƒ Proxy (Middleware)` + 6 rotas `/api/auth/*`) |
| `npm run test:e2e:local` | **`4/4`** OK |
| `node tests/reference/browser-pwa-offline-01.11.mjs` | **`5/5`** OK (`60` entradas seguras em cache) |
| `opengrep scan` (6 regras `ERROR`, 0 exclusões) | **`exit 0`** (`684` arquivos, `no findings`) |
| `gitleaks dir` / `gitleaks git` | **`exit 0`** (`no leaks found`) |

**Reversão local desta etapa:** `git reset --hard checkpoint-02.04-pre-auth` (ou `git revert <commit>`).

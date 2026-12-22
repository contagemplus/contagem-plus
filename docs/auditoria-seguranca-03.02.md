# 03.02 — Auditoria de segurança (banco, API e sessão — Free-Tier)

Este relatório documenta a auditoria prática e as correções aplicadas na etapa **`03.02`** sobre a arquitetura integrada gratuita (**Supabase Free**, **Vercel Hobby** e **GitHub Free**), usando exclusivamente dados sintéticos. Nenhum segredo ou dado pessoal é registrado aqui.

> **Nota de transparência:** nenhuma auditoria garante segurança absoluta. A auditoria automatizada sistemática e o reteste independente (incluindo OWASP ZAP em ambiente próprio autorizado) ocorrerão em **`03.10`**.

## 1. Achados confirmados e correções aplicadas (100% `$0`)

| ID | Gravidade | Achado confirmado | Correção aplicada |
|---|---|---|---|
| `SEC-03.02-01` | Alta | `/api/conference-forms` (`GET`/`POST`/`DELETE`) não validava pertencimento de `stakeId` contra o cookie administrativo (risco de IDOR cross-stake) nem `Sec-Fetch-Site` em mutações. | Adicionada checagem `expectedStakeId` em `upsertServerForm`, `deleteServerForm` e `deleteServerResponse` (`lib/server/conference-forms-store.ts`), filtro estrito em `GET`, rejeição `403` em `POST`/`DELETE` cross-stake e bloqueio CSRF (`isCrossSiteRequest`) + `Cache-Control: no-store` em `app/api/conference-forms/route.ts`. |
| `SEC-03.02-02` | Média | `/api/conference-forms/upload` não aplicava CSRF (`Sec-Fetch-Site`), rate limiting nem `Cache-Control: no-store`. | Adicionados `isCrossSiteRequest` (`403`), `checkRateLimit('cf-upload:' + ip, 20, 10m)` (`429` com `Retry-After`) e `Cache-Control: no-store` em `app/api/conference-forms/upload/route.ts`. |
| `SEC-03.02-03` | Alta | `/api/notifications/push/subscribe` (`POST`) permitia informar `stakeId`, `scope: 'estaca'` ou `unitId` divergentes da sessão autenticada. | Bloqueio `403` para `stakeId` diferente da sessão, `scope: 'estaca'` por conta de unidade e `unitId` sem acesso via `assertServerUnitAccess()`. Persistência grava sempre `resolved.session.stakeId`. |
| `SEC-03.02-04` | Média | `handleAuthLogout` sem guarda CSRF e `handleGenerateRecoveryLink` sem gate configurável de MFA TOTP (`aal2`). | Adicionada `isCrossSiteRequest` (`403`) em `handleAuthLogout` e gate `ENFORCE_PRIVILEGED_MFA === 'true'` (`MFA_REQUIRED`, `403` para `aal1`) em `handleGenerateRecoveryLink` (`lib/server/auth-handlers.ts`). |
| `SEC-03.02-05` | Média | Rate limiting de autenticação em memória não persiste entre *cold starts* serverless na Vercel Hobby. | Criado [`lib/server/distributed-rate-limit.ts`](../lib/server/distributed-rate-limit.ts) usando a tabela gratuita `public.rate_limit_buckets` no PostgreSQL (zero Redis/Upstash pago), com degradação segura para memória em modo local/sem `service_role`. Integrado em login, recuperação, link assistido e aceite de convite. |
| `SEC-03.02-06` | Média | Telas de ativação de convite e redefinição de senha validavam apenas `password.length < 6`. | Conectado `validatePasswordStrength()` (`lib/security/password-policy.ts`) em `app/convite/[token]/page.tsx` e `app/redefinir-senha/[token]/page.tsx` para paridade total cliente/servidor (compensando `Leaked Password Protection` indisponível no Supabase Free). |

## 2. Revisão do Supabase Staging (`ernnndqpnhwprorqiprs`)
- **Security Advisors (`get_advisors`):**
  - **0 erros.**
  - **`2 INFO` esperados:** `public.idempotency_keys` e `public.rate_limit_buckets` (tabelas server-only com RLS ativo e sem políticas para clientes — `0` exposição a `anon`/`authenticated`).
  - **`1 WARN` oficial `N/A`:** `auth_leaked_password_protection` (recurso exclusivo do Supabase Pro; compensado gratuitamente por `lib/security/password-policy.ts` + MFA TOTP `aal2` + rate limiting + RLS estrito).
- **Banco e RLS:** `45/45` tabelas com `ENABLE + FORCE RLS`, `167` políticas, `4/4` RPCs `SECURITY INVOKER`, `0` grants `anon`, seed 100% sintético (`non_synthetic_users = 0`).

## 3. Evidências de verificação automatizada
- `npx.cmd tsc --noEmit`: **0 erros**
- `npm.cmd run lint`: **0 erros**, `10` avisos pré-existentes
- `npm.cmd run test:reference`: **75/75 aprovados** (inclui `tests/reference/security-audit-03.02.test.ts` — 6/6)
- `npm.cmd run test:logic`: **748/748 aprovados**
- `npm.cmd run test:db`: **30/30 aprovados** (PostgreSQL real, 4 suítes)
- `npm.cmd run build`: **79/79 páginas geradas** (inclui `ƒ /auth/callback` e `ƒ Proxy (Middleware)`)
- `npm.cmd audit --audit-level=high`: **0 vulnerabilidades**
- `opengrep scan --config .github/security/opengrep-nextjs-security.yml --error`: **OK (0 achados)**
- `gitleaks git --no-banner --redact`: **50 commits verificados, 0 vazamentos**

## 4. Riscos residuais e próximos passos
- **Rate limiting distribuído ativo somente quando `SUPABASE_SERVICE_ROLE_KEY` for configurada manualmente no Preview/Produção** (sem a chave, degrada com segurança para memória local + limites nativos gratuitos do Supabase Auth).
- **MFA TOTP (`aal2`) enforcement (`ENFORCE_PRIVILEGED_MFA=true`):** pronto no servidor; manter ativação para quando as contas reais de liderança cadastrarem o autenticador em `04.01`/`04.04`.
- **Próxima etapa:** **`03.03` — Uploads, limites e prevenção de abuso** (incluindo migração opcional de uploads para bucket privado `conference-assets` e proteção das cotas gratuitas de `1 GB` Storage).

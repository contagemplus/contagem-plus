# 03.01 — Reversa e regressões da arquitetura integrada (Free-Tier)

Este relatório registra a atualização das especificações Reversa, a revisão de regressões/complexidade da arquitetura integrada (**GitHub Free**, **Supabase Free Staging** e **Vercel Hobby Preview**), a compatibilidade de callbacks (`Site URL` / *Redirect URLs*) e a validação da restrição permanente de gratuidade (`$0`).

## 1. Escopo e restrição permanente de gratuidade
- **Stack gratuita permanente:** Supabase Free (`ernnndqpnhwprorqiprs`), Vercel Hobby (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`) e GitHub Free (`contagemplus/contagem-plus`).
- **Política e limites:** documentados em [`docs/arquitetura-gratuita-e-limites.md`](./arquitetura-gratuita-e-limites.md) e fixados na Seção 9 de `.agents/rules/governanca-e-execucao-contagem-plus.md`.
- **`Leaked Password Protection`:** oficialmente **`N/A` no Supabase Free** (não bloqueia etapas nem exige upgrade); compensado por `lib/security/password-policy.ts` + MFA TOTP gratuito (`aal2`) + rate limiting + RLS estrito.

## 2. Atualizações nas especificações Reversa
- Novo adendo: [`_reversa_sdd/addenda/02.01-02.08-arquitetura-integrada.md`](../_reversa_sdd/addenda/02.01-02.08-arquitetura-integrada.md).
- Adendo V4 atualizado em [`_reversa_sdd/migration/handoff.md`](../_reversa_sdd/migration/handoff.md) com a restrição permanente de custo `$0`.

## 3. Compatibilidade de *Site URL* e *Redirect URLs* (Supabase Staging)
- Criado endpoint PKCE/OTP [`app/auth/callback/route.ts`](../app/auth/callback/route.ts) delegando para `handleAuthCallback()` em [`lib/server/auth-handlers.ts`](../lib/server/auth-handlers.ts):
  - Suporta `?code=...` (`exchangeCodeForSession`) e `?token_hash=...&type=...` com allowlist de tipos OTP.
  - Sanitização estrita `sanitizeRelativeRedirectPath()` bloqueando *Open Redirect* (`https://...`, `//...`, `\...`, caracteres de controle).
  - `Cache-Control: no-store` em todas as respostas de callback.
  - `handleRecoveryRequest()` e `handleGenerateRecoveryLink()` passam `${origin}/auth/callback?next=/login` como `redirectTo`.
- Compatível com *Redirect URLs* `https://contagem-plus-git-preview-0208-staging-contagem-plus.vercel.app/**` e `http://localhost:3000/**` configuradas pelo operador no Supabase Staging. *(Observação: `/auth/callback` e `password-policy.ts` estão validados localmente; publicação no Preview ocorrerá no próximo PR autorizado.)*

## 4. Evidências de testes e regressões (`HEAD` local + nuvem)

### 4.1 Verificações locais
| Verificação | Resultado |
|---|---|
| `npx.cmd tsc --noEmit` | **0 erros** |
| `npm.cmd run lint` | **0 erros**, `10` avisos pré-existentes |
| `npm.cmd run test:reference` | **69/69 aprovados** (inclui testes `7` senha forte e `8` `/auth/callback`) |
| `npm.cmd run test:logic` | **748/748 aprovados** |
| `npm.cmd run test:db` | **30/30 aprovados** (PostgreSQL real, 4 suítes) |
| `npm.cmd run build` | **79/79 páginas geradas** (inclui `ƒ /auth/callback` e `ƒ Proxy (Middleware)`) |
| `gitleaks git --no-banner --redact` | **48 commits verificados, 0 vazamentos** |

### 4.2 Verificações integradas em nuvem (Staging / Preview)
- **Vercel Preview (`https://contagem-plus-git-preview-0208-staging-contagem-plus.vercel.app`):**
  - `/login`: `200 OK`, sem `service_role`/`SUPABASE_SERVICE_ROLE_KEY`.
  - `/estaca`: redirecionamento `proxy.ts` para `/login` (painel protegido não exposto).
  - `/api/auth/me`: `401 Unauthorized` (`Cache-Control: no-store`).
  - `/manifest.json`: `200 OK`.
  - Runtime logs (30m): **`0` erros/fatais**.
  - Produção: **`0` deploys ativos** (`dpl_HRMmGFoWhWsgFo6xosq3HMzXoHGB` e `dpl_5HhbMoW7qyuRX378ZFfULC45i1Mx` ambos `CANCELED`).
- **Supabase Staging (`ernnndqpnhwprorqiprs`):** seed sintético intacto (`stakes=2`, `units=4`, `members=4`, `attendance_sessions=3`, `attendance_records=2`, `sync_idempotency_keys=0`, `non_synthetic_users=0`).

## 5. Prontidão para `03.02`
- Nenhuma regressão confirmada entre a versão local (`01.14`) e a arquitetura integrada (`02.08` + `03.01`).
- Nenhum refactor amplo (`untangle-codebase`) necessário.
- **Próximo passo técnico liberado:** `03.02` — auditoria de segurança de banco, API e sessão (100% Free-Tier, incluindo migração do rate limiting para `public.rate_limit_buckets` no Postgres e revisão de MFA TOTP `aal2`).

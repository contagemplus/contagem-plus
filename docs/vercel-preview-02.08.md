# 02.08 — Vercel Preview e configuração segura

Este documento registra a configuração, os controles de segurança, os ajustes de empacotamento e as evidências de smoke tests do ambiente **Preview (Staging)** do Contagem+ na Vercel. Nenhum segredo, token temporário ou dado pessoal é registrado aqui.

## 1. Identificação do ambiente

- **Equipe Vercel:** `Contagem Plus` (`slug`: `contagem-plus`, `id`: `team_6fWdb6Ok0kPrsIdyQ2OvEYlg`)
- **Projeto Vercel:** `contagem-plus` (`id`: `prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`)
- **Repositório GitHub vinculado:** `contagemplus/contagem-plus` (instalação GitHub App `196113763`, `repoId`: `1506982907`)
- **Branch de Preview validada:** `preview/02.08-staging`
- **URL de Preview (branch alias):** `https://contagem-plus-git-preview-0208-staging-contagem-plus.vercel.app`
- **Deployment Preview validado (`READY`):** `dpl_2Hwdji2xGpk7BWNJGiPvogwnzt2W` (commit `664129a`, `target: null` — estritamente Preview)
- **Banco de dados conectado (exclusivamente Staging sintético):** `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, região `sa-east-1`, São Paulo)

## 2. Proteção contra deploy automático em produção

- **Branch de produção (`main`) bloqueada por Ignored Build Step:**
  ```sh
  if [ "$VERCEL_ENV" = "production" ]; then echo "Production deploys blocked until stage 04.04/04.05"; exit 0; else exit 1; fi
  ```
- **Evidência ao vivo:** o deployment `dpl_HRMmGFoWhWsgFo6xosq3HMzXoHGB` (branch `main`, commit `59914a7`, `target: "production"`) foi **automaticamente cancelado** (`readyState: "CANCELED"`, `isRollbackCandidate: false`), com **0** builds de produção publicados.
- **Variáveis de produção:** `0` (`hiddenProductionEnvCount: 0`).
- **Domínios customizados automáticos:** desabilitados (`autoAssignCustomDomains: false`).

## 3. Runtime, região e controles de segurança

- **Framework:** `nextjs` (Next.js `16.4.6`, Turbopack, `ƒ Proxy (Middleware)` ativo)
- **Runtime Node.js:** alinhado para **`22.x`** (mesma versão do GitHub Actions CI em `.github/workflows/ci.yml`; padrão inicial da Vercel era `26.x`)
- **Região das funções serverless:** **`gru1` (São Paulo)**, alinhada à região `sa-east-1` do Supabase Staging para baixa latência
- **Deployment Protection (`ssoProtection`):** `all_except_custom_domains` (ativa — bloqueia acesso público anônimo com redirecionamento para autenticação Vercel SSO)
- **Proteções adicionais do projeto:**
  - `gitForkProtection: true`
  - `protectedSourcemaps: true`
  - `directoryListing: false`
  - `enablePreviewFeedback: false` e `enableProductionFeedback: false` (preserva a CSP estrita sem exigir `vercel.live`)
- **Observações de plano (Hobby):** build executado em máquina `2 cores, 8 GB`, retenção de runtime logs de 1 hora, uso exclusivo para Preview/Staging sintético.

## 4. Correção de `.vercelignore` descoberta no Preview

No primeiro build de Preview (`dpl_FsXsQRFaV7jsxvDwnZSo3JRvj7JA`, commit `559a442`), a regra sem barra inicial `supabase` em `.vercelignore` correspondeu também a `lib/supabase/{browser,config,server}.ts`, causando `Module not found: Can't resolve '@/lib/supabase/server'`.

- **Correção (`664129a`):** ancorados com `/` todos os diretórios exclusivos da raiz em `.vercelignore` (`/supabase`, `/out`, `/dist`, `/build`, `/artifacts`, `/backups`, `/exports`, `/Contagem-plus-prompts`, `/Contagem-plus-prompts V4`, `/docs`, `/prompts`, `/scratch`, `/scripts`, `/tests`, `/coverage`, `/playwright-report`, `/test-results`).
- **Proteção contra regressão:** adicionada asserção em `tests/reference/project-hygiene-01.13.test.ts` garantindo `/supabase` ancorado e ausência de linha `supabase` solta.
- **Resultado no build remoto (`dpl_2Hwdji2xGpk7BWNJGiPvogwnzt2W`):** `Removed 1095 ignored files defined in .vercelignore` (contra `1098` antes — preservando exatamente os 3 arquivos de `lib/supabase/`), build concluído com `READY` em `2m`.

## 5. Matriz de variáveis de ambiente

| Variável | Tipo | Preview | Production | Observação |
|---|---|---|---|---|
| `NEXT_PUBLIC_DATA_BACKEND` | `plain` | `supabase` | não definida | Ativa backend Supabase apenas no Preview |
| `NEXT_PUBLIC_SUPABASE_URL` | `plain` | `https://ernnndqpnhwprorqiprs.supabase.co` | não definida | Projeto Staging sintético (`sa-east-1`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `plain` | chave publicável (`sb_publishable_...`) | não definida | Protegida por RLS; segura no bundle cliente |
| `SUPABASE_SERVICE_ROLE_KEY` | `Secret` | manual (opcional) | não definida | **Nunca** expor em `NEXT_PUBLIC_` ou à IA |
| `CONFERENCE_FORMS_SECRET` | `Secret` | manual (opcional) | não definida | **Nunca** expor em `NEXT_PUBLIC_` ou à IA |

## 6. Guia manual do operador (itens fora da IA)

### 6.1 Segredos server-side opcionais no Preview (Vercel Dashboard)
Caso precise testar endpoints administrativos que dependem de `SUPABASE_SERVICE_ROLE_KEY` (ex.: `/api/auth/recovery/generate-link`) ou assinatura persistente de formulários (`CONFERENCE_FORMS_SECRET`):

1. Acesse **Vercel → Team `contagem-plus` → Project `contagem-plus` → Settings → Environment Variables**.
2. Adicione cada chave com **Environment = `Preview` exclusivamente** (desmarque `Production`) e **Type = `Secret`**.
3. Use apenas a chave do projeto **`contagem-plus-staging`** (`ernnndqpnhwprorqiprs`). Nunca cole credenciais em prompts, issues ou Git.
4. Após salvar, execute **Redeploy** do deployment de Preview.

### 6.2 Supabase Auth Staging (Dashboard)
1. Em **Supabase → `contagem-plus-staging` → Authentication → Providers / Attack Protection**, habilite **Leaked Password Protection** (aviso `WARN` reportado pelo Advisor de segurança).
2. Em **Authentication → URL Configuration**, manter `Site URL` e *Redirect URLs* configurados apenas para os ambientes de teste (`https://contagem-plus-git-preview-0208-staging-contagem-plus.vercel.app/**` e `http://localhost:3000/**`). A rota `/auth/callback` (`app/auth/callback/route.ts`, suporte PKCE `?code=...` e OTP `?token_hash=...&type=...` com proteção anti-Open Redirect) já é coberta pelo curinga `/**` e fica ativa no Preview após o próximo PR/sync da branch `preview/02.08-staging`.

## 7. Evidências de smoke tests, headers e integridade

### 7.1 Proteção anônima (Deployment Protection)
- `curl.exe -s -D - https://contagem-plus-git-preview-0208-staging-contagem-plus.vercel.app/login` → **HTTP `302 Found`** para `https://vercel.com/sso-api?...`, com `Strict-Transport-Security`, `X-Frame-Options: DENY` e `X-Robots-Tag: noindex`.

### 7.2 Smoke tests autenticados (via `web_fetch_vercel_url`)
| Rota | Resultado | Verificações |
|---|---|---|
| `/login` | `200 OK` | Interface de login Contagem+ renderizada; sem `service_role`/`SUPABASE_SERVICE_ROLE_KEY`; sem indicador de dev do Next.js |
| `/estaca` | `200 OK` (pós-redirect same-origin) | `proxy.ts` redirecionou usuário não autenticado para `/login` (painel da estaca não exposto) |
| `/api/auth/me` | `401 Unauthorized` | `{"error":"Autenticação necessária."}`, `Cache-Control: no-store` |
| `/manifest.json` | `200 OK` | Manifesto PWA válido (`Contagem+`, `pt-BR`, ícones configurados) |

### 7.3 Headers de segurança verificados em produção Preview
- `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://ernnndqpnhwprorqiprs.supabase.co; worker-src 'self' blob:; frame-src 'self' blob:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'` (**sem `unsafe-eval`**)
- `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options`: `nosniff`
- `X-Frame-Options`: `SAMEORIGIN`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=(), browsing-topics=()`
- `Cross-Origin-Opener-Policy`: `same-origin`
- `X-Robots-Tag`: `noindex`

### 7.4 Logs e integridade sintética
- **Runtime logs (`get_runtime_logs`, janela 30m):** `0` erros/fatais e `0` dados pessoais/segredos em log.
- **Supabase Staging (`ernnndqpnhwprorqiprs`):** contagens sintéticas inalteradas (`stakes=2`, `units=4`, `members=4`, `attendance_sessions=3`, `attendance_records=2`, `sync_idempotency_keys=0`, `non_synthetic_users=0`).

# 04.01 — Plano Operacional: Preparação do Ambiente de Produção (Vazio e Isolado)

> **Regra obrigatória:** todas as ações reais de Produção descritas neste guia são executadas **exclusivamente pelo operador autorizado, fora do alcance da IA**. A IA **não** possui acesso ao projeto de Produção, **não** recebe segredos, **não** executa deploy de produção e **não** importa dados reais nesta etapa.
>
> **Restrição permanente `$0` Free-Tier:** Supabase Free, Vercel Hobby (uso pessoal, voluntário e não comercial) e GitHub Free. Proibido ativar upgrades, assinaturas ou add-ons pagos.

---

## 1. Pré-requisitos Confirmados e Separação de Destino

### 1.1 Gates pré-`04.01` já concluídos
- **Etapa `03.12` aprovada:** [parecer-prontidao-etapa-04-03.12.md](./parecer-prontidao-etapa-04-03.12.md) (`0` falhas críticas/`High`, `100%` dos controles técnicos validados).
- **Governança LGPD preenchida e aprovada:** [governanca-lgpd-templates-03.09.md](./governanca-lgpd-templates-03.09.md) (**Estaca Contagem Brasil de Sião**, `0` placeholders `[PREENCHER]`, `node scripts/verify-pre-0401-gates.mjs --strict-prod` = `readyForProdStrict: true`).
- **Matriz de acesso e papéis aprovada:** [modelo_permissoes_papeis.md](./modelo_permissoes_papeis.md) e [autenticacao-autorizacao-02.04.md](./autenticacao-autorizacao-02.04.md).
- **Hardening estrutural concluído:** `proxy.ts` (`GET /api/health` livre sem DB), `supabase/config.toml` (`minimum_password_length = 10`, rotação de refresh token), `.github/dependabot.yml` removido (zero churn de builds automáticos), `SECURITY.md`, *Secret Scanning*, *Push Protection* e *Dependabot Alerts* ativos.
- **Validação sintética desta etapa (`04.01`):** `tests/db/production-readiness-04.01.test.ts` aplica as 7 migrations em PostgreSQL limpo (sem `seed.sql`) e valida `supabase/verify-prod-env-04.01.sql` retornando `"all_checks_ok": true`.

### 1.2 Separação inequívoca Staging × Produção

| Ambiente | Projeto Supabase | Branch / Alvo Vercel | Dados | Acesso da IA |
| --- | --- | --- | --- | --- |
| **Staging / Preview** | `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, `sa-east-1`) | `Preview` → `preview/02.08-staging` | **100% sintéticos** | Permitido (somente sintético) |
| **Produção (Etapa `04.01`)** | **`contagem-plus-prod`** *(novo projeto separado, `sa-east-1`)* | `Production` → **`BLOQUEADO`** até `04.04` | **Vazio (`0` linhas)** — sem `seed.sql` e sem dados reais nesta etapa | **PROIBIDO / ISOLADO** |

> **Atenção:** **NUNCA** reutilize `ernnndqpnhwprorqiprs` para dados reais e **NUNCA** execute `supabase/seed.sql` em Produção.

---

## 2. Passo 1 — Isolamento da Produção fora do alcance da IA (`MCP_ISOLATION_03_11`)

Escolha **uma** das opções abaixo antes de criar o projeto de Produção:

- **Opção A (Recomendada — máxima segurança):**
  1. Crie uma **2ª organização ou conta Supabase gratuita** exclusiva para `contagem-plus-prod` que **nunca** seja conectada ao `supabase_mcp` do Antigravity.
  2. Assim você continua usando a IA livremente no Staging sintético (`contagem-plus-staging`) sem nenhum risco de a IA enxergar ou tocar Produção.
- **Opção B (mesma conta):**
  1. No Antigravity → **Plugins / MCP**, desconecte `supabase_mcp` e `vercel-plugin_vercel` antes de criar/configurar `contagem-plus-prod`.
  2. Restrinja escopos de escrita do OAuth GitHub `contagemplus` quando não estiver revisando PRs de código.

**Regra permanente:** nunca cole `DATABASE_URL`, senha do banco, `SUPABASE_SERVICE_ROLE_KEY` de produção, tokens ou dados reais no chat, em arquivos do repositório ou em ferramentas externas.

---

## 3. Passo 2 — Criar Banco de Produção Vazio (Supabase Free `$0`) e Aplicar as 7 Migrations

1. No painel oficial do Supabase (`https://supabase.com/dashboard`), na organização isolada de Produção, clique em **New project**:
   - **Name:** `contagem-plus-prod`
   - **Plan:** **Free (`$0`)** *(note que o plano Free permite até 2 projetos ativos por org; se estiver na mesma org do Staging, Staging + Produção = 2/2)*
   - **Region:** **`South America (São Paulo) — sa-east-1`** *(baixa latência junto à Vercel `gru1`)*
   - **Database Password:** gere uma senha forte única (`>= 20` caracteres) e salve **exclusivamente** no seu cofre offline (gerenciador de senhas).
2. Aguarde o status ficar **`ACTIVE_HEALTHY`**.
3. **Aplique as 7 migrations versionadas na ordem exata** (NÃO use `seed.sql`!):
   1. `supabase/migrations/20261222000100_0203_core_schema.sql`
   2. `supabase/migrations/20261222000200_0203_rls_and_helpers.sql`
   3. `supabase/migrations/20261222000300_0203_transactional_rpcs_and_views.sql`
   4. `supabase/migrations/20261222000400_0206_persistent_idempotency.sql`
   5. `supabase/migrations/20261222000500_0207_transactional_integrity.sql`
   6. `supabase/migrations/20261222000600_0207_harden_attendance_rpc.sql`
   7. `supabase/migrations/20261222000700_0304_perf_indexes_and_rls_consolidation.sql`

   - **Via Supabase CLI (fora da IA, se instalado localmente):**
     ```powershell
     # Execute em terminal seguro fora do alcance da IA
     supabase login
     supabase link --project-ref <PROD_PROJECT_REF>
     supabase db push --include-seed=false
     ```
   - **Via SQL Editor (painel do Supabase):**
     Abra **SQL Editor → New query** em **`contagem-plus-prod`**, cole o conteúdo integral de **um arquivo por vez** na ordem `1 → 7` e clique em **Run** confirmando sucesso sem erros em cada um.

> **PROIBIÇÃO EXPLÍCITA:** **NUNCA** execute `supabase/seed.sql` em `contagem-plus-prod`. A base de Produção deve terminar a Etapa `04.01` completamente vazia (`0` usuários, `0` estacas, `0` membros, `0` frequências).

---

## 4. Passo 3 — Configurar Supabase Auth, Permissões e Storage em Produção

No painel do projeto **`contagem-plus-prod`**:

### 4.1 Authentication → Sign In / Providers & URL Configuration
- **Allow new users to sign up (`Enable Signups`):** **`OFF`** *(impede cadastro público; apenas o operador/liderança autorizada cria ou convida contas)*.
- **Confirm email:** **`ON`** (`enable_confirmations = true`).
- **Double confirm email changes:** **`ON`**.
- **Site URL:** `https://contagem-plus.vercel.app` *(HTTPS obrigatório — ou o domínio oficial definitivo, se houver)*.
- **Redirect URLs:** adicionar `https://contagem-plus.vercel.app/**`.

### 4.2 Authentication → Password / Sessions / MFA
- **Minimum password length:** **`10`** *(alinhado com `lib/security/password-policy.ts` e `supabase/config.toml`)*.
- **Password requirements:** letras minúsculas, maiúsculas, números e/ou símbolos.
- **JWT expiry:** **`3600`** segundos (`1` hora).
- **Refresh token rotation:** **`ON`** (`reuse interval: 10` segundos).
- **MFA (TOTP):** **`ON`** *(exigido como `aal2` para contas `estaca` / `geral`)*.
- **`Leaked Password Protection` (HIBP):** **`N/A` — indisponível no plano Supabase Free (`$0`)**. Não contrate upgrade; a compensação gratuita já está ativa via `lib/security/password-policy.ts`, MFA TOTP (`aal2`), rate limiting distribuído e `FORCE RLS`.

### 4.3 Storage → Buckets
- Confirme que o bucket **`conference-assets`** existe e está com:
  - **Public bucket:** **`OFF` (Private)**
  - **File size limit:** **`1.5 MiB`** (`1572864` bytes)
  - **Allowed MIME types:** `image/jpeg`, `image/png`, `image/webp`
  - **Políticas RLS em `storage.objects`:** `4` políticas (`conference_assets_select`, `insert`, `update`, `delete`) restritas a `authenticated`.

---

## 5. Passo 4 — Verificação SQL Expurgada Pós-Migration

1. No SQL Editor de **`contagem-plus-prod`**, cole e execute o conteúdo integral de [`supabase/verify-prod-env-04.01.sql`](../supabase/verify-prod-env-04.01.sql).
   *(É 100% somente-leitura e retorna apenas contagens e booleanos — zero dados pessoais e zero segredos.)*
2. Confirme que o JSON retornado mostra:
   - **`"all_checks_ok": true`**
   - `public_tables: 45`, `tables_without_rls: 0`, `tables_without_force_rls: 0`, `anon_public_table_grants: 0`
   - `public_views_total: 2`, `views_without_security_invoker: 0`, `views_readable_by_anon: 0`
   - `public_security_definer_funcs: 0`, `public_funcs_executable_by_anon: 0`, `private_secdef_executable_by_anon: 0`
   - `conference_assets_bucket_private_ok: true`, `conference_assets_policies: 4`, `storage_objects_count: 0`
   - `clean_empty_state`: **todos os valores = `0`** (`auth_users`, `user_profiles`, `stakes`, `units`, `members`, `attendance_sessions`, `attendance_records`, `sacramental_minutes`).
3. Abra **Advisors → Security Advisor** em **`contagem-plus-prod`**:
   - Esperado: **`0` erros críticos/altos**, `2 INFO` intencionais (`idempotency_keys`, `rate_limit_buckets` sem policy pública) e `1 WARN` esperado (`Leaked Password Protection` — `N/A` Free-Tier).

---

## 6. Passo 5 — Configurar Vercel Hobby (`$0`) mantendo o Acesso FECHADO até `04.04`

No painel da Vercel → projeto **`contagem-plus`** → **Settings → Environment Variables**:

Adicione as 4 variáveis **EXCLUSIVAMENTE no ambiente `Production`** *(desmarque `Preview` e `Development` para não misturar com o Staging!)*:

| Key | Value (de **`contagem-plus-prod`**) | Type | Environment |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_DATA_BACKEND` | `supabase` | `Config` | **`Production`** apenas |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<PROD_REF>.supabase.co` | `Config` | **`Production`** apenas |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `<PROD_PUBLISHABLE_KEY>` | `Config` | **`Production`** apenas |
| `SUPABASE_SERVICE_ROLE_KEY` | `<PROD_SECRET_KEY>` *(NUNCA `NEXT_PUBLIC_`)* | **`Secret`** | **`Production`** apenas |

*(Não defina `GEMINI_API_KEY` nem nenhum add-on pago.)*

### Travas obrigatórias mantendo Produção FECHADA aos usuários até o Piloto (`04.04`)
- **Ignored Build Step (`Settings → Git`):** **MANTENHA** o bloqueio ativo enquanto `04.01`–`04.03` estiverem em andamento:
  ```sh
  if [ "$VERCEL_ENV" = "production" ]; then echo "Production deploys blocked until stage 04.04/04.05"; exit 0; else exit 1; fi
  ```
- **Deployment Protection (`Settings → Deployment Protection`):** mantenha `ssoProtection` ativa.
- **Supabase Auth:** `Enable Signups = OFF` e `0` contas em `auth.users` (nenhum líder consegue acessar até `04.04`).
- **Headers / Segurança:** HTTPS obrigatório, `HSTS`, `CSP`, `X-Robots-Tag: noindex, nofollow, noarchive`, `X-Frame-Options: SAMEORIGIN` e Firewall WAF (`Rate limit auth endpoints`) ativos.

---

## 7. Passo 6 — Backup Inicial da Base Limpa, Custos (`$0`) e Monitoramento

Em um terminal PowerShell **fora do alcance da IA** (com `pg_dump` disponível no `PATH` e `DATABASE_URL` preenchida apenas em memória na sessão atual — **nunca** em argumentos de CLI nem em arquivos do repositório):

```powershell
# 1. Defina a connection string de Produção apenas na memória desta sessão (não grave em arquivo!)
$env:DATABASE_URL = Read-Host "Cole a DATABASE_URL de contagem-plus-prod (modo sessao)"

# 2. Gere o dump inicial da base limpa e o manifesto SHA-256 em cofre offline fora do workspace
node scripts/backup-restore-postgres.mjs backup --file "D:\CofreOffline\contagem-prod-0401-empty.dump" --apply

# 3. Valide integridade SHA-256 e RPO (<= 7 dias)
node scripts/backup-restore-postgres.mjs verify --file "D:\CofreOffline\contagem-prod-0401-empty.dump" --max-age-days 7

# 4. Limpe a variável da memória ao finalizar
Remove-Item Env:DATABASE_URL
```

### Limites `$0` Free-Tier e Monitoramento Contínuo
- **Supabase Free (`$0`):** até `500 MB` de banco (entra em *read-only* ao exceder), `1 GB` Storage, `5 GB` egress/mês, pausa após `7` dias sem tráfego (reativação manual *Restore/Unpause*, **sem** ping artificial), sem backup automático (backup semanal manual conforme [runbook-operacao-manutencao-free-tier.md](./runbook-operacao-manutencao-free-tier.md)).
- **Vercel Hobby (`$0`):** uso estritamente pessoal/voluntário/não comercial, `100 GB` Fast Data Transfer, `4 CPU-h/mês`, retenção de logs `1 h`.
- **GitHub Free (`$0`):** repositório público com `0` dados reais e `0` segredos, `Gitleaks` + `verify-public-repo-safety.mjs` obrigatórios no CI.
- **Health check (pós-liberação em `04.04`):** `GET /api/health` (`200 { "ok": true, "backend": "supabase" }`, sem consulta artificial ao banco).

---

## 8. Evidências Expurgadas Obrigatórias para Concluir `04.01`

Após concluir os Passos 1–6 fora do alcance da IA, devolva **apenas** o preenchimento abaixo (**sem** senhas, **sem** chaves, **sem** URL completa com credenciais e **sem** dados pessoais):

```text
[EVIDÊNCIA EXPURGADA — ETAPA 04.01]
- Data da execução: ____/____/2026
- Projeto Supabase Produção criado (nome / região / plano Free): contagem-plus-prod / sa-east-1 / Free ($0) — [ ] OK
- Isolamento MCP/IA (Opção A org separada OU Opção B MCP desconectado): [ ] OK (Opção ___)
- 7 migrations aplicadas em ordem (sem seed.sql): [ ] OK
- Auth configurado (Signups OFF, min senha 10, JWT 3600, rotation ON, MFA TOTP ON, Site URL HTTPS): [ ] OK
- Bucket conference-assets privado (1.5 MiB, 4 policies): [ ] OK
- Output resumido de verify-prod-env-04.01.sql ("all_checks_ok": true, 0 linhas operacionais): [ ] OK
- Security Advisor (0 erros; apenas 2 INFO + 1 WARN N/A Free): [ ] OK
- 4 variáveis de Production configuradas na Vercel (SUPABASE_SERVICE_ROLE_KEY como Secret): [ ] OK
- Produção permanece FECHADA aos usuários (Ignored Build Step ativo + 0 contas Auth): [ ] OK
- Backup inicial limpo + verify SHA-256 ok: [ ] OK (idade: ___ dias, SHA-256 prefixo 12 chars: ____________)
- Confirmação de teto $0 e uso não comercial Vercel Hobby: [ ] OK
```

Somente após receber e conferir essas evidências expurgadas marcamos **`[x] 04.01`** e solicitamos sua autorização explícita para iniciar a **Etapa `04.02`** (importação controlada de dados reais).

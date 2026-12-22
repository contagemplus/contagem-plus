# Etapa 03.06 — Infraestrutura, Backup e Monitoramento (Free-Tier `$0`)

- **Data:** 2026-12-22
- **Escopo:**
  1. Correção dos 4 warnings acionáveis de ESLint remanescentes da `03.05` (`10 → 6`, restando apenas 6 `<img>` intencionais para evitar consumo de cota de Image Optimization do Vercel Hobby).
  2. Conclusão integral da etapa `03.06`: ambientes, HTTPS, segredos, política de pausa/backup do Supabase Free, ferramenta segura de backup/restauração, ensaio real de restauração isolada (RPO/RTO), logs redigidos, auditoria, health check sem ping artificial e avaliação de serviços externos.
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Nenhum serviço pago contratado, nenhum ping artificial para contornar pausa de 7 dias, nenhum deploy em produção e nenhum dado real.

---

## 1. Inventário de Ambientes, HTTPS e Segredos

| Ambiente | Provedor / Região | HTTPS / Isolamento | Gestão de Segredos |
| --- | --- | --- | --- |
| **Local (Dev/Testes)** | Windows + PGlite em memória | Localhost (`127.0.0.1`), dados 100% sintéticos | `.env.local` fora do Git; `gitleaks` no CI |
| **Staging (Banco/Auth/Storage)** | Supabase Free `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, **`sa-east-1`**) | `ssl = on`, `45/45` tabelas com `FORCE RLS`, bucket `conference-assets` privado | Zero credenciais no cliente; `service_role` apenas server-side |
| **Preview (App/APIs)** | Vercel Hobby `contagem-plus` (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`, **`gru1`**, `Node 22.x`) | HTTPS automático + `ssoProtection: all_except_custom_domains` | `3` vars `plain` apenas em `preview`; `0` em `production` |
| **Produção** | **Inexistente (bloqueado até `04.01+`)** | Guarda `commandForIgnoringBuildStep` bloqueando `VERCEL_ENV=production` (**6× `CANCELED`** até PR #6) | Nunca conectado ao agente de IA |

---

## 2. Diagnósticos Reais Consultados (MCP Somente Leitura)

### 2.1 Supabase Staging (`ernnndqpnhwprorqiprs`)
- **Uso de banco:** **`14,94 MB` / `500 MB`** (**`2,99%`** da cota gratuita).
- **Objetos:** `45` tabelas em `public`, `7` migrations aplicadas (`0203_core_schema` até `0304_perf_indexes_and_rls_consolidation`), `1` bucket privado (`conference-assets`, `0` objetos).
- **Logs disponíveis (`query_logs`, retenção de 1 dia no Free):** `postgrest_logs` (`106`), `postgres_logs` (`46`), `auth_logs` (`41`), `pgbouncer_logs` (`39`), `edge_logs` (`10`), `realtime_logs` (`6`).
- **SSL:** `on` · **Engine:** `PostgreSQL 17.12`.

### 2.2 Vercel Preview (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`)
- **Runtime:** `Node 22.x`, região `gru1` (São Paulo, mesma região do Supabase Staging).
- **Proteção:** `ssoProtection: all_except_custom_domains`; firewall padrão da plataforma (DDoS automático); zero regras customizadas pagas.
- **Erros em runtime:** **`0`** (`get_runtime_errors`).
- **Telemetria externa paga:** `webAnalytics` desativado; nenhum Log Drain pago habilitado.

---

## 3. Política de Pausa (7 Dias) e Backup no Supabase Free

- **Sem ping artificial:** o projeto **não** executa crons ou health checks batendo no banco para contornar a pausa automática após 7 dias de inatividade. O novo endpoint `GET /api/health` (`app/api/health/route.ts`) responde apenas status da aplicação (`no-store`, rate limit `60/min`) **sem tocar no banco**.
- **Continuidade suportada pelo provedor:** em uso dominical contínuo, o projeto permanece ativo naturalmente. Se pausado por férias/inatividade prolongada, o operador autorizado reativa manualmente no painel oficial (**Restore / Unpause**).
- **Estratégia gratuita de backup (sem PITR/backup automático no Free):**
  1. Backup semanal manual do banco pelo operador autorizado (fora da IA) usando `scripts/backup-restore-postgres.mjs backup --file <dump> --apply` (lê `DATABASE_URL` exclusivamente via env, gera arquivo `pg_dump --format=custom` + manifesto `.sha256.json`).
  2. Exportação JSON unificada pela interface do Contagem+ armazenada fora do workspace e do Git (conforme `docs/guia-backup-e-restauracao-local.md`).
  3. **Trava anti-acidente no CLI:** `restore` exige `--confirm-isolated-target`, valida checksum SHA-256 obrigatório antes de executar `pg_restore` e bloqueia hostnames com `prod` / `production` / `producao`.

---

## 4. Evidência Real de Restauração Isolada, RPO e RTO

Executado em `tests/db/backup-restore-rehearsal-03.06.test.ts` com **duas instâncias PostgreSQL reais (PGlite) completamente separadas** (`dbSource` → backup SHA-256 → `dbRestored` limpa):

- **Resultado medido:** `[RESTORE 03.06] backupMs=100.4ms | restoreMs=4118.6ms | bytes=18926 | sha256=58b647a2081e | tables=45 | parity=100%`
- **Integridade pós-restauração validada:**
  - Contagens idênticas em todas as `45` tabelas de `public` + `auth.users` e totais de presença/visitantes idênticos.
  - `45/45` tabelas com `FORCE RLS`, políticas e índices preservados.
  - Segurança pós-restauração comprovada: `anon` bloqueado (`42501`), cross-stake (`presB`) bloqueado, cross-unit (`liderA1 → A2`) bloqueado, trigger endurecido `trg_retroactive_permissions_guard_consume` bloqueando adulteração (`42501`) e RPC `consume_rate_limit_bucket` operacional e exclusiva de `service_role`.
- **Estimativas realistas para operação gratuita (Produção futura):**
  - **RPO:** até **7 dias** com backup semanal manual (ou **<= 24 h** se o operador executar backup diário em fins de semana de conferência).
  - **RTO:** **30–60 minutos** (tempo humano de Provisionar/Selecionar projeto isolado + validar SHA-256 + `pg_restore` + checagem de totais e RLS).
- **Lacunas conhecidas do plano Free (explicitamente aceitas):** sem backup automático diário, sem PITR e retenção curta de logs (Supabase `1 dia`, Vercel `1 hora`). Mitigação: `public.audit_logs` persistente no banco + backups manuais versionados pelo operador fora do Git.

---

## 5. Logs Redigidos, Auditoria e Monitoramento Gratuito

- **`lib/server/safe-logger.ts`:** redige JWTs, `Bearer`, chaves `sb_secret_`/`sbp_`/`ghp_`, senhas em URIs Postgres, e-mails (`***@***.***`) e chaves sensíveis em JSON/query string, truncando mensagens a `512` chars.
- **Todas as 8 chamadas `console.error` cruas** em `app/api/conference-forms/**` foram substituídas por `logServerError(...)`.
- **Auditoria persistente:** eventos sensíveis (ex.: `RECOVERY_LINK_GENERATED`, alterações de permissão/reorganização) ficam registrados em `public.audit_logs` (append-only para `authenticated`).
- **Runbook semanal do operador (produção futura — `$0`):**
  1. Verificar `GET /api/health` (`200 ok: true`).
  2. Conferir painel Supabase (uso de banco `< 400 MB / 500 MB`, storage `< 800 MB / 1 GB`, egress `< 4 GB / 5 GB`, status `ACTIVE_HEALTHY`).
  3. Conferir painel Vercel (`0` erros 5xx na janela de 1 h, consumo abaixo dos limites Hobby).
  4. Executar backup manual `pg_dump` + conferir `.sha256.json` em cofre offline fora do workspace/Git.
  5. Uma vez por mês, executar restauração de teste em instância isolada (nunca sobre produção).

---

## 6. Avaliação de Serviços Externos (Sem Contratação)

| Serviço / Controle | Decisão | Justificativa |
| --- | :---: | --- |
| **Cloudflare / WAF externo** | `N/A` | Vercel Hobby já inclui mitigação DDoS automática e `ssoProtection` no Preview; não há domínio customizado nem abuso ativo que justifique proxy externo agora. |
| **Proteção contra bypass de origem** | `N/A` | Aplicável somente quando há proxy reverso externo (ex.: Cloudflare) à frente da Vercel; hoje o tráfego entra direto na Edge da Vercel. |
| **Doppler / Infisical** | `N/A` | Há apenas `3` variáveis não secretas no Preview; GitHub Secrets + env vars da Vercel cobrem gratuitamente sem novo fornecedor externo. |
| **Log Drains / Datadog / Sentry pago** | `N/A` | Proibido pelo teto `$0`; coberto por `safe-logger.ts` + `public.audit_logs` + checagem operacional gratuita. |

---

## 7. Matriz de Responsáveis

| Ação | Responsável | Acesso à IA? |
| --- | --- | :---: |
| Código, CI, testes, PRs, docs e validações sintéticas | Engenharia / GitHub Actions | Sim (apenas sintético) |
| Execução de `pg_dump` / `pg_restore` real, cofre offline de backups, Unpause manual, liberação de produção | Operador autorizado da estaca | **Não** (fora da IA) |

---

## 8. Correção de Warnings ESLint da `03.05` e Endurecimento de Riscos (`03.06`)
- **ESLint `0 errors, 0 warnings` (reduzido de `10` → `6` → `0`):**
  - `app/convite/[token]/page.tsx` e `app/redefinir-senha/[token]/page.tsx`: `window.location.assign('/login')` → `router.push('/login')`.
  - `app/(app)/estaca/sumo/conferencias/[id]/frequencia/page.tsx`: dependências primitivas estáveis no `useEffect`.
  - `app/(app)/unidade/perfil/editar/client.tsx`: `isMissionaryOnly` incluído nas dependências do `useEffect`.
  - Os `6` `<img>` restantes (`confirmacoes/page.tsx`, `PublicConferenceFormClient.tsx`, `ConferenceFormBuilderSheet.tsx`) foram migrados para `<Image unoptimized />` de `next/image`, zerando os warnings sem consumir cota de Image Optimization do Vercel Hobby.
- **Verificação automática de backup e RPO (`verify`):** adicionado subcomando `node scripts/backup-restore-postgres.mjs verify --file <dump> --max-age-days 7` validando existência, tamanho `> 0`, checksum SHA-256 e frescor alinhado ao RPO semanal.
- **Auditoria persistente ampliada:** `handleAcceptInvite` em `lib/server/auth-handlers.ts` agora registra `INVITE_ACCEPTED` em `public.audit_logs` (sem e-mail, senha ou token) de forma best-effort, compensando a retenção curta de logs do plano Free.

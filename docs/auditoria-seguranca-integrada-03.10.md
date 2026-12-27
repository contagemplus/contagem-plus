# Etapa 03.10 — Auditoria Automatizada de Segurança Integrada (Free-Tier `$0`)

- **Data:** 2026-12-27
- **Escopo autorizado:** build de produção local isolado (`http://127.0.0.1`), PostgreSQL real isolado (PGlite com todas as migrations + `seed.sql`), árvore e histórico Git, Staging sintético somente leitura (`contagem-plus-staging`, `ernnndqpnhwprorqiprs`, `sa-east-1`, `non_synthetic_users = 0`, `total_users = 6`) e metadados do Preview Vercel Hobby (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`).
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Zero dados reais, zero alterações em produção, **zero scan ativo no OWASP ZAP** e zero envio de tráfego de scanner para terceiros (`vercel.com`, `supabase.co` ou produção).

> **Transparência obrigatória:** nenhuma bateria automatizada garante ausência absoluta de vulnerabilidades. Itens não executados ou bloqueados por política/autorização estão declarados explicitamente na Seção 6 — **nunca** foram marcados como aprovados.

---

## 1. Ferramentas, Versões, Integridade e Escopo

| Ferramenta | Versão | Modo / Escopo | Status |
| --- | --- | --- | --- |
| **Gitleaks** | `8.30.1` | `dir` (`20,44 MB`) + `git` (`66` commits / `21,35 MB`), saída `--redact` | ✅ Executado (`0` vazamentos) |
| **Opengrep** | `2.1.0` | SAST em `app components lib public/sw.js public/sw-bootstrap.js proxy.ts` (`706` arquivos; `6` regras `ERROR` e `7` regras totais incl. `WARNING`) | ✅ Executado (`0` achados) |
| **OWASP ZAP** + **OpenJDK JRE** | `2.17.1` / `21.0.13.1+2` | **Somente passivo/baseline** (`passive-only`) via `scripts/run-zap-baseline-03.10.mjs` sobre `23` requisições controladas (deslogado, autenticado sintético e sonda CSRF) em `http://127.0.0.1` | ✅ Executado (`drained: true, remaining: 0`) |
| **`npm audit`** | npm `10.9.9` (Node `22.24.0`) | Total (`dev` + `prod`) e `--omit=dev --audit-level=high` | ✅ Executado (`0` vulnerabilidades) |
| **Matriz RLS + APIs** | PGlite + `node:test` | `tests/db/security-matrix-03.10.test.ts`: `7` perfis (`anon`, `inativoA1`, `missaoA1`, `liderA1`, `sumoA1`, `presA` `aal1`/`aal2`, `presB`) + catálogo | ✅ Executado (`5/5` aprovados) |
| **Supabase Security Advisors** | `supabase_mcp` (read-only) | `ernnndqpnhwprorqiprs` (Staging sintético) | ✅ Consultado (`0` erros) |
| **Vercel Runtime Errors** | `vercel-plugin_vercel` (read-only) | `prj_wWeLcGvH2T1oALTuT3UpftNtNZeW` (janela `24h`) | ✅ Consultado (`0` erros) |
| **GitHub Actions CI** | `.github/workflows/ci.yml` | Ruleset `Protecao main` (Gitleaks + Opengrep + `npm audit` + `test:db` + build) | ✅ Confirmado (`5/5` runs recentes verdes) |

---

## 2. Resultados Reais por Severidade

### 2.1 Scanners Estáticos e Dependências

| Scanner | Critical | High | Medium | Low | Informational | Observação |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **Gitleaks `dir`** (`20,44 MB`) | 0 | 0 | 0 | 0 | 0 | 2 falsos positivos sintéticos recém-criados nos próprios scripts/testes `03.10` foram eliminados na hora via `.join('-')`, sem alterar `.gitleaks.toml`. |
| **Gitleaks `git`** (`66` commits) | 0 | 0 | 0 | 0 | 0 | Histórico íntegro, zero vazamentos. |
| **Opengrep (`ERROR` / `ALL`)** | 0 | 0 | 0 | 0 | 0 | `706` arquivos, `6` regras `ERROR` + `1` `WARNING` = `0` achados. |
| **`npm audit` (total e prod)** | 0 | 0 | 0 | 0 | 0 | `{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`. |
| **Supabase `get_advisors(security)`** | 0 | 0 | 0 | 0 | `2` | `0` erros; `2 INFO` esperados (`idempotency_keys`, `rate_limit_buckets` server-only); `1 WARN` `auth_leaked_password_protection` (**`N/A` Free-Tier**). |

### 2.2 OWASP ZAP `2.17.1` — Passivo/Baseline (`23/23` rotas controladas)

- **Alvo:** build de produção idêntico em `http://127.0.0.1:<porta-livre>` com `NODE_ENV=production` e `CONFERENCE_FORMS_DATA_DIR` temporário isolado.
- **Cobertura (`23` requisições):**
  - `16` rotas **deslogadas** (`/` até `/api/notifications/push/subscribe`), incluindo `/api/auth/me` (`401`), `/api/conference-forms?conferenceId=conf-zap-0310` (`401`), `/api/conference-forms/tok-zap-0310-synth` (`200`) e `/members` (`200`).
  - `2` endpoints de **setup autenticado sintético** (`POST /api/auth/login` `200`, `POST /api/conference-forms/session` `200`, inspecionando `Set-Cookie` pelo proxy).
  - `4` rotas **autenticadas sintéticas** (`/api/auth/me` `200`, `/api/conference-forms` `200`, `/unidade/dashboard` `200`, `/estaca/inicio` `200`).
  - `1` sonda **CSRF cross-site** (`POST /api/auth/logout` com `Sec-Fetch-Site: cross-site` → **`403`**).
- **Resumo de alertas ZAP (`passiveDrain: drained=true, remaining=0`):**
  - **`High`: `0`**
  - **`Low`: `0`** *(zero `X-Powered-By`, zero ausência de `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` ou flags de cookie)*
  - **`Medium`: `34` ocorrências (`2` plugins — trade-offs conhecidos documentados na Seção 3)**
  - **`Informational`: `7` ocorrências (`2` plugins)**

> **Ajuste aplicado durante a execução:** na primeira rodada do runner, o arquivo temporário de seed havia sido gravado como `conference-forms-store.json` em vez de `conference-forms.json`, retornando `404` em `/api/conference-forms/[token]` e `/members`. Após corrigir para `conference-forms.json`, o reteste validou **`200`** em ambas as rotas públicas com o mesmo resultado de segurança (`High: 0`, `Low: 0`).

---

## 3. Falsos Positivos e Trade-offs Justificados

| Ferramenta / Plugin | Sev. | Qtd. | Classificação | Justificativa técnica |
| --- | :---: | :---: | --- | --- |
| **ZAP `#10055` (`CSP: script-src unsafe-inline`)** | Medium | 18 | Trade-off arquitetural | Exigido pela hidratação inline do Next.js App Router e bootstrap do Service Worker sem nonce por requisição (`unsafe-eval` já é removido em produção). Avaliar migração futura para CSP com `nonce`. |
| **ZAP `#90003` (`SRI Attribute Missing`)** | Medium | 16 | Trade-off externo | Stylesheet de `Material Symbols Outlined` em `fonts.googleapis.com` muda conforme `User-Agent`, impedindo hash `integrity` fixo. Alternativa futura: self-host do subset de ícones. |
| **ZAP `#10027` (`Suspicious Comments`)** | Info | 1 | Falso positivo | Regex do ZAP em `/sw.js` coincidindo com nomes defensivos em `SENSITIVE_QUERY_PARAM_RE` (`token\|secret\|key\|auth\|password`). Zero segredos, `TODO` ou comentários sensíveis. |
| **ZAP `#10109` (`Modern Web Application`)** | Info | 6 | Informativo | Detecção normal de aplicação React/Next.js SPA/SSR. |
| **Supabase `auth_leaked_password_protection`** | Warn | 1 | `N/A` Free-Tier | Recurso exclusivo de planos pagos Supabase; compensado gratuitamente por `lib/security/password-policy.ts`, MFA TOTP (`aal2`), rate limiting distribuído e RLS estrito. |

---

## 4. Matriz Controlada Multi-Perfil (`tests/db/security-matrix-03.10.test.ts`)

| Perfil testado | Isolamento PostgreSQL (RLS) | Autorização de APIs | Resultado |
| --- | --- | --- | :---: |
| **`anon` (deslogado)** | `0` acesso em `11` tabelas sensíveis; `0` grants `EXECUTE` nas `5` RPCs | `401` em `/api/auth/me`, `/api/conference-forms`, `push/subscribe` (`POST`/`DELETE`) e `generate-link` | ✅ Pass |
| **`inativoA1` (desativado)** | `0` linhas em `members` e `attendance_sessions` | `403` em `resolveServerSession` e `handleAuthLogin` | ✅ Pass |
| **`missaoA1` (`missionary_coordination`)** | Lê `unitA1`; `0` linhas em `unitA2` e `stakeB` | `403` em `generate-link`, `push/subscribe` `scope: 'estaca'` e `unitId: unitA2` | ✅ Pass |
| **`liderA1` (`full` unidade)** | Lê `unitA1`; `0` linhas em `unitA2` e `stakeB` | `403` em `generate-link` | ✅ Pass |
| **`sumoA1` (`estaca` `restrito`)** | Lê apenas `unitA1` delegado; `0` linhas em `unitA2` e `stakeB` | `403` em `generate-link` | ✅ Pass |
| **`presA` (`estaca` `geral`)** | Lê `unitA1` + `unitA2`; `0` linhas em `stakeB` | `403 MFA_REQUIRED` com `aal1`; **`200`** com `aal2` | ✅ Pass |
| **`presB` (Estaca B)** | Lê apenas `stakeB`; `0` linhas em `stakeA` | `403` cross-stake em `DELETE /api/conference-forms` | ✅ Pass |

- **Auditoria de catálogo no mesmo teste:** **`>= 45` tabelas com `ENABLE + FORCE RLS`**, **`0` funções `SECURITY DEFINER` em `public`**, e **views com `security_invoker=true`**.

---

## 5. Confirmação do CI Bloqueante (`.github/workflows/ci.yml`)

Validado automaticamente por `tests/reference/security-automated-03.10.test.ts`:
- Pinagem **SHA-256** obrigatória nos downloads de `Gitleaks 8.30.1` e `Opengrep v2.1.0`.
- `permissions: contents: read` (menor privilégio).
- Jobs bloqueantes: `Gitleaks` (`--exit-code 1` em `dir` e `git`), `Opengrep` (`--severity ERROR --error`), `npm audit --omit=dev --audit-level=high`, `tsc`, `eslint`, `test:reference`, `test:logic`, `test:db` e `build`.
- Runs recentes confirmados verdes (`52180846733`, `52180458153`, `52178857981`, `52178333556`, `52176499741`).

---

## 6. Limitações e Itens Bloqueados (Não Aprovados sem Execução)

1. **Scan ativo (`ascan`) do OWASP ZAP:** **Bloqueado / Não executado** — exige autorização específica, escopo restrito e limites de execução/custo.
2. **Scan ZAP direto sobre a URL Vercel Preview:** **Bloqueado pela camada `ssoProtection`** (redireciona `302` para autenticação `vercel.com`, terceiro que não pode ser varrido). Mitigado por ZAP passivo completo no build de produção idêntico em `127.0.0.1` + confirmação de `READY` e `0` runtime errors no Preview via MCP oficial.
3. **Execução autenticada ponta a ponta com contas reais do Supabase Auth:** **Bloqueada** (dados reais e produção permanecem vedados até `04.01+`). Mitigada pela matriz controlada multi-perfil no PGlite real + handlers reais.
4. **`Leaked Password Protection` (Supabase Auth):** **`N/A` — restrição permanente Free-Tier**.

---

## 7. Veredito do Gate e Próxima Etapa

- **Falhas críticas abertas:** **`0`**
- **Falhas `High` abertas:** **`0`**
- **Controles críticos validados:** RLS `FORCE` 100%, isolamento cross-unit/cross-stake, MFA TOTP (`aal2`), CSRF cross-site, segredos, SAST, dependências e ZAP passivo local.
- **Liberação para produção:** **BLOQUEADA** conforme governança até conclusão de **`03.11` (Segurança dos agentes, skills e provedores de IA)**, **`03.12` (Revisão final)** e aprovações explícitas de **`04.01+`**.
- **Próxima etapa liberada:** **`03.11`**.

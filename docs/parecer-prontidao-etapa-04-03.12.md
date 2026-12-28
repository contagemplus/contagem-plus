# Parecer de Prontidão para a Etapa 04 — Etapa `03.12` (Revisão Final e Liberação Controlada)

- **Data:** `2026-12-27`
- **Branch / Base:** `feat/03.12-final-readiness-review` (checkpoint pré-revisão `checkpoint-03.12-pre-review` sobre `main` `5724778`)
- **Restrição permanente:** **custo `$0` Free-Tier** (Supabase Free, Vercel Hobby uso pessoal/não comercial, GitHub Free)
- **Escopo:** revisão final somente leitura dos ambientes remotos + simulação dominical sintética + baterias de testes, build e segurança locais. **Zero deploy em produção, zero dados reais, zero `git push`.**

---

## 1. Veredito de Prontidão

> **PARECER: `PRONTO COM PRÉ-REQUISITOS MANUAIS` PARA INICIAR `04.01` SOMENTE APÓS AUTORIZAÇÃO EXPRESSA DO RESPONSÁVEL.**
>
> **Produção e importação de dados reais permanecem `BLOQUEADAS`.** A aprovação desta etapa `03.12` **não** autoriza: (a) criação/ativação de produção (`04.01`), (b) importação de dados reais (`04.02`), (c) abertura ao piloto (`04.04`) ou definitiva (`04.05`), nem (d) envio ao GitHub (`git push`).

- **Falhas críticas abertas:** **`0`**
- **Falhas `High` abertas:** **`0`**
- **Controles técnicos críticos validados:** **`100%`** (`FORCE RLS`, isolamento cross-unit/cross-stake, MFA TOTP `aal2`, CSRF cross-site, política gratuita de senhas, idempotência/OCC, backup/restore isolado, segredos, SAST, dependências, ZAP passivo e higiene IA).

---

## 2. Matriz Consolidada de Evidências Obrigatórias

| Gate / Etapa | Evidência principal | Status | Resultado observado |
| --- | --- | :---: | --- |
| **`02.05` — Importador transacional** | [`docs/persistencia-e-migracao-02.05.md`](./persistencia-e-migracao-02.05.md) + `tests/db/migration-rehearsal-02.05.test.ts` + `tests/db/sunday-readiness-03.12.test.ts` | ✅ Executado | `dryRun: true` com `ROLLBACK` real, reconciliação `matched: true`, `mismatches: []`, bloqueio de segredos em CLI (`--db-url`/`--password`/`--token`), `--confirm-target` obrigatório, relatório agregado sem PII. |
| **`02.07` — Integridade transacional** | [`docs/integridade-transacional-02.07.md`](./integridade-transacional-02.07.md) + `tests/db/transactional-integrity-02.07.test.ts` | ✅ Executado | `4` RPCs `SECURITY INVOKER` (`search_path=''`), `0` `SECURITY DEFINER` em `public`, OCC `40001`, idempotência persistente (`22023` em payload adulterado), prevenção de deadlock em reorganização. |
| **`03.06` — Backup, restore e monitoramento** | [`docs/infraestrutura-backup-monitoramento-03.06.md`](./infraestrutura-backup-monitoramento-03.06.md) + `scripts/backup-restore-postgres.mjs` + `tests/db/backup-restore-rehearsal-03.06.test.ts` | ✅ Executado | Restauração isolada PGlite→PGlite com `parity=100%`, `45/45 FORCE RLS`, SHA-256 verificado, RPO semanal `<= 7d`, RTO `30–60 min`, `GET /api/health` sem ping artificial ao banco, `safe-logger.ts`, `ESLint 0/0`. |
| **`03.07` — PWA e validação mobile** | [`docs/pwa-design-mobile-03.07.md`](./pwa-design-mobile-03.07.md) + `scripts/audit-pwa-mobile-03.07.mjs` | ✅ Executado (emulado) | `28/28` combinações (`320/360/390/430px`), `0` overflow, `0` console/runtime errors, `touchTargetWarnings: []`, SW `v4`, `/auth/` bloqueado, `CLEAR_SHELL_CACHE` OK, fallback `/offline.html` real. **Aparelhos físicos Android/iOS pendentes.** |
| **`03.08` — Carga com k6** | [`docs/teste-de-carga-k6-03.08.md`](./teste-de-carga-k6-03.08.md) + `tests/db/load-integrity-03.08.test.ts` | ✅ Executado (local) | `10`, `30` e `100 VUs` = `PASS` (`100 VUs`: `writeP95 1.684 ms`, `227,84 req/s`, `1.214/1.214` writes íntegros, `429` + `Retry-After` OK). Persistência Supabase multi-instância em `conference_confirmation_*`. `1.000 VUs` = `N/A`. |
| **`03.09` — Privacidade e LGPD** | [`docs/auditoria-privacidade-lgpd-03.09.md`](./auditoria-privacidade-lgpd-03.09.md) + [`docs/governanca-lgpd-templates-03.09.md`](./governanca-lgpd-templates-03.09.md) | ✅ Técnico / ⏳ Jurídico | `X-Robots-Tag`, `HSTS`, `no-store`, redação CPF/telefone/notas em logs, `< 18` excluídos do autocomplete público, expurgo `D+1`, `audit-log.ts`. **Validação jurídica pelo controlador pendente.** |
| **`03.10` — Scanners e matriz 7 perfis** | [`docs/auditoria-seguranca-integrada-03.10.md`](./auditoria-seguranca-integrada-03.10.md) + `scripts/run-zap-baseline-03.10.mjs` + `tests/db/security-matrix-03.10.test.ts` | ✅ Executado | `Gitleaks 8.30.1` (`0`), `Opengrep 2.1.0` (`0`), `npm audit` (`0`), **OWASP ZAP `2.17.1` passivo** (`23/23` rotas, `High: 0`, `Low: 0`, **`Medium: 18` — `#90003` zerado após self-host de ícones**), matriz 7 perfis `5/5`. **Scan ativo (`ascan`) bloqueado.** |
| **`03.11` — Agentes, skills e MCPs** | [`docs/auditoria-agentes-ia-03.11.md`](./auditoria-agentes-ia-03.11.md) + `scripts/verify-ai-workspace-hygiene-03.11.mjs` | ✅ Executado | `65` skills e `3` regras auditadas, `.data/` residual ausente, isolamento total em `os.tmpdir()`, gate de higiene `ok: true`, runbook de revogação pré-`04.01` pronto. |
| **CI GitHub Actions + Ruleset** | `.github/workflows/ci.yml` + Ruleset `Protecao main` (ID `30219497`) | ✅ Live-verified | `5/5` runs recentes em `success` (HEAD `5724778`, run `52200861529`; PR #17 run `52200468775`), `enforcement: active`, `bypass_actors_count: 0`, `permissions: contents: read`, SHA-256 fixado. |

---

## 3. Simulação de Domingo com Membros Fictícios (`03.12`)

Executada em **3 camadas complementares** (100% dados sintéticos, zero escrita em `.data/`):

1. **Unidade/Integração (`tests/reference/sunday-simulation-03.12.test.ts`):**
   - Rascunho dominical (`saveAttendanceDraft`, `loadAttendanceDraft` pós-recarga, `clearAttendanceDraft`).
   - Frequência dominical, filtros por organização (`Quórum de élderes`, `Sociedade de Socorro`), cálculos sem inflar em edição (`3` presentes + `2` visitantes = `5` físico; `+1` online = `6` total), isolamento entre Ala Alfa e Ala Beta.
   - Exportação `.xlsx` real reaberta com `ExcelJS` (`Resumo Executivo` + `Presentes`), bloqueio de unidade divergente, sanitização anti-Formula-Injection (`=CMD|...`) e **zero notas de ministração vazadas**.
   - Sincronização offline (`OfflineSyncEngine`): isolamento por usuário, remoção de `ministrationNotes` no outbox, retenção offline, conflito `409` preservado sem sobrescrita silenciosa e reaplicação explícita com sucesso.
   - Travas CLI e sanitização do importador `02.05` + gate de documentação e `auditWorkspaceHygiene`.
2. **PostgreSQL Real (`tests/db/sunday-readiness-03.12.test.ts`):**
   - Sessão dominical via `save_attendance_session_atomic` com replay idempotente (mesmo UUID, `2` registros sem duplicação), leitura/escrita cross-unit (`A1 → A2`) e cross-stake (`A1 → B1`) **negadas**, `sumoA1` restrito a `A1`, e `anon` bloqueado (`42501`).
   - Reensaio `dryRun: true` do importador `02.05` com `ROLLBACK` real (`0` linhas em `members` e `attendance_sessions`) e relatório agregado sem PII.
3. **E2E Real Mobile `390×844@2x` (`scripts/simulate-sunday-e2e-03.12.mjs`):**
   - Login real como líder da Ala Alfa, abertura de `/unidade/frequencia`, rascunho persistido pós-recarga, `/unidade/membros` sem overflow e sem vazar Ala Beta, `/unidade/dados` com gráficos SVG/Recharts reais (sem `NaN`/`Infinity`) e botão de exportação presente, acesso negado a `sess_beta_01` e `/estaca/inicio`, Service Worker ativo, outbox offline isolado e `CLEAR_SHELL_CACHE` OK.

*(Os números exatos da bateria final executada neste commit constam na Seção 7.)*

---

## 4. Revisão `better-interface` (`review-format.md`)

### Scope and coverage
- **Escopo:** fluxos principais do domingo (`/login`, `/unidade/dashboard`, `/unidade/frequencia`, `/unidade/membros`, `/unidade/dados`, `/estaca/dados`) + tokens `styles/design-tokens.css` e `app/globals.css` + script mobile `audit-pwa-mobile-03.07.mjs` e `simulate-sunday-e2e-03.12.mjs`.
- **Stack / Convenções:** Next.js `16.4.6` App Router, React `19.3.0`, Tailwind CSS v4 light-first (`color-scheme: light`), Roboto + Material Symbols Outlined. Documentos de convenção lidos: `AGENTS.md`, `.agents/rules/design-system-md3.md`, `.agents/skills/contagem-plus-core/SKILL.md`.
- **Fronteira de revisão:** as sub-skills `better-writing`, `better-ui` e `better-motion` foram intencionalmente omitidas na instalação `00.01` (`docs/inventario-skills-e-ferramentas.md`, Seção 1.2). Conforme regra de `better-interface`, são marcadas explicitamente como `Not reviewed`.

| Domain | Evidence inspected | Result |
| --- | --- | --- |
| Accessibility | `app/globals.css` (`scroll-margin-top: 72px; scroll-margin-bottom: 84px`), `audit-pwa-mobile-03.07.mjs` (`28/28`, `touchTargetWarnings: []`, `lang="pt-BR"`, zoom liberado), `PublicConferenceFormClient.tsx` (`role="note"`), `PwaLifecycleBar.tsx` (`role="alert"`) | `Clear` |
| Layout | `styles/design-tokens.css`, `app/(app)/unidade/dashboard/client.tsx` (`min-h-[44px]`), `simulate-sunday-e2e-03.12.mjs` (`390×844` overflow `<= 1px`), `audit-pwa-mobile-03.07.mjs` (`320/360/390/430px` `0` overflow) | `Clear` |
| Typography | `styles/design-tokens.css` (Roboto via `--font-roboto`), `audit-pwa-mobile-03.07.mjs`, `contagem-plus-core` (`>= 12px` legível, escala semântica) | `Clear` |
| Colors | `styles/design-tokens.css` (`primary #0F766E/#FFF`, `management #004F92/#FFF`, `success/warning/error/info/neutral-container` WCAG AA `>= 4.5:1`), `0` classes `dark:*` ativas | `Clear` |
| Writing | Sub-skill `better-writing` não instalada no inventário `00.01` | `Not reviewed` |
| UI | Sub-skill `better-ui` não instalada no inventário `00.01` | `Not reviewed` |
| Motion | Sub-skill `better-motion` não instalada no inventário `00.01` | `Not reviewed` |

### Findings
No actionable interface `HIGH` findings. *(Observação de dívida funcional fora de visual: ver `MANUAL_REVIEW` `/estaca/dados` na Seção 5.)*

### Verification
- `node scripts/audit-pwa-mobile-03.07.mjs` e `node scripts/simulate-sunday-e2e-03.12.mjs` executados na Seção 7.
- **Not verified:** testes manuais em aparelhos físicos Android/iOS (Safe Area/Dynamic Island, teclado virtual físico e Web Push nativo real com VAPID) e leitura assistiva com VoiceOver/TalkBack reais.

### Verdict
`Approve` *(cobrindo exclusivamente os domínios inspecionados: Accessibility, Layout, Typography e Colors; domínios `Not reviewed`: Writing, UI, Motion).*

---

## 5. Revisão Bug Hunter e Especificações Reversa

- **Triagem determinística (`triage.cjs` gravada em `$env:TEMP`, removida ao final):** `788` arquivos totais (`647` escaneáveis, `32` domínios de entrada / `8` blocos de topo, estratégia `large-codebase`). Diff pós-`03.09` (`aaef6ba..5724778`, `14` arquivos) auditado sem regressões em runtime, isolamento ou segurança.
- **Reversa (`_reversa_sdd/`):** criado [`_reversa_sdd/addenda/03.01-03.12-pos-deploy-e-prontidao.md`](../_reversa_sdd/addenda/03.01-03.12-pos-deploy-e-prontidao.md) e atualizado [`_reversa_sdd/gaps.md`](../_reversa_sdd/gaps.md).
- **Resolução do `MANUAL_REVIEW` histórico de `01.03` (`/estaca/dados` para Sumo Conselheiro restrito):** **RESOLVIDO no hardening `03.12`!** `app/(app)/estaca/dados/client.tsx` agora repassa `allowedUnitIds: hasFullUnitAccess ? undefined : responsibleUnitIds` para `getStakeAnalytics(...)`, reutiliza `analytics` já escopado nas exportações PDF/Excel e rotula `<option value="all">` como `"Minhas unidades delegadas (${analytics.activeUnitsCount})"` (validado por `tests/reference/readiness-hardening-03.12.test.ts`).

---

## 6. MCPs/CLIs Oficiais, Separação Preview × Produção e Ausência de Segredos

Verificação ao vivo **somente leitura** realizada em **`2026-12-27`**:

| Serviço (`$0` Free-Tier) | Identidade / Escopo efetivo | Separação Preview × Produção | Estado |
| --- | --- | --- | :---: |
| **GitHub Free (`gh` CLI via plugin oficial)** | `contagemplus` (`gist, read:org, repo, workflow`), `1` repo: `contagemplus/contagem-plus` (`PUBLIC`) | Ruleset `Protecao main` (`30219497`, `enforcement: active`, `bypass_actors_count: 0`, 4 regras) + CI `5/5` verde (`5724778`) | ✅ Validado |
| **Supabase Free (`supabase_mcp`)** | Org `idhgrqzewaonvdyjewrw`, **`1` único projeto:** `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, `sa-east-1`, Postgres `17.12.0.012`, `ACTIVE_HEALTHY`) | **`non_synthetic_users = 0`** (`total_users = 6`, `@example.test`), `14,94 MB / 500 MB (2,99%)`, `45/45 FORCE RLS`, `0` `SECURITY DEFINER` em `public`, `advisors(security)` `0` erros / `2 INFO` / `1 WARN` (`N/A` Free), `advisors(performance)` `0` FK sem índice / `0` política duplicada / `105 INFO unused_index`. **Zero projeto de produção.** | ✅ Validado |
| **Vercel Hobby (`vercel-plugin_vercel`)** | Team `team_6fWdb6Ok0kPrsIdyQ2OvEYlg` (`Contagem Plus`), **`1` único projeto:** `contagem-plus` (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`, `gru1`, `Node 22.x`) | `live: false`, `domains: []`, `ssoProtection: all_except_custom_domains`, `webAnalytics: disabled`, `3` vars `plain` **apenas em `preview`**, `hiddenProductionEnvCount: 0`, **`17/17` deploys `target: production` = `CANCELED`** (último `dpl_Ag9oXTAntkZFhMN3ZzgCXbfcQERW` em `5724778`), **`0` runtime errors** (`24h`). | ✅ Validado |

- **Confirmação de ausência de segredos e dados reais:**
  - Git árvore (`gitleaks dir`) e histórico (`gitleaks git`): **`0` vazamentos** (ver Seção 7).
  - Logs (`safe-logger.ts`): redação ativa para JWT, Bearer, chaves, URIs Postgres, e-mails, CPFs, telefones e metadados sensíveis; `error.tsx` emite apenas `digest`.
  - Caches (`public/sw.js` `v4`): `/api/`, `/auth/`, `/confirmar-presenca/`, `/convite/`, `/redefinir-senha/` bloqueados; `no-store`/`private` respeitados; `CLEAR_SHELL_CACHE` no logout.
  - Workspace (`verify-ai-workspace-hygiene-03.11.mjs`): `.data/`, `.env*`, `.pem/.key/.dump` **ausentes** e não rastreados. *(Durante a bateria `03.12`, o gate detectou que `tests/reference/browser-e2e-baseline.mjs` e `scripts/audit-pwa-mobile-03.07.mjs` ainda não passavam `CONFERENCE_FORMS_DATA_DIR`/`PUSH_SUBSCRIPTIONS_DATA_DIR` em `os.tmpdir()`, recriando `.data/.session-secret` sintético de 64 bytes; ambos os runners foram isolados em `os.tmpdir()`, a pasta `.data/` sintética foi removida e o gate retornou `ok: true, violations: []` após reexecução dos dois scripts.)*

---

## 7. Evidências Finais de Execução (`03.12` — Pós-Hardening)

*(Bateria executada localmente em `feat/03.12-final-readiness-review`, `NODE_ENV=production` no build/ZAP/E2E, dados 100% sintéticos — valores reais medidos em `2026-12-27`.)*

| Comando / Verificação | Classificação | Resultado |
| --- | :---: | --- |
| `npx.cmd tsc --noEmit` | Executado | **`0` erros** |
| `npm.cmd run lint` | Executado | **`0` erros, `0` warnings** |
| `npm.cmd run test:reference` | Executado | **`141/141`** (`25` suítes: `136` + `readiness-hardening-03.12.test.ts` `5/5`) |
| `npm.cmd run test:logic` | Executado | **`748/748`** (`120` suítes) |
| `npm.cmd run test:db` | Executado | **`48/48`** (`10` suítes em PostgreSQL real PGlite) |
| `npm.cmd run build` | Executado | **`80/80` páginas** (`ƒ Proxy (Middleware)`) |
| `npm.cmd run test:e2e:local` | Executado | **`4/4` cenários E2E reais** sem erros de console, exceções ou `5xx` (isolado em `os.tmpdir()`) |
| `node scripts/simulate-sunday-e2e-03.12.mjs` | Executado | **`ok: true`** (`390x844@2x`, `draftPersisted: true`, `membrosOverflow: 0`, `dadosCheck: { hasNaN: false, svgsWithSize: 1, hasExportBtn: true, overflow: 0 }`, `betaLeaked: false`, `stakeRedirectOrBlocked: true`, `swAndOutbox: { outboxPersisted: true, active: true, clearedOk: true }`, `beforeUnloadGuardTriggered: 1`, `0` console/runtime/5xx) |
| `node scripts/audit-pwa-mobile-03.07.mjs` | Executado | **`28/28`**, `overflowRoutes: 0`, `0` console/runtime/trackers, `touchTargetWarnings: []`, `criticalFailures: []`, **`staticCount: 12`** (incl. `.woff2` self-hosted), `clearShellCacheOk: true` (isolado em `os.tmpdir()`) |
| `npm.cmd audit --omit=dev --audit-level=high` / `--json` | Executado | **`0` vulnerabilidades** (`info/low/moderate/high/critical = 0`) |
| `opengrep scan ...` (`6` regras `ERROR`) | Executado | **`706` arquivos, `6` regras, `0` achados** (`exit 0`) |
| `gitleaks dir` / `gitleaks git` | Executado | **`dir`: `0` vazamentos** · **`git`: `0` vazamentos** (revalidado pós-commit `checkpoint-03.12-hardened`) |
| `node scripts/run-zap-baseline-03.10.mjs` (passivo `127.0.0.1`) | Executado | **`23/23` rotas**, `drained: true, remaining: 0`, **`High: 0`**, **`Low: 0`**, **`Medium: 18`** (`34 → 18`, `#90003` **`16 → 0`**; restando apenas trade-off documentado `#10055`), `Info: 7` |
| `node scripts/verify-public-repo-safety.mjs` | Executado | **`ok: true`**, `1751` arquivos rastreados, `0` violações (integrado em `.github/workflows/ci.yml`) |
| `node scripts/verify-pre-0401-gates.mjs` | Executado | **`automatedGatesOk: true`**, `readyForProdStrict: false` (`14` marcadores `[PREENCHER...]` aguardando controlador) |
| `node scripts/verify-ai-workspace-hygiene-03.11.mjs` | Executado | **`ok: true`, `violations: []`** (reexecutado após todos os E2E) |

---

## 8. Classificação Consolidada: Aprovados, Falhas, `N/A` e Bloqueados

- **Aprovados / Executados:** todos os gates `01.01`–`01.14`, `02.01`–`02.08` e `03.01`–`03.12` (em ambiente local/Staging/Preview 100% sintético), listados nas Seções 2, 3, 6 e 7.
- **Falhas críticas / altas abertas:** **`0`**.
- **Não Aplicáveis (`N/A`):**
  1. `Leaked Password Protection` (HIBP Supabase Auth) — indisponível no Supabase Free; compensado gratuitamente por `lib/security/password-policy.ts`, MFA TOTP (`aal2`), rate limiting distribuído e `FORCE RLS`.
  2. `Page Integrity`, Log Drains pagos, Upstash/Redis pago, PITR/backup automático diário, WAF externo/Cloudflare — vedados pelo teto `$0` Free-Tier.
  3. `Bandit` — sem código Python de aplicação.
  4. `Strix` — sem envio externo não autorizado / custo `$0`.
  5. Teste de carga `1.000 VUs` — desproporcional à demanda de estaca e aos limites Free-Tier.
  6. IA em runtime / telemetria externa — `0` ocorrências na aplicação.
  7. Sub-skills `better-writing`, `better-ui`, `better-motion` — omitidas no inventário `00.01`.
- **Bloqueados (exigem ação manual ou autorização expressa antes da Fase `04`):**
  1. **`04.01`–`04.05` (Produção e dados reais):** bloqueados até aprovação expressa por etapa.
  2. **Validação jurídica LGPD (`03.09`):** preenchimento e assinatura de `docs/governanca-lgpd-templates-03.09.md` pelo controlador.
  3. **Revogação/isolamento de conectores MCP/OAuth (`03.11`, Seção 8):** desconectar `supabase_mcp`/`vercel-plugin_vercel` (ou criar Produção em conta separada) e restringir escopos de escrita do `gh`.
  4. **Testes físicos Android/iOS (`03.07`):** obrigatórios antes do piloto `04.04`.
  5. **Scan ativo (`ascan`) do OWASP ZAP (`03.10`):** exige autorização específica e escopo restrito.
  6. **ZAP direto na URL Vercel Preview:** bloqueado pela `ssoProtection` (redireciona `302` para `vercel.com`).
  7. **`git push` / PR da `03.12`:** não executado sem autorização expressa.

---

## 9. Os 3 Riscos Principais

| # | Risco | Probabilidade / Impacto | Mitigação exigida |
| --- | --- | :---: | --- |
| **1** | **Limites operacionais do `$0` Free-Tier** (pausa automática do Supabase após 7 dias sem tráfego, ausência de backup automático/PITR, retenção de logs `1 dia` Supabase / `1 hora` Vercel, e restrição de **uso pessoal/não comercial** da Vercel Hobby) | Média / **Alto** | Backup semanal manual `scripts/backup-restore-postgres.mjs` (`verify` SHA-256 + RPO `<= 7d`) guardado offline pelo operador + exportação JSON unificada + `public.audit_logs` persistente + confirmação formal de enquadramento não comercial antes de `04.01`. |
| **2** | **Pendência jurídica LGPD sobre dados sensíveis/menores + repositório GitHub `PUBLIC`** (convicção religiosa/frequência Art. 5º II, crianças `< 18` Art. 14, DPAs Art. 33 e risco de exposição imediata se algo sensível for commitado em repo público) | Baixa–Média / **Alto** | Concluir preenchimento e aprovação jurídica de `docs/governanca-lgpd-templates-03.09.md` antes de `04.02`; manter `Gitleaks` obrigatório no CI/Ruleset `30219497`; nunca armazenar dados reais ou fixtures identificáveis no workspace/Git. |
| **3** | **Acoplamento de conectores MCP/OAuth com escrita e lacuna de testes em aparelhos físicos Android/iOS** (`supabase_mcp`, `vercel-plugin_vercel` e `gh` possuem escopos além de leitura; comportamento real de Web Push/iOS Safari standalone/teclado físico ainda não testado em aparelho) | Média / **Médio–Alto** | Executar runbook pré-`04.01` (`docs/auditoria-agentes-ia-03.11.md`, Seção 8) criando Produção em conta/organização separada nunca ligada à IA; concluir `docs/guia-validacao-fisica-android-ios-03.07.md` antes do piloto `04.04`. |

---

## 10. Checkpoints, Rollback e Instruções de Manutenção Contínua (`$0` Free-Tier)

- **Checkpoints Git locais desta etapa:**
  - Pré-revisão: `checkpoint-03.12-pre-review` (`5724778`)
  - Pós-revisão: `checkpoint-03.12-readiness-final` (`184047e`) e `checkpoint-03.12-hardened` (branch `feat/03.12-final-readiness-review`)
- **Runbook consolidado de manutenção contínua (`$0`):** [`docs/runbook-operacao-manutencao-free-tier.md`](./runbook-operacao-manutencao-free-tier.md) + portão automatizado [`scripts/verify-pre-0401-gates.mjs`](../scripts/verify-pre-0401-gates.mjs) (`--strict-prod` após preenchimento LGPD) + guardião de repo público [`scripts/verify-public-repo-safety.mjs`](../scripts/verify-public-repo-safety.mjs).
- **Procedimentos de rollback:**
  1. **Código local:** `git checkout main` ou `git reset --hard checkpoint-03.12-pre-review` (em branch descartável).
  2. **Deploy Vercel (produção futura):** manter `commandForIgnoringBuildStep` enquanto produção não estiver aprovada; após aprovação, rollback instantâneo para deployment anterior no painel Vercel.
  3. **Banco de dados:** em falha durante `migrate-local-to-supabase.ts`, a transação sofre `ROLLBACK` automático; após `COMMIT`, restaurar snapshot `pg_dump` pré-carga em instância isolada via `scripts/backup-restore-postgres.mjs restore --file <dump> --confirm-isolated-target` após validar checksum (`verify`).
- **Rotina contínua de manutenção (operador autorizado, `$0`):**
  - **Semanal (pós-domingo):** checar `GET /api/health` (`200 ok: true`), revisar consumo de cotas (Supabase `< 400 MB / 500 MB`, egress `< 4 GB / 5 GB`, storage `< 800 MB / 1 GB`), executar backup manual `pg_dump` + `verify --max-age-days 7` e salvar cópia offline fora do workspace/Git.
  - **Mensal:** ensaio de restauração isolada (RPO/RTO), `npm audit` + revisão de dependências/CI e checagem `node scripts/verify-ai-workspace-hygiene-03.11.mjs`.
  - **Pausa de 7 dias (Supabase Free):** reativar manualmente via **Restore / Unpause** no painel Supabase (sem pings artificiais).

---

## 11. Cláusula de Bloqueio da Fase `04`

Esta revisão encerra a **Fase `03-Pos-deploy`**. Nenhuma ação da Fase `04` (`04.01`–`04.05`), nenhum `git push`, nenhum deploy em produção e nenhuma importação de dados reais foi executada ou autorizada automaticamente. Aguarda-se **autorização expressa do usuário**.

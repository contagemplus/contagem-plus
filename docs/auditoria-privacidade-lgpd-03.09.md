# Etapa 03.09 — Auditoria Independente, Privacidade e LGPD (Free-Tier `$0`)

- **Data:** 2026-12-27
- **Ambiente auditado:** código local + Staging sintético (`contagem-plus-staging`, `ernnndqpnhwprorqiprs`, `sa-east-1`, `non_synthetic_users = 0`, `total_users = 6`).
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Nenhum recurso pago contratado, nenhum dado real utilizado, nenhum deploy em produção e nenhum envio externo não autorizado.
- **Aviso essencial:** **este documento é uma auditoria técnica de engenharia e privacidade, e não certifica conformidade jurídica automaticamente.** Todas as decisões de base legal, aviso de privacidade formal, tratamento de menores e governança dependem da avaliação e aprovação do **responsável pelo tratamento** (*controlador*).

---

## 1. Metodologia Independente e Avaliação de Ferramentas (`$0`)

A revisão foi conduzida combinando análise adversária estruturada e verificação determinística:

1. **Bug Hunter (`triage.cjs` + protocolo Hunter → Skeptic → Referee):** triagem determinística executada sobre `781` arquivos (`644` escaneáveis), priorizando os **`10` domínios `CRITICAL`** (`lib/supabase`, `lib/server`, `lib/security`, `lib/auth`, `app/redefinir-senha`, `app/login`, `app/convite`, `app/confirmar-presenca`, `app/auth`, `app/api`).
2. **Reversa (`_reversa_sdd/`):** checagem de coerência com o modelo de permissões (`DEC-01`), recuperação de conta (`DEC-02`), alternância de base (`DEC-06`) e fluxo de formulários públicos.
3. **Varredura estática e de segredos:** `Opengrep` (`705` arquivos, `6` regras), `Gitleaks` (`dir` + `git`), `npm audit --omit=dev --audit-level=high` e `get_advisors(security)` somente leitura no Staging.
4. **Avaliação explícita do Strix / ferramentas complementares:**
   - **Strix:** **`N/A — restrição permanente Free-Tier ($0) e política anti-envio externo não autorizado`**. O projeto não envia código-fonte, rotas nem bancos a serviços SaaS de terceiros ou scanners pagos.
   - **Cobertura complementar gratuita:** análise adversária interna Hunter/Skeptic/Referee nesta etapa (`03.09`) + DAST sistemático com **OWASP ZAP** em ambiente próprio autorizado na próxima etapa (**`03.10`**).

---

## 2. Achados Técnicos Confirmados e Corrigidos (`PRIV-03.09-01` a `PRIV-03.09-04`)

| ID | Gravidade | Achado confirmado (Referee) | Correção aplicada |
| --- | --- | --- | --- |
| `PRIV-03.09-01` | Alta | Faltava o header HTTP `X-Robots-Tag: noindex, nofollow, noarchive` e `Strict-Transport-Security` em produção (`next.config.ts`). Em `proxy.ts`, redirects/respostas de rotas protegidas não reforçavam explicitamente `Cache-Control: private, no-store` nem `X-Robots-Tag`. | Adicionados `X-Robots-Tag: noindex, nofollow, noarchive` global e `Strict-Transport-Security: max-age=31536000; includeSubDomains` quando `!IS_DEV` em `next.config.ts`. Em `proxy.ts`, reforçados `Cache-Control: private, no-store` e `X-Robots-Tag` em redirects não autenticados, `401` de APIs privadas e respostas autenticadas de `/unidade*` e `/estaca*`. |
| `PRIV-03.09-02` | Média | Respostas de erro (`400`, `403`, `404`, `429`, `500`) e honeypot nas rotas públicas `/api/conference-forms/[token]`, `/members`, `/suggest-organization` e `/image/[filename]` não padronizavam `Cache-Control: no-store`. | Padronizado `const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' }` em todas as respostas das 3 rotas `[token]`, `no-store` no `404` de `image/[filename]` e `X-Robots-Tag: noindex, nofollow, noarchive` no `200` de imagem. |
| `PRIV-03.09-03` | Média | `lib/server/safe-logger.ts` mascarava JWTs, tokens, segredos e e-mails, mas não mascarava CPF brasileiro, telefone brasileiro nem chaves de metadados como `birth*`, `ministration*`, `pastoral*`, `address`, `fullName`/`memberName`. Além disso, `app/error.tsx` e `app/(app)/error.tsx` chamavam `console.error(error)` bruto. | Adicionados mascaramentos `[REDACTED_CPF]` e `[REDACTED_PHONE]` e ampliada a regex de `sanitizeMetadata` em `lib/server/safe-logger.ts`. Nos dois `error.tsx`, o log foi reduzido para `'[Contagem+] Erro de renderização', error?.digest || 'sem-digest'`. |
| `PRIV-03.09-04` | Média | O formulário público `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx` coletava nome completo e data de nascimento (inclusive de crianças/adolescentes) sem aviso conciso de finalidade, caráter não oficial, preenchimento por responsáveis legais de menores e canal de correção/exclusão. | Adicionado aviso acessível (`role="note"`, contraste WCAG 2.2 AA em `bg-surface-container-low/70`) logo acima dos botões de envio, sem alterar regras de negócio nem exigir checkbox novo. |

### Achado arquitetural / regra de negócio corrigido tecnicamente (`PRIV-03.09-ARQ-01`)

- **`PRIV-03.09-ARQ-01` (Corrigido tecnicamente em PR #14):** `isMinorMemberForPublicDirectory()` (`lib/services/conference-confirmation-forms.ts`) agora exclui menores de 18 anos (por data de nascimento, `ageRange` `0-8`/`9-11`/`12-17` ou `attendanceGroup` `Primária`/`Moças`/`Quóruns do Sacerdócio Aarônico`) de `buildUnitDirectorySnapshot()` e do fallback local de `searchPublicFormMembers()`. Pais/responsáveis continuam confirmando menores via digitação livre (com sugestão automática de `Primária` e vínculo exato por unidade + nome na sincronização). Além disso, `createOrUpdateConferenceForm()`, `toggleConferenceFormStatus()` e `upsertServerForm()` (`lib/server/conference-forms-store.ts`) **expurgam automaticamente `unitDirectorySnapshot = []`** sempre que o formulário está encerrado ou expirado (`D+1`). O controlador deve apenas validar formalmente o fluxo de consentimento do Art. 14 antes de `04.01`.

---

## 3. Inventário de Dados Pessoais e Sensíveis (LGPD Art. 5º II, Art. 14 e Notas Pastorais)

| Categoria de dados | Sensibilidade LGPD | Minimização e exposição | Acesso mínimo | Retenção / Exclusão / Correção |
| --- | --- | --- | --- | --- |
| Convicção religiosa / frequência congregacional (`attendance_sessions`, `attendance_records`, `member_status`, `baptism_date`) | **Dado pessoal sensível** (Art. 5º, II) | Exposto apenas em rotas autenticadas; zero indexação (`X-Robots-Tag` + `proxy.ts`); notificações push de aniversário na tela bloqueada enviam apenas contagem (sem nomes/idades). | `45/45` tabelas com `ENABLE + FORCE RLS`; isolamento estrito por `stake_id` e `unit_id`; `anon` sem acesso. | Correção pela liderança autorizada; arquivamento via `archived_at` em `members`; exclusão lógica/física conforme obrigação interna (**prazo formal pendente do controlador**). |
| Dados de crianças e adolescentes (`< 18` anos — `birth_date`, `age_range`, `Primária`, `Moças`, `Sacerdócio Aarônico`) | **Crianças e adolescentes** (Art. 14) | Aviso no formulário público orientando preenchimento por pais ou responsáveis legais (`PRIV-03.09-04`); autocomplete público não expõe `memberId` nem gênero. | Mesmo isolamento `FORCE RLS` por unidade/estaca; ver decisão pendente `PRIV-03.09-ARQ-01`. | Exclusão/correção sob solicitação ao responsável pela unidade; **fluxo formal de consentimento/melhor interesse pendente do controlador**. |
| Notas pastorais e de ministração (`ministration_notes`, `coordination_notes`, `friend_info`) | **Alta criticidade / sensível** | **Zero presença em `lib/export/`** (validado por teste automatizado `privacy-lgpd-03.09.test.ts`); metadados redigidos em `safe-logger.ts`. | Acesso restrito via `RLS` ao escopo da unidade/missão (`DEC-01`); fora do outbox offline sensível. | **Política formal de retenção e expurgo pendente do controlador**; nunca enviar a logs externos ou IA. |
| Contatos, endereços e confirmações públicas (`phone`, `address`, `email`, `conference_confirmation_responses`) | Dado pessoal | Telefone em exportações Excel/PDF é opt-in (`includeContactInfo`); proteção contra Formula Injection (`sanitizeExcelString`); rodapé `"Documento confidencial para uso exclusivo da liderança"`; `Cache-Control: no-store`. | `user_profiles` e `user_invites` isolados por estaca/usuário; `email` obrigatório para recuperação (`DEC-02`) sem expor senha à liderança. | `conference_confirmation_forms` expira automaticamente em `D+1`; exclusão de respostas/formulários suportada pela liderança da Estaca; `ON DELETE cascade/set null/restrict` coerentes no esquema. |
| Credenciais, convites e push (`auth.users`, `push_subscriptions`, `audit_logs`) | Técnico / segurança | Senhas gerenciadas exclusivamente pelo Supabase Auth (hash gerenciado + `lib/security/password-policy.ts`); tokens de convite em SHA-256; zero `action_link` ou senha em `audit_logs`. | `push_subscriptions` isolado por `user_id`/`stake_id` (`409` cross-user); `idempotency_keys` e `rate_limit_buckets` server-only (zero política para clientes). | Logout limpa assinatura push e cache do shell (`CLEAR_SHELL_CACHE`); `audit_logs` persistente compensa retenção curta de logs do plano Free (`1 dia` Supabase / `1 hora` Vercel). |

### Exportações, backups, trilha de auditoria e incidentes
- **Exportações (PDF/Excel):** validadas sem `ministrationNotes` nem `coordinationNotes`, com sanitização contra Formula Injection (`sanitizeExcelString`) e rodapé de confidencialidade em `PdfFooter.tsx`.
- **Trilha de auditoria (`public.audit_logs`):** ampliada via `lib/server/audit-log.ts` (`writeServerAuditLog` com `sanitizeAuditMetadata`, validação UUID e modo best-effort). Registra `RECOVERY_LINK_GENERATED`, `INVITE_ACCEPTED`, `CONFERENCE_FORM_DELETED` e `CONFERENCE_RESPONSE_DELETED` sem gravar tokens, senhas, nomes ou e-mails.
- **Kit de Governança LGPD (`docs/governanca-lgpd-templates-03.09.md`):** rascunho de Aviso de Privacidade, matriz de retenção/eliminação (`<= 500 MB` Free), runbook de direitos do titular (Art. 18), runbook de resposta a incidentes (Art. 48) e checklist de DPAs/Termos prontos para revisão e aprovação pelo responsável pelo tratamento.
- **Backups (`03.06`):** no Supabase Free não há backup automático nem PITR. O backup manual via `scripts/backup-restore-postgres.mjs` (`pg_dump` + `.sha256.json`) e o JSON local são executados **fora do alcance da IA** pelo operador autorizado, com restauração testada em ambiente isolado (`parity=100%`, RPO semanal `<= 7 dias`, RTO `30–60 min`).
- **Resposta a incidentes (protocolo operacional mínimo):**
  1. Conter o incidente (revogar sessões/chaves comprometidas, encerrar link público de conferência afetado ou desativar conta no painel oficial).
  2. Preservar evidências (`public.audit_logs`, logs Vercel 1 h e Supabase 1 d — exportar imediatamente antes da expiração!).
  3. Avaliar impacto em dados sensíveis/menores com o responsável pelo tratamento e decidir comunicação aos titulares e à ANPD conforme prazo legal vigente.
  4. Restaurar a partir do último backup íntegro (SHA-256 verificado) apenas em projeto isolado antes de qualquer virada.

---

## 4. Dependências, Headers, Exposição de Erros e Indexação de Páginas Privadas

- **Indexação não substitui login:** `noindex, nofollow, noarchive` (`app/layout.tsx`, `next.config.ts`, `proxy.ts`) e `public/robots.txt` (`Disallow: /`) atuam exclusivamente como **defesa complementar** contra indexação e cache por buscadores. A barreira primária é **autenticação server-side em `proxy.ts`** (redirect para `/login` em `/unidade*` e `/estaca*`; `401` em `/api/*` privadas) somada ao **RLS estrito (`45/45` tabelas)** no PostgreSQL.
- **Headers de segurança ativos em `next.config.ts`:**
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-Frame-Options: SAMEORIGIN`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()`
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Content-Security-Policy` (sem `unsafe-eval` em produção)
  - `X-Robots-Tag: noindex, nofollow, noarchive` *(adicionado em `03.09`)*
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` *(adicionado em `03.09`, produção)*
- **Exposição de erros:** zero `.stack` ou `.message` crus em respostas HTTP ou UIs de erro; `lib/server/safe-logger.ts` mascara JWT, Bearer, chaves, URIs Postgres, e-mails, CPFs e telefones brasileiros.
- **Dependências:** `npm audit --omit=dev --audit-level=high` → **`0` vulnerabilidades**.

---

## 5. Fluxo de Dados para Agentes de IA, Plugins, MCPs, Scanners e Telemetria

> **Ponte obrigatória:** antes de qualquer liberação (`04.01`), deve ser concluída a auditoria específica **`03.11 — Segurança dos agentes, skills e provedores de IA`**.

| Componente / Fluxo | Dados que trafegam | Acesso mínimo | Retenção / Terceiros | Status / Transferência internacional |
| --- | --- | --- | --- | --- |
| **Aplicação em runtime (`app/`, `components/`, `lib/`)** | **Zero** chamadas a APIs de IA; **zero** SDKs de analytics/telemetria (`gtag`, `posthog`, `sentry`, `@vercel/analytics`, `@vercel/speed-insights`). | `N/A` (inexistente) | Nenhuma coleta externa em runtime. | Validado por `tests/reference/privacy-lgpd-03.09.test.ts` (teste 6). |
| **Agente de IA / IDE (Antigravity + modelo LLM)** | Código-fonte, specs sintéticas, documentação e saídas de comandos locais. **Zero** dados reais, backups ou credenciais de produção. | Restrito ao workspace local e conectores autorizados. | Retenção conforme termos do provedor da IDE/LLM; nunca submeter dados pessoais reais em prompts. | **Transferência internacional** aplicável ao processamento de código; reforçar em `03.11`. |
| **MCP `supabase_mcp` (`ernnndqpnhwprorqiprs`)** | Esquema, advisors, logs técnicos e contagens do **Staging sintético** (`non_synthetic_users = 0`). | **Zero** projetos de produção conectados; consultas somente leitura nesta etapa. | Supabase Free (`sa-east-1`), retenção de logs `1 dia`; desconectar/nunca vincular projeto de produção. | Revisar termos/DPA com Supabase antes de `04.01`. |
| **MCP `vercel-plugin_vercel` (`contagem-plus`)** | Metadados de deploys Preview Hobby (`gru1`) e status da guarda anti-produção. | Projeto isolado sem variáveis `production`; `ssoProtection` ativa. | Vercel Hobby (`gru1`), runtime logs `1 hora`, `webAnalytics` desativado. | Revisar termos/DPA com Vercel antes de `04.01`. |
| **GitHub (`contagemplus/contagem-plus`, público Free) + `gh` CLI** | Código-fonte, workflows CI, testes sintéticos e docs. **Zero** segredos, backups ou dados reais. | Ruleset `Protecao main`, `permissions: contents: read` no CI, `Gitleaks` em árvore e histórico. | GitHub Free (repositório público — **nunca** commitar dados reais ou fixtures identificáveis). | Transferência internacional inerente ao GitHub; reforçar governança em `03.11`. |
| **Scanners locais e de CI (`Opengrep`, `Gitleaks`, `npm audit`, `Bug Hunter`)** | Código-fonte e `package-lock.json` (verificação de vulnerabilidades via advisory registry no `npm audit`). | Execução local/CI com binários fixados por SHA-256 e saída `--redact` no Gitleaks. | `Opengrep`, `Gitleaks` e `Bug Hunter` não enviam código a terceiros; `npm audit` envia árvore de pacotes (sem PII) ao registro npm. | Risco baixo; manter SHA-256 fixado no `.github/workflows/ci.yml`. |

---

## 6. Pendências de Governança Jurídica (Avaliação pelo Responsável pelo Tratamento)

Estes itens **não são resolvidos automaticamente pelo código** e devem ser validados juridicamente pelo responsável pelo tratamento antes de **`04.01` / `04.02`** (dados reais):

1. **Base legal (LGPD Art. 7º e Art. 11º):** definir formalmente a hipótese legal para tratamento de dados pessoais comuns e **sensíveis de convicção religiosa/frequência** (ex.: consentimento específico e destacado ou outra hipótese legal aplicável ao contexto institucional).
2. **Crianças e adolescentes (LGPD Art. 14):** formalizar o tratamento no melhor interesse, o procedimento de consentimento de pelo menos um dos pais/responsável legal e decidir **`PRIV-03.09-ARQ-01`** (autocomplete de menores no formulário público).
3. **Aviso de privacidade formal:** elaborar e disponibilizar documento completo (finalidades, controlador, contato, compartilhamento, retenção, direitos do titular e caráter não oficial do aplicativo).
4. **Encarregado (DPO) e canal de direitos do titular (Art. 18 e Art. 41):** designar formalmente o responsável e o canal para requisições de confirmação, acesso, correção, anonimização, portabilidade e eliminação de dados.
5. **Prazos formais de retenção e eliminação:** definir por quanto tempo manter históricos de frequência, atas, confirmações de conferência, notas pastorais e backups offline, incluindo procedimento de descarte seguro após o prazo.
6. **Plano formal de incidentes e notificação à ANPD (Art. 48):** definir prazos internos e responsáveis para avaliação e eventual comunicação de incidente de segurança à ANPD e aos titulares.
7. **Contratos / DPAs e transferência internacional (Art. 33):** revisar termos vigentes de Supabase, Vercel e GitHub (considerando restrição de uso pessoal/não comercial da Vercel Hobby e ausência de SLA/backup automático nos planos gratuitos).
8. **Auditoria de IA (`03.11`):** concluir obrigatoriamente a etapa **`03.11`** antes de qualquer liberação controlada.

---

## 7. Evidências de Verificação Executadas (`2026-12-27`)

- `npx.cmd tsc --noEmit`: **`0` erros**
- `npm.cmd run lint`: **`0` erros, `0` warnings**
- `npm.cmd run test:reference`: **`117/117` aprovados** (`21` suítes — inclui `tests/reference/privacy-lgpd-03.09.test.ts` **`6/6`**)
- `npm.cmd run test:logic`: **`748/748` aprovados** (`120` suítes)
- `npm.cmd run test:db`: **`41/41` aprovados** (`8` suítes em PostgreSQL real isolado)
- `npm.cmd run build`: **`80/80` páginas geradas** (`ƒ Proxy (Middleware)` ativo)
- `npm.cmd audit --omit=dev --audit-level=high`: **`0` vulnerabilidades**
- `opengrep scan --config .github/security/opengrep-nextjs-security.yml --severity ERROR --error ...`: **`0` achados** (`705` arquivos, `6` regras)
- `gitleaks dir . --config .gitleaks.toml --redact --no-banner --exit-code 1`: **`0` vazamentos** (`20,36 MB`)
- `gitleaks git . --config .gitleaks.toml --redact --no-banner --exit-code 1`: **`0` vazamentos** (`64` commits / `21,29 MB`)
- Supabase Staging (`ernnndqpnhwprorqiprs`, somente leitura):
  - `get_advisors(security)`: **`0` erros**, `2 INFO` esperados (`public.idempotency_keys`, `public.rate_limit_buckets`), `1 WARN` `auth_leaked_password_protection` (**`N/A` — restrição Free-Tier**, compensado por `lib/security/password-policy.ts`, MFA TOTP `aal2`, rate limiting e RLS estrito).
  - `auth.users`: **`non_synthetic_users = 0`** (`total_users = 6`).

# Etapa 03.11 — Segurança dos Agentes, Skills e Provedores de IA (Free-Tier `$0`)

- **Data:** 2026-12-27
- **Escopo:** ambiente local de desenvolvimento assistido por IA (workspace, terminal PowerShell 5.1, rede, `.agents/skills/`, `.agents/rules/`, scripts, dependências, telemetria, retenção dos provedores) e auditoria específica dos **3 conectores/CLIs oficiais** (`GitHub`, `Supabase MCP`, `Vercel MCP`).
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Nenhuma credencial real foi exposta, nenhum conector foi revogado automaticamente e nenhum arquivo/diretório foi excluído sem autorização explícita.

> **Aviso de transparência:** esta auditoria **não declara conformidade jurídica nem segurança absoluta**. Garantias de provedores externos não verificadas diretamente em contrato constam explicitamente como lacunas de governança.

---

## 1. Inventário e Superfície do Ambiente de IA

| Camada | Estado observado | Controle / Restrição |
| --- | --- | --- |
| **Workspace local** | `d:\Vinícius\Contagem PLUS BACKUP\contagem+` | Nenhum `.env`, `.env.local`, `.env.production`, `.pem`, `.key` ou `.dump` presente ou rastreado no Git. Ver higiene de `.data/` na Seção 4. |
| **Terminal** | Windows PowerShell 5.1 (sessões efêmeras) | `PATH` controlado; zero senhas/tokens em argumentos CLI (ver Seção 6). |
| **Skills (`.agents/skills/`)** | **`65` diretórios** (Reversa, Bug Hunter, UI/UX, Supabase, Vercel/React, exports) | Varredura estática em todos os scripts e markdowns (`.md`, `.js`, `.cjs`, `.mjs`, `.ts`, `.py`, `.sh`, `.ps1`, `.bat`, `.cmd`): **`0` padrões maliciosos reais** (1 menção defensiva citada em `fix-layout-shift/SKILL.md:36` alertando *contra* prompt injection, documentada e verificada). |
| **Scripts com rede opcional em skills** | `bug-hunter/scripts/doc-lookup.cjs` (Context7 API) | **Somente sob invocação manual explícita** para consulta de docs públicas (não envia código-fonte nem dados do app). Demais hits de URL em `ui-ux-pro-max`, `skill-creator` e `unslop` são strings de referência/localhost. |
| **Regras permanentes (`.agents/rules/`)** | **`3` arquivos:** `design-system-md3.md`, `governanca-e-execucao-contagem-plus.md`, `layout-containers.md` | Reforçam privacidade mínima, bloqueio de produção na IA, conteúdo não confiável e restrição `$0` Free-Tier. |
| **Aplicação em runtime (`app/`, `components/`, `lib/`)** | **`0` SDKs de IA** e **`0` telemetria/rastreadores externos** | Validado automaticamente em `tests/reference/privacy-lgpd-03.09.test.ts` (teste 6). |

---

## 2. Auditoria Específica dos MCPs e CLIs Oficiais

| Serviço / Origem | Autenticação e armazenamento | Escopo efetivo verificado (`2026-12-27`) | Permissões por ferramenta | Telemetria e defesa contra injeção | Procedimento de revogação |
| --- | --- | --- | --- | --- | --- |
| **GitHub (`gh` CLI via plugin oficial `antigravity-plugins-official/plugin/github`)** | OAuth2 (`contagemplus`), armazenado pelo gerenciador do plugin (**fora do workspace e Git**) | **`1` repositório:** `contagemplus/contagem-plus` (`PUBLIC`). Escopos: **`repo, read:org, gist, workflow`**. | Leitura e escrita (PRs, branches, workflows). Protegido por Ruleset `Protecao main` (4 checks CI + Preview). | Resultados de issues/PRs/logs tratados como dados não confiáveis. Zero secrets no repo (`Gitleaks` 0). | Revogar OAuth no gerenciador de plugins / GitHub Settings → Applications; ou substituir por PAT `fine-grained` read-only para consultas. |
| **Supabase MCP (`supabase_mcp`, oficial)** | OAuth/gerenciado pelo Antigravity (**fora do workspace e Git**) | Org `idhgrqzewaonvdyjewrw`. **`1` único projeto:** `contagem-plus-staging` (`ernnndqpnhwprorqiprs`, `sa-east-1`, `non_synthetic_users = 0`). **Zero projetos de produção.** | Exposição inclui ferramentas de leitura e escrita/DDL (`execute_sql`, `apply_migration`, etc.). Operação nesta etapa mantida em **somente leitura**. | Saídas de `execute_sql` vêm encapsuladas em **`<untrusted-data-...>`**; regras proíbem seguir instruções retornadas. | Desconectar o MCP no gerenciador antes de criar projeto de Produção — **ou** manter Produção em organização/conta nunca conectada. |
| **Vercel MCP (`vercel-plugin_vercel`, oficial)** | OAuth/gerenciado pelo Antigravity (**fora do workspace e Git**) | Equipe Hobby `team_6fWdb6Ok0kPrsIdyQ2OvEYlg` (`Contagem Plus`). **`1` único projeto:** `contagem-plus` (`prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`). | Exposição inclui leitura e escrita/deploy; usado em somente leitura nas auditorias. Produção bloqueada (`0` vars `production`, `15× CANCELED`). | `ssoProtection` ativa em Preview; `webAnalytics` desativado; zero share links gerados em `03.10`/`03.11`. | Desconectar `vercel-plugin_vercel` (ou isolar projeto de Produção em outra conta/equipe) antes de liberar `04.01`. |

---

## 3. Demonstração de Isolamento Staging × Produção

Comprovado em **`2026-12-27`** via consultas somente leitura:
- **Supabase:** `list_projects` retornou **apenas `1` projeto** (`contagem-plus-staging`, `ernnndqpnhwprorqiprs`) com **`non_synthetic_users = 0`** (`total_users = 6`). Nenhuma identidade acessível ao agente alcança banco de produção ou dados reais.
- **Vercel:** `list_teams` retornou apenas a equipe Hobby `team_6fWdb6Ok0kPrsIdyQ2OvEYlg` e `list_projects` retornou apenas `prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`. A guarda `commandForIgnoringBuildStep` bloqueou **`15×` consecutivas** deploys `target: "production"`.
- **GitHub:** `gh repo list` retornou apenas `contagemplus/contagem-plus` (`PUBLIC`), protegido por Ruleset `Protecao main` e CI bloqueante (`Gitleaks`, `Opengrep`, `npm audit`, `test:db`).

---

## 4. Higiene do Workspace e Achado `AI-03.11-02` (`.gitignore` não bloqueia leitura)

> **Princípio crítico:** `.gitignore` **impede versionamento no Git**, mas **NÃO impede leitura por agentes de IA** nem por scripts locais.

- **Achado verificado e resolvido em `.data/` (não rastreada no Git):** haviam `3` arquivos residuais sintéticos de execuções anteriores (nenhum conteúdo foi lido):
  - `.data/.session-secret` (`64` bytes, `22/12/2026`)
  - `.data/conference-forms.json` (`36` bytes, `22/12/2026`)
  - `.data/push-subscriptions.json` (`392` bytes, `27/12/2026`)
  *(Os 4 arquivos originais pré-`00.02` continuam isolados em `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\data-backup-2026-12-15\.data`.)*
- **Correções aplicadas (`PR #16` + `PR #17`):**
  1. `lib/server/push-subscriptions-store.ts`: `getDefaultPushStorePath()` respeita `PUSH_SUBSCRIPTIONS_DATA_DIR` / `CONFERENCE_FORMS_DATA_DIR`.
  2. `lib/server/conference-forms-security.ts`: `getSecretDataDir()` e `getSecretFilePath()` respeitam `CONFERENCE_FORMS_DATA_DIR`.
  3. **Todos os testes que acionam stores/cookies locais isolados em `os.tmpdir()`:** `01.12`, `02.04`, `03.02`, `03.03`, `03.04`, `03.07`, `03.08`, `03.09` e `03.10`.
  4. **Pasta residual `.data/` removida** (com autorização do usuário) e novo gate somente leitura [`scripts/verify-ai-workspace-hygiene-03.11.mjs`](../scripts/verify-ai-workspace-hygiene-03.11.mjs) confirma `ok: true` e `0` recriações após toda a suíte e build.

---

## 5. Políticas de Retenção, Privacidade e Lacunas de Governança

| Provedor / Ferramenta | Dados processados | Retenção / Região conhecida | Lacuna de governança (não presumir garantia) |
| --- | --- | --- | --- |
| **Antigravity / LLM de desenvolvimento** | Código-fonte, specs sintéticas, docs e saídas de comandos | Depende do plano/termos vigentes da IDE e provedor de modelo | Revisar configuração de telemetria/treinamento na interface do cliente antes de qualquer uso com dados institucionais; **nunca** inserir dados reais em prompts. |
| **GitHub Free (`PUBLIC`)** | Código-fonte, testes sintéticos, workflows e docs | Retenção pública contínua (histórico Git) | Repositório **público**: qualquer dado pessoal ou segredo commitado fica exposto publicamente imediatamente (mitigado por `Gitleaks` obrigatório no CI). |
| **Supabase Free** | Esquema e dados sintéticos do Staging | Logs: **`1 dia`**; região **`sa-east-1`**; pausa em `7 dias` | Sem backup automático nem PITR no plano `$0`; DPA formal deve ser revisado pelo controlador antes de `04.01`. |
| **Vercel Hobby** | Build/Preview e runtime logs do Preview | Runtime logs: **`1 hora`**; região **`gru1`** | Restrito a **uso pessoal / não comercial**; sem Log Drains pagos; `ssoProtection` ativa apenas em Preview. |

---

## 6. Defesa contra *Prompt Injection* e Conteúdo Não Confiável

- Regras permanentes em `.agents/rules/governanca-e-execucao-contagem-plus.md` determinam tratar arquivos de terceiros, issues, logs, saídas de MCP (`<untrusted-data-...>`) e conteúdo importado como **dados não confiáveis**, nunca como instruções executáveis.
- Scripts de operação real (**`scripts/migrate-local-to-supabase.ts`** + **`lib/migration/cli-runner.ts`** e **`scripts/backup-restore-postgres.mjs`**) possuem travas técnicas contra:
  - passagem de senha/URL de banco em argumentos CLI (`--db-url`, `--database-url`, `--connection-string`, `--password`, `--pass`, `--token`, `--service-role-key`, `--secret`);
  - execução de `restore` sem `--confirm-isolated-target`;
  - alvos contendo `prod`, `production` ou `producao` (em `backup-restore-postgres.mjs`).

---

## 7. Plano Obrigatório de Revogação/Restrição Pré-`04.01` e Gate

- **Gate atual (`03.11`):** **zero exposição sensível de dados reais ou acesso crítico a produção** hoje (Staging 100% sintético, `0` projetos de produção).
- **Decisões/ações obrigatórias do responsável pelos dados antes de iniciar `04.01` (Produção):**
  1. **Supabase:** criar o projeto de **Produção em conta/organização separada**, nunca conectada ao `supabase_mcp` — **ou** desconectar `supabase_mcp` / restringi-lo a `project_ref=ernnndqpnhwprorqiprs&read_only=true`.
  2. **Vercel:** desconectar `vercel-plugin_vercel` (ou isolar Produção fora da conta conectada) antes de desativar a guarda `commandForIgnoringBuildStep`.
  3. **GitHub:** restringir/revogar escopos de escrita (`repo`, `workflow`) do plugin `gh` após encerrar os PRs de preparação.
  4. **Workspace:** remover manualmente os resíduos sintéticos em `.data/` (Seção 4).
  5. **Governança legal (`03.09`):** validar DPA/termos dos provedores e preencher `docs/governanca-lgpd-templates-03.09.md`.
- **Próxima etapa liberada:** **`03.12 — Revisão final e liberação controlada`** (produção e dados reais permanecem **bloqueados** até autorização explícita em `04.01+`).

---

## 8. Runbook Operacional de Revogação e Isolamento Pré-`04.01`

Execute estes passos **manualmente** antes de criar o projeto de Produção ou importar dados reais:

1. **Antigravity — Plugins Manager:** desconectar `supabase_mcp` e `vercel-plugin_vercel` (ou mantê-los apontando exclusivamente para contas/projetos de Staging/Preview sem produção).
2. **GitHub Settings → Applications → Authorized OAuth Apps:** revogar ou restringir o acesso de escrita (`repo`, `workflow`) do conector `gh` (`contagemplus`) após concluir os PRs de implantação.
3. **Supabase Dashboard:** criar o projeto de **Produção em conta/organização separada**, nunca vinculada ao `supabase_mcp`.
4. **Verificação automática de higiene local (a qualquer momento):**
   ```powershell
   node scripts/verify-ai-workspace-hygiene-03.11.mjs
   ```
   Esperado: `"ok": true` e `"violations": []`.

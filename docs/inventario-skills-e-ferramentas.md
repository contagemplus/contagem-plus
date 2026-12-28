# Inventário de Skills, Plugins e Ferramentas — Contagem+ (Etapa 00.01)

Data de verificação: `2026-12-15`  
Escopo: Preparação conjunta do ambiente local para as fases `01-LocalStorage`, `02-Migracao` e `03-Pos-deploy`, sem alterações no código-fonte da aplicação, sem ativação de MCPs externos e sem execução de auditorias.

---

## Higiene e Privacidade (Concluído antes de `00.02`)

Os arquivos sensíveis/operacionais anteriormente presentes no workspace acessível ao agente foram **isolados e movidos com segurança** (sem leitura do conteúdo) para fora do repositório:

- Origem removida do workspace: `.data/` (`4` arquivos: `.session-secret`, `conference-forms.json`, `uploads/img_1796215740328_77554847b369.jpg`, `uploads/img_1796219137614_4885de1546b6.jpg`).
- Backup verificado (mesma contagem e tamanho exato em bytes): `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\data-backup-2026-12-15\.data`
- Regra mantida: `.gitignore` conserva `.data/` ignorado, mas nenhum dado real ou segredo permanece dentro do workspace acessível à IA. Use apenas dados sintéticos nos testes.

---

## 1. Agent Skills Instaladas Nesta Etapa (29 skills em `.agents/skills/`)

Mecanismo nativo utilizado: diretório de descoberta do workspace `.agents/skills/<nome>/SKILL.md` (conforme `agy-customizations`). Todas as 29 skills foram auditadas antes da cópia e validadas com frontmatter YAML (`name` e `description`).

### 1.1 Reversa — Descoberta e Migração (`sandeco/reversa`)
- **Origem:** `https://github.com/sandeco/reversa` (pacote `reversa@1.3.6`, commit `0d4e01d`, versão dos metadados das skills `1.0.0`)
- **Licença:** MIT
- **Observação:** Não foi executado `npx reversa install` para evitar criação automática de `.reversa/` ou alteração de `AGENTS.md` e sobrescrita da skill `impeccable` já existente. Os diretórios dos agentes foram instalados seletivamente em `.agents/skills/` (irmãos entre si, compatíveis com a resolução relativa do orquestrador `reversa`).

| Nome exato | Caminho | Acionamento | Fase(s) de uso | Status |
|---|---|---|---|---|
| `reversa` | `.agents/skills/reversa/SKILL.md` | `/reversa` ou menção à skill | `01.01`, `01.14`, `03.01` | Instalada e validada |
| `reversa-scout` | `.agents/skills/reversa-scout/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-archaeologist` | `.agents/skills/reversa-archaeologist/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-detective` | `.agents/skills/reversa-detective/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-architect` | `.agents/skills/reversa-architect/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-writer` | `.agents/skills/reversa-writer/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-reviewer` | `.agents/skills/reversa-reviewer/SKILL.md` | Via `reversa` | `01.01` | Instalada e validada |
| `reversa-sync` | `.agents/skills/reversa-sync/SKILL.md` | `/reversa-sync` ou via `reversa` | `01.x`–`03.x` (convergência) | Instalada e validada |
| `reversa-resume` | `.agents/skills/reversa-resume/SKILL.md` | Via `reversa` | Retomada de sessões | Instalada e validada |
| `reversa-migrate` | `.agents/skills/reversa-migrate/SKILL.md` | `/reversa-migrate` ou menção | `02.01` | Instalada e validada |
| `reversa-paradigm-advisor` | `.agents/skills/reversa-paradigm-advisor/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |
| `reversa-curator` | `.agents/skills/reversa-curator/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |
| `reversa-strategist` | `.agents/skills/reversa-strategist/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |
| `reversa-designer` | `.agents/skills/reversa-designer/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |
| `reversa-screen-translator` | `.agents/skills/reversa-screen-translator/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |
| `reversa-inspector` | `.agents/skills/reversa-inspector/SKILL.md` | Via `reversa-migrate` | `02.01` | Instalada e validada |

### 1.2 Auditoria de Bugs, Refatoração, UI/UX e Banco

| Nome exato | Origem | Versão / Commit | Licença | Caminho | Acionamento | Fase(s) de uso | Status |
|---|---|---|---|---|---|---|---|
| `untangle-codebase` | `https://github.com/caldoai/skills` (`skills/untangle-codebase`) | `d5b68da` | MIT | `.agents/skills/untangle-codebase/SKILL.md` | Invocação explícita pelo usuário/etapa (`disable-model-invocation: true`) | `01.04` | Instalada e validada |
| `bug-hunter` | `https://github.com/codexstar69/bug-hunter` | `v3.2.1` (`b412f98`) | MIT | `.agents/skills/bug-hunter/SKILL.md` | `/bug-hunter` ou invocação da skill | `01.03`, `01.05`, `03.01` | Instalada via CLI oficial (`doctor` OK, manifesto `.bug-hunter-install-manifest.json` verificado) |
| `better-interface` | `https://github.com/jakubkrehel/skills` (`skills/better-interface`) | `f8457b0` | MIT | `.agents/skills/better-interface/SKILL.md` | Sob demanda / contexto UI | `01.06`, `01.09`, `03.07` | Instalada e validada (obs.: sub-skills não solicitadas `better-ui`, `better-writing` e `better-motion` foram omitidas) |
| `better-layout` | `https://github.com/jakubkrehel/skills` (`skills/better-layout`) | `f8457b0` | MIT | `.agents/skills/better-layout/SKILL.md` | Sob demanda / via `better-interface` | `01.06`, `01.09`, `03.07` | Instalada e validada |
| `better-typography` | `https://github.com/jakubkrehel/skills` (`skills/better-typography`) | `f8457b0` | MIT | `.agents/skills/better-typography/SKILL.md` | Sob demanda / via `better-interface` | `01.06` | Instalada e validada |
| `better-colors` | `https://github.com/jakubkrehel/skills` (`skills/better-colors`) | `f8457b0` | MIT | `.agents/skills/better-colors/SKILL.md` | Sob demanda / via `better-interface` | `01.06`, `01.09` | Instalada e validada |
| `better-accessibility` | `https://github.com/jakubkrehel/skills` (`skills/better-accessibility`) | `f8457b0` | MIT | `.agents/skills/better-accessibility/SKILL.md` | Sob demanda / via `better-interface` | `01.09`, `03.07` | Instalada e validada |
| `critique-screen` | `https://github.com/Owl-Listener/designer-skills` (`visual-critique/commands/critique-screen.md` + 7 sub-skills em `visual-critique/skills/`) | `42241ae` | MIT | `.agents/skills/critique-screen/SKILL.md` (+ `./references/critique-*`) | `/critique-screen` ou invocação da skill | `01.06`, `01.09`, `03.07` | Adaptada ao formato Antigravity (`SKILL.md` + `references/`) e validada |
| `unslop` | `https://github.com/heydamir/unslop` (`skills/unslop`) | `896748a` | CC-BY-4.0 | `.agents/skills/unslop/SKILL.md` | Sob demanda / refino visual | `01.06` | Instalada e validada (scripts `snapshot.mjs`, `story.mjs`, `story-path.mjs` revisados) |
| `emil-design-eng` | `https://github.com/emilkowalski/skill` (`skills/emil-design-eng`) | `8660ace` | MIT | `.agents/skills/emil-design-eng/SKILL.md` | Sob demanda / microinterações | `01.06`, `01.07` | Instalada e validada |
| `fix-layout-shift` | `https://github.com/emilkowalski/skill` (`skills/fix-layout-shift`) | `8660ace` | MIT | `.agents/skills/fix-layout-shift/SKILL.md` | Sob demanda / CLS e skeleton | `01.07`, `01.08`, `03.05` | Instalada e validada |
| `supabase` | `https://github.com/supabase/agent-skills` (`skills/supabase`) | `0.1.2` (`c9be0e9`) | MIT | `.agents/skills/supabase/SKILL.md` | Sob demanda (Fase `02`+) | `02.03`–`02.07`, `03.02`–`03.04` | Instalada e validada (sem configurar MCP externo) |
| `supabase-postgres-best-practices` | `https://github.com/supabase/agent-skills` (`skills/supabase-postgres-best-practices`) | `1.1.1` (`c9be0e9`) | MIT | `.agents/skills/supabase-postgres-best-practices/SKILL.md` | Sob demanda (Fase `02`+) | `02.03`, `02.07`, `03.02`, `03.04` | Instalada e validada |

---

## 2. Plugins, Skills e Regras Já Existentes no Ambiente (Preservados)

### 2.1 Plugins Globais do Antigravity (`C:\Users\Cervantes BHZ\.gemini\config\plugins\`)
- **`superpowers`** (`v7.0.2-agy.a9b6a98c`, `obra/superpowers`, MIT): `brainstorming`, `diagnosing-superpowers`, `dispatching-parallel-agents`, `executing-plans`, `finishing-a-development-branch`, `receiving-code-review`, `requesting-code-review`, `subagent-driven-development`, `systematic-debugging`, `test-driven-development`, `using-git-worktrees`, `using-superpowers`, `verification-before-completion`, `writing-plans`, `writing-skills`.
- **`chrome-devtools-plugin`** (`v1.14.0`): `a11y-debugging`, `chrome-devtools`, `cookie-debugging`, `debug-optimize-lcp`, `inspect-in-devtools`, `memory-leak-debugging`, `troubleshooting`.
- **`modern-web-guidance-plugin`** (`v1.0.5`): `modern-web-guidance`, `chrome-extensions`.

### 2.2 Skills Pré-existentes no Workspace (36 pastas em `.agents/skills/`, preservadas)
- **Domínio Contagem+ e Design System:** `contagem-plus-core`, `contagem-plus-exports`, `material-design-3`, `ui-ux-pro-max`, `impeccable`, `frontend-design`, `mobile-design`, `accessibility`, `transitions-dev`, `web-design-guidelines`, `web-quality-audit`, `webapp-testing`.
- **Engenharia, React/Next.js, Dados e Visualização:** `vercel-react-best-practices`, `vercel-composition-patterns`, `codebase-design`, `improve-codebase-architecture`, `systematic-debugging`, `skill-creator`, `pdf`, `spreadsheet`, `charting`, `data-visualization`, `build-dashboard`, `kpi-dashboard-design`, `design-kpis`, `data-storytelling`, `metric-diagnostics`, `validate-data`, `analyze-data-quality`, `accessibility-and-inclusive-visualization`, `react-and-nextjs-data-visualization`, `reports-pdfs-and-slide-automation`, `statistical-and-uncertainty-visualization`, `testing-data-visualizations`, `typescript-data-visualization-engineering`, `visualization-strategy-and-critique`.
- **Documentação oficial do Next.js:** `AGENTS.md` referencia a documentação empacotada do projeto em `node_modules/next/dist/docs/` (`next@16.4.6`), atendendo às diretrizes oficiais de Next.js 16.3+ sem necessidade de skill externa obsoleta.

### 2.3 Regras Permanentes Preservadas
- `AGENTS.md`
- `.agents/rules/design-system-md3.md`

---

## 3. Scanners Independentes de Segurança (Não são Agent Skills)

| Ferramenta | Origem oficial | Versão | Licença | Caminho / Requisito | Verificação local | Uso no CI e fase prevista |
|---|---|---|---|---|---|---|
| **Gitleaks** | `https://github.com/gitleaks/gitleaks` | `v8.30.1` | MIT | `%LOCALAPPDATA%\contagem-tools\gitleaks\gitleaks.exe` | SHA-256 do ZIP validado (`d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`); `gitleaks.exe version` → `8.30.1` (`exit 0`). Nenhum scan executado. | GitHub Actions (`gitleaks/gitleaks-action` ou binário) em `01.12`, `02.02`, `03.10`. |
| **Opengrep** | `https://github.com/opengrep/opengrep` | `v2.1.0` | LGPL-2.1 | `%LOCALAPPDATA%\contagem-tools\opengrep\opengrep.exe` (+ DLLs MinGW incluídas no ZIP oficial) | SHA-256 do `opengrep_windows_x86.zip` registrado (`de250811f7209619e4fdafff55e5f13cb24a70c9cb0ea86435c2c92393ea04ab`); `opengrep.exe --version` → `2.1.0` (`exit 0`). Nenhum scan executado. | Compatível com CI Linux (`opengrep` binary / rulesets Semgrep OSS) em `01.12`, `02.02`, `03.10`. |
| **OWASP ZAP** | `https://github.com/zaproxy/zaproxy` | `v2.17.1` | Apache-2.0 | `%LOCALAPPDATA%\contagem-tools\zap\zap-local.cmd` + JRE 21 portátil (`%LOCALAPPDATA%\contagem-tools\jre21\jdk-21.0.13.1+2-jre`, GPLv2+CE) | SHA-256 validados: `OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip` (`e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1`) e `ZAP_2.17.1_Core.zip` (`2701b3e6b2df74d6c68af6aa3a1bbe0185eb3ba56c304fd48e921c4beefa5070`); `zap-local.cmd -cmd -version` → `2.17.1` (`exit 0`). Nenhum scan executado. | Execução local via `zap-local.cmd` e no CI (`03.10`) via `zaproxy/action-baseline` contra Vercel Preview. |
| **Bandit** | `https://github.com/PyCQA/bandit` | — | Apache-2.0 | **Não aplicável / não instalado** | Não há código Python de aplicação no projeto (apenas 2 scripts utilitários em `scratch/` e sem runtime Python instalado). | Instalar apenas se surgir backend/serviço Python relevante. |
| **k6** | `https://github.com/grafana/k6` | — | AGPL-3.0 | **Adiado / não instalado** | Condicionado à etapa `03.08 — Teste de carga com k6`. | Instalar ou rodar via CI apenas em `03.08`. |

---

## 4. Alternativas e Ferramentas Opcionais NÃO Instaladas (e Justificativa)

- **`vercel-labs/next-skills`:** Repositório oficial arquivado/migrado; o próprio `README.md` informa que `next-best-practices` foi substituído pela documentação local `node_modules/next/dist/docs/` + `AGENTS.md` no Next.js 16.3+ (projeto atual usa `next@16.4.6`).
- **`Leonxlnx/taste-skill`:** Não instalado para evitar sobreposição/conflito com `impeccable`, `frontend-design`, `ui-ux-pro-max`, `material-design-3`, `unslop` e as regras permanentes do MD3 (`design-system-md3.md`).
- **Agentes extras de `sandeco/reversa`:** Omitidos agentes fora do escopo (`reversa-pricing-*`, `reversa-n8n`, `reversa-arquitetura-3d`, `reversa-docs-*`, `reversa-forward*`, `impeccable`, etc.) para não inflar a descoberta de skills nem conflitar com `.agents/skills/impeccable/`.
- **Demais sub-skills de `Owl-Listener/designer-skills`, `emilkowalski/skill`, `jakubkrehel/skills` (`afk`, `better-motion`, `better-ui`, `better-writing`) e `caldoai/skills` (`prune-tests`):** Omitidas por redundância com `transitions-dev`, `impeccable` e `webapp-testing`, evitando instalação desnecessária de pacotes inteiros.
- **PWA / Segurança / MCPs externos:** Cobertos localmente por `modern-web-guidance`, `chrome-devtools-plugin`, `web-quality-audit`, `bug-hunter`, `gitleaks` e `opengrep`. Não foram instalados nem ativados MCPs externos (Supabase, Vercel, Figma), nem ferramentas opcionais (`Strix`, `Cloudflare`, `Doppler/Infisical`, `Redis`).

---

## 5. Status de Indexação e Próximo Passo

- **Indexação verificada na sessão atual:** Todas as **14 skills autodescobertas** (`reversa`, `reversa-migrate`, `bug-hunter`, `better-interface`, `better-layout`, `better-typography`, `better-colors`, `better-accessibility`, `critique-screen`, `unslop`, `emil-design-eng`, `fix-layout-shift`, `supabase`, `supabase-postgres-best-practices`) já estão ativas e indexadas no catálogo do Antigravity sem necessidade de recarregar a sessão. As outras **15 skills** (`untangle-codebase` e os 14 subagentes internos do Reversa) usam intencionalmente `disable-model-invocation: true` para carregamento explícito/orquestrado.
- **Próximo passo:** Iniciar `Contagem-plus-prompts/00-Preparacao/00.02-regras-permanentes-git-local-e-backup.md` para consolidar regras permanentes, inicializar o Git local e configurar a rotina de backup.

---

## 6. Atualização V4 (2026-12-22) — Integrações Oficiais (Skills, CLIs e MCPs)

### 6.1 Skills oficiais confirmadas no workspace
- **Supabase:** `supabase` (`0.1.2`) e `supabase-postgres-best-practices` (`1.1.1`) em `.agents/skills/`.
- **Vercel / React / UX:** `vercel-react-best-practices`, `vercel-composition-patterns` e `web-design-guidelines` em `.agents/skills/`.
- **Next.js 16.4.6:** documentação oficial empacotada em `node_modules/next/dist/docs/` referenciada por `AGENTS.md`.

### 6.2 Disponibilidade local de CLIs oficiais (verificação read-only em `2026-12-22`)
| CLI | Status neste host Windows | Quando é necessária |
| --- | --- | --- |
| `gh` (GitHub CLI) | **Conectada via plugin oficial `antigravity-plugins-official/plugin/github`** (OAuth2, conta `contagemplus`, sem exposição de tokens) | Etapa `02.02+` (inspeção de CI/PRs/Rulesets no repositório `contagemplus/contagem-plus`) |
| `supabase` (Supabase CLI) | Não instalada | Etapas `02.03`–`02.07` remotas em Staging (`supabase db push`, `advisors`) e `04.01` pelo operador |
| `vercel` (Vercel CLI) | Não instalada | Etapa `02.08` (Preview com dados sintéticos) e `04.01` pelo operador |
| `docker` / `psql` | Não instalados | Opcional para `pg_dump`/validação local (testes locais usam `@electric-sql/pglite`) |

### 6.3 Política de MCPs e integrações oficiais (GitHub, Supabase, Vercel)
- **GitHub:** plugin oficial `antigravity-plugins-official/plugin/github` (`gh`) autorizado e conectado em `22/12/2026` via OAuth2 (conta `contagemplus`), sem tokens em chat, código ou repositório.
- **Supabase e Vercel:** permanecem **desativados e não autenticados** até autorização explícita por serviço, identidade e projeto (começando em modo somente leitura em ambiente de testes/staging).
- **Produção (`04.01`–`04.05`):** conectores de produção nunca são ativados nem acessíveis à IA; credenciais e dados reais ficam exclusivamente sob custódia do operador autorizado fora do workspace.

---

## 7. Revisão da Etapa 03.11 (`2026-12-27`) — Estado Real Verificado

Esta seção atualiza o inventário conforme a auditoria real executada em [`auditoria-agentes-ia-03.11.md`](./auditoria-agentes-ia-03.11.md):

- **Workspace `.agents/`:** **`65` skills** em `.agents/skills/` (nenhum padrão malicioso ou de exfiltração encontrado) e **`3` regras permanentes** em `.agents/rules/` (`design-system-md3.md`, `governanca-e-execucao-contagem-plus.md`, `layout-containers.md`).
- **Scanners/ferramentas locais fora do Git (`%LOCALAPPDATA%\contagem-tools\`):**
  - `Gitleaks 8.30.1` (SHA-256 verificado)
  - `Opengrep 2.1.0` (SHA-256 verificado)
  - `OWASP ZAP 2.17.1` + `OpenJDK JRE 21.0.13.1+2` (SHA-256 verificado)
  - `Grafana k6 v2.4.0` (instalado em `03.08`, SHA-256 verificado)
- **Integrações oficiais efetivamente conectadas (somente Free-Tier `$0`, zero produção):**
  1. **GitHub (`gh` CLI via plugin oficial):** OAuth2 conectado como `contagemplus`; acesso efetivo a `1` repositório (`contagemplus/contagem-plus`, `PUBLIC`); escopos `repo, read:org, gist, workflow`.
  2. **Supabase MCP (`supabase_mcp`):** conectado à org `idhgrqzewaonvdyjewrw`; acesso efetivo a **`1` único projeto** (`contagem-plus-staging`, `ernnndqpnhwprorqiprs`, `sa-east-1`, `non_synthetic_users = 0`); **zero** projetos de produção.
  3. **Vercel MCP (`vercel-plugin_vercel`):** conectado à equipe Hobby `team_6fWdb6Ok0kPrsIdyQ2OvEYlg` (`Contagem Plus`); acesso efetivo a **`1` único projeto** (`contagem-plus`, `prj_wWeLcGvH2T1oALTuT3UpftNtNZeW`, Preview protegido por `ssoProtection`, produção bloqueada **15× `CANCELED`**).
- **Revogação/isolamento pré-`04.01`:** obrigatório antes de qualquer criação ou importação de produção conforme Seção 7 de [`auditoria-agentes-ia-03.11.md`](./auditoria-agentes-ia-03.11.md).

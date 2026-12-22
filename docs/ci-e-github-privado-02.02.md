# GitHub privado e integração contínua (CI) — Etapa 02.02

Data: 21/12/2026  
Status: **Preparação local concluída e validada — pendente URL do repositório GitHub privado e autorização explícita para `origin` + primeiro `git push`.**  
Restrições respeitadas: **nenhum** repositório remoto criado, **nenhum** `git push` executado, `gh` CLI não instalado, **nenhum** segredo exposto, **nenhum** scan externo ZAP executado.

---

## 1. Arquitetura do CI (`.github/workflows/ci.yml`)

- **Gatilhos:** `push` e `pull_request` na branch `main` (sem `pull_request_target`).
- **Permissões mínimas:** `permissions: contents: read`.
- **Concorrência:** `cancel-in-progress: true` por workflow/ref.
- **Segredos no CI:** **0 referências** a `${{ secrets.* }}` (seguro para PRs não confiáveis).
- **Actions de terceiros:** apenas `actions/checkout@v4` e `actions/setup-node@v4`.

| Job | Objetivo | Bloqueio |
| --- | --- | --- |
| `quality-and-build` | Node 22, `npm ci`, `tsc --noEmit`, `lint`, `test:reference`, `test:logic`, `build` (`NODE_ENV=production`) | Falha em erro de tipo, lint, teste ou build |
| `security-gitleaks` | `fetch-depth: 0`, Gitleaks `8.30.1` com SHA-256 verificado; `dir .` e `git .` com `--config .gitleaks.toml --redact --exit-code 1` | Bloqueia qualquer segredo não listado |
| `security-opengrep` | Opengrep `v2.1.0` com SHA-256 verificado; `scan --severity ERROR --error app components lib public/sw.js` | Bloqueia qualquer achado `ERROR` |
| `security-dependencies` | `npm audit --omit=dev --audit-level=critical` | Bloqueia vulnerabilidade `critical` em produção |

### Digests SHA-256 Linux fixados (GitHub Releases oficial)

- `gitleaks_8.30.1_linux_x64.tar.gz`: `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`
- `opengrep_linux_x86` (`v2.1.0`): `d6a68a84c01a3d8ee933f60847decf1b4d0fd7791a26833b32b95922baf28974`

---

## 2. Escopo de regras e exceções mínimas

### `.gitleaks.toml` (UTF-8 sem BOM)
- `[extend] useDefault = true`
- `[allowlist]` restrita a:
  - diretórios locais gerados (`node_modules/`, `.next/`, `.git/`);
  - 2 falsos positivos de skill de terceiros verificados em `01.12` (`.agents/skills/bug-hunter/.bug-hunter-install-manifest.json`, `.agents/skills/bug-hunter/scripts/benchmark-suite.cjs`);
  - 2 arquivos de teste unitário com senhas sintéticas verificados em `01.12` (`lib/services/__tests__/account-management.test.ts`, `lib/services/__tests__/missionary-only-account-access.test.ts`).

### `.github/security/opengrep-nextjs-security.yml`
- **7 regras `ERROR`:** `ts-dom-xss-sink` (`innerHTML`, `outerHTML`, `document.write` em todos os arquivos, incluindo `app/layout.tsx`), `ts-dangerously-set-inner-html` (`dangerouslySetInnerHTML` em todos os arquivos exceto `app/layout.tsx`, bootstrap estático SW/`ChunkLoadError` verificado em `01.12`), `ts-eval-or-function`, `ts-tls-reject-unauthorized-false`, `ts-hardcoded-provider-secret`, `ts-child-process-import`, `ts-service-role-client-leak` (`NEXT_PUBLIC_*SERVICE_ROLE`).
- **1 regra `WARNING`:** `ts-math-random-in-security-token` em `lib/services/retroactive-attendance.ts`.

---

## 3. Evidências de teste de bloqueio e execução real

### Testes negativos de bloqueio (executados em diretório temporário fora do repo e removidos em seguida)

| Teste | Entrada sintética | Código de saída | Resultado |
| --- | --- | --- | --- |
| Gitleaks (`dir`) | `leak.txt` com token sintético `ghp_` + 36 alfanuméricos gerado em tempo de execução | **`1`** | Bloqueado (`leaks found: 1`, `--redact`) |
| Opengrep (`ERROR`) | `opengrep-block-test.ts` com `eval("1+1")`, `rejectUnauthorized: false` e `dangerouslySetInnerHTML` | **`1`** | Bloqueado (`3 findings in 1 file`) |

### Execução exata dos comandos do CI no repositório atual

| Comando | Código de saída | Resultado |
| --- | --- | --- |
| `gitleaks dir . --config .gitleaks.toml --redact --no-banner --exit-code 1` | **`0`** | `18,99 MB` varridos, `no leaks found` |
| `gitleaks git . --config .gitleaks.toml --redact --no-banner --exit-code 1` | **`0`** | `33` commits (`20,16 MB`) varridos, `no leaks found` |
| `opengrep scan --config .github/security/opengrep-nextjs-security.yml --severity ERROR --error app components lib public/sw.js` | **`0`** | `672` arquivos, `7` regras `ERROR`, `no findings` |
| `opengrep scan --config .github/security/opengrep-nextjs-security.yml app components lib public/sw.js` | **`0`** | `672` arquivos, `8` regras totais, `no findings` |
| `npm audit --omit=dev --audit-level=critical` | **`0`** | `3` transitivas conhecidas (`exceljs@4.4.0`: 2 high, 1 moderate; `0` critical) |

---

## 4. Revalidação pré-push (01.13 e 01.14)

| Verificação | Valor observado | Status |
| --- | --- | --- |
| Arquivos rastreados totais | `1.690` | OK |
| Rastreados violando `.gitignore` (`git ls-files -i -c --exclude-standard`) | **`0`** | OK |
| Gerados/caches/logs/backups rastreados | **`0`** | OK |
| Arquivos essenciais ignorados indevidamente (`git check-ignore`) | **`0`** (`12/12` acessíveis) | OK |
| Arquivos rastreados `> 500 KB` | `3` (todos em `.agents/skills/`: `836,4 KB`, `731,6 KB`, `555,8 KB`) | OK (nenhum `> 1 MB`) |
| Presença local de `.data/`, `.env`, `.env.local`, `tsconfig.tsbuildinfo` | Todos `False` | OK |
| Tamanho atual de `.git/` | `28,41 MB` | OK |

---

## 5. Proteção de branch recomendada (no GitHub privado)

Após criar o repositório **privado** no GitHub e enviar o código:
1. Confirmar visibilidade **Private** (Settings → General → Danger Zone).
2. Configurar Branch Protection / Ruleset para `main`:
   - Require a pull request before merging (mínimo 1 aprovação se houver mais de 1 colaborador; em conta solo pode usar Ruleset com bypass controlado).
   - Require status checks to pass before merging:
     - `Qualidade, testes e build`
     - `Segredos (Gitleaks)`
     - `Analise estatica (Opengrep)`
     - `Auditoria de dependencias (criticas)`
   - Require branches to be up to date before merging.
   - Block force pushes and deletions.
3. Ativar **Dependabot alerts** e **Secret scanning / Push protection** (se disponíveis no plano da conta).
4. Não adicionar `secrets.*` no workflow inicial até a etapa de deploy (`02.08`).

---

## 6. Comandos para conectar o repositório remoto e enviar o primeiro push (após autorização explícita)

```powershell
# 1. Confirmar branch e status limpo
$env:PATH = "D:\Arquivos de Programas\Git\cmd;$env:LOCALAPPDATA\contagem-tools\node;$env:PATH"
git status -s
git branch --show-current

# 2. Adicionar origem privada (substituir pela URL real do repositorio privado)
git remote add origin https://github.com/<usuario-ou-org>/<repo-privado>.git
git remote -v

# 3. Enviar branch main e tags de checkpoint
git push -u origin main
git push origin --tags
```

**Reversão local desta etapa:** `git reset --hard checkpoint-02.02-pre-ci` (ou `git revert <commit>`).

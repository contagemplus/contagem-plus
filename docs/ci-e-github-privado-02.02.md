# GitHub privado e integração contínua (CI) — Etapa 02.02

Data: 21/12/2026  
Status: **Preparação local e mitigação de riscos técnicos concluídas e validadas — pendente URL do repositório GitHub privado e autorização explícita para `origin` + primeiro `git push`.**  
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
| `security-opengrep` | Opengrep `v2.1.0` com SHA-256 verificado; `scan --severity ERROR --error app components lib public/sw.js public/sw-bootstrap.js` | Bloqueia qualquer achado `ERROR` (0 exclusões) |
| `security-dependencies` | `npm audit --omit=dev --audit-level=high` | Bloqueia vulnerabilidades `high` e `critical` em produção |

### Digests SHA-256 Linux fixados (GitHub Releases oficial)

- `gitleaks_8.30.1_linux_x64.tar.gz`: `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`
- `opengrep_linux_x86` (`v2.1.0`): `d6a68a84c01a3d8ee933f60847decf1b4d0fd7791a26833b32b95922baf28974`

---

## 2. Escopo de regras e correção dos riscos técnicos residuais

### `.gitleaks.toml` (UTF-8 sem BOM)
- `[extend] useDefault = true`
- `[allowlist]` restrita a:
  - diretórios locais gerados (`node_modules/`, `.next/`, `.git/`);
  - 2 falsos positivos de skill de terceiros verificados em `01.12` (`.agents/skills/bug-hunter/.bug-hunter-install-manifest.json`, `.agents/skills/bug-hunter/scripts/benchmark-suite.cjs`);
  - 2 arquivos de teste unitário com senhas sintéticas verificados em `01.12` (`lib/services/__tests__/account-management.test.ts`, `lib/services/__tests__/missionary-only-account-access.test.ts`).

### `.github/security/opengrep-nextjs-security.yml` (0 exclusões de arquivo)
- **6 regras `ERROR`:** `ts-dom-xss-sink` (`dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write` em **100%** dos arquivos, sem exceção para `app/layout.tsx`), `ts-eval-or-function`, `ts-tls-reject-unauthorized-false`, `ts-hardcoded-provider-secret`, `ts-child-process-import`, `ts-service-role-client-leak` (`NEXT_PUBLIC_*SERVICE_ROLE`).
- **1 regra `WARNING`:** `ts-math-random-in-security-token` em `lib/services/retroactive-attendance.ts`.

### Correções de riscos técnicos aplicadas (pós-`98b527c`)
1. **Eliminação total de `dangerouslySetInnerHTML` e da exceção `app/layout.tsx`:**
   - Script estático de recuperação de `ChunkLoadError` e registro do Service Worker extraído para `public/sw-bootstrap.js` (`defer`, `data-prod`, `updateViaCache: 'none'`).
   - `public/sw-bootstrap.js` incluído em `PRECACHE_ASSETS` e `isImmutableStaticAsset` em `public/sw.js`, com headers `Content-Type`, `Cache-Control: public, max-age=0, must-revalidate` e `X-Content-Type-Options: nosniff` em `next.config.ts`.
   - Exceção `paths.exclude: [app/layout.tsx]` removida do Opengrep e exceção `rel !== 'app/layout.tsx'` removida de `tests/reference/security-integrity-01.10.test.ts`.
2. **Zerar vulnerabilidades transitivas (`exceljs` e `@tailwindcss/typography`):**
   - Adicionado `overrides` em `package.json`: `"unzipper": "^0.12.5"`, `"uuid": "^11.1.1"`, `"postcss-selector-parser": "^6.1.6"`.
   - Adicionado `serverExternalPackages: ['exceljs', 'unzipper']` em `next.config.ts` (padrão oficial Next.js 16) para manter os `require` opcionais de `unzipper@0.12.5` (`@aws-sdk/client-s3` e `readable-stream`) fora do bundling SSR do Turbopack.
   - `npm audit` total e produção caíram de `5` (`2 high`, `3 moderate`) / `3` (`2 high`, `1 moderate`) para **`0` vulnerabilidades**; CI endurecido para `--audit-level=high`.

---

## 3. Evidências de testes de bloqueio, segurança, build e runtime

### Testes negativos de bloqueio (em diretório temporário fora do repo, removido após teste)

| Teste | Entrada sintética | Código de saída | Resultado |
| --- | --- | --- | --- |
| Gitleaks (`dir`) | `leak.txt` com token sintético `ghp_` + 36 alfanuméricos gerado em runtime | **`1`** | Bloqueado (`leaks found: 1`, `--redact`) |
| Opengrep (`ERROR`) | `opengrep-block-test.ts` com `eval("1+1")`, `rejectUnauthorized: false` e `dangerouslySetInnerHTML` | **`1`** | Bloqueado (`3 findings in 1 file` via `ts-dom-xss-sink` sem exclusões) |

### Validação completa após correção dos riscos

| Verificação | Código de saída | Resultado |
| --- | --- | --- |
| `npm ci` (lockfile com `overrides`) | **`0`** | `585` pacotes (`unzipper@0.12.5`, `uuid@11.1.1`, `postcss-selector-parser@6.1.6`) |
| `npm audit` (total) | **`0`** | **`0` vulnerabilidades** |
| `npm audit --omit=dev --audit-level=high` | **`0`** | **`0` vulnerabilidades** |
| `npx tsc --noEmit` | **`0`** | `0` erros |
| `npm run lint` | **`0`** | `0` erros / `10` avisos pré-existentes |
| `npm run test:reference` | **`0`** | `61/61` (`12` suítes, `0` falhas) |
| `npm run test:logic` | **`0`** | `748/748` (`120` suítes, `0` falhas) |
| `npm run build` (`NODE_ENV=production`) | **`0`** | `72/72` páginas geradas (Turbopack) |
| `npm run test:e2e:local` | **`0`** | `4/4` cenários sem erros de console, exceções ou 5xx |
| `node tests/reference/browser-pwa-offline-01.11.mjs` | **`0`** | `5/5` cenários PWA/offline OK (`60` entradas seguras incl. `/sw-bootstrap.js`, `0` vazamentos) |
| `gitleaks dir . --config .gitleaks.toml --redact --no-banner --exit-code 1` | **`0`** | `no leaks found` |
| `gitleaks git . --config .gitleaks.toml --redact --no-banner --exit-code 1` | **`0`** | `no leaks found` (revalidado pós-commit) |
| `opengrep scan --config .github/security/opengrep-nextjs-security.yml --severity ERROR --error app components lib public/sw.js public/sw-bootstrap.js` | **`0`** | `0 findings` (revalidado pós-commit com `public/sw-bootstrap.js` rastreado) |

---

## 4. Revalidação pré-push (01.13 e 01.14)

| Verificação | Valor observado | Status |
| --- | --- | --- |
| Arquivos rastreados totais | `1.690` (`+1` com `public/sw-bootstrap.js` → `1.691` pós-commit) | OK |
| Rastreados violando `.gitignore` (`git ls-files -i -c --exclude-standard`) | **`0`** | OK |
| Gerados/caches/logs/backups rastreados | **`0`** | OK |
| Arquivos essenciais ignorados indevidamente (`git check-ignore`) | **`0`** (`12/12` acessíveis) | OK |
| Arquivos rastreados `> 500 KB` | `3` (todos em `.agents/skills/`: `836,4 KB`, `731,6 KB`, `555,8 KB`) | OK (nenhum `> 1 MB`) |
| Presença local de `.data/`, `.env`, `.env.local`, `tsconfig.tsbuildinfo` | Todos removidos/ausentes | OK |
| Tamanho atual de `.git/` | `28,41 MB` | OK |

---

## 5. Proteção de branch recomendada (no GitHub privado)

Após criar o repositório **privado** no GitHub e enviar o código:
1. Confirmar visibilidade **Private** (Settings → General → Danger Zone).
2. Configurar Branch Protection / Ruleset para `main`:
   - Require a pull request before merging.
   - Require status checks to pass before merging:
     - `Qualidade, testes e build`
     - `Segredos (Gitleaks)`
     - `Analise estatica (Opengrep)`
     - `Auditoria de dependencias (altas e criticas)`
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

**Reversão local desta etapa:** `git reset --hard checkpoint-02.02-pre-risk-fixes` (ou `git reset --hard checkpoint-02.02-pre-ci` para desfazer toda a `02.02`).

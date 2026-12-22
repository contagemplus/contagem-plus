# Relatório de organização, limpeza e higienização — Etapa 01.13

Data: 21/12/2026  
Tag de rollback pré-limpeza: `checkpoint-01.13-pre-cleanup` (`a5b2f4b`).  
Restrições respeitadas: nenhum `git push`, nenhum deploy na Vercel, nenhuma reescrita destrutiva do histórico Git, nenhum dado de `LocalStorage` ou backup externo removido e nenhuma alteração de regras de negócio.

---

## 1. Tamanho antes × depois (condições equivalentes)

Ambas as medições foram feitas com o projeto compilado (`next build` concluído):

| Métrica | Antes (`a5b2f4b`) | Depois (`01.13`) | Variação |
| --- | ---: | ---: | ---: |
| **Arquivos rastreados no Git** | `1.898` | **`1.672`** | **-226 (-11,9%)** |
| **Tamanho dos arquivos rastreados** | `41,37 MB` | **`18,49 MB`** | **-22,88 MB (-55,3%)** |
| **Rastreados violando `.gitignore`** | `224` | **`0`** | **-100%** |
| **`docs/`** | `18,17 MB` | **`3,49 MB`** | **-14,68 MB (-80,8%)** |
| **`scratch/`** | `8,15 MB` | **`0,08 MB`** | **-8,07 MB (-99,0%)** |
| **Árvore sem `node_modules`/`.next`/`.git`** | `44,54 MB` | **`21,65 MB`** | **-22,89 MB (-51,4%)** |
| **`node_modules/`** | `627,29 MB` | **`586,66 MB`** | **-40,63 MB (-6,5%)** |
| **`.next/` (build de produção)** | `2.662,57 MB` | **`269,64 MB`** | **-2.392,93 MB (-89,9%)** |
| **`.git/`** | `28,19 MB` | `28,16 MB` | Preservado (sem reescrita) |

---

## 2. Classificação dos itens

### 2.1 Removidos (comprovadamente seguros e reversíveis via Git / backup externo)
- **Logs e artefatos de build/lint rastreados na raiz/docs:** `tsc_errors.txt`, `tsc_errors_utf8.txt`, `docs/auditoria/eslint_warnings.json`.
- **Resquício AI Studio sem referências:** `metadata.json`.
- **Saídas binárias de protótipo/teste rastreadas (que já estavam no `.gitignore`):** `scratch/test_pdfs/`, `scratch/test_excels/`, `scratch/editorial_prototypes/`.
- **Capturas visuais rastreadas (que já estavam no `.gitignore`):** `152` arquivos PNG em `docs/auditoria/**/screenshots/` (mantidos **100%** dos relatórios `.md` e JSONs de métricas).
- **Artefatos locais não versionados (cópia externa salva antes da remoção):** `tsconfig.tsbuildinfo`, pasta vazia `artifacts/` e `assets/` (`assets/.aistudio/.gitignore`) — backup em `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\cleanup-01.13-untracked-backup\`.
- **Cache regenerável:** `.next/` antigo (`2,66 GB`) limpo e regenerado (`269,64 MB`).
- **Dependências diretas comprovadamente sem import (`0` referências):** `redux`, `redux-thunk`, `tapable`, `lightningcss` e `vitest` (`26` pacotes removidos; `602` auditados, `5` vulnerabilidades residuais mantidas da etapa `01.12` com `0` críticas).

### 2.2 Reorganizados / atualizados
- `auditoria_matematica_indicadores.md` movido da raiz para `docs/auditoria/auditoria_matematica_indicadores.md` (`git mv`).
- `README.md` reescrito em `pt-BR` limpo (removidos `\n` literais quebrados, banner do AI Studio e instrução obsoleta de `GEMINI_API_KEY`).
- `.gitignore` reforçado com `.bug-hunter/`, `artifacts/`, `assets/.aistudio/` e `docs/auditoria/eslint_warnings.json`.
- Criado `.vercelignore` excluindo do upload de deploy na Vercel: `.git`, `.github`, `.agents`, `.reversa`, `_reversa_sdd`, `.bug-hunter`, `.vscode`, `.data`, `Contagem-plus-prompts`, `docs`, `prompts`, `scratch`, `scripts`, `tests`, `coverage`, `playwright-report`, `test-results`, `*.log`, `*.tsbuildinfo`, `**/*.test.ts`, `**/*.test.tsx`, `README.md`, `AGENTS.md` e `skills-lock.json`.
- Adicionado adendo de atualização do Reversa: [_reversa_sdd/addenda/01.06-01.13-evolucao-e-higienizacao-local.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/addenda/01.06-01.13-evolucao-e-higienizacao-local.md).

### 2.3 Preservados (essenciais à execução, governança ou desenvolvimento)
- Código-fonte da aplicação (`app/`, `components/`, `lib/`, `public/`, `styles/`), configurações (`next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `eslint.config.mjs`, `.env.example`, `package-lock.json`).
- Dependências com uso real confirmado: `autoprefixer` (`postcss.config.mjs`), `d3-scale`/`d3-shape` (`Sparkline.tsx`), `tw-animate-css` (`globals.css`), `jspdf`/`jspdf-autotable` (`attendance-pdf.ts`), `postcss`.
- Governança e executor: `.agents/` (regras e skills), `_reversa_sdd/`, `.reversa/`, `Contagem-plus-prompts/` (`ORDEM.json`, `CHECKLIST.md`, prompts), `prompts/` e `tests/`.
- Todos os relatórios `.md` e JSONs de métricas em `docs/`.

### 2.4 Ignorados localmente (não versionados / fora do deploy)
- `node_modules/`, `.next/`, `.data/`, `.bug-hunter/`, `tsconfig.tsbuildinfo`, `*.log`, perfis temporários de navegador e backups externos em `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\`.

### 2.5 Pendentes / opcionais (mantidos para decisão futura do usuário)
- `scripts/` (`23` scripts legados de auditoria, `0,16 MB`) — preservados por segurança até eventual revisão manual de utilidade.
- `scratch/*.ts`, `scratch/*.tsx`, `scratch/*.py` (`6` scripts utilitários, `0,08 MB`) — preservados como referência de geração/inspeção de PDF/Excel.
- **Reescrita do histórico `.git` (`28,16 MB`):** **não executada** por ser operação destrutiva e desnecessária neste estágio.

---

## 3. Evidências de validação e integridade do executor

- Novo teste de regressão: [project-hygiene-01.13.test.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/tests/reference/project-hygiene-01.13.test.ts) (4/4: `.vercelignore`/`.gitignore`, raiz limpa e `README.md`, remoção das 5 dependências, integridade de `ORDEM.json`, `CHECKLIST.md`, `.reversa/state.json` e regras permanentes).
- `npx.cmd tsc --noEmit`: **0 erros**.
- `npm.cmd run lint`: **0 erros / 10 avisos** pré-existentes.
- `npm.cmd run test:reference`: **53/53** (10 suítes, 0 falhas).
- `npm.cmd run test:logic`: **748/748** (120 suítes, 0 falhas).
- `npm.cmd run build`: **72/72** páginas geradas.
- `npm.cmd run test:e2e:local`: **4/4** cenários reais sem erros de console, exceções ou 5xx.
- `node tests/reference/browser-pwa-offline-01.11.mjs`: **5/5** cenários PWA/offline reais.

---

## 4. Reversão

- Para reverter o commit da etapa `01.13`: `git reset --hard checkpoint-01.13-pre-cleanup` (ou `git revert <hash>`).
- Os arquivos não versionados removidos (`assets/` e `artifacts/`) estão preservados em `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\cleanup-01.13-untracked-backup\`.

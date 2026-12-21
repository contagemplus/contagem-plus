# Validação de Regressões Pós-Refatoração — Contagem+ (Etapa `01.05`)

- **Data de conclusão:** `2026-12-16`
- **Branch de execução:** `fix/01.05-post-refactor-regressions` (tag de rollback: `checkpoint-01.05-pre-fixes` no commit `99d75b6`)
- **Commit da suíte de validação:** `1d2fb02`
- **Escopo:** Auditoria adversarial pós-refatoração (*Bug Hunter*: *Hunter → Skeptic → Referee*) comparando o estado refatorado (`01.04` / `dce1101`) contra a linha de base documentada e corrigida (`01.02` e `checkpoint-01.04-pre-refactor` / `6470976`), validação estrutural de contratos e grafo de dependências, validação de persistência e saídas Excel, auditoria mobile em navegador real (`320px`, `360px`, `390px`, `430px`) com **dados 100% sintéticos**, e sincronização da especificação via adendo Reversa ([`_reversa_sdd/addenda/01.03-01.05-auditoria-e-refatoracao.md`](../_reversa_sdd/addenda/01.03-01.05-auditoria-e-refatoracao.md)).

---

## 1. Matriz Comparativa (`01.02` → `01.03` → `01.04` → `01.05`)

| Indicador / Portão | `01.02` (Baseline) | `01.03` (Bug Hunter) | `01.04` (Untangle) | `01.05` (Regressões) | Situação |
|---|---|---|---|---|---|
| **Ciclos de dependência (SCCs)** | `3` SCCs | `3` SCCs | `0` SCCs | **`0` SCCs** (asseverado em AST) | ✅ Mantido |
| **Inversão de camada (`lib -> components`)** | `1` | `1` | `0` | **`0`** (asseverado em AST) | ✅ Mantido |
| **Referências a arquivos mortos (`12` removidos)** | n/a | n/a | `0` | **`0`** (asseverado em AST) | ✅ Mantido |
| **Contratos exportados (`11` facades/barrels)** | Base | Base | `0` removidos | **`0` removidos** (`11/11` íntegros) | ✅ Preservado |
| **`npx tsc --noEmit`** | `0` erros | `0` erros | `0` erros | **`0` erros** (`exit 0`) | ✅ Aprovado |
| **`npm run lint`** | `6` erros / `10` avisos | `0` erros / `10` avisos | `0` erros / `10` avisos | **`0` erros / `10` avisos** pré-existentes (`0` novos) | ✅ Aprovado |
| **`npm run test:reference`** | `5/5` (`1` suíte) | `12/12` (`2` suítes) | `12/12` (`2` suítes) | **`18/18` (`3` suítes, `6.6s`)** | ✅ Expandido e Aprovado |
| **`npm run test:logic`** | `744/748` (`4` falhas) | `748/748` (`120` suítes) | `748/748` (`120` suítes) | **`748/748` (`120` suítes, `2m37s`, `0` alterados)** | ✅ Aprovado |
| **`npm run build`** | `72/72` OK | `72/72` OK | `72/72` + dinâmicas | **`72/72` páginas compiladas** (`exit 0`) | ✅ Aprovado |
| **`npm run test:e2e:local` (Desktop Real)** | `4/4` OK | `4/4` OK | `4/4` OK | **`4/4` cenários E2E reais** (`0` erros/5xx) | ✅ Aprovado |
| **Mobile Real (`320px/360px/390px/430px`)** | — | — | — | **`17` rotas × `4` viewports + fluxo interativo** (`0px` overflow) | ✅ Aprovado |

---

## 2. Resultado da Auditoria Adversarial (*Bug Hunter* sobre o diff `01.04`)

Foram auditados os **`90` arquivos modificados/removidos** entre `checkpoint-01.04-pre-refactor` (`6470976`) e a conclusão de `01.04` (`dce1101`):

- **Regressões reais confirmadas (`REAL_REGRESSION`):** **`0`** (nenhum código da aplicação precisou ser corrigido; nenhuma funcionalidade, rota ou regra foi quebrada).
- **Símbolos exportados ausentes em barrels/facades (`11/11`):** **`0` faltantes** (`lib/analytics/core.ts`, `consolidated-attendance.ts`, `attendance-utils.ts`, `stake-leadership-callings.ts`, `missionary-guided-service.ts`, `sacramental-minutes.ts`, `stake-sumo-guide.ts`, `unit-notification-preferences.ts`, `lib/storage.ts`, `lib/utils/platform-detector.ts`, `components/BrandIcon.tsx`).
- **Mudanças intencionais verificadas como seguras (`INTENTIONAL_CHANGE`, `3`):**
  1. `db.restoreRawData()` ([`lib/storage.ts`](../lib/storage.ts)): eliminou gravação duplicada e incremento duplo de `_version` (`this.data = newData` já persiste e notifica uma única vez).
  2. `removeGuideSectionOverrides()` ([`lib/services/stake-sumo-guide.ts`](../lib/services/stake-sumo-guide.ts)): captura falhas de escrita localmente como `saveGuideCustomContent` e emite o evento `contagem_plus_guide_updated`.
  3. [`HighCouncilAccountFields.tsx`](../components/stake/management/HighCouncilAccountFields.tsx): unificou prefixo de IDs (`check-edit-*` / `check-*` ligados ao `<Checkbox>`), aplicou `truncate max-w-[110px]` aos badges de dono em VA/RT/Mordomias (evitando overflow em `320px`) e converteu o cabeçalho de responsabilidades em `<h3>` (WCAG 2.2 AA).

---

## 3. Cobertura Automatizada Adicionada em `01.05` (Dados 100% Sintéticos)

### 3.1 Suíte Estrutural, Persistência e Relatórios — [`tests/reference/post-refactor-regressions-01.05.test.ts`](../tests/reference/post-refactor-regressions-01.05.test.ts) (`6/6` testes)
1. **Invariantes estruturais (`01.04`):** percorre AST/imports de `app/`, `components/` e `lib/` via compilador TypeScript, asseverando `0` SCCs, `0` inversões `lib -> components` e `0` importações aos `12` arquivos mortos removidos.
2. **Seam de persistência e storage:** valida `_version + 1` único em `db.restoreRawData()`, detecção e limpeza de cache em `db.readRawSnapshot()` / `db.syncIfExternalChanged()`, flags de sessão (`readSessionFlag` / `writeSessionFlag` com `CONFIRMED_UNITS_SESSION_KEY`), idempotência de `migrateDbData()` e igualdade de prefixo de notificações.
3. **Coordenação missionária modularizada:** valida reexportações do barrel `missionary-guided-service.ts` e consistência da janela de 4 domingos (`computeRecentSacramentWindow` vs `getGuidedMeetingData` e `buildWhatsAppPeopleMetaForUnit`) ignorando `no_meeting` e deduplicando sessões de Ala + Grupo na mesma data.
4. **Helpers de contas, atas sacramentais e guia:** valida `validateSupportDate`, `mergeUnitCallingOptions`, `formatAtaDate`, `resolveAtaUnitDisplay` (inclusive fallback para `'Ala'`/`'Ramo'` quando `name` está vazio) e disparo de `contagem_plus_guide_updated` em `removeGuideSectionOverrides()`.
5. **Identidade de reexportações:** verifica referência idêntica de funções movidas para `lib/analytics/session-helpers.ts`, `lib/utils/local-date.ts`, `lib/services/stake-leadership-callings-seed.ts` e `detectPlatform` em `lib/utils/platform-detector.ts`.
6. **Saídas de relatórios Excel (`.xlsx`):** gera buffers reais com dados sintéticos e valida assinatura ZIP/OOXML (`0x50 0x4B`) + carregamento em `ExcelJS` para Chamada Dominical (`generateAttendanceExcel`), Unidade (`buildUnitReportExcelWorkbook`) e Estaca (`buildStakeReportExcelWorkbook`).

### 3.2 Verificação Mobile em Navegador Real — [`tests/reference/browser-mobile-regression-01.05.mjs`](../tests/reference/browser-mobile-regression-01.05.mjs)
Executada via Edge headless (CDP) contra `next start -H 127.0.0.1 -p 3198` com `LocalStorage` 100% sintético nas larguras **`320×720`**, **`360×800`**, **`390×844`** e **`430×932`**:
- **Rotas públicas e unidade:** `/login`, `/unidade/dashboard`, `/unidade/frequencia`, `/unidade/atas`, `/unidade/atas/nova`, `/unidade/atas/ata_mob_01`, `/unidade/atas/ata_mob_01/editar`, `/unidade/membros/missao` — **`0px` overflow horizontal**, **`0` erros de runtime/console/5xx**.
- **Rotas da estaca:** `/estaca/inicio`, `/estaca/dados`, `/estaca/gestao`, `/estaca/gestao/unidades`, `/estaca/gestao/unidades/reorganizar`, `/estaca/gestao/unidades/reorganizacoes`, `/estaca/gestao/contas/novo`, `/estaca/gestao/contas/editar`, `/estaca/sumo/guia-atuacao/editar` — **`0px` overflow horizontal**, **`0` erros de runtime/console/5xx**.
- **Fluxo interativo `HighCouncilAccountFields`:** seleção dinâmica de líder `Sumo Conselheiro` (`sumo_mob`) em `/estaca/gestao/contas/editar` confirmando montagem de `#switch-auditoria-edit` e grupos VA/RT/Mordomias com **`0px` overflow** de `320px` a `430px`.

---

## 4. Sincronização Reversa SDD e Diferenças Autorizadas

Seguindo a política do `reversa-sync`, os artefatos originais da extração (`_reversa_sdd/architecture.md`, `domain.md`, `inventory.md`, etc.) foram preservados intactos e o delta completo (`01.03` + `01.04` + `01.05`) foi consolidado no adendo vigente:
- [`_reversa_sdd/addenda/01.03-01.05-auditoria-e-refatoracao.md`](../_reversa_sdd/addenda/01.03-01.05-auditoria-e-refatoracao.md) (`Vigente desde 2026-12-16.`)

Diferenças intencionais explicitamente registradas nesse adendo:
1. Expiração automática de `RetroactivePermission` em **`48h`** e invalidação em **`'used'`** (`_reversa_sdd/gaps.md#1`, item #2, implementado em `01.03`).
2. Filtragem por escopo delegado nas exportações PDF/Excel da Estaca (`01.03`), mantendo `MANUAL_REVIEW` registrado para visibilidade em tela de `/estaca/dados` para Sumo Conselheiro até definição de RLS na Fase `02`.
3. Otimizações internas de `db.restoreRawData()`, evento em `removeGuideSectionOverrides()` e unificação/acessibilidade em `HighCouncilAccountFields.tsx` (`01.04`).

---

## 5. Como Revalidar ou Reverter

- **Revalidar tudo localmente:**
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run test:reference`
  - `npm run test:logic`
  - `npm run build`
  - `npm run test:e2e:local`
  - `node tests/reference/browser-mobile-regression-01.05.mjs`
- **Reverter integralmente a etapa `01.05` (rollback local):**
  - Tag pré-etapa: `checkpoint-01.05-pre-fixes` (`99d75b6`)
  - Comando: `git reset --hard checkpoint-01.05-pre-fixes`

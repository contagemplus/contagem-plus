# Auditoria e Refino de UI/UX e Identidade Visual — Contagem+ (Etapa `01.06`)

- **Data:** `2026-12-21`
- **Baseline de comparação:** `checkpoint-01.05-baseline` / `checkpoint-01.06-pre-uiux` (`d9f162b`)
- **Ambiente:** Node.js portátil `v22.24.0` (SHA-256 validado em `%LOCALAPPDATA%\contagem-tools\node`), Git `2.56.1`, Edge headless via CDP com **dados 100% sintéticos**.
- **Script de auditoria reproduzível:** [`tests/reference/browser-uiux-audit-01.06.mjs`](../tests/reference/browser-uiux-audit-01.06.mjs)
- **Métricas salvas:** [`docs/auditoria/uiux-01.06/metrics-before.json`](auditoria/uiux-01.06/metrics-before.json) e [`docs/auditoria/uiux-01.06/metrics-after.json`](auditoria/uiux-01.06/metrics-after.json) (capturas PNG em `docs/auditoria/uiux-01.06/screenshots/{before,after}/`, ignoradas pelo Git).

---

## 1. Direção Visual (`unslop` + `contagem-plus-core`)

- **Produto:** Gestão de frequência sacramental, membros, famílias e liderança para Estaca e unidades locais.
- **Caráter:** calmo, claro, confiável e operacional (uso rápido em celular com uma mão durante a reunião).
- **Mundo:** papel institucional e superfícies tonais claras (MD3 Light-First).
- **Momentos:** cartões de participação total, gráficos de indicadores e folha de exportação PDF/Excel com semântica clara.
- **Assinatura:** dualidade cromática preservada entre **Base Unidade (`#0F766E`)** e **Base Estaca (`#004F92`)**, recipientes de ícone circulares (`rounded-full`) e estados via `<StatusChip />`.

---

## 2. Escopo e Cobertura das Skills

- **Skills executadas:** `contagem-plus-core`, `better-interface`, `better-layout`, `better-typography`, `better-colors`, `critique-screen`, `unslop` e `emil-design-eng`.
- **Domínios não revisados por ausência de sub-skill separada (conforme `docs/inventario-skills-e-ferramentas.md`):** `better-writing`, `better-ui`, `better-motion` e `taste-skill` (`Leonxlnx/taste-skill` não instalado para evitar conflito com `impeccable` e `material-design-3`). Os pontos práticos de microinterações e movimento foram cobertos por `emil-design-eng` e `unslop`.
- **Menu com intenção de movimento do mouse:** **Não aplicável** — o menu do `TopBar` é um dropdown vertical de nível único (`role="menu"` / `role="menuitem"`), sem submenus em hover.

---

## 3. Comparativo Antes vs Depois (Factual)

| Indicador / Critério | Antes (`d9f162b`) | Depois (`01.06`) | Evidência |
|---|---|---|---|
| **Tokens indefinidos (`bg-primary-fixed`, `bg-surface-variant`, `bg-secondary*`, `text-secondary`)** | `28` ocorrências (`16` arquivos) | **`0`** | Varredura estática em `app/` e `components/` |
| **Classes proibidas `dark:*`** | `51` ocorrências (`13` arquivos) | **`0`** | Varredura estática em `app/` e `components/` |
| **Classes proibidas (`amber-950`, `text-amber-200/300/400`, `text-yellow-*`, `#25D366`, `text-emerald-200/300`)** | `27` ocorrências (`11` arquivos) | **`0`** | Varredura estática em `app/` e `components/` |
| **Terminologia `pastoral`** | `0` | **`0`** | Varredura estática |
| **`animate-ping` / `animate-pulse` fora de skeletons** | `3` ocorrências | **`0`** | `3` remanescentes são placeholders de gráfico |
| **Recipientes decorativos de ícone não circulares (`rounded-lg/xl/2xl`, exceto skeletons)** | `35` ocorrências | **`0`** | `1` remanescente é `SkeletonPulse` |
| **Inputs/Selects `< 16px` em mobile (`320px/360px`) nas rotas auditadas** | `6` execuções (`18` controles em Frequência e `/estaca/dados`) | **`0`** | `metrics-after.json` |
| **Alvos de toque `< 44px` em Frequência (`320px/360px`)** | `5` controles (`32px`, `34px`, `36px`, `26×30px`, `48×24px`) | **`0` controles sem cobertura** (`48×24px` visual no puxador compacto `Mostrar barra inferior` possui área de toque estendida via `after:-inset-y-2.5 after:-inset-x-1`) | `metrics-after.json` |
| **Teclado em `SelectableListItem` (`Space` / `Enter`)** | `toggledBySpace: false`, `toggledByEnter: false` | **`toggledBySpace: true`, `toggledByEnter: true`** | `metrics-after.json` |
| **Retorno à posição da lista e filtros em `/unidade/frequencia`** | `hadScrollerAttr: false`, `restoredScrollTop: 0`, `groupPressed: false` | **`hadScrollerAttr: true`, `restoredScrollTop: 240`, `groupPressed: true`** | `metrics-after.json` |
| **Overflow horizontal `> 1px` (`320px/360px/1280px`)** | `0` | **`0`** | `metrics-after.json` |
| **Erros de runtime/console/HTTP 5xx** | `0` | **`0`** | `metrics-after.json` |

---

## 4. Principais Melhorias Aplicadas

### 4.1 Fundações do Design System
- [`app/layout.tsx`](../app/layout.tsx): adicionado peso `600` em `Roboto` (`400;500;600;700`, evitando *faux-bold* em títulos/rótulos semibold) e `viewport-fit=cover` (habilita `env(safe-area-inset-*)`).
- [`app/(app)/layout.tsx`](../app/(app)/layout.tsx): adicionado `data-app-scroll-container="true"` ao container rolável principal.
- [`lib/hooks/useListScrollRestoration.ts`](../lib/hooks/useListScrollRestoration.ts): hook reutilizável para restaurar posição de rolagem e filtros por `sessionStorage` em listas (`/unidade/frequencia`, `/unidade/membros`, `/unidade/atas`).
- [`components/design-system/lists/SelectableListItem.tsx`](../components/design-system/lists/SelectableListItem.tsx): suporte completo a `Space` e `Enter` (`HIGH` a11y), e substituição de `<h4 truncate>` por `<span>` com `leading-snug break-words`.
- [`components/design-system/cards/MetricCard.tsx`](../components/design-system/cards/MetricCard.tsx), [`Select.tsx`](../components/design-system/forms/Select.tsx), [`FilterChip.tsx`](../components/design-system/chips/FilterChip.tsx) e [`top-bar.tsx`](../components/layout/top-bar.tsx): `tabular-nums`, `shrink-0` em ícones, alvos `min-h-[44px]`, remoção de `transition-all` e semântica `role="menu"` / `role="menuitem"`.

### 4.2 Fluxo de Frequência (Prioridade 1)
- [`app/(app)/unidade/frequencia/page.tsx`](../app/(app)/unidade/frequencia/page.tsx): restauração de filtros e scroll, container raiz padrão, ícone circular `bg-primary-container` (antes invisível por token indefinido), `<StatusChip variant="error" label="Sem reunião" />`, subtítulo sem truncamento (`3 transmissão` legível em `360px`), datas em sentence case, `tabular-nums`, seletores `min-h-[44px]` com `aria-pressed` e `Select` em `16px` no mobile.
- [`app/(app)/unidade/frequencia/[id]/page.tsx`](../app/(app)/unidade/frequencia/[id]/page.tsx): botões `-`/`+` e `(i)` em `44×44px`, `<input type="number">` em `min-h-[44px] text-base sm:text-sm` com `<label htmlFor>`, remoção de `animate-ping` e classes `dark:*`/amber raw, `pb-28` para folga da barra inferior, botão `Notas` com `min-h-[44px]`, modal rápido com `aria-pressed`, botão desabilitado quando vazio e toasts sem `!`.
- [`app/(app)/unidade/frequencia/[id]/detalhes/page.tsx`](../app/(app)/unidade/frequencia/[id]/detalhes/page.tsx): container raiz sem `-mb-6`, ícones circulares, `<StatusChip />` para retornos/consolidação, abas com `role="tablist"`/`role="tab"`/`aria-selected` e `min-h-[44px]`, busca em `16px` no mobile.
- [`components/attendance/`](../components/attendance/): ajustes em `AttendanceSummary.tsx`, `AttendanceMemberRow.tsx`, `FrequencyLaunchDialog.tsx`, `AttendanceDialogs.tsx`, `ExportAttendanceSheet.tsx` e `JustificationSheet.tsx` (incluindo correção de clique no card que interferia com teclado no `<Checkbox>`).

### 4.3 Demais Telas e Indicadores (Prioridade 2)
- Eliminação integral de tokens indefinidos, classes `dark:*`, cores cruas fora de token, `animate-pulse` decorativo e caixas de ícone não circulares em `estaca/dashboard`, `estaca/conta`, `estaca/gestao/unidades*`, `estaca/inicio/unidades/[id]`, `estaca/sumo/escalas*`, `estaca/sumo/lideranca`, `estaca/sumo/coordenacao-missionaria/guia/editar`, `unidade/dashboard`, `unidade/atas/[id]*`, `unidade/membros/chamados`, `components/stake/council/*`, `components/stake/StakeCallingEditSheet.tsx`, `components/members/Family*`, `components/MemberAttendanceEvolutionCard.tsx`, `components/MemberProfileSheet.tsx`, `components/unit/AtaLaunchDialog.tsx` e `app/login/page.tsx`.
- Remoção de `text-sm`/`text-xs` sobrescrevendo `<Select>` em `app/(app)/estaca/dados/client.tsx`, `components/indicators/AttendanceOverview.tsx`, `CareIndicatorCards.tsx` e `CoverageCalendar.tsx` (evita zoom automático no iOS Safari).

### 4.4 Correções de Ambiente nos Testes de Referência
- [`tests/reference/helpers/isolated-storage.ts`](../tests/reference/helpers/isolated-storage.ts): adicionado `mockSessionStorage` compatível com Node `v22.24.0` (restaurado em `restore()`).
- [`tests/reference/bug-hunter-regressions-01.03.test.ts`](../tests/reference/bug-hunter-regressions-01.03.test.ts): caminho absoluto em `paths` do `tsconfig.json` temporário (resolução cross-drive `C:` → `D:`) e escolha de domingo sem colisão de data em BH-14.

---

## 5. Resultados de Verificação

- `npx.cmd tsc --noEmit`: **`0` erros** (`exit 0`)
- `npm.cmd run lint`: **`0` erros / `10` avisos pré-existentes** (`exit 0`)
- `npm.cmd run test:reference`: **`18/18` passando** (`3` suítes)
- `npm.cmd run test:logic`: **`748/748` passando** (`120` suítes, `0` falhas)
- `npm.cmd run build`: **`72/72` páginas compiladas** (`exit 0`)
- `npm.cmd run test:e2e:local`: **`4/4` cenários E2E reais** (`0` erros/5xx)
- `node tests/reference/browser-mobile-regression-01.05.mjs`: **`17` rotas × `4` viewports + `HighCouncilAccountFields`** (`0px` overflow, `0` erros)
- `node tests/reference/browser-uiux-audit-01.06.mjs --phase=after`: **`36` verificações** (`0` overflow, `0` erros, `0` inputs `<16px` mobile, teclado `Space`/`Enter` OK, restauração de scroll e filtro OK)

### Inspeção Visual Real (`before` vs `after`, `360×800`)
- `/unidade/frequencia`: ícone do card agora possui círculo turquesa visível, subtítulo `3 transmissão` não é truncado, datas em sentence case e `Sem reunião` em `StatusChip`.
- `/unidade/frequencia/sess_0106_01`: botões `-`/`+` e `(i)` com `44×44px`, rótulos `Transmissão` e `Cont. manual` em linha inteira sem quebra apertada, inputs `16px`.
- Sheet `Exportar Frequência`: ícones PDF/Excel circulares com pares semânticos (`error-container` e `success-container`) e tags em sentence case.
- `/unidade/dashboard`: ícones circulares e pills em sentence case.

---

## 6. Pendências e Rollback

- **Pendências fora do escopo de `01.06`:**
  - `00.02` permanece `[ ]` aguardando backup/restauração manual do `LocalStorage` (`contagem_plus_data_v3`) pelo usuário.
  - `MANUAL_REVIEW` de visibilidade em tela de `/estaca/dados` para Sumo Conselheiro e getters de `lib/storage.ts` seguem mapeados para `01.10` / Fase `02`.
  - Os `transition-all` e `uppercase tracking-` remanescentes em páginas secundárias não críticas poderão ser reduzidos oportunamente em `01.07`–`01.09`.
- **Rollback local:** `git reset --hard checkpoint-01.06-pre-uiux` (`d9f162b`).

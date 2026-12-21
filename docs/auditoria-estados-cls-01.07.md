# Auditoria de Skeletons, Estados Assíncronos e CLS — Etapa 01.07

- **Data:** 2026-12-21
- **Baseline de rollback:** tag `checkpoint-01.07-pre-states` (`7355c18`)
- **Perfil de rede da medição:** Slow 4G (`latency=150ms`, `downloadThroughput=204800 B/s`, `uploadThroughput=93750 B/s`, `cacheDisabled=true`, service worker ignorado via `Network.setBypassServiceWorker`)
- **Navegador:** Chromium/Edge headless via CDP (`tests/reference/browser-states-cls-audit-01.07.mjs`)
- **Dados:** 100% sintéticos (nenhum dado real ou identificador pessoal exposto)

## 1. Resumo das Alterações

1. **Hook e trava de reentrância (`lib/hooks/useAsyncAction.ts`)**
   - Exporta `AsyncViewState`, a função pura `createActionGuard()` (trava síncrona liberada no `finally` tanto em sucesso quanto em erro) e o hook `useAsyncAction` (sem atrasos artificiais e sem simulação de confirmação de servidor).
2. **Fundações de carregamento, erro e sucesso**
   - `components/design-system/skeletons.tsx`: `DEFAULT_LOADING_DELAY_MS` reduzido de `1000ms` para `250ms`; `SkeletonPage` ajustado para `w-full max-w-5xl mx-auto space-y-6` (sem padding duplicado), ícone circular `rounded-full` e semântica `role="status" aria-live="polite" aria-busy="true"` + texto `sr-only` (blocos decorativos com `aria-hidden="true"`); `RouteLoadingView` com `aria-busy="true"`; `SkeletonCard` e `SkeletonList` com `aria-hidden="true"`.
   - `PrimaryButton.tsx` e `SecondaryButton.tsx`: adicionado `aria-busy={isLoading || undefined}`.
   - `ErrorState.tsx`: envolvido em `role="alert"` e adicionado `secondaryAction?: React.ReactNode`.
   - `SuccessFeedback.tsx`: envolvido em `role="status" aria-live="polite"`.
   - `app/error.tsx`: substituída a mensagem `"Nossa equipe já foi notificada."` por cópia honesta local-first e incluído link `"Voltar para o início"` (`min-h-[44px]`).
   - `app/(app)/error.tsx`: criada fronteira de erro dedicada dentro do shell autenticado usando `ErrorState`.
   - `app/not-found.tsx`: padronizado com `EmptyState` MD3 (`search_off`) e link `"Voltar para o início"` (`min-h-[44px]`).
   - `app/page.tsx`: loader inicial atrasado por `useDelayedVisibility(true, DEFAULT_LOADING_DELAY_MS)` com `role="status" aria-live="polite"`.
3. **Eliminação total de spinners e `animate-pulse` crus**
   - Substituídos os 3 loaders `animate-pulse` crus de gráficos dinâmicos por `<SkeletonPulse>` com alturas reservadas idênticas (`h-56 sm:h-64` / `h-48 sm:h-56`): `AttendanceOverview.tsx`, `AttendanceHistogramCard.tsx` e `CompareStakeUnits.tsx`.
   - Substituídos os 2 últimos spinners (`progress_activity` + `animate-spin`) por `<RouteLoadingView variant="detail" />`: `app/(app)/unidade/frequencia/[id]/detalhes/page.tsx` e `components/stake/missionary/missionary-meeting-detail-view.tsx` (também removido `!` em toast de cópia).
4. **Separação explícita entre carregamento e recurso inexistente**
   - `app/(app)/estaca/gestao/unidades/[id]/client.tsx`: `<RouteLoadingView>` em `!mounted` e `<EmptyState>` + botão `Voltar para Unidades` em `mounted && !details`.
   - `app/(app)/estaca/sumo/conferencias/[id]/confirmacoes/page.tsx`: separado `!mounted` (`<RouteLoadingView>`) de `!conference` (`<EmptyState>` + `<Link href="/estaca/sumo/conferencias">`).
   - `app/(app)/estaca/sumo/reunioes/[id]/page.tsx` e `editar/page.tsx`: adicionado estado `notFound` explícito com `<EmptyState>` e botão `Voltar para Reuniões`, eliminando redirecionamento silencioso / loading preso.
5. **Proteção anti-duplicação e skeleton no formulário de chamada**
   - `app/(app)/unidade/frequencia/[id]/page.tsx`: substituído `if (loading) return null;` por `<RouteLoadingView variant="list" title="Carregando lista de chamada..." />` e protegidos `executeConfirmedSave` (`isSaving`) e `handleInlineAddMember` (`isAddingMember`) via `useAsyncAction`, com `isLoading` e `disabled` nos botões `"Confirmar e salvar"` e `"Salvar membro/visitante"`.

## 2. Comparação de CLS (Antes vs. Depois)

| Rota | Viewport | CLS Antes | CLS Depois | Shifts (A→D) | Spinners (A→D) | `animate-pulse` cru (A→D) |
| --- | --- | ---: | ---: | :---: | :---: | :---: |
| `/login` | 390×844 | 0.00007 | 0.00007 | 1→1 | 0→0 | 0→0 |
| `/login` | 1280×800 | 0.00024 | 0.00024 | 2→2 | 0→0 | 0→0 |
| `/unidade/dashboard` | 390×844 | 0.00004 | 0.00004 | 1→1 | 0→0 | 0→0 |
| `/unidade/dashboard` | 1280×800 | 0.00435 | 0.00435 | 2→2 | 0→0 | 0→0 |
| `/unidade/frequencia` | 390×844 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/frequencia` | 1280×800 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/frequencia/sess_0107_01` | 390×844 | 0.00473 | 0.06940 | 1→3 | 0→0 | 0→0 |
| `/unidade/frequencia/sess_0107_01` | 1280×800 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/frequencia/sess_0107_01/detalhes` | 390×844 | 0.00000 | 0.00006 | 0→1 | 0→0 | 0→0 |
| `/unidade/frequencia/sess_0107_01/detalhes` | 1280×800 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/membros` | 390×844 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/membros` | 1280×800 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/unidade/atas` | 390×844 | 0.00008 | 0.00008 | 1→1 | 0→0 | 0→0 |
| `/unidade/atas` | 1280×800 | 0.00010 | 0.00010 | 2→2 | 0→0 | 0→0 |
| `/estaca/inicio` | 390×844 | 0.00015 | 0.00015 | 3→2 | 0→0 | 0→0 |
| `/estaca/inicio` | 1280×800 | 0.00011 | 0.00013 | 3→3 | 0→0 | 0→0 |
| `/estaca/dados` | 390×844 | 0.00000 | 0.00000 | 0→0 | 0→0 | 0→0 |
| `/estaca/dados` | 1280×800 | 0.00004 | 0.00005 | 3→2 | 0→0 | 0→0 |

- Todas as 18 combinações permaneceram abaixo do limite Core Web Vitals **Good (`CLS < 0.1`)**.
- Em `/unidade/frequencia/sess_0107_01` (390×844), o aumento de `0.00473` → `0.06940` decorreu da transição entre o novo `RouteLoadingView` (`variant="list"`, 5 itens) e o formulário real com barra fixa inferior `AttendanceSummary` (`0.05165` + `0.01303`), permanecendo dentro da faixa **Good**; oportunidade futura para `01.08`: usar um skeleton específico de formulário caso se queira aproximar de `0`.

## 3. Verificação de Recursos Inexistentes e 404

| Cenário | Antes | Depois | Botão de retorno (altura) |
| --- | --- | --- | --- |
| `/unidade/frequencia/inexistente_0107/detalhes` | `EmptyState` OK (`stuckLoading: false`) | `EmptyState` OK (`stuckLoading: false`, `spinners: 0`) | `"Voltar para Histórico"` (`44px`) |
| `/estaca/gestao/unidades/inexistente_0107` | Card simples sem ação de retorno | `EmptyState` explícito (`stuckLoading: false`, `spinners: 0`) | `"Voltar para Unidades"` (`44px`) |
| `/estaca/sumo/conferencias/inexistente_0107/confirmacoes` | **Preso em `"Carregando..."`** (`stuckLoading: true`) | `EmptyState` explícito (`stuckLoading: false`, `spinners: 0`) | `"Voltar para Conferências"` (`44px`) |
| `/estaca/sumo/reunioes/inexistente_0107` | Redirecionamento silencioso para lista | `EmptyState` explícito (`stuckLoading: false`, `spinners: 0`) | `"Voltar para Reuniões"` (`44px`) |
| `/rota-inexistente-0107` | HTML cru, link `24px` (`< 44px`) | `EmptyState` MD3 (`stuckLoading: false`, `spinners: 0`) | `"Voltar para o início"` (`44px`) |

## 4. `prefers-reduced-motion`, Anti-Duplicação e Prontidão Assíncrona

- **`prefers-reduced-motion: reduce`:** `matched: true`, `.t-skel-pulse` → `animationName: "none"`, `.t-matrix i` → `animationName: "none"`.
- **Proteção contra clique duplo (`/unidade/frequencia/sess_0107_01`):** 3 cliques rápidos em `"Confirmar e salvar"` após clicar em `"Finalizar"` → `beforeSessions: 6` / `afterSessions: 6`, `beforeRecords: 60` / `afterRecords: 60` (`noDuplicateSessions: true`, `noDuplicateRecords: true`).
- **Testes unitários (`tests/reference/states-and-async-01.07.test.ts`):** `createActionGuard()` testado com latência assíncrona artificial restrita ao teste — bloqueou chamadas concorrentes, executou apenas 1 vez, liberou trava após sucesso e liberou trava após rejeição permitindo nova tentativa; varredura estática confirmou `0` ocorrências de `animate-spin`, `progress_activity` e `animate-pulse` cru em `app/` e `components/`.
- **Prontidão para backend assíncrono:** `useAsyncAction` já oferece interface uniforme (`isPending`, `error`, `status`, `execute`, `reset`) para transição futura de `LocalStorage` para chamadas HTTP/Supabase na fase `02`.

## 5. Observação Fora de Escopo (para `01.08` / `01.11`)

- A folha externa do Google Fonts em `app/layout.tsx` carrega a fonte variável completa `Material Symbols Outlined` (`opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200`), fazendo `document.fonts.status` permanecer `"loading"` durante toda a janela Slow 4G sem cache (e atrasando o evento `load` em `/login` para ~35s). Não foi alterada nesta etapa por estar fora do escopo de `01.07`; recomenda-se avaliar subsetting ou self-hosting na etapa `01.08`.

## 6. Arquivos de Métricas

- `docs/auditoria/estados-01.07/metrics-before.json`
- `docs/auditoria/estados-01.07/metrics-after.json`

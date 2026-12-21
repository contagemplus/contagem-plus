# Auditoria de Performance Frontend e Dados Locais — Etapa 01.08

- **Data:** 2026-12-21
- **Baseline de rollback:** tag `checkpoint-01.08-pre-perf` (`a78eb6a`)
- **Perfil de medição (celular de menor desempenho):** `390×844` (`dpr=2`, `mobile: true`), `Emulation.setCPUThrottlingRate({ rate: 4 })`, `cacheDisabled: true`, service worker ignorado (`Network.setBypassServiceWorker`)
- **Dataset sintético de alto volume:** 1 estaca, 4 unidades, 2 grupos, **700 membros** (**600** na unidade principal), **38 sessões** (26 domingos na unidade principal + 12 nas demais), **14.960 registros de presença**, **26 atas sacramentais** → **`2.000,1 KB`** em `contagem_plus_data_v3` + **`16 KB`** em `contagem_atas_sacramentais` (100% sintético).
- **Observação sobre cota do `localStorage`:** a tentativa inicial com ~30.000 registros completos (incluindo snapshots textuais) disparou `QuotaExceededError` no Chromium (~5 MB por origem). Esse limite prático reforça a importância da migração para Supabase na fase `02`.

## 1. Otimizações Aplicadas

1. **Fontes (`-85%` de transferência fria e zero CLS de ícone):**
   - `app/layout.tsx`: `Roboto` migrada para `next/font/google` (self-hosted, `subsets: ['latin']`, `weight: ['400','500','600','700']`, `display: 'swap'`, `variable: '--font-roboto'`) e URL de `Material Symbols Outlined` estreitada para `opsz=24,wght=400,FILL=0..1,GRAD=0` (`display=block` com justificativa de lint).
   - `styles/design-tokens.css`: `--font-sans` atualizado para usar `var(--font-roboto)`.
   - `components/design-system/icons/MaterialSymbol.tsx`: `opsz` fixado em `24` (preservando `fontSize: size` idêntico).
   - `app/globals.css`: `.material-symbols-outlined` movida para `@layer components` com `width: 1em; height: 1em; overflow: hidden; flex-shrink: 0; font-feature-settings: 'liga';`, impedindo que o texto de ligadura alargue botões/linhas durante o carregamento.
2. **Configuração Next.js (`next.config.ts`):**
   - `images.formats: ['image/avif', 'image/webp']`.
   - `experimental.optimizePackageImports: ['motion']`.
3. **Code splitting e montagem sob demanda de modais pesados:**
   - `app/(app)/estaca/dados/client.tsx`: `ExportStakeIndicatorsSheet` e `AttentionMembersSheet` carregados com `next/dynamic(..., { ssr: false })` e montados somente ao abrir.
   - `app/(app)/unidade/dados/client.tsx`: `ExportUnitIndicatorsSheet` e `AttentionMembersSheet` carregados com `next/dynamic(..., { ssr: false })` e montados somente ao abrir.
4. **Índices O(1) preguiçosos em `lib/storage.ts`:**
   - Adicionado `DbIndexes` (`recordsBySessionId`, `recordsByMemberId`, `sessionsById`, `sessionsByUnitId` pré-ordenado, `membersById`, `membersByUnitId`, `unitsById`, `groupsById`), invalidado em `invalidateCache`, `set data`, `persistSilently`, `beginTransaction`, `commitTransaction`, `rollbackTransaction`, `persist` e `resetDemoData`.
   - Retornos de arrays são cópias rasas para preservar imutabilidade; `getAllSessions()` deixou de ordenar `this.data.sessions` *in-place*; dentro de transações os índices são ignorados para refletir mutações em memória.
5. **Cache de parse por string bruta em `lib/services/sacramental-minutes.ts`:**
   - `readAllSacramentalMinutes()` evita `JSON.parse` repetido quando o conteúdo bruto de `localStorage` não mudou, mantendo invalidação automática em `save`, `delete` e alterações externas.
6. **Responsividade de listas grandes (`600` membros):**
   - `app/(app)/unidade/frequencia/[id]/page.tsx`: `useDeferredValue`, `Set` para `inactiveBase` (O(M) em vez de O(M²)) e separação de `searchedMembers` para que toques em checkboxes não reexecutem busca normalizada.
   - `app/(app)/unidade/membros/page.tsx`: `useDeferredValue` e `sortedMembers` pré-ordenado com `localeCompare('pt-BR')` fora do filtro de busca.
7. **Estabilidade de layout em `/unidade/atas`:**
   - `app/(app)/unidade/atas/page.tsx`: adicionado estado `isDataLoaded` com `<SkeletonPage />` antes da renderização inicial e `#meeting-ata-unit-selector` convertido em faixa horizontal de linha única (`overflow-x-auto no-scrollbar`, `role="group"`, `aria-label="Filtrar atas por reunião"`), eliminando a quebra de linha de `+52px` (`prevY: 203 → curY: 255`) quando `Roboto` carregava.

## 2. Comparação Antes vs. Depois — Mobile de Menor Desempenho (`4× CPU`, `600` membros, `14.960` registros)

| Rota | Settled (ms) | FCP (ms) | LCP (ms) | TBT (ms) | CLS | Transfer. Total (KB) | JS (KB) | Fontes (KB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/login` | 1944→2763 | 248→1032 | 248→1032 | 174→141 | 0.00007→0 | 513.8→962.9* | 334.3→334.7 | 126.6→565.4* |
| `/unidade/dashboard` | 6172→4295 | 4508→2664 | 5464→4056 | 3811→2115 | 0→0 | 4637.9→1108.7 | 443.3→440.2 | 4109.7→601.9 |
| `/unidade/frequencia` | 3577→3265 | 1912→1644 | 2180→1900 | 1526→757 | 0.03979→0 | 4622.8→1113.7 | 443.3→440.2 | 4109.2→601.9 |
| `/unidade/frequencia/sess_perf_00` | 3419→2629 | 1760→984 | 1900→1632 | 1043→412 | 0.25498→0.08495 | 4635.0→1163.7 | 460.7→457.7 | 4109.2→638.8 |
| `/unidade/membros` | 6518→5658 | 4852→4012 | 5112→4244 | 4270→3439 | 0→0 | 4689.1→1180.3 | 501.0→498.0 | 4109.2→601.9 |
| `/unidade/dados` | 3624→2536 | 1984→n/d† | 2360→n/d† | 1968→246 | 0.00292→0 | 4791.1→1168.9 | 556.1→476.7 | 4169.9→654.2 |
| `/estaca/inicio` | 6286→5633 | 4632→4000 | 4632→4364 | 4173→2791 | 0→0 | 689.8→1141.8* | 458.9→456.1 | 168.8→601.9* |
| `/estaca/dados` | 6873→5284 | 5244→3656 | 5692→3980 | 4853→2975 | 0→0 | 4807.5→1290.3 | 571.8→569.0 | 4169.8→654.2 |

- `*` No *before*, `/login` e `/estaca/inicio` ainda estavam com `fontsStatus: "loading"` ao fim da janela (o arquivo de `4,03 MB` não terminou de baixar), subnotificando os bytes transferidos; no *after*, **todas** as fontes carregaram integralmente com ~`565–654 KB`.
- `†` Em `/unidade/dados` na execução final, a captura de paint encerrou antes do `lcp`/`fcp` ser reportado (`fontsStatus: "loading"`); na execução anterior da mesma build, registrou `lcp=2932ms`, `tbt=1506ms`, `js=553KB`.

## 3. Interações em Alto Volume (`600` membros, `4× CPU`) e Suíte Lógica

| Medição | Antes | Depois | Variação |
| --- | ---: | ---: | ---: |
| `frequencia/sess_perf_00` — toque médio (10 checkboxes) | 77.6 ms | **62.5 ms** | **−19%** |
| `frequencia/sess_perf_00` — toque máx | 91.6 ms | **81.4 ms** | **−11%** |
| `frequencia/sess_perf_00` — busca média (6 teclas) | 122.4 ms | **47.5 ms** | **−61%** |
| `frequencia/sess_perf_00` — busca máx | 286.9 ms | **55.0 ms** | **−81%** |
| `unidade/membros` — busca média (6 teclas, 600 membros) | 139.6 ms | **35.3 ms** | **−75%** |
| `unidade/membros` — busca máx | 366.7 ms | **54.3 ms** | **−85%** |
| `npm run test:logic` (`748/748`, 120 suítes) | 177.3 s | **42.5 s** | **−76% (4,18× mais rápido)** |

## 4. Inventário de Bundle (`.next/static/chunks`)

- **Antes:** `8.402,2 KB` total (`8.223,6 KB` JS, `178,6 KB` CSS, `177` chunks)
- **Depois:** `8.423,7 KB` total (`8.227,7 KB` JS, `196,0 KB` CSS, `181` chunks — +4 chunks dinâmicos separados)
- **Maiores chunks (já sob importação dinâmica):**
  - `1uvsdilg_401m.js`: `1.292,5 KB` (`@react-pdf/renderer`)
  - `269vg5ikv1gt3.js`: `909,1 KB` (`exceljs`)
  - `0f3-w4rif0s0m.js`: `428,5 KB` (`jspdf` / `jspdf-autotable`)
  - `1t10a0b76d1mx.js`: `343,7 KB` (`recharts`)
  - `3rsc8bjcdxyrn.js`: `223,9 KB` (`react-dom`)
- **Dependências sem uso detectadas em `package.json` (registradas para limpeza na etapa `01.13`, não removidas agora para manter escopo mínimo):** `@google/genai`, `redux`, `redux-thunk`, `tapable`, `@hookform/resolvers`, `d3-scale`, `d3-shape` (`0` referências em `app/`, `components/` e `lib/`).

## 5. Regressão de CLS (`01.07 --phase=after` em Slow 4G com `fonts=loaded`)

- **18/18** combinações rota × viewport com **`fonts=loaded`** e **`CLS < 0.1`** (`highClsRoutes: []`).
- **10/18** com **`CLS = 0`** (incluindo `/unidade/atas` `390×844`, que passou de `0.14787` → `0`).
- **Máximo:** `0.07227` em `/unidade/frequencia/sess_0107_01` (`390×844`).
- `0` spinners, `0` `animate-pulse` crus, `5/5` rotas inexistentes/404 OK (`44px`), `prefers-reduced-motion: reduce` OK e clique duplo sem duplicações.

## 6. Arquivos de Métricas

- `docs/auditoria/perf-01.08/metrics-before.json`
- `docs/auditoria/perf-01.08/metrics-after.json`

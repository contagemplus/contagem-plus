# Diagnóstico de Linha de Base — Contagem+ (Etapa `01.02`)

- **Data:** `2026-12-16`
- **Código-fonte de referência:** commit `5e18644` (`checkpoint-00.02-baseline`, preservado sem alterações funcionais)
- **Especificações SDD de referência:** `_reversa_sdd/` (concluída na etapa `01.01`, commit `7cf2032`)
- **Ambiente observado:** Windows, Next.js `16.4.6` (Turbopack), React `19.3.0`, TypeScript `5.9.3`, ESLint `9.21.0`

---

## 1. Métricas Iniciais de Tipos, Build e Lint

| Verificação | Comando | Resultado | Duração | Observação |
|---|---|---|---|---|
| **Tipagem TypeScript** | `npx tsc --noEmit` | ✅ `exit 0` (`0` erros) | `1m20s` | Compilação limpa |
| **Build de produção** | `npm run build` | ✅ `exit 0` (`72/72` páginas estáticas + rotas dinâmicas) | `2m4s` (`48s` compilação + `22.4s` TS) | `output: 'standalone'` ativo |
| **Lint ESLint** | `npm run lint` | ❌ `exit 1` (`16` problemas: `6` erros + `10` avisos) | `2m30s` | Pré-existentes em `5e18644`; nenhum erro nos novos testes |
| **Lint nos novos testes** | `npx eslint tests/reference/` | ✅ `exit 0` (`0` erros, `0` avisos) | — | Verificado após criação da suíte |

### Problemas Pré-existentes no ESLint (`6` erros + `10` avisos)

#### Erros (`6`, bloqueiam `npm run lint` para triagem em `01.03` / `01.04`)
1. `app/(app)/estaca/sumo/conferencias/[id]/sessao/[sessionId]/editar/page.tsx:441` — `react-hooks/refs` (leitura de `initialSnapshotRef.current` dentro de `useMemo`).
2. `app/(app)/estaca/sumo/conferencias/[id]/sessao/[sessionId]/editar/page.tsx:442` — `react-hooks/refs` (idem).
3. `app/(app)/unidade/atas/page.tsx:154` — `react-hooks/preserve-manual-memoization` (dependência inferida `user` vs `[user?.unitId, selectedGroupId, nextSundayStr]`).
4. `app/(app)/unidade/dados/client.tsx:673` — `react-hooks/preserve-manual-memoization` (dependência inferida `analytics` em `autoInsights`).
5. `components/indicators/AttendanceOverview.tsx:155` — `react-hooks/preserve-manual-memoization` (dependência inferida `comparison` em `activeSeriesStats`).
6. `components/stake/missionary/guided-meeting/person-history-edit-sheet.tsx:52` — `react-hooks/immutability` (reatribuição de variável `foundActiveCalling` fora de estado).

#### Avisos (`10`)
- `@next/next/no-img-element` (`6` ocorrências): `app/(app)/estaca/sumo/conferencias/[id]/confirmacoes/page.tsx:534`, `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx:410,1010,1124`, `components/stake/conferences/ConferenceFormBuilderSheet.tsx:559,861`.
- `react-hooks/exhaustive-deps` (`2` ocorrências): `app/(app)/estaca/sumo/conferencias/[id]/frequencia/page.tsx:247`, `app/(app)/unidade/perfil/editar/client.tsx:350`.
- `@next/next/no-location-assign-relative-destination` (`2` ocorrências): `app/convite/[token]/page.tsx:191`, `app/redefinir-senha/[token]/page.tsx:169`.

---

## 2. Diagnóstico da Suíte Legada (`npm run test:logic`)

- **Execução:** `85` arquivos `*.test.{ts,tsx}` — **`748` testes em `120` suítes**: **`744` passaram (`99.5%`)**, **`4` falhas pré-existentes** (`0` ignorados/pulados).
- **Política da etapa `01.02`:** nenhuma das 4 falhas foi mascarada ou enfraquecida; todas ficam documentadas abaixo para triagem e correção em `01.03`.

| # | Arquivo e Linha | Nome do Teste | Erro Observado | Causa Raiz Diagnosticada |
|---|---|---|---|---|
| 1 | `lib/services/__tests__/account-permissions.test.tsx:365` | `7. Aplicação real de permissões...` | Esperava `/Gerenciar Conferências/`, recebeu `<RouteLoadingView>` | `ConferenciasUnidadesPage` (`app/(app)/estaca/sumo/conferencias-unidades/page.tsx:129-138`) renderiza skeleton enquanto `mounted === false`, comportamento esperado no primeiro render SSR/static markup sem hidratação. |
| 2 | `lib/services/__tests__/login-improvements.test.tsx:44` | `2. seleção de base remove subtítulos redundantes...` | Esperava literal `window.location.replace(user.role === 'estaca' ? '/estaca/inicio' : '/unidade/dashboard')` | `app/login/page.tsx:94` passou a usar `window.location.replace(getHomePathForUser(user))` para suportar `missionary_coordination`; o teste antigo ainda busca a string literal anterior. |
| 3 | `lib/services/__tests__/missionary-guided-meeting.test.ts:166` | `1. deve carregar corretamente amigos da igreja e membros recém-batizados...` | `actual: 1`, `expected: 2` | A fixture (`linha 137`) cria `baptismDate: ${y - 1}-12-15` (15/12/2025), que completou 12 meses + 1 dia em `2026-12-16` e passou para o 2º ano (`secondYearConverts`) em vez de `recentConverts`. Bug de fixture dependente de data absoluta. |
| 4 | `lib/services/__tests__/stake-administration-shell.test.ts:58` | `carrega as quatro páginas com cabeçalho da Estaca obtido pelo vínculo` | Esperava `/Estaca Contagem/` no HTML da `StakeHome` | `app/(app)/estaca/inicio/page.tsx:141` exibe cabeçalho minimalista `<h1>Visão Geral</h1>` em vez do nome da Estaca no `<h1>` principal. |

---

## 3. Nova Suíte de Referência e Integração E2E (`tests/reference/`)

Criada integralmente com **dados 100% sintéticos** (`Estaca Sintética Norte`, `Ala Horizonte`, `Grupo Vale Sintético`, `Membro Teste Alpha..Épsilon`, `Visitante Teste Ômega`), sem alteração no código de produção:

### 3.1 `npm run test:reference` (`tests/reference/reference-baseline.test.ts`)
- Ambiente isolado por teste (`tests/reference/helpers/isolated-storage.ts`) com `localStorage` em memória, captura de evento `contagem_storage_error`, simulação de `QuotaExceededError`, bump externo de `_version` (OCC) e simulação de recarga (`db.invalidateCache()`).
- **Cobertura (`5/5` testes passando):**
  1. **Cadastros, famílias e grupos:** persistência em `contagem_plus_data_v3`, atualização idempotente sem duplicação e recuperação pós-recarga.
  2. **Datas, frequência, visitantes e consolidação:** bloqueio `not-sunday`, seleção de reunião com grupo ativo (`select-meeting`), sessão com visitantes anônimos + nominais + online, bloqueio `duplicate`, fluxo `distant` + `bypassDistant`, operação repetida idempotente e consolidação entre Ala e Grupo sem dupla contagem.
  3. **Rascunhos, atas e links retroativos:** criação/carregamento/descarte de rascunho em coordenação missionária, persistência idempotente de ata em `contagem_atas_sacramentais` e criação/consumo de `RetroactivePermission`.
  4. **Cálculos e relatórios Excel:** `getUnitAnalytics` + `getUnitReportData`, `computeStakeAnalytics` + `getStakeReportData`, `buildAttendanceReportData` e geração real de `.xlsx` via `generateAttendanceExcel` relida com `ExcelJS`.
  5. **Falhas de escrita e concorrência:** disparo de `contagem_storage_error` em `QuotaExceededError` com preservação do estado anterior, `CONCURRENCY_CONFLICT` com rollback automático em conflito OCC entre abas e rejeição de transação aninhada.

### 3.2 `npm run test:e2e:local` (`tests/reference/browser-e2e-baseline.mjs`)
- Executa `next start` compilado na porta isolada `3199` e dirige o **Microsoft Edge headless** com perfil temporário em `os.tmpdir()` via CDP nativo.
- **Cobertura (`4/4` cenários E2E reais passando com `0` exceções de runtime, `0` erros de console e `0` respostas HTTP `5xx`):**
  1. **Login UI + navegação Unidade + recarga:** preenchimento real do formulário `/login`, redirecionamento para `/unidade/dashboard`, gravação de `auth_user`, navegação em `/unidade/frequencia`, `/unidade/membros`, `/unidade/dados`, `/unidade/atas` e `/unidade/membros/missao`.
  2. **Frequência nominal + detalhes + `Page.reload()` real:** renderização de sessão sintética em `/unidade/frequencia/sess_e2e_01`, persistência após recarga real, renderização de `/detalhes` e integridade sem duplicação no `localStorage`.
  3. **Falha de escrita (`QuotaExceededError`) no navegador real:** bloqueio simulado em `Storage.prototype.setItem`, captura de `contagem_storage_error` e preservação integral de `contagem_plus_data_v3`.
  4. **Login Estaca + seleção de base + navegação Estaca + `Page.reload()` real:** fluxo completo até `#card-base-estaca`, navegação por `/estaca/inicio`, `/estaca/sumo`, `/estaca/dados` e `/estaca/gestao` e confirmação de persistência após recarga.

---

## 4. Direcionamento para as Próximas Etapas
- **`01.03` (Bug Hunter):** triar os `6` erros de ESLint, corrigir a fixture dependente de data em `missionary-guided-meeting.test.ts:137`, alinhar os 3 testes de renderização/string desatualizados (`account-permissions.test.tsx`, `login-improvements.test.tsx`, `stake-administration-shell.test.ts`), e executar auditoria completa de bugs/regras (`48h` + `'used'` em `RetroactivePermission`, etc.).
- **`01.04` (Untangle-codebase):** usar `npm run test:reference`, `npm run test:e2e:local` e `npm run test:logic` como rede contínua de proteção contra regressões.

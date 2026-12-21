# Auditoria Bug Hunter — Contagem+ (Etapa `01.03`)

- **Data de conclusão:** `2026-12-16`
- **Branch de execução:** `fix/01.03-bug-hunter` (tag de rollback pré-correções: `checkpoint-01.03-pre-fixes` no commit `cb2ad0a`)
- **Escopo:** Auditoria adversarial módulo a módulo em todos os `13` módulos funcionais do Contagem+, triagem dos `6` erros de ESLint e das `4` falhas pré-existentes da etapa `01.02`, correção autônoma de bugs confirmados (`REAL_BUG`) e blindagem por testes sintéticos de regressão.
- **Política de privacidade e regras de negócio:** `100%` dos exemplos, testes e evidências utilizam dados sintéticos (`Estaca Sintética Norte`, `Ala Horizonte`, `Grupo Vale Sintético`, `Membro Teste Alpha..Épsilon`). Nenhuma regra de negócio ambígua foi alterada sem decisão documentada em [`_reversa_sdd/gaps.md`](../_reversa_sdd/gaps.md).

---

## 1. Metodologia e Varredura Estática Offline

1. **Bug Hunter (Hunter → Skeptic → Referee):**
   - Triagem determinística de risco e divisão em 4 clusters paralelos cobrindo integralmente os `13` módulos do aplicativo (`590` arquivos analisáveis).
   - Para cada suspeita levantada pelo *Hunter*, o *Skeptic* buscou contra-evidências e invariantes no código-fonte real, e o *Referee* emitiu veredito binário (`REAL_BUG` vs `NOT_A_BUG` vs `MANUAL_REVIEW`) antes de qualquer edição.
2. **Análise estática offline com Opengrep (`v2.1.0`):**
   - Varredura executada localmente sem saída de rede sobre **`566` arquivos rastreados** (`app/`, `lib/`, `components/`, `public/`):
     - **`9` ocorrências de truncamento UTC** (`toISOString().slice(0, 10)`) detectadas e validadas contra deslocamento de fuso (`America/Sao_Paulo`, UTC-3 após 21h) — corrigidas para data local (`formatLocalDate(new Date())`) em todos os `12` pontos aplicáveis (`BH-16`).
     - **`1` ocorrência de `new RegExp` dinâmico** sem escape em `lib/services/stake-stewardships-handbook.ts:1557` — corrigida com escape de metacaracteres (`BH-16`).
     - **`0` ocorrências** de `dangerouslySetInnerHTML`.
     - **`0` ocorrências** de `eval` / `new Function`.
   - Ocorrências puramente cosméticas ou IDs não criptográficos com `Math.random()` foram descartadas como `NOT_A_BUG` dentro do escopo local `01.03`.

---

## 2. Cobertura dos 13 Módulos

| # | Módulo | Arquivos Principais Auditados | Vereditos `REAL_BUG` Aplicados |
|---|---|---|---|
| 1 | Autenticação, Login e Troca de Base | `app/login/page.tsx`, `lib/services/access-switching.ts`, `lib/storage.ts` | `BH-01`, `BH-06` |
| 2 | Guardas de Permissão e Área Gestão | `app/(app)/estaca/gestao/*`, `app/(app)/unidade/layout.tsx`, `app/(app)/unidade/membros/[id]/historico/page.tsx` | `BH-02`, `BH-06` |
| 3 | Links Retroativos (48h e Uso Único) | `lib/services/retroactive-attendance.ts`, `app/(app)/unidade/frequencia/[id]/page.tsx`, `app/(app)/estaca/gestao/frequencia-retroativa/page.tsx`, `components/attendance/JustificationSheet.tsx` | `BH-02` |
| 4 | Cadastro de Membros, Famílias e Histórico | `app/(app)/unidade/membros/[id]/page.tsx`, `app/(app)/unidade/membros/familias/page.tsx`, `lib/services/unit-history.ts` | `BH-03`, `BH-04`, `BH-11`, `BH-16` |
| 5 | Unidades, Reorganização e Transferências | `app/(app)/estaca/gestao/unidades/*`, `lib/services/unit-reorganization.ts`, `lib/services/stake-management.ts` | `BH-03`, `BH-04`, `BH-11`, `BH-16` |
| 6 | Persistência `LocalStorageDB` e OCC | `lib/storage.ts` | `BH-04` |
| 7 | Chamada Dominical, Visitantes e Detalhes | `app/(app)/unidade/frequencia/[id]/page.tsx`, `detalhes/page.tsx`, `components/attendance/*`, `lib/analytics/attendance-quality.ts` | `BH-02`, `BH-07`, `BH-16` |
| 8 | Atas Sacramentais | `lib/services/sacramental-minutes.ts`, `app/(app)/unidade/atas/*` | `BH-08`, Baseline Lint |
| 9 | Coordenação Missionária e Guia | `lib/services/missionary-guided-service.ts`, `stake-mission-coordination.ts`, `components/stake/missionary/*` | `BH-09`, `BH-16`, Baseline Test |
| 10 | Conferências da Estaca e Formulários Públicos | `lib/server/conference-forms-store.ts`, `lib/services/conference-confirmation-forms.ts`, `stake-conferences.ts`, `app/confirmar-presenca/[token]/*`, `app/(app)/estaca/sumo/conferencias/*` | `BH-05`, `BH-10`, `BH-16`, Baseline Lint/Test |
| 11 | Chamados, Contas, Convites e Conselho | `lib/services/callings.ts`, `account-management.ts`, `stake-council.ts`, `components/members/CallingEditSheet.tsx` | `BH-11`, `BH-16` |
| 12 | Notificações, Escalas e PWA | `lib/services/unit-notifications.ts`, `stake-assignments.ts`, `stake-summary.ts`, `components/stake/StakeSundayCompletionNotifier.tsx`, `components/unit/UnitNotificationsRunner.tsx`, `public/sw.js` | `BH-12`, `BH-16` |
| 13 | Indicadores Analíticos e Exportações PDF/Excel | `lib/analytics/*`, `lib/export/*`, `app/(app)/estaca/dados/client.tsx`, `app/(app)/unidade/dados/client.tsx`, `components/indicators/AttendanceOverview.tsx` | `BH-13`, `BH-14`, `BH-15`, `BH-17`, Baseline Lint |

---

## 3. Catálogo Consolidado de Achados Corrigidos (`REAL_BUG`)

### 3.1 Bugs Críticos e Altos/Médios Identificados (`BH-01` a `BH-17`)

| ID | Sev. | Módulo | Arquivos Principais | Evidência / Causa Raiz | Correção Aplicada & Regressão |
|---|---|---|---|---|---|
| **BH-01** | Crítica | Autenticação | `app/login/page.tsx` | Modo `?selecao=1` fazia fallback indevido para `db.getUser('estaca')` sem sessão autenticada; botão `"Voltar para o login"` limpava apenas parte do estado sem chamar `logout()`. | Removido fallback não autenticado para usuário da Estaca e conectado `"Voltar para o login"` a `logout()` de `useAuth()`. |
| **BH-02** | Crítica | Links Retroativos / Unidade | `lib/services/retroactive-attendance.ts`, `lib/storage.ts`, `app/(app)/unidade/layout.tsx`, `app/(app)/unidade/frequencia/[id]/page.tsx`, `components/attendance/JustificationSheet.tsx`, `app/(app)/estaca/gestao/frequencia-retroativa/page.tsx` | Links retroativos não expiravam após 48h, podiam ser reutilizados no ramo `no_meeting`, usuário `estaca` via token retroativo sobrescrevia o retorno ao painel da Estaca e `db.getUser(unitId)` podia resolver conta `estaca` vinculada à unidade. | Implementados `RETROACTIVE_EXPIRATION_HOURS = 48`, `validateRetroactivePermission()`, marcação `'used'` inclusive em `no_meeting`, preservação de `contagem_stake_user`, restrição `u.role === 'unidade'` em `db.getUser()` e ocultação de ações em links expirados/usados. Teste: `BH-02`. |
| **BH-03** | Crítica | Membros / Unidades | `app/(app)/unidade/membros/[id]/page.tsx`, `app/(app)/estaca/gestao/unidades/page.tsx` | Edição de membro reconstruía objeto parcial descartando campos históricos/opcionais (incluindo `adultOrganizationManual`); submissão dupla criava registros concorrentes em membro e unidade. | Preservado `...(existing || {})` e `adultOrganizationManual` na edição; adicionados guards síncronos `isSubmittingRef` e `isCreatingUnitRef`. |
| **BH-04** | Crítica | Persistência / Reorganização | `lib/storage.ts`, `lib/services/unit-history.ts`, `lib/services/unit-reorganization.ts`, `app/(app)/estaca/gestao/unidades/reorganizar/page.tsx` | (a) `saveSessionForUnit` rejeitava chamada histórica de membro transferido depois; (b) `set data` não incrementava `_version` nem limpava `memoryData` em `QuotaExceededError`; (c) `commitTransaction` deixava transação presa em falha não-OCC e `rollbackTransaction` lançava exceção sem transação ativa; (d) `saveMember` mantinha `assignedGroupId` da unidade antiga após transferência; (e) lock de reorganização com `status: 'failed'` bloqueava novas execuções por 5 min e IDs duplicados na seleção podiam gerar inconsistências; (f) seleção automática de familiares na UI não preenchia `explicitFamilyIds`. | (a) `getMemberUnitAtDate` em `saveSessionForUnit`; (b) incremento de `_version` e reset `memoryData = null; isBrowserCached = false` em falhas (mantendo tolerância a `newData === undefined`); (c) rollback automático + `rollbackTransaction` idempotente; (d) limpeza de `assignedGroupId` ao mudar unidade; (e) bloqueio apenas para `lock.status === 'processing' && ageMinutes < 5`, manutenção do registro `'failed'` em falha e remoção na conclusão, deduplicação de selecionados e skip de quem já está no destino; (f) atualização de `explicitFamilyIds` na UI. Testes: `BH-04` + `unit-reorganization.test.ts:9`. |
| **BH-05** | Crítica | Conferências (Servidor) | `lib/server/conference-forms-store.ts` | Escritas concorrentes em `.data/conference-forms.json` liam e sobrescreviam o arquivo fora de fila causando *lost updates* e colisão em `tmpFile`. | Adicionada fila assíncrona `withStoreLock` serializando todas as mutações + sufixo aleatório `crypto.randomBytes(6).toString('hex')` em `tmpFile` com limpeza em erro. Teste: `BH-05` (12 gravações simultâneas). |
| **BH-06** | Alta | Controle de Acesso Gestão | `app/(app)/estaca/gestao/unidades/*`, `frequencia-retroativa/page.tsx`, `base-dados/page.tsx`, `app/(app)/unidade/membros/[id]/historico/page.tsx`, `lib/services/access-switching.ts`, `app/login/page.tsx` | Subpáginas de Gestão da Estaca não estavam protegidas por `<GestaoModuleGuard>`; histórico do membro aceitava fallback cross-unit para usuários de unidade; Sumo Conselheiro com `0` unidades vinculadas recebia todas as unidades por fallback. | Aplicado `<GestaoModuleGuard>` nas 6 subpáginas; restrito fallback cross-unit a `role === 'estaca'`; removido fallback `allUnits` para Sumo sem unidades. Teste: `BH-10/11/12`. |
| **BH-07** | Alta | Chamada Dominical | `app/(app)/unidade/frequencia/[id]/page.tsx`, `detalhes/page.tsx`, `components/attendance/VisitorForm.tsx`, `components/attendance/AttendanceDialogs.tsx` | `justificationReason` não recarregava na edição; criação de visitantes perdia referência da sessão recém-salva ou campo `gender`; toque em amigo/membro transferido persistia marcação indevida; voltar em modal de confirmação deixava entrada fantasma no `history`; `/detalhes` fazia fallback `getByDate` sem `unitId` e ignorava atualizações reativas `dbTick`. | Carregamento de `justificationReason`; `lastSavedSessionIdRef`; campo `Sexo` no `VisitorForm`; trava `!member.isFriendOfChurch && member.unitId === unitId`; `history.go(-2)` no diálogo; remoção de fallback sem `unitId` e inclusão de `dbTick` em `/detalhes`. |
| **BH-08** | Alta | Atas Sacramentais | `lib/services/sacramental-minutes.ts`, `app/(app)/unidade/atas/*` | `SacramentalMinutesService.save` engolia falha de persistência e permitia duas atas para mesma `(unitId, groupId, date)`; edição usava update não funcional em `releases` e `g === 'M'`/`'F'` invertido; grupos encerrados com atas antigas sumiam do filtro; hino especial (`-1`) ou sem discursos era omitido na visualização. | Propagação de erros de escrita, trava de ata duplicada por `(unitId, groupId ?? null, date)`, functional state updates + `convertSupportTemplate`, exibição de grupos com histórico na lista e renderização do hino especial antes de mensagens/isolado. Teste: `BH-08`. |
| **BH-09** | Média/Alta | Coordenação Missionária | `components/stake/missionary/*`, `lib/services/missionary-guided-service.ts`, `lib/services/stake-mission-coordination.ts` | `?mode=new` podia sobrescrever rascunho anterior via fallback de ID; salvar rascunho já alterava ações de reuniões passadas em `db`; exclusão de rascunho deixava ações órfãs e aceitava `meeting` de outra Estaca; chamados ativos apareciam como removíveis no histórico guiado. | Removido fallback de ID em modo novo; atualização de ações anteriores restrita a `!payload.isDraft` + limpeza de `completedAt`; limpeza de ações órfãs e verificação `meeting.stakeId === stakeId`; item `id: 'active-callings'` marcado `removable: false`. Teste: `BH-09`. |
| **BH-10** | Alta | Conferências e Presença | `app/(app)/estaca/sumo/conferencias/[id]/frequencia/page.tsx`, `lib/services/conference-confirmation-forms.ts`, `stake-conferences.ts`, `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx` | Seleção de sessão da Conferência caía em `formalSessions[0]` antes de hidratar `sessionStorage`; erro de rede/5xx no formulário público era exibido como `"Link expirado"`; duplo envio no formulário público; cores de unidade na conferência varriam unidades fora da `stakeId`. | Hidratação controlada por `hydratedSessionId`; distinção entre 404 (fallback local) e falha de rede/5xx; trava `submittingRef`; uso de `db.getUnitsByStake(stakeId)`. Teste: `BH-10/11/12`. |
| **BH-11** | Alta | Chamados, Contas e Conselho | `lib/services/callings.ts`, `account-management.ts`, `stake-management.ts`, `stake-council.ts`, `components/members/CallingEditSheet.tsx`, `app/(app)/unidade/membros/familias/page.tsx` | Chamados jovens das Moças (`Presidente`) e `Assistente do Líder da Missão` podiam sobrescrever líderes adultos no perfil; troca de `callingTitle` mantinha chamado antigo ativo; reativação de conta sem senha podia promover status a `'active'`; emissão de novo reset token deixava tokens pendentes anteriores válidos; `graduateGroupToBranch` ignorava atualização de contas vinculadas; Sumo Conselheiro entrava como `presidencia` no Conselho; limpar membro no chamado mantinha `dateAssigned`; sheet de família reabria após salvar. | Bloqueio de conflito em `syncCallingToLeadership`; limpeza de chamado anterior em `updateUserAccount`; preservação de `'pending'` sem `passwordHash` e trava contra duplicata ativa; expiração automática de reset tokens pendentes anteriores; integração com `handleMemberAccountTransfer`; separação de Sumo do grupo `presidencia`; limpeza de `dateAssigned` e `handledTargetIdRef`. Teste: `BH-10/11/12`. |
| **BH-12** | Média | Notificações e PWA | `lib/services/unit-notifications.ts`, `public/sw.js`, `components/stake/StakeSundayCompletionNotifier.tsx`, `components/unit/UnitNotificationsRunner.tsx` | Programação de 4º domingo (`StakeSpeakingProgram`) suprimia lembretes sacramentais normais em meses comuns; erro de fetch offline no Service Worker podia resolver `respondWith(null)`; notificadores duplicavam literal da chave do banco em vez de importar `DB_KEY`. | Exceção de conferência separada da escala regular de oradores (`BH-12`); retorno HTTP `503` válido no `.catch()` do `sw.js`; reutilização de `DB_KEY`. Teste: `BH-10/11/12`. |
| **BH-13** | Média | Indicadores da Unidade | `lib/analytics/unit-metrics/index.ts` | Quando média do mês anterior ou janela evolutiva era `0`, operador `||` produzia estado inválido/NaN; membros com `participatesInAttendance === false` e `0` elegíveis entravam em `Sem participação recente`. | Substituição por nullish coalescing (`?? 0`) e filtro para excluir membros fora de elegibilidade com `eligibleCount === 0`. Teste: `BH-13/14/15/16/17`. |
| **BH-14** | Alta | Exportação da Chamada (PDF/Excel) | `lib/export/attendance-excel.ts`, `lib/export/attendance-pdf.ts` | Linha `"Total Consolidado"` na planilha referenciava linha errada na fórmula de `%` e formatava delta percentual incorretamente; PDF exibía diferença absoluta sem sinal entre contagem manual e nominal. | Captura de `totalRowNum = rRow` antes do `addRow` + formatação de `%`; sinal explícito no delta do PDF. Teste: `BH-13/14/15/16/17`. |
| **BH-15** | Alta | Exportações Analíticas e Escopo | `app/(app)/estaca/dados/client.tsx`, `lib/export/excel/generator.ts`, `stake-generator.ts`, `organization-generator.ts`, `preparers.ts`, `lib/export/reports/unit-report.ts`, `executive-report.ts` | Exportações de Estaca para Sumo Conselheiro rotuladas `"Escopo delegado (N unidades)"` usavam analytics da Estaca inteira; aba `Histórico` ignorava `rosterByDate`; `unclassifiedCount` podia ficar negativo; aba `Evolução` somava apenas `B+C+D` descartando domingos puramente numéricos de Conferência; média percentual em `Histórico`/Estaca dividia incorretamente. | Computado `exportAnalytics` com `allowedUnitIds: responsibleUnitIds` nos handlers de exportação; uso de `rosterByDate`; `Math.max(0, totalMembers - classifiedMembersCount)`; soma `+${numericOnly}` com cache `result`; médias corrigidas (`avgDiff / 100` e `sumCalcPerc / records.length`). Teste: `BH-13/14/15/16/17`. |
| **BH-16** | Média | Datas Locais, Intervalos e Regex | `unit-history.ts`, `stake-management.ts`, `unit-reorganization.ts`, `reorganizar/page.tsx`, `callings.ts`, `base-dados/page.tsx`, `missionary-guided-service.ts`, `missionary-guided-meeting-view.tsx`, `missionary-summary-section.tsx`, `stake-conferences.ts`, `stake-assignments.ts`, `stake-summary.ts`, `attendance-quality.ts`, `stake-metrics.ts`, `unidade/dados/client.tsx`, `stake-stewardships-handbook.ts` | Uso de `toISOString().slice(0, 10)` deslocava a data em UTC-3 após 21h; `attendance-quality.ts` quebrava se `group.createdAt` estivesse ausente; período `'prev-12-months'` sobrepunha 1 dia ao período atual; busca no manual usava `new RegExp` sem escape. | Padronização para `formatLocalDate(new Date())`; guarda segura em `group.createdAt`; `subDays(subMonths(today, 12), 1)`; escape de regex no manual de mordomias. Teste: `BH-13/14/15/16/17`. |
| **BH-17** | Alta | Cálculos Analíticos Avançados | `lib/analytics/sacramental-indicators.ts`, `consolidated-attendance.ts`, `stake-metrics.ts` | Pessoas em atas com e sem `memberId` geravam chaves distintas e duplicavam contagem única; `isMemberNewConvert` falhava em datas `DD/MM/AAAA`; sessões legadas com `groupId` removido eram contadas duas vezes na reunião principal; `periodInsights` da Estaca geravam falsos alertas em Conferência numérica. | Chave canônica unificada via cadastro; delegação de `isMemberNewConvert` a `calculateMemberStatusAtDate`; verificação `!normalizeGroupId(s.groupId)` + filtro apenas visitantes/amigos; filtro numérico exclusivo em `periodInsights`. Teste: `BH-13/14/15/16/17`. |

### 3.2 Triagem e Resolução da Linha de Base `01.02` (`6` ESLint + `4` Testes Legados)

- **ESLint (`6` erros eliminados → `0` erros):**
  1. `app/(app)/estaca/sumo/conferencias/[id]/sessao/[sessionId]/editar/page.tsx` (`2` erros `react-hooks/refs`) — substituída leitura de ref em `useMemo` por estado inicializado.
  2. `app/(app)/unidade/atas/page.tsx` (`react-hooks/preserve-manual-memoization`) — dependências alinhadas ao escopo inferido pelo compilador React.
  3. `app/(app)/unidade/dados/client.tsx` (`react-hooks/preserve-manual-memoization`) — dependências de `autoInsights` alinhadas.
  4. `components/indicators/AttendanceOverview.tsx` (`react-hooks/preserve-manual-memoization`) — dependências de `activeSeriesStats` alinhadas.
  5. `components/stake/missionary/guided-meeting/person-history-edit-sheet.tsx` (`react-hooks/immutability`) — eliminada mutação de variável fechada por estado.
- **Testes pré-existentes (`4` falhas eliminadas → `748/748` passando):**
  1. `app/(app)/estaca/sumo/conferencias-unidades/page.tsx` + `lib/services/__tests__/account-permissions.test.tsx` — garantida renderização SSR consistente quando permissões já estão sincronizadas sem prender em `<RouteLoadingView>`.
  2. `lib/services/__tests__/login-improvements.test.tsx` — atualizado asserção para `getHomePathForUser(user)`.
  3. `lib/services/__tests__/missionary-guided-meeting.test.ts` — substituída data absoluta fixa por data sintética relativa relativa à janela de `< 12 meses`.
  4. `lib/services/__tests__/stake-administration-shell.test.ts` — alinhado à interface minimalista atual da `StakeHome` (`Visão Geral`).

---

## 4. Falsos Positivos Descartados (`NOT_A_BUG`) e Itens para Revisão Manual (`MANUAL_REVIEW`)

### 4.1 Falsos Positivos Confirmados (`NOT_A_BUG`)
- **`stakeAverage` no Dashboard da Estaca:** O cálculo por unidade em `DashboardService.getStakeDashboardData` representa intencionalmente a média por unidade naquele contexto (diferente da soma consolidada da Estaca em `computeStakeAnalytics`).
- **IDs de UI com `Math.random()`:** Geradores de IDs temporários de objetos em memória/LocalStorage (`genId`, `id(prefix)`) não protegem segredos ou sessões autenticadas; tokens críticos (`invite`, `reset`, `tmpFile`) utilizam fontes criptográficas (`crypto.randomBytes` / geração de token dedicado).

### 4.2 Itens `MANUAL_REVIEW` (Fora do Escopo / Decisão de Produto)
1. **Visibilidade em tela em `/estaca/dados` para Sumo Conselheiro:** Conforme preservado na etapa `01.03`, os KPIs em tela exibem os dados consolidados da Estaca inteira enquanto as exportações etiquetadas `"Escopo delegado (N unidades)"` filtram pelas unidades atribuídas. Caso o stakeholder deseje restringir também os cartões em tela ao escopo delegado do Sumo Conselheiro, decidir antes da Fase `02` (RLS).
2. **Dívidas estruturais mapeadas para `01.10` / `02.x` em [`_reversa_sdd/gaps.md`](../_reversa_sdd/gaps.md):**
   - Limite de `~5MB` no `LocalStorage` (`02.03` / `02.05`);
   - Autenticação client-side / `hashPassword` e `POST /api/conference-forms/session` (`02.04`);
   - Autenticação server-side em `/api/notifications/push/subscribe` (`02.04` / `02.05`);
   - Efemeridade do diretório `.data/` em deploys serverless (`02.05` / `02.08`);
   - Handler `pushsubscriptionchange` em `public/sw.js:163-164` para Web Push com app fechado (`02.x` / `03.x`);
   - Fragmentação de chaves locais (`contagem_atas_sacramentais`, `contagem_welcome_templates`) fora de `contagem_plus_data_v3` (`01.10`).

---

## 5. Comparativo Antes vs. Depois (`01.02` → `01.03`)

| Portão de Qualidade | Comando | Linha de Base (`01.02`) | Após Auditoria (`01.03`) | Observação |
|---|---|---|---|---|
| **Tipagem TypeScript** | `npx tsc --noEmit` | `0` erros | ✅ **`0` erros** (`exit 0`) | `11s` na validação final |
| **Lint ESLint** | `npm run lint` | `6` erros / `10` avisos (`exit 1`) | ✅ **`0` erros / `10` avisos** (`exit 0`) | `2m58s` após todas as correções |
| **Suíte de Lógica** | `npm run test:logic` | `744/748` (`4` falhas) | ✅ **`748/748`** (`0` falhas, `120` suítes) | `2m7s`, `0` testes ignorados |
| **Testes de Referência** | `npm run test:reference` | `5/5` (`1` suíte) | ✅ **`12/12`** (`2` suítes: `5/5` + `7/7` regressões BH) | `4.77s`, dados 100% sintéticos |
| **Build de Produção** | `npm run build` | `72/72` (`exit 0`) | ✅ **`72/72` + rotas dinâmicas** (`exit 0`) | `4m29s` (Turbopack) |
| **Navegação E2E Real** | `npm run test:e2e:local` | `4/4` (`exit 0`) | ✅ **`4/4` cenários reais** (`exit 0`) | `42s`, `0` erros console/5xx |

---

## 6. Reversão e Reexecução

- **Tag de segurança pré-correções:** `checkpoint-01.03-pre-fixes` (commit `cb2ad0a`).
- **Reverter código para antes de `01.03`:** `git checkout checkpoint-01.03-pre-fixes` ou `git reset --hard checkpoint-01.03-pre-fixes`.
- **Reexecutar todos os portões:**
  1. `npx tsc --noEmit`
  2. `npm run lint`
  3. `npm run test:reference`
  4. `npm run test:logic`
  5. `npm run build`
  6. `npm run test:e2e:local`

# Refatoração Untangle Codebase — Contagem+ (Etapa `01.04`)

- **Data de conclusão:** `2026-12-16`
- **Branch de execução:** `refactor/01.04-untangle-codebase` (tag de rollback pré-refatoração: `checkpoint-01.04-pre-refactor` no commit `6470976`)
- **Escopo:** Redução de acoplamento, eliminação de ciclos de dependência e inversões entre camadas, remoção de código morto comprovado, isolamento do seam de persistência (`LocalStorage` → futuro Supabase na Fase `02`), modularização de monólitos críticos e desduplicação de helpers/UI compartilhados — preservando `100%` dos contratos externos, rotas, dados, identidade visual (MD3 light-first, sem classes `dark:*`) e **sem alterar nem enfraquecer nenhum teste**.
- **Decisão do passo 1 (`untangle-codebase`):** Aplicado apenas o desacoplamento estrutural (preservando comentários externos/regras de negócio e mantendo intactos todos os `748` testes legados + `12` testes de referência).

---

## 1. Mapa de Problemas Identificados (Links Ocultos, Links Desnecessários e Excedentes)

1. **Ciclos de dependência (`3` SCCs envolvendo `38` arquivos):**
   - **SCC #1 (`2` arquivos):** `lib/analytics/core.ts` ↔ `lib/analytics/consolidated-attendance.ts` (reexportação mútua e importação de helpers de sessão em sentido oposto).
   - **SCC #2 (`10` arquivos):** `lib/storage.ts` ↔ `lib/attendance-utils.ts` ↔ `lib/services/{unit-history, callings, stake-leadership-callings, account-management, stake-assignments, stake-leadership, stake-callings, stake-organizations}.ts`.
   - **SCC #3 (`26` arquivos):** componentes internos de `components/design-system/` importando `MaterialSymbol` do barrel raiz `@/components/design-system` e `AppDialog`/`AppBottomSheet` importando `IconButton` pelo barrel `../buttons`.
2. **Inversão de camada (`lib/` importando UI em `components/`):**
   - `lib/utils/platform-detector.ts:1` importava `type BrandName` de `@/components/BrandIcon`.
3. **Código morto comprovado (`12` arquivos sem nenhuma referência real + trechos inativos em `lib/storage.ts`):**
   - `772` LOC de editor legado duplicado em `components/unit/sacramental-minute-editor.tsx` e `1.098` LOC em `components/stake/council/council-meeting-unified-sheet.tsx`, entre outros `10` arquivos sem importação em todo o código/testes, além de `emptyData()` e comentário residual em `lib/storage.ts`.
4. **Acoplamento direto e chaves duplicadas em `localStorage` / `sessionStorage`:**
   - Chaves `auth_user`, `contagem_stake_user`, `contagem_last_login_unit`, `contagem_atas_sacramentais`, `contagem_welcome_templates`, `contagem_unit_notification_prefs_v1:`, `contagem_unidades_confirmed` e `contagem_plus_reorg_lock` espalhadas em literais repetidos;
   - Notificadores de Unidade e Estaca duplicando diff bruto de `localStorage.getItem(DB_KEY)`;
   - Migrações de esquema (`~160` linhas) e sincronização/hidratação de perfil (`~180` linhas) acopladas diretamente dentro de `LocalStorageDB` (`lib/storage.ts`), além de escrita dupla em `restoreRawData()`;
   - Página `app/(app)/estaca/sumo/guia-atuacao/editar/page.tsx:118` gravando diretamente `contagem_plus_guide_override_*` sem passar por `lib/services/stake-sumo-guide.ts`.
5. **Monólitos e lógica/UI duplicada (links ocultos):**
   - `lib/services/missionary-guided-service.ts` (`4.489` linhas misturando constantes puras, elegibilidade, histórico, carregamento, persistência, qualidade e WhatsApp, com leitura duplicada de presença dos últimos `4` domingos entre `getGuidedMeetingData` e `buildWhatsAppPeopleMetaForUnit`);
   - `app/(app)/estaca/gestao/contas/novo/page.tsx` (`1.509` LOC) e `editar/page.tsx` (`1.584` LOC) duplicando `validateSupportDate`, `mergeUnitCallingOptions` e ~`200` linhas de campos do Sumo Conselho;
   - Páginas de Atas (`atas/page.tsx`, `nova/page.tsx`, `[id]/page.tsx`, `[id]/editar/page.tsx`) duplicando `formatAtaDate` (`3×`) e detecção/formatação de Ala/Ramo (`2×`) apesar de `SacramentalMinutesService.resolveUnitInfo` já existir.

---

## 2. Soluções Estruturais Aplicadas por Incremento

### Incremento 1 — Eliminação de Ciclos, Inversão de Camada e Código Morto (`0d67bd0`)
- **SCC #1 resolvido:** extraído `lib/analytics/session-helpers.ts` (`isStakeConferenceSession`, `isNoMeeting`, `isCompleted`, `getCompletedSessions`, `getNumericOnlyPhysicalFallback`, `getPhysicalPresentCount`, `getTotalParticipationCount`), consumido diretamente por `consolidated-attendance.ts` e reexportado por `core.ts`.
- **SCC #2 resolvido:**
  - Extraído `lib/utils/local-date.ts` com as `7` funções puras de data (`parseLocalDate`, `formatLocalDate`, `isDateSunday`, `isFirstSundayOfMonth`, `getPreviousSunday`, `getUpcomingSunday`, `getPastSundaysInRange`), reexportadas por `lib/attendance-utils.ts` e importadas diretamente pelos serviços/analytics.
  - Extraído `lib/services/stake-leadership-callings-seed.ts` com `OFFICIAL_STAKE_CALLING_TEMPLATES` e `seedDefaultStakeCallings` (sem depender de `db`), consumido por `lib/storage.ts` e reexportado por `stake-leadership-callings.ts`.
- **SCC #3 resolvido:** `18` arquivos em `components/design-system/` passaram a importar `MaterialSymbol` de `./icons/MaterialSymbol` ou `../icons/MaterialSymbol` e `IconButton` de `../buttons/IconButton`.
- **Inversão `lib -> UI` zerada:** tipo `BrandName` movido para `lib/utils/platform-detector.ts` e reexportado por `components/BrandIcon.tsx`.
- **Código morto removido (`12` arquivos):** `components/auth/AuthBrandBanner.tsx`, `components/members/{MemberAttendanceIntegrationCard,MemberProfileInsightsCard,MemberQuickStatsCard}.tsx`, `components/stake/council/council-meeting-unified-sheet.tsx`, `components/stake/index.ts`, `components/ui/index.tsx`, `components/unit/sacramental-minute-editor.tsx`, `lib/analytics/member-attendance-profile.ts`, `lib/export/reports/index.ts`, `lib/services/{stake-gestao-overview,stake-sumo-profiles}.ts`, mais `emptyData()` e comentário residual em `lib/storage.ts`.

### Incremento 2 — Seam de Persistência, Migrações e Chaves Centralizadas (`709eea7`)
- Criado `lib/storage/persistence-driver.ts` (`StorageDriver`, `browserStorageDriver`, `browserSessionStorageDriver` com resolução dinâmica em runtime para compatibilidade total com os ambientes sintéticos dos testes).
- Criado `lib/storage/keys.ts` centralizando constantes (`DB_KEY`, `AUTH_USER_KEY`, `STAKE_USER_KEY`, `LAST_LOGIN_UNIT_KEY`, `SACRAMENTAL_MINUTES_KEY`, `SACRAMENTAL_DEMO_SEED_PREFIX`, `SACRAMENTAL_WELCOME_TEMPLATES_KEY`, `UNIT_NOTIFICATION_PREFS_PREFIX`, `CONFIRMED_UNITS_SESSION_KEY`, `REORG_LOCK_KEY`) e helpers seguros de leitura/gravação.
- Extraído `lib/storage/migrations.ts` (`migrateDbData`) e `lib/storage/profile-sync.ts` (`hydrateUnitProfileLeadership`, `prepareUnitProfileForSave`), reduzindo `lib/storage.ts` de `2.447` para `2.158` linhas.
- Corrigida escrita dupla em `restoreRawData()` e adicionados `db.readRawSnapshot()` / `db.syncIfExternalChanged()` compartilhados por `StakeSundayCompletionNotifier.tsx` e `UnitNotificationsRunner.tsx`.
- Centralizado o uso das chaves em `access-switching.ts`, `unidade/layout.tsx`, `sacramental-minutes.ts`, `MemberSacramentalParticipationInfo.tsx`, `unit-notification-preferences.ts`, `unit-reorganization.ts`, `gestao-client.tsx`, `unidades/{page,reorganizar,reorganizacoes}/page.tsx` e `removeGuideSectionOverrides` em `stake-sumo-guide.ts` + `guia-atuacao/editar/page.tsx`.
- **Compatibilidade explícita:** mantido o padrão em `components/auth-provider.tsx` para preservar as asserções textuais da suíte `login-improvements.test.tsx`.

### Incremento 3 — Modularização Missionária e Desduplicação `contas` + `atas` (`d68b220`)
- **`lib/services/missionary-guided-service.ts` (`4.489` → `10` linhas barrel):** dividido em DAG estritamente acíclica de `10` submódulos sob `lib/services/missionary-guided/`:
  - `types.ts`, `formatting.ts`, `recent-attendance.ts` (com `computeRecentSacramentWindow` compartilhado, eliminando a duplicação entre carregador de reunião e resumo de WhatsApp), `suggestions-and-dates.ts`, `eligibility-and-priority.ts`, `person-history.ts`, `meeting-loader.ts`, `meeting-persistence.ts`, `quality-metrics.ts` e `whatsapp-summary.ts`.
- **Contas (`contas/novo` `1.509` → `1.294` LOC; `contas/editar` `1.584` → `1.364` LOC):**
  - Extraído `lib/utils/account-form.ts` (`validateSupportDate`, `mergeUnitCallingOptions`);
  - Extraído `components/stake/management/HighCouncilAccountFields.tsx` (MD3 light-first, zero `dark:*`, mantendo integralmente os identificadores e fluxo de confirmação em `editar/page.tsx`).
- **Atas (`app/(app)/unidade/atas/*`):** adicionados `formatAtaDate` e `resolveAtaUnitDisplay` em `lib/services/sacramental-minutes.ts`, reutilizados nas `4` páginas do módulo.

---

## 3. Métricas Comparativas (`01.03` → `01.04`)

| Métrica Estrutural / Portão | Antes (`01.03`) | Depois (`01.04`) | Situação |
|---|---|---|---|
| **Ciclos de dependência (SCCs)** | `3` SCCs (`38` arquivos) | **`0` SCCs** | ✅ Zerado |
| **Inversão de camada (`lib -> UI`)** | `1` (`platform-detector.ts`) | **`0`** | ✅ Zerado |
| **Código morto comprovado (removido)** | `12` arquivos (`~2.768` LOC) + `emptyData()` | **`0` candidatos restantes** | ✅ Removido |
| **Monólito `missionary-guided-service.ts`** | `4.489` linhas (arquivo único) | **`10` linhas barrel** + `10` submódulos coesos | ✅ Modularizado |
| **`lib/storage.ts`** | `2.447` linhas | **`2.158` linhas** + `4` módulos em `lib/storage/` | ✅ Isolado |
| **`contas/novo` e `contas/editar`** | `1.509` / `1.584` linhas | **`1.294` / `1.364` linhas** + helpers/UI compartilhados | ✅ Desduplicado |
| **`npx tsc --noEmit`** | `0` erros | **`0` erros** (`exit 0`) | ✅ Aprovado |
| **`npm run lint`** | `0` erros / `10` avisos | **`0` erros / `10` avisos** (`exit 0`, `1m39s`) | ✅ Aprovado |
| **`npm run test:reference`** | `12/12` (`2` suítes) | **`12/12`** (`2` suítes, `0` alterações nos testes) | ✅ Aprovado |
| **`npm run test:logic`** | `748/748` (`120` suítes) | **`748/748`** (`120` suítes, `2m1s`, `0` testes alterados) | ✅ Aprovado |
| **`npm run build`** | `72/72` (`4m29s`) | **`72/72` + rotas dinâmicas** (`4m17s`, `exit 0`) | ✅ Aprovado |
| **`npm run test:e2e:local`** | `4/4` (`42s`) | **`4/4` cenários E2E reais** (`46s`, `0` erros/5xx) | ✅ Aprovado |

---

## 4. Preparação para a Fase `02` (Supabase) — Pontos Já Isolados e Limites Conhecidos

- **O que já ficou pronto para troca na Fase `02`:** `StorageDriver`, `keys.ts`, `migrations.ts`, `profile-sync.ts`, `LocalStorageDB` desacoplado de ciclos com serviços/utilitários de data, e serviços de domínio com leitura de presença e regras puras separadas do armazenamento no caso de Coordenação Missionária.
- **Limites preservados intencionalmente em `01.04` (para não mudar contratos síncronos antes da Fase `02`):**
  1. Os getters legados com atualização sob leitura em `lib/storage.ts` (`get data`, `getUnitProfile`, `getUnitCallings`, `getStakeLeadershipCallings`, `getMembers`/`getMember`, `getUser`) continuam síncronos e preservam o comportamento atual enquanto o repositório for `LocalStorage`; na etapa `02.05`, a interface de repositório assíncrono substituirá esse comportamento.
  2. Os repositórios paralelos fora de `DbData` (`contagem_atas_sacramentais`, `contagem_welcome_templates`, overrides de guias/mordomias) permanecem isolados por suas chaves nomeadas em `lib/storage/keys.ts` e serviços dedicados, prontos para consolidação/migração em `01.10` e `02.05`.

---

## 5. Reversão e Verificação

- **Tag de rollback pré-refatoração:** `checkpoint-01.04-pre-refactor` (commit `6470976`).
- **Para reverter integralmente esta etapa:** `git reset --hard checkpoint-01.04-pre-refactor` (ou `git checkout checkpoint-01.04-pre-refactor`).
- **Para revalidar todos os portões:**
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run test:reference`
  - `npm run test:logic`
  - `npm run build`
  - `npm run test:e2e:local`

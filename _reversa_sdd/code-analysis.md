# Análise Técnica Consolidada — Contagem+ (Fase 2: Archaeologist)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Nível:** `completo` | **Organização de specs:** `hybrid`
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## Módulo 1 — `auth-e-acesso` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/auth/permissions.ts`, `lib/services/access-switching.ts`, `lib/services/account-permissions.ts`, `lib/services/account-management.ts`, `components/auth-provider.tsx`, `app/login/page.tsx`, `app/convite/[token]/page.tsx`, `app/redefinir-senha/[token]/page.tsx`, `app/(app)/layout.tsx`.
- **Funções e fluxos principais:**
  - `AuthProvider` (`components/auth-provider.tsx:17`) hidrata `user` a partir de `localStorage.getItem('auth_user')`, valida se a conta associada em `db.getUserAccountByUsername` não está `inactive`, e quando `role === 'estaca'` dispara `ensureConferenceAdminSession(parsed)` para obter o cookie HMAC `cf_admin_session` em `/api/conference-forms/session`.
  - `Policies` (`lib/auth/permissions.ts:11-83`) define regras base para `estaca` vs `unidade` (`canManageStake`, `canExecuteUnitReorganization`, `canViewUnit`, `canManageUnit`).
  - `resolveUserAccountForSession`, `getEffectivePermissionsForUser`, `canAccessStakeModuleCard`, `canEditStakeModuleCard`, `canAccessGestaoModule`, `isMissionaryCoordinationOnlyUser`, `getHomePathForUser`, `isAllowedPathForMissionaryOnlyUser` (`lib/services/account-permissions.ts`) refinam o controle granular por cards (`conselho` / `gestao`) e escopo restrito (`missionary_coordination`).
  - `getUserAccessSwitchInfo`, `switchActiveUnit`, `switchActiveToStake` (`lib/services/access-switching.ts`) permitem que usuários da Estaca visitem unidades mantendo a sessão original em `contagem_stake_user` + `memoryStakeUser`.
- **Regras e validações:**
  - Contas com `status === 'inactive'` são removidas de `auth_user` na inicialização (`components/auth-provider.tsx:36-38`).
  - Usuários restritos a `missionary_coordination` possuem home própria (`/unidade/membros/missao`) e lista restrita de rotas permitidas (`isAllowedPathForMissionaryOnlyUser`).
- **Pontos de integração futura:** Substituir autenticação/hash local (`hashPassword` / `verifyUserPassword` em `account-management.ts`) e `auth_user` em `LocalStorage` por Supabase Auth + JWT claims/RLS.

---

## Módulo 2 — `persistencia-e-servicos` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/storage.ts`, `lib/types.ts`, `lib/demo-data.ts`, `lib/hooks/useDbSubscribe.ts`.
- **Fluxo de controle e algoritmos:**
  - `LocalStorageDB` (`lib/storage.ts:107`) mantém cache em memória (`memoryData`), listener de evento `storage` cross-tab (`invalidateCache`) e lista de assinantes (`subscribe`/`notifyListeners` consumido por `useDbSubscribe`).
  - Na leitura inicial, `seedDemoData()` popula `contagem_plus_data_v3` se vazio; rotinas de migração incremental hidratam coleções ausentes em dados legados (`lib/storage.ts:175+`).
  - **Controle de Transação + OCC (`lib/storage.ts:386-444`):** `beginTransaction()` faz deep clone de `this.data` em `transactionData`; mutações durante `inTransaction === true` ficam apenas em memória; `commitTransaction()` compara `parsed._version` do `localStorage` com `transactionData._version`, executando `rollbackTransaction()` e lançando `CONCURRENCY_CONFLICT` se houver alteração concorrente em outra aba; incrementa `_version` e grava atomicamente; em erro de quota (`QuotaExceededError`), dispara `CustomEvent('contagem_storage_error')`.
- **Lacunas observadas:** `SacramentalMeetingRecord` e várias preferências/rascunhos vivem em chaves `localStorage` independentes fora de `DbData`.

---

## Módulo 3 — `frequencia-visitantes-e-rascunhos` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/attendance-new-flow.ts`, `lib/attendance-save-flow.ts`, `lib/attendance-utils.ts`, `lib/services/attendance-filter.ts`, `lib/services/retroactive-attendance.ts`, `lib/services/groups.ts`, `components/attendance/*`, `app/(app)/unidade/frequencia/*`.
- **Algoritmos e regras de negócio:**
  - `evaluateNewFrequencyFlow(unitId, targetGroupId?, targetDate?)` (`lib/attendance-new-flow.ts:37`) decide entre navegar direto, abrir popup de "não é domingo", popup de "já existe" ou popup de seleção entre reunião principal + grupos vinculados ativos (`MeetingFrequencyOption`), exibindo aviso especial no 1º domingo do mês (`isFirstSundayOfMonth` — reunião conjunta).
  - `validateSave(...)` (`lib/attendance-save-flow.ts:65`) aplica 3 barreiras: (1) exige domingo (`isDateSunday`); (2) unicidade `unitId + sessionDate + groupId` (`duplicate`); (3) se `selectedDate < expectedSunday` e existem domingos faltantes intermediários (sem `bypassDistant`), retorna `type: 'distant'` com atalhos para o domingo anterior/atual. Domingos futuros não são oferecidos (`lib/attendance-save-flow.ts:149`).
  - `cancelNoMeetingConfirmation()` (`lib/attendance-save-flow.ts:47`) centraliza o reset de estado da justificativa "Não houve reunião".
  - `getPastSundaysInRange` (`lib/attendance-utils.ts:189`) exclui o domingo atual enquanto ainda é o dia corrente (`curStr < refStr`).
  - `retroactive-attendance.ts` gera tokens temporários (`RetroactivePermission`) vinculados a unidade + domingo alvo.
- **Visitantes e rascunhos:** `AttendanceSession` registra `visitorsCount` e `identifiedVisitorIds[]` (ligando visitantes `isFriendOfChurch` nominais); rascunhos existem em coordenação missionária (`isDraft` em `MissionaryCoordinationMeeting`), reorganização (`status: 'draft'`), conferências (`status: 'draft'` + `sessionStorage` para deltas de frequência) e guias (`contagem_plus_guide_draft_*`). 🟢 Verificado em `app/(app)/unidade/frequencia/` e `components/attendance/` que a chamada dominical não possui autosave em `localStorage`/`sessionStorage` antes do salvamento (decisão de produto em `questions.md#pergunta-1`).

---

## Módulo 4 — `atas-sacramentais` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/sacramental-minutes.ts`, `lib/data/hymns.ts`, `app/(app)/unidade/atas/*`, `lib/export/pdf/templates/sacramental-minute-pdf.tsx`.
- **Fluxo de controle e persistência:**
  - `SacramentalMinutesService` (`lib/services/sacramental-minutes.ts:15`) executa CRUD (`getAll`, `getById`, `getByDate`, `save`, `delete`) diretamente na chave `localStorage` `'contagem_atas_sacramentais'`, ordenando por `date` decrescente e disparando evento DOM `'contagem:sacramental-minutes-updated'`.
  - Suporta escopo da reunião principal (`!a.groupId`) ou grupo vinculado (`a.groupId === groupId`).
  - Gerencia templates de boas-vindas (`WelcomeMemberTemplates` em `'contagem_welcome_templates'`) por gênero, quantidade e novo membro/mudança, além de seed demo único por unidade (`contagem_atas_demo_seeded_v1_<unitId>`).
  - Usa `OFFICIAL_HYMNS` (`lib/data/hymns.ts`) e integra com `sacramental-indicators.ts` para indicadores de discursantes jovens/recém-conversos e hinos.

---

## Módulo 5 — `membros-familias-e-chamados` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/families.ts`, `lib/services/groups.ts`, `lib/services/callings.ts`, `lib/services/new-member-callings.ts`, `lib/services/unit-history.ts`, `lib/utils/member-search.ts`, `lib/utils/name-formatting.ts`, `lib/utils/phone.ts`, `components/members/*`.
- **Algoritmos e regras:**
  - `unit-history.ts`: `getMemberUnitAtDate` e `getMembersForUnitAtDate` determinam a qual unidade um membro pertencia em uma data histórica usando `member.unitHistory[]` (`startDate`..`endDate?`), garantindo que transferências (`recordMemberUnitTransfer`, `handleMemberCallingsOnTransfer`) preservem estatísticas passadas.
  - `families.ts`: `validateFamilySurname`, `sortFamilyMembers` (ordena por papel `pai` → `mae` → `filho` → `outro` + idade/nome), `groupPresentMembersByFamily` e `groupAttendanceRecordsByFamily`.
  - `groups.ts`: valida escopo de sessão em grupos vinculados (`validateGroupSessionScope`), atribuição de membros (`validateMemberGroupAssignment`), ordenação da lista de chamada (`sortMembersForCallList`) e inativação preservando histórico.
  - `callings.ts`: semeia chamados padrão da unidade (`seedDefaultCallingsForUnit`), ajusta título por gênero (`adjustCallingTitleGender`), garante grupo "Membros do SUMO" (`ensureMembrosDoSumoGroup`) e sincroniza bidirecionalmente `UnitCalling` ↔ `UnitProfile.leadership` (`syncCallingToLeadership` / `syncLeadershipToCallings`).

---

## Módulo 6 — `indicadores-e-dados` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/analytics/core.ts`, `lib/analytics/consolidated-attendance.ts`, `lib/analytics/unit-metrics/index.ts`, `lib/analytics/stake-metrics.ts`, `lib/analytics/new-member-retention.ts`, `lib/analytics/member-status.ts`, `lib/analytics/member-attendance.ts`, `lib/analytics/member-unit-attendance.ts`, `lib/analytics/attendance-quality.ts`, `lib/analytics/attendance-eligibility.ts`, `lib/analytics/attendance-comparison.ts`, `lib/analytics/callings-and-priesthood.ts`, `lib/analytics/family-attendance.ts`, `lib/analytics/insights-engine.ts`, `lib/analytics/sacramental-indicators.ts`, `lib/analytics/chart-scale.ts`, `lib/services/dashboard.ts`, `lib/services/retention.ts`.
- **Algoritmos não-triviais:**
  - `core.ts`: separa sessões `completed` de `no_meeting` / `not_recorded` (`getCompletedSessions`); calcula presença física nominal (`getPhysicalPresentCount`), fallback numérico (`getNumericOnlyPhysicalFallback`), participação total (`getTotalParticipationCount`, somando presença física + online + visitantes conforme regras da sessão), classificação (`classifyParticipation`), continuidade entre pares de domingos (`calculatePairContinuity`) e diferença manual vs nominal (`calculateManualDifference`).
  - `consolidated-attendance.ts`: consolida frequência da unidade principal + grupos vinculados numa data (`calculateConsolidatedAttendanceForDate`), resolve atribuição nominal deduplicada (`getSessionNominalAttributions`) e detecta sobreposição (`getAttendanceOverlapNotice`) especialmente no 1º domingo.
  - `member-status.ts`: deriva status (`amigo_da_igreja` / `novo_membro` / `membro`) a partir de `baptismDate` / `isFriendOfChurch` na data de referência (`calculateMemberStatusAtDate`).
  - `new-member-retention.ts`: calcula retenção por coortes (`calculateNewMemberRetention`, `getUnitNewMemberRetention`) e resume para a estaca.
  - `stake-metrics.ts` & `unit-metrics/index.ts`: agregam KPIs da unidade (`getUnitAnalytics`) e da estaca (`getStakeAnalytics`), usando `activityMeetingsWindow` configurável (padrão `12` domingos).
  - `insights-engine.ts`: gera insights analíticos automatizados para Unidade (`generateUnitInsights`) e Estaca (`generateStakeInsights`).

---

## Módulo 7 — `exportacoes-pdf-excel` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/export/reports/{unit-report,executive-report,stake-report,types}.ts`, `lib/export/pdf/{generator.tsx,components/*,templates/*}`, `lib/export/excel/{generator,stake-generator,organization-generator,conference-confirmations-generator,reorganization-checklist,preparers,styles,types}.ts`, `lib/export/{attendance-pdf,attendance-excel,attendance-report-data,sacramental-reports-data}.ts`.
- **Arquitetura em camadas (alinhada à skill `contagem-plus-exports`):**
  1. **Preparadores de dados (`lib/export/reports/` e `attendance-report-data.ts`):** agregam e formatam dados puros (`UnitReportData`, `ExecutiveReportData`, `StakeReportData`, `OrganizationReportData`) reutilizando `lib/analytics/*`.
  2. **Camada PDF (`@react-pdf/renderer` + `jspdf` auxiliar):** templates declarativos (`unit-report.tsx`, `executive-report.tsx`, `organization-report.tsx`, `stake-report.tsx`, `sacramental-indicators-pdf.tsx`, `sacramental-minute-pdf.tsx`) usando componentes compartilhados (`PdfHeader`, `PdfFooter`, `PdfTable`, `PdfMetricCard`, `PdfCohortChart`, `PdfEvolutionChart`, `PdfHorizontalBarChart`).
  3. **Camada Excel (`exceljs`):** geradores especializados com estilos centralizados (`excel/styles.ts`) para relatórios de unidade, estaca, organização, listas de frequência, confirmações de conferência e checklist de reorganização.

---

## Módulo 8 — `coordenacao-missionaria` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/missionary-guided-service.ts`, `lib/services/stake-mission-coordination.ts`, `lib/services/stake-missionary-guide.ts`, `components/stake/missionary/*`, `app/(app)/unidade/membros/missao/*`, `app/(app)/estaca/sumo/coordenacao-missionaria/*`.
- **Fluxos e regras:**
  - **Reunião guiada (`missionary-guided-service.ts`):** gerencia preparação (`getGuidedMeetingData`), salvamento (`saveGuidedMeeting`) e descarte de rascunhos (`discardGuidedMeetingDraft`). Avalia elegibilidade de pessoas (`resolvePersonEligibility`: amigos, novos membros e retornando), calcula prioridade semanal (`isPersonWeeklyPriority`), bloqueia marcos únicos concluídos (`getOneTimeMilestoneLock`), aplica patches em `MemberCovenantProgress`, gera ações (`MissionaryCoordinationAction`) e formata resumo para WhatsApp (`buildGuidedMeetingWhatsAppSummary`).
  - **Painel mensal e permissões (`stake-mission-coordination.ts`):** controla status semanal (`week1..week6`) por unidade/mês/ano, visibilidade de rascunhos (`isMissionaryDraftVisibleToUser`: rascunho privado do autor ou usuário autorizado) e permissões de edição (`getUserMissionaryPermissions`).
  - **Guia prático (`stake-missionary-guide.ts`):** fornece conteúdo padrão + customizações locais e busca com snippets (`searchMissionaryGuideWithSnippets`).

---

## Módulo 9 — `conferencias-e-formularios-publicos` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/stake-conferences.ts`, `lib/services/unit-conferences.ts`, `lib/services/conference-confirmation-forms.ts`, `lib/services/conference-confirmation-callings.ts`, `lib/services/conference-form-theme.ts`, `lib/server/conference-forms-security.ts`, `lib/server/conference-forms-store.ts`, `app/api/conference-forms/**`, `app/confirmar-presenca/[token]/*`.
- **Fluxo híbrido Client + API Next.js + Store em arquivo:**
  - **Administração (`stake-conferences.ts` & `unit-conferences.ts`):** cria conferências padrão com sessões (`createConferenceWithStandardSessions`), gerencia oradores, designações, unidades com transmissão (`StakeConferenceTransmissionUnit`), contagem de frequência (`applyStakeConferenceAttendanceDeltas`, `syncSundayConferenceAttendance`) e valida cores únicas de adesivo por unidade (`findDuplicateUnitColors`).
  - **Formulários Públicos e Segurança (`conference-forms-security.ts` + `app/api/conference-forms/*`):**
    - Autenticação admin via cookie `cf_admin_session` assinado com HMAC-SHA256 (`timingSafeEqual`, validade 12h, segredo em `CONFERENCE_FORMS_SECRET` ou `.data/.session-secret`).
    - Endpoints admin (`POST`/`DELETE` em `/api/conference-forms`, `POST /api/conference-forms/upload`) exigem `verifyAdminSessionCookie(request, { requireManage: true })`.
    - Upload valida imagem por **magic bytes** (`detectImageMimeFromBuffer`: JPEG/PNG/WebP — bloqueia SVG/scripts disfarçados) e nomes seguros (`SAFE_IMAGE_FILENAME_REGEX`).
    - Rotas públicas por `[token]` permitem buscar formulário sanitizado (`toPublicConferenceForm`), buscar membros do diretório, sugerir organização por data de nascimento (`suggestOrganizationFromBirthDate`), renderizar imagem OG (`og/route.tsx`) e submeter confirmação com **rate limiting em memória por IP** (`checkRateLimit`).

---

## Módulo 10 — `sumo-conselho-e-conselho-estaca` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/stake-council.ts`, `lib/services/stake-council-responsibilities.ts`, `lib/services/stake-assignments.ts`, `lib/services/stake-schedules.ts`, `lib/services/stake-leadership.ts`, `lib/services/stake-leadership-callings.ts`, `lib/services/stake-organizations.ts`, `lib/services/stake-sumo-profiles.ts`, `lib/services/stake-sumo-home.ts`, `lib/services/stake-sumo-guide.ts`, `lib/services/stake-stewardships-handbook.ts`, `components/stake/council/*`, `components/stake/sumo/*`.
- **Funcionalidades e regras:**
  - **Conselho da Estaca (`stake-council.ts`):** agenda regular por domingo do mês (`StakeCouncilRegularSchedule`), criação/conclusão/cancelamento de reuniões com ata institucional (`minuteTopics`, `callingsSustained`, `callingsReleased`), resolução de participantes potenciais e geração de textos de convite/anúncio (`formatAnnouncementUnits`).
  - **Escalas de Discursantes (`stake-schedules.ts`):** cálculo automático dos 4º domingos (`getFourthSundays`), escalas mensais (`draft` → `published` → `completed`/`canceled`), associação a unidades/grupos e conferências de ala.
  - **Sumo Conselho & Mordomias (`stake-sumo-profiles.ts`, `stake-council-responsibilities.ts`, `stake-stewardships-handbook.ts`):** gestão de perfis (`VA`, `RT`, `MORDOMIA`, `ORGANIZACAO`, `isAuditor`), resolução de supervisores da presidência e manual de mordomias com overrides locais.

---

## Módulo 11 — `gestao-unidades-e-contas` 🟢 CONFIRMADO

- **Arquivos principais:** `lib/services/stake-management.ts`, `lib/services/unit-reorganization.ts`, `lib/services/account-management.ts`, `lib/services/stake-gestao-overview.ts`, `lib/services/stake-home.ts`, `lib/services/stake-summary.ts`, `lib/services/stake-scope.ts`, `lib/services/stake-system-settings.ts`, `lib/services/stakes.ts`, `components/stake/management/*`, `app/(app)/estaca/gestao/*`.
- **Algoritmos críticos:**
  - **Reorganização Atômica de Unidades (`unit-reorganization.ts`):** valida integridade de famílias (`detectReorganizationFamilyIssues`) e bloqueio por contas ativas da unidade (`detectReorganizationAccountIssues`), salva/descarta rascunhos, adquire lock temporário (`contagem_plus_reorg_lock`) e executa `executeUnitReorganization` dentro de transação (`db.beginTransaction()` / `commitTransaction()`), transferindo membros/famílias com registro em `unitHistory` e snapshot auditável.
  - **Gestão de Unidades e Grupos (`stake-management.ts`):** criação/edição/inativação de unidades, graduação de grupo vinculado para ramo (`graduateGroupToBranch`), transferência de membros/famílias e sincronização de chamados do bispado.
  - **Gestão de Contas (`account-management.ts`):** geração de username único, convites por token (`UserInvite`), ativação, reset de senha (`PasswordResetToken`), desativação/reativação e reavaliação de contas após transferência de membro (`evaluateMemberAccountsOnTransfer` / `handleMemberAccountTransfer`).

---

## Módulo 12 — `notificacoes-e-pwa` 🟢 CONFIRMADO

- **Arquivos principais:** `public/manifest.json`, `public/sw.js`, `app/layout.tsx`, `lib/services/pwa-notifications.ts`, `lib/services/notification-preferences.ts`, `lib/services/unit-notification-preferences.ts`, `lib/services/unit-notifications.ts`, `lib/server/push-subscriptions-store.ts`, `app/api/notifications/push/subscribe/route.ts`, `components/stake/StakeSundayCompletionNotifier.tsx`, `components/unit/UnitNotificationsRunner.tsx`.
- **Fluxos e regras:**
  - **Service Worker (`public/sw.js`):** cache `contagem-plus-v3` com *Stale-While-Revalidate* apenas para `GET` same-origin fora de `/_next/` e `/api/`; em `development`, `app/layout.tsx:47-52` desregistra SWs ativos para evitar conflito com HMR.
  - **Web Push VAPID (`pwa-notifications.ts` + `/api/notifications/push/subscribe`):** detecta capacidades (HTTPS/localhost, iOS standalone, permissão e `NEXT_PUBLIC_VAPID_PUBLIC_KEY`). Sem chave VAPID, retorna estado explícito `'awaiting_vapid'` sem erro ao usuário. Com chave, envia inscrição para `/api/notifications/push/subscribe`, persistida em `.data/push-subscriptions.json`.
  - **Lembretes locais:** `unit-notifications.ts` avalia lembretes de frequência dominical (respeitando exceções de conferência via `getSundayConferenceException`) e aniversariantes da lista de chamada (`getTodayCallListBirthdays`); `stake-home.ts` + `StakeSundayCompletionNotifier` notificam conclusão do domingo na Estaca.

---

## Módulo 13 — `design-system-e-layout` 🟢 CONFIRMADO

- **Arquivos principais:** `styles/design-tokens.css`, `app/globals.css`, `lib/design-system/motion.ts`, `lib/hooks/useMobileKeyboardScroll.ts`, `components/design-system/*`, `components/layout/*`, `app/(app)/layout.tsx`.
- **Padrões estruturais:**
  - **Tokens MD3 + WCAG 2.2 AA (`styles/design-tokens.css`):** opera exclusivamente em modo claro (`--color-primary: #0F766E` para Unidade e `--color-management: #004F92` aplicado via `[data-theme="estaca"]` em `app/(app)/layout.tsx:29-30`), com pares semânticos `container`/`on-container` validados por teste automatizado (`design-system-contrast.test.ts`).
  - **Motion (`lib/design-system/motion.ts`):** durações (`micro: 80ms`, `fast: 150ms`, `normal: 250ms`, `slow: 400ms`), easing suave e `motionVariants` (`cardEnter`, `modalEnter`, `bottomSheetEnter`).
  - **Shell responsivo (`app/(app)/layout.tsx` + `layout-containers.md`):** `TopBar` + `BottomNav` + `<main className="w-full max-w-5xl mx-auto p-4 md:p-6 pb-28 md:pb-8 min-w-0">`, `RouteTransitionBar`, `MatrixLoader` com atraso anti-flicker (`useDelayedVisibility`, `DEFAULT_LOADING_DELAY_MS`) e ajuste de teclado mobile (`useMobileKeyboardScroll`).
  - **Biblioteca compartilhada (`components/design-system/`):** botões (`PrimaryButton`, `SecondaryButton`, `TextButton`, `IconButton`, `ContactActionButton`), chips (`StatusChip`, `FilterChip`, `CategoryChip`, `ActiveFilterTag`), cards (`Card`, `MetricCard`, `InsightCard`, `SectionCard`), gráficos (`BarList`, `CategoryBar`, `ChartContainer`, `CoverageTracker`, `Sparkline`), formulários, `AppBottomSheet`, `AppDialog`, `ConfirmDialog`, `SlidingTabs`, `EmptyState`, `ErrorState` e `Toast`.

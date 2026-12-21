# Inventário Técnico — Contagem+ (Fase 1: Scout)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Data da análise:** `2026-12-15`
- **Escala de confiança:**
  - 🟢 **CONFIRMADO** — observado diretamente no código e nos arquivos do repositório
  - 🟡 **INFERIDO** — deduzido pela estrutura/nomes, a confirmar na fase de Escavação (`Archaeologist`)
  - 🔴 **LACUNA** — pendente de confirmação funcional ou operacional

---

## 1. Visão Geral da Estrutura de Diretórios 🟢 CONFIRMADO

Contagem rápida considerando o núcleo da aplicação (`app/`, `components/`, `lib/`, `styles/`, `public/`, `scripts/` e arquivos de configuração na raiz; excluídos `node_modules/`, `.next/`, `.git/`, `.agents/`, `Contagem-plus-prompts/`, `docs/` e `scratch/`):

- **Total de arquivos no núcleo mapeado:** `708`
- **Distribuição por extensão:**
  - `.tsx`: `444`
  - `.ts`: `215`
  - `.mjs`: `25`
  - `.png`: `6`
  - `.json`: `6`
  - `.md`: `4`
  - `.css`: `2`
  - `.svg`: `2`
  - `.js`: `1` (`public/sw.js`)
  - `.ico`: `1`
  - `.gitignore`: `1`
  - `.example`: `1` (`.env.example`)
- **Linguagem principal:** TypeScript (`.tsx` + `.ts` = `659` arquivos).

### Árvore principal observada
- `app/` — Rotas Next.js App Router (páginas públicas de auth/convite/confirmação, layout `(app)`, áreas `/unidade/*`, `/estaca/*` e rotas API em `app/api/*`).
- `components/` — Componentes React organizados por domínio: `attendance/`, `auth/`, `design-system/`, `indicators/`, `layout/`, `members/`, `stake/` (`conferences`, `council`, `frequency-monitor`, `home`, `management`, `missionary`, `sumo`), `ui/`, `unit/` e raiz (`auth-provider.tsx`, `BrandIcon.tsx`, `MemberAttendanceEvolutionCard.tsx`, `MemberProfileSheet.tsx`).
- `lib/` — Camada de tipos, persistência, serviços, analytics, exportação, servidor e utilitários:
  - `lib/storage.ts`, `lib/types.ts`, `lib/demo-data.ts`, `lib/attendance-*.ts`, `lib/utils.ts`
  - `lib/auth/` (`permissions.ts`)
  - `lib/analytics/` (`18` módulos + `unit-metrics/` + `15` arquivos de teste)
  - `lib/services/` (`44` arquivos de serviço + `49` arquivos de teste)
  - `lib/server/` (`conference-forms-security.ts`, `conference-forms-store.ts`, `push-subscriptions-store.ts`)
  - `lib/export/` (`excel/`, `pdf/`, `reports/` + `12` arquivos de teste)
  - `lib/hooks/` (`useDbSubscribe.ts`, `useMobileKeyboardScroll.ts`)
  - `lib/design-system/` (`motion.ts`, `README.md`)
  - `lib/constants/`, `lib/data/`, `lib/utils/` (`10` utilitários + `9` arquivos de teste)
- `styles/` — Tokens e estilos CSS (`design-tokens.css` junto de `app/globals.css`).
- `public/` — Manifesto PWA (`manifest.json`), Service Worker (`sw.js`) e ícones (`favicon.*`, `icon-*.png`, `apple-touch-icon.png`).
- `scripts/` — `25` scripts `.mjs` auxiliares de auditoria/inspeção/favicons.

---

## 2. Pontos de Entrada (Entry Points) 🟢 CONFIRMADO

### 2.1 Aplicação Web (Next.js App Router)
- `app/layout.tsx` — Root layout HTML (`lang="pt-BR"`), registra `AuthProvider`, `Toaster`, `HorizontalDragScrollProvider`, recuperação automática de `ChunkLoadError` e registro condicional de `/sw.js` em produção.
- `app/page.tsx` — Redireciona usuários não autenticados para `/login` e autenticados via `getHomePathForUser(user)`.
- `app/(app)/layout.tsx` — Shell autenticado principal para as subárvores `app/(app)/unidade/*` e `app/(app)/estaca/*`.
- **Rotas públicas / autenticação:** `/login`, `/esqueci-senha`, `/redefinir-senha/[token]`, `/convite/[token]`, `/confirmar-presenca/[token]` (formulário público de confirmação de conferência).
- **Área Unidade (`/unidade/*`):** `dashboard`, `frequencia`, `frequencia/[id]`, `frequencia/[id]/detalhes`, `atas`, `atas/nova`, `atas/[id]`, `atas/[id]/editar`, `membros`, `membros/[id]`, `membros/[id]/historico`, `membros/chamados`, `membros/familias`, `membros/missao`, `membros/missao/reuniao`, `membros/missao/reuniao/[id]`, `dados`, `perfil`, `perfil/editar`, `notificacoes`.
- **Área Estaca (`/estaca/*`):** `inicio`, `inicio/unidades/[id]`, `inicio/unidades/[id]/perfil`, `dashboard`, `dados`, `unidades`, `notificacoes`, `conta`, `design-system`, `conselho/*` (`bases`, `conferencias`, `conferencias-unidades`, `guia`, `historico-unidades`, `membros`), `gestao/*` (`base-dados`, `contas/*`, `frequencia-retroativa`, `unidades/*`), `sumo/*` (`conferencias/*`, `conferencias-unidades/*`, `coordenacao-missionaria/*`, `escalas/*`, `guia-atuacao/*`, `indicadores-responsabilidades`, `lideranca`, `mapa-responsabilidades`, `mordomias/*`, `responsabilidades/[id]`, `reunioes/*`).

### 2.2 Rotas de API (`app/api/`)
- `app/api/conference-forms/route.ts`
- `app/api/conference-forms/session/route.ts`
- `app/api/conference-forms/upload/route.ts`
- `app/api/conference-forms/image/[filename]/route.ts`
- `app/api/conference-forms/[token]/route.ts`
- `app/api/conference-forms/[token]/members/route.ts`
- `app/api/conference-forms/[token]/og/route.tsx`
- `app/api/conference-forms/[token]/suggest-organization/route.ts`
- `app/api/notifications/push/subscribe/route.ts`

### 2.3 PWA
- `public/manifest.json` (`start_url: "/"`, `display: "standalone"`, `orientation: "portrait"`)
- `public/sw.js` (`CACHE_NAME = 'contagem-plus-v3'`, estratégia *Stale-While-Revalidate* ignorando `/_next/` e `/api/`, além de listeners `push` e click de notificação).

---

## 3. Persistência e Armazenamento 🟢 CONFIRMADO / 🟡 INFERIDO

- **Banco principal no navegador (`LocalStorage`) — 🟢 CONFIRMADO:**
  - `lib/storage.ts` implementa `LocalStorageDB` (`export const db`) persistindo a chave `contagem_plus_data_v3`, com cache em memória, suporte transacional (`transactionData`) e sincronização via evento `storage`.
  - Interface `DbData` declara coleções tipadas: `users`, `stakes`, `units`, `groups`, `members`, `sessions`, `records`, `unitProfiles`, `stakeOrganizations`, `stakeCallings`, `stakeAssignments`, `stakeCouncilMeetings`, `stakeCouncilSchedules`, `stakeSpeakingPrograms`, `stakeSpeakingAssignments`, `stakeConferences`, `stakeConferenceSessions`, `stakeConferenceSessionSpeakers`, `conferenceAssignments`, `conferenceAttendances`, `stakeConferenceTransmissions`, `stakeConferenceContents`, `stakeMissionCoordinations`, `stakeSumoProfiles`, `missionaryCoordinationMeetings`, `missionaryCoordinationStatuses`, `missionaryActions`, `unitCallings`, `stakeLeadershipCallings`, `retroactivePermissions`, `userAccounts`, `userInvites`, `passwordResetTokens`, `families`, `unitReorganizations`, `unitConferences`, `stakeIndicatorSettings`, `conferenceConfirmationForms`, `conferenceConfirmationResponses`.
  - Chaves auxiliares de sessão observadas em `lib/services/access-switching.ts`: `contagem_stake_user` e `auth_user`.
- **Persistência em arquivo no servidor (`Next.js API`) — 🟢 CONFIRMADO:**
  - `lib/server/conference-forms-store.ts` persiste formulários públicos e uploads em `.data/conference-forms.json` e `.data/uploads/` (com escrita atômica via arquivo `.tmp` + `rename`).
  - `lib/server/push-subscriptions-store.ts` persiste inscrições Web Push em `.data/push-subscriptions.json`.
- **Banco relacional (Supabase/Postgres) — 🔴 LACUNA:**
  - Não há cliente `@supabase/supabase-js`, schema SQL ou migrations no código atual; comentários em `lib/types.ts` e `lib/auth/permissions.ts` indicam preparação estrutural para futura migração para Supabase.
- **Rascunhos e visitantes — 🟢 CONFIRMADO:**
  - Visitantes são registrados em `AttendanceSession` (`visitorsCount` e `identifiedVisitorIds[]` em `lib/types.ts`). Rascunhos formais existem em coordenação missionária (`isDraft`), reorganização (`status: 'draft'`), conferências (`status: 'draft'` + `sessionStorage`) e guias (`contagem_plus_guide_draft_*`); na chamada dominical não há autosave dedicado antes do clique em salvar (lacuna em `questions.md#pergunta-1`).

---

## 4. Cobertura de Testes Identificada 🟢 CONFIRMADO

- **Scripts configurados (`package.json`):** `test:logic` executa `node --import tsx --test` sobre:
  - `lib/analytics/__tests__/*.test.ts` (`15` arquivos)
  - `lib/services/__tests__/*.test.ts` e `*.test.tsx` (`49` arquivos)
  - `lib/export/__tests__/*.test.ts` (`12` arquivos)
  - `lib/utils/__tests__/*.test.ts` (`9` arquivos)
- **Total de arquivos `*.test.*` no repositório:** `85` arquivos.
- **Observação:** `vitest` (`^5.0.3`) consta em `devDependencies` em `package.json`, com `0` imports ou arquivos de teste usando `vitest` no repositório (suíte executa exclusivamente via `node --import tsx --test`) — 🟢 CONFIRMADO.

---

## 5. Módulos Identificados para Escavação (`Archaeologist`)

1. `auth-e-acesso` — Login, recuperação/redefinição de senha, convites, alternância de contexto Unidade/Estaca e permissões (`lib/auth/permissions.ts`, `lib/services/access-switching.ts`, `lib/services/account-permissions.ts`, `components/auth-provider.tsx`).
2. `persistencia-e-servicos` — Camada `LocalStorageDB`, versionamento/migração de `DbData`, `seedDemoData`, transações e hooks reativos (`lib/storage.ts`, `lib/types.ts`, `lib/demo-data.ts`, `lib/hooks/useDbSubscribe.ts`).
3. `frequencia-visitantes-e-rascunhos` — Lançamento de frequência, sessões, presença de visitantes, rascunhos, filtros, frequência consolidada e frequência retroativa (`lib/attendance-*.ts`, `lib/services/attendance-filter.ts`, `lib/services/retroactive-attendance.ts`, `components/attendance/`).
4. `atas-sacramentais` — Atas sacramentais, hinos, discursantes/programas e exportações relacionadas (`lib/services/sacramental-minutes.ts`, `lib/data/hymns.ts`, `app/(app)/unidade/atas/*`).
5. `membros-familias-e-chamados` — Cadastro de membros, grupos/organizações vinculadas, famílias, chamados, novos membros e histórico na unidade (`lib/services/families.ts`, `lib/services/groups.ts`, `lib/services/callings.ts`, `lib/services/new-member-callings.ts`, `lib/services/unit-history.ts`, `components/members/`).
6. `indicadores-e-dados` — Cálculos analíticos de indicadores de unidade e estaca, retenção, qualidade de frequência, filtros e painéis de dados (`lib/analytics/*`, `lib/services/dashboard.ts`, `lib/services/retention.ts`, `components/indicators/`).
7. `exportacoes-pdf-excel` — Geração de relatórios PDF (`@react-pdf/renderer`, `jspdf`) e planilhas Excel (`exceljs`) para unidade, estaca, atas e conferências (`lib/export/*`).
8. `coordenacao-missionaria` — Reuniões guiadas, guia de atuação missionária, ações mensais e acompanhamento na unidade e estaca (`lib/services/missionary-guided-service.ts`, `lib/services/stake-mission-coordination.ts`, `lib/services/stake-missionary-guide.ts`, `components/stake/missionary/`).
9. `conferencias-e-formularios-publicos` — Conferências de estaca/unidade, formulários públicos por token, upload/serviço de imagens e store server-side em `.data/` (`lib/services/stake-conferences.ts`, `lib/services/unit-conferences.ts`, `lib/services/conference-confirmation-*.ts`, `lib/server/conference-forms-*.ts`, `app/api/conference-forms/*`, `app/confirmar-presenca/[token]`).
10. `sumo-conselho-e-conselho-estaca` — Conselho da estaca, responsabilidades, escalas, liderança, mordomias, reuniões e área do Sumo Conselho (`lib/services/stake-council*.ts`, `lib/services/stake-assignments.ts`, `lib/services/stake-schedules.ts`, `lib/services/stake-sumo-*.ts`, `components/stake/council/`, `components/stake/sumo/`).
11. `gestao-unidades-e-contas` — Administração da estaca, gestão de contas, base de dados, perfis de unidade e reorganizações (`lib/services/account-management.ts`, `lib/services/stake-management.ts`, `lib/services/unit-reorganization.ts`, `lib/services/stake-system-settings.ts`, `components/stake/management/`).
12. `notificacoes-e-pwa` — Preferências de notificação, Service Worker, manifesto PWA e endpoint Web Push VAPID (`public/sw.js`, `public/manifest.json`, `lib/services/pwa-notifications.ts`, `lib/services/unit-notifications.ts`, `lib/server/push-subscriptions-store.ts`, `app/api/notifications/push/subscribe/route.ts`).
13. `design-system-e-layout` — Tokens MD3, componentes reutilizáveis (`StatusChip`, `AppBottomSheet`, etc.), movimento/transições e containers padrão (`styles/design-tokens.css`, `lib/design-system/*`, `components/design-system/*`, `components/layout/*`).

# Etapa `03.07` — PWA, Design e Validação Mobile após Integração

**Data:** 2026-12-22  
**Branch:** `feat/03.07-pwa-mobile-validation`  
**Custo de infraestrutura:** `$0` permanente (Supabase Free, Vercel Hobby, GitHub Free)  
**Ambiente:** Local sintético + Vercel Preview (`preview/02.08-staging`). Produção e dados reais **não** utilizados.

---

## 1. Critique Visual (`better-interface`, `better-accessibility`, `critique-screen`, `unslop`)

### Direção de craft do produto (Material Design 3 Light — WCAG 2.2 AA)
- **Produto:** Ferramenta administrativa de frequência, atas e acompanhamento de unidades/estaca com foco em leitura rápida no celular durante reuniões.
- **Caráter:** calmo, claro, objetivo e acolhedor.
- **Superfícies:** modo claro (`color-scheme: light`), tokens semânticos em `styles/design-tokens.css` (`primary`, `info-container`, `success-container`, `warning-container`, `error-container`, `neutral-container`), sem modo escuro acidental, sem gradientes decorativos, sem emojis em UI, sem rastreadores.
- **Ícones & Tipografia:** `Material Symbols Outlined` em recipientes circulares (`rounded-full`) + `Roboto` carregada via `next/font/google` com hierarquia clara.

### Prioridades P1 / P2 / P3 encontradas e tratadas
| Prioridade | Dimensão | Achado | Correção aplicada |
| :--- | :--- | :--- | :--- |
| **P1** | Segurança / Sessão / SW | `public/sw.js` não incluía `/auth/` em `FORBIDDEN_CACHE_PREFIXES` (rota `/auth/callback` criada na integração remota). | Adicionado `'/auth/'` a `FORBIDDEN_CACHE_PREFIXES`, impedindo qualquer interceptação ou cache de callbacks PKCE/`token_hash`. |
| **P1** | Push / Autenticação | `pushsubscriptionchange` em `public/sw.js` enviava `scope: 'unidade'` e `userId: 'sw-refresh'` fixos, provocando `403` na API endurecida em `03.02`. | Removidos `scope` e `userId` fixos, adicionado `credentials: 'same-origin'`; `POST /api/notifications/push/subscribe` passa a derivar `scope = resolved.session.role` somente quando `scope` for omitido (`undefined`), mantendo `400`/`403` para valores inválidos ou forjados. |
| **P1** | Privacidade / Push | Lembrete nativo diário de aniversariantes enviava nomes completos e idades para a barra do sistema / tela de bloqueio. | `UnitNotificationsRunner.tsx` passa `nativeBody` genérico (apenas quantidade: *"Há N aniversariante(s) na lista de chamada hoje. Abra o Contagem+ para visualizar."*), preservando a lista detalhada apenas no toast interno autenticado. |
| **P1** | Push / SW Payload | `push` em `public/sw.js` não restringia `icon`/`badge` a caminhos relativos nem truncava textos com caracteres de controle. | Adicionados `sanitizeNotificationAssetPath` (apenas origem local `/...`) e `sanitizeNotificationText` (`title` <= 120, `body` <= 240, remoção de controles). |
| **P2** | Sincronização / Erro | `OfflineSyncEngine.flush()` não reprocessava itens `status: 'failed'` no botão manual e `PwaLifecycleBar.tsx` não somava `failedCount` nem exibia aviso de erro explícito. | Adicionada opção `includeFailed?: boolean` (default `false`); `PwaLifecycleBar` agora soma `failedCount`, passa `includeFailed: true`, exibe banner MD3 `bg-error-container` (`role="alert"`) e mensagens claras para erro, conflito, sessão expirada e retry. |
| **P2** | Push / UX Mobile | Telas `/unidade/notificacoes` e `/estaca/notificacoes` não exibiam botão explícito de cancelamento de push nem desabilitavam o botão de permissão quando iOS exigia instalação standalone. | Adicionado `getActivePushSubscriptionStatus()`, botão **"Cancelar push neste dispositivo"** (`min-h-[44px]`), await com feedback em todos os toggles/reset, e bloqueio orientativo no iOS não-standalone (permissão `Notification.requestPermission` mantida 100% por gesto do usuário). |
| **P2** | Logout / Sessão | `AuthProvider` disparava `ensureConferenceAdminSession` a cada navegação de rota da Estaca (causando `429` em troca rápida de telas), não tratava `/auth` como rota pública e não removia push antes do logout remoto. | Adicionado `'/auth'` a `PUBLIC_ROUTE_PREFIXES`, deduplicação `conferenceSessionSyncedRef` por `user.id`, e limpeza best-effort `syncPushSubscription(..., enabled: false)` antes de `/api/auth/logout` (mantendo `CLEAR_SHELL_CACHE` e preservação do outbox pendente). |
| **P2** | Acessibilidade / Toque | Botão `"Ver todos"` em `app/(app)/unidade/dashboard/client.tsx` renderizava com altura `24px` (`88×24px`), abaixo do mínimo de `44px`. | Adicionado `min-h-[44px]`. |
| **P2** | Serverless / Free-Tier | `lib/server/push-subscriptions-store.ts` usava armazenamento local em arquivo / `os.tmpdir()` (efêmero em serverless). | Migrado para persistência real em `public.push_subscriptions` (`FORCE RLS`, já existente na migration `0203`) via `createSupabaseServerClient()` nos helpers `*Persistent` em `lib/server/push-subscriptions-store.ts` e na rota `app/api/notifications/push/subscribe/route.ts` (conflito de endpoint cross-user → `409`), mantendo fallback local para dev/testes e `EROFS`/`EACCES`. |
| **P3** | Metadados / Privacidade | Ausência de bloqueio explícito de indexação por buscadores. | Adicionado `<meta name="robots" content="noindex, nofollow" />` em `app/layout.tsx` e criado `public/robots.txt` (`User-agent: *` / `Disallow: /`). Zero SEO comercial e zero rastreadores. |
| **P3** | Dependência | Novo alerta alto transitivo em `es-toolkit <1.53.1` (`GHSA-mc5p-3gj7-h877`) via `recharts@3.10.1`. | Executado `npm audit fix` (atualizado apenas `es-toolkit 1.52.0 → 1.54.0`); `npm audit --omit=dev --audit-level=high`: **0 vulnerabilidades**. |

### Avaliação geral
- **Ponto mais forte:** Coerência visual MD3 em modo claro, zero overflow horizontal em todos os 28 cenários mobile (`320px–430px`) e isolamento seguro do Service Worker (`contagem-plus-static-v4`, `CLEAR_SHELL_CACHE`, fallback `/offline.html`).
- **Ponto anteriormente mais fraco (agora corrigido):** Integração entre ciclo de vida de sessão/push/offline após adoção do backend remoto (`/auth/`, `pushsubscriptionchange`, `failedCount` na UI e privacidade de push na tela de bloqueio).

---

## 2. Validação Mobile Automatizada (Emulação Chromium/Edge CDP)

Executada com `node scripts/audit-pwa-mobile-03.07.mjs` sobre build de produção (`next build` + `next start` local em `127.0.0.1:3199`), **dados 100% sintéticos**.

### Viewports e User-Agents testados (4 × 7 = 28 combinações)
- `320×568` (`2x`, iOS Safari 17.4 — iPhone SE)
- `360×800` (`2x`, Android 14 Chrome — Pixel 7a)
- `390×844` (`3x`, iOS Safari 17.5 — iPhone moderno)
- `430×932` (`3x`, Android 14 Chrome — SM-S928B)

### Rotas auditadas
`/login`, `/esqueci-senha`, `/offline.html`, `/unidade/dashboard`, `/unidade/notificacoes`, `/estaca/inicio`, `/estaca/notificacoes`.

### Resultados medidos
| Métrica | Resultado |
| :--- | :--- |
| Combinações viewport × rota | **28/28** |
| Rotas com overflow horizontal (`overflowX > 1px`) | **0** |
| `lang="pt-BR"`, `<title>`, `<main>`, zoom liberado (`viewport`), `theme-color="#0F766E"` | **28/28 conformes** |
| `meta[name="robots"]` (`noindex, nofollow`) e `link[rel="manifest"]` (rotas do app) | **24/24 conformes** |
| Erros de console (`console.error`) | **0** (era 2 antes da deduplicação de `ensureConferenceAdminSession`) |
| Exceções de runtime (`pageerror`) | **0** |
| Requisições a rastreadores externos | **0** |
| Alvos de toque `< 44px` no código do app | **0** (`"Ver todos"` corrigido para `min-h-[44px]`; flags `--disable-extensions` e `--disable-features=msEdgeSidebarV2,EdgeShoppingAssistant,msEdgeAdBlocker` eliminam o overlay externo do Edge — `touchTargetWarnings: []`) |

---

## 3. PWA, Service Worker, Offline e Metadados (Critérios Lighthouse-equivalentes)

| Verificação | Status | Evidência |
| :--- | :--- | :--- |
| `GET /manifest.json` | PASS | `200`, `lang: "pt-BR"`, `display: "standalone"`, `theme_color: "#0F766E"`, `>= 4` ícones PNG/maskable válidos |
| `GET /sw.js` | PASS | `200`, `Cache-Control: no-cache, no-store, must-revalidate`, `Service-Worker-Allowed: /` |
| `GET /robots.txt` | PASS | `200`, `User-agent: *` / `Disallow: /` |
| Registro e atualização do SW | PASS | `updateViaCache: "none"`, `activeState: "activated"`, `hasControllerAfterReload: true`, sem `skipWaiting` forçado |
| Precache estático | PASS | `contagem-plus-static-v4` com **10** ativos essenciais |
| Limpeza no logout (`CLEAR_SHELL_CACHE`) | PASS | `MessageChannel` retornou `{ ok: true }` |
| Fallback offline real | PASS | Com servidor HTTP encerrado, rota não cacheada serviu `public/offline.html` (`"Sem conexão — Contagem+"` / `"Sem conexão com a internet"`) |
| Bloqueio de SEO comercial / rastreadores | PASS | Sem `sitemap.ts`/`sitemap.xml`, sem `gtag`, `googletagmanager`, `fbevents`, `hotjar`, `clarity`, `plausible`, `@vercel/analytics`, `@vercel/speed-insights`, `application/ld+json` |

---

## 4. Limite Explícito: Emulação vs. Aparelhos Físicos

> **Importante:** Nenhum teste em dispositivo físico Android ou iOS foi inventado ou declarado como concluído.

| Cenário | Status | Observação |
| :--- | :--- | :--- |
| Layout responsivo `320/360/390/430px`, overflow, foco, metadados, SW, offline, `CLEAR_SHELL_CACHE` | **Validado (automação Chromium/Edge CDP)** | Reproduzível via `node scripts/audit-pwa-mobile-03.07.mjs`. |
| Instalação real "Adicionar à Tela de Início" no **iOS Safari** + Web Push real com chaves VAPID | **Pendente (manual em aparelho físico iOS)** | Código preparado (`requiresPwaInstallForPush`, guia passo a passo, botão desabilitado fora do modo standalone). Roteiro em [guia-validacao-fisica-android-ios-03.07.md](./guia-validacao-fisica-android-ios-03.07.md). |
| Instalação real PWA no **Android Chrome** + Web Push real em segundo plano / `pushsubscriptionchange` | **Pendente (manual em aparelho físico Android)** | Fluxo corrigido e testado via suíte automatizada + utilitário local `scripts/generate-vapid-keys.mjs` (zero dependências). |
| Reativação do Supabase Staging | **Nota operacional** | `contagem-plus-staging` (`ernnndqpnhwprorqiprs`) estava `INACTIVE` em 2026-12-27 (pausa automática de 7 dias do Supabase Free). Restaurar no painel Supabase antes de testes integrados no Preview / `03.08`. |
| Teclado virtual físico, gestos de voltar do SO e Safe Area / Dynamic Island reais | **Pendente (manual em aparelhos físicos)** | CSS usa `dvh`, `env(safe-area-inset-top)` e `interactive-widget=resizes-visual`. |

# Auditoria PWA local e experiência offline — Etapa 01.11

Data: 21/12/2026  
Escopo: `public/manifest.json`, ícones, `public/offline.html`, `public/sw.js`, `next.config.ts`, `app/layout.tsx`, `app/(app)/layout.tsx`, `components/layout/PwaLifecycleBar.tsx`, `components/auth-provider.tsx`, `lib/storage/attendance-draft.ts`, `app/(app)/unidade/frequencia/[id]/page.tsx` e `components/attendance/AttendanceDialogs.tsx`.  
Restrição respeitada: nenhuma notificação push nova, nenhuma sincronização remota e nenhum recurso fora da arquitetura local-first (`LocalStorage`). Os handlers `push`, `notificationclick` e `pushsubscriptionchange` pré-existentes em `public/sw.js` foram preservados sem alterações.

---

## 1. Diagnóstico e correções (antes × depois)

| Área | Antes | Depois |
| --- | --- | --- |
| **Manifest (`public/manifest.json`)** | Sem `lang`/`dir`; `theme_color: "#001b35"` e `background_color: "#faf9fd"` divergentes do sistema MD3; `orientation: "portrait"` travava paisagem em tablets/celulares | `lang: "pt-BR"`, `dir: "ltr"`, `theme_color: "#0F766E"`, `background_color: "#F8FAFC"` (tokens MD3 light), `orientation: "any"` |
| **Meta `theme-color` (`app/layout.tsx`)** | Ausente | `<meta name="theme-color" content="#0F766E" />` |
| **Ícones (`public/`)** | Presentes em disco, mas `sw.js` fazia precache apenas de `icon-192.png`, `icon-maskable-192.png` e `favicon.ico` | Dimensões verificadas via cabeçalho PNG (IHDR): `apple-touch-icon.png` (`180×180`), `icon-32.png` (`32×32`), `icon-192.png` (`192×192`), `icon-512.png` (`512×512`), `icon-maskable-192.png` (`192×192`), `icon-maskable-512.png` (`512×512`). Todos os ícones do app agora entram no precache estático `v4` |
| **Headers HTTP (`next.config.ts`)** | Sem `headers()` explícito para `/sw.js` e `/manifest.json` | `/sw.js` servido com `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate`, `Service-Worker-Allowed: /` e `X-Content-Type-Options: nosniff`; `/manifest.json` com `application/manifest+json; charset=utf-8` e `max-age=0, must-revalidate`; global com `X-Content-Type-Options: nosniff` e `Referrer-Policy: strict-origin-when-cross-origin` |
| **Estratégia de cache (`public/sw.js`)** | Cache único `contagem-plus-v3` com *Stale-While-Revalidate* para **toda** rota GET mesma origem (incluindo `/confirmar-presenca/*`, `/convite/*`, `/redefinir-senha/*`) e ignorando `/_next/static/*` (o app falhava ao recarregar offline) | Caches separados `contagem-plus-static-v4` e `contagem-plus-shell-v4`. **Cache-First** para assets imutáveis (`/_next/static/*`, ícones, `manifest.json`, `offline.html`). **Network-First** para navegações HTML com allowlist explícita de app shells `"use client"` (`isSafeAppShellPath`: `/`, `/login`, `/esqueci-senha`, `/unidade`, `/estaca`, `/unidade/*`, `/estaca/*`) e chave canônica sem query string. **Bloqueio absoluto** (`isForbiddenCachePath`) para `/api/*`, `/confirmar-presenca/*`, `/convite/*`, `/redefinir-senha/*` e `/sw.js`, além de rejeição de query params sensíveis (`hasSensitiveQueryParam`: `token`, `secret`, `key`, `auth`, `password`, `code`, `invite`) e validação `Cache-Control` (`no-store`/`private`) para assets estáticos |
| **Descoberta do teste real (rotas dinâmicas Next.js)** | O Next.js emite `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` no SSR de `/unidade/frequencia/[id]` mesmo sendo apenas um shell `"use client"` sem dados pessoais | Adicionada `isSafeAppShellPath` em `handleNavigationRequest`, permitindo cachear o shell HTML genérico (sem query string e sem dados pessoais) de `/unidade/*` e `/estaca/*` para que a recarga offline real funcione; `/api/*` e rotas de token continuam 100% proibidas |
| **Fallback offline (`public/offline.html`)** | Texto puro `503 Offline e recurso não em cache` | Página HTML autocontida (`pt-BR`, MD3 light, zero dependências externas, ícone circular, nota clara sobre armazenamento local, botões `>= 44px` **"Tentar novamente"** e **"Voltar ao início"**) |
| **Atualização de versão e reinstalação** | `self.skipWaiting()` incondicional no `install` (risco de misturar bundles ou interromper digitação); registro sem `updateViaCache: 'none'` e sem aviso ao usuário | `updateViaCache: 'none'` no registro em `app/layout.tsx`; sem `skipWaiting()` no `install`; evento `contagem:sw-update-available` exibido via `PwaLifecycleBar` (banner `role="status"` com botão `>= 44px` **"Atualizar versão"** que envia `SKIP_WAITING` apenas quando o usuário decide); suporte a `CLEAR_CACHES` e `CLEAR_SHELL_CACHE` (disparado de forma *best-effort* no `logout()`) |
| **Indicador offline** | Inexistente | `PwaLifecycleBar` exibe banner discreto `role="status" aria-live="polite"` apenas quando `navigator.onLine === false` (retorna `null` online sem atualização pendente, zero impacto de CLS) |
| **Preservação de rascunho de frequência** | Alterações não salvas em `/unidade/frequencia/[id]` eram perdidas em recarga ou queda de conexão | Módulo `lib/storage/attendance-draft.ts` (`contagem_plus_attendance_draft_v1:*`, TTL 24h, remoção automática de expirados/corrompidos) integrado com auto-save (debounce 200ms), flush síncrono em `pagehide`/`beforeunload`, restauração automática com toast e limpeza imediata ao salvar ou descartar explicitamente |

---

## 2. Evidências de testes e métricas

Os testes abaixo foram executados exclusivamente com **dados 100% sintéticos**.

- **`tests/reference/pwa-offline-01.11.test.ts`** (5 casos em `test:reference`):
  - Manifest válido, cores MD3 light, `orientation: "any"` e dimensões PNG exatas em disco.
  - `public/offline.html` autocontido, `pt-BR`, ações `>= 44px` e zero links externos.
  - Contrato de `public/sw.js` (`v4`, denylist, allowlist de app shell, `hasSensitiveQueryParam`, sem `skipWaiting()` no `install`, mensagens `SKIP_WAITING`/`CLEAR_CACHES`/`CLEAR_SHELL_CACHE`, handlers de push preservados).
  - `next.config.ts` (`no-cache, no-store, must-revalidate`, `nosniff`, `Service-Worker-Allowed`) e `app/layout.tsx` (`theme-color`, `updateViaCache: 'none'`).
  - Ciclo completo de `attendance-draft.ts` (save, load, expiração TTL 24h, JSON corrompido, schema inválido, purge e limpeza).
- **`tests/reference/browser-pwa-offline-01.11.mjs`** (Chromium/Edge headless via CDP em `next start` na porta `3194`, **com `offline: true` aplicado tanto na página quanto na thread do Service Worker**):
  - **Cenário 1A OK:** `/manifest.json` 200, todos os ícones 200, `/sw.js` com `Cache-Control: no-cache, no-store, must-revalidate`.
  - **Cenário 1B OK:** Service Worker `v4` registrado, ativo e controlando `/login`.
  - **Cenário 2 OK:** navegação autenticada (`/unidade/dashboard`, `/unidade/frequencia`, `/unidade/frequencia/nova`), chamada a `/api/conference-forms/session` e visita a `/confirmar-presenca/token-ficticio-0111` — **59 entradas seguras em cache** (`/_next/static/*`, ícones, shells canônicos e `/offline.html`), **zero** ocorrências de `/api/`, `/confirmar-presenca/`, `/convite/`, `/redefinir-senha/` ou query strings (`?`).
  - **Cenário 3 OK:** marcação de membro sintético sem salvar → rascunho gravado em `localStorage` → ativação de modo offline real (página + thread SW) → banner `Modo offline ativo` visível → `Page.reload()` offline de `/unidade/frequencia/nova?isMain=true&date=...` → restauração automática do rascunho → salvamento offline concluído (**1 sessão, 2 registros**) com limpeza imediata da chave de rascunho.
  - **Cenário 4 OK:** rota nunca visitada (`/unidade/rota-inexistente-offline-0111`) aberta offline real caiu corretamente em `/offline.html` com botão **"Tentar novamente"**.
  - **Cenário 5 OK:** criação de cache legado `contagem-plus-v3`, envio de `CLEAR_CACHES`, `unregister()` + reload (simulando reinstalação/atualização) → cache legado removido, cache estático `v4` recriado e `contagem_plus_data_v3` preservado integralmente.

> **Observação honesta de cobertura:** os testes de navegador foram executados em **Edge/Chromium headless via CDP em Windows**. Não houve execução em aparelhos físicos reais Android ou iOS nesta etapa.

---

## 3. Diferenças entre Android (Chrome/Edge) e iOS (Safari/WebKit)

| Aspecto | Android (Chrome / Edge) | iOS (Safari / WebKit) |
| --- | --- | --- |
| **Instalação** | Prompt automático / `beforeinstallprompt` disponível em HTTPS + manifest válido | Não suporta `beforeinstallprompt`; usuário deve usar **Compartilhar → Adicionar à Tela de Início** |
| **Ícones** | Usa `icon-192.png`, `icon-512.png`, `icon-maskable-192.png` e `icon-maskable-512.png` | Usa `apple-touch-icon.png` (`180×180`) definido em `<link rel="apple-touch-icon">` |
| **Cor da barra do sistema** | Respeita `<meta name="theme-color" content="#0F766E">` e `manifest.theme_color` | Usa `apple-mobile-web-app-status-bar-style` (`default`) e `theme-color` em versões recentes |
| **Orientação** | `"orientation": "any"` permite retrato e paisagem | Respeita rotação do aparelho (iPhone/iPad) |
| **Modo `standalone`** | Abre em janela própria sem barra do navegador | Abre sem barra do Safari quando adicionado à Tela de Início (`apple-mobile-web-app-capable`) |
| **Atualização de Service Worker** | Busca `/sw.js` em navegações/aberturas (`updateViaCache: 'none'`); banner **"Atualizar versão"** permite aplicar sem perda | Atualiza ao reabrir o app em primeiro plano ou recarregar; apps suspensos podem manter versão antiga até próxima reabertura |
| **Notificações Web Push** | Suportado com HTTPS e permissão | Exige iOS **16.4+** e app instalado na Tela de Início (expansão reservada para Fase 02/nuvem) |

---

## 4. Limitações reais de persistência do navegador (arquitetura local-first)

Como o Contagem+ nesta fase armazena os dados em **`LocalStorage` no navegador do próprio dispositivo** (sem banco em nuvem), existem limitações reais dos navegadores que não podem ser eliminadas apenas via PWA:

1. **Cota de armazenamento (~5 MB por origem):** navegadores impõem tipicamente cerca de 5 MB (em UTF-16, pode equivaler a menos de ~2,5–5 MB dependendo do motor) para `localStorage`. Bases muito grandes (como centenas de membros × anos de chamadas) podem atingir `QuotaExceededError`. O app já exibe alerta em erro de quota (`01.10`) e limita rascunhos temporários com TTL de 24h.
2. **ITP (Intelligent Tracking Prevention) no iOS Safari:** dados gravados por scripts (`localStorage`) em abas abertas diretamente no Safari **podem ser apagados após ~7 dias sem interação** do usuário com o site. A instalação na Tela de Início melhora a retenção, mas não substitui backup externo.
3. **Eviction sob pressão de armazenamento:** Android/Chrome e iOS podem limpar caches (`Cache Storage`) — e em cenários extremos de falta de espaço, dados do site — se o armazenamento não estiver protegido ou se o usuário acionar limpeza automática do sistema.
4. **Limpeza de dados do navegador / desinstalação no iOS:** limpar "dados do site/cookies" ou remover o atalho PWA no iOS apaga **permanentemente** o `LocalStorage` daquele dispositivo.
5. **Modo anônimo / privado:** janelas anônimas descartam o `LocalStorage` e o `Cache Storage` ao fechar a sessão.
6. **Sem sincronização entre dispositivos ou abas remotas:** registros feitos em um celular não aparecem em outro celular ou computador. A sincronização multi-dispositivo e persistência definitiva ficam reservadas para a **Fase 02 (Supabase)**.
7. **Dependência obrigatória de backup manual:** até a migração para nuvem, a proteção contra perda é o backup manual exportado em `/estaca/gestao/base-dados` (conforme [guia-backup-e-restauracao-local.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/docs/guia-backup-e-restauracao-local.md)).

---

## 5. Riscos e pendências

- Sem validação em aparelhos físicos Android/iOS (revalidar em `03.07` após deploy HTTPS em Preview/produção).
- Rotas que exigem servidor (como envio/consulta de formulários públicos de conferência em `/api/conference-forms/*` e geração de convites/redefinição de senha) permanecem indisponíveis offline por design até a arquitetura de nuvem.
- Rascunhos automáticos (`attendance-draft.ts`) cobrem a tela principal de lançamento de frequência (`/unidade/frequencia/[id]`); demais formulários longos (ex.: atas) já dependem de salvamento local direto e ficam fora do escopo desta etapa mínima.

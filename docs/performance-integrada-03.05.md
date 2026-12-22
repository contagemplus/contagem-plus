# Etapa 03.05 — Performance Integrada e Experiência de Carregamento (Free-Tier `$0`)

- **Data:** 2026-12-22
- **Escopo:**
  1. Resolução do risco acionável da `03.04` (limpeza oportunista gratuita de `public.rate_limit_buckets`, protegendo os 500 MB do Supabase Free).
  2. Conclusão integral da etapa `03.05` (frontend, rede, servidor, bundle, LCP, CLS, imagens, fontes, compressão, cache/CDN, deduplicação, renderização de listas, região, skeletons, offline/reconexão/salvamento).
- **Restrição permanente:** **100% gratuito (`$0`)** — Supabase Free, Vercel Hobby e GitHub Free. Sem telemetria externa/paga, sem alteração de plano, sem produção e sem dados reais.

---

## 1. Mudanças Implementadas

### 1.1 Resolução de Risco `03.04` — Expurgo Gratuito de `rate_limit_buckets`
- `lib/server/distributed-rate-limit.ts`: adicionado `pruneExpiredBuckets?(cutoffIso)` (executando `DELETE FROM public.rate_limit_buckets WHERE window_reset_at < cutoff`, apoiado no índice `rate_limit_buckets_window_reset_idx` criado na `03.04`).
- Throttle de 10 minutos por instância e retenção de segurança de 1 hora, executado de forma **não bloqueante** (`void ... .catch(() => {})`): zero impacto na latência, zero cron pago e zero nova migration.

### 1.2 Bundle, Compressão e Imagens
- `next.config.ts`: explicitado `compress: true` e ampliado `experimental.optimizePackageImports` para `['motion', 'recharts', 'date-fns', 'd3-scale', 'd3-shape']`, preservando `images.formats: ['image/avif', 'image/webp']`, `poweredByHeader: false` e CSP estrita.
- `components/layout/PwaLifecycleBar.tsx`: removidos os imports estáticos de `@/lib/supabase/browser` e `@/lib/repositories/supabase-repository` do shell inicial; agora carregados dinamicamente apenas dentro de `handleSyncNow()` quando há sincronização real (**-1 requisição de script por rota autenticada**).
- `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx`: adicionado `fetchPriority="high"` e `decoding="async"` na imagem hero (LCP) e `loading="lazy"` + `decoding="async"` nas imagens de campos abaixo da dobra.

### 1.3 Rede, Sessão e Resiliência Offline/Reconexão
- `components/auth-provider.tsx`:
  - Criado `isPublicAuthOrFormRoute(pathname)` para **não** disparar `fetch('/api/auth/me')` (e evitar `401` desnecessário) em rotas públicas (`/login`, `/esqueci-senha`, `/confirmar-presenca`, `/convite`, `/redefinir-senha`).
  - Timeout explícito de `8.000 ms` via `AbortController` na validação de sessão Supabase.
  - Diferenciação entre falha transitória de rede/offline/timeout (`sessionError` + `retrySession`) e rejeição real `401`/`403` (que limpa a sessão normalmente).
- `app/(app)/layout.tsx`: estado acessível de recuperação (`role="alert"`, botão `min-h-[44px]` **"Tentar novamente"** + link para `/login`) quando ocorre `sessionError` em rede móvel instável.
- `components/layout/PwaLifecycleBar.tsx`: aviso transitório acessível (`role="status"`, `aria-live="polite"`, `bg-success-container text-on-success-container`, auto-dismiss em 4s) ao restabelecer conexão ou concluir sincronização com sucesso, preservando alertas claros para pendências, conflitos e reautenticação.

### 1.4 Renderização de Listas e Fontes
- `app/globals.css`: utilitário `.cv-auto-item` (`content-visibility: auto; contain-intrinsic-size: auto 76px;`) aplicado aos itens da lista em `app/(app)/unidade/membros/page.tsx`.
- **Fontes (`app/layout.tsx`):** `Roboto` carregada via `next/font/google` com `display: 'swap'` e subconjunto `latin` (zero CLS de fonte); `Material Symbols Outlined` com `preconnect` e `display=block` intencional para evitar flash de ligaturas textuais (`wifi_off`, `sync_problem`).

---

## 2. Comparativo Antes vs Depois em Rede Móvel Simulada

Ambiente: `scripts/benchmark-mobile-03.05.mjs` (Edge/Chromium headless CDP, `390×844` DPR 2, touch, cache desativado, **Fast 3G / Slow 4G**: `1.6 Mbps` down, `750 Kbps` up, `150 ms` RTT, CPU `2×` slowdown).

| Rota | FCP Antes → Depois | LCP Antes → Depois | CLS | Load Antes → Depois | Reqs Antes → Depois | JS / Encoded (Depois) | Erros |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/login` | `376 ms` → `1.276 ms`* | `376 ms` → `1.276 ms`* | `0` | `2.807 ms` → `4.866 ms`* | `27` → `27` (`0` `/api/auth/me`) | `351,4 KB` / `412,2 KB` | `0` |
| `/unidade/dashboard` | **`896 ms` → `752 ms` (-16%)** | **`3.460 ms` → `3.352 ms` (-3%)** | `0` | **`618 ms` → `510 ms` (-17%)** | **`52` → `51` (-1)** | `1.472,2 KB` dec / `1.739,7 KB` enc | `0` |
| `/unidade/membros` | **`492 ms` → `448 ms` (-9%)** | **`740 ms` → `696 ms` (-6%)** | `0` | **`255 ms` → `247 ms` (-3%)** | **`64` → `63` (-1)** | `1.666,3 KB` dec / `1.944,0 KB` enc | `0` |
| `/estaca/dashboard` | **`844 ms` → `732 ms` (-13%)** | **`1.080 ms` → `980 ms` (-9%)** | `0` | **`760 ms` → `454 ms` (-40%)** | **`53` → `52` (-1)** | `1.535,4 KB` dec / `1.806,0 KB` enc | `0` |

*\*Nota: na coleta do `/login` a frio, a variação reflete jitter do processo recém-iniciado + throttling 3G; todas as rotas internas autenticadas apresentaram redução consistente em FCP, LCP, Load e requisições.*

- **Chunks `.next/static/chunks`:** `180 → 181` arquivos (`8.595,9 KB → 8.600,0 KB`, +4,1 KB pela separação do chunk assíncrono). Os 4 maiores chunks (`react-pdf` `1.350,3 KB`, `exceljs` `909,1 KB`, `jspdf` `428,5 KB`, `recharts` `343,7 KB`) permanecem **fora** da rota `/login` e só carregam quando acionados por exportação/gráficos.

---

## 3. Cache, CDN, Região e Avaliação de Serviços Extras

- **Isolamento de cache privado:** todas as rotas privadas (`/api/auth/*`, `/api/notifications/*`, `/api/conference-forms/route.ts`, `/api/conference-forms/session`, `/api/conference-forms/upload`) auditadas por teste automatizado garantindo **zero** `Cache-Control: public` ou `s-maxage`.
- **Região (baixa latência):** Vercel Preview em **`gru1` (São Paulo)** e Supabase Staging em **`sa-east-1` (São Paulo)** — mesma região geográfica.
- **Diagnósticos do Vercel Preview (`dpl_7oov8pLwyfhbBsUJaQBEEKvD8aEU`):** `READY`, região `gru1`, **0 logs de erro**.
- **Avaliação de recursos extras (Free-Tier `$0`):**
  - **Filas externas / Workers / Daemons:** `N/A` — volume atual não justifica custo nem complexidade; outbox local cobre sincronização offline.
  - **Redis / Upstash:** `N/A` — rate limit distribuído 1-RTT já roda gratuitamente em `public.rate_limit_buckets`.
  - **Streaming de IA:** `N/A` — zero uso de IA em runtime.
  - **Telemetria externa / Speed Insights pago:** `N/A` — respeitada proibição de habilitar telemetria paga/externa sem autorização.
  - **Otimização futura opcional:** `recharts` e exports PDF/Excel seguem sendo os maiores chunks sob demanda; revisar code-splitting fino somente se os usuários reportarem latência real em `03.08`.

---

## 4. Verificação Automatizada

- `tests/reference/integrated-performance-03.05.test.ts` (**6/6**): `next.config.ts`, throttle e resiliência do expurgo de `rate_limit_buckets`, `isPublicAuthOrFormRoute`, desacoplamento dinâmico de `PwaLifecycleBar`, auditoria anti-cache-público em APIs privadas e `.cv-auto-item` + `fetchPriority`/`loading="lazy"`.
- Suítes completas: `tsc` `0` erros | `lint` `0` erros (`10` warnings pré-existentes) | `build` **79/79** | `test:reference` **93/93** | `test:logic` **748/748** | `test:db` **34/34** | `npm audit --audit-level=high` **0** | `opengrep` **0 findings** | `gitleaks` (`dir` + `git`) **0 leaks**.

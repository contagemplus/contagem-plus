# ADR-004 — Armazenamento Server-Side em `.data/` para Formulários Públicos e Push Subscriptions

- **Status:** Implementado (provisório pré-nuvem) | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `lib/server/conference-forms-store.ts`, `lib/server/conference-forms-security.ts`, `lib/server/push-subscriptions-store.ts`, `app/api/conference-forms/**`, `app/api/notifications/push/subscribe/route.ts`

## Contexto
Links públicos de confirmação de conferência (`/confirmar-presenca/[token]`) e inscrições Web Push precisam funcionar para visitantes externos e em background sem acesso ao `LocalStorage` do navegador do administrador.

## Decisão
Introduzir Route Handlers Next.js persistindo JSON e uploads no diretório `.data/` (`conference-forms.json`, `uploads/`, `push-subscriptions.json`, `.session-secret`), com escrita atômica (`.tmp` + `rename`), cookie admin HMAC `cf_admin_session`, rate limiting em memória e validação de imagens por magic bytes.

## Consequências
- **Positivas:** Habilita formulários públicos reais e envio de imagens com proteção contra XSS/SVG e path traversal no ambiente local/VPS.
- **Negativas / Bloqueio para Vercel (`02.08`):** O sistema de arquivos `.data/` e o rate limit em memória **não persistem** em funções serverless efêmeras da Vercel; precisam migrar para Supabase Postgres + Supabase Storage na Fase `02`.

# 03.03 — Uploads, limites proporcionais e prevenção de abuso (Free-Tier)

Este relatório consolida os controles de upload, limites de payload, rate limiting distribuído e proteção das cotas gratuitas (**Supabase Free**, **Vercel Hobby** e **GitHub Free**) implementados na etapa **`03.03`**. Nenhum segredo ou dado pessoal é registrado aqui.

## 1. Matriz de rate limiting e limites de payload

Todas as rotas utilizam `checkDistributedRateLimit()` ([`lib/server/distributed-rate-limit.ts`](../lib/server/distributed-rate-limit.ts)), apoiado em `public.rate_limit_buckets` no PostgreSQL (custo `$0`, sem Redis pago) com fallback automático em memória.

| Endpoint / Operação | Rate Limit | Limite de Payload / Estrutura | Cache / Proteção |
|---|---|---|---|
| `POST /api/auth/login` | `10 / 15 min` (IP + identificador) | `16 KB` (`readBoundedJsonBody`) | `no-store`, CSRF `Sec-Fetch-Site` |
| `POST /api/auth/recovery/request` | `5 / 15 min` (IP) | `16 KB` | `no-store`, anti-enumeração, CSRF |
| `POST /api/auth/recovery/generate-link` | `15 / 15 min` (IP) | `16 KB` | `no-store`, RBAC, gate MFA `aal2`, CSRF |
| `POST /api/auth/invites/accept` | `10 / 15 min` (IP) | `16 KB` | `no-store`, política de senha forte, CSRF |
| `POST /api/conference-forms/session` | `20 / min` (IP) | `16 KB` | `no-store`, CSRF |
| `POST /api/conference-forms` | `40 / 5 min` (IP) | `512 KB`, máx. `40` campos, `20` sessões, `50` unidades no diretório | `no-store`, IDOR cross-stake, CSRF |
| `DELETE /api/conference-forms` | `40 / 5 min` (IP) | query string | `no-store`, IDOR cross-stake, CSRF |
| `POST /api/conference-forms/upload` | `20 / 10 min` (IP) | `Content-Length <= 2,2 MB`, imagem `<= 1,5 MB`, `<= 4096×4096px`, `<= 12 MP` | `no-store`, CSRF, validação binária profunda |
| `GET /api/conference-forms/[token]` | `60 / min` (IP) | `token <= 128` chars | `no-store`, projeção pública estrita |
| `POST /api/conference-forms/[token]` | `12 / min` (IP + token) | `token <= 128`, `64 KB`, máx. `15` pessoas/envio | `no-store`, honeypot |
| `GET /api/conference-forms/[token]/members` | `30 / min` (IP + token) | `token <= 128`, busca mín. `3` chars, máx. `6` resultados | `no-store` |
| `POST /api/conference-forms/[token]/suggest-organization` | `40 / min` (IP + token) | `token <= 128`, `4 KB` | `no-store` |
| `GET /api/conference-forms/[token]/og` | `30 / 5 min` (IP) | `token <= 128` | CDN cache (`max-age=300, s-maxage=3600, stale-while-revalidate=86400`) protegendo cota de **4 CPU-h/mês** da Vercel Hobby |
| `POST`/`DELETE /api/notifications/push/subscribe` | `30 / min` (IP) | `16 KB`, `endpoint <= 1024`, bloqueio SSRF/IP privado | `no-store`, CSRF, bloqueio cross-stake/unit |

## 2. Validação profunda de uploads e Storage privado
- **Helper:** `inspectAndValidateImageBuffer()` em [`lib/server/conference-forms-security.ts`](../lib/server/conference-forms-security.ts):
  - Aceita apenas **JPG, PNG e WebP** verificados por *magic bytes*.
  - Bloqueia explicitamente **SVG, HTML, ZIP (`PK`), GZIP (`1F 8B`) e PDF (`%PDF`)**.
  - Lê dimensões reais dos cabeçalhos binários (PNG `IHDR`, JPEG `SOF0/1/2`, WebP `VP8/VP8L/VP8X`) e bloqueia **bombas de descompressão** acima de `4096×4096px` ou `12 MP`.
  - Detecta e rejeita conteúdo poliglota embutido (`<svg`, `<script`, `<!doctype html`, esquema inseguro).
- **Bridge para Storage privado (`conference-assets`):** `saveUploadedImage()` em [`lib/server/conference-forms-store.ts`](../lib/server/conference-forms-store.ts) grava no bucket privado `conference-assets` (`${stakeId}/${filename}`) quando em modo Supabase com `SUPABASE_SERVICE_ROLE_KEY`, mantendo fallback local em `.data/uploads` (e suporte a `CONFERENCE_FORMS_DATA_DIR` para isolamento de testes). Respeita a cota de **1 GB** do Supabase Free.

## 3. Avaliação de IA em runtime
- **Status:** **`N/A` (não aplicável — custo `$0`).**
- Verificado por varredura estática automatizada (`tests/reference/abuse-and-limits-03.03.test.ts` teste `7`): **zero** ocorrências de `GEMINI_API_KEY`, `@google/genai`, `openai` ou `@anthropic-ai/sdk` em `app/`, `components/` ou `lib/`.

## 4. Evidências de testes e segurança
- `npx.cmd tsc --noEmit`: **0 erros**
- `npm.cmd run lint`: **0 erros**, `10` avisos pré-existentes
- `npm.cmd run test:reference`: **82/82 aprovados** (inclui `abuse-and-limits-03.03.test.ts` `7/7`)
- `npm.cmd run test:logic`: **748/748 aprovados**
- `npm.cmd run test:db`: **30/30 aprovados** (PostgreSQL real, 4 suítes)
- `npm.cmd run build`: **79/79 páginas geradas**
- `npm.cmd audit --audit-level=high`: **0 vulnerabilidades**
- `opengrep`: **OK (`0` achados)** | `gitleaks git`: **51 commits, `0` vazamentos**

## 5. Próxima etapa
- **`03.04` — Performance de API e banco (N+1)**, mantendo foco em *egress* (`5 GB/mês` Supabase Free) e `Fast Origin Transfer` (`10 GB/mês` Vercel Hobby).

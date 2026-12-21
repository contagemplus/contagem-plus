# Conferências e Formulários Públicos (`conferencias-e-formularios-publicos`)

> Especificação executável do módulo `conferencias-e-formularios-publicos` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia conferências da Estaca e da Unidade (sessões, oradores, designações, transmissores, contagem de frequência com deltas em `sessionStorage`) e formulários públicos por token (`/confirmar-presenca/[token]`) apoiados por rotas API Next.js, upload seguro de imagem e persistência server-side em `.data/`.

## Responsabilidades
- Criar e gerenciar `StakeConference`, sessões padrão, oradores, transmissores e `UnitConference` (`stake-conferences.ts`, `unit-conferences.ts`).
- Aplicar contagem de frequência de conferência e sincronizar com frequência dominical (`applyStakeConferenceAttendanceDeltas`, `syncSundayConferenceAttendance`).
- Configurar formulários públicos de confirmação (`conference-confirmation-forms.ts`), temas visuais (`conference-form-theme.ts`) e chamadas de apoio (`conference-confirmation-callings.ts`).
- Expor endpoints Next.js para sessão admin (`cf_admin_session`), CRUD de formulários, upload/entrega segura de imagens, busca de membros, sugestão de organização, imagem OpenGraph e submissão pública.
- Persistir formulários/respostas e uploads atomicamente em `.data/conference-forms.json` e `.data/uploads/` (`lib/server/conference-forms-store.ts`).

## Regras de Negócio
- `toPublicConferenceForm(form)` remove respostas, lista nominal de membros e IDs internos administrativos antes de devolver o formulário à rota pública (`app/api/conference-forms/[token]/route.ts:45-46`). 🟢
- `getEffectiveConferenceFormStatus(form)` fecha automaticamente o formulário após expirar a última data de sessão (`lib/services/conference-confirmation-forms.ts:423-470`). 🟢
- Submissão pública em `POST /api/conference-forms/[token]` aplica rate limit por IP+token (`12` req/min), honeypot silencioso (`website`) e limite de `1` a `15` pessoas por envio (`app/api/conference-forms/[token]/route.ts:66-124`). 🟢
- Busca de membros (`GET /api/conference-forms/[token]/members`) exige `unit` preenchida e `q.trim().length >= 3`, aplica rate limit (`30` req/min), retorna no máximo `6` resultados e cabeçalho `Cache-Control: no-store` (`app/api/conference-forms/[token]/members/route.ts:22-59`). 🟢
- Upload de imagem valida tamanho máximo `1.5 MB` e magic bytes exclusivamente JPEG, PNG ou WebP (`detectImageMimeFromBuffer`), bloqueando SVG e scripts disfarçados (`app/api/conference-forms/upload/route.ts:8,57-63`, `lib/server/conference-forms-security.ts:214-247`). 🟢
- `GET /api/conference-forms/image/[filename]` valida `SAFE_IMAGE_FILENAME_REGEX` contra path traversal e responde com `X-Content-Type-Options: nosniff` e `Content-Security-Policy: default-src 'none'` (`app/api/conference-forms/image/[filename]/route.ts:9-22`). 🟢
- `POST /api/conference-forms/session` aceita `{ userId, role }` enviados pelo cliente sem verificação server-side contra banco de usuários (`app/api/conference-forms/session/route.ts:15-31`). 🔴
- Persistência em `.data/conference-forms.json` / `.data/uploads/` e rate limit em `Map` em memória não sobrevivem/compartilham entre instâncias serverless na Vercel (`02.08`). 🔴
- O autocomplete de membros (`GET /api/conference-forms/[token]/members`) já projeta exclusivamente `{ ref, fullName }` em `searchServerFormDirectory` (`lib/server/conference-forms-store.ts:145-164`), omitindo IDs e gênero; o stakeholder confirmou em 2026-12-16 (`questions.md#pergunta-5`) que permanece habilitado por padrão. 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Gerenciar conferências, sessões, cores por unidade e frequência | Must | Conferências criam sessões padrão, validam cores únicas (`findDuplicateUnitColors`) e sincronizam deltas |
| RF-02 | Autenticar administrador para gerir formulários e imagens via `cf_admin_session` | Must | Rotas admin retornam `401` sem cookie HMAC válido ou quando `requireManage` falha |
| RF-03 | Receber confirmações públicas por token com projeção sanitizada e anti-abuso | Must | `GET` omite dados internos; `POST` valida 1–15 pessoas, honeypot e rate limit |
| RF-04 | Validar upload de imagem por magic bytes e servir com headers restritivos | Should | Uploads não JPEG/PNG/WebP recebem `400`; entrega inclui `nosniff` e `CSP` |
| RF-05 | Gerar imagem OpenGraph dinâmica (`/og`) e sugestão de organização | Could | `/og` retorna PNG `1200x630` com tema da conferência; `/suggest-organization` sugere organização |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Cookie `httpOnly` assinado com HMAC-SHA256 timing-safe (`12h`), validação `sec-fetch-site`, magic bytes e CSP | `lib/server/conference-forms-security.ts`, `app/api/conference-forms/**` | 🟢 |
| Disponibilidade / Anti-abuso | Rate limiting por janela deslizante (`12/min` submit, `30/min` members, `40/min` suggest) e escrita atômica `.tmp` + `rename` | `lib/server/conference-forms-security.ts:172-204`, `lib/server/conference-forms-store.ts` | 🟢 |
| Segurança (Lacuna) | Emissão de sessão admin confiando no payload client-side até existir banco server-side | `app/api/conference-forms/session/route.ts:15-31` | 🔴 |

> Inferido a partir do código. Validar minimização de dados no endpoint `/members` e migração de `.data/` antes do Vercel Preview.

## Critérios de Aceitação

```gherkin
Dado uma requisição POST em `/api/conference-forms` sem cookie `cf_admin_session` válido
Quando o endpoint executa `verifyAdminSessionCookie`
Então retorna HTTP `401` sem alterar `.data/conference-forms.json`

Dado um visitante enviando `16` pessoas no `POST /api/conference-forms/[token]`
Quando a rota valida o tamanho do lote
Então retorna HTTP `400` informando o máximo de `15` pessoas por vez

Dado um upload de arquivo `.svg` renomeado para `.png` em `/api/conference-forms/upload`
Quando `detectImageMimeFromBuffer` inspeciona os magic bytes
Então rejeita com HTTP `400`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Funcionalidade ativa de conferências com exposição pública na internet |
| RF-04, RF-05 | Should | Segurança de mídia, compartilhamento social e ergonomia do formulário |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/stake-conferences.ts`, `unit-conferences.ts` | Gestão de conferências e deltas de frequência | 🟢 |
| `lib/services/conference-confirmation-forms.ts` | `toPublicConferenceForm`, `validateConferenceFormSubmission`, `getEffectiveConferenceFormStatus`, `suggestOrganizationFromBirthDate` | 🟢 |
| `lib/server/conference-forms-security.ts` | `verifyAdminSessionCookie`, `checkRateLimit`, `detectImageMimeFromBuffer` | 🟢 |
| `lib/server/conference-forms-store.ts` | Persistência atômica `.data/conference-forms.json` e `.data/uploads/` | 🟢 |
| `app/api/conference-forms/**` | `8` route handlers da API de conferências | 🟢 |
| `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx` | Interface pública de confirmação | 🟢 |

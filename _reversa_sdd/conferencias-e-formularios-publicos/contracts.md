# Contratos HTTP (`conferencias-e-formularios-publicos/contracts.md`)

> Contratos observados diretamente em `app/api/conference-forms/**` (`commit 5e18644`).

## Autenticação Administrativa

- **Cookie:** `cf_admin_session` (`httpOnly: true`, `sameSite: 'lax'`, `path: '/api/conference-forms'`, `maxAge: 43200` / 12h, assinado HMAC-SHA256).
- **Lacuna conhecida 🔴:** `POST /api/conference-forms/session` valida `sec-fetch-site` e `isAuthorizedStakeManagerRole(body.role)`, mas confia no `{ userId, role }` enviado pelo cliente por ausência de banco de usuários server-side (`app/api/conference-forms/session/route.ts:15-31`).

---

## Endpoints

### 1. `POST /api/conference-forms/session` e `DELETE /api/conference-forms/session`
- **Arquivo:** `app/api/conference-forms/session/route.ts` 🟢
- **`POST` Entrada (`application/json`):** `{ userId: string, role: string, stakeId?: string, canManage?: boolean }`
- **`POST` Respostas:**
  - `200`: `{ ok: true }` + `Set-Cookie: cf_admin_session=...`
  - `400`: `{ error: "Não foi possível iniciar a sessão." }`
  - `403`: `{ error: "Origem não autorizada." }` (`sec-fetch-site` inválido) ou `{ error: "Sessão administrativa não autorizada." }`
- **`DELETE` Resposta:** `200` `{ ok: true }` + expiração imediata do cookie (`maxAge: 0`).

### 2. `GET /api/conference-forms`, `POST /api/conference-forms`, `DELETE /api/conference-forms`
- **Arquivo:** `app/api/conference-forms/route.ts` 🟢
- **Autorização:** `GET` exige `verifyAdminSessionCookie`; `POST` e `DELETE` exigem `{ requireManage: true }`.
- **`GET` Query:** `?conferenceId=<id>` (obrigatório)
  - `200`: `{ forms: Omit<ConferenceConfirmationForm, 'unitDirectorySnapshot'>[], responses: ConferenceConfirmationResponse[] }`
  - `400`: `{ error: "Parâmetro conferenceId é obrigatório." }` | `401`: `{ error: "Não autorizado." }` | `500`
- **`POST` Entrada (`application/json`):** `{ form: ConferenceConfirmationForm }` (obrigatórios: `id`, `token`, `conferenceId`, `title`)
  - `200`: `{ ok: true, form: SafeForm }` | `400` | `401` | `500`
- **`DELETE` Query:** `?formId=<id>` ou `?responseId=<id>`
  - `200`: `{ ok: true }` | `400` (`"Informe formId ou responseId."`) | `401` | `500`

### 3. `POST /api/conference-forms/upload`
- **Arquivo:** `app/api/conference-forms/upload/route.ts` 🟢
- **Autorização:** `verifyAdminSessionCookie(..., { requireManage: true })`
- **Entrada:** `multipart/form-data` (campo `file`) ou `application/json` (`{ dataUrl: string }`), limite **1,5 MB** (`1.5 * 1024 * 1024` bytes), formatos permitidos por magic bytes: `image/jpeg`, `image/png`, `image/webp`.
- **Respostas:**
  - `200`: `{ ok: true, url: "/api/conference-forms/image/<filename>" }`
  - `400`: arquivo ausente, tamanho inválido, formato/magic bytes inválidos
  - `401`: `{ error: "Não autorizado." }` | `500`

### 4. `GET /api/conference-forms/image/[filename]`
- **Arquivo:** `app/api/conference-forms/image/[filename]/route.ts` 🟢
- **Autorização:** Pública (validada contra path traversal via `SAFE_IMAGE_FILENAME_REGEX`).
- **Respostas:**
  - `200`: bytes binários da imagem (`Content-Type: image/jpeg | image/png | image/webp`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, `Cache-Control: public, max-age=31536000, immutable`)
  - `404`: `{ error: "Imagem não encontrada." }`

### 5. `GET /api/conference-forms/[token]` e `POST /api/conference-forms/[token]`
- **Arquivo:** `app/api/conference-forms/[token]/route.ts` 🟢
- **`GET` (Público):**
  - `200`: `{ form: PublicConferenceForm }` (via `toPublicConferenceForm`)
  - `400` | `404` | `500`
- **`POST` (Público — Rate Limit `12 req/min` por `submit:<ip>:<token>`):**
  - **Entrada:** `{ entries?: SubmissionEntryPayload[], selectedSessionIds?: string[], answers?: Record<string, string | string[]>, matchedMemberRef?: string, website?: string }` (máximo `15` pessoas; `website` é honeypot silencioso).
  - `200`: `{ ok: true, confirmedSessions: ConferenceFormSessionSnapshot[], confirmedPeople: Array<{ memberName: string, confirmedSessions: ConferenceFormSessionSnapshot[] }> }`
  - `400`: erro de validação ou quantidade inválida (`0` ou `> 15`)
  - `404`: `{ error: "Formulário não encontrado ou link expirado." }`
  - `429`: `{ ok: false, error: "..." }` + header `Retry-After`
  - `500`

### 6. `GET /api/conference-forms/[token]/members`
- **Arquivo:** `app/api/conference-forms/[token]/members/route.ts` 🟢
- **Rate Limit:** `30 req/min` por `members:<ip>:<token>`.
- **Query:** `?unit=<string>&q=<string>` (`q.trim().length >= 3` para buscar; máximo `6` resultados).
- **Respostas:** `200` (`{ members: ... }`, `Cache-Control: no-store`) | `400` | `403` (formulário fechado/expirado) | `404` | `429` | `500`.

### 7. `POST /api/conference-forms/[token]/suggest-organization`
- **Arquivo:** `app/api/conference-forms/[token]/suggest-organization/route.ts` 🟢
- **Rate Limit:** `40 req/min` por `suggest:<ip>:<token>`.
- **Entrada:** `{ ref?: string, birthDate?: string }`
- **Respostas:** `200` (`{ organization: string | null }`, `Cache-Control: no-store`) | `400` | `403` | `404` | `429` | `500`.

### 8. `GET /api/conference-forms/[token]/og`
- **Arquivo:** `app/api/conference-forms/[token]/og/route.tsx` (`runtime = 'nodejs'`) 🟢
- **Resposta:** `200` imagem PNG `1200x630` (`next/og` `ImageResponse`) estilizada com tema do formulário.

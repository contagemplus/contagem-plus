# Conferências e Formulários Públicos (`conferencias-e-formularios-publicos`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

Endpoints HTTP completos detalhados em [contracts.md](file:///c:/Users/Cervantes%20BHZ/Desktop/CONTAGEM%20PLUS/contagem+/_reversa_sdd/conferencias-e-formularios-publicos/contracts.md).

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `verifyAdminSessionCookie` | `(request: NextRequest, options?: { requireManage?: boolean })` | `{ ok: boolean; payload?: AdminSessionPayload }` | `lib/server/conference-forms-security.ts:142` |
| `checkRateLimit` | `(bucketKey: string, maxRequests: number, windowMs: number, now?: number)` | `{ allowed: boolean; retryAfterSec: number }` | `lib/server/conference-forms-security.ts:172` |
| `detectImageMimeFromBuffer` | `(buf: Buffer)` | `{ mime: string; ext: 'jpg' \| 'png' \| 'webp' } \| null` | `lib/server/conference-forms-security.ts:214` |
| `toPublicConferenceForm` | `(form: ConferenceConfirmationForm)` | `PublicConferenceForm` | Remove dados internos (`lib/services/conference-confirmation-forms.ts`) |
| `getEffectiveConferenceFormStatus` | `(form: ConferenceConfirmationForm)` | `'open' \| 'closed'` | `lib/services/conference-confirmation-forms.ts:423` |
| `syncConferenceFormsFromServer` | `(...)` | `Promise<void>` | Sincroniza store server-side ↔ `DbData` |

## Fluxo Principal
1. Líder da Estaca cria `StakeConference`, sessões e formulário público em `DbData`, obtendo cookie `cf_admin_session` via `POST /api/conference-forms/session`.
2. Painel envia o formulário (incluindo snapshot de diretório e sessões) para `POST /api/conference-forms` e opcionalmente faz upload de banner para `POST /api/conference-forms/upload`.
3. Visitante acessa `/confirmar-presenca/[token]`, que consulta `GET /api/conference-forms/[token]`, busca nome via `/members` (`q.length >= 3`), sugere organização via `/suggest-organization` e envia 1–15 confirmações em `POST /api/conference-forms/[token]`.
4. Painel administrativo sincroniza respostas via `GET /api/conference-forms?conferenceId=...`.

## Fluxos Alternativos
- **Honeypot preenchido (`website` não vazio):** `POST /api/conference-forms/[token]` retorna `{ ok: true, confirmedSessions: [], confirmedPeople: [] }` sem gravar dados (`app/api/conference-forms/[token]/route.ts:95-101`).
- **Formulário expirado ou fechado:** endpoints `/members` e `/suggest-organization` retornam HTTP `403`.
- **Rate limit excedido:** retorna HTTP `429` com header `Retry-After`.

## Dependências
- `persistencia-e-servicos` (`DbData` para conferências e espelho local).
- `auth-e-acesso` (`AuthProvider` dispara `ensureConferenceAdminSession`).
- Node.js `crypto`, `fs/promises`, `path` e `next/og` (`ImageResponse`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Store JSON em arquivo com escrita atômica `.tmp` + `rename` para funcionar sem banco externo no modo local (ADR-004) | `lib/server/conference-forms-store.ts`, `_reversa_sdd/adrs/004-store-server-side-formularios-e-push.md` | 🟢 |
| Remoção de `unitDirectorySnapshot` na resposta admin `GET`/`POST /api/conference-forms` | `app/api/conference-forms/route.ts:28-31,63-64` | 🟢 |

## Estado Interno
- Coleções em `DbData`: `stakeConferences`, `stakeConferenceSessions`, `stakeConferenceSessionSpeakers`, `conferenceAssignments`, `conferenceAttendances`, `stakeConferenceTransmissions`, `stakeConferenceContents`, `unitConferences`, `conferenceConfirmationForms`, `conferenceConfirmationResponses`.
- `SessionStorage`: rascunho de deltas de frequência em conferências.
- Arquivos no servidor: `.data/conference-forms.json`, `.data/uploads/img_*`, `.data/.session-secret`.
- Memória do processo Node: `rateLimitStore` (`Map<string, number[]>`).

## Observabilidade
- `console.error` nas exceções `500` dos route handlers; headers `Retry-After` em `429` e `Cache-Control: no-store` em `/members` e `/suggest-organization`. 🟢

## Riscos e Lacunas
- 🔴 **Autenticação client-trusted em `/session`:** qualquer cliente que envie `{ userId, role: 'estaca' }` same-origin consegue assinar cookie `cf_admin_session` até existir validação contra usuário autenticado server-side.
- 🔴 **Persistência em filesystem `.data/` e rate limiter em memória:** incompatíveis com múltiplas instâncias/deploys efêmeros em Vercel Serverless (`02.08`).
- 🟢 **Política do diretório em `/members` confirmada (`questions.md#pergunta-5`):** `searchServerFormDirectory` projeta apenas `{ ref, fullName }` com `q.length >= 3`, `limit = 6` e rate limit `30/min`; permanece habilitado por padrão conforme validação do stakeholder.

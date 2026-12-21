# Confirmação Pública por Token (`conferencias-e-formularios-publicos/confirmacao-publica-por-token`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `GET /api/conference-forms/[token]` | `token: string` | `{ form: PublicConferenceForm }` | `app/api/conference-forms/[token]/route.ts:27` |
| `POST /api/conference-forms/[token]` | `entries[]` (1–15) + `website?` | `{ ok, confirmedSessions, confirmedPeople }` | `app/api/conference-forms/[token]/route.ts:56` |
| `GET /api/conference-forms/[token]/members` | `?unit=...&q=...` | `{ members: ... }` | `q.length >= 3`, max 6 (`members/route.ts:12`) |
| `POST /api/conference-forms/[token]/suggest-organization` | `{ ref?, birthDate? }` | `{ organization }` | `suggest-organization/route.ts:15` |

## Fluxo Principal
1. `PublicConferenceFormClient` obtém o formulário sanitizado via `GET /api/conference-forms/[token]`.
2. Conforme o visitante digita (mínimo 3 caracteres + unidade escolhida), consulta `/members` e `/suggest-organization`.
3. O visitante pode adicionar até 15 pessoas no mesmo envio e selecionar as sessões desejadas.
4. `POST /api/conference-forms/[token]` valida `validateConferenceFormSubmission`, resolve `matchedMemberRef` no servidor, grava lote atômico via `addServerResponsesBatch` e retorna resumo confirmado.

## Fluxos Alternativos
- **Status fechado/expirado:** UI exibe estado encerrado; endpoints auxiliares retornam `403`.
- **Excesso de requisições:** retorna `429` com `Retry-After`.

## Dependências
- `conferencias-e-formularios-publicos` (`conference-forms-store.ts`, `conference-forms-security.ts`, `conference-confirmation-forms.ts`, `conference-form-theme.ts`).
- `design-system-e-layout` (tokens de tema aplicados via `buildConferenceThemeCssVars`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| `matchedMemberRef` resolvido no servidor sem expor `memberId` real ao formulário público | `app/api/conference-forms/[token]/route.ts:149-163` | 🟢 |
| Limite de 15 pessoas por submissão e honeypot `website` contra bots | `app/api/conference-forms/[token]/route.ts:95-124` | 🟢 |

## Estado Interno
- Estado local do cliente em `PublicConferenceFormClient` + persistência em `.data/conference-forms.json`.

## Observabilidade
- `Cache-Control: no-store` em respostas de diretório e sugestão; cabeçalho `Retry-After` em `429`. 🟢

## Riscos e Lacunas
- 🟢 **Autocomplete `/members` com projeção mínima (`questions.md#pergunta-5`):** `30 req/min` por IP+token retornando apenas `{ ref, fullName }`; confirmado pelo stakeholder para permanecer habilitado por padrão.
- 🔴 **Perda de respostas em serverless sem Postgres:** migrar `.data/conference-forms.json` para Supabase na Fase `02.05`.

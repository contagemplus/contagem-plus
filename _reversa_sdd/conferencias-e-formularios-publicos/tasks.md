# Conferências e Formulários Públicos (`conferencias-e-formularios-publicos`), Tarefas de Implementação

> Tarefas extraídas para auditoria (`01.03`), refatoração (`01.04`) e migração Supabase (`02.03`/`02.05`/`02.08`).

## Pré-requisitos
- [ ] `persistencia-e-servicos` e `auth-e-acesso` disponíveis.
- [ ] Variável `CONFERENCE_FORMS_SECRET` documentada para produção/preview.

## Tarefas

- [ ] T-01, Preservar serviços de conferência da Estaca/Unidade e aplicação de deltas
  - Origem no legado: `lib/services/stake-conferences.ts`, `lib/services/unit-conferences.ts`
  - Critério de pronto: Sessões padrão, cores únicas e sincronização dominical operam sem regressão.
  - Confiança: 🟢

- [ ] T-02, Preservar validações, projeção pública e expiração automática de formulários
  - Origem no legado: `lib/services/conference-confirmation-forms.ts:47-1599`
  - Critério de pronto: `toPublicConferenceForm`, `validateConferenceFormSubmission` e `getEffectiveConferenceFormStatus` mantêm comportamento estrito.
  - Confiança: 🟢

- [ ] T-03, Preservar segurança de rotas API, magic bytes, CSP e rate limiting
  - Origem no legado: `lib/server/conference-forms-security.ts:7-260`, `app/api/conference-forms/**`
  - Critério de pronto: Testes das rotas e validações de imagem/HMAC/rate limit passam integralmente.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar submissão pública válida, honeypot silencioso, limite de 15 pessoas e HTTP 429 (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar rejeição de upload não-imagem (`detectImageMimeFromBuffer`) e tentativa de path traversal em `/image/[filename]`
- [ ] TT-03, Testar bloqueio `401` sem cookie `cf_admin_session` válido

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar `.data/conference-forms.json` para tabelas `conference_confirmation_forms` e `conference_confirmation_responses` no Postgres com RLS (`02.03`/`02.05`)
- [ ] TM-02, Migrar `.data/uploads/` para Supabase Storage validando magic bytes no upload (`02.05`/`03.03`)
- [ ] TM-03, Substituir `POST /api/conference-forms/session` por verificação de sessão Supabase Auth e mover `rateLimitStore` para store compartilhado (`02.04`/`02.08`)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03` → `TM-01`/`TM-02`/`TM-03`.

## Lacunas Pendentes (🔴)
- Substituir confiança client-side em `/api/conference-forms/session` por verificação real no servidor (`02.04`).
- Avaliar risco de enumeração de nomes em `/api/conference-forms/[token]/members` durante `01.03` (Bug Hunter).

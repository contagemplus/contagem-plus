# Confirmação Pública por Token (`conferencias-e-formularios-publicos/confirmacao-publica-por-token`), Tarefas de Implementação

> Tarefas extraídas para auditoria de segurança (`01.03`/`01.10`) e migração Supabase (`02.05`/`02.08`).

## Pré-requisitos
- [ ] `conferencias-e-formularios-publicos` base e `contracts.md` disponíveis.

## Tarefas

- [ ] T-01, Preservar fluxo público `PublicConferenceFormClient` e endpoints `/[token]/*`
  - Origem no legado: `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx`, `app/api/conference-forms/[token]/**`
  - Critério de pronto: Confirmações de 1–15 pessoas gravam e retornam apenas campos públicos seguros.
  - Confiança: 🟢

- [ ] T-02, Preservar projeção mínima de `GET /api/conference-forms/[token]/members` (`questions.md#pergunta-5`)
  - Origem no legado: `app/api/conference-forms/[token]/members/route.ts:45-59`, `lib/server/conference-forms-store.ts:145-164`
  - Critério de pronto: `searchServerFormDirectory` projeta apenas `{ ref, fullName }` sem IDs internos nem gênero, mantido habilitado por padrão conforme validação do stakeholder.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar envio em lote (1 e 15 pessoas) e bloqueio acima de 15 pessoas (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar rejeição `403` em `/members` e `/suggest-organization` quando formulário está encerrado

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar gravação de `addServerResponsesBatch` e leitura por token para RPC/Edge/Route Handler com Supabase Postgres + rate limit distribuído (`02.05`/`02.08`)

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Definir política de armazenamento e proteção do rate limiter público ao migrar para Vercel (`02.08`).

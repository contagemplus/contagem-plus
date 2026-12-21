# Lembretes e Web Push (`notificacoes-e-pwa/lembretes-e-web-push`), Tarefas de Implementação

> Tarefas extraídas para revisão PWA (`01.11`) e segurança (`01.12`/`02.04`).

## Pré-requisitos
- [ ] `notificacoes-e-pwa` base e `contracts.md` disponíveis.

## Tarefas

- [ ] T-01, Preservar avaliação de lembretes dominicais, exceção de conferência e aniversários
  - Origem no legado: `lib/services/unit-notifications.ts:75-480`
  - Critério de pronto: Horários, conferências e deduplicação diária funcionam conforme testes unitários.
  - Confiança: 🟢

- [ ] T-02, Preservar sincronização de inscrição Push e proteção de URLs
  - Origem no legado: `lib/services/pwa-notifications.ts:55-430`, `public/sw.js:10-170`
  - Critério de pronto: URLs externas são bloqueadas e estado `awaiting_vapid` funciona sem erro.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar supressão de lembrete quando há sessão salva ou conferência (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar `sanitizeNotificationUrl` contra URLs externas ou `javascript:`

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar inscrições e preferências de notificação para Postgres com vínculo autenticado `auth.uid()` (`02.04`/`02.05`)

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Decidir com o usuário (mediante autorização) se haverá envio push agendado no servidor na Fase `02`/`03` ou apenas lembretes locais + suporte futuro.

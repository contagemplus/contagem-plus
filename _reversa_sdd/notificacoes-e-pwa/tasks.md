# Notificações e PWA (`notificacoes-e-pwa`), Tarefas de Implementação

> Tarefas extraídas para auditoria PWA (`01.11`/`01.12`) e migração Supabase (`02.04`/`02.05`).

## Pré-requisitos
- [ ] `persistencia-e-servicos` e `conferencias-e-formularios-publicos` disponíveis.
- [ ] Variáveis opcionais `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` documentadas.

## Tarefas

- [ ] T-01, Preservar Service Worker `contagem-plus-v3` e comportamento offline em produção
  - Origem no legado: `public/sw.js:1-176`, `public/manifest.json`, `app/layout.tsx:47-52`
  - Critério de pronto: Assets base em cache, `/_next/` e `/api/` bypassados e URLs de clique sanitizadas.
  - Confiança: 🟢

- [ ] T-02, Preservar regras de lembretes locais de unidade e exceções de conferência
  - Origem no legado: `lib/services/unit-notifications.ts:75-480`
  - Critério de pronto: Lembretes não disparam indevidamente em domingos de conferência ou após sessão salva.
  - Confiança: 🟢

- [ ] T-03, Preservar cliente Web Push (`pwa-notifications.ts`) com fallback `awaiting_vapid`
  - Origem no legado: `lib/services/pwa-notifications.ts:55-430`
  - Critério de pronto: Sem chave VAPID não ocorrem exceções; com chave, inscrição sincroniza corretamente.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar avaliação de lembretes dominicais com e sem exceção de conferência (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar validação `400` no endpoint `/api/notifications/push/subscribe` para URL não HTTPS e escopo inválido

## Tarefas de Migração de Dados

- [ ] TM-01, Exigir autenticação Supabase na rota `/api/notifications/push/subscribe` e migrar `.data/push-subscriptions.json` para tabela Postgres `push_subscriptions` com RLS por `user_id` (`02.04`/`02.05`)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03` → `TM-01`.

## Lacunas Pendentes (🔴)
- Corrigir ausência de autenticação server-side em `/api/notifications/push/subscribe` ao introduzir Supabase Auth (`02.04`) e revisar `sw-refresh` em `public/sw.js:163-164`.

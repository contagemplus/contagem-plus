# Lavratura de Ata e Boas-Vindas (`atas-sacramentais/lavratura-ata-e-boas-vindas`), Tarefas de Implementação

> Tarefas extraídas para manutenção e migração.

## Pré-requisitos
- [ ] `atas-sacramentais` base disponível.

## Tarefas

- [ ] T-01, Preservar formulário de 6 abas e integração com `OFFICIAL_HYMNS` e `sacramental-indicators`
  - Origem no legado: `app/(app)/unidade/atas/nova/page.tsx`, `lib/services/sacramental-minutes.ts:1-58`
  - Critério de pronto: Todas as seções da ata são salvas e reabertas integralmente.
  - Confiança: 🟢

- [ ] T-02, Preservar personalização e renderização dos templates de boas-vindas
  - Origem no legado: `lib/services/sacramental-minutes.ts:488-529`
  - Critério de pronto: Mudanças e novos conversos geram textos coerentes e salvam overrides por unidade.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar upsert de ata nova e edição de ata existente atualizando `updatedAt` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar mesclagem parcial de `WelcomeMemberTemplates` mantendo defaults ausentes

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar estrutura de 6 abas + `welcome_templates` para Postgres com coluna `version` para controle concorrente na etapa `02.03`/`02.07`

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Definir se o bloqueio de edição simultânea de atas será otimista (`version`) ou por rascunho compartilhado na Fase `02`.

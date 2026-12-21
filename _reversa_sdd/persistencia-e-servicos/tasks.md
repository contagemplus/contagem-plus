# Persistência e Serviços (`persistencia-e-servicos`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`), integridade local (`01.10`) e migração para Supabase (`02.03`/`02.05`).

## Pré-requisitos
- [ ] Contrato de `DbData` documentado em `lib/types.ts` e `_reversa_sdd/data-dictionary.md`.

## Tarefas

- [ ] T-01, Preservar ciclo de vida de leitura, cache em memória, seed sintético e migração incremental de `LocalStorageDB`
  - Origem no legado: `lib/storage.ts:107-358`, `lib/demo-data.ts`
  - Critério de pronto: Inicialização em navegador vazio cria `DbData` válido sem erro de tipagem ou perda de coleções legadas.
  - Confiança: 🟢

- [ ] T-02, Preservar listener cross-tab (`storage`) e hook reativo `useDbSubscribe`
  - Origem no legado: `lib/storage.ts:359`, `lib/hooks/useDbSubscribe.ts`
  - Critério de pronto: Alterações gravadas por uma aba invalidam o cache e atualizam os componentes assinantes em outra aba.
  - Confiança: 🟢

- [ ] T-03, Preservar tratamento de `QuotaExceededError` e emissão de `contagem_storage_error`
  - Origem no legado: `lib/storage.ts:417-425,466`
  - Critério de pronto: Falha de escrita por falta de espaço não deixa estado parcialmente gravado e notifica a UI.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar leitura/gravação e atualização reativa via `useDbSubscribe` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar erro `CONCURRENCY_CONFLICT` e rollback completo quando `_version` diverge no `commitTransaction`
- [ ] TT-03, Testar tratamento de `QuotaExceededError` simulando armazenamento cheio

## Tarefas de Migração de Dados

- [ ] TM-01, Mapear todas as coleções de `DbData` + chaves externas (`contagem_atas_sacramentais`, `contagem_welcome_templates`) para schema relacional Postgres com RLS na etapa `02.03`
- [ ] TM-02, Criar utilitário de migração idempotente `LocalStorage → Supabase` preservando IDs e snapshots históricos na etapa `02.05`

## Ordem Sugerida
1. `T-01` (núcleo `LocalStorageDB` e `DbData`).
2. `T-02` e `T-03` (reatividade cross-tab e resiliência de quota).

## Lacunas Pendentes (🔴)
- Definir estratégia de consolidação de backup único abrangendo chaves fora de `contagem_plus_data_v3` na etapa `01.10`/`02.05`.

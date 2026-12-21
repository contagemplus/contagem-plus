# Transação e Controle de Concorrência Otimista (`persistencia-e-servicos/transacao-e-occ`), Tarefas de Implementação

> Tarefas extraídas para garantir atomicidade e evoluir para controle transacional no servidor.

## Pré-requisitos
- [ ] `LocalStorageDB` carregado com `_version` inicializado.

## Tarefas

- [ ] T-01, Garantir isolamento de escrita em `beginTransaction` / `commitTransaction` / `rollbackTransaction`
  - Origem no legado: `lib/storage.ts:386-443`
  - Critério de pronto: Nenhuma escrita parcial atinge `contagem_plus_data_v3` antes do commit bem-sucedido.
  - Confiança: 🟢

- [ ] T-02, Garantir detecção e propagação de `CONCURRENCY_CONFLICT` sem corromper cache
  - Origem no legado: `lib/storage.ts:407-415`
  - Critério de pronto: Erro é lançado e estado em memória reflete a versão mais recente do `LocalStorage`.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Teste de commit bem-sucedido incrementando `_version` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Teste de conflito concorrente gerando `CONCURRENCY_CONFLICT` e rollback completo

## Tarefas de Migração de Dados

- [ ] TM-01, Mapear `_version` e transações multi-tabela para RPCs transacionais e idempotência por chave no Supabase (`02.06` / `02.07`)

## Ordem Sugerida
1. `T-01` e `T-02` em conjunto dentro de `LocalStorageDB`.

## Lacunas Pendentes (🔴)
- Definir política de retry/resolução de conflito na UI quando `CONCURRENCY_CONFLICT` ocorre fora da reorganização de unidades.

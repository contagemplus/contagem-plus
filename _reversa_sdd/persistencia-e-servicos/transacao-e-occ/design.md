# Transação e Controle de Concorrência Otimista (`persistencia-e-servicos/transacao-e-occ`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `beginTransaction` | `()` | `void` | `lib/storage.ts:386` |
| `commitTransaction` | `()` | `void` | Pode lançar `CONCURRENCY_CONFLICT` (`lib/storage.ts:395,407-408`) |
| `rollbackTransaction` | `()` | `void` | `lib/storage.ts:437` |

## Fluxo Principal
1. O serviço chamador invoca `db.beginTransaction()`.
2. `LocalStorageDB` habilita `inTransaction` e clona `this.data` para `transactionData` (preservando `_version` inicial).
3. As chamadas de mutação operam sobre `transactionData` em memória.
4. Ao invocar `db.commitTransaction()`, `LocalStorageDB` lê a versão atual de `contagem_plus_data_v3` no `LocalStorage`, compara com `transactionData._version`, incrementa `_version`, grava e notifica assinantes.

## Fluxos Alternativos
- **Conflito de versão (`parsed._version !== transactionData._version`):** chama `rollbackTransaction()`, restaura o cache e lança `CONCURRENCY_CONFLICT`.
- **Exceção durante `QuotaExceededError` ou serialização:** reverte estado transacional e emite `contagem_storage_error`.

## Dependências
- `persistencia-e-servicos` (`LocalStorageDB`, `DbData`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Controle otimista por inteiro monotônico `_version` em vez de lock global permanente | `lib/storage.ts:407-415` | 🟢 |

## Estado Interno
- `inTransaction: boolean`
- `transactionData: DbData | null`
- `_version: number` dentro de `contagem_plus_data_v3`

## Observabilidade
- Lançamento de `Error('CONCURRENCY_CONFLICT')` e evento DOM `'contagem_storage_error'`. 🟢

## Riscos e Lacunas
- 🟢 **Transações aninhadas / reentrância bloqueadas explicitamente:** `beginTransaction()` em `lib/storage.ts:386-389` verifica `if (this.inTransaction)` e lança `Error('Uma transação já está em andamento.')`, impedindo reentrância silenciosa.
- 🔴 **Equivalência no Postgres (Fase `02.07`):** deverá evoluir para transações SQL (`RPC` / `version` column / chave de idempotência).

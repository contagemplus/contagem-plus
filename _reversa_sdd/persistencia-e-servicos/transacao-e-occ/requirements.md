# Transação e Controle de Concorrência Otimista (`persistencia-e-servicos/transacao-e-occ`)

> Caso de uso aninhado de `persistencia-e-servicos` (`granularity = hybrid`).

## Visão Geral
Garante atomicidade e proteção contra sobrescrita silenciosa entre múltiplas abas abertas do navegador durante operações compostas em `LocalStorageDB`, usando transações com deep clone em memória e validação otimista por `_version`.

## Responsabilidades
- Iniciar escopo transacional isolado (`beginTransaction`) clonando o snapshot atual de `DbData`.
- Manter mutações intermediárias somente em memória enquanto `inTransaction === true`.
- Validar no `commitTransaction` se o `_version` armazenado no `LocalStorage` permanece igual ao da abertura da transação.
- Reverter integralmente o estado em memória (`rollbackTransaction`) caso ocorra conflito (`CONCURRENCY_CONFLICT`) ou exceção durante o commit.

## Regras de Negócio
- `beginTransaction()` cria deep clone em `transactionData` para que falhas parciais não corrompam `memoryData` nem `contagem_plus_data_v3` (`lib/storage.ts:386-394`). 🟢
- Durante `inTransaction === true`, gravações intermediárias não tocam o `LocalStorage` até a chamada de `commitTransaction()` (`lib/storage.ts:395`). 🟢
- Se `parsed._version !== transactionData._version` no momento do commit, `LocalStorageDB` chama `rollbackTransaction()` e lança `Error('CONCURRENCY_CONFLICT')` (`lib/storage.ts:407-415`). 🟢
- Ao finalizar sem conflito, `_version` é incrementado e o payload completo é gravado em `contagem_plus_data_v3` (`lib/storage.ts:395-416`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Isolar múltiplas gravações em uma única transação via `beginTransaction` / `commitTransaction` | Must | Mutações intermediárias não ficam visíveis no `LocalStorage` antes do commit |
| RF-02 | Detectar escrita concorrente via `_version` e abortar com `CONCURRENCY_CONFLICT` | Must | Conflito simulado entre duas abas dispara `CONCURRENCY_CONFLICT` sem perda de dados da aba vencedora |
| RF-03 | Reverter estado em memória via `rollbackTransaction` | Must | Após rollback, `db` retorna exatamente ao estado anterior ao `beginTransaction` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Integridade | Atomicidade em memória por deep clone + comparação otimista `_version` | `lib/storage.ts:386-443` | 🟢 |

> Inferido a partir do código. Validar necessidade de transações aninhadas se novas operações em lote forem criadas.

## Critérios de Aceitação

```gherkin
Dado uma transação iniciada com `db.beginTransaction()` no `_version = 10`
Quando ocorrem 3 atualizações de entidades e `db.commitTransaction()` é chamado sem alteração externa
Então o `LocalStorage` é gravado uma única vez com `_version = 11`

Dado uma transação iniciada no `_version = 10` enquanto outra aba grava e eleva `_version = 11`
Quando `db.commitTransaction()` é executado
Então a transação sofre rollback, `CONCURRENCY_CONFLICT` é lançado e os dados da outra aba permanecem intactos
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Requisito crítico para integridade de reorganizações de unidades e salvamentos compostos |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/storage.ts` | `beginTransaction`, `commitTransaction`, `rollbackTransaction` | 🟢 |
| `lib/services/unit-reorganization.ts` | Consumidor crítico de transação atômica | 🟢 |

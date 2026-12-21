# Persistência e Serviços (`persistencia-e-servicos`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `db` | `LocalStorageDB` (singleton) | `LocalStorageDB` | Exportado em `lib/storage.ts:2423` |
| `beginTransaction` | `()` | `void` | Faz deep clone de `this.data` (`lib/storage.ts:386`) |
| `commitTransaction` | `()` | `void` | Valida `_version`, persiste e notifica (`lib/storage.ts:395`) |
| `rollbackTransaction` | `()` | `void` | Restaura estado pré-transação (`lib/storage.ts:437`) |
| `useDbSubscribe` | `()` | `number` | Hook React que retorna contador de versão reativa (`lib/hooks/useDbSubscribe.ts`) |

## Fluxo Principal
1. Na instanciação ou leitura, `LocalStorageDB` verifica se está no browser (`typeof window !== 'undefined'`) e carrega `contagem_plus_data_v3` para cache em memória, aplicando `seedDemoData()` se vazio ou migrações incrementais para campos novos.
2. Serviços de domínio (`lib/services/*`) leem e gravam entidades via métodos do singleton `db`.
3. Em operações compostas (como reorganização de unidades), o chamador envolve as mutações entre `db.beginTransaction()` e `db.commitTransaction()`.
4. Ao persistir com sucesso, `LocalStorageDB` notifica os listeners registrados e `useDbSubscribe` dispara re-render nos componentes inscritos.

## Fluxos Alternativos
- **Evento `storage` cross-tab:** Listener em `lib/storage.ts:359` invalida cache em memória quando outra aba altera `contagem_plus_data_v3` e notifica assinantes.
- **`QuotaExceededError`:** Capturado na escrita em `LocalStorage`, emitindo `CustomEvent('contagem_storage_error')` (`lib/storage.ts:417-425,466`).
- **SSR / Node.js (`typeof window === 'undefined'`):** Opera sobre objeto vazio/memória sem acessar `window.localStorage`.

## Dependências
- Nenhuma dependência de módulo de domínio (é a base do grafo de dependências da aplicação).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Banco único em `LocalStorage` com `_version` para OCC | `lib/storage.ts:64,395-415` | 🟢 |
| Deep clone em `transactionData` para isolamento de mutações | `lib/storage.ts:386-443` | 🟢 |
| Chaves separadas para atas sacramentais e preferências | `_reversa_sdd/data-dictionary.md:17-24` | 🟢 |

## Estado Interno
- `LocalStorage['contagem_plus_data_v3']`: payload JSON serializado de `DbData` com `_version`.
- `memoryData` / `transactionData` / `inTransaction`: estado interno em memória da instância `LocalStorageDB`.
- `listeners`: conjunto de callbacks reativos assinados por `useDbSubscribe`.

## Observabilidade
- `CustomEvent('contagem_storage_error')` para falhas de quota; exceção explícita `'CONCURRENCY_CONFLICT'` em colisão de versão OCC. 🟢

## Riscos e Lacunas
- 🔴 **Fragmentação de chaves fora de `DbData`:** backups e migração para Supabase na Fase `02` precisam consolidar explicitamente `contagem_atas_sacramentais`, `contagem_welcome_templates` e preferências locais.
- 🔴 **Limite de `~5MB` do `LocalStorage`:** crescimento contínuo de `sessions`, `records` e snapshots pode atingir `QuotaExceededError` antes da migração para Postgres (`02.03` / `02.05`).

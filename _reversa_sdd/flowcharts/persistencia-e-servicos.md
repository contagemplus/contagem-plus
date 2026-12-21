# Fluxograma — `persistencia-e-servicos` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Leitura via db (LocalStorageDB)"] --> B{"Cache memoryData hidratado?"}
    B -- Nao --> C["Ler localStorage contagem_plus_data_v3"]
    C --> D{"Dados existem?"}
    D -- Nao --> E["seedDemoData() e gravar chave inicial"]
    D -- Sim --> F["Executar migracoes incrementais de colecoes"]
    B -- Sim --> G["Retornar colecao em memoria"]
    H["Mutacao simples (persist)"] --> I{"inTransaction == true?"}
    I -- Sim --> J["Atualizar apenas transactionData em memoria"]
    I -- Nao --> K["Incrementar _version, salvar no LocalStorage e notificar listeners"]
    L["Operacao critica: beginTransaction()"] --> M["Clonar estado em transactionData"]
    M --> N["Aplicar mutacoes e chamar commitTransaction()"]
    N --> O{"_version atual == transactionData._version?"}
    O -- Nao --> P["rollbackTransaction() e lancar CONCURRENCY_CONFLICT"]
    O -- Sim --> Q["Incrementar _version, gravar atomicamente e notificar useDbSubscribe"]
    Q -- QuotaExceededError --> R["Disparar CustomEvent contagem_storage_error"]
```

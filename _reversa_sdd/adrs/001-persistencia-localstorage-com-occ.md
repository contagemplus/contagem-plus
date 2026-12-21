# ADR-001 — Persistência Local-First em `LocalStorage` com Controle Otimista de Concorrência (OCC)

- **Status:** Implementado (Fase `01-LocalStorage`) | **Confiança:** 🟢 CONFIRMADO / 🟡 INFERIDO
- **Evidências:** `lib/storage.ts:62,107-470`

## Contexto
O aplicativo opera inicialmente sem backend relacional conectado (`LocalStorage`), mas realiza operações compostas multi-entidade (como reorganizações de unidades e lançamentos com atualizações relacionadas) sujeitas a edição em múltiplas abas do navegador e limite de quota do navegador.

## Decisão
Adotar uma classe central `LocalStorageDB` (`db`) persistida na chave `contagem_plus_data_v3`, mantendo cache em memória, assinatura reativa (`subscribe` / `useDbSubscribe`), transações (`beginTransaction` / `commitTransaction` / `rollbackTransaction`) e controle otimista de concorrência via campo `_version` (`CONCURRENCY_CONFLICT`), além de evento `contagem_storage_error` para erros de quota.

## Consequências
- **Positivas:** Operações compostas garantem consistência local entre abas e evitam sobrescritas silenciosas em transações.
- **Negativas / Dívida para Fase `02`:** Armazenamento limitado à quota do navegador (~5 MB) e restrito ao dispositivo local até a migração para Supabase Postgres.

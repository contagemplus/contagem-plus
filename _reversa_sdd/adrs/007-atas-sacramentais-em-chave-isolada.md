# ADR-007 — Atas Sacramentais e Templates em Chaves Separadas do `LocalStorage`

- **Status:** Implementado | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `lib/services/sacramental-minutes.ts:5-7,488`, `lib/storage.ts:62`

## Contexto
O módulo de atas sacramentais foi implementado com serviço próprio (`SacramentalMinutesService`) fora da classe `LocalStorageDB`.

## Decisão
Persistir `SacramentalMeetingRecord[]` na chave `'contagem_atas_sacramentais'` e `WelcomeMemberTemplates[]` em `'contagem_welcome_templates'`, sincronizando a UI por meio do evento DOM `'contagem:sacramental-minutes-updated'`.

## Consequências
- **Positivas:** Baixo acoplamento inicial com `DbData`.
- **Negativas / Risco:** Operações de backup, exportação de base ou migração que leiam apenas `contagem_plus_data_v3` ignoram atas e templates se não incluírem explicitamente essas chaves.

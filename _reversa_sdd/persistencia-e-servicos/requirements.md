# Persistência e Serviços (`persistencia-e-servicos`)

> Especificação executável do módulo `persistencia-e-servicos` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Camada central de armazenamento local (`LocalStorageDB`) que gerencia o banco JSON principal `contagem_plus_data_v3` no navegador, tipagem global (`DbData`), seed de demonstração, migrações incrementais e assinatura reativa de componentes React (`useDbSubscribe`).

## Responsabilidades
- Centralizar leitura e gravação das coleções de domínio em `DbData` na chave `contagem_plus_data_v3`.
- Manter cache em memória sincronizado com eventos `storage` entre abas (`invalidateCache`).
- Executar seed inicial (`seedDemoData`) e migrações incrementais para dados legados sem todas as coleções.
- Fornecer transações atômicas em memória com controle de concorrência otimista (OCC via `_version`).
- Notificar assinantes React via `useDbSubscribe`.

## Regras de Negócio
- Todas as entidades principais listadas em `DbData` (`users`, `stakes`, `units`, `groups`, `members`, `sessions`, `records`, `unitProfiles`, `stakeOrganizations`, `stakeCallings`, `stakeAssignments`, `stakeCouncilMeetings`, `stakeCouncilSchedules`, `stakeSpeakingPrograms`, `stakeSpeakingAssignments`, `stakeConferences`, `stakeConferenceSessions`, `stakeConferenceSessionSpeakers`, `conferenceAssignments`, `conferenceAttendances`, `stakeConferenceTransmissions`, `stakeConferenceContents`, `stakeMissionCoordinations`, `stakeSumoProfiles`, `missionaryCoordinationMeetings`, `missionaryCoordinationStatuses`, `missionaryActions`, `unitCallings`, `stakeLeadershipCallings`, `retroactivePermissions`, `userAccounts`, `userInvites`, `passwordResetTokens`, `families`, `unitReorganizations`, `unitConferences`, `stakeIndicatorSettings`, `conferenceConfirmationForms`, `conferenceConfirmationResponses`) residem em `contagem_plus_data_v3` (`lib/storage.ts`, `lib/types.ts`). 🟢
- Quando `contagem_plus_data_v3` não existe no `LocalStorage`, o banco executa `seedDemoData()` automaticamente na primeira inicialização (`lib/storage.ts`). 🟢
- Toda gravação fora de rollback incrementa `_version` e valida conflito de versão com o valor persistido no `LocalStorage`, lançando `CONCURRENCY_CONFLICT` quando outra aba gravou antes (`lib/storage.ts:395-415`). 🟢
- Erros de armazenamento por limite do navegador (`QuotaExceededError`) disparam `CustomEvent('contagem_storage_error')` para aviso ao usuário (`lib/storage.ts:417-425,466`). 🟢
- No legado, `SacramentalMeetingRecord` (`contagem_atas_sacramentais`), `WelcomeMemberTemplates` (`contagem_welcome_templates`), preferências de notificação e overrides de guias/mordomias vivem fora de `DbData` (`_reversa_sdd/data-dictionary.md:17-24`); o stakeholder confirmou em 2026-12-16 (`questions.md#pergunta-3`) que **atas e templates devem ser unificados no backup único do sistema (`01.10`/`02.05`) e usar controle otimista em edições simultâneas (`02.07`)**. 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Inicializar `LocalStorageDB` com cache em memória, seed e migrações incrementais | Must | Leitura inicial em navegador limpo retorna estrutura `DbData` completa e tipada |
| RF-02 | Prover operações CRUD tipadas para todas as coleções de `DbData` | Must | Métodos `get*`, `save*`, `delete*` atualizam `contagem_plus_data_v3` e incrementam `_version` |
| RF-03 | Suportar transações atômicas (`beginTransaction`, `commitTransaction`, `rollbackTransaction`) com OCC | Must | Conflito de `_version` no commit executa rollback e lança `CONCURRENCY_CONFLICT` |
| RF-04 | Notificar assinantes React e invalidar cache em eventos `storage` cross-tab | Should | Alterações locais ou em outra aba disparam re-render via `useDbSubscribe` |
| RF-05 | Exportar/importar base completa para backup local | Should | Backup e restauração preservam coleções e integridade referencial |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Confiabilidade | Controle de concorrência otimista via `_version` e rollback em falha | `lib/storage.ts:386-443` | 🟢 |
| Performance | Cache em memória (`memoryData`) evitando `JSON.parse` repetido por leitura | `lib/storage.ts:107-170` | 🟢 |
| Disponibilidade | Tratamento explícito de `QuotaExceededError` sem crash silencioso | `lib/storage.ts:417-425,466` | 🟢 |

> Inferido a partir do código. Validar limites de tamanho no navegador antes da Fase `02`.

## Critérios de Aceitação

```gherkin
Dado o `LocalStorage` vazio na chave `contagem_plus_data_v3`
Quando o singleton `db` é acessado pela primeira vez
Então `seedDemoData` popula todas as coleções de `DbData` com dados de demonstração sintéticos

Dado uma transação aberta na Aba A enquanto a Aba B grava e incrementa `_version`
Quando a Aba A chama `commitTransaction`
Então `LocalStorageDB` executa `rollbackTransaction` e lança erro `CONCURRENCY_CONFLICT`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Infraestrutura obrigatória de persistência de toda a aplicação |
| RF-04, RF-05 | Should | Sincronização reativa e portabilidade de backup operacional |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/storage.ts` | `LocalStorageDB`, `db`, `beginTransaction`, `commitTransaction`, `rollbackTransaction` | 🟢 |
| `lib/types.ts` | `DbData` e interfaces de domínio | 🟢 |
| `lib/demo-data.ts` | `seedDemoData` | 🟢 |
| `lib/hooks/useDbSubscribe.ts` | `useDbSubscribe` | 🟢 |

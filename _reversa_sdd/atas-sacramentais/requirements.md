# Atas Sacramentais (`atas-sacramentais`)

> Especificação executável do módulo `atas-sacramentais` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia a lavratura, consulta, edição e exportação das atas das reuniões sacramentais da unidade e de seus grupos vinculados, além de templates parametrizados de boas-vindas e catálogo oficial de hinos.

## Responsabilidades
- Persistir e consultar `SacramentalMeetingRecord[]` filtrados por `unitId` e `groupId` (`SacramentalMinutesService`).
- Gerenciar templates de boas-vindas por unidade (`WelcomeMemberTemplatesService`).
- Disponibilizar catálogo `OFFICIAL_HYMNS` (`lib/data/hymns.ts`) e alimentar indicadores sacramentais (`sacramental-indicators.ts`).
- Emitir evento DOM `contagem:sacramental-minutes-updated` após alterações para sincronização de telas e indicadores.
- Integrar com geração de PDF da ata (`lib/export/pdf/templates/sacramental-minute-pdf.tsx`).

## Regras de Negócio
- As atas sacramentais residem em chave isolada `contagem_atas_sacramentais` no `LocalStorage`, fora de `contagem_plus_data_v3` (`lib/services/sacramental-minutes.ts:5`). 🟢
- Templates de boas-vindas residem em `contagem_welcome_templates` e a flag de seed demo por unidade usa `contagem_atas_demo_seeded_v1_<unitId>` (`lib/services/sacramental-minutes.ts:6,488`). 🟢
- A listagem retorna registros ordenados por `date` decrescente e suporta filtro explícito para reunião principal (`groupId === null` → `!a.groupId`) ou grupo vinculado (`a.groupId === groupId`) (`lib/services/sacramental-minutes.ts:23-29`). 🟢
- Cada gravação dispara evento DOM `contagem:sacramental-minutes-updated` (`lib/services/sacramental-minutes.ts:7-13,55`). 🟢
- No legado atual, por viverem fora de `DbData`, as atas sacramentais não participam do OCC (`_version`) nem das transações de `LocalStorageDB` (`_reversa_sdd/adrs/007-atas-sacramentais-em-chave-isolada.md`); o stakeholder confirmou em 2026-12-16 (`questions.md#pergunta-3`) que **devem integrar o backup único do sistema (`01.10`/`02.05`) e ter controle de concorrência otimista em edições simultâneas (`02.07`)**. 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Executar CRUD de atas sacramentais por unidade e escopo (principal vs grupo) | Must | `getAll`, `getById`, `getByDate`, `save` e `delete` respeitam `unitId` e `groupId` |
| RF-02 | Manter templates de boas-vindas parametrizáveis por unidade | Should | `WelcomeMemberTemplatesService.get` retorna defaults completos mesclados com overrides da unidade |
| RF-03 | Fornecer hinos oficiais e dados estruturados para indicadores e PDF | Should | `OFFICIAL_HYMNS` e `sacramental-minute-pdf.tsx` consomem os registros sem inconsistência |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Tolerância a falhas | Leitura tolerante a JSON inválido retornando lista vazia ou defaults | `lib/services/sacramental-minutes.ts:30-32,513-515` | 🟢 |
| Reatividade | Notificação via `CustomEvent` / `Event` no DOM após mutação | `lib/services/sacramental-minutes.ts:7-13` | 🟢 |

> Inferido a partir do código. Validar unificação da chave no plano de backup e migração.

## Critérios de Aceitação

```gherkin
Dado uma unidade com atas gravadas na reunião principal e em um grupo vinculado
Quando `SacramentalMinutesService.getAll(unitId, null)` é chamado
Então apenas as atas da reunião principal (sem `groupId`) retornam ordenadas por data decrescente

Dado um `LocalStorage` sem templates salvos para a unidade
Quando `WelcomeMemberTemplatesService.get(unitId)` é executado
Então retorna os 10 textos padrão de boas-vindas para mudança e novo membro/converso
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Registro oficial semanal de reuniões sacramentais da unidade |
| RF-02, RF-03 | Should | Produtividade na condução da reunião e integração com relatórios |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/sacramental-minutes.ts` | `SacramentalMinutesService`, `WelcomeMemberTemplatesService` | 🟢 |
| `lib/data/hymns.ts` | `OFFICIAL_HYMNS` | 🟢 |
| `lib/analytics/sacramental-indicators.ts` | `isMemberNewConvert`, `isMemberYouth` | 🟢 |
| `lib/export/pdf/templates/sacramental-minute-pdf.tsx` | Template PDF da ata sacramental | 🟢 |
| `app/(app)/unidade/atas/page.tsx` | Listagem e gestão de atas na unidade | 🟢 |

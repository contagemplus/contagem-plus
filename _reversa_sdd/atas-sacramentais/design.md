# Atas Sacramentais (`atas-sacramentais`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `SacramentalMinutesService.getAll` | `(unitId: string, groupId?: string \| null)` | `SacramentalMeetingRecord[]` | Ordenado por `date` DESC (`lib/services/sacramental-minutes.ts:16`) |
| `SacramentalMinutesService.getById` | `(unitId: string, id: string)` | `SacramentalMeetingRecord \| undefined` | `lib/services/sacramental-minutes.ts:35` |
| `SacramentalMinutesService.getByDate` | `(unitId: string, dateStr: string, groupId?: string \| null)` | `SacramentalMeetingRecord \| undefined` | `lib/services/sacramental-minutes.ts:39` |
| `SacramentalMinutesService.save` | `(record: SacramentalMeetingRecord)` | `void` | Grava e dispara `SACRAMENTAL_MINUTES_UPDATED_EVENT` (`lib/services/sacramental-minutes.ts:43`) |
| `WelcomeMemberTemplatesService.get` | `(unitId: string)` | `WelcomeMemberTemplates` | Mescla defaults com `contagem_welcome_templates` (`lib/services/sacramental-minutes.ts:491`) |
| `WelcomeMemberTemplatesService.save` | `(templates: WelcomeMemberTemplates)` | `void` | `lib/services/sacramental-minutes.ts:518` |

## Fluxo Principal
1. As rotas `app/(app)/unidade/atas/*` carregam registros da unidade via `SacramentalMinutesService.getAll`.
2. Na criação (`atas/nova`) ou edição (`atas/[id]/editar`), o formulário estrutura 6 abas (Informações, Abertura, Assuntos, Sacramento, Mensagens, Encerramento) com seleção de hinos de `OFFICIAL_HYMNS` e textos gerados por `WelcomeMemberTemplatesService`.
3. `SacramentalMinutesService.save` atualiza `contagem_atas_sacramentais` com `updatedAt` ISO e dispara `contagem:sacramental-minutes-updated`.
4. Indicadores sacramentais (`sacramental-indicators.ts`) e exportação PDF (`sacramental-minute-pdf.tsx`) consomem os registros atualizados.

## Fluxos Alternativos
- **Seed inicial da unidade:** flag `contagem_atas_demo_seeded_v1_<unitId>` garante execução única do seed demo de atas.
- **Falha de parse ou SSR (`typeof window === 'undefined'`):** retorna `[]` ou templates padrão sem lançar exceção.

## Dependências
- `membros-familias-e-chamados`: membros, faixa etária e status de novo converso.
- `indicadores-e-dados` (`lib/analytics/sacramental-indicators.ts`): `isMemberNewConvert`, `isMemberYouth`.
- `exportacoes-pdf-excel`: `lib/export/pdf/templates/sacramental-minute-pdf.tsx`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Armazenamento isolado em `contagem_atas_sacramentais` fora de `DbData` | `lib/services/sacramental-minutes.ts:5`, `_reversa_sdd/adrs/007-atas-sacramentais-em-chave-isolada.md` | 🟢 |
| Sincronização por `Event` DOM `contagem:sacramental-minutes-updated` em vez de `LocalStorageDB.subscribe` | `lib/services/sacramental-minutes.ts:7-13` | 🟢 |

## Estado Interno
- `LocalStorage['contagem_atas_sacramentais']`
- `LocalStorage['contagem_welcome_templates']`
- `LocalStorage['contagem_atas_demo_seeded_v1_<unitId>']`

## Observabilidade
- `console.error(e)` em falhas de escrita e evento DOM `contagem:sacramental-minutes-updated` em mutações. 🟢

## Riscos e Lacunas
- 🟢 **Unificação no backup e OCC confirmados (`questions.md#pergunta-3`):** no legado `contagem_atas_sacramentais` fica fora de `contagem_plus_data_v3` sem `_version` entre abas; o stakeholder confirmou que atas e templates devem integrar o backup único (`01.10`/`02.05`) e adotar controle de concorrência otimista (`02.07`).
- 🟢 **Ausência confirmada de `QuotaExceededError` unificado:** escrita direta via `localStorage.setItem` em `lib/services/sacramental-minutes.ts:54-58` captura exceções apenas com `console.error(e)` e não dispara `contagem_storage_error`.

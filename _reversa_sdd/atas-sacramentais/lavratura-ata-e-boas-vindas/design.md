# Lavratura de Ata e Boas-Vindas (`atas-sacramentais/lavratura-ata-e-boas-vindas`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `SacramentalMinutesService.save` | `(record: SacramentalMeetingRecord)` | `void` | Upsert por `record.id` (`lib/services/sacramental-minutes.ts:43`) |
| `WelcomeMemberTemplatesService.get` | `(unitId: string)` | `WelcomeMemberTemplates` | `lib/services/sacramental-minutes.ts:491` |
| `WelcomeMemberTemplatesService.save` | `(templates: WelcomeMemberTemplates)` | `void` | `lib/services/sacramental-minutes.ts:518` |

## Fluxo Principal
1. Usuário acessa `/unidade/atas/nova` ou `/unidade/atas/[id]/editar`.
2. Formulário carrega membros da unidade, catálogo `OFFICIAL_HYMNS` e templates via `WelcomeMemberTemplatesService.get(unitId)`.
3. Usuário preenche as 6 abas (`isFastAndTestimony`, desobrigações, apoios, ordenações, boas-vindas, discursantes e hinos).
4. Submissão executa `SacramentalMinutesService.save(record)` gravando em `contagem_atas_sacramentais` e emitindo `SACRAMENTAL_MINUTES_UPDATED_EVENT`.

## Fluxos Alternativos
- **Ata de grupo vinculado:** `record.groupId` é preenchido e a consulta separa atas da reunião principal das do grupo.
- **Visualização e impressão PDF:** `/unidade/atas/[id]` permite leitura formatada e exportação via `sacramental-minute-pdf.tsx`.

## Dependências
- `atas-sacramentais` (`SacramentalMinutesService`, `OFFICIAL_HYMNS`).
- `membros-familias-e-chamados` (seleção de membros).
- `exportacoes-pdf-excel` (`sacramental-minute-pdf.tsx`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Upsert simples por `record.id` sem verificação OCC `_version` | `lib/services/sacramental-minutes.ts:48-55` | 🟢 |

## Estado Interno
- Estado local do editor em React + `contagem_atas_sacramentais` + `contagem_welcome_templates`.

## Observabilidade
- Evento DOM `contagem:sacramental-minutes-updated` notifica painéis inscritos. 🟢

## Riscos e Lacunas
- 🟢 **Proteção contra sobrescrita concorrente confirmada (`questions.md#pergunta-3`):** o upsert atual por `id` não possui OCC; o stakeholder confirmou que edições simultâneas na mesma ata devem usar controle de concorrência otimista (`version`/lock) na Fase `02.07` (dívida arquitetural registrada para migração).

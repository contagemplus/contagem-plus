# Lavratura de Ata e Boas-Vindas (`atas-sacramentais/lavratura-ata-e-boas-vindas`)

> Caso de uso aninhado de `atas-sacramentais` (`granularity = hybrid`).

## Visão Geral
Detalha a criação/edição da ata sacramental nas 6 abas canônicas e a geração automática de textos de apoio e boas-vindas para membros transferidos/mudados e novos conversos.

## Responsabilidades
- Estruturar os dados de `SacramentalMeetingRecord` (Informações, Abertura, Assuntos da Ala/Estaca, Sacramento, Mensagens, Encerramento).
- Selecionar hinos de `OFFICIAL_HYMNS` e oradores vinculados a membros.
- Gerar textos de boas-vindas diferenciados por gênero, plural, família e tipo (mudança vs novo membro/converso).
- Emitir visualização e PDF da ata (`sacramental-minute-pdf.tsx`).

## Regras de Negócio
- Templates de boas-vindas possuem duas famílias distintas: mudança de ala (`maleTemplate`, `femaleTemplate`, `pluralTemplate`, `familyTemplate`, `supportTemplate`) e recém-batizados (`convertMaleTemplate`, `convertFemaleTemplate`, `convertPluralTemplate`, `convertFamilyTemplate`, `convertSupportTemplate`) (`lib/services/sacramental-minutes.ts:494-505`). 🟢
- `isFastAndTestimony` altera a estrutura da aba de Mensagens (reunião de jejum e testemunhos sem discursantes fixos) (`lib/types.ts:918-986`). 🟢
- Ao salvar, `updatedAt` é carimbado no cliente com `new Date().toISOString()` e a lista é ordenada por `date` decrescente (`lib/services/sacramental-minutes.ts:29,50-52`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Preencher e salvar ata sacramental com 6 abas e hinos oficiais | Must | Ata salva aparece em `/unidade/atas` e pode ser reaberta em `/unidade/atas/[id]` |
| RF-02 | Aplicar templates de boas-vindas conforme gênero/tipo ou texto customizado da unidade | Should | Texto gerado substitui corretamente placeholders de membro/família |
| RF-03 | Gerar PDF oficial da ata sacramental | Should | Exportação via `sacramental-minute-pdf.tsx` renderiza todas as seções preenchidas |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Consistência | Carimbo temporal ISO automático no salvamento (`updatedAt`) | `lib/services/sacramental-minutes.ts:50-52` | 🟢 |

> Inferido a partir do código. Validar regras de edição concorrente entre múltiplos secretários.

## Critérios de Aceitação

```gherkin
Dado um secretário da Unidade Exemplo 1 editando uma ata com um novo membro batizado
Quando aciona o bloco de boas-vindas para converso
Então o sistema utiliza `convertMaleTemplate`/`convertFemaleTemplate`/`convertFamilyTemplate` conforme o caso

Dado um registro de ata salvo sem `id` existente na base
Quando `SacramentalMinutesService.save` é executado
Então o registro é adicionado à coleção e o evento `contagem:sacramental-minutes-updated` é disparado
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Caso de uso principal do módulo de atas |
| RF-02, RF-03 | Should | Apoio direto à condução dominical e arquivamento |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/sacramental-minutes.ts` | `SacramentalMinutesService.save`, `WelcomeMemberTemplatesService` | 🟢 |
| `app/(app)/unidade/atas/nova/page.tsx` | Criação de ata sacramental | 🟢 |
| `app/(app)/unidade/atas/[id]/editar/page.tsx` | Edição de ata sacramental | 🟢 |
| `lib/export/pdf/templates/sacramental-minute-pdf.tsx` | Renderização PDF da ata | 🟢 |

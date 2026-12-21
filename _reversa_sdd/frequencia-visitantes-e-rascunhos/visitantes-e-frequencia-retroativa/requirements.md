# Visitantes e Frequência Retroativa (`frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa`)

> Caso de uso aninhado de `frequencia-visitantes-e-rascunhos` (`granularity = hybrid`).

## Visão Geral
Gerencia a inclusão de visitantes (anônimos ou identificados como amigos da Igreja) na frequência sacramental e a emissão/uso de links retroativos autorizados pela Estaca para preenchimento de domingos passados pendentes.

## Responsabilidades
- Registrar `visitorsCount` e `identifiedVisitorIds` vinculados a membros `isFriendOfChurch` na `AttendanceSession`.
- Apurar domingos pendentes sem lançamento nas últimas 26 semanas (`getPendingSundaysForUnit`).
- Emitir token de liberação retroativa (`createRetroactiveLink`) com mensagem formatada para WhatsApp.
- Listar o status de cumprimento das permissões emitidas (`listRetroactivePermissions`).

## Regras de Negócio
- Sessões com `status === 'completed'` ou `status === 'no_meeting'` (ou com registros) não aparecem como domingos pendentes (`lib/services/retroactive-attendance.ts:43-49`). 🟢
- `createRetroactiveLink` exige unidade existente e `targetSunday` obrigatoriamente em domingo (`sundayDate.getDay() !== 0` lança erro) (`lib/services/retroactive-attendance.ts:87-96`). 🟢
- O link gerado aponta para `/unidade/frequencia/nova?date=<targetSunday>&retroativo=true&unitId=<unitId>&token=<token>` e cria `RetroactivePermission` com `status: 'active'` (`lib/services/retroactive-attendance.ts:101-117`). 🟢
- Visitantes identificados em `identifiedVisitorIds` são compatibilizados com `visitorsCount` para evitar dupla contagem nos indicadores (`_reversa_sdd/data-dictionary.md:83`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Permitir contagem numérica e vinculação nominal de visitantes na sessão | Must | `visitorsCount` e `identifiedVisitorIds` persistem na `AttendanceSession` |
| RF-02 | Listar domingos pendentes das últimas 26 semanas de uma unidade | Should | Domingos com `completed` ou `no_meeting` são omitidos da lista |
| RF-03 | Emitir link retroativo com token e mensagem WhatsApp | Should | `RetroactivePermission` é salva no `db` e `whatsappUrl` contém o link completo |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Validação | Rejeição explícita de data não-domingo antes de criar permissão | `lib/services/retroactive-attendance.ts:93-96` | 🟢 |

> Inferido a partir do código. Validar política de expiração automática de tokens retroativos.

## Critérios de Aceitação

```gherkin
Dado uma unidade que não registrou frequência no último domingo
Quando `getPendingSundaysForUnit` é executado
Então o último domingo aparece na lista com o rótulo "Último domingo"

Dado uma solicitação de `createRetroactiveLink` com `targetSunday` em uma segunda-feira
Quando o serviço valida a data
Então lança erro "A data selecionada precisa ser um domingo." sem gravar permissão
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Visitantes compõem a participação total e o acompanhamento missionário |
| RF-02, RF-03 | Should | Fluxo administrativo da Estaca para regularizar domingos atrasados |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/retroactive-attendance.ts` | `getPendingSundaysForUnit`, `createRetroactiveLink`, `listRetroactivePermissions` | 🟢 |
| `lib/types.ts` | `AttendanceSession`, `RetroactivePermission` | 🟢 |

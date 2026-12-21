# Visitantes e Frequência Retroativa (`frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getPendingSundaysForUnit` | `(unitId: string, limitWeeks?: number)` | `PendingSundayOption[]` | Padrão `limitWeeks = 26` (`lib/services/retroactive-attendance.ts:27`) |
| `createRetroactiveLink` | `(input: { stakeId, unitId, targetSunday, reason, originUrl? })` | `GeneratedRetroactiveLinkResult` | `lib/services/retroactive-attendance.ts:79` |
| `listRetroactivePermissions` | `(stakeId: string)` | `RetroactivePermissionItem[]` | `lib/services/retroactive-attendance.ts:150` |

## Fluxo Principal
1. Na chamada dominical, o usuário registra `visitorsCount` e/ou seleciona visitantes identificados (`identifiedVisitorIds`).
2. Na área da Estaca (`/estaca/gestao/frequencia-retroativa`), `getPendingSundaysForUnit` percorre até 26 domingos retroativos verificando `db.getSessionByDate`.
3. O líder da Estaca seleciona um domingo pendente, informa `reason` e chama `createRetroactiveLink`, que persiste `RetroactivePermission` e gera link direto e URL `api.whatsapp.com/send`.
4. `listRetroactivePermissions` cruza permissões gravadas com `db.getSessionByDate` para indicar `isCompleted`.

## Fluxos Alternativos
- **Unidade inexistente ou data não-domingo:** `createRetroactiveLink` lança erro antes de chamar `db.saveRetroactivePermission`.

## Dependências
- `persistencia-e-servicos`: `db.getUnit`, `db.getSessionByDate`, `db.getRecordsForSession`, `db.saveRetroactivePermission`, `db.getRetroactivePermissions`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Janela padrão de 26 semanas (~6 meses) na varredura de pendências | `lib/services/retroactive-attendance.ts:25-27` | 🟢 |

## Estado Interno
- Coleção `retroactivePermissions` e campos `visitorsCount` / `identifiedVisitorIds` em `sessions` de `DbData`.

## Observabilidade
- Status de conclusão cruzado dinamicamente em `listRetroactivePermissions` via `isCompleted`. 🟢

## Riscos e Lacunas
- 🟢 **Regra de expiração temporal definida (`questions.md#pergunta-2`):** o tipo `RetroactivePermission` declara `'expired'` (`lib/types.ts:1010`), mas sem implementação automática em `lib/services/retroactive-attendance.ts:101-178` / `lib/storage.ts:2257-2262`; o stakeholder definiu que o link **deve expirar automaticamente após 48h e ao ser marcado como `'used'`** (implementação pendente para `01.03`/`02.04`).

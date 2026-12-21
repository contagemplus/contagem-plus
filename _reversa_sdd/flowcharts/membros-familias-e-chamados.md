# Fluxograma — `membros-familias-e-chamados` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Gestao de Membros, Familias e Chamados"] --> B["Cadastro/Edicao de Member (unitId, ageRange, unitHistory, assignedGroupId)"]
    B --> C{"Transferencia de unidade?"}
    C -- Sim --> D["recordMemberUnitTransfer e handleMemberCallingsOnTransfer"]
    D --> E["Preserva unitHistory historico por periodo"]
    A --> F["Familias (families.ts)"]
    F --> G["Validar sobrenome, vincular FamilyMemberLink (pai/mae/filho/outro) e ordenar"]
    A --> H["Grupos Vinculados (groups.ts)"]
    H --> I["createOrReactivateUnitGroup, validar atribuicao e inativar preservando historico"]
    A --> J["Chamados (callings.ts)"]
    J --> K["seedDefaultCallingsForUnit e ensureMembrosDoSumoGroup"]
    K --> L["Sincronizacao bidirecional UnitCalling <-> UnitProfile.leadership"]
```

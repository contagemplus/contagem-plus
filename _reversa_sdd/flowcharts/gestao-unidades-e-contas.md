# Fluxograma — `gestao-unidades-e-contas` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Gestao da Estaca (/estaca/gestao)"] --> B["Gestao de Contas (account-management.ts)"]
    B --> C["createPendingAccount -> gerar UserInvite (token com expiracao)"]
    C --> D["Usuario ativa conta em /convite/token (ou redefine em /redefinir-senha/token)"]
    A --> E["Reorganizacao de Unidades (unit-reorganization.ts)"]
    E --> F["detectReorganizationFamilyIssues e detectReorganizationAccountIssues"]
    F --> G{"Ha bloqueios ou rascunho?"}
    G -- Rascunho --> H["saveReorganizationDraft"]
    G -- Executar --> I["Adquirir lock contagem_plus_reorg_lock + db.beginTransaction()"]
    I --> J["Transferir membros/familias, gravar unitHistory e avaliar contas"]
    J --> K["db.commitTransaction() + snapshot de auditoria + liberar lock"]
    I -- Erro/Conflito --> L["db.rollbackTransaction() + liberar lock"]
```

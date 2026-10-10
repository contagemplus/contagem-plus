# CONTAGEM+ — DIAGNÓSTICO DE PERMISSÕES E REGRAS DE NEGÓCIO (ETAPA 9)

> **Data de Análise:** Outubro/2026  
> **Status:** Diagnóstico Concluído — 100% de Aderência às Regras Canônicas  
> **Referências:** \`.agents/skills/contagem-plus-core/SKILL.md\`, \`docs/regras_negocio.md\`, \`lib/auth/permissions.ts\`  

---

## 1. Verificação das Regras Eclesiásticas Fundamentais

| Regra de Negócio | Especificação Canônica | Implementação no Código | Status |
| :--- | :--- | :--- | :---: |
| **Isolamento Familiar Rígido** | Não existe família compartilhada entre unidades. Cada família pertence estritamente a uma única unidade (\`unitId\`). | Implementado em \`lib/services/families.ts\` e \`unit-reorganization.ts\`. | 🟢 **Conforme** |
| **Transferência Individual** | A pessoa é removida da família na origem e chega ao destino **sem vínculo familiar**. | Implementado com exclusão de vínculos em \`recordMemberUnitTransfer\` e \`executeUnitReorganization\`. | 🟢 **Conforme** |
| **Transferência Parcial de Família** | Mantém os que ficam na família original na origem; quem sai chega ao destino sem vínculo familiar. | Validado com teste específico \`unit-reorganization.test.ts\`. | 🟢 **Conforme** |
| **Transferência Familiar Completa** | Transfere todos os membros juntos e move a família exclusivamente para a nova unidade. | Exige seleção explícita de todos os integrantes com cancelamento reativo caso um seja desmarcado. | 🟢 **Conforme** |
| **Chamados Locais em Transferência** | Vínculo na origem é removido; chamado permanece aberto/vago (\`isOpen: true\`, \`memberId: undefined\`). Nunca transfere automaticamente. | Implementado em \`unit-reorganization.ts\` e \`callings.ts\`. | 🟢 **Conforme** |
| **Chamados da Estaca (SUMO)** | Pertencem à Estaca e **não são afetados** por transferências de unidade. | Mantidos ativos em \`stake-sumo-profiles.ts\` e \`stake-leadership.ts\`. | 🟢 **Conforme** |
| **Deduplicação de Frequência** | O membro conta apenas uma vez por reunião. Participação total consolida presentes nominais + visitantes + online sem duplicar. | Implementado em \`lib/analytics/consolidated-attendance.ts\` com testes em lote. | 🟢 **Conforme** |

---

## 2. Camada de Permissões e Políticas de Acesso (\`Policies\`)

O arquivo \`lib/auth/permissions.ts\` encapsula as seguintes diretrizes:

- **\`canManageStake\` / \`canExecuteUnitReorganization\`:** Restrito ao papel \`estaca\` (Presidência e Administradores).
- **\`canManageSumo\` / \`canManageGuide\`:** Restrito ao papel \`estaca\`.
- **\`canViewUnit\` / \`canManageUnit\`:** Líder local opera apenas no escopo de sua respectiva unidade (\`user.unitId === targetUnitId\`), com o administrador da estaca possuindo permissão de suporte global.

---

## 3. Diretriz para a Fase Futura de Produção

As regras de negócio e permissões estão totalmente isoladas da interface gráfica. Quando a fase de banco de dados definitivo e autenticação real for iniciada no futuro, as funções de \`Policies\` poderão ser conectadas diretamente a JWT Claims ou RBAC sem necessidade de alterar as telas do Contagem+.

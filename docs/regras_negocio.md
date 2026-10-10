# Contagem+ — Regras de Negócio

## Objetivo

Registrar as principais regras funcionais do aplicativo para manter consistência durante novas implementações.

---

# 1. Unidades

Uma unidade representa:

- Ala;
- Ramo;
- Grupo vinculado.

Regras:

- Dados da unidade devem ser utilizados como fonte única.
- Grupos vinculados não devem gerar duplicidade de membros ou frequência.

---

# 2. Membros

Regras:

- Um membro deve possuir uma identificação única.
- Histórico individual deve permanecer vinculado ao mesmo cadastro.
- Alterações cadastrais não devem apagar histórico.

---

# 3. Frequência

Regras principais:

- Um membro deve contar apenas uma vez por reunião.
- Participação total considera:
  - presentes nominais;
  - visitantes;
  - participantes online.

- Registro deve manter histórico da sessão.

---

# 4. Grupos vinculados

Regras:

- Um grupo pertence a uma unidade responsável.
- O membro pode estar designado ao grupo.
- A consolidação deve respeitar a prioridade:
  1. grupo designado;
  2. unidade principal.

---

# 5. SUMO Conselho

Cada membro do Sumo pode possuir:

- unidade de responsabilidade;
- quórum/bispado relacionado;
- VA;
- RT;
- mordomias;
- acesso ao Guia.

As responsabilidades devem ser configuráveis.

---

# 6. Guia de Atuação

Regras:

- Conteúdos devem possuir uma única fonte.
- Perfis devem apontar para responsabilidades, não duplicar textos.

Um tópico possui:

- categoria;
- código;
- objetivo;
- responsabilidades;
- perguntas;
- ações;
- fonte.

---

# 7. Coordenação Missionária

Regras:

- A programação da reunião deve vir do perfil da unidade.
- Registros devem estar ligados à unidade.
- Anotações devem possuir data.

---

# 8. Permissões

Categorias futuras:

- Administração da Estaca;
- Secretários;
- Membros do SUMO;
- Líderes locais.

Permissões devem ser separadas das regras de negócio.

# 9. Preservação Histórica, Transferências e Reorganizações

Para garantir a integridade dos dados ao longo do tempo, as seguintes diretrizes aplicam-se às alterações de unidades, membros, famílias e chamados:

1. **Renomeação de unidades:** O identificador (ID) da unidade deve ser preservado. O histórico existente não é afetado, pois continua apontando para o mesmo ID.
2. **Desativação ou extinção:** Unidades não devem ser excluídas do armazenamento, mas marcadas como inativas. Os dados históricos permanecem associados à unidade original.
3. **Fusão de unidades:** Unidades de origem são inativadas; cria-se ou mantém-se a unidade de destino. Registros de frequência anteriores à fusão continuam pertencendo às unidades originais.
4. **Divisão de unidades:** A unidade de origem é preservada ou inativada, dependendo do caso. A nova unidade começa a acumular histórico a partir de sua criação.

### 5. Transferência Individual
Quando uma pessoa for transferida da Unidade A para a Unidade B:
- **Remoção da família de origem:** A pessoa é removida da composição da família na Unidade A.
- **Preservação da família original:** A família original é preservada com todos os integrantes restantes, mantendo seu identificador e vínculos internos.
- **Ausência de vínculo no destino:** Não cria uma família na Unidade B nem associa a pessoa automaticamente a outra família. A pessoa chega à nova unidade sem vínculo familiar. A inclusão em família na Unidade B deve ocorrer posteriormente por ação explícita do usuário.
- **Se a família de origem ficar vazia:** É automaticamente excluída do armazenamento.

### 6. Transferência Parcial de Família
Quando apenas alguns integrantes de uma família forem transferidos:
- **Origem:** Mantém a família original na unidade de origem com os integrantes restantes, removendo apenas os membros transferidos.
- **Destino:** Não cria automaticamente uma nova família na unidade de destino nem tenta reconstruir vínculos com base em sobrenomes ou relacionamentos anteriores.
- **Isolamento Rígido:** **Não existe família compartilhada entre unidades.** Cada família pertence estrita e exclusivamente a uma única unidade.
- **Histórico:** Preserva o histórico das transferências conforme as regras existentes.

### 7. Transferência da Família Completa
Quando houver uma operação explícita de transferência de toda a família:
- **Migração em lote:** Transfere todos os seus integrantes para a unidade de destino como uma operação identificável e consistente.
- **Preservação da estrutura:** Preserva a composição familiar, os papéis de parentesco e o responsável familiar (líder).
- **Exclusividade no destino:** A família passa a pertencer exclusivamente à unidade de destino, sem manter cópia ativa na unidade de origem.
- **Sem interpretação retroativa:** A transferência individual sucessiva dos últimos integrantes de uma família **não** deve ser interpretada retroativamente como uma transferência familiar completa.

### 8. Transferência de Líderes e Chamados
Quando uma pessoa que ocupa um chamado de liderança for transferida:
- **Chamados locais da unidade:** Remove seu vínculo ativo com o chamado da unidade de origem. O chamado permanece em aberto com a posição vaga (`isOpen: true`, `memberId: undefined`). Não é atribuído automaticamente a outra pessoa nem transferido para a unidade de destino. O preenchimento posterior ocorre por designação explícita de usuário autorizado.
- **Chamados da Estaca:** Chamados e responsabilidades em nível de Estaca (Módulo SUMO) pertencem à Estaca e permanecem ativos, não sendo liberados por transferências entre unidades da mesma Estaca.
- **Diferenciação:** Chamados eclesiásticos diferenciam-se da liderança familiar.
- **Liderança Familiar:** Se o responsável familiar for transferido e restarem outros membros na unidade de origem:
  - *Restando 1 integrante:* Este assume automaticamente a liderança como responsável único.
  - *Restando múltiplos integrantes:* A liderança familiar permanece vaga/em aberto (`leaderMemberId = ''`), **não** sendo atribuída arbitrariamente a outro integrante. A escolha do novo responsável deve ser feita por ação explícita do usuário.

### 9. Reorganização de Unidades em Lote
O serviço de reorganização distingue claramente:
- Transferência individual;
- Transferência parcial de integrantes familiares (não cria família no destino);
- Transferência explícita de família completa (preserva organização exclusivamente no destino).
Chamados locais de liderança de membros transferidos são desocupados e deixados vagos na unidade de origem.

---

# Diretriz geral

Novas funcionalidades devem reutilizar entidades existentes e evitar criar bases paralelas de informação.

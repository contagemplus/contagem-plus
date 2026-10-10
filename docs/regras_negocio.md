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

# 9. Preservação Histórica e Reorganizações

Para garantir a integridade dos dados ao longo do tempo, as seguintes diretrizes de histórico aplicam-se às alterações de unidades e membros:

1. **Renomeação de unidades:** O identificador (ID) da unidade deve ser preservado. O histórico existente não é afetado, pois continua apontando para o mesmo ID.
2. **Desativação ou extinção:** Unidades não devem ser excluídas do armazenamento, mas marcadas como inativas. Os dados históricos permanecem associados à unidade original.
3. **Fusão de unidades:** Unidades de origem são inativadas; cria-se ou mantém-se a unidade de destino. Registros de frequência anteriores à fusão continuam pertencendo às unidades originais.
4. **Divisão de unidades:** A unidade de origem é preservada ou inativada, dependendo do caso. A nova unidade começa a acumular histórico a partir de sua criação.
5. **Transferência individual:** Diferencia-se o *vínculo cadastral atual* do *vínculo histórico*. O histórico de frequência do membro fica registrado na unidade onde ocorreu. Não deve haver reatribuição retroativa.
   - Integral: A família inteira migra para a nova unidade; vínculos preservados.
   - Parcial (Separação de Residência): O integrante é desvinculado da família original e pode formar uma nova família ou permanecer individualmente na nova unidade.
   - Parcial (Mesma Residência / Famílias Inter-Unidades): A família permanece unida. O sistema adota o conceito de "Família Hospedeira e Vinculada", onde a família pertence administrativamente à unidade de seu Líder Familiar, mas pode ser visualizada como "Somente Leitura" nas unidades dos demais integrantes.
7. **Reorganização de fronteiras:** Mudanças em massa devem manter a rastreabilidade (ex: gerar um registro de reorganização). Indicadores históricos passados **não** devem ser recalculados.
8. **Reorganização com grupos vinculados:** O histórico de participação no grupo e na unidade principal deve ser rastreável. Não reatribuir registros antigos.

**Estratégia Futura (Banco de Dados):**
A persistência deverá manter chaves estrangeiras não anuláveis para as unidades (ativas ou inativas). O banco de dados preservará o estado imutável de eventos passados.

---

# Diretriz geral

Novas funcionalidades devem reutilizar entidades existentes e evitar criar bases paralelas de informação.

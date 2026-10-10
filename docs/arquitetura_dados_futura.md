# Contagem+ — Arquitetura de Dados Futura

## Objetivo

Organizar as principais entidades do aplicativo antes de uma futura migração do armazenamento local para banco de dados.

## Entidades principais

### Unit (Unidade)

Representa uma Ala, Ramo ou Grupo.

Relacionamentos:
- possui membros;
- possui líderes;
- possui programação de reuniões;
- possui informações de coordenação missionária.

---

### Member (Membro)

Representa uma pessoa cadastrada.

Relacionamentos:
- participa de unidades;
- possui histórico de frequência;
- pode possuir responsabilidades no SUMO.

---

### AttendanceSession

Representa uma reunião/frequência registrada.

Relacionamentos:
- pertence a uma unidade;
- possui registros nominais;
- possui visitantes;
- possui observações.

---

### StakeSumoProfile

Representa o perfil de atuação de membros do Conselho da Estaca.

Relacionamentos:
- vinculado a um Member;
- possui unidade/mordomias;
- possui responsabilidades VA/RT;
- possui acesso ao Guia.

---

### GuideTopic

Representa um conteúdo do Guia de Atuação.

Campos principais:
- categoria;
- código;
- título;
- objetivo;
- responsabilidades;
- perguntas;
- ações;
- fonte.

---

### MissionaryCoordination

Representa registros de coordenação missionária.

Relacionamentos:
- pertence a uma unidade;
- possui data;
- possui assuntos tratados;
- possui anotações.

---

## Diretriz de migração futura

A arquitetura atual deve evoluir para separar:

1. Dados administrativos;
2. Dados históricos;
3. Permissões;
4. Conteúdos configuráveis.

Evitar regras importantes apenas no código.

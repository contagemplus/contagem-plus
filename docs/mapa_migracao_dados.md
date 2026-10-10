# Contagem+ — Mapa de Migração de Dados

## Objetivo

Mapear as entidades atuais do aplicativo e preparar uma futura migração para uma arquitetura com banco de dados.

---

# Unit (Unidade)

## Função

Representar Ala, Ramo ou Grupo.

## Campos principais futuros

- id
- nome
- tipo
- endereço
- unidade responsável
- configurações da unidade

## Relacionamentos

Unit possui:
- Members
- AttendanceSessions
- MissionaryCoordination
- UnitProfile

---

# Member (Membro)

## Função

Representar pessoas cadastradas no sistema.

## Campos principais futuros

- id
- nome
- data de nascimento
- contatos
- unidade principal
- informações administrativas

## Relacionamentos

Member possui:
- frequência
- histórico individual
- perfil SUMO quando aplicável
- vínculo a UnitFamily

---

# UnitFamily (Família)

## Função

Agrupar membros que residem na mesma casa, independentemente das unidades que frequentam.

## Campos principais futuros

- id
- nome (geralmente sobrenome)
- unitId (unidade administrativa / hospedeira)
- membros (array de vínculos com papéis como CHEFE, ESPOSO, FILHO)

## Relacionamentos

UnitFamily pertence a:
- Uma Unit (administrativamente ligada ao Líder Familiar)
UnitFamily possui:
- Múltiplos Members (podem frequentar outras unidades de forma cruzada)

---

# AttendanceSession (Frequência)

## Função

Representar registros de reuniões.

## Campos principais futuros

- id
- unitId
- data
- tipo de reunião
- presentes
- visitantes
- observações

---

# StakeSumoProfile

## Função

Representar a atuação dos membros do Sumo Conselho.

## Campos principais futuros

- memberId
- unidade responsável
- quórum/bispado
- VA
- RT
- mordomias
- permissões

---

# GuideTopic

## Função

Representar conteúdos do Guia de Atuação.

## Campos principais futuros

- id
- categoria
- código
- título
- objetivo
- responsabilidades
- perguntas
- ações
- fonte

Observação:
Evitar duplicação de conteúdos. Responsabilidades devem referenciar tópicos únicos.

---

# MissionaryCoordination

## Função

Representar registros de coordenação missionária.

## Campos principais futuros

- id
- unitId
- data
- assuntos tratados
- observações
- participantes

---

# Permissões

Futura entidade:

Permission / Role

Exemplos:

- administrador da estaca
- secretário
- membro do SUMO
- líder local

---

# Ordem sugerida de migração

1. Unit
2. Member
3. Attendance
4. StakeSumoProfile
5. GuideTopic
6. MissionaryCoordination
7. Permissions

---

# Diretriz

Manter regras de negócio separadas dos dados para permitir evolução futura do aplicativo.

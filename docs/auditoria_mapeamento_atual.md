# Auditoria de Mapeamento Atual — Contagem+

## Objetivo

Mapear onde as principais entidades da arquitetura futura já existem no código atual.

## Resultado

## Unit (Unidade)

Localizações encontradas:
- Perfil de unidade
- Serviços de unidades
- Indicadores de unidade
- Coordenação missionária

Observação:
A entidade unidade já é uma referência centralizada em várias áreas.

## Member (Membro)

Localizações encontradas:
- Busca de membros
- Frequência
- Perfil individual
- Relatórios

Observação:
Membro é uma das entidades mais compartilhadas do sistema.

## UnitFamily (Família)

Localizações encontradas:
- lib/services/families.ts
- Perfis de Unidade (Famílias listadas)
- Fluxo de Reorganização (Tratamento de separações de residência)

Observação:
Foi introduzida de forma nativa e inclui o conceito de "Famílias Inter-Unidades" (onde a unidade hospedeira é a do líder familiar).

## Attendance

Localizações encontradas:
- Fluxo de lançamento de frequência
- Exportações
- Indicadores
- Relatórios

Observação:
Existe uma boa separação de serviços relacionados.

## StakeSumoProfile

Localizações encontradas:
- lib/services/stake-sumo-profiles.ts

Possui:
- VA1-VA7
- RT1-RT9
- Mordomias
- Organizações

Observação:
Está alinhado com a arquitetura proposta.

## GuideTopic

Localização:
- lib/services/stake-sumo-guide.ts

Observação:
O conteúdo ainda possui alguns tópicos duplicados (ex.: Mordomia sobre Unidade aparece em mais de um registro).

Recomendação:
Criar uma única fonte de verdade para tópicos do Guia.

## MissionaryCoordination

Localização:
- lib/services/stake-mission-coordination.ts

Possui:
- registros por data;
- unidades;
- assuntos;
- permissões relacionadas.

## Pontos de atenção

1. Padronizar entidades compartilhadas.
2. Evitar duplicação de conteúdos configuráveis.
3. Preparar camada de persistência independente do armazenamento atual.
4. Centralizar permissões.

## Próxima recomendação

Criar um mapa de migração:
- entidades atuais;
- campos;
- relacionamentos;
- possíveis tabelas futuras.

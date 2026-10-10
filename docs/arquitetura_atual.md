# Contagem+ — Arquitetura Atual

## Visão geral
Aplicativo PWA desenvolvido em Next.js para acompanhamento de unidades, membros,
frequência, indicadores e módulos de liderança.

## Principais módulos

### Frequência
- Registro de presença.
- Histórico e consolidação de dados.

### Atas Sacramentais
- Visualização e condução da reunião sacramental em cards independentes por etapa.
- Modo Foco com esmaecimento dos demais cards para leitura no púlpito.
- Alternância para Modo Púlpito (tipografia ampliada com alto contraste).
- Layout mobile-first sem aninhamento de cards (aproveitamento total de margens).
- Geração de PDF padrão e acessível para impressão.

### Membros
- Cadastro e acompanhamento individual.
- Informações administrativas.

### Dados
- Indicadores consolidados.
- Relatórios e análises.

### SUMO Conselho da Estaca
- Perfil dos membros do Sumo Conselho.
- Presidência da Estaca, conselheiros e secretários.
- Mordomias e responsabilidades.
- VA1–VA7 e RT1–RT9.

### Guia de Atuação
- Conteúdo personalizado conforme responsabilidades.
- Mordomias.
- Visão da Área.
- Relatório Trimestral.
- Orientações gerais.
- Administração de conteúdos.

### Coordenação Missionária
- Programação por unidade.
- Informações de dia, horário, local e link.
- Registro de assuntos e anotações.

## Organização de documentação
A documentação do projeto está concentrada na pasta `docs/` e na documentação de design em `lib/design-system/`.

## Próximos cuidados arquiteturais
- Revisar migração de armazenamento local para banco de dados.
- Manter entidades centralizadas.
- Documentar regras de negócio antes de grandes expansões.

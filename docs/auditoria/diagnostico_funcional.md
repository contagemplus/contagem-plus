# CONTAGEM+ — DIAGNÓSTICO FUNCIONAL DE TODOS OS MÓDULOS (ETAPA 4)

> **Data de Análise:** Outubro/2026  
> **Status:** Diagnóstico Concluído com Análise Módulo a Módulo  
> **Total de Páginas Auditadas:** 72 páginas  

---

## 1. Avaliação Funcional da Área da Unidade

### 1.1 Dashboard da Unidade (\`/unidade/dashboard\`)
- **Fluxos:** Leitura de métricas resumidas (presença média, total de membros, novos conversos, frequência do último domingo).
- **Pesquisa e Filtros:** Seletor de período e visualização por trimestres.
- **Estados Vazios e Erros:** Possui Empty State ilustrado quando a unidade não possui dados cadastrados.

### 1.2 Gestão de Membros (\`/unidade/membros\`, \`[id]\`, \`historico\`)
- **Fluxos:** Listagem com paginação e busca instantânea (\`searchMembers\`), visualização de perfil detalhado, linha do tempo histórica de unidades (\`unitHistory\`).
- **Validações:** Validação de telefone brasileiro e máscara de data de batismo com proteção contra datas futuras e anos impossíveis.
- **Integridade:** Nenhum membro é excluído fisicamente do banco de dados (preservação histórica).

### 1.3 Famílias da Unidade (\`/unidade/membros/familias\`)
- **Fluxos:** Criação de família, adição de integrantes, eleição de responsável familiar.
- **Regras:** Isolamento familiar rígido respeitado. Nenhuma família é compartilhada entre unidades distintas.

### 1.4 Chamados e Liderança Local (\`/unidade/membros/chamados\`)
- **Fluxos:** Visualização por organização (Bispado, Sociedade de Socorro, Quórum de Élderes, Moças, Rapazes, Primária, Escola Dominical).
- **Atribuição:** Designação de membros e desocupação de posições.

### 1.5 Frequência Dominical (\`/unidade/frequencia\`, \`[id]\`, \`detalhes\`)
- **Fluxos:** Lançamento de frequência dominical, contagem nominal de membros, registro de visitantes e amigos da igreja.
- **Deduplicação:** Deduplicação nominal certificada (um membro conta apenas uma vez). Suporte a participantes online e presencial.

### 1.6 Indicadores e Dados (\`/unidade/dados\`)
- **Fluxos:** Relatórios estatísticos de retenção, participação por organização e comparativos trimestrais. Exportação em PDF e Excel.

### 1.7 Atas Sacramentais (\`/unidade/atas\`, \`nova\`, \`[id]\`, \`editar\`)
- **Fluxos:** Planejamento da ordem do culto sacramental, modo púlpito ampliado com alto contraste para condução na tribuna, modo foco e exportação para PDF formatado para impressão.

---

## 2. Avaliação Funcional da Área da Estaca

### 2.1 Gestão de Unidades e Reorganização (\`/estaca/gestao/unidades\`, \`reorganizar\`, \`reorganizacoes\`)
- **Fluxos:** Cadastro de alas/ramos/grupos, wizard atômico de reorganização e histórico de transferências passadas.
- **Regras Críticas:** Transferência individual desvincula família; transferência parcial mantém remanescentes na origem; transferência completa migra a família integralmente. Operações transacionais atômicas com OCC.

### 2.2 Sumo Conselho e Liderança da Estaca (\`/estaca/sumo/*\`)
- **Fluxos:** Painel de responsabilidades do Sumo Conselho (VA1-VA7, RT1-RT9), conferências de estaca com sessões de liderança, transmissão e frequência, escalas de discursantes, reuniões e atas do conselho.

### 2.3 Guia de Atuação e Coordenação Missionária (\`/estaca/sumo/guia-atuacao\`, \`coordenacao-missionaria\`)
- **Fluxos:** Consulta e administração de orientações por categoria. Programação e acompanhamento das reuniões de coordenação missionária vinculadas a cada unidade.

---

## 3. Investigação de Sinalizações "Em Breve" e Funcionalidades Planejadas

Foram examinadas todas as ocorrências de menções a "em breve" ou ações bloqueadas nas telas:
1. **Filtros Avançados de Escala:** Botões de ordenação por critérios específicos em telas de escala têm sinalização planejada sem quebrar a navegação principal.
2. **Integrações de Push / Notificação:** Ausentes intencionalmente, pois dependem de backend em nuvem (planejado para etapa futura de banco de dados).
3. **Conclusão:** Não há links quebrados ou rotas sem destino no aplicativo. Todas as 72 rotas renderizam perfeitamente e respondem a cliques.

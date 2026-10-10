# Auditoria de Consistência e Duplicidades — Contagem+

## Objetivo

Verificar possíveis duplicações de estruturas após a evolução do projeto.

---

# 1. Unidades

## Resultado

Não foram encontrados sinais claros de múltiplos modelos principais de unidade.

Estruturas relacionadas:

- perfil de unidade;
- relatórios;
- indicadores;
- coordenação missionária.

## Recomendação

Manter Unit como referência central.

---

# 2. Membros

## Resultado

O conceito de membro é utilizado de forma ampla:

- frequência;
- perfil;
- indicadores;
- SUMO.

## Recomendação

Evitar criação de cadastros paralelos de pessoas.

---

# 3. SUMO

Estruturas encontradas:

- stake-sumo-profiles;
- stake-sumo-guide;
- stake-sumo-home.

## Avaliação

A separação atual faz sentido:

- perfil guarda responsabilidades;
- guia guarda conteúdo;
- home organiza visualização.

---

# 4. Guia de Atuação

## Ponto de atenção

Existe risco de duplicação de conteúdos quando uma mesma orientação aparece em diferentes responsabilidades.

## Recomendação futura

Criar catálogo único:

GuideTopic

e relacionar responsabilidades a ele.

---

# 5. Coordenação Missionária

Estrutura encontrada:

- stake-mission-coordination.

## Avaliação

Está isolada corretamente.

Recomendação:
manter vínculo direto com Unit.

---

# 6. Frequência

Estruturas encontradas:

- fluxo de lançamento;
- salvamento;
- relatórios;
- analytics.

## Avaliação

Separação adequada.

Atenção futura:
manter uma única regra de cálculo de presença.

---

# Conclusão

O projeto não apresenta duplicações estruturais críticas.

Principais pontos de atenção:

1. Centralizar conteúdos configuráveis.
2. Evitar novos modelos paralelos de membro/unidade.
3. Manter regras de negócio separadas dos componentes visuais.

Próximo passo recomendado:
revisão das migrações e preparação de uma camada de dados única.

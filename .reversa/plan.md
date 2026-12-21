# Plano de Exploração Reversa — Contagem+

Versão de referência: commit `5e18644` (`checkpoint-00.02-baseline`)

## Fase 1 — Reconhecimento
- [x] **Scout** — Mapeamento inicial da superfície, dependências e módulos (`_reversa_sdd/inventory.md`, `_reversa_sdd/dependencies.md`, `.reversa/context/surface.json`) ✅

## Fase 2 — Escavação (`Archaeologist`)
- [x] **Archaeologist** — Análise do módulo `auth-e-acesso` ✅
- [x] **Archaeologist** — Análise do módulo `persistencia-e-servicos` ✅
- [x] **Archaeologist** — Análise do módulo `frequencia-visitantes-e-rascunhos` ✅
- [x] **Archaeologist** — Análise do módulo `atas-sacramentais` ✅
- [x] **Archaeologist** — Análise do módulo `membros-familias-e-chamados` ✅
- [x] **Archaeologist** — Análise do módulo `indicadores-e-dados` ✅
- [x] **Archaeologist** — Análise do módulo `exportacoes-pdf-excel` ✅
- [x] **Archaeologist** — Análise do módulo `coordenacao-missionaria` ✅
- [x] **Archaeologist** — Análise do módulo `conferencias-e-formularios-publicos` ✅
- [x] **Archaeologist** — Análise do módulo `sumo-conselho-e-conselho-estaca` ✅
- [x] **Archaeologist** — Análise do módulo `gestao-unidades-e-contas` ✅
- [x] **Archaeologist** — Análise do módulo `notificacoes-e-pwa` ✅
- [x] **Archaeologist** — Análise do módulo `design-system-e-layout` ✅

## Fase 3 — Interpretação
- [x] **Detective** — Fluxos end-to-end, regras de negócio implícitas, máquinas de estado, permissões e ADRs ✅
- [x] **Architect** — Arquitetura atual, diagramas C4, ERD completo e Spec Impact Matrix ✅

## Fase 4 — Geração
- [x] **Writer** — Especificações executáveis (SDD) sem dados pessoais no formato decidido ✅

## Fase 5 — Revisão
- [x] **Reviewer** — Validação cruzada de consistência, escala de confiança e relatório de lacunas ✅ (`8/8` perguntas validadas em `_reversa_sdd/questions.md`)

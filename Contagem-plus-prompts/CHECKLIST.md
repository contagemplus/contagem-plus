# Checklist de acompanhamento — V3 (36 prompts)

Marque somente quando os critérios estiverem validados. Se não aplicável ou bloqueado, registre a justificativa e não marque como concluído. Para migrar o progresso da V1 ou V2, consulte ATUALIZACAO-V3.md e ORDEM.json. Preserve o checklist anterior antes da substituição.

## 00-Preparacao

- [x] 00.01 — Instalação conjunta de skills | commit/evidência: docs/inventario-skills-e-ferramentas.md (29 skills + Gitleaks 8.30.1 + Opengrep 2.1.0 + OWASP ZAP 2.17.1 + .data/ isolado fora do workspace; Git local pendente da etapa 00.02) | pendência: Nenhuma
- [ ] 00.02 — Regras permanentes, Git local e backup | commit/evidência: tag checkpoint-00.02-baseline; .agents/rules/governanca-e-execucao-contagem-plus.md; .gitignore; docs/guia-backup-e-restauracao-local.md; git bundle verificado fora do workspace | pendência: Usuário executar e validar backup manual do LocalStorage (contagem_plus_data_v3) em perfil isolado conforme docs/guia-backup-e-restauracao-local.md antes de marcar concluído

## 01-LocalStorage

- [x] 01.01 — Engenharia reversa inicial | commit/evidência: commits 900dea8, 64d20ac, 1f44f9e, 398bf40, 51b22e5 (_reversa_sdd/ completo: 27 units SDD, OpenAPI 9/9, code-spec-matrix 708 arquivos, confidence-report 96.3%, 8/8 perguntas validadas) | pendência: Nenhuma (dívidas arquiteturais mapeadas em _reversa_sdd/gaps.md para 01.x e 02.x)
- [x] 01.02 — Testes de referência e diagnóstico | commit/evidência: docs/diagnostico-baseline-01.02.md; tests/reference/reference-baseline.test.ts (5/5 pass); tests/reference/browser-e2e-baseline.mjs (4/4 E2E pass); tsc 0 erros; build 72/72 OK; baseline lint 6 erros/10 avisos e test:logic 744/748 (4 falhas pré-existentes documentadas) | pendência: Triar 6 erros ESLint e 4 falhas pré-existentes de test:logic na etapa 01.03
- [x] 01.03 — Bug Hunter — auditoria e correções | commit/evidência: commits 78f37cc, b03343f (tag rollback checkpoint-01.03-pre-fixes); docs/auditoria-bug-hunter-01.03.md; tests/reference/bug-hunter-regressions-01.03.test.ts; 17 grupos REAL_BUG (BH-01..BH-17) + Opengrep offline (566 arquivos) corrigidos; tsc 0 erros; lint 0 erros/10 avisos; test:logic 748/748; test:reference 12/12; build 72/72 OK; test:e2e:local 4/4 OK | pendência: MANUAL_REVIEW sobre visibilidade em tela de /estaca/dados para Sumo Conselheiro (exportações já filtram escopo delegado) e dívidas 02.x documentadas em _reversa_sdd/gaps.md
- [x] 01.04 — Untangle-codebase — refatoração | commit/evidência: commits 0d67bd0, 709eea7, d68b220 (tag rollback checkpoint-01.04-pre-refactor); docs/refatoracao-untangle-01.04.md; SCCs 3→0; lib→UI 1→0; 12 arquivos mortos removidos; lib/storage/* isolado (StorageDriver, keys, migrations, profile-sync); missionary-guided-service (4489→10 LOC barrel + 10 submódulos); contas/atas desduplicados; tsc 0 erros; lint 0 erros/10 avisos; test:logic 748/748 (0 testes alterados); test:reference 12/12; build 72/72 OK; test:e2e:local 4/4 OK | pendência: Getters com escrita sob leitura em lib/storage.ts e chaves locais paralelas preservados de forma intencional por compatibilidade síncrona até 01.10 / 02.05
- [x] 01.05 — Regressões após refatoração | commit/evidência: commit 1d2fb02 (tag rollback checkpoint-01.05-pre-fixes); docs/validacao-regressoes-01.05.md; _reversa_sdd/addenda/01.03-01.05-auditoria-e-refatoracao.md; tests/reference/post-refactor-regressions-01.05.test.ts; tests/reference/browser-mobile-regression-01.05.mjs; auditoria Bug Hunter sobre 90 arquivos da 01.04 (0 REAL_REGRESSION, 3 INTENTIONAL_CHANGE, 11/11 facades preservadas); tsc 0 erros; lint 0 erros/10 avisos; test:reference 18/18; test:logic 748/748; build 72/72 OK; test:e2e:local 4/4 OK; mobile real 17 rotas × 4 viewports (320/360/390/430px) + HighCouncilAccountFields interativo (0px overflow, 0 erros) | pendência: Preservar MANUAL_REVIEW sobre visibilidade em tela de /estaca/dados para Sumo Conselheiro e dívidas 01.10 / 02.x já mapeadas em _reversa_sdd/gaps.md e no adendo Reversa
- [x] 01.06 — UI/UX e identidade visual | commit/evidência: commit 7355c18 (tag rollback checkpoint-01.06-pre-uiux em d9f162b); docs/auditoria-uiux-01.06.md; tests/reference/browser-uiux-audit-01.06.mjs; lib/hooks/useListScrollRestoration.ts; 0 tokens indefinidos, 0 dark:*, 0 cores proibidas, 0 animate-ping/pulse fora de skeletons, 0 caixas de ícone não circulares fora de skeletons; SelectableListItem acessível por Space/Enter; retorno de scroll e filtros em /unidade/frequencia; 0 inputs <16px em mobile nas rotas auditadas; tsc 0 erros; lint 0 erros/10 avisos; test:reference 18/18; test:logic 748/748; build 72/72 OK; test:e2e:local 4/4 OK; mobile 17×4 OK | pendência: Nenhuma (puxador visual 48×24px de AttendanceSummary usa área de toque estendida via ::after; better-writing/better-ui/better-motion/taste-skill não instaladas conforme inventário; menu TopBar sem submenu)
- [x] 01.07 — Skeleton, spinner e estados | commit/evidência: commit a78eb6a (tag rollback checkpoint-01.07-pre-states em 7355c18); docs/auditoria-estados-cls-01.07.md; lib/hooks/useAsyncAction.ts; tests/reference/states-and-async-01.07.test.ts; tests/reference/browser-states-cls-audit-01.07.mjs; DEFAULT_LOADING_DELAY_MS=250ms; 0 animate-spin, 0 progress_activity, 0 animate-pulse cru em app/ e components/; app/error.tsx honesto + app/(app)/error.tsx + app/not-found.tsx MD3 (44px); 5/5 rotas inexistentes/404 sem loading preso e com ação de retorno 44px; prefers-reduced-motion=none; proteção clique duplo sem duplicações (6/6 sessões, 60/60 registros); max CLS 0.0694 (<0.1 em 18/18); tsc 0 erros; lint 0 erros/10 avisos; test:reference 22/22; test:logic 748/748; build 72/72 OK; test:e2e:local 4/4 OK; mobile 17×4 OK; UI/UX 01.06 after OK | pendência: Itens de fontes/CLS de ícone resolvidos em 01.08
- [x] 01.08 — Performance do frontend e dados locais | commit/evidência: tag rollback checkpoint-01.08-pre-perf (a78eb6a); docs/auditoria-performance-01.08.md; tests/reference/performance-storage-01.08.test.ts; tests/reference/browser-perf-audit-01.08.mjs; Roboto self-hosted via next/font/google + Material Symbols estreitada (fontes 4,17MB→654KB, -85%) + box 1em×1em + display=block; formats AVIF/WebP + optimizePackageImports ['motion']; dynamic + mount lazy de ExportStakeIndicatorsSheet, ExportUnitIndicatorsSheet e AttentionMembersSheet; índices O(1) preguiçosos em lib/storage.ts + cache de parse em sacramental-minutes.ts; useDeferredValue + Set/pré-ordenação em listas grandes; #meeting-ata-unit-selector linha única em /unidade/atas; test:logic 177,3s→42,5s (4,18×); busca 600 membros frequencia 122,4→47,5ms (máx 286,9→55,0ms) e membros 139,6→35,3ms (máx 366,7→54,3ms); CLS 01.07 18/18 <0.1 com fonts=loaded (max 0.07227, /unidade/atas 0); tsc 0 erros; lint 0 erros/10 avisos; test:reference 25/25; test:logic 748/748; build 72/72 OK; test:e2e:local 4/4 OK; mobile 17×4 OK | pendência: Limpar dependências não usadas mapeadas (@google/genai, redux, redux-thunk, tapable, @hookform/resolvers, d3-scale, d3-shape) na etapa 01.13; considerar cota ~5MB do localStorage na migração Supabase (fase 02)
- [ ] 01.09 — Responsividade e acessibilidade | commit/evidência: ______ | pendência: ______
- [ ] 01.10 — Integridade, privacidade e segurança local | commit/evidência: ______ | pendência: ______
- [ ] 01.11 — PWA local e experiência offline | commit/evidência: ______ | pendência: ______
- [ ] 01.12 — Auditoria automatizada de segurança local | commit/evidência: ______ | pendência: ______
- [ ] 01.13 — Organização, limpeza e higienização do projeto | commit/evidência: ______ | pendência: ______
- [ ] 01.14 — Fechamento local e preparação da migração | commit/evidência: ______ | pendência: ______

## 02-Migracao

- [ ] 02.01 — Plano de migração com Reversa | commit/evidência: ______ | pendência: ______
- [ ] 02.02 — GitHub privado e integração contínua | commit/evidência: ______ | pendência: ______
- [ ] 02.03 — Supabase — esquema, RLS e dados | commit/evidência: ______ | pendência: ______
- [ ] 02.04 — Autenticação e autorização | commit/evidência: ______ | pendência: ______
- [ ] 02.05 — Persistência e migração de registros | commit/evidência: ______ | pendência: ______
- [ ] 02.06 — Sincronização offline e concorrência | commit/evidência: ______ | pendência: ______
- [ ] 02.07 — Integridade transacional, concorrência e idempotência | commit/evidência: ______ | pendência: ______
- [ ] 02.08 — Vercel Preview e configuração segura | commit/evidência: ______ | pendência: ______

## 03-Pos-deploy

- [ ] 03.01 — Reversa e regressões da arquitetura integrada | commit/evidência: ______ | pendência: ______
- [ ] 03.02 — Auditoria de segurança — banco, API e sessão | commit/evidência: ______ | pendência: ______
- [ ] 03.03 — Uploads, limites e prevenção de abuso | commit/evidência: ______ | pendência: ______
- [ ] 03.04 — Performance de API e banco — N+1 | commit/evidência: ______ | pendência: ______
- [ ] 03.05 — Performance integrada e experiência de carregamento | commit/evidência: ______ | pendência: ______
- [ ] 03.06 — Infraestrutura, backup e monitoramento | commit/evidência: ______ | pendência: ______
- [ ] 03.07 — PWA, design e validação mobile após integração | commit/evidência: ______ | pendência: ______
- [ ] 03.08 — Teste de carga com k6 | commit/evidência: ______ | pendência: ______
- [ ] 03.09 — Auditoria independente, privacidade e LGPD | commit/evidência: ______ | pendência: ______
- [ ] 03.10 — Auditoria automatizada de segurança integrada | commit/evidência: ______ | pendência: ______
- [ ] 03.11 — Segurança dos agentes, skills e provedores de IA | commit/evidência: ______ | pendência: ______
- [ ] 03.12 — Revisão final e liberação controlada | commit/evidência: ______ | pendência: ______

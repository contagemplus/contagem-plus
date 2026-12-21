# Contagem+ — guia de execução V3 (36 prompts)

Ambiente: Antigravity com Gemini 4 Neon High. Execute um prompt por vez, na ordem numérica. Os prompts são voltados a objetivos e resultados: o agente deve descobrir a implementação consultando o projeto. As regras permanentes de 00.02 aplicam-se a todas as etapas seguintes; as skills citadas podem ser complementadas por outras pertinentes já instaladas. Se uma skill não estiver disponível, use o equivalente registrado no inventário e não finja que a executou.

## Como usar
1. Antes do primeiro prompt, conserve uma cópia local do projeto e dos dados do navegador em local seguro; não envie informações reais a ferramentas externas. O primeiro prompt prepara o conjunto de skills e scanners independentes, sem publicar ou alterar funcionalidades. Mantenha dados reais e credenciais fora do workspace acessível à IA desde antes da instalação.
2. Cole 00.01 e 00.02; confira inventário, regras, Git local e restauração. Reabra sessões se necessário para reconhecer as skills. Não avance se houver bloqueios críticos.
3. Execute 01 integralmente antes de iniciar 02. Use somente dados sintéticos em testes. Git local não equivale a GitHub e não protege o LocalStorage automaticamente.
4. Execute 02 em ambientes separados. Confirme explicitamente ações externas e decisões sobre permissões, novas funcionalidades e dados reais. RLS e autenticação são requisitos prévios à disponibilização.
5. Execute 03 em Preview/staging, não com líderes reais. Libere produção e importe dados reais apenas após aprovação, segurança e governança verificadas. Repita as auditorias pertinentes depois da liberação, sem testes intrusivos em produção.
6. Marque o checklist após conferir os resultados; use os checkpoints, consulte as especificações do Reversa e atualize somente o que mudou entre tarefas. Execute uma etapa por ciclo, com leitura de um prompt por vez; não execute os 36 prompts simultaneamente.

## Decisões e limites
- Autonomia de implementação dentro do escopo; autorização para novos recursos, mudanças de negócio, mudanças visuais profundas, exclusões de funcionalidades, ações destrutivas, serviços pagos/externos e produção.
- Skills prioritárias: Reversa, untangle-codebase, Bug Hunter e Superpowers; design e engenharia conforme inventário. Instalação efetiva e suporte do Bug Hunter no Antigravity ainda devem ser verificados pelo agente. Não há garantia de compatibilidade das demais skills ou do código do Contagem+ sem acesso ao projeto.
- Ferramentas opcionais: k6, Strix, Cloudflare, Doppler/Infisical, Redis, pooler, Figma MCP, referências de design. Não adotar automaticamente; evitar dependências redundantes. Não há etapa de marketing, pagamentos ou SEO comercial. Push/IA/uploads só se existentes ou autorizados. Sem migração para VPS/Neon ou troca de stack sem motivo e aprovação.
- Adaptado do caderno enviado: UX, skeleton, performance, segurança, infraestrutura, PWA, LGPD, modularidade e testes. Reversa, untangle-codebase, Bug Hunter e a divisão da migração são acréscimos solicitados. Itens faltantes nos materiais originais não foram reconstruídos como se fossem fontes verificadas.

## Atualização V1/V2 → V3 e automação

Consulte ATUALIZACAO-V3.md e, se necessário, ATUALIZACAO-V2.md (histórico da versão anterior). Preserve o checklist anterior, commits, relatórios e progresso do executor antes de substituir a pasta. Reconcilie as tarefas por título e evidência, usando o mapa da versão de origem em ORDEM.json; não reaproveite status apenas pelo número. A tarefa de limpeza 01.13 é nova na V3; a antiga 01.13 da V2 passa a ser 01.14. Revalide os requisitos novos das tarefas alteradas que já foram executadas.

Caso exista a skill `contagem-executor`, atualize a ordem para os 36 prompts individuais usando ORDEM.json. Preserve histórico, migre os status e valide antes de retomar. Não trate README, checklist, arquivo de ordem, changelogs ou compilação dos prompts como tarefas executáveis. Bloqueios críticos e aprovações pendentes interrompem o avanço; mantenha paradas entre etapas. Não há garantia de que uma sessão do Antigravity execute toda a fase sem interrupções.

## Ordem de execução

### 00-Preparacao

- [00.01 — Instalação conjunta de skills](00-Preparacao/00.01-instalacao-conjunta-de-skills.md)
- [00.02 — Regras permanentes, Git local e backup](00-Preparacao/00.02-regras-permanentes-git-local-e-backup.md)

### 01-LocalStorage

- [01.01 — Engenharia reversa inicial](01-LocalStorage/01.01-engenharia-reversa-inicial.md)
- [01.02 — Testes de referência e diagnóstico](01-LocalStorage/01.02-testes-de-referencia-e-diagnostico.md)
- [01.03 — Bug Hunter — auditoria e correções](01-LocalStorage/01.03-bug-hunter-auditoria-e-correcoes.md)
- [01.04 — Untangle-codebase — refatoração](01-LocalStorage/01.04-untangle-codebase-refatoracao.md)
- [01.05 — Regressões após refatoração](01-LocalStorage/01.05-regressoes-apos-refatoracao.md)
- [01.06 — UI/UX e identidade visual](01-LocalStorage/01.06-ui-ux-e-identidade-visual.md)
- [01.07 — Skeleton, spinner e estados](01-LocalStorage/01.07-skeleton-spinner-e-estados.md)
- [01.08 — Performance do frontend e dados locais](01-LocalStorage/01.08-performance-do-frontend-e-dados-locais.md)
- [01.09 — Responsividade e acessibilidade](01-LocalStorage/01.09-responsividade-e-acessibilidade.md)
- [01.10 — Integridade, privacidade e segurança local](01-LocalStorage/01.10-integridade-privacidade-e-seguranca-local.md)
- [01.11 — PWA local e experiência offline](01-LocalStorage/01.11-pwa-local-e-experiencia-offline.md)
- [01.12 — Auditoria automatizada de segurança local](01-LocalStorage/01.12-auditoria-automatizada-de-seguranca-local.md)
- [01.13 — Organização, limpeza e higienização do projeto](01-LocalStorage/01.13-organizacao-limpeza-e-higienizacao-do-projeto.md)
- [01.14 — Fechamento local e preparação da migração](01-LocalStorage/01.14-fechamento-local-e-preparacao-da-migracao.md)

### 02-Migracao

- [02.01 — Plano de migração com Reversa](02-Migracao/02.01-plano-de-migracao-com-reversa.md)
- [02.02 — GitHub privado e integração contínua](02-Migracao/02.02-github-privado-e-integracao-continua.md)
- [02.03 — Supabase — esquema, RLS e dados](02-Migracao/02.03-supabase-esquema-rls-e-dados.md)
- [02.04 — Autenticação e autorização](02-Migracao/02.04-autenticacao-e-autorizacao.md)
- [02.05 — Persistência e migração de registros](02-Migracao/02.05-persistencia-e-migracao-de-registros.md)
- [02.06 — Sincronização offline e concorrência](02-Migracao/02.06-sincronizacao-offline-e-concorrencia.md)
- [02.07 — Integridade transacional, concorrência e idempotência](02-Migracao/02.07-integridade-transacional-e-concorrencia.md)
- [02.08 — Vercel Preview e configuração segura](02-Migracao/02.08-vercel-preview-e-configuracao-segura.md)

### 03-Pos-deploy

- [03.01 — Reversa e regressões da arquitetura integrada](03-Pos-deploy/03.01-reversa-e-regressoes-da-arquitetura-integrada.md)
- [03.02 — Auditoria de segurança — banco, API e sessão](03-Pos-deploy/03.02-auditoria-de-seguranca-banco-api-e-sessao.md)
- [03.03 — Uploads, limites e prevenção de abuso](03-Pos-deploy/03.03-uploads-limites-e-prevencao-de-abuso.md)
- [03.04 — Performance de API e banco — N+1](03-Pos-deploy/03.04-performance-de-api-e-banco-n-1.md)
- [03.05 — Performance integrada e experiência de carregamento](03-Pos-deploy/03.05-performance-integrada-e-experiencia-de-carregamento.md)
- [03.06 — Infraestrutura, backup e monitoramento](03-Pos-deploy/03.06-infraestrutura-backup-e-monitoramento.md)
- [03.07 — PWA, design e validação mobile após integração](03-Pos-deploy/03.07-pwa-design-e-validacao-mobile-apos-integracao.md)
- [03.08 — Teste de carga com k6](03-Pos-deploy/03.08-teste-de-carga-com-k6.md)
- [03.09 — Auditoria independente, privacidade e LGPD](03-Pos-deploy/03.09-auditoria-independente-privacidade-e-lgpd.md)
- [03.10 — Auditoria automatizada de segurança integrada](03-Pos-deploy/03.10-auditoria-automatizada-de-seguranca-integrada.md)
- [03.11 — Segurança dos agentes, skills e provedores de IA](03-Pos-deploy/03.11-seguranca-de-agentes-skills-e-provedores-de-ia.md)
- [03.12 — Revisão final e liberação controlada](03-Pos-deploy/03.12-revisao-final-e-liberacao-controlada.md)

## Referências de instalação

- https://github.com/sandeco/reversa
- https://physia.com.br/reversa/ (referência do livro; íntegra não consultada)
- https://github.com/caldoai/skills/blob/main/skills/untangle-codebase/SKILL.md
- https://github.com/codexstar69/bug-hunter
- https://github.com/obra/superpowers
- https://github.com/jakubkrehel/skills
- https://github.com/Owl-Listener/designer-skills
- https://github.com/heydamir/unslop

Verifique instruções atuais e compatibilidade no ambiente.
- https://github.com/gitleaks/gitleaks
- https://github.com/opengrep/opengrep
- https://github.com/zaproxy/zaproxy
- https://github.com/PyCQA/bandit (somente se houver Python relevante)

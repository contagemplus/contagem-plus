# Atualização V2 — 35 prompts

A V2 mantém as tarefas da V1 e acrescenta quatro prompts. A numeração foi ajustada minimamente para garantir que verificações precedam o fechamento ou deploy. O ZIP original permanece intacto.

## Novas tarefas

- 01.12 — Auditoria automatizada de segurança local — `01-LocalStorage/01.12-auditoria-automatizada-de-seguranca-local.md`
- 02.07 — Integridade transacional, concorrência e idempotência — `02-Migracao/02.07-integridade-transacional-e-concorrencia.md`
- 03.10 — Auditoria automatizada de segurança integrada — `03-Pos-deploy/03.10-auditoria-automatizada-de-seguranca-integrada.md`
- 03.11 — Segurança dos agentes, skills e provedores de IA — `03-Pos-deploy/03.11-seguranca-de-agentes-skills-e-provedores-de-ia.md`

## IDs alterados

| V1 | V2 | Tarefa |
|---|---|---|
| 01.12 | 01.13 | Fechamento local e preparação da migração |
| 02.07 | 02.08 | Vercel Preview e configuração segura |
| 03.10 | 03.12 | Revisão final e liberação controlada |

Os demais IDs permanecem iguais. Atenção: 01.12, 02.07 e 03.10 agora são tarefas novas, não equivalentes às antigas. 03.11 também é nova.

## Prompts anteriores reforçados

- V1 00.01 → V2 00.01: Instalação conjunta de skills
- V1 00.02 → V2 00.02: Regras permanentes, Git local e backup
- V1 01.02 → V2 01.02: Testes de referência e diagnóstico
- V1 01.03 → V2 01.03: Bug Hunter — auditoria e correções
- V1 01.10 → V2 01.10: Integridade, privacidade e segurança local
- V1 01.12 → V2 01.13: Fechamento local e preparação da migração
- V1 02.02 → V2 02.02: GitHub privado e integração contínua
- V1 02.03 → V2 02.03: Supabase — esquema, RLS e dados
- V1 02.05 → V2 02.05: Persistência e migração de registros
- V1 02.06 → V2 02.06: Sincronização offline e concorrência
- V1 03.02 → V2 03.02: Auditoria de segurança — banco, API e sessão
- V1 03.04 → V2 03.04: Performance de API e banco — N+1
- V1 03.06 → V2 03.06: Infraestrutura, backup e monitoramento
- V1 03.09 → V2 03.09: Auditoria independente, privacidade e LGPD
- V1 03.10 → V2 03.12: Revisão final e liberação controlada

## Se já começou a execução

1. Faça backup do checklist, do progresso e dos relatórios da V1. Preserve a pasta antiga fora da pasta lida pelo executor.
2. Extraia a V2 em pasta separada, compare e substitua a pasta de prompts somente após reconciliar as tarefas por título e evidência. Não deixe versões duplicadas no caminho de execução.
3. Atualize o executor pela ordem de ORDEM.json; migre status antigos segundo a tabela, mantendo os quatro novos pendentes. Revalide os requisitos novos nas tarefas anteriores já concluídas.
4. Retome a primeira tarefa pendente respeitando a fase atual. Se houver deploy anterior, realize novas verificações em ambiente de teste isolado.

A compatibilidade das ferramentas, a instalação efetiva e os resultados dependem do ambiente do Antigravity e do código do Contagem+; não foram executados nesta preparação. Os scanners complementam, mas não substituem, testes de autorização e revisão humana.

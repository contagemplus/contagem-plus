# Contagem+ — Atualização V3 (36 prompts)

A V3 preserva os 35 prompts da V2 e acrescenta uma tarefa dedicada à limpeza e organização do projeto. O ZIP V2 original permanece intacto.

## Alterações

- 01.13 — Organização, limpeza e higienização do projeto (novo).
- 01.14 — Fechamento local e preparação da migração (antigo 01.13 da V2): verifica as evidências da limpeza e repete as verificações de segurança afetadas.
- 02.02 — GitHub privado e integração contínua: nova conferência de higiene imediatamente antes do primeiro push.
- 02.08 — Vercel Preview e configuração segura: nova conferência dos arquivos efetivamente incluídos no deploy e das regras de exclusão aplicáveis.

README, checklist, ORDEM.json e compilação foram atualizados. ATUALIZACAO-V2.md foi mantido como histórico.

## Correspondência de IDs V2 → V3

| V2 | V3 | Tarefa |
|---|---|---|
| — | 01.13 | Organização, limpeza e higienização do projeto |
| 01.13 | 01.14 | Fechamento local e preparação da migração |

Todos os outros IDs da V2 permanecem iguais. ORDEM.json também contém os mapas V1 → V2, V2 → V3 e V1 → V3.

## Se já iniciou a execução

1. Preserve o checklist, progresso, relatórios e commits existentes; guarde a cópia antiga fora da pasta lida pelo executor.
2. Extraia a V3 em pasta separada. Substitua a pasta de prompts somente após reconciliar os status pelo mapa da versão anterior e pelas evidências.
3. Atualize a skill contagem-executor com ORDEM.json. Mantenha a nova 01.13 pendente. Se 01.14, 02.02 ou 02.08 já foram executados, preserve as evidências e revalide os requisitos acrescentados; não repita operações externas sem autorização.
4. Se já migrou ou fez deploy, faça a higienização e novas verificações em ambiente isolado, sem voltar automaticamente para LocalStorage nem alterar produção.

## Prompt para atualizar a automação

Atualize a skill contagem-executor para utilizar a V3 da pasta Contagem-plus-prompts, com 36 prompts. Consulte README.md, ATUALIZACAO-V3.md, ORDEM.json e CHECKLIST.md. Preserve o progresso e as evidências anteriores e aplique o mapa da versão de origem. A nova 01.13 deve ficar pendente; a antiga 01.13 da V2 agora é 01.14. Revalide os requisitos acrescentados a 01.14, 02.02 e 02.08 quando já executados. Mantenha as regras permanentes, checkpoints Git, especificações do Reversa e paradas entre etapas. Valide a nova ordem sem executar as implementações neste momento.

A estrutura do pacote foi validada; a limpeza do código real, instalação de skills e execução dos testes dependem do Antigravity e não foram realizadas nesta preparação.

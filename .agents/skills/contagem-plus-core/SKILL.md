---
name: contagem-plus-core
description: >-
  Orienta sobre a arquitetura e regras de negócio fundamentais do aplicativo Contagem+.
  Triggers automatically when developing core features, analyzing business rules 
  (units, members, families, attendance, permissions), planning data migrations, 
  or integrating new modules to the Contagem+ Stake Base.
---

# Contagem+ Core: Arquitetura e Regras de Negócio

Esta skill orienta o agente sobre a arquitetura e as regras de negócio do Contagem+. 
O aplicativo (PWA em Next.js) atende necessidades de liderança e acompanhamento de Estacas, Unidades, Membros e Frequência.

## 1. Princípios de Atuação do Agente
- **Referências Documentais (Leia quando necessário):**
  - [Regras de Negócio](file:///c:/Users/Cervantes%20BHZ/Desktop/CONTAGEM%20PLUS/contagem+/docs/regras_negocio.md)
  - [Design System](file:///c:/Users/Cervantes%20BHZ/Desktop/CONTAGEM%20PLUS/contagem+/lib/design-system/README.md)
  - [Plano de Evolução](file:///c:/Users/Cervantes%20BHZ/Desktop/CONTAGEM%20PLUS/contagem+/docs/PLANO_EVOLUCAO_CONTAGEM_PLUS.md)
- **Autonomia Flexível:** As regras desta skill são fortes recomendações para manter o escopo, mas **não são proibições absolutas**. Se o usuário solicitar explicitamente uma mudança de rota (como migrar um banco ou reescrever uma regra), analise os impactos, apresente o plano e **execute se autorizado**, sem bloquear a ação.
- **Fidelidade à Realidade:** Não invente regras que não estejam documentadas ou presentes no código. Havendo lacunas, registre a dúvida e consulte o usuário.
- **Conflito de Skills:** Esta skill local do projeto tem precedência sobre recomendações genéricas de skills públicas.

## 2. Decisão Arquitetural: Persistência Temporária
- Atualmente, o aplicativo utiliza **localStorage** de forma intencional para a fase de desenvolvimento (Base da Estaca).
- **Como agir:** Preserve os serviços atuais (ex: `lib/services`) que encapsulam o localStorage em tarefas comuns, não sugerindo migrações desnecessárias.
- **Ao receber pedido de migração (Ex: Supabase):** Não bloqueie o pedido. Analise a arquitetura de persistência, apresente um plano seguro de migração (com avaliação de dependências e risco aos dados) e solicite autorização para iniciar. Não realize migrações massivas de forma silenciosa.

## 3. Entidades e Regras de Negócio

### A. Estacas, Unidades e Grupos Vinculados
- **Fontes de dados:** Os dados das unidades orientam os fluxos, mas não presuma cegamente que a unidade principal é a *única* fonte exclusiva em 100% dos cenários. Verifique o código.
- **Grupos Vinculados:** Membros vinculados a grupos pertencem a uma unidade responsável. A consolidação estatística respeita a prioridade (1. grupo designado; 2. unidade principal), mas isso não deve impedir a existência do vínculo cadastral simultâneo onde necessário.

### B. Gerenciamento de Membros, Famílias e Transferências
- **Identidade e Histórico:** Cada membro possui uma identificação única. O histórico individual de unidades anteriores (`unitHistory`) e frequência permanece no cadastro imutável.
- **Isolamento Familiar Rígido:** **Não existe família compartilhada entre unidades.** Cada família pertence estritamente a uma única unidade (`unitFamily.unitId`).
- **Transferência Individual:** Ao transferir uma pessoa da Unidade A para a Unidade B (seja avulsa ou em reorganização sem declaração explícita de família):
  - Remove da composição da família na Unidade A. Se restarem outros integrantes, preserva a família na origem; se todos os integrantes tiverem saído (incluindo famílias de 1 única pessoa), a família é excluída do cadastro ativo na origem (mantendo rastreabilidade apenas em histórico e snapshots).
  - A pessoa chega à Unidade B **estritamente sem vínculo familiar** e nenhuma família é criada no destino.
  - Inclusão em família na nova unidade só ocorre por ação explícita posterior do usuário.
- **Transferência Parcial de Família:** Mantém a família original na unidade de origem com os restantes; remove apenas os transferidos; os transferidos chegam ao destino sem vínculo familiar.
- **Transferência de Família Completa (`transferFamilyBetweenUnits` ou reorganização com `explicitFamilyIds`):** Operação explícita e inequívoca que transfere todos os integrantes juntos para a unidade de destino; preserva a composição, os papéis e o responsável familiar; move a família exclusivamente para a unidade de destino sem cópia na origem.
  - *Regra de Ouro da Intenção:* Seleções individuais sucessivas ou seleções em lote de membros NUNCA são interpretadas automaticamente como transferência familiar completa.
  - *Validação de Integridade:* Exige que a família pertença à unidade de origem e que todos os seus integrantes estejam selecionados; caso haja seleção incompleta, a operação é rejeitada integralmente para impedir mutações parciais silenciosas.
  - *Cancelamento Reativo:* Na interface, se algum integrante for desmarcado após a escolha de transferir a família completa, a intenção familiar é imediatamente cancelada.
- **Liderança Familiar:**
  - Se o responsável familiar permanecer na unidade: sua liderança é preservada.
  - Se o responsável familiar for transferido e restar apenas 1 integrante: este assume automaticamente como responsável único.
  - Se o responsável familiar for transferido e restarem múltiplos integrantes: a liderança fica vaga (`leaderMemberId = ''`), **nunca** sendo atribuída arbitrariamente a outro integrante.
- **Chamados e Liderança Eclesiástica:**
  - Transferência de pessoa com chamado local de liderança remove o vínculo na origem, deixando o chamado em aberto/posição vaga (`isOpen: true`, `memberId: undefined`).
  - Nunca transfere automaticamente para a unidade de destino nem reatribui arbitrariamente.
  - Chamados da Estaca (Módulo SUMO) pertencem à Estaca e continuam ativos.

### C. Frequência Dominical
- A regra de ouro é **não inflar números**. A participação total consolida presentes nominais, visitantes e participantes online.
- Diferencie rigorosamente: *Vínculo Cadastral* (a quem o membro pertence) de *Registro de Participação* (onde o membro esteve) e *Consolidação Estatística* (como os gráficos somam os dados sem duplicar).
- A deduplicação obedece ao princípio de que o membro conta apenas uma vez por reunião, mas a implementação exata para painéis deve ser avaliada caso a caso, evitando assumir uma única regra genérica.

### D. Permissões, Papéis e Responsabilidades
A permissão é estruturada separadamente da interface e das regras de negócio, facilitando expansão e migração futura.
- **Admin da Estaca:** Configura unidades, perfis e edita conteúdos oficiais.
- **Secretários da Estaca:** Auxiliam registros e consultas (depende de permissão delegada).
- **Membro do SUMO Conselho:** Visualiza e administra estritamente o que lhe foi delegado (ex: VA1-VA7, RT1-RT9).
- **Líder Local:** Opera e visualiza dados limitados ao escopo de sua unidade.

## 4. Diretrizes Diárias
- **Não** crie bases de dados paralelas, tente reaproveitar entidades.
- Em tarefas de Interface/UI (React, Design System), combine esta skill com as de UI/UX, mantendo a identidade visual estabelecida e respeitando componentes de `components/design-system/`.
- **Layout de Páginas:** O `layout.tsx` pai já fornece `p-4 md:p-6 pb-28 md:pb-8 max-w-5xl mx-auto`. NUNCA adicione `px-2` ou `px-4` na tag raiz de novas páginas ou submódulos; mantenha estritamente `<div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">`.
- **Contraste WCAG AA para Alertas/Âmbar:** NUNCA use texto âmbar sobre fundo translúcido claro (`bg-amber-500/10 text-amber-800`). Use sempre `bg-amber-100 text-amber-950 border-amber-300` (Light) e `dark:bg-amber-950/70 dark:text-amber-200` (Dark).
- **Bottom Sheets:** Todo `AppBottomSheet` fecha automaticamente via botão Voltar físico/gestual do dispositivo (popstate); não substitua ou quebre esse comportamento.
- **Fundo de Ícones (Círculo Perfeito):** NUNCA crie recipientes de ícone quadrados ou retangulares com cantos arredondados (`rounded-xl`, `rounded-lg`). Todo ícone que possuir fundo decorativo DEVE ser um círculo perfeito (`rounded-full`) com o ícone centralizado (`flex items-center justify-center`), preferencialmente utilizando o componente oficial `<IconBadge />`.
- Preserve funcionalidades que não estejam no escopo do ticket/tarefa atual.

# Design System - Contagem+

Este diretório (e o arquivo associado `styles/design-tokens.css`) contém a fundação de tokens visuais do aplicativo Contagem+. 

## Princípio Visual
- 70% cuidado e proximidade (representado pela paleta Primary - Turquesa)
- 30% gestão e análise (representado pela paleta Management - Azul)

## Regras de Implementação

**NUNCA utilize classes arbitrárias ou "Hardcoded Colors".**
Exemplo PROIBIDO:
`bg-[#0D9488]`
`text-[#10B981]`
`p-[16px]`

Sempre utilize os tokens oficiais equivalentes fornecidos pelo sistema:
Exemplo CORRETO:
`bg-primary`
`text-new-member`
`p-4` (que utiliza nossa escala base de 4px)

## Tokens Disponíveis (Resumo)

### Cores de Marca
- **Primary (Turquesa - Base Unidade):** `bg-primary` (`#0D9488`), `text-primary`, `bg-primary-container` (`#CCFBF1`), `text-primary-hover` (`#0F766E`), `text-on-primary` (`#FFFFFF`)
- **Management / Base Estaca (Azul Estaca):** `bg-management` (`#004F92`), `bg-management-container` (`#BBD2EC` - cor secundária da pílula), `bg-management-soft` (`#D3E2F4`), `bg-management-hover` (`#003B6F`), `text-management-deep` (`#002D57`), `text-on-management` (`#FFFFFF`)
  - *Escopo Temático da Estaca (`data-theme="estaca"` / `.theme-estaca`):* Na Base da Estaca (`/estaca`), onde a cor turquesa é utilizada na base da unidade, ela é substituída dinamicamente pelo Azul Estaca (`#004F92`), com a pílula/container secundária em `#BBD2EC`. Na Base da Unidade (`/unidade`), permanece a cor turquesa original.
- **Care (Verde Complementar):** `bg-care`, `text-care`

### Cores Semânticas (Feedback e Acessibilidade WCAG AA)
- **Success:** `bg-success`, `text-success`, `bg-success-container`, `text-success-deep` (alto contraste sobre container)
- **Warning:** `bg-warning`, `text-warning`, `bg-warning-container`, `text-warning-deep` (alto contraste sobre container)
- **Error:** `bg-error`, `text-error`, `bg-error-container`, `text-error-deep` (alto contraste sobre container)
- **Info:** `bg-info`, `text-info`, `bg-info-container`, `text-info-deep` (alto contraste sobre container)
*Nota: Cores semânticas não representam julgamento de pessoas.*

### Cores de Categoria (Acessibilidade Mobile-First)
Para garantir leitura confortável ao sol em telas mobile (contraste >= 4.5:1), o texto sobre recipientes pastel utiliza as variantes `*-deep`:
- **Amigo da Igreja:** `bg-friend-container`, `text-friend-deep` (`#5B21B6`)
- **Novo Membro:** `bg-new-member-container`, `text-new-member-deep` (`#065F46`)
- **Visitante:** `bg-visitor-container`, `text-visitor-deep` (`#92400E`)
- **Atenção:** `bg-attention-container`, `text-attention-deep` (`#9A3412`)

### Superfícies
- `bg-background`
- `bg-surface`
- `bg-surface-container-low`
- `bg-surface-container`
- `bg-surface-container-high`
- `bg-surface-container-highest`

### Tipografia (Mobile-First Fluida via `clamp()`)
Utilize as classes utilitárias semânticas, calibradas automaticamente de mobile (360px) a desktop:
- `.typography-display` (2rem ~ 3rem)
- `.typography-headline` (1.375rem ~ 2rem)
- `.typography-title` (1.125rem ~ 1.25rem)
- `.typography-body` (1rem / 16px)
- `.typography-label` (0.875rem / 14px)
- `.typography-caption` (0.75rem / 12px)

Pesos: `.font-weight-regular`, `.font-weight-medium`, `.font-weight-bold`.

### Outros Tokens
- **Sombras:** `shadow-card`, `shadow-floating`, `shadow-modal`
- **Radius:** `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-full`

### Emblemas e Recipientes de Ícones (`<IconBadge />`)
**REGRA DE OURO:** Todo ícone que possua fundo ou recipiente decorativo **DEVE ser um círculo perfeito** (`rounded-full`) com o ícone rigorosamente centralizado (`flex items-center justify-center`). É **estritamente proibido** criar fundos quadrados ou retangulares com cantos arredondados (`rounded-xl`, `rounded-lg`, `rounded-2xl`, etc.) para ícones. Utilize sempre o componente oficial:
```tsx
import { IconBadge } from '@/components/design-system';

<IconBadge icon="calendar_month" size="md" variant="management" />
```
Tamanhos disponíveis: `xs` (28px), `sm` (32px), `md` (40px), `lg` (48px), `xl` (56px). Variantes semânticas: `management`, `primary`, `care`, `success`, `warning`, `error`, `info`, `amber`, `purple`, `neutral`.

## Motion Design System

O Motion Design System do Contagem+ cria experiências fluidas e ajuda o usuário a compreender o produto através do movimento. O foco é clareza, continuidade, cuidado e confiança.

### Princípios Base
- **Não criar efeitos decorativos:** Todo movimento deve guiar a atenção ou dar feedback.
- **Evitar saltos:** Prevenir elementos "pulando" sem suavidade.
- **Não parecer infantilizado:** Manter a elegância utilizando as curvas de easing padrão (similares ao Material Design 3 e Google apps).
- **Acessibilidade First:** O sistema suporta automaticamente `prefers-reduced-motion`, silenciando animações excessivas.

### Tokens de Motion (`lib/design-system/motion.ts`)

#### Duração (Duration)
- **`fast` (150ms):** Mudanças de cor, hover, focus, interações rápidas.
- **`normal` (250ms):** Cards, menus, tooltips, modais, expansões e bottom sheets.
- **`slow` (400ms):** Mudanças grandes, ilustrações, gráficos.

#### Curvas (Easing)
- **`standard`:** Movimentos comuns (opacidade, movimento genérico).
- **`emphasized`:** Ações cruciais e expansivas.
- **`decelerate`:** Usado para **entradas** (começa rápido, freia de forma suave no final).
- **`accelerate`:** Usado para **saídas** (começa lento, sai rápido da tela).

### Componentes de Motion (`components/design-system/motion-components.tsx`)
Recomendamos o uso dos wrappers prontos baseados em `motion/react`:
- `<FadeIn>`: Opacidade de 0 a 1.
- `<SlideUp>`: Padrão oficial de entrada para Cards (`y: 8 -> 0`, `opacity: 0 -> 1`).
- `<ScaleIn>`: Padrão oficial para Modais/Dialogs (`scale: 0.96 -> 1`, `opacity: 0 -> 1`).
- `<PressFeedback>`: Proporciona uma suave redução de tamanho no toque mobile (`scale: 0.98`) e mudança de fundo em desktop.

### Padrão de Feedback de Ação (Estados)
Ao criar processos demorados (ex: salvar frequência), utilize sempre os três estados sequenciais:
1. **Estado Inicial:** (Ação disponível)
2. **Processando:** (Ex: "Registrando frequência...", uso sutil de skeleton/spinner)
3. **Sucesso/Erro:** (Ex: "Frequência registrada" + transição fade)

### Skeletons (`components/design-system/skeletons.tsx`)
NUNCA mostre apenas um texto "Carregando...". Utilize os componentes oficiais baseados em `animate-pulse`:
- `<SkeletonCard>`: Para grandes blocos ou painéis (ex: dados detalhados).
- `<SkeletonList>`: Para carregamentos de listas de membros, chamadas e turmas.

## UX States (Estados Oficiais)

Os componentes de estado fornecem feedback claro, humano e orientado à solução para o usuário.

### 1. Empty State (`components/design-system/EmptyState.tsx`)
**Uso:** Quando não existem dados em uma lista ou painel (ex: nenhuma frequência registrada).
**Regra:** Evite "Sem dados". Use títulos claros e sugira uma ação quando possível.
**Exemplo de Texto:**
- *Título:* Ainda não existem registros de frequência.
- *Descrição:* Registre uma frequência para acompanhar a evolução da unidade.

### 2. Loading States (`components/design-system/skeletons.tsx`)
**Uso:** Evite apenas a palavra "Carregando...". Use skeletons que imitam a forma final do conteúdo.
- `SkeletonCard`: Para painéis e cartões.
- `SkeletonList`: Para listas (Membros, Frequência).
- `SkeletonPage`: Para o carregamento inicial de telas inteiras.
**Animação:** Eles já utilizam nosso Motion System (padrão `animate-pulse`).

### 3. Error State (`components/design-system/ErrorState.tsx`)
**Uso:** Quando uma operação falha.
**Regra:** Não utilize linguagem técnica. Ofereça uma forma de "Tentar novamente".
**Exemplo de Texto:**
- *Título:* Não foi possível carregar os dados.
- *Descrição:* Verifique sua conexão e tente novamente.

### 4. Success Feedback (`components/design-system/SuccessFeedback.tsx`)
**Uso:** Telas de confirmação após uma ação complexa.
**Exemplo de Texto:** "Frequência registrada com sucesso." (Usa animação sutil `ScaleIn`).

### 5. Toast / Snackbar (`components/design-system/Toast.tsx`)
**Uso:** Feedback rápido que desaparece sozinho. Utiliza a biblioteca `sonner` padronizada com nossos tokens.
**Regra:** Não deve bloquear a tela. Ótimo para "Salvo com sucesso" ou "Alteração realizada".

### 6. Confirm Dialog (`components/design-system/ConfirmDialog.tsx`)
**Uso:** Para ações destrutivas ou importantes (Ex: Excluir frequência, remover membro).
**Regra:** Possui botões claros (Confirmar / Cancelar) e suporte a ações perigosas (`isDestructive={true}`).

### 7. Estados de Formulário
- **Normal:** Borda padrão (`outline-variant`).
- **Focused:** Borda da marca (`primary` ou `secondary`), anel de foco visível.
- **Disabled:** Opacidade reduzida (50%), cursor `not-allowed`.
- **Loading:** Desabilita campos e botões, mostrando spinner no botão de ação.
- **Error:** Borda vermelha (`error`), mensagem descritiva diretamente abaixo do campo.
- **Success:** Borda/ícone verde (opcional, para validação inline).

### 8. Estados de Listas
- **Lista vazia (Sem registros no DB):** Use `<EmptyState>`. Ex: "Nenhum membro encontrado."
- **Lista vazia (Filtro ativo):** Ex: "Nenhuma pessoa corresponde aos filtros aplicados." (Permitir "Limpar filtros").
- **Lista carregando:** Use `<SkeletonList>`.

### 9. Estados de Dados Analíticos (Gráficos)
- **Sem dados suficientes / Poucos registros:** Não exiba um gráfico quebrado ou vazio. Exiba uma mensagem: "Ainda não há registros suficientes para apresentar uma evolução."
- **Dados completos:** Exiba o gráfico normalmente.

### Acessibilidade (A11y)
Todos esses componentes respeitam:
- **Suporte a Teclado:** Focos gerenciados (Modal, Dialog).
- **Contraste Adequado:** Garantido pelos tokens de cor.
- **Aria-Labels:** Propriedades de acessibilidade implementadas.
- **Redução de Movimento:** Aderência automática a `prefers-reduced-motion` herdado da camada de Motion.

## Componentes Visuais Oficiais

### Cards (`components/design-system/cards`)

A biblioteca base de `Cards` do Contagem+ foi desenhada para priorizar o conceito Mobile-First, utilizando superfícies contínuas em vez de excesso de linhas ou divisórias duras (sem parecer uma antiga tabela de administração ou Excel).

#### 1. `<Card>` (O Container Base)
- **O que é:** Um container puro que manipula apenas sombras, bordas, radius (`xl`) e estados interativos (`isClickable`, `isLoading`, `isDisabled`).
- **Uso:** Envolva qualquer bloco customizado que precisa de uma superfície padrão.
- **Interatividade:** Se `isClickable={true}`, ele habilita foco visível acessível, cursor e o micro-movimento do `<PressFeedback>`.
- **Loading:** Passar `isLoading={true}` injeta nosso padrão `<SkeletonCard>` instantaneamente.

#### 2. `<MetricCard>`
- **O que é:** Card específico para métricas pequenas (Ex: total de participantes, metas de retenção).
- **Estrutura Visual:** Um `label` superior, um grande `value` tipográfico e opcionalmente um indicador numérico `trend` de subida ou descida.

#### 3. `<InsightCard>`
- **O que é:** Cartão desenhado para "insights" e comunicações do sistema com o líder, coloridos suavemente por *intents* (`primary`, `info`, `success`, `warning`).
- **O que evitar:** Evite parecer um erro fatal. É um insight para auxiliar o gestor (ex: "3 amigos novos frequentaram mês passado"), portanto, os containers utilizam opacidades baixas (ex: `bg-primary-container/20`) combinados com ícones destacados.

#### 4. `<SectionCard>`
- **O que é:** Container vasto (ocupa mais largura) para agrupar conteúdos complexos em páginas de detalhes.
- **Componentização:** Já inclui o cabeçalho separado visualmente (`title`, `description`, `headerAction`) do `children`. Reduz repetitividade no código das futuras páginas de detalhes de Membro ou Frequência.

### Interação e Categorização (Chips e Botões)

#### Chips (`components/design-system/chips`)
- **`StatusChip`**: Representa estados do ciclo de vida ou categorias vitais (Amigos, Visitantes, Novos Membros, Alertas).
  - *Regra 1*: A variante "member" não existe para evitar redundância na tela.
  - *Regra 2*: O estado de "Acompanhar" usa cor `attention` (laranja suave) ao invés de vermelho fatal, para evitar linguagem negativa.
- **`CategoryChip`**: Para categorização genérica que não exige alerta ou ação imediata (ex: Organizações, Grupos). Usa cores neutras de superfície.
- **`FilterChip`**: Chips interativos que atuam como seletores. Possuem estados normal, selecionado (`primary-container`) e disabled.

#### Buttons (`components/design-system/buttons`)
Todos os botões utilizam `<PressFeedback>` (do Motion System) e áreas de toque com mínimo de 44px de altura.
- **`PrimaryButton`**: Para a ação principal da tela (ex: "Salvar", "Registrar"). Possui raio acentuado (`xl`).
- **`SecondaryButton`**: Ações alternativas (ex: "Cancelar", "Voltar"). Usa tom suave de superfície de alto contraste.
- **`TextButton`**: Ações menores em contexto (ex: "Ver detalhes").
- **`IconButton`**: Botão 100% focado no ícone. A tipagem TypeScript exije estritamente a propriedade `aria-label` para forçar acessibilidade nos leitores de tela.

Todos os botões suportam `isLoading` nativo, que inibe cliques e exibe um spinner rotativo.

### Listas (`components/design-system/lists`)
- **`MemberListItem`**: Exibe um membro de forma compacta (Nome, subtítulo, chips, ações laterais). Regra explícita: não utiliza avatares (foco na clareza e padrão minimalista).
- **`SelectableListItem`**: Desenhado para seleções em lote (como o futuro registro de frequência). A área inteira (o card completo) é clicável no celular.
- **`ListSection`**: Container rápido para agrupar as listas sob um título semântico e descrição, com espaçamentos integrados.

### Bottom Sheets (`components/design-system/sheets`)
- **`AppBottomSheet`**: Padrão oficial de modal para celular. Sobe a partir da parte inferior da tela, ocupando a largura total (`w-full`) e apresentando comportamento contido (máx. `md:max-w-xl`) no desktop. É a solução oficial para filtros, edições rápidas e menus de contexto no Contagem+.

### Cabeçalhos de Navegação (`components/design-system/navigation`)
- **`BackButton`**: Botão de retorno padronizado para ergonomia em dispositivos pequenos (360px+). Utiliza estritamente o ícone `arrow_back` (22px) e o texto conciso "Voltar" com área de toque mínima de 44px (`min-h-[44px]`), tipografia `text-sm sm:text-base font-bold` e suporte automático a `href`, `onClick` ou `router.back()`.
- **`PageHeader`**: Topo principal das telas de primeiro e segundo nível. Exibe o título grande (`typography-headline`), descrição, e acomoda o botão de ação principal da página (ex: "Novo membro"). Adaptado para não quebrar a tela em `360px`.
- **`SectionHeader`**: Divisor horizontal para seções em páginas longas (ex: "Participação recente"). Adiciona hierarquia visual sem o ruído de um "Card" inteiro para títulos.

## Arquitetura de Componentes e Imports

**Regra de Ouro (A partir da V1):**
Todos os novos desenvolvimentos, refatorações ou criações de páginas devem **Obrigatoriamente** importar componentes do diretório `components/design-system`. 

**O que fazer com o antigo `components/ui/`?**
*   **Em telas não migradas:** O legado `components/ui` (que contém componentes antigos como o antigo `Button`, `Card`, e `modal`) pode ser mantido intacto. Ele não deve ser removido até que 100% das páginas do Contagem+ tenham sido migradas para o novo Design System.
*   **Novas telas e refatorações:** Fica **estritamente proibido** fazer auto-import de algo como `import Button from '@/components/ui/Button'`. Você deve sempre apontar para o barrel principal do Design System: `import { PrimaryButton } from '@/components/design-system'`.

### Regras para Linting Futuro
Recomenda-se adicionar um plugin no linter (`eslint-plugin-no-restricted-imports`) futuramente que impeça:
- `import { Button } from '@/components/ui'`
- `import { Card } from '@/components/ui'`

### Dependências Externas (Utilitários Aceitos)
Os únicos recursos que o Design System tem permissão de consumir de fora de sua pasta são:
1. `cn()`: Utilitário do Tailwind-merge, presente em `components/ui/index.tsx`.
2. `MaterialSymbol`: Renderizador de ícones em `components/ui/MaterialSymbol.tsx`.

## Form Controls (Camada V1.1)

A camada de formulários unifica a estrutura, acessibilidade e estilização de campos de entrada, garantindo que `label`, `error`, `helperText` e ícones tenham alinhamentos matematicamente precisos sem uso de cores hardcoded.

- **`Input`**: Campo de texto padrão (suporta ícones à esquerda/direita). Use para textos curtos, números, emails e senhas.
- **`Select`**: Caixa de seleção padrão. Suporta lista nativa de opções. Use para estados, filtros ou seleções únicas (ex: Gênero, Grupo).
- **`Switch`**: Alternância estilo iOS (Toggle). Use para ligar/desligar permissões e configurações (ex: "Visível na Lista de frequência"). Substitui o antigo checkbox estilizado com `peer`.
- **`Checkbox`**: Caixa de seleção padrão com ícone interno de check. Use para seleção de itens em lista ou opções cumulativas.
- **`TextArea`**: Campo para textos longos (auto-resize/multi-linhas). Use para anotações, descrições e observações clínicas/pastorais.
- **`DateInput`**: Campo otimizado para máscaras e entradas de datas. Não contém lógica interna de parsing de datas. Use para Data de Nascimento e Batismo, onde strings nos formatos DD/MM, MM/AAAA e DD/MM/AAAA são esperadas.

## Icons

O Design System conta com o seu próprio encapsulamento para os ícones, centralizando o uso da família Material Symbols.

- **Como importar:** 
  Utilize sempre a exportação oficial do Design System (e não mais do legada `components/ui`):
  \`\`\`tsx
  import { MaterialSymbol } from '@/components/design-system';
  \`\`\`
- **Regras de Uso:** 
  Prefira a versão centralizada. Mantenha as props \`name\`, \`size\` (padrão 24) e \`filled\` em harmonia com a intenção do componente (ex: \`filled={true}\` para estados ativos). O componente garante o carregamento semântico da mesma biblioteca configurada globalmente.

## Care Insights

Insights de Cuidado (\`CareInsight\`) são blocos narrativos que comunicam a situação de frequência ou necessidades de acompanhamento de um membro.

- **Quando utilizar:**
  Use ao invés de textos ou mensagens informais nas visualizações de acompanhamento (como o painel inferior \`MemberProfileSheet\`). Eles substituem blocos "hard coded" que misturavam ícones e descrições cruas. 
- **Diferença entre StatusChip e CareInsight:**
  - O \`StatusChip\` é diminuto, ideal para listagens densas (ex: "Novo" ou "Ativo"), com a função primária de categorização rápida.
  - O \`CareInsight\` é expansivo, focado em contexto de ministração e acompanhamento, descrevendo a situação ("Pessoa sem presença recente. Considere um contato") com ícone descritivo. Ele NÃO deve utilizar linguagem agressiva ("Risco de abandono", "Em perigo"), e deve focar no acompanhamento usando \`intent="attention"\`, \`intent="success"\`, \`intent="info"\` ou \`intent="warning"\`. O \`warning\` deve ser reservado para intervalos longos em vez do uso indiscriminado da cor vermelha forte.

## Padrões App-First (Camada V2.0)

Padrões de interface e interação introduzidos na modernização do projeto-piloto de Membros, trazendo a sensação de aplicativo nativo (iOS/Android) para a PWA:

### 1. Grouped Inset List
**Problema resolvido:** Elimina a fadiga visual de renderizar centenas de cartões isolados (*Card Fatigue*).
**Estrutura padrão:**
- Container: `bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden`
- Item: `<MemberListItem isGrouped={true} showChevron={true} ... />`
- Não utiliza avatares em listagens nominais de membros (princípio de sobriedade e clareza).
- Responde com feedback tátil suave ao toque via `<PressFeedback>`.

### 2. Adaptive Bottom Sheet (`AppBottomSheet`)
**Comportamento responsivo:**
- **Mobile (< 768px):** Gaveta inferior ancorada no rodapé (`rounded-t-2xl`), com cabeçalho limpo e direto, botão de fechamento `[X]` padronizado (`IconButton` com área de toque mínima de 44×44px), fechamento por backdrop e respeito à `safe-area-inset-bottom`.
- **Prevenção de conflito de rolagem:** O arraste vertical arbitrário (`drag="y"`) foi eliminado. O fechamento é acionado exclusivamente pelo botão `[X]` de topo, backdrop ou tecla Escape. A área interna de conteúdo possui rolagem isolada (`overflow-y-auto overscroll-y-contain touch-pan-y`), permitindo percorrer formulários e listas longas sem recolhimento acidental do painel.
- **Tablet / Desktop (≥ 768px):** Transforma-se automaticamente em **Modal Centralizado** (`AppDialog`) simétrico (`md:rounded-2xl md:max-w-xl md:shadow-modal`), eliminando a sensação de "gaveta colada no chão do PC".

### 3. App Search Bar Unificada
**Estrutura:**
- Bloco único integrando campo de busca com ícone de lupa à esquerda;
- Botão instantâneo de limpar `(X)` que surge apenas quando há texto digitado;
- Botão de acionamento de filtros acoplado no mesmo container, exibindo badge numérico quando há filtros ativos;
- Garante área de toque mínima confortável de 44×44px (WCAG 2.5.5).

### 4. Segmented Pill Control (Navegação de Submódulos)
**Uso:** Alternância contextual entre telas irmãs do mesmo módulo (ex: `Membros | Famílias | Chamados`).
**Estrutura:** Barra com container `p-1 bg-surface-container-low rounded-xl border border-outline-variant/30 self-start text-xs font-semibold`, abas táteis com `px-3 py-1.5 rounded-lg` e destaque com sombra suave na aba ativa (`bg-surface text-primary shadow-xs font-bold`).

### 5. Padrão Universal de Espaçamento Lateral e Containers de Página
**Regra Arquitetural Absoluta:**
- O layout global do aplicativo (`app/(app)/layout.tsx`) já fornece o container centralizado e o padding lateral e vertical oficial:
  - Mobile (< 768px): `p-4` (16px de padding lateral e superior)
  - Tablet / Desktop (≥ 768px): `md:p-6` (24px de padding lateral e superior)
  - Largura máxima: `max-w-5xl mx-auto`
- **PROIBIÇÃO:** Nenhuma página ou submódulo deve adicionar classes como `px-2`, `px-4`, `p-4` ou wrappers extras em seu container raiz. Fazer isso duplica o padding lateral (ex: 16px + 8px = 24px no celular), espreme cards, causa quebras de linha e desalinha o conteúdo em relação ao `TopBar`.
- **Estrutura padrão obrigatória para todas as páginas:**
  ```tsx
  <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
    {/* Cabeçalho App-First */}
    {/* Navegação de Submódulos (se aplicável) */}
    {/* Conteúdo da Página */}
  </div>
  ```

### 6. Padrão de Cores para Chamados em Aberto e Líder Familiar
**Problema resolvido:** Replicação fiel das características da tag "Retorno observado" da página de Membros (`StatusChip` com variante `info`): **fundo claro e suave (`bg-info-container`, #E0F2FE)** com **fonte escura e forte (`text-info-deep`, #075985)**, sem inversões indevidas.
- **Chamados e Vagas 'Em Aberto' (Token Info - Retorno Observado):**
  - **Fundo:** `bg-info-container` (`#E0F2FE` — azul suave e claro).
  - **Texto / Ícone:** `text-info-deep` (`#075985` — azul escuro e forte de alto contraste).
  - **Formato:** `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shadow-xs`.
- **Líder da Família (Token Info - Retorno Observado):**
  - **Fundo:** `bg-info-container` (`#E0F2FE`).
  - **Texto / Ícone:** `text-info-deep` (`#075985`).
  - **Botão de seleção de líder:** `bg-info-container text-info-deep ring-2 ring-info/30`.

### 7. Integridade de Dados no Histórico Individual de Presença
- **Regra de Continuidade:** Membros que não possuem histórico explícito de transferência entre unidades pertencem plenamente à sua unidade atual. O timestamp técnico de criação do registro (`createdAt`) não pode truncar as reuniões sacramentais passadas da unidade.
- **Presença Comprovada:** Se um membro possui registros de frequência em sessões anteriores ao seu vínculo formal, os registros verídicos prevalecem e expandem a linha do tempo, garantindo que o histórico reflita com exatidão as participações reais registradas.
- **Concordância Numérica:** A quantidade de domingos elegíveis, presenças e porcentagem apresentada no Resumo do Ano, Mês Anterior e Constância no Período deve coincidir rigorosamente com as sessões renderizadas na linha do tempo.

### 8. Busca e Seleção de Integrantes em Famílias
- **Busca Irrestrita e Progressiva:** Na seleção de candidatos a integrantes, a busca permite encontrar 100% dos membros elegíveis da unidade ativa. A exibição adota carregamento progressivo suave (`displayedCandidates`), eliminando limites estáticos (`slice(0, 15)`) que ocultavam pessoas.
- **Isolamento de Unidade:** Membros pertencentes a outras unidades são estritamente filtrados pelo `unitId` ativo.
- **Transparência de Vínculos:** Membros que já pertencem a outra família são identificados com clareza através de badge de estado neutro (`Família [Sobrenome]`). Ao serem selecionados, um diálogo explícito confirma a transferência sem perdas de histórico individual.

### 9. Cabeçalhos de Seções e Formulários Mobile-First (`SectionLabel`)
- **Problema resolvido:** Títulos de seções que colocavam instruções secundárias ou contadores na mesma linha (`flex items-center justify-between`) quebravam feio no celular (ex: telas de 360px a 390px), espremendo o texto em duas linhas assimétricas.
- **Padrão Oficial:** Empilhamento vertical em coluna (`flex flex-col gap-0.5`).
- **Componente Reutilizável:** `<SectionLabel title="Integrantes da Família (3)" subtitle="Selecione quem é o líder da família" />` em `components/design-system/forms/SectionLabel.tsx`.
- **Regra:** O título permanece em `text-sm font-semibold text-on-surface` e o subtítulo/contador em `text-xs text-on-surface-variant font-medium`. Toda subseção de formulário ou lista em Bottom Sheets deve adotar este padrão.

### 10. Rolagem Horizontal Invisível no Mobile (`no-scrollbar`)
- **Problema resolvido:** Barras de rolagem cinzas nativas do Android/iOS poluindo seletores de abas e períodos com rolagem horizontal (ex: "Últimos 3 meses", "Últimos 6 meses", "Último ano").
- **Padrão Oficial:** Aplicar sempre a classe utilitária `.no-scrollbar` (definida em `globals.css`) no container com `overflow-x-auto`.
- **Benefício:** A rolagem por toque (touch gesture) permanece 100% fluida, porém a barra visual fica totalmente invisível, entregando acabamento idêntico ao de aplicativos nativos.

### 11. Minimalismo Contextual em Listas e Históricos (Eliminação de Redundâncias)
- **Problema resolvido:** Repetição excessiva de tags óbvias em cada item de listas cronológicas (ex: repetir a tag com o nome da unidade "Ala Barreiro" em cada linha de frequência de um membro que sempre pertenceu àquela unidade).
- **Padrão Oficial:** Se o contexto da unidade já está estabelecido na tela/rota ativa, suprima badges redundantes. Mantenha o foco nos dados vitais: data, presença e ações diretas.

### 12. Checklist de Diretrizes para Modernização de Outras Páginas

Ao auditar e evoluir as próximas páginas (**Frequência**, **Indicadores/Dados**, **Início**, **Gestão da Estaca**), siga rigorosamente este checklist de conformidade:

1. **Containers de Página:**
   - Respeitar estritamente o wrapper global: `max-w-5xl mx-auto flex flex-col pb-8 gap-3.5`.
   - **Zero padding lateral duplicado** no container raiz da página (o padding de 16px/24px já é suprido por `layout.tsx`).

2. **Navegação de Submódulos:**
   - Onde houver submódulos irmãos (ex: `Geral | Classes | Histórico`), adotar o **Segmented Pill Control** em container `bg-surface-container-low rounded-xl border border-outline-variant/30`.

3. **Bottom Sheets e Modais:**
   - Utilizar exclusivamente `<AppBottomSheet>`: fechamento por botão `[X]` no topo ou backdrop, sem `drag="y"`, com cabeçalho compacto e rodapé com `safe-area-inset-bottom`.
   - Seções internas de formulário devem usar `<SectionLabel>` com empilhamento vertical.

4. **Chips e Badges Semânticos:**
   - Aplicar sempre tokens `*-container` para fundo (suave) e `*-deep` para fonte (forte).
   - **Proibido inverter badges em dark mode** (`dark:bg-sky-950` / `dark:text-sky-100`). Badges de status mantêm fundo claro suave e tipografia nítida e legível em qualquer iluminação.

5. **Listas Densas e Acordeões:**
   - Usar `Grouped Inset List` para evitar cansaço visual de múltiplos cards soltos (*Card Fatigue*).
   - Acordeões de dois níveis com ícones semânticos de 40×40px e badges com contagem de vagas/pendências.
   - Touch targets de qualquer botão ou ação com no mínimo 44×44px de área de clique.

6. **Terminologia Eclesiástica Oficial:**
   - Na Igreja de Jesus Cristo dos Santos dos Últimos Dias, não se utiliza o termo "pastoral". Utilizar sempre **"ministração"**, **"acompanhamento"** ou descrições diretas e funcionais.



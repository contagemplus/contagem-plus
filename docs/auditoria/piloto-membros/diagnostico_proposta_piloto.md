# CONTAGEM+ — AUDITORIA VISUAL E PROPOSTA DE EVOLUÇÃO APP-FIRST
## Projeto-Piloto: Página de Membros da Unidade (`/unidade/membros`)

> **Data:** 11 de Outubro de 2026  
> **Status:** Diagnóstico Factual Realizado via Edge CDP em 5 Resoluções (Aguardando Aprovação para Implementação)  
> **Resoluções Auditadas:** 360×800 (Compact), 390×844 (Standard), 430×932 (Pro Max), 768×1024 (Tablet), 1440×900 (Desktop)  
> **Evidências Visuais:** 8 capturas de tela armazenadas em `docs/auditoria/piloto-membros/screenshots/`  

---

## 1. Compreensão da Identidade Visual Existente

### O que já está maduro e deve ser preservado:
1. **Paleta de Cores e Proporção Institucional:**
   - **Primary (Turquesa `#0D9488`, container `#CCFBF1`, texto escuro `#065F46`):** Representa cuidado e proximidade comunitária.
   - **Management (Azul Estaca `#2563EB`, container `#DBEAFE`):** Representa governança e organização eclesiástica.
   - **Superfícies (Design Tokens):** Fundo suave `#F8FAFC`, cartões `#FFFFFF`, containers `#F1F5F9` a `#E2E8F0`.
   - **Acessibilidade de Categorias:** Cores pastel com textos de alto contraste (`*-deep`, conformidade WCAG AA >= 4.5:1).
2. **Tipografia Fluida:**
   - Escala com `clamp()` configurada em `styles/design-tokens.css` (`typography-headline`, `typography-title`, `typography-label`, etc.) utilizando a fonte institucional Roboto.
3. **Motion Design:**
   - Curvas de easing e durações (`150ms`, `250ms`, `400ms`) alinhadas ao Material Design 3 e suporte a `prefers-reduced-motion`.
4. **Padrão Sem Avatares:**
   - A decisão arquitetural documentada de não utilizar avatares com fotos ou letras genéricas na listagem geral de membros foi respeitada integralmente, mantendo a sobriedade e o foco na clareza nominal.

---

## 2. Diagnóstico da Página Membros (Estado Atual)

### A. Cabeçalho e Ações da Página
* **Como funciona atualmente:**
  - O `PageHeader` renderiza o título "Membros" e a descrição.
  - No slot de ação, são renderizados **quatro botões empilhados em duas linhas**:
    - Linha 1: `[ Chamados ]` e `[ Famílias ]` (SecondaryButton cinzas)
    - Linha 2: `[ Filtros ]` (SecondaryButton cinza) e `[ + Novo ]` (PrimaryButton turquesa)
* **Problema identificado:**
  - O cabeçalho ocupa quase **140px de altura vertical** antes mesmo de chegar à barra de pesquisa.
  - Em telas móveis de 360px a 390px, essa área densa empurra o início da lista de pessoas para quase a metade da tela, permitindo ver apenas 3 a 4 membros na primeira dobra.
  - Concorrência de hierarquia: `Chamados` e `Famílias` são subseções de navegação do módulo de membros, enquanto `+ Novo` é a ação de criação e `Filtros` é um controle de visualização da lista. Misturá-los em um bloco de botões avulsos prejudica a percepção de aplicativo nativo.

### B. Barra de Busca e Filtros
* **Como funciona atualmente:**
  - Um `<Input>` padrão com ícone de lupa fixo à esquerda.
  - O botão de "Filtros" fica no cabeçalho acima, desconectado do campo de busca.
  - Ao digitar, não há botão "X" para limpar o texto rapidamente com o polegar.
  - As tags de filtros ativos (`ActiveFilterTag`) surgem em uma linha horizontal abaixo do input.
* **Problema identificado:**
  - Em aplicativos modernos (iOS Contatos, Google Contatos, WhatsApp, Airbnb), a busca e o acionador de filtros formam um **bloco único integrado (App Search Bar)**. A separação física atual força o usuário a alternar a atenção entre o topo da tela e o meio da tela.

### C. Listagem de Membros (`MemberListItem` e `MemberRow`)
* **Como funciona atualmente:**
  - Cada membro é um cartão retangular individual (`rounded-xl`, fundo branco, sombra e borda própria).
  - À direita de cada membro há um `Switch` verde que altera o campo `participatesInAttendance`.
  - O item inteiro é clicável para abrir o `MemberProfileSheet`.
* **Problemas identificados:**
  1. **Poluição Visual por Excesso de Cartões ("Card Fatigue"):** Renderizar 180 cartões individuais com sombras e bordas repetitivas gera uma experiência pesada de página web. Aplicativos nativos para iOS e Android utilizam o padrão **Grouped Inset List** (um único container contínuo de superfície limpa, com divisores sutis entre os itens).
  2. **Ambiguidade de Significado do Switch:**
     - O switch à direita é interpretado intuitivamente pelos usuários como um botão para "marcar presença no domingo" ou "ativar/desativar o membro", quando sua função real no Contagem+ é apenas configurar se o membro participa da apuração de frequência.
     - Além disso, colocar um toggle ativo tão próximo da área de clique do cartão gera toques acidentais em telas pequenas de celular.
  3. **Comportamento em Desktop (1440×900):**
     - O cartão estica por 976px de largura. O nome fica na extrema esquerda e o switch fica a quase 700px de distância na extrema direita, gerando um vazio enorme e cansaço visual de rastreamento ocular.

### D. Bottom Sheets (`MemberFilters` e `MemberProfileSheet`)
* **Como funciona atualmente:**
  - O `AppBottomSheet` sobe a partir da base da tela com backdrop blur.
  - No desktop (1440px), o mesmo componente se comporta como um painel flutuante colado no rodapé da tela com largura de 600px e altura de 90vh.
* **Problemas identificados:**
  1. **Ausência de Gestos Mobile:** Não há suporte a fechar por gesto de arrastar para baixo (`drag to dismiss`), que é o comportamento fundamental esperado em um smartphone.
  2. **Experiência Desconexa no Desktop:** Um bottom sheet preso no chão de um monitor widescreen de 24 ou 27 polegadas causa estranheza ergonômica. Em telas grandes, o padrão deve se transformar automaticamente em um Diálogo Modal centralizado (`Dialog/Modal`), com cantos arredondados completos e centralização simétrica.

---

## 3. Proposta de Evolução: Padrão App-First para a Página Membros

Apresentamos uma reestruturação integrada e harmônica, preservando 100% da identidade visual, dos dados e das regras de negócio existentes.

### 3.1 Cabeçalho e Navegação de Seção (Etapa App-First)
1. **Compactação do Topo:**
   - O título "Membros" passa a ter espaçamento otimizado com hierarquia limpa (`typography-headline`).
   - A ação principal da tela é o botão de criação: **`+ Novo`** (PrimaryButton com ícone).
2. **Navegação Integrada de Submódulos (Segmented Pill Bar):**
   - Em vez de botões avulsos competindo no topo, criar uma barra de alternância contextual suave:
     `[ Membros (ativo) | Famílias | Chamados ]`
   - Essa barra de segmentos dá imediatamente a sensação de aplicativo nativo (como as abas superiores do WhatsApp ou do Apple Music), mantendo a navegação entre famílias e chamados a apenas um toque de distância.

### 3.2 Barra de Pesquisa e Filtros Integrada (App Search Bar)
1. **Módulo Unificado de Busca:**
   - O campo de busca passa a incorporar:
     - Ícone de lupa à esquerda.
     - Botão de limpar (ícone "close" suave) que surge automaticamente quando há texto digitado.
     - **Botão de Filtro acoplado no próprio container da busca**, exibindo um badge com a quantidade de filtros ativos (ex.: ícone `tune` ou `filter_list` com círculo turquesa quando ativo).
2. **Chips de Filtros Ativos Dinâmicos:**
   - A linha horizontal de filtros ativos permanece suave, com botão "Limpar todos" quando houver mais de 1 filtro aplicado.

### 3.3 Lista no Padrão Nativo "Grouped Inset List"
1. **Substituição dos 180 Cards Isolados por Superfície Agrupada:**
   - Agrupar os itens em um container de superfície contínua (`bg-surface rounded-2xl border border-surface-container/60 shadow-card`), com divisores sutis (`divide-y divide-surface-container/40`).
   - Isso reduz drasticamente o ruído visual, melhora a rolagem fluida e transmite a sensação de um aplicativo de contatos nativo de alta qualidade.
2. **Ergonomia e Clareza do Item de Membro:**
   - **Nome:** Em destaque (`typography-label font-bold text-on-surface`).
   - **Subtítulo:** Organização, idade e gênero com pontuação sutil (`Sociedade de Socorro • 45 anos • Fem`).
   - **Status de Presença:** Chip compacto com cor semântica pastel (ex: "Presente", "Sem presença recente", "Amigo da Igreja").
   - **Área de Ações da Linha:**
     - Botão de WhatsApp direto (quando houver número válido), com área de toque mínima de 44×44px.
     - Ícone indicador de detalhes (`chevron_right` suave) sinalizando claramente que o toque no card abre o perfil da pessoa.
     - O controle de participação na frequência (`participatesInAttendance`) pode ser mantido de forma mais discreta ou realocado para o painel de perfil e menu de ações rápidas, evitando cliques acidentais e confusão com a chamada dominical.

### 3.4 Bottom Sheets e Modais Responsivos
1. **No Mobile (360px a 430px):**
   - Manter o Bottom Sheet como gaveta inferior, adicionando suporte a gesto de fechar ao puxar o drag handle para baixo.
   - Área de toque confortável, scroll interno contido e botões de ação fixos no rodapé com respeito à safe area inferior.
2. **No Tablet e Desktop (768px e 1440px):**
   - O componente se adapta responsivamente para um **Modal Centralizado** (`max-w-lg md:rounded-2xl shadow-modal`), eliminando a sensação de "gaveta de celular no chão da tela do PC".

---

## 4. Roteiro de Arquivos e Componentes Afetados

A implementação será estritamente controlada e reutilizará o ecossistema existente:

1. [app/(app)/unidade/membros/page.tsx](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/app/(app)/unidade/membros/page.tsx): Reestruturação do layout da página, integração da Search Bar e do seletor segmentado.
2. [components/design-system/lists/MemberListItem.tsx](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/components/design-system/lists/MemberListItem.tsx): Evolução do componente para suportar visual agrupado com divisores nativos.
3. [components/members/MemberRow.tsx](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/components/members/MemberRow.tsx): Refinamento da distribuição de informações e ações da linha.
4. [components/design-system/sheets/AppBottomSheet.tsx](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/components/design-system/sheets/AppBottomSheet.tsx): Adaptação responsiva para modal centralizado em desktop.
5. [components/members/MemberFilters.tsx](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/components/members/MemberFilters.tsx): Ajuste de densidade e layout dos chips de filtro.

---
name: contagem-plus-core
description: >-
  Orienta sobre a arquitetura, regras de negócio e padrões permanentes de UX/UI
  (Material Design 3 + WCAG 2.2 AA) do aplicativo Contagem+. Triggers automatically
  when developing core features, UI pages, components, business rules (units,
  members, families, attendance, permissions), or reviewing visual quality.
---

# Contagem+ Core: Arquitetura, Regras de Negócio e Padrão Visual MD3

Esta skill é a **referência principal** do projeto Contagem+ (PWA em Next.js App Router, React, TypeScript e Tailwind CSS v4). Ela tem **precedência** sobre skills genéricas para preservar a identidade visual e as regras de negócio do aplicativo, **exceto que nenhuma preferência estética pode violar acessibilidade WCAG 2.2 AA**.

---

## 1. Fluxo Obrigatório para Qualquer Tarefa de Interface (UI/UX)

Em toda criação ou alteração visual, siga rigorosamente esta sequência:

1. **Consultar `contagem-plus-core`** (esta skill) e `.agents/rules/design-system-md3.md`.
2. **Analisar componentes existentes** em `components/design-system/` (`StatusChip`, `FilterChip`, `ContactActionButton`, `PrimaryButton`, `SecondaryButton`, `Card`, `MetricCard`, `InsightCard`, `AppBottomSheet`, `AppDialog`, `Input`, `Select`).
3. **Consultar as skills especializadas conforme o papel:**
   - `material-design-3` → cores semânticas, superfícies tonais, hierarquia de componentes.
   - `ui-ux-pro-max` → design system, escala tipográfica e organização visual.
   - `mobile-design` → ergonomia mobile-first (320px–430px), áreas de toque e uso com uma mão.
   - `modern-web-guidance` → APIs modernas de HTML/CSS/DOM, acordeões e acessibilidade nativa.
   - `impeccable` → auditoria estética crítica, redução de ruído visual e refinamento.
   - `accessibility` → contraste WCAG 2.2 AA, teclado, foco, rótulos e semântica.
   - `web-design-guidelines` → revisão final e boas práticas de interface.
4. **Usar exclusivamente tokens semânticos e componentes compartilhados** (nunca combinações arbitrárias de cores).
5. **Implementar preservando regras de negócio e funcionalidades existentes.**
6. **Revisar a interface** com critérios de `impeccable`, `accessibility` e `web-design-guidelines`.
7. **Validar contraste, responsividade (320/360/390/430px), testes automatizados (`npm run test:logic`) e build (`npm run build`)** antes de finalizar.

---

## 2. Identidade Visual e Paleta Semântica (Material Design 3 + WCAG 2.2 AA)

O Contagem+ opera em **tema claro (light-first)** com `color-scheme: light` e `@custom-variant dark (&:where(.dark, .dark *));` em `app/globals.css`.

### Pares Semânticos Obrigatórios (`styles/design-tokens.css`)

Todo container colorido DEVE usar seu par semântico correspondente (`*-container` + `text-on-*-container`):

| Finalidade | Fundo (Token) | Texto (Token) | Referência Hex | Contraste |
|---|---|---|---|---|
| **Ação Principal (Estaca)** | `bg-primary` / `bg-management` | `text-on-primary` | `#004F92` / `#FFFFFF` | 8.33:1 (AAA) |
| **Ação Principal (Unidade)** | `bg-primary` | `text-on-primary` | `#0F766E` / `#FFFFFF` | 5.45:1 (AA) |
| **Informação Azul / Destaque** | `bg-info-container` / `bg-primary-container` | `text-on-info-container` / `text-on-primary-container` | `#E5EDF4` / `#004F92` | 7.02:1 (AAA) |
| **Sucesso / Designado / Concluído** | `bg-success-container` | `text-on-success-container` | `#DCFCE7` / `#166534` | 6.78:1 (AA+) |
| **Atenção / Em aberto / Pendente** | `bg-warning-container` | `text-on-warning-container` | `#FFF4DF` / `#92400E` | 6.82:1 (AA+) |
| **Erro / Não realizada / Crítico** | `bg-error-container` | `text-on-error-container` | `#FEE2E2` / `#B91C1C` | 5.29:1 (AA) |
| **Informação Neutra / Não informado** | `bg-neutral-container` | `text-on-neutral-container` | `#F1F5F9` / `#475569` | 6.90:1 (AA+) |
| **Superfície / Texto Principal** | `bg-surface` | `text-on-surface` | `#FFFFFF` / `#0F172A` | 17.85:1 (AAA) |
| **Superfície / Texto Secundário** | `bg-surface` | `text-on-surface-variant` | `#FFFFFF` / `#475569` | 7.58:1 (AAA) |

### Proibições Permanentes de Cor e Contraste
- **PROIBIDO** usar classes `dark:*` sem que exista um tema escuro completo ativado pela classe `.dark`.
- **PROIBIDO** texto amarelo-claro (`text-amber-200`, `text-amber-300`, `text-amber-400`, `text-yellow-*`) sobre fundo branco ou claro.
- **PROIBIDO** texto verde-claro/fluorescente (`#25D366`, `text-emerald-200`, `text-emerald-300`) sobre fundo claro.
- **PROIBIDO** fundo marrom escuro (`bg-amber-950`) com texto amarelo para tags/avisos em superfícies claras.
- **PROIBIDO** usar `text-outline` (`#94A3B8`) para textos ou ícones informativos sobre fundo branco (use `text-on-surface-variant`).
- **PROIBIDO** comunicar estado exclusivamente por cor — combine sempre cor + texto claro e/ou ícone.
- **Contraste mínimo obrigatório (WCAG 2.2 AA):** ≥ **4.5:1** para texto normal, ≥ **3:1** para texto grande e componentes/bordas essenciais.

---

## 3. Componentes Compartilhados, Tipografia e Mobile-First

### Tags, Badges e Chips
- Use **`<StatusChip />`** para todos os status do sistema:
  - `variant="success"` → Designado, Realizada, Concluído, Efetividade, Ativa e regular.
  - `variant="warning"` → Em aberto, Pendente, Precisam de ajustes, Rascunho, Data transcorrida.
  - `variant="error"` → Não realizada, Erro, Sem reuniões, Crítico.
  - `variant="info"` → Em andamento, Informação, Online.
  - `variant="neutral"` → Não informado, Cancelada, Contagens neutras.
- Use **`<FilterChip />`** para filtros selecionáveis (com `aria-pressed` e contraste de seleção `bg-primary-container text-on-primary-container`).
- Use **`<ContactActionButton />`** para ações de WhatsApp/Telefone (sempre `bg-success-container text-on-success-container`).
- Referência visual interna disponível em `/estaca/design-system`.

### Tipografia e Hierarquia
- Utilize as utilities oficiais (`typography-headline`, `typography-title`, `typography-subtitle`, `typography-body`, `typography-body-sm`, `typography-label`, `typography-caption`) com fonte `Roboto`.
- Evite fontes abaixo de `12px` para conteúdo legível, evite abuso de `UPPERCASE`, e nunca use reticências que escondam informações críticas em mobile.

### Layout Mobile-First (320px, 360px, 390px, 430px)
- **Container raiz obrigatório:** `<div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">` — **NUNCA** adicionar `px-2`/`px-4` na raiz (o `<main>` pai já aplica `p-4 md:p-6`).
- **Áreas de toque:** mínimo `44×44px` (`min-h-[44px]`) em botões, controles e gatilhos de acordeão; `48px` na navegação inferior.
- **Empilhamento responsivo:** quando títulos e botões não couberem lado a lado em `320px–390px`, empilhe verticalmente (`flex-col sm:flex-row`) sem comprimir textos.
- **Fundo de ícones (Círculo Perfeito):** todo ícone com fundo decorativo DEVE usar `rounded-full` centralizado (`flex items-center justify-center`), nunca `rounded-xl` ou `rounded-lg`.
- **Acordeões acessíveis:** nunca colocar heading (`<h3>`) dentro de `<summary>`; use `<h3 className="m-0"><button type="button" aria-expanded={...}>` seguido do conteúdo.
- **Regras Permanentes do `AppBottomSheet`:**
  - Sem barra superior de arraste.
  - Sem fechamento por gesto (`drag`).
  - Sem fechamento por clique no fundo (`backdrop`).
  - Conteúdo com rolagem interna normal (`overflow-y-auto touch-pan-y`).
  - Fechamento pela interface somente pelo botão **X** (além de `Escape` e botão Voltar físico `popstate`).

### Terminologia Oficial
- **NÃO utilizar** os termos "pastoral", "visita pastoral" ou "cuidado pastoral". Usar **"ministração"**, **"acompanhamento"** ou **"liderança"**.

---

## 4. Decisão Arquitetural e Regras de Negócio

### Persistência Temporária
- O aplicativo utiliza **localStorage** encapsulado via `lib/services/` de forma intencional nesta fase (Base da Estaca). Não criar bases paralelas e não realizar migrações silenciosas sem aprovação explícita.

### Entidades e Regras de Negócio
- **Estacas, Unidades e Grupos Vinculados:** grupos vinculados pertencem a uma unidade responsável; consolidação estatística prioriza grupo designado e depois unidade principal sem inflar totais.
- **Isolamento Familiar Rígido:** não existe família compartilhada entre unidades (`unitFamily.unitId`).
  - Transferência individual ou parcial remove o integrante da família de origem (excluindo a família só se esvaziar) e o membro chega à unidade de destino estritamente sem vínculo familiar.
  - Transferência de família completa (`transferFamilyBetweenUnits` ou reorganização com `explicitFamilyIds`) exige seleção explícita de 100% dos integrantes e move a família inteira preservando papéis.
  - Liderança familiar: se o responsável sair e restar 1 pessoa, ela assume; se restarem múltiplas, fica vaga (`leaderMemberId = ''`).
- **Chamados:** transferência de membro com chamado local deixa o chamado vago na origem (`isOpen: true`). Chamados da Estaca (SUMO) pertencem à Estaca e permanecem ativos.
- **Frequência Dominical:** não inflar números; consolidar presentes nominais, visitantes e online com deduplicação por reunião.
- **Permissões:** Presidência da Estaca e Secretários têm acesso geral; Sumo Conselho opera no escopo delegado; Líder Local opera limitado à sua unidade.

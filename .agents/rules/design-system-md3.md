---
trigger: always_on
description: Regras permanentes de UX/UI, Material Design 3, contraste WCAG 2.2 AA, Bottom Sheets e fluxo de skills do Contagem+.
---

# Padrões Permanentes de UX/UI — Contagem+ (Material Design 3 + WCAG 2.2 AA)

Estas diretrizes são obrigatórias em todas as alterações visuais do projeto Contagem+, independentemente do modelo de IA utilizado.

## 1. Fluxo Obrigatório de Trabalho
1. Consultar a skill `contagem-plus-core` antes de criar ou editar interfaces.
2. Reutilizar os componentes compartilhados de `components/design-system/` (`StatusChip`, `FilterChip`, `ContactActionButton`, `PrimaryButton`, `SecondaryButton`, `Card`, `MetricCard`, `InsightCard`, `AppBottomSheet`, `AppDialog`, `Input`, `Select`).
3. Consultar as skills especializadas conforme o escopo (`material-design-3`, `ui-ux-pro-max`, `mobile-design`, `modern-web-guidance`, `impeccable`, `accessibility`, `web-design-guidelines`).
4. Validar contraste (WCAG 2.2 AA), responsividade mobile-first (`320px`, `360px`, `390px`, `430px`), testes automatizados (`npm run test:logic`) e build (`npm run build`) antes de concluir.

## 2. Cores Semânticas e Contraste (WCAG 2.2 AA)
- O aplicativo opera em **modo claro** (`color-scheme: light` e `@custom-variant dark (&:where(.dark, .dark *));`). **Nunca** adicionar classes `dark:*` avulsas que escureçam fundos ou clareiem textos sobre superfícies brancas.
- Usar sempre os pares semânticos definidos em `styles/design-tokens.css`:
  - **Ação Principal Estaca:** `bg-primary` (`#004F92`) + `text-on-primary` (`#FFFFFF`)
  - **Informação Azul:** `bg-info-container` (`#E5EDF4`) + `text-on-info-container` (`#004F92`)
  - **Sucesso:** `bg-success-container` (`#DCFCE7`) + `text-on-success-container` (`#166534`)
  - **Atenção / Pendência:** `bg-warning-container` (`#FFF4DF`) + `text-on-warning-container` (`#92400E`)
  - **Erro:** `bg-error-container` (`#FEE2E2`) + `text-on-error-container` (`#B91C1C`)
  - **Neutro:** `bg-neutral-container` (`#F1F5F9`) + `text-on-neutral-container` (`#475569`)
- **Proibido:** texto amarelo-claro sobre branco, verde-claro/fluorescente (`#25D366`) sobre fundo claro, fundo marrom com texto amarelo ou comunicação de estado baseada apenas em cor.
- Contraste mínimo obrigatório: **4,5:1** para texto normal e **3:1** para texto grande e componentes essenciais.

## 3. Tags, Botões de Contato e Componentes Compartilhados
- Usar `<StatusChip />` para todos os estados (`Designado`, `Em aberto`, `Realizada`, `Não realizada`, `Pendente`, `Concluído`, `Em andamento`, `Não informado`, `Efetividade`, `Precisam de ajustes`).
- Usar `<ContactActionButton />` para botões de WhatsApp e telefone.
- Todo recipiente decorativo de ícone deve ser circular (`rounded-full`).

## 4. Mobile-First e Regras de Bottom Sheet
- Pensar primeiro em `320px–430px`, com alvos de toque mínimos de `44×44px` e empilhamento vertical quando controles não couberem lado a lado.
- **Regra permanente do `AppBottomSheet`:** sem barra superior de arraste, sem fechamento por gesto, sem fechamento por clique no fundo, rolagem interna normal e fechamento na interface somente pelo botão **X** (mantendo `Escape` e botão Voltar físico `popstate`).
- Referência visual dos componentes disponível em `/estaca/design-system`.

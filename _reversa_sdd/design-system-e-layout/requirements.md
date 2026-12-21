# Design System e Layout (`design-system-e-layout`)

> Especificação executável do módulo `design-system-e-layout` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Define o sistema de design baseado em Material Design 3 + WCAG 2.2 AA em modo claro exclusivo, os tokens de cor semânticos com alternância automática Unidade/Estaca, os tokens de movimento, o suporte a teclado virtual mobile e a biblioteca compartilhada de componentes em `components/design-system/`.

## Responsabilidades
- Prover tokens CSS MD3 e pares semânticos de alto contraste (`styles/design-tokens.css`, `app/globals.css`).
- Alternar tema dinâmico `data-theme="estaca"` automaticamente no shell autenticado quando a rota inicia com `/estaca` (`app/(app)/layout.tsx:25-38`).
- Padronizar container de página (`max-w-5xl mx-auto`), `TopBar`, `BottomNav`, `RouteTransitionBar` e `MatrixLoader` com atraso anti-flicker (`useDelayedVisibility`, `DEFAULT_LOADING_DELAY_MS`).
- Prover componentes reutilizáveis (`StatusChip`, `FilterChip`, `ContactActionButton`, `PrimaryButton`, `SecondaryButton`, `Card`, `MetricCard`, `InsightCard`, `AppBottomSheet`, `AppDialog`, `Input`, `Select`, gráficos e skeletons).
- Adaptar rolagem ao teclado virtual em dispositivos móveis (`useMobileKeyboardScroll.ts`).

## Regras de Negócio
- O aplicativo opera exclusivamente em **modo claro** (`color-scheme: light` e `@custom-variant dark (&:where(.dark, .dark *));`) — proibidas classes `dark:*` avulsas que escureçam superfícies claras (`.agents/rules/design-system-md3.md`). 🟢
- Cor primária alterna dinamicamente: Unidade usa `#0F766E` e Estaca (`[data-theme="estaca"]`) usa `#004F92` (`styles/design-tokens.css`, `app/(app)/layout.tsx:25-38`). 🟢
- Contraste mínimo obrigatório de `4,5:1` para texto normal e `3:1` para texto grande/componentes essenciais, validado por `design-system-contrast.test.ts` (`_reversa_sdd/code-analysis.md:150`). 🟢
- Regra permanente do `AppBottomSheet` (`components/design-system/sheets`): sem barra superior de arraste, sem fechamento por gesto, sem fechamento por clique no backdrop, rolagem interna normal e fechamento na interface somente pelo botão **X** (mantendo `Escape` e `popstate`) (`.agents/rules/design-system-md3.md`). 🟢
- Container raiz das páginas dentro de `(app)` deve usar `max-w-5xl mx-auto w-full` sem padding horizontal duplicado, pois `<main>` já aplica `p-4 md:p-6 pb-28 md:pb-8` (`app/(app)/layout.tsx`, `.agents/rules/layout-containers.md`). 🟢
- Todo recipiente decorativo de ícone deve ser circular (`rounded-full`) e alvos de toque mobile devem respeitar `44×44px` (`.agents/rules/design-system-md3.md`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Aplicar tokens MD3 em modo claro com alternância automática `data-theme="estaca"` | Must | Rotas `/estaca/*` ativam `data-theme="estaca"` no `documentElement` e removem ao sair |
| RF-02 | Prover biblioteca unificada de componentes (`components/design-system/index.ts`) | Must | Chips, botões, cards, sheets, dialogs, tabs, gráficos e skeletons estão disponíveis e reutilizados |
| RF-03 | Garantir comportamento padrão de `AppBottomSheet` e atraso anti-flicker de loading | Should | `useDelayedVisibility` evita flash em carregamentos rápidos e `AppBottomSheet` fecha apenas por X/`Escape`/`popstate` |
| RF-04 | Ajustar espaçamento para teclado virtual mobile via `useMobileKeyboardScroll` | Should | `computeKeyboardMetrics` detecta abertura do teclado (`KEYBOARD_OPEN_THRESHOLD = 120`) em viewports `< 768px` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Acessibilidade | Pares semânticos WCAG 2.2 AA verificados automaticamente em testes | `_reversa_sdd/code-analysis.md:150`, `styles/design-tokens.css` | 🟢 |
| Performance / UX | Tokens de duração (`micro: 80ms`, `fast: 150ms`, `normal: 250ms`, `slow: 400ms`) e anti-flicker em loaders | `lib/design-system/motion.ts:13-70`, `app/(app)/layout.tsx:23` | 🟢 |

> Inferido a partir do código. Validar auditabilidade contínua em `01.06`, `01.07` e `01.09`.

## Critérios de Aceitação

```gherkin
Dado um usuário navegando de `/unidade/dashboard` para `/estaca/inicio`
Quando `AppLayout` detecta `pathname.startsWith('/estaca')`
Então `document.documentElement` recebe o atributo `data-theme="estaca"` aplicando a paleta azul `#004F92`

Dado um dispositivo mobile (`width < 768`) onde o teclado virtual reduz a altura útil em mais de 120px
Quando `computeKeyboardMetrics` calcula o snapshot de viewport
Então sinaliza teclado aberto e retorna padding/scroll ajustado pelo hook
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Base visual, responsiva e de acessibilidade de todas as telas |
| RF-03, RF-04 | Should | Polimento de interação mobile e prevenção de flicker |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `styles/design-tokens.css`, `app/globals.css` | Tokens MD3 modo claro e tema `estaca` | 🟢 |
| `lib/design-system/motion.ts` | `duration`, `easing`, `transitions`, `motionVariants` | 🟢 |
| `lib/hooks/useMobileKeyboardScroll.ts` | `computeKeyboardMetrics`, `getKeyboardPaddingStyle`, `useMobileKeyboardScroll` | 🟢 |
| `app/(app)/layout.tsx` | `AppLayout`, tema dinâmico e guarda de sessão | 🟢 |
| `components/design-system/*` | Biblioteca UI compartilhada (`index.ts`) | 🟢 |
| `components/layout/*` | `TopBar`, `BottomNav`, `LayoutProvider` | 🟢 |

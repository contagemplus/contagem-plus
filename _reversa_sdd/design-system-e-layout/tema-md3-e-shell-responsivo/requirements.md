# Tema MD3 e Shell Responsivo (`design-system-e-layout/tema-md3-e-shell-responsivo`)

> Caso de uso aninhado de `design-system-e-layout` (`granularity = hybrid`).

## Visão Geral
Detalha o comportamento do shell autenticado `AppLayout` (tema dinâmico Unidade/Estaca, barra superior/inferior, container unificado e proteção anti-travamento de redirect), além das regras permanentes de modais/bottom sheets e teclado mobile.

## Responsabilidades
- Aplicar `data-theme="estaca"` exclusivamente em rotas `/estaca*` e removê-lo ao desmontar ou navegar para `/unidade*`.
- Renderizar `TopBar`, `BottomNav` e `<main>` com largura máxima `max-w-5xl` e padding único.
- Redirecionar sessões ausentes para `/login` com fallback `window.location.replace` após `2500ms`.
- Evitar flicker de loading usando `useDelayedVisibility` com `DEFAULT_LOADING_DELAY_MS` e `MatrixLoader`.

## Regras de Negócio
- Div raiz das páginas dentro de `(app)` nunca deve duplicar `px-*` e deve manter `max-w-5xl mx-auto w-full` (`.agents/rules/layout-containers.md:13-23`). 🟢
- Se `!isLoading && !user`, `AppLayout` aciona `router.replace('/login')` e ativa fallback `window.location.replace('/login')` após `2500ms` para evitar tela presa (`app/(app)/layout.tsx:40-51`). 🟢
- `AppBottomSheet` fecha apenas via botão **X**, tecla `Escape` ou `popstate` (sem arraste nem clique no backdrop) (`.agents/rules/design-system-md3.md`). 🟢
- `useMobileKeyboardScroll` usa `COMPACT_VIEWPORT_WIDTH = 768` e `KEYBOARD_OPEN_THRESHOLD = 120` para ajustar preenchimento inferior quando o teclado abre (`lib/hooks/useMobileKeyboardScroll.ts:6-35`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Alternar tema visual Unidade/Estaca conforme pathname e manter container unificado | Must | `<main>` mantém `max-w-5xl mx-auto` e `data-theme` reflete área ativa |
| RF-02 | Garantir redirecionamento seguro para `/login` sem flicker em carregamentos rápidos | Should | `showAuthLoading` só aparece após `DEFAULT_LOADING_DELAY_MS` e fallback redireciona em 2,5s |
| RF-03 | Ajustar área útil quando teclado virtual abre em dispositivos móveis | Should | `getKeyboardPaddingStyle` compensa altura reduzida sem esconder input ativo |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Disponibilidade / UX | Fallback `window.location.replace('/login')` em `2500ms` e `useDelayedVisibility` | `app/(app)/layout.tsx:23,43-48` | 🟢 |

> Inferido a partir do código. Validar em dispositivos reais iOS/Android na etapa `01.09`.

## Critérios de Aceitação

```gherkin
Dado um usuário não autenticado acessando `/unidade/dashboard` após `isLoading = false`
Quando `AppLayout` monta
Então `router.replace('/login')` é chamado imediatamente e, se não concluir em 2500ms, `window.location.replace('/login')` força a navegação

Dado um usuário abrindo um `AppBottomSheet` em tela mobile de 360px
Quando toca fora do sheet (backdrop) ou tenta arrastar a barra superior
Então o sheet permanece aberto, fechando somente pelo botão X, tecla Escape ou botão Voltar físico
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Moldura estrutural de toda a navegação autenticada |
| RF-02, RF-03 | Should | Prevenção de travamento de rota, flicker visual e sobreposição por teclado mobile |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `app/(app)/layout.tsx` | `AppLayout` | 🟢 |
| `components/layout/top-bar.tsx`, `bottom-nav.tsx`, `layout-context.tsx` | Navegação global e contexto de layout | 🟢 |
| `components/design-system/sheets.tsx` | `AppBottomSheet` | 🟢 |
| `lib/hooks/useMobileKeyboardScroll.ts` | `computeKeyboardMetrics`, `useMobileKeyboardScroll` | 🟢 |

# Tema MD3 e Shell Responsivo (`design-system-e-layout/tema-md3-e-shell-responsivo`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `AppLayout` | `({ children })` | `JSX.Element` | `app/(app)/layout.tsx:18` |
| `DEFAULT_LOADING_DELAY_MS` | `number` | Constante de atraso | `components/design-system/skeletons` |
| `useDelayedVisibility` | `(visible: boolean, delayMs: number)` | `boolean` | Evita flash de skeleton/loader |
| `computeKeyboardMetrics` | `(snapshot: ViewportSnapshot)` | `KeyboardMetrics` | `lib/hooks/useMobileKeyboardScroll.ts:31` |

## Fluxo Principal
1. `AppLayout` observa `pathname` e alterna `data-theme="estaca"` no `<html>`.
2. Observa `user` e `isLoading` de `useAuth()`, acionando `useDelayedVisibility` antes de exibir `MatrixLoader` + `ShimmerText`.
3. Renderiza `RouteTransitionBar`, `TopBar`, `<main>` (`max-w-5xl mx-auto p-4 md:p-6 pb-28 md:pb-8`) e `BottomNav`.
4. Formulários em `AppBottomSheet` ou páginas longas utilizam `useMobileKeyboardScroll` para manter campos visíveis acima do teclado virtual.

## Fluxos Alternativos
- **Rota não permitida para `missionary_coordination`:** `AppLayout` aplica guarda de redirecionamento para `/unidade/membros/missao`.

## Dependências
- `design-system-e-layout`, `auth-e-acesso`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Timeout de segurança (`2500ms`) para fallback de redirect para `/login` | `app/(app)/layout.tsx:43-48` | 🟢 |

## Estado Interno
- `redirectTimeoutReached` em `AppLayout`; atributo `data-theme` em `document.documentElement`.

## Observabilidade
- Sem telemetria; referência visual consolidada na rota `/estaca/design-system`. 🟢

## Riscos e Lacunas
- 🟡 **Páginas antigas com `px-*` redundante ou `max-w-3xl`:** auditar conformidade com `.agents/rules/layout-containers.md` nas etapas `01.06` e `01.09`.

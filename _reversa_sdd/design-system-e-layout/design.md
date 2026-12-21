# Design System e Layout (`design-system-e-layout`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `AppLayout` | `({ children }: { children: React.ReactNode })` | `JSX.Element` | Shell autenticado (`app/(app)/layout.tsx:18`) |
| `computeKeyboardMetrics` | `(snapshot: ViewportSnapshot)` | `KeyboardMetrics` | `lib/hooks/useMobileKeyboardScroll.ts:31` |
| `getKeyboardPaddingStyle` | `(...)` | CSS properties | `lib/hooks/useMobileKeyboardScroll.ts:80` |
| `duration` / `motionVariants` | Objetos constantes | Tokens de motion | `lib/design-system/motion.ts:13,66` |
| `components/design-system/index.ts` | Re-exports barril | Componentes UI | `cards`, `chips`, `buttons`, `sheets`, `modals`, `skeletons`, `charts`, etc. |

## Fluxo Principal
1. `app/layout.tsx` carrega fontes `Roboto` e `Material Symbols Outlined`, aplica `globals.css` / `design-tokens.css` e inicializa `AuthProvider`, `Toaster` e `HorizontalDragScrollProvider`.
2. Dentro de rotas autenticadas, `AppLayout` verifica sessão (`useAuth`), exibe loader retardado (`useDelayedVisibility` com `DEFAULT_LOADING_DELAY_MS`) se ainda carregando e alterna `data-theme="estaca"` quando `pathname.startsWith('/estaca')`.
3. Renderiza `TopBar`, `<main className="w-full max-w-5xl mx-auto p-4 md:p-6 pb-28 md:pb-8 min-w-0">` e `BottomNav`.
4. Páginas e fluxos consomem componentes de `components/design-system/` (como `StatusChip`, `AppBottomSheet`, `PrimaryButton`) mantendo contraste e tokens uniformes.

## Fluxos Alternativos
- **Sem usuário após carregamento:** `AppLayout` dispara `router.replace('/login')` com fallback `window.location.replace('/login')` após `2500ms` (`app/(app)/layout.tsx:40-51`).
- **Formulário público fora de `(app)`:** `/confirmar-presenca/[token]` aplica tema dinâmico próprio via `buildConferenceThemeCssVars` sem `TopBar`/`BottomNav` autenticados.

## Dependências
- `auth-e-acesso` (`useAuth`, `isMissionaryCoordinationOnlyUser`).
- Tailwind CSS v4 (`@tailwindcss/postcss`), `motion`, `sonner`, `recharts`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Modo claro exclusivo com alternância de tema via atributo `data-theme="estaca"` | `app/(app)/layout.tsx:27-38`, `styles/design-tokens.css` | 🟢 |
| Atraso anti-flicker (`useDelayedVisibility`) para skeletons e loaders de autenticação | `app/(app)/layout.tsx:23`, `components/design-system/skeletons` | 🟢 |
| `AppBottomSheet` sem gesture-to-dismiss e sem backdrop-click-to-close | `.agents/rules/design-system-md3.md`, `components/design-system/sheets` | 🟢 |

## Estado Interno
- `data-theme` em `document.documentElement`; estado de contexto em `LayoutProvider` e métricas `visualViewport` em `useMobileKeyboardScroll`.

## Observabilidade
- Validação automatizada de contraste (`design-system-contrast.test.ts`), layout e motion via testes de serviços/utilitários; referência viva em `/estaca/design-system`. 🟢

## Riscos e Lacunas
- 🟡 **Auditoria visual pendente em `01.06`, `01.07` e `01.09`:** verificar telas legadas que eventualmente ainda usem cores inline ou skeletons sem `useDelayedVisibility`.

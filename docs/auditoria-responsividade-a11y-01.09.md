# Auditoria de Responsividade e Acessibilidade (WCAG 2.2 AA) — Etapa 01.09

- **Data:** 2026-12-21
- **Baseline de rollback:** tag `checkpoint-01.09-pre-a11y` (`5cefc5f`)
- **Escopo de teste:** 9 rotas representativas (`/login`, `/unidade/dashboard`, `/unidade/frequencia`, `/unidade/frequencia/sess_0109_01`, `/unidade/membros`, `/unidade/atas`, `/unidade/dados`, `/estaca/inicio`, `/estaca/dados`) × **8 viewports** (**72 combinações**), dados **100% sintéticos**.
- **Declaração honesta sobre dispositivos físicos:** **todos os testes foram executados em Chromium/Edge headless com emulação CDP de viewport, `deviceScaleFactor`, `prefers-color-scheme` e `prefers-reduced-motion`. Nenhum teste em aparelho físico (iOS/Android/tablet real) foi realizado nesta etapa.**

## 1. Matriz de Viewports Testados (Antes e Depois)

| Viewport | Cenário simulado | Overflow > 1px (A→D) | Erros JS/Console/5xx (A→D) |
| --- | --- | :---: | :---: |
| `320×568` (`dpr=2`, mobile) | Celular pequeno retrato | 0→0 | 0→0 |
| `390×844` (`dpr=2`, mobile) | Celular padrão retrato | 0→0 | 0→0 |
| `430×932` (`dpr=2`, mobile) | Celular grande retrato | 0→0 | 0→0 |
| `844×390` (`dpr=2`, mobile) | Rotação paisagem | 0→0 | 0→0 |
| `390×500` (`dpr=2`, mobile) | Teclado virtual aberto (altura reduzida) | 0→0 | 0→0 |
| `768×1024` (`dpr=2`, mobile) | Tablet retrato | 0→0 | 0→0 |
| `1024×768` (`dpr=1`, desktop) | Tablet paisagem / notebook compacto | 0→0 | 0→0 |
| `1280×800` (`dpr=1`, desktop) | Desktop | 0→0 | 0→0 |

*(Além da matriz acima, `browser-mobile-regression-01.05.mjs` validou `17` rotas × `4` viewports + fluxo `HighCouncilAccountFields` com `0px` overflow e `0` erros.)*

## 2. Correções Aplicadas e Resultados WCAG 2.2 AA

| Verificação | Antes | Depois | Arquivos principais |
| --- | :---: | :---: | --- |
| Landmarks `<nav>` sem nome acessível (4.1.2) | 8 rotas | **0** | `components/layout/bottom-nav.tsx` (`aria-label="Navegação inferior"`) |
| Skip link ausente em rotas autenticadas (2.4.1) | 16 checks | **0** | `app/(app)/layout.tsx` (`href="#main-content"`) |
| `<main id="main-content">` + `scroll-padding` (2.4.11) | 18 checks | **16/16 autenticadas OK** (`2` = `/login` fora do shell) | `app/(app)/layout.tsx` (`scroll-pt-[64px] scroll-pb-[88px]`) |
| Safe areas em barra superior/modais | Parcial | **`safe-area-inset-top`** no header e **`safe-area-inset-bottom`** no `AppDialog` | `components/layout/top-bar.tsx`, `AppDialog.tsx` |
| Unidades `min-h-screen` vs `min-h-dvh` | 5 ocorrências | **0** (`min-h-dvh` em todas) | `app/(app)/layout.tsx`, `app/page.tsx`, `app/not-found.tsx`, `unidade/frequencia/[id]/page.tsx`, `PublicConferenceFormClient.tsx` |
| Contraste em `SlidingTabs` (`"Visão geral"`, 1.4.3) | **4,44:1** (falha `< 4,5:1`) | **0 falhas** (`text-primary-hover`, `#115E59`) | `components/design-system/SlidingTabs.tsx` |
| `AppDialog` focus trap e restauração de foco (2.4.3) | `initialInside: false`, `escapedTrap: true`, `focusRestored: false` | **`initialInside: true`, `escapedTrap: false`, `closedByEsc: true`, `focusRestored: true`** | `components/design-system/modals/AppDialog.tsx` |
| `AppBottomSheet` regras permanentes | OK | **`staysOpenOnBackdrop: true`, `closedByEsc: true`** | Preservado sem alterações |
| `SlidingTabs` APG (`ArrowRight`/`ArrowLeft`/`Home`/`End`, 2.1.1) + altura `44px` | Não respondia às setas (`min-h-[40px]`) | **Responde às setas + `roving tabIndex` + `min-h-[44px]`** | `components/design-system/SlidingTabs.tsx` |
| Associação de erros em formulários (`aria-invalid` + `aria-describedby` + `role="alert"`, 3.3.1/4.1.2) | Desconectado | **Conectado** (`login-error-alert` no `/login` + base `Input`, `Select`, `TextArea`, `DateInput`) | `forms/Input.tsx`, `Select.tsx`, `TextArea.tsx`, `DateInput.tsx`, `app/login/page.tsx` |
| Foco visível em `Checkbox`, `"Esqueceu a senha?"` (`44px`) e toggle de senha | `peer-focus` / `min-h-[28px]` | **`peer-focus-visible` + `min-h-[44px]` + `focus-visible:ring-2`** | `forms/Checkbox.tsx`, `app/login/page.tsx` |
| Semântica de `Switch` (4.1.2) | `checkbox` sem `role="switch"` | **`role="switch"`** | `components/design-system/forms/Switch.tsx` |
| `prefers-color-scheme: dark` (app light-first) | Light-first (`bgLuminance: 0.954`) | **Light-first preservado (`bgLuminance: 0.954`, sem vazamento `dark:*`)** | `styles/design-tokens.css` |
| `prefers-reduced-motion: reduce` (2.3.3) | `animationName: "none"` | **`animationName: "none"`** em `.t-skel-pulse` e `.t-matrix i` | Preservado |
| `<img>` sem `alt` / `tabIndex` positivo / botões sem nome | 0 / 0 / 0 | **0 / 0 / 0** | Auditado em DOM e estaticamente |

## 3. Resumo `critique-screen` (P1 / P2 / P3)

- **P1 (Corrigidos nesta etapa):**
  - Contraste insuficiente em aba ativa de `SlidingTabs` (`4,44:1` sobre fundo `surface-container` → corrigido para `text-primary-hover`).
  - Ausência de focus trap e restauração de foco em `AppDialog`.
  - Ausência de `aria-describedby` ligando mensagem de erro ao campo em `Input`/`Select`/`TextArea`/`DateInput` e `/login`.
  - Ausência de `skip link`, `id="main-content"` e `aria-label` em `BottomNav`.
- **P2 (Corrigidos nesta etapa):**
  - Falta de navegação por setas APG e alvo `< 44px` em `SlidingTabs`.
  - Link `"Esqueceu a senha?"` com `min-h-[28px]` elevado para `min-h-[44px]`.
  - Uso de `min-h-screen` em telas full-height substituído por `min-h-dvh`, além de `scroll-padding` (WCAG 2.4.11) e `safe-area-inset-top`/`bottom`.
- **P3 (Oportunidades futuras / validação humana):**
  - Validar em aparelhos físicos reais (iOS Safari notch/teclado virtual e Android Chrome barra dinâmica + TalkBack/VoiceOver).
  - Avaliar eventual página `/login` fora do shell autenticado caso se deseje também `<main id="main-content">` na rota pública de login.

## 4. Avaliação Geral

O ponto mais forte da interface é a consistência visual MD3 em modo claro (zero overflow horizontal em 72 combinações de viewport, zero botões sem nome acessível, zero `<img>` sem `alt` e resiliência integral a `prefers-color-scheme: dark` e `prefers-reduced-motion: reduce`). A principal fraqueza encontrada — comportamento de teclado e associação semântica (foco em `AppDialog`, setas em `SlidingTabs`, skip link e `aria-describedby` de erros) — foi integralmente corrigida e validada por testes automatizados e interação real via CDP.

## 5. Arquivos de Métricas

- `docs/auditoria/a11y-01.09/metrics-before.json`
- `docs/auditoria/a11y-01.09/metrics-after.json`

# Fluxograma — `design-system-e-layout` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Rota autenticada em app/(app)/layout.tsx"] --> B{"pathname inicia com /estaca?"}
    B -- Sim --> C["Aplicar data-theme=estaca (Azul #004F92)"]
    B -- Nao --> D["Tema padrao Unidade (Turquesa #0F766E)"]
    C --> E["Renderizar TopBar + BottomNav + main (max-w-5xl, p-4 md:p-6, pb-28 md:pb-8)"]
    D --> E
    E --> F["Componentes MD3 compartilhados (StatusChip, Card, AppBottomSheet com fechamento apenas por X/Esc/Back)"]
    F --> G["Tokens de motion (lib/design-system/motion.ts) e ajuste de teclado mobile (useMobileKeyboardScroll)"]
```

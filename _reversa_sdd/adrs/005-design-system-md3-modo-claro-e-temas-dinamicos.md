# ADR-005 — Design System Material Design 3 em Modo Claro com Tema Dinâmico Unidade/Estaca

- **Status:** Implementado e protegido por regras permanentes | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `styles/design-tokens.css`, `app/(app)/layout.tsx:25-38`, `.agents/rules/design-system-md3.md`, `lib/design-system/motion.ts`

## Contexto
O sistema atende duas esferas visuais distintas (Unidade local vs. Estaca administrativa) em dispositivos móveis de líderes voluntários, exigindo legibilidade AA e diferenciação imediata de contexto.

## Decisão
Operar exclusivamente em modo claro com tokens MD3 semânticos validados para contraste WCAG 2.2 AA (`--color-primary: #0F766E` para Unidade; `--color-management: #004F92` ativado via `data-theme="estaca"`), biblioteca central em `components/design-system/`, recipientes de ícone estritamente circulares e `AppBottomSheet` sem fechamento por clique no fundo ou arraste.

## Consequências
- **Positivas:** Consistência visual, acessibilidade verificada por teste automatizado (`design-system-contrast.test.ts`) e proteção contra mistura de contexto Unidade/Estaca.
- **Negativas:** Proíbe suporte avulso a classes `dark:*`.

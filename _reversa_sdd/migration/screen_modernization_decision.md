---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: screen_modernization_decision
producedBy: screen_translator
---

# Decisão de Modernização de Telas — Contagem+

## Modo escolhido: `literal` (preservar integralmente)

Todas as **72 rotas** (Estaca, Conselho, Sumo Conselho, Unidade, Autenticação e Formulários Públicos) já passaram pelas auditorias de UI/UX MD3 (`01.06`), estados/skeletons/CLS (`01.07`), performance (`01.08`), responsividade `9 × 8` e acessibilidade WCAG 2.2 AA (`01.09`) e PWA offline (`01.11`).

## Diretrizes durante a migração (`02.04`–`02.08`)

- **Nenhuma mudança visual profunda** nem criação de novos fluxos fora da migração.
- **Manter obrigatórios:** modo claro (`color-scheme: light`, zero `dark:*`), tokens semânticos de `styles/design-tokens.css`, alvos `>= 44×44px`, `<StatusChip />`, `<ContactActionButton />` e regras permanentes do `AppBottomSheet`.
- **Únicas adições de UI permitidas na Fase `02`:**
  1. Opção explícita na tela `/login` para permanecer conectado ou não (`questions.md#pergunta-4`, etapa `02.04`).
  2. Estados de sincronização/conflito OCC no `PwaLifecycleBar` ou diálogo de conflito (`409 Conflict`) em `02.06`/`02.07`.
  3. Feedback de erro de rede / sessão expirada compatível com os componentes já existentes (`ErrorState`, `EmptyState`, `useAsyncAction`).

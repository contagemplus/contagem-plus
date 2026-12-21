# Design System e Layout (`design-system-e-layout`), Tarefas de Implementação

> Tarefas extraídas para auditoria visual (`01.06`), skeletons (`01.07`) e acessibilidade (`01.09`).

## Pré-requisitos
- [ ] `styles/design-tokens.css` e `components/design-system/index.ts` disponíveis.

## Tarefas

- [ ] T-01, Preservar tokens MD3 modo claro, pares semânticos e alternância `data-theme="estaca"`
  - Origem no legado: `styles/design-tokens.css`, `app/(app)/layout.tsx:25-38`
  - Critério de pronto: Testes de contraste (`design-system-contrast.test.ts`) passam sem regressão e nenhuma classe `dark:*` avulsa é introduzida.
  - Confiança: 🟢

- [ ] T-02, Preservar biblioteca de componentes (`AppBottomSheet`, `StatusChip`, `ContactActionButton`, `MatrixLoader`, `motion.ts`)
  - Origem no legado: `components/design-system/*`, `lib/design-system/motion.ts`
  - Critério de pronto: Regras permanentes do `AppBottomSheet` e containers `max-w-5xl` são respeitadas em todas as páginas.
  - Confiança: 🟢

- [ ] T-03, Preservar comportamento mobile-first e `useMobileKeyboardScroll`
  - Origem no legado: `lib/hooks/useMobileKeyboardScroll.ts:6-120`
  - Critério de pronto: `computeKeyboardMetrics` e rolagem com teclado aberto operam em `320px–430px`.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar alternância de `data-theme="estaca"` e fallback de redirect de `AppLayout` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar `computeKeyboardMetrics` para viewports compactos (`< 768px`) e desktop

## Tarefas de Migração de Dados

- [ ] TM-01, Não aplicável (módulo puramente visual/UI sem persistência própria)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna funcional crítica; refinamentos de UI/UX e skeleton ocorrerão especificamente nas etapas `01.06`, `01.07` e `01.09`.

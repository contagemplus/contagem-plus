# Tema MD3 e Shell Responsivo (`design-system-e-layout/tema-md3-e-shell-responsivo`), Tarefas de Implementação

> Tarefas extraídas para verificação nas etapas `01.06`, `01.07` e `01.09`.

## Pré-requisitos
- [ ] `design-system-e-layout` base disponível.

## Tarefas

- [ ] T-01, Preservar `AppLayout` com alternância `data-theme="estaca"`, `useDelayedVisibility` e fallback de redirect
  - Origem no legado: `app/(app)/layout.tsx:18-111`
  - Critério de pronto: Troca Unidade ↔ Estaca altera cores primárias sem flash e sem perda de layout.
  - Confiança: 🟢

- [ ] T-02, Validar conformidade de containers `max-w-5xl` e regras do `AppBottomSheet` nas páginas existentes
  - Origem no legado: `.agents/rules/layout-containers.md`, `.agents/rules/design-system-md3.md`
  - Critério de pronto: Nenhuma página raiz de `(app)` duplica padding horizontal nem permite fechar sheet por backdrop/arraste.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar `computeKeyboardMetrics` e troca de tema (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Verificar responsividade em `320px`, `360px`, `390px` e `430px` na etapa `01.09`

## Tarefas de Migração de Dados

- [ ] TM-01, Não aplicável (sem persistência).

## Ordem Sugerida
1. `T-01` → `T-02`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica pendente.

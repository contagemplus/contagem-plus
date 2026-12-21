# Guia Oficial de Skills — Contagem+

Este documento organiza todas as skills disponíveis no projeto **Contagem+**, sua função específica, quando acioná-las e a hierarquia de precedência para evitar recomendações conflitantes.

## 1. Hierarquia e Distribuição de Responsabilidades (UX/UI)

| Skill | Origem | Responsabilidade Principal | Quando Utilizar |
|---|---|---|---|
| **contagem-plus-core** | Local (`.agents/skills/contagem-plus-core`) | Identidade visual, regras de negócio, paleta semântica MD3, terminologia e padrões específicos do Contagem+ (**Prioridade máxima de produto**). | **Sempre** — ponto de partida obrigatório em qualquer tarefa no Contagem+. |
| **material-design-3** | `gdlbo/material-skill` (`.agents/skills/material-design-3`) | Cores semânticas, superfícies tonais, hierarquia de componentes, elevação contida e padrão visual estilo Android moderno. | Criação ou evolução de tokens, cards, chips, navegação, botões e hierarquia de telas. |
| **ui-ux-pro-max** | `nextlevelbuilder/ui-ux-pro-max-skill` (`.agents/skills/ui-ux-pro-max`) | Design system, organização de interfaces, tipografia, espaçamentos e consistência visual. | Planejamento e aprimoramento estrutural de páginas novas ou existentes. |
| **mobile-design** | `vudovn/ag-kit` (`.agents/skills/mobile-design`) | Experiência mobile-first (320–430px), ergonomia de uso com uma mão, alvos de toque (44–48px) e formulários móveis. | Todas as tarefas de criação ou ajuste de telas para celular. |
| **impeccable** | `pbakaus/impeccable` (`.agents/skills/impeccable`) | Auditoria estética crítica, eliminação de ruído visual, refinamento de acabamento e integridade de implementação. | Auditorias independentes e polimento final de páginas existentes. |
| **accessibility** | `addyosmani/web-quality-skills` (`.agents/skills/accessibility`) | Contraste WCAG 2.2 AA (4,5:1 / 3:1), teclado, foco visível/não obstruído, leitores de tela e semântica. | Validação de toda escolha de cor, badge, formulário, acordeão e modal. |
| **web-design-guidelines** | `vercel-labs/agent-skills` (`.agents/skills/web-design-guidelines`) | Revisão final de boas práticas web (UX, interação, tipografia, acessibilidade e usabilidade). | Checklist e auditoria final antes de encerrar entregas de UI. |
| **modern-web-guidance** | Plugin global (`modern-web-guidance-plugin`) | Padrões atualizados de HTML, CSS, DOM, acordeões acessíveis, diálogos e recursos nativos da plataforma web. | Sempre no início de implementações HTML/CSS/DOM client-side. |

> **Regra de Conflito:** `contagem-plus-core` define a identidade e regras específicas do Contagem+, mas **nenhuma regra estética pode justificar violações de acessibilidade WCAG 2.2 AA** (`accessibility`).

---

## 2. Demais Skills Instaladas no Projeto

| Skill | Finalidade | Situação de Uso |
|---|---|---|
| `vercel-react-best-practices` | Performance React e Next.js (evitar waterfalls, otimizar re-renders e bundle). | Criação/refatoração de componentes React e páginas Next.js. |
| `vercel-composition-patterns` | Composição limpa de componentes React escaláveis (evitar explosão de props booleanas). | Refatoração de componentes complexos do Design System. |
| `frontend-design` | Direção visual intencional e redação clara de interface (complementar ao `impeccable` / `ui-ux-pro-max`). | Quando houver necessidade de criar novos layouts sem cair em padrões genéricos. |
| `web-quality-audit` | Auditoria ampla de performance (CWV), acessibilidade, SEO e boas práticas (complementa `accessibility`). | Auditorias técnicas completas com evidências de navegador. |
| `webapp-testing` | Verificação e testes interativos em navegador via Playwright. | Testes E2E e capturas de tela automatizadas. |
| `codebase-design` / `improve-codebase-architecture` | Modularização profunda, limites claros entre camadas e testabilidade. | Refatoração de serviços e organização arquitetural. |
| `systematic-debugging` | Investigação sistemática de causa raiz antes de propor correções. | Qualquer bug, falha de teste ou comportamento inesperado. |
| `build-dashboard` / `data-visualization` / `design-kpis` / `analyze-data-quality` / `testing-data-visualizations` | Indicadores, KPIs, gráficos, qualidade de dados e testes de dashboards. | Painéis da Estaca e Unidades (`/estaca/dados`, `/unidade/dados`, indicadores). |
| `pdf` / `spreadsheet` / `reports-pdfs-and-slide-automation` | Geração e validação de PDFs, planilhas e relatórios exportáveis. | Exportação de atas, relatórios de frequência e planilhas. |
| `skill-creator` | Criação e melhoria de novas skills. | Manutenção de skills internas do projeto. |

---

## 3. Sobreposições Identificadas e Como Resolvê-las

- **`frontend-design` vs. `ui-ux-pro-max` vs. `material-design-3`:** Para o Contagem+, **`material-design-3` + `contagem-plus-core`** definem o vocabulário visual (Android/MD3); `ui-ux-pro-max` auxilia na estrutura/escala e `impeccable` faz a auditoria crítica. `frontend-design` fica apenas como apoio de redação e clareza.
- **`web-quality-audit` vs. `accessibility` vs. `a11y-debugging`:** Use `accessibility` como padrão de conformidade WCAG 2.2 AA durante desenvolvimento e revisão; `web-quality-audit` quando precisar avaliar Performance/CWV + SEO junto; `a11y-debugging` ao depurar no Chrome DevTools.
- **`mobile-design` (originalmente focado em iOS/Android nativo):** Adaptado no Contagem+ como referência de ergonomia mobile-first (alvos de toque 44–48px, zona do polegar, tipografia legível em telas de 320–430px e comportamento de teclado virtual), mantendo Next.js/React/Tailwind como stack web.

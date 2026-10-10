# CONTAGEM+ — DIAGNÓSTICO ARQUITETURAL GLOBAL (ETAPA 2)

> **Data de Análise:** Outubro/2026  
> **Status:** Diagnóstico Concluído com Evidências  
> **Skills Aplicadas:** \`codebase-design\`, \`improve-codebase-architecture\`, \`vercel-react-best-practices\`  

---

## 1. Visão Geral da Arquitetura Next.js App Router

O Contagem+ está estruturado no modelo moderno do Next.js App Router:
- **Agrupador \`app/(app)\`:** Isola as rotas autenticadas sob um layout compartilhado (\`app/(app)/layout.tsx\`) que injeta a barra de navegação superior, verificação de sessão e o provedor reativo.
- **Divisão Funcional Clara:**
  - \`app/(app)/unidade/*\`: 16 páginas focadas em operações locais (frequência, atas, membros, famílias, chamados, dados).
  - \`app/(app)/estaca/*\`: 52 páginas focadas em gestão agregada (gestão de unidades, reorganizações, sumo conselho, conferências, escalas, conselho).
  - \`app/(auth)/*\`: Telas de login, recuperação e aceite de convites.

---

## 2. Separação de Responsabilidades: UI vs. Regras de Domínio

### Pontos Fortes Comprovados:
1. **Serviços Especializados (\`lib/services/\`):** A lógica matemática, transações de reorganização, cálculo de médias de frequência e manipulação de árvores familiares estão isoladas em 30 serviços dedicados.
2. **Camada de Analytics (\`lib/analytics/\`):** Cálculos de retenção, consolidação de presença e classificação de status de membro (\`novo_membro\`, \`membro\`, etc.) não dependem de componentes React.
3. **Subscrição Reativa Nativa (\`useDbSubscribe\`):** Os componentes de interface não dependem de bibliotecas pesadas de estado global (como Redux ou Zustand desnecessários), consumindo o banco através de um padrão Pub/Sub com re-renderização disparada por \`dbTick\` e \`refreshKey\`.

### Pontos de Atenção e Oportunidades:
1. **Páginas Monolíticas:**
   - \`app/(app)/unidade/dados/page.tsx\` e seu respectivo \`client.tsx\`: Concentra gráficos, comparativos trimestrais e exportações em um único componente grande (~244kB First Load). Recomendação: Modularizar as seções em abas lazy-loaded.
   - \`app/(app)/estaca/gestao/unidades/reorganizar/page.tsx\`: Wizard denso de transferência e reorganização. O serviço \`unit-reorganization.ts\` isola a regra com segurança e testes, mas a tela possui múltiplos estados locais que podem ser extraídos para um hook personalizado (\`useUnitReorganizationWizard\`).
2. **Tipagem Estática:**
   - Foram localizadas ocorrências de \`any\` em chamadas de evento e mapeamentos de dados em componentes secundários. A tipagem estrita pode ser aprimorada sem quebrar compatibilidade.

---

## 3. Dependências e Acoplamento

- **Imports Circulares:** Não foram detectadas dependências circulares ativas que quebrem o build (build 100% aprovado).
- **Consumo de Bibliotecas Pesadas:**
  - Bibliotecas de renderização de PDF (\`@react-pdf/renderer\`, \`jspdf\`) e Excel (\`exceljs\`) já foram isoladas com carregamento sob demanda (\`dynamic import\`), prevenindo inchaço do bundle principal em dispositivos móveis.

---

## 4. Conclusão da Etapa 2

A arquitetura do Contagem+ é madura, robusta e coerente com as diretrizes do Next.js e Vercel Best Practices. Não há justificativa para refatorações drásticas, recomendando-se apenas a eliminação pontual de \`any\` e a preservação rigorosa dos gatilhos de reatividade.

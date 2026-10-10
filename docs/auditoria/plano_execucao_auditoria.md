# CONTAGEM+ — PLANO DE EXECUÇÃO: AUDITORIA GERAL, ESTABILIZAÇÃO E EVOLUÇÃO

> **Status:** Aguardando Revisão e Aprovação do Usuário  
> **Data de Referência:** Outubro/2026  
> **Base de Código:** Next.js 15 / React 19 / TypeScript 7 / Tailwind CSS v4 / LocalStorage DB  

---

## 1. Linha de Base (Baseline Factual Medido)

A verificação diagnóstica executada imediatamente antes da elaboração deste plano registrou o estado real do workspace:

| Métrica | Valor Apurado | Observações |
| :--- | :---: | :--- |
| **Rotas/Páginas (`page.tsx`)** | **72** | Módulos de Unidade, Estaca, Conselho, Sumo, Gestão, Atas e Auth. |
| **Layouts (`layout.tsx`)** | **4** | Layouts raiz e aninhados para Unidade, Estaca e Geral. |
| **Componentes (`components/**/*.tsx`)** | **217** | Inclui Design System (`components/design-system`), navegação e telas. |
| **Serviços de Domínio (`lib/services/*.ts`)** | **30** | Regras de membros, famílias, atas, conferências, reorganizações, etc. |
| **Arquivos de Teste (`lib/**/*.test.ts*`)** | **61** | Testes de lógica de negócio, analytics, exportação e utilitários. |
| **Testes Automatizados (`test:logic`)** | **476 / 476 Aprovados** | 100% de sucesso (87 suites, 0 falhas, 0 pulados). |
| **Tipagem estática (`tsc --noEmit`)** | **0 Erros** | TypeScript compila perfeitamente sem erros de tipo. |
| **Linter (`eslint .`)** | **0 Erros / 21 Warnings** | 20 warnings são intencionais (`dbTick` / `refreshKey` em `useMemo`), 1 fonte. |
| **Build de Produção (`next build`)** | **100% Aprovado** | 52 rotas estáticas e 20 dinâmicas otimizadas com sucesso. |
| **Git Working Tree** | Modificações locais rastreadas | Alterações em reorganização e types a serem consolidadas/protegidas. |

---

## 2. Estrutura de Execução em Fases

As 13 etapas foram organizadas em **5 Fases Lógicas Integradas**, respeitando suas dependências técnicas e garantindo registros persistentes em Markdown para permitir retomada segura a qualquer momento.

```mermaid
flowchart TD
    subgraph Fase 1: Diagnóstico e Mapeamento
        E1[Etapa 1: Inventário Completo] --> E10[Etapa 10: Auditoria da Documentação]
        E10 --> E11[Etapa 11: Matriz de Cobertura Persistente]
    end

    subgraph Fase 2: Arquitetura e Dados
        E11 --> E2[Etapa 2: Arquitetura Global]
        E2 --> E3[Etapa 3: Armazenamento e Integridade Local]
        E3 --> E9[Etapa 9: Permissões e Regras de Negócio]
    end

    subgraph Fase 3: Funcionalidades e UI/UX
        E9 --> E4[Etapa 4: Auditoria Funcional por Módulo]
        E4 --> E5[Etapa 5: Design System e UI/UX]
    end

    subgraph Fase 4: Performance, Mobile e Testes
        E5 --> E6[Etapa 6: Desempenho e Reatividade]
        E6 --> E7[Etapa 7: PWA e Experiência Mobile]
        E7 --> E8[Etapa 8: Testes Automatizados e Navegador]
    end

    subgraph Fase 5: Estabilização e Entrega
        E8 --> E12[Etapa 12: Correções e Melhorias de Baixo Risco]
        E12 --> E13[Etapa 13: Relatório Consolidado Final]
    end
```

---

## 3. Detalhamento das Fases e Etapas

### FASE I — DIAGNÓSTICO GLOBAL, INVENTÁRIO E MATRIZ PERSISTENTE
*Objetivo:* Mapear 100% das páginas, serviços e fluxos sem simplificações e criar a base documental persistente.

- **Etapa 1: Inventário Completo do Aplicativo**
  - Catalogação exaustiva das 72 páginas e 30 serviços, agrupadas por área:
    - **Área da Unidade:** Dashboard, Membros, Famílias, Chamados, Frequência (registro, detalhes, histórico), Dados/Indicadores, Atas Sacramentais (criação, condução, púlpito, PDF), Perfil da Unidade.
    - **Área da Estaca:** Dashboard da Estaca, Gestão de Unidades (cadastro, reorganizações e transferências), Contas e Permissões, Frequência Retroativa, Sumo Conselho (membros, escalas, mordomias, conferências, reuniões, guia de atuação, coordenação missionária), Conselho da Estaca.
    - **Estrutura Compartilhada:** Auth simulada, PWA / Service Worker, Design System, LocalStorage DB com concorrência otimista (OCC), Camada de exportação (PDF, Excel).
  - Classificação de estado de cada recurso: Concluído, Parcialmente Implementado, Planejado/"Em breve", Código Obsoleto/Órfão.
  
- **Etapa 10: Auditoria da Documentação Técnica**
  - Confronto direto entre os documentos em `docs/` (`regras_negocio.md`, `arquitetura_atual.md`, `modelo_permissoes_papeis.md`, `PLANO_EVOLUCAO_CONTAGEM_PLUS.md`) e a implementação real no código.
  - Registro de divergências entre a regra documentada e o comportamento do código.

- **Etapa 11: Matriz de Cobertura da Auditoria**
  - Criação do arquivo persistente: `docs/auditoria/matriz_cobertura.md`.
  - Tabela completa de todos os módulos com: Rota, Serviços, Componentes, Estado de Implementação, Cobertura de Testes, Status de Auditoria e Riscos Mapeados.

---

### FASE II — ARQUITETURA GLOBAL, ARMAZENAMENTO E REGRAS DE NEGÓCIO
*Objetivo:* Garantir a higienização estrutural, a integridade transacional do localStorage e o alinhamento com a skill `contagem-plus-core`.

- **Etapa 2: Auditoria da Arquitetura Global**
  - Utilização das skills: `codebase-design`, `improve-codebase-architecture`, `vercel-react-best-practices`, `vercel-composition-patterns`.
  - Análise das páginas monolíticas: `/unidade/dados`, `/unidade/atas`, `/estaca/gestao/unidades/reorganizar`, `/estaca/sumo/reunioes`.
  - Verificação de imports circulares, contratos públicos entre serviços e desacoplamento de UI de lógica de domínio.
  - Varredura de tipagens desnecessárias (`any`, asserções cegas de tipo).

- **Etapa 3: Armazenamento Local e Integridade dos Dados (`lib/storage.ts`)**
  - Avaliação do mecanismo de *Optimistic Concurrency Control (OCC)* e versionamento `_version`.
  - Testes de concorrência e sincronização de eventos entre abas via `StorageEvent` e `dbTick`.
  - Resiliência contra estouro de cota (`QuotaExceededError`) e integridade durante recargas inesperadas.
  - Preservação estrita das chaves do `localStorage` e dos dados já persistidos (garantia de rollback e isolamento).

- **Etapa 9: Permissões e Regras de Negócio**
  - Confronto com a skill `contagem-plus-core`:
    - Isolamento rígido de famílias (sem famílias compartilhadas entre unidades).
    - Regras de transferência individual vs. parcial vs. completa com cancelamento reativo.
    - Preservação de chamados da Estaca vs. vacância de chamados locais.
    - Deduplicação de frequência (vínculo cadastral vs. registro de participação vs. consolidação estatística).
  - Avaliação da política de permissões (`lib/auth/permissions.ts`) e isolamento por papel (Admin da Estaca, Secretários, Sumo Conselho, Líder Local).

---

### FASE III — AUDITORIA FUNCIONAL COMPLETA E DESIGN SYSTEM
*Objetivo:* Avaliar fluxos de ponta a ponta e garantir a estética profissional app-first.

- **Etapa 4: Auditoria Funcional de Todos os Módulos**
  - Varredura de CRUD, filtros, ordenação, pesquisas e tratamentos de erro em:
    - Gestão de Membros e Famílias.
    - Frequência dominical e consolidações.
    - Atas Sacramentais (modo púlpito, condução, PDF).
    - Reorganização de Unidades e Histórico de Reorganizações.
    - Conferências, Escalas e Mordomias do Sumo Conselho.
    - Guia de Atuação e Coordenação Missionária.
  - Identificação de páginas ou botões com "Em breve", verificando se decorrem de especificações futuras ou pendências reais.

- **Etapa 5: Design System e UI/UX (App-First)**
  - Utilização das skills: `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines`.
  - Auditoria dos tokens em `styles/design-tokens.css` e componentes em `components/design-system/`:
    - Consistência de cores (paleta turquesa e azul institucional sem cores hardcoded soltas).
    - Tipografia, hierarquia visual e espaçamentos consistentes.
    - Áreas de toque mobile (mínimo 44x44px), ergonomia de polegar e bottom sheets.
    - Estados de carregamento (skeletons), estados vazios com chamadas para ação (CTA) e microinterações de feedback.

---

### FASE IV — PERFORMANCE, PWA E TESTES NO NAVEGADOR
*Objetivo:* Maximizar velocidade de carregamento, prontidão offline e validação experimental real.

- **Etapa 6: Desempenho e Reatividade**
  - Utilização da skill `vercel-react-best-practices`.
  - Análise de re-renderizações e loops síncronos de cálculo em Dashboards.
  - Avaliação de lazy-loading para bibliotecas densas (ex: `@react-pdf/renderer`, `jspdf`, `exceljs`).
  - **Preservação explícita:** Manter dependências reativas intencionais (`dbTick`, `refreshKey`, `useDbSubscribe`) sem removê-las prematuramente por alertas cosméticos de linter.

- **Etapa 7: PWA e Experiência Mobile**
  - Auditoria de `public/sw.js` e `public/manifest.json`:
    - Estratégia de cache (Stale-While-Revalidate / Cache First para assets estáticos).
    - Resiliência de navegação offline quando não há rede.
    - Safe-areas no iOS/Android (`viewport-fit=cover`, padding para barras de sistema).
    - Instalação como web app e comportamento do viewport.

- **Etapa 8: Testes Automatizados e Auditoria de Navegador**
  - Utilização da skill `webapp-testing`.
  - Execução dos testes automatizados em `lib/**/*.test.ts`.
  - Execução de testes de navegação e renderização com subagente de navegador/Playwright em resoluções mobile e desktop.
  - Verificação de fluxos críticos: Adição de membro, registro de frequência dominical, criação de ata e simulação de transferência.

---

### FASE V — ESTABILIZAÇÃO CONTROLADA E RELATÓRIO FINAL
*Objetivo:* Aplicar melhorias seguras, registrar pendências sob autorização e consolidar a entrega.

- **Etapa 12: Correções e Melhorias de Baixo Risco (Autônomas)**
  - Criação prévia de ponto de restauração (Git tag ou commit de segurança).
  - Implementação gradual em pequenos lotes das melhorias de baixo risco autorizadas:
    - Tipagens estritas (remoção de `any` em retornos e props).
    - Tratamentos de erro e try/catch com mensagens amigáveis em tela.
    - Correções de acessibilidade (labels aria, áreas de toque).
    - Pequenas otimizações internas de PWA e cache.
  - Validação rigorosa a cada lote: `tsc --noEmit` + `npm run test:logic` + `npm run build`.

- **Etapa 13: Relatório Consolidado e Documentação Final**
  - Elaboração do documento oficial `docs/auditoria/relatorio_consolidado.md`.
  - Resumo executivo com métricas antes vs. depois.
  - Matriz final de conformidade de todos os 72 módulos.
  - Lista de itens que dependem de decisões do usuário ou da futura fase de banco de dados definitivo.

---

## 4. Classificação de Severidade e Critérios de Decisão

| Nível | Definição | Exemplo no Contagem+ | Ação |
| :---: | :--- | :--- | :--- |
| **Crítico** | Risco de perda/corrupção de dados ou quebra de fluxo essencial. | Corrupção de chave no `localStorage`, perda de membros em transferência. | Correção imediata com rollback testado. |
| **Alto** | Problema arquitetural comprovado, falha de navegação ou cálculo incorreto. | Média de frequência calculada erroneamente, travamento de ata em tela cheia. | Correção técnica com teste automatizado dedicado. |
| **Médio** | Oportunidade de padronização, código duplicado ou inconsistência visual. | Cores fora dos tokens do Design System, falta de feedback ao salvar rascunho. | Melhoria segura de baixo risco. |
| **Baixo** | Refinamentos de interface ou microinterações. | Ajuste de animação, espaçamento sutil, tooltip explicativo. | Ajuste pontual. |

---

## 5. Diretrizes de Segurança e Não-Regressão

1. **Intocabilidade dos Dados:** Não haverá reset de `localStorage`, nem alteração das chaves pré-existentes. O banco legado permanece intacto.
2. **Preservação de Regras de Negócio:** Nenhuma regra de transferência, família ou frequência será alterada sem especificação e aprovação do usuário.
3. **Validação Contínua:** Nenhuma melhoria será commitada sem aprovação nos 476 testes de lógica, compilação TypeScript limpa e build do Next.js aprovado.
4. **Registro Persistente:** O andamento será salvo progressivamente em `docs/auditoria/` para garantir continuidade se a sessão for suspensa.

# CONTAGEM+ — MATRIZ DE COBERTURA REAL DA AUDITORIA GERAL (ETAPA 11 - ATUALIZADA)

> **Status:** Atualizado com Cobertura Factual e Evidências Reais  
> **Total de Módulos Catalogados:** 23 agrupamentos funcionais  
> **Legenda de Situação da Auditoria:**  
> - 🟢 **Auditado em Lógica de Domínio:** Inspecionado no código e coberto por testes automatizados de lógica/serviço.  
> - 🟡 **Auditado Estaticamente em Código:** Inspecionado no código-fonte e verificado em compilação/build (sem suíte de teste unitário dedicada).  
> - ⚪ **Teste em Navegador:** **Não executado** nesta sessão devido a falha de infraestrutura do Playwright (erro HTTP 404 no download do driver na CDN).  

---

## Tabela de Cobertura Factual por Módulo

| Módulo Funcional | Rotas Principais | Serviços Utilizados | Inspeção no Código | Testes Automatizados Reais | Teste no Navegador | Situação da Auditoria | Prioridade de Atenção |
| :--- | :--- | :--- | :---: | :--- | :---: | :---: | :---: |
| **Unidade — Dashboard e Início** | `/unidade/dashboard` | `dashboard.ts`, `units.ts` | Inspecionado | Indireto (analytics) | ⚪ Não executado | 🟡 Auditado Estaticamente | Média |
| **Unidade — Membros e Perfis** | `/unidade/membros`, `[id]`, `[id]/historico` | `members.ts`, `member-search.ts`, `member-status.ts` | Inspecionado | `search-members.test.ts`, `member-status.test.ts`, `format-age.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Unidade — Famílias** | `/unidade/membros/familias` | `families.ts`, `units.ts` | Inspecionado | `unit-reorganization.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Alta (Integridade) |
| **Unidade — Chamados e Liderança** | `/unidade/membros/chamados` | `callings.ts`, `unit-profiles.ts` | Inspecionado | `calling-icons.test.ts`, `unit-labels.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Unidade — Frequência Dominical** | `/unidade/frequencia`, `[id]`, `[id]/detalhes` | `attendance.ts`, `attendance-groups.ts` | Inspecionado | `attendance-group-resolution.test.ts`, `attendance-visitors.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Média |
| **Unidade — Dados e Indicadores** | `/unidade/dados` | `analytics.ts`, `attendance.ts`, `reports.ts` | Inspecionado | `analytics/participation.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Média (Bundle 471 kB) |
| **Unidade — Atas Sacramentais** | `/unidade/atas`, `[id]`, `[id]/editar`, `nova` | `sacramental-meeting.ts`, `units.ts` | Inspecionado | `sacramental-agenda-pdf.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Unidade — Perfil da Unidade** | `/unidade/perfil`, `/unidade/perfil/editar` | `unit-profiles.ts`, `units.ts` | Inspecionado | `unit-labels.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Dashboard e Início** | `/estaca/inicio`, `/estaca/dashboard`, `unidades/[id]` | `stake-dashboard.ts`, `units.ts` | Inspecionado | `stake-management.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Gestão de Unidades** | `/estaca/gestao`, `/estaca/gestao/unidades`, `[id]` | `units.ts`, `stake-management.ts` | Inspecionado | `stake-management.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Média |
| **Estaca — Reorganização e Transferências** | `/estaca/gestao/unidades/reorganizar`, `reorganizacoes` | `unit-reorganization.ts`, `families.ts` | Inspecionado | `unit-reorganization.test.ts`, `unit-reorganization-ui-logic.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa (Testado a fundo) |
| **Estaca — Contas e Permissões** | `/estaca/gestao/contas`, `novo`, `editar`, `recuperar` | `accounts.ts`, `permissions.ts` | Inspecionado | `permissions.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Média |
| **Estaca — Frequência Retroativa** | `/estaca/gestao/frequencia-retroativa` | `attendance.ts`, `units.ts` | Inspecionado | `attendance tests` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Sumo Conselho (Painel e Perfis)** | `/estaca/sumo`, `/estaca/sumo/membros`, `[id]`, `editar` | `stake-sumo-profiles.ts`, `stake-leadership.ts` | Inspecionado | `stake-leadership.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Conferências de Estaca** | `/estaca/sumo/conferencias`, `nova`, `[id]/*` | `stake-conferences.ts` | Inspecionado | `stake-conferences.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Escalas e Mordomias** | `/estaca/sumo/escalas`, `nova`, `mordomias`, `reunioes` | `stake-sumo-profiles.ts`, `stake-sumo-home.ts` | Inspecionado | `stake-sumo tests` | ⚪ Não executado | 🟢 Auditado em Lógica | Média |
| **Estaca — Guia de Atuação** | `/estaca/sumo/guia-atuacao`, `admin`, `admin/[id]` | `stake-sumo-guide.ts` | Inspecionado | `guide-topics.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Média |
| **Estaca — Coordenação Missionária** | `/estaca/sumo/coordenacao-missionaria` | `stake-mission-coordination.ts`, `units.ts` | Inspecionado | `missionary-coordination.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Estaca — Conselho da Estaca** | `/estaca/conselho`, `bases`, `conferencias`, `historico` | `stake-council.ts`, `units.ts` | Inspecionado | `stake-council tests` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |
| **Compartilhado — Persistência e OCC** | N/A (Camada de dados) | `storage.ts` | Inspecionado | `storage-occ.test.ts`, `storage-quota.test.ts`, `generate-id.test.ts` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa (Estável) |
| **Compartilhado — Design System** | N/A (Global) | `styles/design-tokens.css` | Inspecionado | `navbar-labels.test.ts` | ⚪ Não executado | 🟡 Auditado Estaticamente | Média |
| **Compartilhado — PWA e Service Worker** | `public/sw.js`, `public/manifest.json` | `layout.tsx` | Inspecionado | Validação de Build | ⚪ Não executado | 🟡 Auditado Estaticamente | Média |
| **Compartilhado — Autenticação e Convites** | `/`, `/login`, `/convite/[token]`, `/redefinir-senha` | `auth.ts`, `accounts.ts` | Inspecionado | `auth tests` | ⚪ Não executado | 🟢 Auditado em Lógica | Baixa |

---

## Síntese de Evidências

1. **476 testes aprovados** cobrem estritamente a **lógica de negócio, cálculos matemáticos, transações e regras de domínio em Node.js**.
2. **Nenhum teste de renderização no navegador Playwright foi executado** devido à falha técnica na instalação do driver `playwright-1.57.0-win32_x64.zip` (404 nos servidores CDN da Microsoft).
3. **A responsividade e acessibilidade foram auditadas com base nos tokens CSS e contratos de estilo**, permanecendo pendente a comprovação por screenshots automatizados.

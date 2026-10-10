# CONTAGEM+ — MATRIZ DE COBERTURA DA AUDITORIA GERAL (ETAPA 11)

> **Status:** Ativo e Rastreável  
> **Total de Módulos Catalogados:** 23  
> **Legenda de Situação da Auditoria:**  
> - 🟢 **Auditado e validado:** Inspecionado no código e comprovado por testes automatizados específicos.  
> - 🟡 **Auditado estaticamente:** Inspecionado no código, aprovado em compilação/build, aguardando testes de navegador.  
> - 🟠 **Parcialmente auditado:** Funcionalidade inspecionada com pendências ou regras futuras em aberto.  
> - ⚪ **Pendente:** Ainda não examinado detalhadamente.  

---

## Tabela de Cobertura por Módulo

| Módulo Funcional | Rotas Principais | Serviços Utilizados | Estado da Implementação | Inspeção do Código | Testes Automatizados | Situação da Auditoria | Prioridade |
| :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: |
| **Unidade — Dashboard e Início** | `/unidade/dashboard` | `dashboard.ts`, `units.ts` | Concluído | Auditado | unit-labels.test.ts, analytics tests | 🟡 Auditado estaticamente | Média |
| **Unidade — Membros e Perfis** | `/unidade/membros`, `/unidade/membros/[id]`, `/unidade/membros/[id]/historico` | `members.ts`, `member-search.ts`, `member-status.ts` | Concluído | Auditado | search-members.test.ts, member-status.test.ts, format-age.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Unidade — Famílias** | `/unidade/membros/familias` | `families.ts`, `units.ts` | Concluído | Auditado | unit-reorganization.test.ts (regras familiares) | 🟡 Auditado estaticamente | Alta |
| **Unidade — Chamados e Liderança Local** | `/unidade/membros/chamados` | `callings.ts`, `unit-profiles.ts` | Concluído | Auditado | calling-icons.test.ts, unit-labels.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Unidade — Frequência Dominical** | `/unidade/frequencia`, `/unidade/frequencia/[id]`, `/unidade/frequencia/[id]/detalhes` | `attendance.ts`, `attendance-groups.ts`, `attendance-history.ts` | Concluído | Auditado | attendance-group-resolution.test.ts, attendance-visitors.test.ts | 🟡 Auditado estaticamente | Média |
| **Unidade — Dados e Indicadores** | `/unidade/dados` | `analytics.ts`, `attendance.ts`, `reports.ts` | Concluído | Auditado | analytics/participation.test.ts | 🟡 Auditado estaticamente | Média |
| **Unidade — Atas Sacramentais** | `/unidade/atas`, `/unidade/atas/[id]`, `/unidade/atas/[id]/editar`, `/unidade/atas/nova` | `sacramental-meeting.ts`, `units.ts` | Concluído | Auditado | sacramental-agenda-pdf.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Unidade — Perfil da Unidade** | `/unidade/perfil`, `/unidade/perfil/editar` | `unit-profiles.ts`, `units.ts` | Concluído | Auditado | unit-labels.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Dashboard e Início** | `/estaca/inicio`, `/estaca/dashboard`, `/estaca/inicio/unidades/[id]`, `/estaca/inicio/unidades/[id]/perfil` | `stake-dashboard.ts`, `units.ts` | Concluído | Auditado | stake-management.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Gestão de Unidades** | `/estaca/gestao`, `/estaca/gestao/unidades`, `/estaca/gestao/unidades/[id]` | `units.ts`, `stake-management.ts` | Concluído | Auditado | stake-management.test.ts | 🟡 Auditado estaticamente | Média |
| **Estaca — Reorganização e Transferências** | `/estaca/gestao/unidades/reorganizar`, `/estaca/gestao/unidades/reorganizacoes` | `unit-reorganization.ts`, `families.ts`, `members.ts` | Concluído | Auditado | unit-reorganization.test.ts, unit-reorganization-ui-logic.test.ts | 🟢 Auditado e validado | Baixa (Recém-estabilizado) |
| **Estaca — Contas, Usuários e Permissões** | `/estaca/gestao/contas`, `/estaca/gestao/contas/novo`, `/estaca/gestao/contas/editar`, `/estaca/gestao/contas/recuperar` | `accounts.ts`, `permissions.ts` | Concluído (Simulado) | Auditado | permissions.test.ts | 🟡 Auditado estaticamente | Média |
| **Estaca — Frequência Retroativa** | `/estaca/gestao/frequencia-retroativa` | `attendance.ts`, `units.ts` | Concluído | Auditado | attendance tests | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Sumo Conselho (Painel e Perfis)** | `/estaca/sumo`, `/estaca/sumo/membros`, `/estaca/sumo/membros/[id]`, `/estaca/sumo/membros/[id]/editar` | `stake-sumo-profiles.ts`, `stake-leadership.ts` | Concluído | Auditado | stake-leadership.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Conferências de Estaca** | `/estaca/sumo/conferencias`, `/estaca/sumo/conferencias/nova`, `/estaca/sumo/conferencias/[id]/*` | `stake-conferences.ts` | Concluído | Auditado | stake-conferences.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Escalas e Mordomias do Sumo** | `/estaca/sumo/escalas`, `/estaca/sumo/escalas/nova`, `/estaca/sumo/mordomias`, `/estaca/sumo/reunioes` | `stake-sumo-profiles.ts`, `stake-sumo-home.ts` | Concluído | Auditado | stake-sumo tests | 🟡 Auditado estaticamente | Média |
| **Estaca — Guia de Atuação** | `/estaca/sumo/guia-atuacao`, `/estaca/sumo/guia-atuacao/admin`, `/estaca/sumo/guia-atuacao/admin/[id]` | `stake-sumo-guide.ts` | Concluído | Auditado | guide-topics.test.ts | 🟡 Auditado estaticamente | Média |
| **Estaca — Coordenação Missionária** | `/estaca/sumo/coordenacao-missionaria` | `stake-mission-coordination.ts`, `units.ts` | Concluído | Auditado | missionary-coordination.test.ts | 🟡 Auditado estaticamente | Baixa |
| **Estaca — Conselho da Estaca** | `/estaca/conselho`, `/estaca/conselho/bases`, `/estaca/conselho/conferencias`, `/estaca/conselho/guia`, `/estaca/conselho/historico-unidades`, `/estaca/conselho/membros` | `stake-council.ts`, `units.ts` | Concluído | Auditado | stake-council tests | 🟡 Auditado estaticamente | Baixa |
| **Compartilhado — Persistência e OCC (lib/storage.ts)** | `N/A (Camada de Dados)` | `storage.ts` | Concluído e Otimizado | Auditado e Aprofundado | storage-occ.test.ts, storage-quota.test.ts, generate-id.test.ts | 🟢 Auditado e validado | Baixa (Estável) |
| **Compartilhado — Design System e UI/UX** | `N/A (Global)` | `styles/design-tokens.css` | Concluído | Auditado | navbar-labels.test.ts | 🟡 Auditado estaticamente | Média |
| **Compartilhado — PWA e Service Worker** | `public/sw.js`, `public/manifest.json` | `Service Worker registration em layout.tsx` | Concluído | Auditado | Build check | 🟡 Auditado estaticamente | Média |
| **Compartilhado — Autenticação e Convites** | `/`, `/login`, `/convite/[token]`, `/redefinir-senha/[token]` | `auth.ts`, `accounts.ts` | Concluído (Simulação dev) | Auditado | auth tests | 🟡 Auditado estaticamente | Baixa |

---

## Evidências e Próximos Passos na Matriz

1. **Testes de Lógica:** 476 testes aprovados no comando oficial `npm run test:logic`.
2. **TypeScript:** 0 erros de compilação em `npx tsc --noEmit`.
3. **Build:** 100% de sucesso na compilação das 72 rotas estáticas e dinâmicas via `npm run build`.
4. **Próxima Ação:** Executar a **Fase II (Etapas 2, 3 e 9)** e **Fase III (Etapas 4 e 5)**, testando os fluxos e componentes no navegador para transicionar os módulos de 🟡 *Auditado estaticamente* para 🟢 *Auditado e validado*.

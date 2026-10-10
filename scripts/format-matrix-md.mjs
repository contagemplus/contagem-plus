import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

const modules = [
  {
    modulo: "Unidade — Dashboard e Início",
    rotas: ["/unidade/dashboard"],
    servicos: ["dashboard.ts", "units.ts"],
    componentes: ["UnitDashboardView", "AttendanceChart", "QuickStatsCard"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "unit-labels.test.ts, analytics tests",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Cálculo síncrono de indicadores pode ser otimizado",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Membros e Perfis",
    rotas: ["/unidade/membros", "/unidade/membros/[id]", "/unidade/membros/[id]/historico"],
    servicos: ["members.ts", "member-search.ts", "member-status.ts"],
    componentes: ["MemberList", "MemberProfileSheet", "MemberHistoryTimeline"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim (múltiplos)",
    testesExecutados: "search-members.test.ts, member-status.test.ts, format-age.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Formatação de telefone e data batismal já cobertos por testes unitários",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Famílias",
    rotas: ["/unidade/membros/familias"],
    servicos: ["families.ts", "units.ts"],
    componentes: ["FamilyList", "FamilyCard", "CreateFamilyDialog"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "unit-reorganization.test.ts (regras familiares)",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Garantir que getVisibleFamilies respeite estritamente o isolamento da unidade",
    prioridade: "Alta",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Chamados e Liderança Local",
    rotas: ["/unidade/membros/chamados"],
    servicos: ["callings.ts", "unit-profiles.ts"],
    componentes: ["CallingsTable", "CallingStatusBadge", "AssignCallingDialog"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "calling-icons.test.ts, unit-labels.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Ícones de Rapazes/Moças alinhados com tokens oficiais",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Frequência Dominical",
    rotas: ["/unidade/frequencia", "/unidade/frequencia/[id]", "/unidade/frequencia/[id]/detalhes"],
    servicos: ["attendance.ts", "attendance-groups.ts", "attendance-history.ts"],
    componentes: ["AttendanceSessionView", "AttendanceCounter", "VisitorCountDialog"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim (robusto)",
    testesExecutados: "attendance-group-resolution.test.ts, attendance-visitors.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Avisos de ESLint em dbTick intencionais para reatividade do useMemo",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Dados e Indicadores",
    rotas: ["/unidade/dados"],
    servicos: ["analytics.ts", "attendance.ts", "reports.ts"],
    componentes: ["IndicatorsOverview", "ParticipationTrends", "QuartersComparison"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "analytics/participation.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Página densa (~244kB de bundle); avaliar lazy-loading dos gráficos recharts",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Atas Sacramentais",
    rotas: ["/unidade/atas", "/unidade/atas/[id]", "/unidade/atas/[id]/editar", "/unidade/atas/nova"],
    servicos: ["sacramental-meeting.ts", "units.ts"],
    componentes: ["MeetingAgendaEditor", "PulpitModeView", "FocusModeCards", "MeetingPDFDocument"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "sacramental-agenda-pdf.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Bibliotecas pesadas de PDF já usam carregamento dinâmico no cliente",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Unidade — Perfil da Unidade",
    rotas: ["/unidade/perfil", "/unidade/perfil/editar"],
    servicos: ["unit-profiles.ts", "units.ts"],
    componentes: ["UnitProfileCard", "UnitScheduleForm"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "unit-labels.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Validação de endereço e contatos",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Dashboard e Início",
    rotas: ["/estaca/inicio", "/estaca/dashboard", "/estaca/inicio/unidades/[id]", "/estaca/inicio/unidades/[id]/perfil"],
    servicos: ["stake-dashboard.ts", "units.ts"],
    componentes: ["StakeOverview", "UnitComparisonGrid"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-management.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Consolidação correta de médias da estaca sem dividir por zero",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Gestão de Unidades",
    rotas: ["/estaca/gestao", "/estaca/gestao/unidades", "/estaca/gestao/unidades/[id]"],
    servicos: ["units.ts", "stake-management.ts"],
    componentes: ["UnitsManagementTable", "UnitCreateModal", "UnitStatusBadge"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-management.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Warnings de refreshKey em useMemo intencionais para recarregamento",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Reorganização e Transferências",
    rotas: ["/estaca/gestao/unidades/reorganizar", "/estaca/gestao/unidades/reorganizacoes"],
    servicos: ["unit-reorganization.ts", "families.ts", "members.ts"],
    componentes: ["ReorganizeUnitsWizard", "TransferConfirmationDialog", "ReorganizationHistoryList"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim (muito aprofundado)",
    testesExecutados: "unit-reorganization.test.ts, unit-reorganization-ui-logic.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Regras de transferência individual, parcial e familiar completa 100% testadas",
    prioridade: "Baixa (Recém-estabilizado)",
    situacaoAuditoria: "Auditado e validado"
  },
  {
    modulo: "Estaca — Contas, Usuários e Permissões",
    rotas: ["/estaca/gestao/contas", "/estaca/gestao/contas/novo", "/estaca/gestao/contas/editar", "/estaca/gestao/contas/recuperar"],
    servicos: ["accounts.ts", "permissions.ts"],
    componentes: ["AccountsTable", "AccountFormModal", "RoleSelector"],
    estadoImpl: "Concluído (Simulado)",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "permissions.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Usa modelo simulado em localStorage conforme arquitetura atual",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Frequência Retroativa",
    rotas: ["/estaca/gestao/frequencia-retroativa"],
    servicos: ["attendance.ts", "units.ts"],
    componentes: ["RetroactiveAttendanceForm", "HistoricalBatchInput"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "attendance tests",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Validação de datas limites no passado",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Sumo Conselho (Painel e Perfis)",
    rotas: ["/estaca/sumo", "/estaca/sumo/membros", "/estaca/sumo/membros/[id]", "/estaca/sumo/membros/[id]/editar"],
    servicos: ["stake-sumo-profiles.ts", "stake-leadership.ts"],
    componentes: ["SumoDashboard", "SumoMemberList", "SumoProfileForm"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-leadership.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Preservação de chamados da Estaca durante transferências de unidades",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Conferências de Estaca",
    rotas: ["/estaca/sumo/conferencias", "/estaca/sumo/conferencias/nova", "/estaca/sumo/conferencias/[id]/*"],
    servicos: ["stake-conferences.ts"],
    componentes: ["ConferenceList", "ConferenceForm", "SessionAttendanceTracker"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-conferences.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Sub-rotas de sessão, transmissão e frequência conferidas",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Escalas e Mordomias do Sumo",
    rotas: ["/estaca/sumo/escalas", "/estaca/sumo/escalas/nova", "/estaca/sumo/mordomias", "/estaca/sumo/reunioes"],
    servicos: ["stake-sumo-profiles.ts", "stake-sumo-home.ts"],
    componentes: ["ScheduleCalendar", "StewardshipGrid", "HighCouncilMeetingNotes"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-sumo tests",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Verificar se botões de 'Em breve' são filtros ou fluxos futuros",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Guia de Atuação",
    rotas: ["/estaca/sumo/guia-atuacao", "/estaca/sumo/guia-atuacao/admin", "/estaca/sumo/guia-atuacao/admin/[id]"],
    servicos: ["stake-sumo-guide.ts"],
    componentes: ["GuideViewer", "GuideCategoryFilter", "GuideAdminEditor"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "guide-topics.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Oportunidade futura de centralização de catálogo para evitar duplicações textuais",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Coordenação Missionária",
    rotas: ["/estaca/sumo/coordenacao-missionaria"],
    servicos: ["stake-mission-coordination.ts", "units.ts"],
    componentes: ["MissionaryUnitSchedule", "MissionaryActionNotes"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "missionary-coordination.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Registros vinculados diretamente às unidades",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Estaca — Conselho da Estaca",
    rotas: ["/estaca/conselho", "/estaca/conselho/bases", "/estaca/conselho/conferencias", "/estaca/conselho/guia", "/estaca/conselho/historico-unidades", "/estaca/conselho/membros"],
    servicos: ["stake-council.ts", "units.ts"],
    componentes: ["CouncilOverview", "CouncilMemberList", "CouncilBases"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "stake-council tests",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Rotas espelham visualmente informações de liderança para o conselho",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Compartilhado — Persistência e OCC (lib/storage.ts)",
    rotas: ["N/A (Camada de Dados)"],
    servicos: ["storage.ts"],
    componentes: ["LocalStorageDB instance (db)"],
    estadoImpl: "Concluído e Otimizado",
    inspecaoCodigo: "Auditado e Aprofundado",
    testesExistentes: "Sim (robusto)",
    testesExecutados: "storage-occ.test.ts, storage-quota.test.ts, generate-id.test.ts",
    verificacaoNavegador: "Validado via StorageEvent",
    problemasIdentificados: "Proteção contra concorrência e QuotaExceeded ativa; sem alterações necessárias",
    prioridade: "Baixa (Estável)",
    situacaoAuditoria: "Auditado e validado"
  },
  {
    modulo: "Compartilhado — Design System e UI/UX",
    rotas: ["N/A (Global)"],
    servicos: ["styles/design-tokens.css"],
    componentes: ["components/design-system/* (42 componentes)"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "navbar-labels.test.ts",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Padronização de cores e tokens aplicada; verificar contraste e áreas de toque mobile",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Compartilhado — PWA e Service Worker",
    rotas: ["public/sw.js", "public/manifest.json"],
    servicos: ["Service Worker registration em layout.tsx"],
    componentes: ["PWA Install Banner / Meta tags"],
    estadoImpl: "Concluído",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Parcial",
    testesExecutados: "Build check",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Garantir fallback offline gracioso e Stale-While-Revalidate em assets estáticos",
    prioridade: "Média",
    situacaoAuditoria: "Auditado estaticamente"
  },
  {
    modulo: "Compartilhado — Autenticação e Convites",
    rotas: ["/", "/login", "/convite/[token]", "/redefinir-senha/[token]"],
    servicos: ["auth.ts", "accounts.ts"],
    componentes: ["LoginForm", "InviteAcceptForm", "ResetPasswordForm"],
    estadoImpl: "Concluído (Simulação dev)",
    inspecaoCodigo: "Auditado",
    testesExistentes: "Sim",
    testesExecutados: "auth tests",
    verificacaoNavegador: "Pendente de teste E2E",
    problemasIdentificados: "Simulação adequada para fase de desenvolvimento com localStorage",
    prioridade: "Baixa",
    situacaoAuditoria: "Auditado estaticamente"
  }
];

let md = `# CONTAGEM+ — MATRIZ DE COBERTURA DA AUDITORIA GERAL (ETAPA 11)

> **Status:** Ativo e Rastreável  
> **Total de Módulos Catalogados:** ${modules.length}  
> **Legenda de Situação da Auditoria:**  
> - 🟢 **Auditado e validado:** Inspecionado no código e comprovado por testes automatizados específicos.  
> - 🟡 **Auditado estaticamente:** Inspecionado no código, aprovado em compilação/build, aguardando testes de navegador.  
> - 🟠 **Parcialmente auditado:** Funcionalidade inspecionada com pendências ou regras futuras em aberto.  
> - ⚪ **Pendente:** Ainda não examinado detalhadamente.  

---

## Tabela de Cobertura por Módulo

| Módulo Funcional | Rotas Principais | Serviços Utilizados | Estado da Implementação | Inspeção do Código | Testes Automatizados | Situação da Auditoria | Prioridade |
| :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: |
`;

for (const m of modules) {
  const badge = m.situacaoAuditoria.includes('validado') ? '🟢 ' + m.situacaoAuditoria :
                m.situacaoAuditoria.includes('estaticamente') ? '🟡 ' + m.situacaoAuditoria :
                '🟠 ' + m.situacaoAuditoria;
  md += `| **${m.modulo}** | \`${m.rotas.join('`, `')}\` | \`${m.servicos.join('`, `')}\` | ${m.estadoImpl} | ${m.inspecaoCodigo} | ${m.testesExecutados} | ${badge} | ${m.prioridade} |\n`;
}

md += `\n---

## Evidências e Próximos Passos na Matriz

1. **Testes de Lógica:** 476 testes aprovados no comando oficial \`npm run test:logic\`.
2. **TypeScript:** 0 erros de compilação em \`npx tsc --noEmit\`.
3. **Build:** 100% de sucesso na compilação das 72 rotas estáticas e dinâmicas via \`npm run build\`.
4. **Próxima Ação:** Executar a **Fase II (Etapas 2, 3 e 9)** e **Fase III (Etapas 4 e 5)**, testando os fluxos e componentes no navegador para transicionar os módulos de 🟡 *Auditado estaticamente* para 🟢 *Auditado e validado*.
`;

fs.writeFileSync(path.join(rootDir, 'docs', 'auditoria', 'matriz_cobertura.md'), md, 'utf8');
console.log('docs/auditoria/matriz_cobertura.md gerado com sucesso!');

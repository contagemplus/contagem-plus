# CONTAGEM+ — AUDITORIA FUNCIONAL, CONFIABILIDADE E AUDITORIA MATEMÁTICA DO MÓDULO FREQUÊNCIA

**Data:** 12 de Outubro de 2026  
**Escopo:** Módulo Frequência Dominical (`/unidade/frequencia`, `/unidade/frequencia/[id]`, `/unidade/frequencia/[id]/detalhes`), serviços de fluxo e validação (`lib/attendance-new-flow.ts`, `lib/attendance-save-flow.ts`, `lib/attendance-utils.ts`) e motores analíticos (`lib/analytics/core.ts`, `lib/analytics/consolidated-attendance.ts`, `lib/analytics/member-attendance.ts`).  
**Status de Validação:** 481 testes automatizados passando (100%), 0 erros TypeScript (`tsc --noEmit`), build de produção verificado com sucesso.

---

## 1. INVENTÁRIO FUNCIONAL COMPLETO

| Fluxo / Operação | Rota / Componente | Comportamento e Regras Validadas |
|---|---|---|
| **Lançar Frequência (Novo)** | `app/(app)/unidade/frequencia/page.tsx` + `FrequencyLaunchDialog` | Avalia `evaluateNewFrequencyFlow`. Se não for domingo, bloqueia e oferece o domingo anterior. Se for unidade com grupo vinculado, verifica quais reuniões estão pendentes. Se uma já foi lançada, direciona diretamente para a pendente. |
| **Seleção do Domingo** | `lib/attendance-utils.ts` + `AttendanceDialogs.tsx` | Permite selecionar domingos válidos. Impede datas futuras e dias que não sejam domingo (`isDateSunday`, `isFuture`). |
| **Trava de Domingo Anterior** | `lib/attendance-save-flow.ts` (`attemptSaveWithDate`) | Se a unidade possui histórico e o domingo imediatamente anterior ainda não foi registrado, bloqueia o salvamento atual e exige registrar ou justificar o anterior. |
| **Alternância Sede / Grupo Vinculado** | `app/(app)/unidade/frequencia/page.tsx` | Chips segmentados com isolamento de histórico. Média mensal recalcula estritamente para o escopo selecionado (Ala ou Grupo). |
| **Registro Nominal** | `AttendanceMemberList.tsx` + `AttendanceMemberRow.tsx` | Lista ativa e seção de "Ocultos". Paginação em lotes (`BATCH_SIZE = 35`) para máxima performance em listas com centenas de membros. |
| **Amigos da Igreja e Visitantes** | `app/(app)/unidade/frequencia/[id]/page.tsx` | Amigo da Igreja presente conta como visitante identificado em `identifiedVisitorIds` e NÃO duplica com a contagem de membros batizados. Visitantes avulsos são controlados via stepper ergonômico. |
| **Contagem Manual do Púlpito** | `app/(app)/unidade/frequencia/[id]/page.tsx` | Campo numérico monoespaçado (`numericCount`). Não é somado ao total, servindo estritamente para conferência e comparação contra a contagem física. |
| **Participação Online** | `app/(app)/unidade/frequencia/[id]/page.tsx` | Campo `onlineCount`. Somado ao `totalParticipation` sem identidade nominal. |
| **Domingos sem Reunião e Justificativas** | `JustificationSheet.tsx` | Salva com `status: 'no_meeting'`, `noSacrament: true`, `justificationReason`. Registros nominais ficam vazios (`[]`). Neutraliza médias e ausências. |
| **Conferência Prévia de Salvamento** | `app/(app)/unidade/frequencia/[id]/page.tsx` | Modal com resumo detalhado de conferência (membros, visitantes, online) e detecção automática de discrepâncias em relação à contagem manual antes da gravação. |
| **Persistência e Reatividade** | `lib/storage.ts` | Gravação síncrona atômica no `localStorage` via `db.saveSessionForUnit`. Disparo de evento `storageChangeTrigger` sincronizando todas as abas e componentes via `useDbSubscribe`. |
| **Edição de Frequência** | `app/(app)/unidade/frequencia/[id]/page.tsx` | Preserva ID original e `createdAt`, atualiza `updatedAt`, recria snapshots e substitui registros vinculados. |
| **Frequência Retroativa** | `lib/storage.ts` (`markRetroactivePermissionUsed`) | Consome token de permissão retroativa emitido pela liderança da estaca, evitando reutilização. |

---

## 2. AUDITORIA MATEMÁTICA DETALHADA

### 2.1. Média Mensal de Frequência
- **Objetivo:** Calcular a média aritmética de participantes por reunião dominical realizada e concluída no mês calendário.
- **Fonte dos Dados:** Sessões com status `completed` em `db.getSessions(unitId)` (ou `db.getGroupSessions(groupId)`) e registros `db.getRecordsForSession(s.id)`.
- **Fórmula Exata:**
  $$\text{Média Mensal} = \text{round}\left(\frac{\sum_{s \in S_{\text{mês}}} \text{totalParticipation}_s}{|S_{\text{mês}}|}\right)$$
- **Numerador:** Soma de $\text{totalParticipation}_s$ de todas as sessões concluídas do mês:
  $$\text{totalParticipation}_s = |\text{membrosNominaisPresentes}_s| + \text{visitorsCount}_s + \text{onlineCount}_s$$
- **Denominador:** $|S_{\text{mês}}|$, quantidade de reuniões concluídas no mês.
- **Critérios de Elegibilidade:**
  - Inclui: Sessões com `isCompleted(s) === true`.
  - Exclui: Sessões com `status === 'no_meeting'` (domingos sem reunião) ou `noSacrament === true`. Domingos sem reunião NÃO entram no denominador nem no numerador (não penalizam a média).
  - Exclui: Sessões com `status === 'not_recorded'`.
- **Tratamento de Duplicidades:** Cada membro nominal presente pontua uma única vez na reunião.
- **Tratamento de Valores Ausentes:** Se $|S_{\text{mês}}| = 0$, retorna `currentAverage = 0`, `diffPercent = null`.
- **Resultado Comprovado:** Comprovado via teste determinístico em `scripts/test-attendance-mathematics.mjs`: mês com 3 domingos concluídos (100, 120 e 110) e 1 domingo sem reunião resultou em média exata de **110** ($330 / 3$), neutralizando perfeitamente o domingo sem reunião.

### 2.2. Variação Comparativa com Mês Anterior (`diffPercent`)
- **Objetivo:** Informar o percentual de crescimento ou redução da média em relação ao mês anterior.
- **Fórmula:**
  $$\text{diffPercent} = \text{round}\left(\frac{\text{currentAverage} - \text{prevAverage}}{\text{prevAverage}} \times 100\right)$$
- **Numerador e Denominador:** $(\text{currentAverage} - \text{prevAverage}) \times 100$ dividido por $\text{prevAverage}$.
- **Condição:** Se `prevAverage === 0` ou não houver reuniões no mês anterior, retorna `null` (*"Sem dados suficientes para comparação"*).
- **Resultado Comprovado:** Mês anterior = 100, Mês atual = 110 $\rightarrow$ $\text{diffPercent} = +10\%$.

### 2.3. Participantes Nominais vs. Ausentes
- **Objetivo:** Discriminar presença e ausência nominal dentre os membros cadastrados na lista de chamada da reunião.
- **Fórmula:**
  - $\text{Presentes} = \{ r \in \text{records} \mid r.\text{present} = \text{true} \}$
  - $\text{Ausentes} = \{ r \in \text{records} \mid r.\text{present} = \text{false} \}$
- **Consistência:** $|\text{Presentes}| + |\text{Ausentes}| = |\text{Lista Nominal da Reunião}|$.

### 2.4. Retornos após Ausência Prolongada (`calculateObservedMeetingReturnsForSession`)
- **Objetivo:** Identificar membros presentes na reunião após 4 ou mais ausências consecutivas em reuniões elegíveis.
- **Algoritmo:**
  Para cada membro presente na reunião atual ($t$), retrocede nas reuniões anteriores ($t-1, t-2, \dots$):
  - Incrementa contador de ausências consecutivas enquanto $r.\text{present} = \text{false}$.
  - Ao encontrar a presença anterior mais recente, interrompe a busca.
  - Se $\text{ausências} \ge 4$ e existia presença prévia confirmada, classifica como **Retorno Observado**.
- **Resultado Comprovado:** Membro com presença em 30/08/2026 e 4 faltas consecutivas em setembro retornou em 04/10/2026; identificado com exatidão como retorno de 4 ausências.

### 2.5. Conferência entre Contagem Física e Manual (`calculateManualComparison`)
- **Objetivo:** Apurar discrepâncias entre a contagem física (membros presentes + visitantes) e a contagem manual de cabeças feita no salão.
- **Fórmula:**
  $$\text{Diferença} = |\text{physicalCount} - \text{manualCount}|$$
  $$\text{Percentual} = \left(\frac{\text{Diferença}}{\text{manualCount}}\right) \times 100$$
- **Resultado Comprovado:** Contagem física = 95, Contagem manual = 105 $\rightarrow$ Diferença = 10 pessoas (9,5%).

---

## 3. MELHORIAS FUNCIONAIS IMPLEMENTADAS

1. **Identificação Rápida de Domingos Pendentes no Histórico:**
   - Adicionado cálculo em tempo real de domingos do mês selecionado até a data atual sem registro (`pendingSundays`).
   - Card informativo no topo da lista com padrão WCAG AA alertando a liderança e fornecendo botão direto para lançamento imediato da data pendente.
2. **Conferência Prévia e Detecção de Divergências no Modal de Confirmação:**
   - O modal de finalização de frequência agora discrimina membros nominais, visitantes/amigos, transmissão online e o total de participantes.
   - Analisa instantaneamente a divergência contra a contagem manual do púlpito informando a diferença em pessoas e percentual antes da persistência.
3. **Esclarecimento Estatístico em Detalhes de Domingos sem Reunião:**
   - Adicionado card informativo na página de detalhes explicando que domingos sem reunião não geram faltas para os membros e são neutralizados do cálculo de médias.

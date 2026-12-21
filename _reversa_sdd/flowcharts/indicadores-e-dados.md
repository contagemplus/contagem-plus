# Fluxograma — `indicadores-e-dados` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Entrada: unitId ou stakeId + periodo + filters"] --> B["Filtrar sessoes via getCompletedSessions (exclui no_meeting e not_recorded)"]
    B --> C["Obter atividade configuravel (StakeIndicatorSettings.activityMeetingsWindow, padrao 12)"]
    C --> D["Consolidar reuniao principal + grupos via consolidated-attendance.ts"]
    D --> E{"1o domingo ou sobreposicao nominal?"}
    E -- Sim --> F["Deduplicar atribuicao nominal (getSessionNominalAttributions) e emitir overlap notice"]
    E -- Nao --> G["Calcular presenca fisica, total (fisica + online + visitantes) e diferenca manual"]
    F --> G
    G --> H["Calcular retencao de novos membros por coorte (new-member-retention.ts) e status temporal"]
    H --> I["Gerar metricas agregadas (getUnitAnalytics / getStakeAnalytics)"]
    I --> J["Gerar insights acionaveis (insights-engine.ts) e escalas de grafico (chart-scale.ts)"]
```

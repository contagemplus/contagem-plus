# Fluxograma — `frequencia-visitantes-e-rascunhos` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Iniciar nova frequencia (evaluateNewFrequencyFlow)"] --> B{"Unidade tem grupos vinculados ativos?"}
    B -- Nao --> C{"Hoje e domingo ou targetDate informado?"}
    C -- Nao --> D["popup-not-sunday (sugere domingo anterior)"]
    C -- Sim --> E{"Sessao ja existe na data?"}
    E -- Sim --> F["popup-already-exists"]
    E -- Nao --> G["navigate para tela de chamada"]
    B -- Sim --> H["Avaliar pendentes: Principal + Grupos (aviso se 1o domingo)"]
    H --> I{"Mais de 1 pendente?"}
    I -- Sim --> J["select-meeting"]
    I -- Nao --> G
    G --> K["Registrar presencas nominais, visitantes (visitorsCount / identifiedVisitorIds) e onlineCount"]
    K --> L["Validar ao salvar (validateSave)"]
    L --> M{"Data e domingo?"}
    M -- Nao --> N["Retornar not-sunday"]
    M -- Sim --> O{"Duplicata unitId + sessionDate + groupId?"}
    O -- Sim --> P["Retornar duplicate"]
    O -- Nao --> Q{"Domingo passado com lacunas anteriores sem bypassDistant?"}
    Q -- Sim --> R["Retornar distant com atalhos"]
    Q -- Nao --> S["Persistir AttendanceSession (com rosterSnapshot) e AttendanceRecord[]"]
```

# Fluxograma — `coordenacao-missionaria` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Acessar Coordenacao Missionaria (Unidade ou Estaca)"] --> B["Verificar permissoes (getUserMissionaryPermissions)"]
    B --> C{"Existe rascunho isDraft visivel ao usuario?"}
    C -- Sim --> D["Continuar rascunho ou discardGuidedMeetingDraft"]
    C -- Nao --> E["Iniciar Reuniao Guiada (getGuidedMeetingData)"]
    D --> E
    E --> F["Selecionar elegiveis (amigos, novos membros, retornando) ordenados por prioridade semanal"]
    F --> G["Revisar acoes anteriores (MissionaryCoordinationAction) e topicos gerais"]
    G --> H["Registrar discussoes e atualizar marcos (MemberCovenantProgress com lock de marcos unicos)"]
    H --> I["saveGuidedMeeting: gravar meeting, atualizar membros, acoes e status semanal (week1..week6)"]
    I --> J["Gerar resumo copiavel para WhatsApp (buildGuidedMeetingWhatsAppSummary)"]
```

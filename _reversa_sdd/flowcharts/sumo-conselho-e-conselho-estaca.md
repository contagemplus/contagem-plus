# Fluxograma — `sumo-conselho-e-conselho-estaca` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Area Estaca (/estaca/sumo e /estaca/conselho)"] --> B["Conselho da Estaca (stake-council.ts)"]
    B --> C["Configurar agenda regular (StakeCouncilRegularSchedule por domingo 1..5)"]
    C --> D["Criar/editar reuniao e registrar ata (minuteTopics, apoios e desobrigacoes)"]
    A --> E["Escalas de Discursantes (stake-schedules.ts)"]
    E --> F["Gerar rascunho mensal (4os domingos) -> publicar -> concluir/cancelar"]
    A --> G["Sumo Conselho e Mordomias (stake-sumo-profiles.ts / stewardships-handbook.ts)"]
    G --> H["Associar responsabilidades (VA, RT, MORDOMIA, ORGANIZACAO) e auditores"]
    H --> I["Aplicar overrides locais do manual de mordomias"]
```

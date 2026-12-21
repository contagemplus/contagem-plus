# Fluxograma — `atas-sacramentais` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Acessar /unidade/atas"] --> B["SacramentalMinutesService.getAll(unitId, groupId)"]
    B --> C["Ler localStorage contagem_atas_sacramentais"]
    C --> D["Filtrar por unitId e groupId e ordenar por date desc"]
    D --> E{"Criar ou editar ata?"}
    E -- Criar/Editar --> F["Preencher 6 abas (Info, Abertura, Assuntos, Sacramento, Mensagens, Encerramento)"]
    F --> G["Selecionar hinos de OFFICIAL_HYMNS e gerar textos de boas-vindas (contagem_welcome_templates)"]
    G --> H["SacramentalMinutesService.save(record)"]
    H --> I["Gravar em contagem_atas_sacramentais e emitir contagem:sacramental-minutes-updated"]
    E -- Exportar --> J["Gerar PDF via sacramental-minute-pdf.tsx / sacramental-reports-data.ts"]
```

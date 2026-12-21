# Fluxograma — `conferencias-e-formularios-publicos` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Admin Estaca com cookie cf_admin_session"] --> B["Gerenciar StakeConference, sessoes, oradores e transmissoes"]
    B --> C["Criar/atualizar formulario publico via POST /api/conference-forms"]
    C --> D["Upload de imagem via POST /api/conference-forms/upload"]
    D --> E["Validar magic bytes (JPEG/PNG/WebP) e gravar em .data/uploads/"]
    C --> F["Persistir em .data/conference-forms.json (escrita atomica .tmp + rename)"]
    G["Visitante abre /confirmar-presenca/token"] --> H["GET /api/conference-forms/token (retorna formulario sanitizado)"]
    H --> I["Buscar membro (/members) ou sugerir organizacao (/suggest-organization)"]
    I --> J["Submeter confirmacao (POST /api/conference-forms/token) com rate limit por IP"]
    J --> K["Validar campos obrigatorios, data de nascimento e gravar ConferenceConfirmationResponse"]
    K --> L["Admin sincroniza respostas para LocalStorage via syncConferenceFormsFromServer"]
```

# ERD Completo — Contagem+ (Fase 3: Architect) 🟢 CONFIRMADO

- **Fonte:** `lib/types.ts` e `lib/server/*.ts`
- **Observação:** Atualmente materializado como coleções JSON em `DbData` (`contagem_plus_data_v3`), chaves dedicadas no `LocalStorage` (`SacramentalMeetingRecord`, `WelcomeMemberTemplates`) e arquivos `.data/*.json` no servidor.

```mermaid
erDiagram
    STAKE ||--o{ UNIT : possui
    STAKE ||--o{ STAKE_ORGANIZATION : possui
    STAKE ||--o{ STAKE_SUMO_PROFILE : possui
    STAKE ||--o{ STAKE_COUNCIL_MEETING : realiza
    STAKE ||--o{ STAKE_SPEAKING_PROGRAM : publica
    STAKE ||--o{ STAKE_CONFERENCE : organiza
    STAKE ||--o{ UNIT_REORGANIZATION : executa
    STAKE ||--o| STAKE_INDICATOR_SETTINGS : configura

    UNIT ||--o| UNIT_PROFILE : detalha
    UNIT ||--o{ UNIT_GROUP : vincula
    UNIT ||--o{ MEMBER : cadastra
    UNIT ||--o{ UNIT_FAMILY : agrupa
    UNIT ||--o{ UNIT_CALLING : designa
    UNIT ||--o{ ATTENDANCE_SESSION : registra
    UNIT ||--o{ SACRAMENTAL_MEETING_RECORD : lavra
    UNIT ||--o{ MISSIONARY_COORDINATION_MEETING : conduz
    UNIT ||--o{ MISSIONARY_COORDINATION_STATUS : controla
    UNIT ||--o{ RETROACTIVE_PERMISSION : autoriza
    UNIT ||--o{ UNIT_CONFERENCE : agenda

    UNIT_GROUP ||--o{ MEMBER : prioriza
    UNIT_GROUP ||--o{ ATTENDANCE_SESSION : escopo_opcional

    MEMBER ||--o{ MEMBER_UNIT_HISTORY_ENTRY : historico
    MEMBER ||--o{ ATTENDANCE_RECORD : participa
    MEMBER ||--o| USER_ACCOUNT : possui_conta
    UNIT_FAMILY }o--|{ MEMBER : integra

    ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : contem
    USER_ACCOUNT ||--o{ USER_INVITE : gera
    USER_ACCOUNT ||--o{ PASSWORD_RESET_TOKEN : solicita

    STAKE_SPEAKING_PROGRAM ||--o{ STAKE_SPEAKING_ASSIGNMENT : distribui
    STAKE_CONFERENCE ||--o{ STAKE_CONFERENCE_SESSION : contem
    STAKE_CONFERENCE ||--o{ CONFERENCE_ASSIGNMENT : atribui
    STAKE_CONFERENCE ||--o{ CONFERENCE_ATTENDANCE : contabiliza
    STAKE_CONFERENCE ||--o{ CONFERENCE_CONFIRMATION_FORM : publica
    CONFERENCE_CONFIRMATION_FORM ||--o{ CONFERENCE_CONFIRMATION_RESPONSE : recebe

    MISSIONARY_COORDINATION_MEETING ||--o{ MISSIONARY_COORDINATION_ACTION : gera

    STAKE {
        string id PK
        string name
        string status
    }
    UNIT {
        string id PK
        string stakeId FK
        string name
        boolean active
    }
    UNIT_GROUP {
        string id PK
        string responsibleUnitId FK
        string name
        string status
    }
    MEMBER {
        string id PK
        string unitId FK
        string assignedGroupId FK
        string fullName
        string gender
        string memberStatus
        boolean participatesInAttendance
    }
    ATTENDANCE_SESSION {
        string id PK
        string unitId FK
        string groupId FK
        string sessionDate
        string status
        number visitorsCount
    }
    ATTENDANCE_RECORD {
        string id PK
        string sessionId FK
        string memberId FK
        boolean present
        string memberNameSnapshot
    }
    USER_ACCOUNT {
        string id PK
        string memberId FK
        string stakeId FK
        string unitId FK
        string username
        string accessArea
        string status
    }
    CONFERENCE_CONFIRMATION_FORM {
        string id PK
        string conferenceId FK
        string token
        string status
    }
    CONFERENCE_CONFIRMATION_RESPONSE {
        string id PK
        string formId FK
        string matchedMemberId FK
        string memberName
        string submittedAt
    }
```

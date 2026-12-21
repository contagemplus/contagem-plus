# Visitantes e Frequência Retroativa (`frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa`), Tarefas de Implementação

> Tarefas extraídas para manutenção e migração.

## Pré-requisitos
- [ ] `persistencia-e-servicos` disponível.

## Tarefas

- [ ] T-01, Preservar vínculo de `visitorsCount` e `identifiedVisitorIds` na `AttendanceSession`
  - Origem no legado: `lib/types.ts:203-204`
  - Critério de pronto: Visitantes identificados e anônimos são persistidos e lidos corretamente pelo módulo de indicadores.
  - Confiança: 🟢

- [ ] T-02, Preservar serviço `retroactive-attendance.ts` (listagem 26 semanas + emissão de token + status)
  - Origem no legado: `lib/services/retroactive-attendance.ts:27-179`
  - Critério de pronto: Links retroativos validam unidade e domingo e refletem `isCompleted` após preenchimento.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar listagem de pendências excluindo sessões `completed` e `no_meeting` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar rejeição de `createRetroactiveLink` quando `targetSunday` não é domingo

## Tarefas de Migração de Dados

- [ ] TM-01, Persistir `retroactive_permissions` no Postgres com validação server-side de uso único e expiração na etapa `02.03`/`02.05`

## Ordem Sugerida
1. `T-01` e `T-02` em paralelo lógico dentro do módulo.

## Lacunas Pendentes (🔴)
- Definir TTL padrão de expiração de `RetroactivePermission` no backend Supabase.

# Reunião Guiada e Rascunhos (`coordenacao-missionaria/reuniao-guiada-e-rascunhos`), Tarefas de Implementação

> Tarefas extraídas para manutenção e refatoração.

## Pré-requisitos
- [ ] `coordenacao-missionaria` base disponível.

## Tarefas

- [ ] T-01, Preservar máquina de estados de rascunho e conclusão em `missionary-guided-service.ts`
  - Origem no legado: `lib/services/missionary-guided-service.ts:2267-3109`
  - Critério de pronto: Fluxos de rascunho, retomada, descarte e conclusão mantêm paridade com testes.
  - Confiança: 🟢

- [ ] T-02, Preservar ciclo de vida de ações (`planned` → estados finais) e picker de responsáveis
  - Origem no legado: `lib/services/missionary-guided-service.ts:1976,3638`, `components/stake/missionary/guided-meeting/responsible-search-picker.tsx`
  - Critério de pronto: Ações revisadas atualizam status e novas ações vinculam responsável válido.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar salvamento e descarte de rascunho sem efeitos colaterais no painel mensal (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar transição de status de ações anteriores ao concluir nova reunião

## Tarefas de Migração de Dados

- [ ] TM-01, Garantir RLS de rascunhos (`is_draft = true`) restringindo leitura no Postgres ao autor/escopo autorizado (`02.03`)

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica adicional além das registradas em `coordenacao-missionaria`.

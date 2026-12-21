# Login e Alternância de Contexto (`auth-e-acesso/login-e-alternancia-contexto`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getUserAccessSwitchInfo` | `(user: User \| null)` | `AccessSwitchInfo` | Informa se há sessão de Estaca em segundo plano (`lib/services/access-switching.ts:67`) |
| `switchActiveUnit` | `(stakeUser: User, unitId: string)` | `User` | Altera contexto ativo para a unidade alvo (`lib/services/access-switching.ts:274`) |
| `switchActiveToStake` | `()` | `User \| null` | Restaura sessão da Estaca e recarrega (`lib/services/access-switching.ts:311`) |

## Fluxo Principal
1. Em `/login`, o usuário informa username e senha; a validação consulta `db` (`userAccounts` e `users` legados).
2. `AuthProvider` persiste `auth_user` no `LocalStorage`, registra listener de `storage` entre abas e, se `role === 'estaca'`, inicializa `cf_admin_session`.
3. Quando um usuário da Estaca escolhe uma unidade permitida, `switchActiveUnit` salva `contagem_stake_user`, substitui `auth_user` pelo usuário contextualizado da unidade e navega com reload.
4. Ao clicar em voltar para a Estaca, `switchActiveToStake` restaura `contagem_stake_user` em `auth_user` e recarrega `/estaca/*`.

## Fluxos Alternativos
- **Sessão encerrada ou conta desativada em outra aba:** listener de `storage` em `AuthProvider` detecta a mudança e limpa o contexto imediatamente.
- **Perda de `contagem_stake_user` no `LocalStorage`:** fallback em `memoryStakeUser` tenta recuperar a referência na mesma aba (`lib/services/access-switching.ts:44-48`).

## Dependências
- `persistencia-e-servicos`: leitura de `users`, `userAccounts` e `units`.
- `auth-e-acesso` (`account-permissions.ts`): definição da rota inicial e verificação se usuário da Estaca pode acessar todas as unidades ou apenas as designadas.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Armazenar último login em `contagem_last_login_unit` para agilizar uso repetido em dispositivos compartilhados | `app/login/page.tsx:54` | 🟢 |
| Reload integral da página ao trocar entre Estaca e Unidade | `lib/services/access-switching.ts:300,330` | 🟢 |

## Estado Interno
- `LocalStorage['auth_user']`
- `LocalStorage['contagem_stake_user']`
- `LocalStorage['contagem_last_login_unit']`
- Variável de módulo `memoryStakeUser`

## Observabilidade
- Sem logs estruturados de auditoria de login/troca de contexto no cliente. 🟢

## Riscos e Lacunas
- 🟡 **Reload completo na troca de contexto:** na migração para Supabase (`02.04`), avaliar tecnicamente se a troca de contexto Estaca ↔ Unidade mantém reload completo ou passa a ser reativa mantendo isolamento de cache.
- 🟢 **Dispositivos compartilhados (regra confirmada em `questions.md#pergunta-4`):** além do pré-preenchimento atual via `contagem_last_login_unit`, criar opção explícita na área de login para o usuário escolher se deseja permanecer conectado ou não no dispositivo (implementar em `02.04`).

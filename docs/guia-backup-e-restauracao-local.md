# Guia de Backup e Restauração Local — Contagem+

## 1. Separação entre Código (Git) e Dados do Navegador (`LocalStorage`)

- O **Git local** versiona apenas o código-fonte, configurações, regras e documentação do projeto.
- O **Git NÃO salva o `LocalStorage`** do navegador nem arquivos ignorados em `.gitignore`.
- No código atual (`lib/storage.ts` e `lib/utils/access-switching.ts`), o estado da aplicação no navegador é persistido nas chaves:
  - `contagem_plus_data_v3`
  - `contagem_stake_user`
  - `auth_user`

---

## 2. Backups Separados Fora do Workspace (Armazenamento Seguro)

Diretório padrão externo ao workspace acessível à IA:
`%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\`

### 2.1 Backup de `.data/` (isolado na etapa `00.01`)
- Caminho: `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\data-backup-2026-12-15\.data`
- Conteúdo verificado (4 arquivos): `.session-secret`, `conference-forms.json`, e 2 arquivos em `uploads/`.

### 2.2 Backup do Repositório Git (`git bundle`)
- Caminho do bundle gerado na etapa `00.02`:
  `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\git-bundle-checkpoint-00.02.bundle`
- **Verificar integridade do bundle:**
  ```powershell
  git bundle verify "$env:LOCALAPPDATA\contagem-plus-backup-fora-do-workspace\git-bundle-checkpoint-00.02.bundle"
  ```
- **Testar restauração em cópia isolada:**
  ```powershell
  git clone "$env:LOCALAPPDATA\contagem-plus-backup-fora-do-workspace\git-bundle-checkpoint-00.02.bundle" "$env:TEMP\contagem-restore-test"
  ```
- **Reverter o workspace ao ponto de restauração (`00.02`):**
  ```powershell
  git status
  git checkout checkpoint-00.02-baseline
  # ou, para criar uma branch de recuperação a partir do checkpoint:
  git switch -c recuperacao-00.02 checkpoint-00.02-baseline
  ```

---

## 3. Procedimento Manual: Backup e Restauração Isolada do `LocalStorage` (Obrigatório para o Usuário)

> **Aviso importante:** O agente de IA não possui acesso direto ao `LocalStorage` do seu navegador pessoal e **não considera este backup concluído** até que você execute os passos abaixo e guarde o arquivo fora da pasta do projeto.

### 3.1 Exportar os dados do navegador (antes de qualquer alteração de dados)
1. Abra o Contagem+ no navegador onde os dados locais existem.
2. Abra o DevTools (`F12` ou `Ctrl+Shift+I`) → aba **Console**.
3. Execute o snippet abaixo para baixar um arquivo JSON com as chaves atuais do `LocalStorage`:
   ```javascript
   (() => {
     const keys = ['contagem_plus_data_v3', 'contagem_stake_user', 'auth_user'];
     const snapshot = {
       exportedAt: new Date().toISOString(),
       origin: location.origin,
       data: Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]))
     };
     const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
     const a = document.createElement('a');
     a.href = URL.createObjectURL(blob);
     a.download = `contagem-plus-localstorage-backup-${new Date().toISOString().slice(0, 10)}.json`;
     a.click();
     URL.revokeObjectURL(a.href);
   })();
   ```
4. Mova o arquivo `.json` baixado para fora do workspace do projeto, em:
   `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\`
   **Nunca** copie esse arquivo real para dentro do repositório Git ou da pasta `contagem+`.

### 3.2 Validar a restauração em perfil isolado (antes de alterar dados)
1. Abra uma janela anônima ou um perfil secundário do navegador apontando para o servidor local do Contagem+.
2. Abra o DevTools → **Console**, leia o conteúdo do arquivo JSON salvo e restaure as chaves em memória no perfil isolado:
   ```javascript
   // Cole o JSON exportado na variável `backup` antes de executar:
   // const backup = { ... };
   Object.entries(backup.data).forEach(([key, value]) => {
     if (value !== null) localStorage.setItem(key, value);
   });
   location.reload();
   ```
3. Confirme que unidades, membros, famílias e registros de frequência carregam corretamente no perfil isolado.
4. Somente após essa validação, prossiga com alterações de dados ou marque o checklist de backup manual concluído.

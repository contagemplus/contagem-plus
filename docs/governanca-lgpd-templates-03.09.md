# Kit de Governança LGPD — Rascunhos e Runbooks (Etapa 03.09)

> **Aviso obrigatório:** este material contém **rascunhos técnicos e operacionais** preparados para apoiar o **responsável pelo tratamento** (*controlador*). Ele **não substitui assessoria jurídica** e **não certifica conformidade legal automaticamente**. Preencha todos os campos `[PREENCHER PELO RESPONSÁVEL PELO TRATAMENTO]` e aprove formalmente antes de **`04.01` / `04.02`** (dados reais).

---

## Resumo Rápido para Preenchimento pelo Controlador

Antes de iniciar **`04.01` / `04.02`**, substitua todos os marcadores `[PREENCHER...]` abaixo pelos dados oficiais validados juridicamente:

1. **Identificação institucional e contato:** Estaca/Organização, Controlador e e-mail/canal do Encarregado (Art. 18 e Art. 41).
2. **Base legal (Art. 7º e Art. 11º):** hipótese legal aplicável a dados comuns e sensíveis de convicção religiosa/frequência.
3. **Menores `< 18` anos (Art. 14):** fluxo formal de confirmação de consentimento do responsável legal.
4. **Prazos de retenção e resposta:** frequência/atas, notas de ministração, confirmações de conferência, backups offline, `audit_logs` e SLA de resposta ao titular (Art. 18/19).
5. **Incidente e ANPD (Art. 48):** contato jurídico/ANPD para eventual comunicação.

Após preencher e revisar com assessoria jurídica, valide automaticamente:

```powershell
node scripts/verify-pre-0401-gates.mjs --strict-prod
```

---

## 1. Rascunho de Aviso de Privacidade (Login, Formulário Público e Exportações)

- **Identificação do aplicativo:** Contagem+ — aplicativo **não oficial** de apoio administrativo à liderança da `[PREENCHER: Estaca / Organização]`.
- **Responsável pelo tratamento (Controlador):** `[PREENCHER PELO RESPONSÁVEL PELO TRATAMENTO — nome completo / entidade e contato]`.
- **Encarregado / Canal do Titular (LGPD Art. 18 e Art. 41):** `[PREENCHER: e-mail ou canal oficial para solicitações de acesso, correção, anonimização ou eliminação]`.
- **Dados coletados:**
  - *Painel restrito:* identificação básica, unidade, organização, data de nascimento, contato opcional, frequência congregacional e registros internos de liderança (notas de ministração/coordenação não são exportadas nem enviadas a logs).
  - *Formulário público de conferência:* unidade, nome completo, data de nascimento, organização e respostas adicionais configuradas para o evento.
- **Finalidade exclusiva:** organizar reuniões, conferências, chamadas de frequência e acompanhamento autorizado pela liderança.
- **Base legal (LGPD Art. 7º e Art. 11º):** `[PREENCHER APÓS AVALIAÇÃO JURÍDICA — ex.: consentimento específico e destacado para dados sensíveis de convicção religiosa/frequência, ou outra hipótese legal aplicável]`.
- **Crianças e adolescentes (`< 18` anos — LGPD Art. 14):** confirmações de menores devem ser preenchidas pelos pais ou responsáveis legais. O sistema exclui nomes de menores do autocomplete público (`isMinorMemberForPublicDirectory`). `[PREENCHER: fluxo formal de validação do consentimento do responsável]`.
- **Compartilhamento e operadores:** infraestrutura gratuita (**Supabase Free** `sa-east-1`, **Vercel Hobby** `gru1`, **GitHub Free** apenas código-fonte sem dados reais). Fontes e ícones (`Roboto` e `Material Symbols Outlined`) são **100% self-hosted**, com zero requisições em runtime a Google Fonts. Zero venda de dados, zero rastreadores comerciais, zero envio de dados pessoais a APIs de IA em runtime.
- **Retenção e segurança:** acesso autenticado com `FORCE RLS` por estaca/unidade, `X-Robots-Tag: noindex, nofollow, noarchive`, `Cache-Control: no-store` em APIs sensíveis, expiração automática `D+1` de formulários de conferência (com expurgo do snapshot de diretório) e backups manuais fora do alcance de IA.
- **Direitos do titular:** confirmação de tratamento, acesso, correção, anonimização, portabilidade e eliminação podem ser solicitados pelo canal acima.

---

## 2. Matriz Sugerida de Retenção e Eliminação (Supabase Free `<= 500 MB`)

| Categoria | Prazo sugerido (a validar) | Ação ao encerrar o prazo | Responsável |
| --- | --- | --- | --- |
| Formulários públicos (`conference_confirmation_forms` + `unit_directory_snapshot`) | Autocomplete expira em **`D+1`** pós-última sessão (expurgo técnico automático) | Snapshot zerado (`[]`) ao encerrar/expirar; respostas excluídas após `[PREENCHER: ex.: 90 dias]` | Presidência / Secretaria da Estaca |
| Frequência congregacional e atas (`attendance_*`, `sacramental_minutes`) | `[PREENCHER: ex.: 24 a 60 meses]` | Arquivamento/anonimização agregada ou exclusão segura | Controlador / Liderança |
| Notas de ministração (`ministration_notes`, `coordination_notes`) | `[PREENCHER: ex.: revisão semestral]` | Remoção manual quando encerrada a necessidade | Liderança da Unidade |
| Backups manuais offline (`pg_dump` + JSON) | `[PREENCHER: ex.: manter últimos 4 semanais]` | Sobrescrita/exclusão segura do cofre offline | Operador autorizado (fora da IA) |
| Logs técnicos de provedores | Automático (`1 dia` Supabase Free / `1 hora` Vercel Hobby) | Retenção curta gerenciada pelo provedor | Automático |
| Trilha de auditoria (`public.audit_logs`) | `[PREENCHER: ex.: 12 meses]` | Expurgo periódico manual sem PII nos registros | Operador autorizado |

---

## 3. Runbook — Atendimento a Direitos do Titular (LGPD Art. 18)

Executar **fora do ambiente de IA**, exclusivamente com autorização da liderança responsável:

1. **Identificação e registro:** confirmar identidade do solicitante (ou responsável legal, no caso de `< 18` anos) e escopo da solicitação (acesso, correção, anonimização ou eliminação).
2. **Acesso / Portabilidade:** exportar exclusivamente os registros do titular (excluindo notas internas de terceiros) e entregar por canal seguro.
3. **Correção:** atualizar o cadastro no painel autorizado da unidade/estaca.
4. **Eliminação / Anonimização:**
   - Excluir confirmações públicas pelo painel de Conferências (`DELETE /api/conference-forms` gera `CONFERENCE_RESPONSE_DELETED` sanitizado em `public.audit_logs`).
   - Arquivar ou remover o membro conforme obrigações de histórico da organização.
   - Registrar a conclusão sem anexar dados sensíveis ao ticket/registro administrativo.
5. **Prazo de resposta:** `[PREENCHER conforme Art. 18/19 LGPD e avaliação jurídica]`.

---

## 4. Runbook — Resposta a Incidentes de Segurança (LGPD Art. 48)

1. **Contenção imediata (`0–30 min`):**
   - Revogar sessões/senhas ou desativar a conta afetada no painel oficial do Supabase Auth.
   - Encerrar imediatamente qualquer link público de conferência afetado (aciona expurgo `unitDirectorySnapshot = []`).
   - Rotacionar segredos/chaves se houver suspeita de exposição.
2. **Preservação urgente de evidências (antes da expiração!):**
   - Exportar imediatamente logs da **Vercel Hobby** (retenção curta de **`1 hora`**).
   - Exportar logs do **Supabase Free** (retenção curta de **`1 dia`**).
   - Salvar consulta de `public.audit_logs` no período do incidente (fora do Git/IA).
3. **Avaliação de risco e comunicação:**
   - Com o responsável pelo tratamento, avaliar se houve acesso não autorizado a dados sensíveis (convicção religiosa, notas de ministração ou menores `< 18`).
   - Decidir comunicação aos titulares e à **ANPD** dentro do prazo legal vigente (`[PREENCHER contato jurídico/ANPD]`).
4. **Recuperação:**
   - Validar o último backup íntegro com `node scripts/backup-restore-postgres.mjs verify --file <dump> --max-age-days 7` e ensaiar restauração em projeto isolado antes de qualquer virada.

---

## 5. Checklist de Revisão de DPAs / Termos e Transferência Internacional (Art. 33)

- [ ] **Supabase Free (`sa-east-1`):** revisar DPA vigente, política de pausa em 7 dias e ausência de backup automático/PITR no plano `$0`.
- [ ] **Vercel Hobby (`gru1`):** confirmar enquadramento estrito de **uso pessoal / não comercial**, `ssoProtection` em Preview e `webAnalytics` desativado.
- [ ] **GitHub Free (repositório público):** confirmar política interna de **zero dados reais, segredos ou fixtures identificáveis** no repositório e manutenção do `Gitleaks` obrigatório no CI.
- [ ] **Auditoria de IA (`03.11`):** concluir obrigatoriamente antes de **`04.01`**.

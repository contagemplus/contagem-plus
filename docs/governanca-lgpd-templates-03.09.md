# Kit de Governança LGPD — Aviso, Retenção e Runbooks (Etapa 03.09)

> **Aviso obrigatório:** este material contém **diretrizes técnicas e operacionais** preenchidas e revisadas em **`28/12/2026`** para apoiar o **responsável pelo tratamento** (*controlador*) da **Estaca Contagem Brasil de Sião**. Ele **não substitui assessoria jurídica** e **não certifica conformidade legal automaticamente**.

---

## Status de Preenchimento

Todos os campos operacionais abaixo foram preenchidos e padronizados para a **Estaca Contagem Brasil de Sião** em `28/12/2026` (sem CPF, telefone pessoal ou dados sensíveis de terceiros no repositório público).

Para revalidar automaticamente antes de qualquer liberação:

```powershell
node scripts/verify-pre-0401-gates.mjs --strict-prod
```

---

## 1. Aviso de Privacidade (Login, Formulário Público e Exportações)

- **Identificação do aplicativo:** Contagem+ — aplicativo **não oficial** de apoio administrativo à liderança da **Estaca Contagem Brasil de Sião**.
- **Responsável pelo tratamento (Controlador):** Liderança local da **Estaca Contagem Brasil de Sião**.
- **Encarregado / Canal do Titular (LGPD Art. 18 e Art. 41):** Secretaria local da Estaca Contagem Brasil de Sião — e-mail dedicado para contato: `contagemplus@gmail.com` (ou atendimento presencial junto ao Presidente da Estaca, Secretários ou Sumo Conselheiros da Estaca).
- **Dados coletados:**
  - *Painel restrito:* identificação básica, unidade, organização, data de nascimento, contato opcional, frequência congregacional e registros internos de liderança (notas de ministração/coordenação não são exportadas nem enviadas a logs).
  - *Formulário público de conferência:* unidade, nome completo, data de nascimento, organização e respostas adicionais configuradas para o evento.
- **Finalidade exclusiva:** organizar reuniões, conferências, chamadas de frequência e acompanhamento autorizado pela liderança.
- **Base legal (LGPD Art. 7º e Art. 11):** Consentimento específico e destacado do titular (ou de pelo menos um dos pais ou responsável legal, no caso de menores de 18 anos), nos termos do Art. 7º, I, Art. 11, I e Art. 14 da LGPD, revogável a qualquer momento pelo canal do titular.
- **Crianças e adolescentes (`< 18` anos — LGPD Art. 14):** confirmações de menores devem ser preenchidas pelos pais ou responsáveis legais. O sistema exclui nomes de menores do autocomplete público (`isMinorMemberForPublicDirectory`). O cadastro de crianças e adolescentes no painel restrito da unidade ocorre exclusivamente com ciência e autorização de pelo menos um dos pais ou responsável legal (coletada pela liderança da ala/ramo no acolhimento ou atualização cadastral). Nos formulários públicos de conferência, a confirmação de menores deve ser preenchida exclusivamente pelos pais ou responsáveis legais, que podem solicitar correção ou exclusão imediata a qualquer momento pelo canal do titular.
- **Compartilhamento e operadores:** infraestrutura gratuita (**Supabase Free** `sa-east-1`, **Vercel Hobby** `gru1`, **GitHub Free** apenas código-fonte sem dados reais). Fontes e ícones (`Roboto` e `Material Symbols Outlined`) são **100% self-hosted**, com zero requisições em runtime a Google Fonts. Zero venda de dados, zero rastreadores comerciais, zero envio de dados pessoais a APIs de IA em runtime.
- **Retenção e segurança:** acesso autenticado com `FORCE RLS` por estaca/unidade, `X-Robots-Tag: noindex, nofollow, noarchive`, `Cache-Control: no-store` em APIs sensíveis, expiração automática `D+1` de formulários de conferência (com expurgo do snapshot de diretório) e backups manuais fora do alcance de IA.
- **Direitos do titular:** confirmação de tratamento, acesso, correção, anonimização, portabilidade e eliminação podem ser solicitados pelo canal acima.

---

## 2. Matriz de Retenção e Eliminação (Supabase Free `<= 500 MB`)

| Categoria | Prazo definido | Ação ao encerrar o prazo | Responsável |
| --- | --- | --- | --- |
| Formulários públicos (`conference_confirmation_forms` + `unit_directory_snapshot`) | Autocomplete expira em **`D+1`** pós-última sessão (expurgo técnico automático). | Snapshot zerado (`[]`) ao encerrar/expirar; respostas excluídas 90 dias após o encerramento da conferência. | Presidência / Secretaria da Estaca |
| Frequência congregacional e atas (`attendance_*`, `sacramental_minutes`) | 36 meses (3 anos) para acompanhamento histórico da liderança, ou até solicitação de exclusão/anonimização pelo titular. | Arquivamento/anonimização agregada ou exclusão segura. | Controlador / Liderança |
| Notas de ministração (`ministration_notes`, `coordination_notes`) | Revisão semestral pela liderança da unidade. | Remoção manual quando encerrada a necessidade. | Liderança da Unidade |
| Backups manuais offline (`pg_dump` + JSON) | Manter os últimos 4 backups semanais (1 mês) em cofre offline criptografado, sobrescrevendo/excluindo os mais antigos. | Sobrescrita/exclusão segura do cofre offline. | Operador autorizado (fora da IA) |
| Logs técnicos de provedores | Automático (`1 dia` Supabase Free / `1 hora` Vercel Hobby). | Retenção curta gerenciada pelo provedor. | Automático |
| Trilha de auditoria (`public.audit_logs`) | 12 meses (registros técnicos sem nomes, senhas ou dados pessoais sensíveis). | Expurgo periódico manual sem PII nos registros. | Operador autorizado |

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
5. **Prazo de resposta:** Confirmação simplificada em até 48 horas úteis e atendimento completo (acesso, correção, portabilidade ou eliminação) em até 15 dias corridos a partir da confirmação de identidade, nos termos do Art. 19 da LGPD.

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
   - Comunicação à **ANPD** via portal oficial (`gov.br/anpd`) e aos titulares afetados em até **3 dias úteis** (ou prazo legal aplicável conforme Resolução CD/ANPD nº 15/2024), coordenada pelo Controlador/Encarregado e assessoria jurídica designada.
4. **Recuperação:**
   - Validar o último backup íntegro com `node scripts/backup-restore-postgres.mjs verify --file <dump> --max-age-days 7` e ensaiar restauração em projeto isolado antes de qualquer virada.

---

## 5. Checklist de Revisão de DPAs / Termos e Transferência Internacional (Art. 33)

- [x] **Supabase Free (`sa-east-1`):** DPA vigente, política de pausa em 7 dias (mitigada por backup semanal no meio da semana) e ausência de backup automático/PITR no plano `$0` revisados e aceitos.
- [x] **Vercel Hobby (`gru1`):** enquadramento estrito de **uso pessoal / não comercial / sem fins lucrativos**, `ssoProtection` em Preview e `webAnalytics` desativado confirmados.
- [x] **GitHub Free (repositório público):** política interna de **zero dados reais, segredos ou fixtures identificáveis** no repositório e manutenção do `Gitleaks` + `verify-public-repo-safety.mjs` obrigatórios no CI confirmados.
- [x] **Auditoria de IA (`03.11`):** concluída em `27/12/2026` (`docs/auditoria-agentes-ia-03.11.md`).

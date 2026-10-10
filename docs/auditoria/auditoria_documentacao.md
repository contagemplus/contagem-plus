# CONTAGEM+ — AUDITORIA DA DOCUMENTAÇÃO TÉCNICA (ETAPA 10)

> **Data de Análise:** Outubro/2026  
> **Status:** Diagnóstico Concluído — Divergências Mapeadas e Aprovadas  
> **Arquivos Analisados:** \`docs/*.md\`, \`.agents/skills/contagem-plus-core/SKILL.md\`, Código-Fonte Real  

---

## 1. Mapeamento Comparativo Documentação vs. Código Real

| Documento | Assunto | Alinhamento com Código Real | Divergências Identificadas |
| :--- | :--- | :---: | :--- |
| **\`regras_negocio.md\`** | Regras de unidades, membros, famílias, transferências e frequência. | **95% Alinhado** | Atualizado recentemente com regras de transferência individual, parcial e de família completa. |
| **\`arquitetura_atual.md\`** | Visão geral dos módulos principais. | **80% Alinhado** | Documentação sucinta; não menciona os novos sub-módulos do Sumo (conferências, escalas) nem o OCC do Storage. |
| **\`modelo_permissoes_papeis.md\`** | Modelo RBAC para controle de acesso. | **60% Alinhado (Conceitual)** | Define modelo de entidades Role/Permission futuro. O código implementa \`lib/auth/permissions.ts\` com simulação estática. |
| **\`mapa_migracao_dados.md\`** | Mapeamento de entidades para futuro banco relacional. | **⚠️ Divergência na Regra de Família** | Menciona erroneamente membros de uma mesma família vinculados a unidades distintas ("membros cruzados"), o que contraria a regra de isolamento rígido. |
| **\`auditoria_consistencia_duplicidades.md\`** | Relatório de auditoria anterior. | **85% Alinhado** | Ponto de atenção correto sobre conteúdos do Guia de Atuação. |
| **\`auditoria_mapeamento_atual.md\`** | Relatório de auditoria anterior. | **80% Alinhado** | Ainda trazia referências a "Famílias Inter-Unidades" de estudos preliminares. |
| **\`PLANO_EVOLUCAO_CONTAGEM_PLUS.md\`** | Histórico das 12 tarefas anteriores de estabilização. | **95% Alinhado** | Registro histórico fidedigno das correções prévias e da introdução de OCC e testes. |
| **\`contagem-plus-core/SKILL.md\`** | Regras canônicas de negócio para agentes. | **100% Alinhado (Fonte da Verdade)** | Define a regra de ouro: *Isolamento Familiar Rígido* e detalhes das transferências. |

---

## 2. Divergências Relevantes e Ações Recomendadas

### 📌 Divergência 1 (Crítica): Conceito de Família — "Inter-Unidades" vs. "Isolamento Familiar Rígido"
- **O que dizem os documentos antigos (\`mapa_migracao_dados.md\` e \`auditoria_mapeamento_atual.md\`):**
  Afirmam que uma família pode hospedar membros que frequentam unidades diferentes de forma simultânea e cruzada.
- **O que diz o código real (\`lib/services/unit-reorganization.ts\`, \`families.ts\`) e a skill canônica (\`contagem-plus-core\`):**
  **Não existe família compartilhada entre unidades.** Cada família pertence estrita e exclusivamente à unidade registrada em \`unitFamily.unitId\`.
  Na transferência individual ou parcial, os transferidos chegam ao destino **sem vínculo familiar**. Apenas na transferência explícita de família completa a família é migrada de forma integral.
- **Resolução / Decisão Técnica:**
  A documentação em \`docs/mapa_migracao_dados.md\` deve ser atualizada para expurgar a menção a "membros frequentando de forma cruzada", oficializando a regra de **Isolamento Familiar Rígido**.

---

### 📌 Divergência 2: Modelo de Permissões (RBAC)
- **O que diz o documento (\`modelo_permissoes_papeis.md\`):**
  Projeta tabelas relacionais de \`Role\`, \`Permission\`, com atribuição por usuário.
- **O que o código real implementa:**
  O arquivo \`lib/auth/permissions.ts\` implementa funções de *Policy* (\`canEditUnit\`, \`canManageAttendance\`, etc.), operando sobre o papel atual do usuário logado no mock de desenvolvimento (\`admin\`, \`secretario\`, \`lider\`).
- **Resolução:**
  Manter o comportamento atual durante toda a fase de \`localStorage\`, com a camada \`lib/auth/permissions.ts\` servindo de fronteira para a futura injeção de claims do banco definitivo.

---

### 📌 Divergência 3: Atas Sacramentais — Riqueza Funcional não Documentada
- **O que diz o documento (\`arquitetura_atual.md\`):**
  Descreve Atas de forma superficial como "leitura em cards e exportação de PDF".
- **O que o código real implementa:**
  - Modo Foco com diminuição de opacidade dos cards secundários.
  - Modo Púlpito com tipografia grande e alto contraste para uso na tribuna.
  - Editor interativo com seções de boas-vindas, assuntos da ala, bênção do sacramento e oradores.
  - Carregamento dinâmico (\`lazy import\`) dos motores de PDF para não pesar o bundle inicial.
- **Resolução:**
  Atualizar \`docs/arquitetura_atual.md\` para refletir a amplitude real da funcionalidade.

---

### 📌 Divergência 4: Concorrência Otimista (OCC) e Sincronização de Storage
- **O que diz a documentação geral:**
  Trata o \`localStorage\` apenas como "banco temporário de desenvolvimento".
- **O que o código real implementa:**
  Possui um subsistema de **Optimistic Concurrency Control (OCC)** com versionamento atômico \`_version\`, detecção de conflitos, propagação de eventos entre abas (\`StorageEvent\` + \`dbTick\`) e captura preventiva de \`QuotaExceededError\`.
- **Resolução:**
  Registrar a arquitetura de OCC na documentação técnica para orientar os desenvolvedores durante toda a fase de testes.

---

## 3. Conclusão da Etapa 10

A documentação do Contagem+ é de excelente qualidade técnica, necessitando apenas do alinhamento pontual no conceito de isolamento familiar (para evitar confusão com o rascunho anterior de famílias cruzadas) e da incorporação das melhorias de alta sofisticação já codificadas no sistema (Modo Púlpito de Atas e OCC do Storage).

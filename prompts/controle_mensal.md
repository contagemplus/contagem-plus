# CONTAGEM+ — Otimização do Controle Mensal e da Página Coordenação Missionária

Quero realizar uma revisão e implementação de melhorias na página **Coordenação Missionária** do módulo Conselho e no card correspondente da página principal do Conselho da Estaca.

Utilize as skills já instaladas no Antigravity, especialmente `contagem-plus-core`, e siga os padrões existentes de UX/UI, responsividade, acessibilidade e arquitetura do projeto.

Antes de modificar os arquivos, analise a implementação atual para identificar os componentes e serviços que devem ser reutilizados.

**Objetivo:** tornar a página mais limpa, profissional, intuitiva e agradável de utilizar em celulares pequenos, corrigindo a lógica das semanas e removendo informações visuais redundantes.

Não recrie o módulo. Preserve todas as funcionalidades existentes, os registros, as permissões e o histórico.

---

## 1. Corrigir a divisão das semanas do controle mensal

Atualmente, o controle mensal está utilizando semanas completas do calendário, incluindo datas do mês anterior e do seguinte.

Exemplos do problema:

- Setembro: Semana 1 — 30/08 a 05/09.
- Setembro: Semana 5 — 27/09 a 03/10.
- Outubro: Semana 1 — 27/09 a 03/10.

Esse modelo não é adequado à apresentação do controle mensal, pois o usuário seleciona um mês específico e espera acompanhar apenas as datas daquele mês.

### Nova regra

Dividir o mês em períodos internos, sem incluir datas de outros meses:

| Período | Datas |
|---|---|
| Semana 1 | Dia 01 ao 07 |
| Semana 2 | Dia 08 ao 14 |
| Semana 3 | Dia 15 ao 21 |
| Semana 4 | Dia 22 ao 28 |
| Semana 5 | Dia 29 até o último dia do mês |

A nomenclatura "Semana" pode ser preservada para manter a familiaridade com a interface, mas esses intervalos devem ser tratados tecnicamente como períodos do controle mensal, não como semanas completas de domingo a sábado.

### Exemplos

**Setembro de 2026**

- Semana 1 — 01/09 a 07/09.
- Semana 2 — 08/09 a 14/09.
- Semana 3 — 15/09 a 21/09.
- Semana 4 — 22/09 a 28/09.
- Semana 5 — 29/09 a 30/09.

**Outubro de 2026**

- Semana 1 — 01/10 a 07/10.
- Semana 2 — 08/10 a 14/10.
- Semana 3 — 15/10 a 21/10.
- Semana 4 — 22/10 a 28/10.
- Semana 5 — 29/10 a 31/10.

### Quantidade de períodos

- Meses de 28 dias: quatro períodos.
- Meses de 29, 30 ou 31 dias: cinco períodos.
- Não incluir datas externas ao mês selecionado.

### Atenção à programação de cada unidade

A existência de cinco períodos não significa que uma unidade tenha realizado ou devesse realizar cinco reuniões.

Considerar o dia habitual de coordenação de cada unidade.

Se uma unidade realiza reuniões às sextas-feiras e o quinto período não contém uma sexta-feira, não considerar esse período como uma reunião não realizada.

Quando a programação estiver definida, diferenciar corretamente:

- Realizada.
- Não realizada.
- Não informada.
- Não aplicável, quando não existe reunião programada para o período.

Não confundir "Não informado" com "Não aplicável".

Quando o dia habitual da reunião ainda não estiver cadastrado, não presumir automaticamente que houve uma reunião programada.

### Aplicação

Atualizar a lógica de maneira consistente:

- No card do Conselho da Estaca.
- Na página Coordenação Missionária.
- No modo de edição do controle mensal.
- Nas legendas dos períodos.
- Nos indicadores e resumos relacionados.

Preservar os dados já salvos.

Não remapear registros antigos somente pelo número da coluna quando isso puder alterar seu significado. Utilizar as datas reais disponíveis e tratar os casos ambíguos sem sobrescrever informações.

---

## 2. Melhorar o card Programação das Reuniões

Na página Coordenação Missionária, o primeiro card apresenta:

**Programação das Reuniões**

Atualmente, existe um token abaixo do título exibindo a quantidade de unidades, como "6 unidades".

### Alteração

Remover completamente esse token.

Preservar:

- Título do card.
- Ícone.
- Descrição.
- Botão de expandir/recolher.
- Lista de unidades.
- Dia e horário habituais.
- Acesso às informações de cada unidade.

Reorganizar o cabeçalho para aproveitar melhor o espaço liberado.

Evitar deixar um espaço vazio onde anteriormente estava o token.

O cabeçalho deve ficar compacto e visualmente equilibrado.

---

## 3. Melhorar o card Controle da Coordenação Missionária

### 3.1. Remover tokens redundantes

Atualmente, o cabeçalho apresenta tokens como:

- Outubro / 2026.
- 17 realizadas.

Remover esses dois tokens do cabeçalho.

A data já é apresentada pelos seletores de mês e ano, portanto não precisa aparecer novamente.

A quantidade de reuniões realizadas não precisa ficar destacada nesse cabeçalho, pois o controle e os indicadores já oferecem informações relacionadas.

Preservar o título:

**Controle da Coordenação Missionária**

### 3.2. Comportamento do subtítulo

Atualmente, o card apresenta um texto semelhante a:

"Acompanhamento mensal das 5 semanas."

Quero um comportamento dinâmico:

- **Card recolhido:** o subtítulo pode aparecer discretamente.
- **Card expandido:** ocultar o subtítulo para reduzir o espaço ocupado.

Quando o card estiver expandido, o usuário já estará visualizando os seletores e a tabela, não sendo necessário repetir a finalidade do card.

### 3.3. Organização do cabeçalho

No mobile, apresentar:

- Ícone.
- Título completo.
- Botão de expandir/recolher.

Evitar excesso de badges, textos auxiliares e informações redundantes.

A informação mais importante deve ser o título do card.

### 3.4. Preservar os controles

Não remover:

- Seletor de mês.
- Seletor de ano.
- Botão Editar controle mensal.
- Tabela das unidades.
- Indicadores semanais.
- Legenda das situações.
- Períodos das semanas.

Ajustar apenas a disposição e as informações desnecessárias.

---

## 4. Melhorar a apresentação dos períodos semanais

No final da tabela, atualmente existe uma legenda dos períodos.

Preservar essa funcionalidade, mas atualizar as datas de acordo com a nova regra mensal.

### Melhoria visual

A apresentação deve ser organizada e fácil de compreender em celulares pequenos.

Evitar colocar muitos períodos na mesma linha, causando textos excessivamente comprimidos.

Sugestão:

**Períodos do mês**

Semana 1 — 01/10 a 07/10

Semana 2 — 08/10 a 14/10

Semana 3 — 15/10 a 21/10

Semana 4 — 22/10 a 28/10

Semana 5 — 29/10 a 31/10

É permitido adotar uma organização compacta em duas colunas quando houver espaço suficiente, desde que os textos permaneçam legíveis.

No mobile, priorizar a legibilidade e evitar que datas ou títulos fiquem espremidos.

No desktop, aproveitar o espaço horizontal disponível.

---

## 5. Melhorar o card Qualidade do Planejamento

Atualmente, o título do card é:

"Acompanhamento e Qualidade do Planejamento"

### Alterar para:

**Qualidade do Planejamento**

Remover o subtítulo descritivo abaixo do título.

O card deve ser mais objetivo.

### 5.1. Preservar os indicadores principais

Manter os indicadores relacionados à qualidade das decisões e do acompanhamento, como:

- Execução do plano.
- Efetividade.
- Pendências ativas.
- Precisam de ajustes.

Preservar os cálculos existentes, corrigindo eventuais inconsistências identificadas.

### 5.2. Remover o card Ação da Estaca Necessária

Excluir da interface desse painel o card identificado como:

**Ação da Estaca Necessária**

Não deixar espaços vazios após a exclusão.

Reorganizar os indicadores restantes em uma grade equilibrada, especialmente no celular.

A remoção visual não deve excluir designações ou solicitações administrativas legítimas do banco de dados.

### 5.3. Melhorar as cores dos indicadores

Atualmente, os textos dos indicadores **Efetividade** e **Precisam de ajustes** apresentam cores muito claras, com contraste insuficiente.

Corrigir as cores:

**Efetividade**
- Utilizar um verde mais escuro e legível.
- Manter o fundo suave.
- Garantir boa distinção entre título, valor e descrição.

**Precisam de ajustes**
- Utilizar um tom mais escuro e contrastante.
- Evitar amarelo muito claro sobre fundo claro.
- Preservar o significado visual de atenção sem utilizar cores excessivamente fortes.

Aplicar a correção nos:

- Títulos.
- Números.
- Textos auxiliares.
- Ícones, quando necessário.

Preferir os tokens do design system e verificar o contraste WCAG AA.

Não utilizar cores de fonte muito claras apenas para combinar com a cor de fundo.

---

## 6. Remover o aviso Atenção da Presidência da Estaca / Sumo

Atualmente, abaixo dos indicadores existe um card de aviso identificado como:

**Atenção da Presidência da Estaca / Sumo Conselho**

Remover esse card da página Coordenação Missionária.

Ele ocupa uma área considerável no celular e repete informações de acompanhamento administrativo que podem ser tratadas nos recursos próprios de planejamento e designações.

### Regras

- Remover o aviso apenas da apresentação nessa página.
- Não excluir registros de apoio ou designações já existentes.
- Não alterar as permissões dos sumos conselheiros.
- Não comprometer os indicadores restantes.
- Reorganizar os espaçamentos após a remoção.

O objetivo é simplificar a página, não eliminar a capacidade de registrar necessidades de apoio à estaca em outras funcionalidades apropriadas.

---

## 7. Melhorar o Histórico de Reuniões

Na seção **Histórico de Reuniões**, cada card apresenta um badge indicando o formato, como:

"Presencial"

### Alteração

Remover essa indicação dos cards do histórico.

Preservar:

- Nome da unidade.
- Data.
- Horário.
- Informações resumidas relevantes.
- Botão Ver detalhes.
- Identificação do registro conforme as funcionalidades existentes.

O formato presencial ou online pode continuar disponível dentro dos detalhes da reunião, mas não precisa ocupar espaço no card resumido.

### Revisão visual

Após remover o badge:

- Reorganizar o cabeçalho.
- Melhorar o alinhamento das informações.
- Evitar espaços vazios.
- Manter uma aparência compacta e consistente.

Não alterar o funcionamento do histórico nem os dados das reuniões.

---

## 8. Revisão geral da experiência mobile-first

Depois das mudanças, faça uma revisão visual completa da página Coordenação Missionária.

Priorize smartphones de:

- 320 px.
- 360 px.
- 390 px.
- 430 px.

### Verificar especialmente

- Títulos completos.
- Espaçamentos verticais.
- Alinhamento dos ícones.
- Disposição dos controles.
- Tamanho das fontes.
- Contraste das cores.
- Tamanho das áreas de toque.
- Organização dos indicadores.
- Comportamento dos cards expansíveis.
- Legibilidade da tabela.
- Legenda dos períodos.
- Botões e ações do histórico.

### Evitar

- Informações repetidas.
- Excesso de badges.
- Títulos cortados.
- Textos de cores muito claras.
- Cartões excessivamente altos.
- Espaços vazios desnecessários.
- Rolagem horizontal da página inteira.
- Informações essenciais escondidas por reticências.

A tabela de controle pode possuir rolagem horizontal própria quando necessário, sem comprometer a rolagem vertical da página.

Não quero diminuir todos os elementos indiscriminadamente. Quero melhor aproveitamento do espaço com fontes legíveis e informações bem organizadas.

---

## 9. Preservação das funcionalidades

Estas alterações não devem prejudicar:

- Programação das reuniões das unidades.
- Edição do controle mensal.
- Registro de reuniões realizadas.
- Histórico.
- Reunião Guiada de Coordenação Missionária.
- Guia Prático de Coordenação Missionária.
- Designações.
- Indicadores.
- Permissões dos líderes.
- Isolamento entre unidades.

Não modificar desnecessariamente a arquitetura existente.

Não remover informações dos registros apenas porque foram retiradas da interface.

---

## 10. Validações obrigatórias

Após implementar, testar:

### Calendário

1. Fevereiro de 2026, com quatro períodos.
2. Setembro de 2026, com cinco períodos.
3. Outubro de 2026, com cinco períodos.
4. Meses com 29, 30 e 31 dias.
5. Ausência de datas de meses diferentes na legenda.
6. Unidade cujo dia habitual não aparece no quinto período.
7. Correta diferenciação entre não informado e não aplicável.
8. Compatibilidade e preservação dos registros antigos.

### Cards

9. Remoção do badge de quantidade de unidades da Programação.
10. Remoção dos badges de data e quantidade realizada do Controle.
11. Subtítulo do Controle oculto quando expandido.
12. Preservação dos seletores e da edição do controle.
13. Título atualizado para Qualidade do Planejamento.
14. Remoção do subtítulo desse card.
15. Remoção do card Ação da Estaca Necessária.
16. Remoção do aviso Atenção da Presidência da Estaca / Sumo Conselho.
17. Contraste correto dos indicadores Efetividade e Precisam de ajustes.
18. Remoção do badge Presencial dos cards do histórico.

### Responsividade

19. Testar a página em 320, 360, 390 e 430 px.
20. Conferir que a tabela permanece legível.
21. Verificar a organização dos períodos.
22. Confirmar ausência de cortes e sobreposições.
23. Verificar expansão e recolhimento dos cards.

### Funcionamento

24. Alterar um controle semanal, salvar e recarregar.
25. Confirmar que os indicadores são atualizados corretamente.
26. Verificar que o histórico permanece intacto.
27. Executar os testes automatizados pertinentes.
28. Executar a checagem TypeScript e o build disponíveis.

Não declarar testes como concluídos caso não tenham sido executados.

---

## 11. Entrega

Implemente as alterações diretamente no projeto.

Antes de modificar, verifique os componentes existentes e evite recriar funcionalidades.

Ao finalizar, apresente:

- Alterações implementadas.
- Arquivos modificados.
- Regras do calendário corrigidas.
- Melhorias de UX/UI.
- Resultados dos testes.
- Eventuais limitações.

## Resultado esperado

A página Coordenação Missionária deve apresentar uma interface mais limpa, profissional e intuitiva.

O controle mensal deve trabalhar somente com datas do mês selecionado.

Os cards devem apresentar apenas as informações realmente úteis, eliminando badges, subtítulos e avisos redundantes.

Os indicadores devem possuir contraste adequado e o histórico deve ficar mais compacto.

**A experiência final deve priorizar clareza, legibilidade e facilidade de uso em smartphones pequenos, mantendo todas as funcionalidades existentes do Contagem+.**
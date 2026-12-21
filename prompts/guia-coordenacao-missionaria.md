# CONTAGEM+ — Implementar Guia Prático de Coordenação Missionária

## 1. Objetivo geral

Quero implementar uma nova funcionalidade na página **Coordenação Missionária**, localizada no módulo Conselho do Contagem+.

A funcionalidade será chamada:

**Guia Prático de Coordenação Missionária**

Subtítulo: **Orientações para os Sumos Conselheiros**

O objetivo é disponibilizar um recurso prático de estudo, consulta e orientação que ajude os sumos conselheiros a compreender suas responsabilidades, orientar os líderes das alas e fortalecer as reuniões semanais de coordenação missionária.

A nova funcionalidade deverá seguir o **mesmo modelo robusto de organização, visualização, navegação, edição e gerenciamento de conteúdo da página Mordomias e Acompanhamento**.

O guia terá inicialmente seis tópicos, mas sua estrutura deve ser dinâmica, permitindo que os administradores autorizados da estaca criem novos tópicos, acrescentem informações, reorganizem assuntos e atualizem o conteúdo sem necessidade de modificar o código.

**O guia não será um formulário nem uma ata de reunião. Será uma ferramenta de consulta e orientação para os líderes.**

## 2. Análise do projeto e utilização das skills

Antes de iniciar a implementação:

1. Identifique e utilize as skills já instaladas no Antigravity relevantes para arquitetura, React, Next.js, UX/UI, acessibilidade, responsividade e testes.
2. Consulte especialmente a skill `contagem-plus-core`, caso esteja disponível.
3. Analise a estrutura atual do módulo Conselho e da página Coordenação Missionária.
4. Examine detalhadamente como funciona a página **Mordomias e Acompanhamento**, incluindo seu modo de visualização e sua página de edição.
5. Reaproveite os componentes, serviços, padrões visuais, permissões e mecanismos de persistência existentes sempre que apropriado.
6. Preserve a identidade visual e as regras de responsividade do Contagem+.

Verifique especialmente os componentes e serviços utilizados nas rotas:

- `/estaca/sumo/mordomias`
- `/estaca/sumo/mordomias/editar`
- `/estaca/sumo/coordenacao-missionaria`

Confirme os caminhos reais dos arquivos antes de modificar qualquer componente.

**Não quero apenas a elaboração de um plano. Implemente a funcionalidade completa e execute os testes necessários.**

---

# PARTE I — INTEGRAÇÃO NO MÓDULO CONSELHO

## 3. Criar card de acesso ao guia

Na página Coordenação Missionária, adicionar um novo card clicável **imediatamente abaixo do card Controle de Coordenação Missionária**.

O card deve seguir o padrão visual já utilizado no módulo Conselho.

**Título:** Guia Prático de Coordenação Missionária

**Descrição:** Responsabilidades dos sumos conselheiros, orientações para as reuniões e acompanhamento das alas.

**Ícone:** Livro aberto ou ícone equivalente disponível no design system.

**Comportamento:**

- O card inteiro deve funcionar como botão.
- Apresentar indicador discreto de navegação.
- Possuir área de toque confortável.
- Respeitar os espaçamentos, bordas, cores e hierarquia dos demais cards.
- Abrir uma página dedicada ao guia.

Rota sugerida:

`/estaca/sumo/coordenacao-missionaria/guia`

Não modificar as funcionalidades existentes de controle mensal, histórico e reuniões guiadas.

## 4. Estrutura da página do guia

Criar uma página dedicada, seguindo o padrão robusto de **Mordomias e Acompanhamento**.

### Cabeçalho

Apresentar:

- Botão Voltar.
- Título: Guia Prático de Coordenação Missionária.
- Subtítulo: Orientações para os Sumos Conselheiros.
- Botão **Editar conteúdo**, no topo da página, visível somente para usuários com permissão apropriada.

No celular, organizar os elementos verticalmente quando necessário para evitar textos comprimidos.

### Área de consulta

Apresentar os tópicos do guia como cartões expansíveis.

Cada cartão deverá possuir:

- Numeração automática.
- Título.
- Ícone discreto, quando apropriado.
- Conteúdo dividido em subtítulos, parágrafos e listas.
- Destaques para orientações importantes.
- Referências oficiais clicáveis.
- Indicador de expansão e recolhimento.

### Recursos de navegação

Implementar:

- Barra de pesquisa por palavras-chave.
- Botão Expandir todos.
- Botão Recolher todos.
- Expansão independente dos tópicos.
- Busca também nos subtítulos e conteúdos internos.
- Resultados de busca que permitam localizar facilmente o trecho correspondente.

A página deve ser rápida de consultar durante uma reunião ou conversa com outro líder.

Não copiar recursos de Mordomias e Acompanhamento que não tenham aplicação nesse guia.

---

# PARTE II — CONTEÚDO INICIAL DO GUIA

O sistema deverá ser inicializado com os seis tópicos abaixo.

Eles serão o conteúdo padrão do guia, mas poderão ser editados e ampliados posteriormente pelos usuários autorizados.

Os textos devem ser apresentados de maneira organizada, com subtítulos, listas e referências clicáveis.

## Tópico 1 — Qual é o papel do sumo conselheiro?

Sob a direção da presidência da estaca, os sumos conselheiros instruem e apoiam as presidências dos quóruns de élderes e os líderes de missão das alas, nas unidades e quóruns de suas designações.

### Na prática, como pode ajudar?

- Ajudar os líderes a compreender suas responsabilidades missionárias.
- Orientá-los sobre como realizar reuniões semanais eficazes.
- Incentivar a participação dos missionários, jovens e organizações.
- Acompanhar as necessidades das unidades e oferecer apoio.
- Ajudar os líderes a trabalhar em união, respeitando suas responsabilidades.

### Importante

O sumo conselheiro não é responsável por dirigir regularmente a coordenação missionária semanal da ala.

Sua função principal é instruir, orientar e fortalecer os líderes locais para que desempenhem suas próprias responsabilidades.

**Referência oficial:** Manual Geral, 23.5.3.

https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por

## Tópico 2 — Como funciona a reunião de coordenação missionária?

**Frequência:** Semanal.

**Formato:** Breve e informal, presencial ou on-line.

### Quem dirige?

- O líder de missão da ala, quando chamado.
- Caso não exista, um membro da presidência do quórum de élderes designado para essa responsabilidade.

### Quem deve ser convidado?

- Representantes designados das presidências do quórum de élderes, Sociedade de Socorro e Primária.
- Missionários de ala.
- Missionários de tempo integral.
- Um assistente do quórum de sacerdotes ou, se não houver sacerdotes, o presidente do quórum de mestres ou diáconos.
- Uma integrante da presidência da classe das Moças mais velhas.

Os participantes contribuem conforme suas designações e as necessidades da unidade.

### Qual é o objetivo?

Coordenar esforços para ajudar as pessoas que estão sendo ensinadas, os membros novos e os que estão retornando à Igreja a se aproximarem de Jesus Cristo e progredirem no caminho do convênio.

A reunião não deve se concentrar apenas em números ou relatórios, mas em identificar necessidades e planejar como ajudar as pessoas.

**Referência oficial:** Manual Geral, 23.4.

https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por

## Tópico 3 — Quais assuntos devem ser abordados?

A reunião deve considerar quatro assuntos principais, dando prioridade às necessidades das pessoas.

### 1. Pessoas que estão sendo ensinadas pelos missionários

- Como os membros podem participar das lições?
- Quem pode oferecer amizade e acolhimento?
- Como ajudar essas pessoas a participar das reuniões e atividades?
- De que apoio os missionários precisam nesta semana?

### 2. Membros recentemente batizados

- Estão sendo acolhidos e desenvolvendo amizades na ala?
- Estão recebendo apoio e oportunidades de servir?
- As lições missionárias estão sendo ensinadas novamente?
- Como ajudá-los a continuar no caminho do convênio?

### 3. Membros que estão retornando e famílias em que nem todos são membros

- Como demonstrar amizade, amor e apoio?
- Que convites ou oportunidades de participação seriam apropriados?
- Como os missionários e membros podem trabalhar juntos?
- Existe alguma necessidade que os líderes possam ajudar a atender?

### 4. Encontrar pessoas para ensinar

- Como incentivar os membros a amar, compartilhar e convidar?
- Quais atividades podem envolver amigos e vizinhos?
- Como os jovens podem participar do trabalho missionário?
- Existem oportunidades naturais de compartilhar o evangelho?

### Orientação prática

Não é necessário dedicar o mesmo tempo a todos os assuntos em todas as reuniões.

A coordenação deve priorizar as necessidades mais importantes daquela semana.

**Referências oficiais:**

Manual Geral, 23.4.

https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por

Pregar Meu Evangelho, capítulo 13.

https://www.churchofjesuschrist.org/study/manual/preach-my-gospel-2023/21-chapter-13?lang=por

## Tópico 4 — Passo a passo para realizar a reunião

O roteiro abaixo é uma sugestão prática baseada nas orientações oficiais da Igreja.

O Manual Geral não exige essa sequência exata nem estabelece uma duração específica.

### 1º — Preparação

O líder responsável conversa com os missionários, consulta os recursos oficiais de progresso e identifica as necessidades que precisam ser discutidas.

### 2º — Abertura e acompanhamento

Inicia a reunião de forma breve e verifica os compromissos anteriores.

Perguntas úteis:

- O que foi realizado?
- O que ainda está pendente?
- A ação ajudou?
- Precisamos continuar ou mudar alguma abordagem?

### 3º — Discussão das necessidades

Percorre os assuntos da coordenação, priorizando as pessoas que precisam de apoio naquela semana.

### 4º — Definição das ações

Para cada necessidade que exigir encaminhamento, procurar responder:

- O que será feito?
- Quem ficará responsável?
- Como será realizado?
- Quando acontecerá?
- Quem acompanhará o resultado?

### 5º — Encerramento

Confirmar as designações e incentivar os participantes a colocar os planos em prática durante a semana.

### Lembrete

O trabalho mais importante acontece depois da reunião, por meio do serviço, dos convites, da amizade e do acompanhamento das pessoas.

**Referência oficial:** Ideias para as reuniões de coordenação missionária semanais.

https://www.churchofjesuschrist.org/study/manual/sharing-the-gospel-resources-for-leaders/02-effective-coordination-with-missionaries?lang=por

## Tópico 5 — Como o sumo conselheiro pode acompanhar as alas?

O sumo conselheiro pode utilizar algumas perguntas práticas em seus contatos e treinamentos com os líderes das unidades.

Essas perguntas são sugestões de acompanhamento, não um relatório adicional exigido pelo Manual Geral.

### Cinco perguntas úteis

1. A coordenação missionária está acontecendo semanalmente?
2. Os participantes compreendem suas responsabilidades?
3. As reuniões estão concentradas nas necessidades das pessoas?
4. As ações combinadas estão sendo realizadas e acompanhadas?
5. De que orientação ou apoio a unidade precisa?

### Como o sumo conselheiro pode ajudar?

- Oferecer instrução e orientação.
- Compartilhar recursos oficiais da Igreja.
- Incentivar soluções apropriadas à realidade de cada unidade.
- Ajudar os líderes a identificar dificuldades na coordenação.
- Encaminhar à presidência da estaca as necessidades que exigirem apoio adicional.

### Importante

Evite transformar o acompanhamento em cobrança de números ou relatórios adicionais.

O objetivo é fortalecer os líderes para que possam cuidar melhor das pessoas.

**Referências oficiais:** Manual Geral, 23.5.2 e 23.5.3.

https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por

## Tópico 6 — Princípios para uma coordenação eficaz

### Concentre-se nas pessoas

O propósito é ajudá-las a se achegarem a Jesus Cristo.

### Planeje ações específicas

Cada designação deve ter um responsável e um acompanhamento apropriado.

### Envolva os jovens

Valorize suas ideias e ofereça oportunidades significativas de participação.

### Trabalhe em união

Incentive a cooperação entre organizações, líderes e missionários.

### Acompanhe durante a semana

Não espere pela próxima reunião para cumprir os compromissos.

### Respeite a confidencialidade

Utilize os sistemas oficiais da Igreja para consultar e registrar informações pessoais protegidas.

### Lembrete final

Uma coordenação missionária eficaz não é medida pela quantidade de assuntos discutidos, mas pela maneira como os participantes trabalham juntos para abençoar vidas.

**Referências oficiais:**

Manual Geral, 23.4.

https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por

Ideias para as reuniões de coordenação missionária semanais.

https://www.churchofjesuschrist.org/study/manual/sharing-the-gospel-resources-for-leaders/02-effective-coordination-with-missionaries?lang=por

---

# PARTE III — GERENCIAMENTO COMPLETO DO CONTEÚDO

## 5. Criar página de edição e gerenciamento

No topo da página do guia, adicionar o botão:

**Editar conteúdo**

Ao clicar, abrir uma página dedicada para gerenciamento do guia.

Rota sugerida:

`/estaca/sumo/coordenacao-missionaria/guia/editar`

A página deve seguir a estrutura robusta de edição existente em Mordomias e Acompanhamento.

**Importante: a edição não pode ficar limitada aos seis tópicos originais.**

Quero que o guia seja totalmente dinâmico e possa ser ampliado continuamente pela liderança autorizada.

## 6. Criar, editar e organizar tópicos

Permitir:

- Criar novos tópicos.
- Editar o título dos tópicos existentes.
- Editar ou acrescentar descrições.
- Reorganizar a ordem dos tópicos.
- Ocultar ou arquivar tópicos.
- Excluir tópicos personalizados mediante confirmação.
- Restaurar o conteúdo inicial dos tópicos originais.
- Visualizar previamente as alterações.

### Novo tópico

Adicionar um botão visível:

**+ Novo tópico**

Ao criar um tópico, permitir definir:

- Título.
- Descrição opcional.
- Ícone opcional, quando o padrão existente comportar.
- Conteúdo inicial.
- Posição de apresentação.

O novo tópico deve aparecer automaticamente na página principal do guia após o salvamento.

Não criar limites fixos de seis tópicos.

A numeração deve ser atualizada automaticamente conforme a ordem definida.

### Reorganização

Permitir mover tópicos para cima ou para baixo.

No celular, priorizar botões de reorganização acessíveis em vez de depender exclusivamente de arrastar e soltar.

A reorganização não deve alterar os identificadores dos tópicos nem comprometer seu conteúdo.

## 7. Acrescentar conteúdos dentro dos tópicos

Cada tópico deve ser composto por blocos de conteúdo independentes, permitindo acrescentar informações sem precisar reescrever o tópico inteiro.

O editor deverá permitir criar:

### Subtítulos

Para organizar um assunto em seções menores.

### Parágrafos

Para explicações, orientações e informações complementares.

### Listas

Permitir listas com marcadores ou numeração.

### Passo a passo

Para instruções sequenciais e procedimentos práticos.

### Orientações importantes

Blocos de destaque discreto para observações, cuidados e lembretes.

### Perguntas práticas

Para auxiliar o sumo conselheiro durante treinamentos e conversas com líderes.

### Referências

Links para o Manual Geral, Pregar Meu Evangelho e outros recursos oficiais da Igreja.

Cada bloco deve permitir:

- Editar.
- Reorganizar.
- Excluir.
- Acrescentar conteúdo antes ou depois.
- Visualizar o resultado.

### Exemplo de utilização

Dentro do tópico "Como o sumo conselheiro pode acompanhar as alas?", um administrador poderá acrescentar:

**Novo subtópico:** Como orientar um líder de missão recém-chamado.

Em seguida, poderá incluir uma introdução, uma lista de orientações, perguntas práticas e referências oficiais.

Tudo isso deve ser possível pelo editor, sem necessidade de modificar o código.

## 8. Experiência de edição

A página de edição deve ser intuitiva, organizada e funcional em celulares pequenos.

### Estrutura sugerida

**Área superior**

- Botão Voltar.
- Título: Editar Guia de Coordenação Missionária.
- Botão para salvar alterações.

**Gerenciamento de tópicos**

- Lista de tópicos existentes.
- Botão Novo tópico.
- Opções de editar, reorganizar e excluir.

**Edição do tópico selecionado**

- Campo de título.
- Campo de descrição.
- Lista dos blocos de conteúdo.
- Botão Adicionar conteúdo.
- Ferramentas de edição e reorganização.

**Ações finais**

- Visualizar prévia.
- Salvar alterações.
- Cancelar alterações.

Não exigir que o usuário edite Markdown, JSON ou código-fonte.

Utilizar um editor visual adequado aos tipos de conteúdo estabelecidos.

### Praticidade

O usuário deve conseguir acrescentar um parágrafo ou lista a um tópico existente com poucos toques.

Não abrir formulários excessivamente complexos para ações simples.

Exibir os controles avançados somente quando necessários.

Preservar os padrões de espaçamento, tipografia, modais e Bottom Sheets do Contagem+.

## 9. Gerenciamento das referências oficiais

As referências oficiais devem ser apresentadas de maneira organizada.

Cada referência deve possuir:

- Nome da fonte.
- Capítulo ou seção, quando aplicável.
- Link.
- Identificação visual como referência oficial.

Os links devem ser clicáveis na visualização e editáveis conforme as permissões.

### Separação do conteúdo

O guia deve diferenciar claramente:

1. Orientações e referências provenientes dos documentos oficiais da Igreja.
2. Sugestões práticas incluídas como conteúdo inicial do Contagem+.
3. Conteúdo personalizado acrescentado pela liderança local.

Não apresentar orientações personalizadas como se fossem determinações oficiais da Igreja.

A edição local não deve alterar o conteúdo dos manuais oficiais.

Para referências oficiais predefinidas, preservar uma versão original e permitir restauração segura.

Novas referências adicionadas devem manter a identificação de sua origem.

## 10. Preservação e restauração do conteúdo

Implementar gerenciamento seguro das alterações.

### Salvamento

- Salvar as alterações do guia de forma consistente.
- Preservar identificadores dos tópicos e blocos.
- Evitar duplicação após salvamentos repetidos.
- Não sobrescrever informações de outros tópicos.
- Atualizar a página de leitura após salvar.

### Alterações não salvas

Se o usuário tentar sair com alterações não salvas, apresentar uma confirmação adequada.

Permitir:

- Continuar editando.
- Salvar e sair.
- Sair sem salvar.

Respeitar as limitações reais dos navegadores móveis.

### Exclusão

Ao excluir um tópico ou bloco, solicitar confirmação quando a ação representar perda de conteúdo.

Não excluir outros tópicos ou referências indevidamente.

### Restauração do conteúdo original

Permitir restaurar os seis tópicos iniciais.

A restauração deve ser controlada e não pode excluir silenciosamente os tópicos personalizados criados posteriormente.

Preferir restauração individual dos tópicos originais, oferecendo prévia e confirmação antes de substituir alterações.

Considerar um histórico simples de alterações ou mecanismo de recuperação, aproveitando a infraestrutura já existente no projeto.

---

# PARTE IV — DADOS, PERMISSÕES E PERSISTÊNCIA

## 11. Estrutura dinâmica dos dados

Criar ou adaptar uma estrutura capaz de armazenar:

**Guia**
- Identificador.
- Estaca.
- Versão.
- Data da última alteração.

**Tópicos**
- Identificador estável.
- Título.
- Descrição.
- Ordem de apresentação.
- Visibilidade.
- Origem do conteúdo.
- Lista de blocos.

**Blocos**
- Identificador estável.
- Tipo.
- Conteúdo.
- Ordem.
- Referências, quando aplicáveis.

A estrutura deverá permitir adicionar qualquer quantidade razoável de tópicos e blocos sem alterar o código.

Utilizar os padrões e serviços de persistência já existentes no Contagem+.

### Sincronização

Verificar como o módulo Mordomias e Acompanhamento salva seus conteúdos.

Não presumir que `localStorage` sincroniza dados entre dispositivos.

Caso o projeto ainda utilize armazenamento local, preservar a compatibilidade existente e identificar claramente a limitação, sem afirmar que conteúdos editados por um líder estarão disponíveis automaticamente para todos os outros.

Não implementar um banco paralelo desnecessário.

## 12. Permissões de acesso

**Visualização:** disponível aos líderes autorizados a acessar o guia no contexto de suas responsabilidades.

**Edição:** restrita a usuários com permissão administrativa apropriada da estaca.

Aplicar essas permissões na interface e na camada responsável pelo acesso e alteração dos dados.

Não permitir que usuários sem autorização modifiquem conteúdos acessando diretamente a rota de edição.

O conteúdo compartilhado deve pertencer à estaca correspondente.

Não permitir que alterações de uma estaca afetem o guia de outra.

Não criar acesso irrestrito apenas pela existência de um chamado genérico.

## 13. Confidencialidade

O guia é um recurso de instrução e consulta.

Não deve funcionar como cadastro de acompanhamento individual nem armazenar informações confidenciais dos membros.

Não permitir o uso dessa funcionalidade para registrar:

- Situações pessoais confidenciais.
- Informações de entrevistas.
- Condições de dignidade.
- Dados protegidos de membros.
- Relatórios individuais de progresso espiritual.

As orientações devem respeitar o Manual Geral, especialmente as instruções relativas à confidencialidade.

Não criar integrações não autorizadas com sistemas oficiais da Igreja.

---

# PARTE V — UX/UI MOBILE-FIRST

## 14. Design e experiência de visualização

A nova página deve seguir a identidade visual atual do Contagem+.

O principal modelo de referência será Mordomias e Acompanhamento.

### Prioridades

- Interface limpa e profissional.
- Cabeçalho compacto.
- Cartões expansíveis.
- Títulos bem organizados.
- Tipografia legível.
- Hierarquia visual consistente.
- Referências clicáveis e identificáveis.
- Espaçamento equilibrado.
- Ausência de informações desnecessárias.

### Celulares pequenos

Testar especialmente telas de:

- 320 px.
- 360 px.
- 390 px.
- 430 px.

Evitar:

- Títulos espremidos.
- Botões cortados.
- Textos com uma palavra por linha.
- Reticências que escondam informações importantes.
- Espaçamentos muito grandes.
- Cores excessivamente chamativas.
- Sobreposição de componentes.
- Rolagem horizontal não intencional.

### Cartões expansíveis

O usuário deve conseguir abrir apenas o tópico desejado.

Não apresentar os seis tópicos inteiramente abertos por padrão.

Manter ações para expandir e recolher todos quando necessário.

### Busca

A pesquisa deve localizar palavras nos títulos, subtítulos, parágrafos e blocos adicionados posteriormente.

Os resultados precisam continuar funcionando após edições, exclusões e reorganizações.

## 15. Experiência de edição no celular

O editor deve permitir alterações mesmo em smartphones pequenos.

Priorizar:

- Campos bem dimensionados.
- Botões claros.
- Componentes expansíveis.
- Edição progressiva.
- Controles de reorganização acessíveis.
- Navegação sem perda de conteúdo.
- Bom comportamento com teclado virtual.
- Botões de salvamento acessíveis.
- Proteção contra saída acidental.

### Bottom Sheets

Respeitar o padrão permanente do Contagem+:

- Sem barra superior de arraste.
- Sem fechamento por gestos.
- Rolagem interna normal.
- Fechamento pela interface somente pelo botão X.
- Proteção contra perda de alterações.

---

# PARTE VI — INTEGRAÇÃO E TESTES

## 16. Preservação do módulo existente

A implementação do guia não deve prejudicar:

- Controle mensal da Coordenação Missionária.
- Histórico das reuniões.
- Reunião Guiada de Coordenação Missionária.
- Sistema de designações.
- Indicadores.
- Cadastros de membros.
- Permissões.
- Demais funcionalidades do Conselho.

O novo guia deve funcionar como recurso complementar de consulta.

Não criar dependências desnecessárias entre o guia e o salvamento das reuniões.

## 17. Validações obrigatórias

Após implementar, testar:

### Página principal

1. Card do guia na posição correta.
2. Abertura da página dedicada.
3. Retorno à Coordenação Missionária.

### Visualização

4. Exibição dos seis tópicos originais.
5. Expansão e recolhimento.
6. Busca por palavras-chave.
7. Links oficiais.
8. Responsividade móvel.

### Gerenciamento do conteúdo

9. Criar um novo tópico.
10. Editar o título e a descrição.
11. Adicionar subtítulo.
12. Adicionar parágrafo.
13. Adicionar lista.
14. Adicionar passo a passo.
15. Adicionar pergunta prática.
16. Adicionar referência.
17. Reorganizar blocos.
18. Reorganizar tópicos.
19. Ocultar e reexibir um tópico.
20. Excluir um tópico personalizado.
21. Restaurar um tópico original sem afetar os demais.

### Persistência

22. Salvar alterações repetidamente sem gerar duplicações.
23. Atualizar a página e verificar os dados.
24. Sair com alterações não salvas.
25. Confirmar que tópicos personalizados não desaparecem ao restaurar conteúdo original.

### Permissões

26. Verificar usuário autorizado a editar.
27. Verificar usuário com acesso somente de leitura.
28. Impedir acesso indevido à rota de edição.
29. Confirmar o isolamento entre estacas.

### Mobile-first

30. Testar nas larguras de 320, 360, 390 e 430 px.
31. Verificar o teclado virtual.
32. Conferir textos, botões e componentes expansíveis.
33. Confirmar que a barra inferior não encobre conteúdo.

Executar os testes automatizados, a checagem de tipos e o build de produção disponíveis no projeto.

Não declarar testes como executados quando não houver validação real.

## 18. Entrega final

Realize a implementação diretamente no projeto.

Não se limite a produzir outro planejamento.

Ao finalizar, apresente:

- Funcionalidades implementadas.
- Arquivos criados e modificados.
- Estrutura de edição adotada.
- Como criar novos tópicos e blocos.
- Como reorganizar o conteúdo.
- Como restaurar os tópicos originais.
- Funcionamento das permissões.
- Resultados dos testes.
- Limitações que permanecerem.

---

# RESULTADO FINAL ESPERADO

O Contagem+ deve possuir uma página **Guia Prático de Coordenação Missionária**, acessível por um card na página Coordenação Missionária, seguindo o mesmo padrão robusto de Mordomias e Acompanhamento.

A página começará com seis tópicos baseados nas orientações oficiais da Igreja.

Os sumos conselheiros poderão consultar suas responsabilidades, aprender como orientar reuniões eficazes e encontrar sugestões práticas de acompanhamento das alas.

Os administradores autorizados poderão **editar qualquer tópico, criar novos tópicos, adicionar subtópicos, parágrafos, listas, passos, perguntas práticas e referências, reorganizar a estrutura e atualizar o guia sem precisar modificar o código**.

O resultado deve ser uma ferramenta profissional, dinâmica, fácil de consultar no celular e capaz de evoluir continuamente conforme as necessidades da estaca.

**O objetivo é ajudar os sumos conselheiros a orientar melhor os líderes das alas, fortalecer a coordenação missionária e contribuir para que mais pessoas sejam cuidadas e acompanhadas.**
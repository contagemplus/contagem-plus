import { db } from '../storage';
import { Member, StakeAssignment, StakeSumoProfile, Unit, UnitCalling } from '../types';

export interface IndicatorConsultationTable {
  responsibleStewardship: string;
  relatedIndicators: string;
  involvedStewardships?: string;
}

export interface IndicatorLeaderAction {
  objective: string;
  responsibilities: string[];
}

export interface IndicatorLocalAction {
  mainLeaderToStrengthen: string;
  whatToObserve: string[];
}

export interface IndicatorQuickGuide {
  indicator: string;
  strategicLeader: string;
  localStrengtheningLeader: string;
  mainLeaderToStrengthen: string;
  relatedIndicators: string;
  synthesis: string;
}

export interface IndicatorGuideItem {
  id: string;
  code: string;
  type: 'VA' | 'RT';
  title: string;
  objective: string;
  definition: string;
  consultationTable: IndicatorConsultationTable;
  leaderAction: IndicatorLeaderAction;
  localAction: IndicatorLocalAction;
  questions: string[];
  actions: string[];
  expectedCommunication: string;
  expectedResult: string;
  quickGuide: IndicatorQuickGuide;
  familyClassification?: { classification: string; nextFocus: string }[];
  statusAndGroups?: { statusOrGroup: string; description: string }[];
  footnotes?: string[];
  source: string;
}

export interface FoundationalProcessRow {
  desiredResult: string;
  intermediateStep: string;
  workBase: string;
}

export interface FoundationalStewardshipDetail {
  title: string;
  purpose: string;
  mainLeader: string;
  actions: string[];
  footnotes?: string[];
}

export interface FoundationalCorrelationRow {
  va: string;
  vaTitle: string;
  relatedRts: string;
}

export interface FoundationalPrincipalStewardshipRow {
  indicator: string;
  principalStewardship: string;
}

export interface ResolvedIndicatorLeader {
  id: string;
  name: string;
  unitName: string;
  scopeLabel: string;
  phone?: string;
  whatsappUrl?: string | null;
  sourceType: 'sumo_profile' | 'gestao_assignment' | 'calling';
}

// -------------------------------------------------------------
// FUNDAÇÕES DO GUIA DE ATUAÇÃO (Páginas 6 a 10 do PDF)
// -------------------------------------------------------------

export const FOUNDATIONAL_PROCESS_DATA = {
  title: 'Visão de Progresso da Estaca',
  subtitle: 'Princípio do Funil 3x de Cuidado e Acompanhamento',
  intro:
    'A Estaca Contagem entende que os resultados espirituais são consequência de um volume constante de ações de cuidado, contato, ensino, convite e acompanhamento. Por isso, além da meta final, os líderes devem trabalhar com um número de pessoas e ações pelo menos três vezes maior em cada etapa anterior do processo.',
  table: [
    {
      desiredResult: '100 batismos',
      intermediateStep: '300 referências',
      workBase: '900 convites para dar referências',
    },
    {
      desiredResult: '30 membros retornando',
      intermediateStep: '90 famílias recebendo visitas regulares',
      workBase: '270 famílias contatadas',
    },
  ] as FoundationalProcessRow[],
  note:
    'Essa proporção não deve ser aplicada como fórmula rígida a todas as situações, mas como princípio de planejamento: ampliar a base de pessoas cuidadas para que mais delas possam avançar no caminho do convênio.',
  footnote: 'Revelação e planejamento — Estaca Contagem. Princípio de planejamento adotado pela Presidência da Estaca; não consta dos manuais da Igreja.',
};

export const FOUNDATIONAL_STEWARDSHIPS_DATA = {
  title: 'Mordomias de Unidade e Quórum',
  subtitle: 'Designações permanentes para fortalecimento e cuidado local',
  intro:
    'Além das responsabilidades relacionadas à Visão da Área e ao Relatório Trimestral, cada membro do Sumo Conselho recebe uma designação permanente de acompanhamento: uma unidade (ala ou ramo) ou um Quórum de Élderes. Em ambas, o propósito é fortalecer os líderes locais e contribuir para o progresso espiritual dos membros.',
  stewardships: [
    {
      title: 'Mordomia sobre a Unidade',
      purpose: 'Fortalecer o bispado e apoiar o desenvolvimento da unidade, respeitando sempre a autoridade e a mordomia do bispo.',
      mainLeader: 'Bispado (Bispo e Conselheiros)',
      actions: [
        'Estabelecer relacionamento de confiança com o bispado.',
        'Participar, quando convidado, de reuniões de bispado, Conselho da Ala, correlação missionária e coordenação de templo e história da família.',
        'Acompanhar a Visão da Área e o Relatório Trimestral da unidade.',
        'Fortalecer conselhos, integração entre organizações e desenvolvimento dos líderes locais.',
        'Acompanhar compromissos e planos de ação.',
      ],
      footnotes: ['Manual Geral, 6.5.1 — Representar a presidência da estaca.', 'Manual Geral, 7.1 — O bispo e seus conselheiros.'],
    },
    {
      title: 'Mordomia sobre o Quórum de Élderes',
      purpose: 'Fortalecer a Presidência do Quórum de Élderes para que cuide dos membros do quórum e apoie a obra de salvação e exaltação.',
      mainLeader: 'Presidência do Quórum de Élderes',
      actions: [
        'Desenvolver relacionamento próximo com a presidência do quórum.',
        'Participar, quando convidado, das reuniões de presidência.',
        'Treinar sobre entrevistas de ministração e participar de algumas entrevistas como parte do treinamento.',
        'Auxiliar na preparação dos élderes em perspectiva e dos recém-conversos para o Sacerdócio de Melquisedeque.',
        'Incentivar alinhamento ao Manual Geral e acompanhar compromissos.',
      ],
      footnotes: [
        'Manual Geral, 8.3.2 — Sumo conselheiro.',
        'Manual Geral, 8.3.3.3 — Reunião de presidência.',
        'Manual Geral, 21.3 — Entrevistas de ministração.',
        'Manual Geral, 8.4 — Ajudar os élderes em perspectiva a se prepararem.',
      ],
    },
  ] as FoundationalStewardshipDetail[],
};

export const FOUNDATIONAL_INTEGRATION_DATA = {
  title: 'Integração entre as Mordomias',
  subtitle: 'Conexão harmônica entre Visão da Área e Relatório Trimestral',
  intro:
    'O trabalho do Sumo Conselho é organizado por diferentes mordomias, mas possui um único propósito. Os responsáveis pela Visão da Área e pelo Relatório Trimestral acompanham indicadores em toda a estaca; os responsáveis por unidades e quóruns conhecem de perto a realidade local. Por isso, a comunicação constante entre essas mordomias é indispensável.',
  correlationIntro:
    'As Tabelas de Consulta identificam a mordomia principal de cada indicador. A correlação mostra quais indicadores do Relatório Trimestral contribuem para cada prioridade da Visão da Área. Um indicador pode ser acompanhado por uma mordomia e, ao mesmo tempo, contribuir diretamente para outra prioridade, exigindo coordenação entre os responsáveis.',
  correlationTable: [
    { va: 'VA1', vaTitle: 'Frequência sacramental', relatedRts: 'RT7' },
    { va: 'VA2', vaTitle: 'Membros participantes', relatedRts: 'RT4, RT5, RT7 e RT8' },
    { va: 'VA3', vaTitle: 'Membros retornando', relatedRts: 'RT4, RT5, RT7 e RT8' },
    { va: 'VA4', vaTitle: 'Jejum', relatedRts: 'Não possui RT específico' },
    { va: 'VA5', vaTitle: 'Batismos de conversos', relatedRts: 'RT7 e RT8' },
    { va: 'VA6', vaTitle: 'Missionários servindo', relatedRts: 'RT3 e RT6' },
    { va: 'VA7', vaTitle: 'Recomendações para o templo', relatedRts: 'RT1, RT2 e RT9' },
  ] as FoundationalCorrelationRow[],
  principalTable: [
    { indicator: 'VA1 - Frequência Sacramental', principalStewardship: 'Unidade' },
    { indicator: 'VA2 - Membros Participantes', principalStewardship: 'Unidade' },
    { indicator: 'VA3 - Membros Retornando', principalStewardship: 'Quórum de Élderes' },
    { indicator: 'VA4 - Jejum', principalStewardship: 'Unidade e Quórum de Élderes' },
    { indicator: 'VA5 - Batismos de Conversos', principalStewardship: 'Quórum de Élderes' },
    { indicator: 'VA6 - Missionários Servindo', principalStewardship: 'Unidade' },
    { indicator: 'VA7 - Recomendações para o Templo', principalStewardship: 'Unidade' },
    { indicator: 'RT1 - Pessoas Seladas ao Cônjuge', principalStewardship: 'Unidade' },
    { indicator: 'RT2 - Recomendações para o Templo', principalStewardship: 'Unidade' },
    { indicator: 'RT3 - Futuros Missionários', principalStewardship: 'Unidade' },
    { indicator: 'RT4 - Portadores do Sacerdócio de Melquisedeque', principalStewardship: 'Quórum de Élderes' },
    { indicator: 'RT5 - Élderes em Perspectiva', principalStewardship: 'Quórum de Élderes' },
    { indicator: 'RT6 - Rapazes com o Ofício Adequado', principalStewardship: 'Unidade' },
    { indicator: 'RT7 - Frequência na Reunião Sacramental', principalStewardship: 'Unidade' },
    { indicator: 'RT8 - Conversos Recentes', principalStewardship: 'Quórum de Élderes' },
    { indicator: 'RT9 - Trabalho do Templo e História da Família', principalStewardship: 'Quórum de Élderes' },
  ] as FoundationalPrincipalStewardshipRow[],
};

export const FOUNDATIONAL_FINAL_PRINCIPLES = {
  title: 'Princípios Finais de Acompanhamento',
  subtitle: 'Diretrizes permanentes para o exercício inspirado do chamado',
  principles: [
    {
      title: 'Pessoas antes dos números',
      desc: 'Os indicadores ajudam a localizar necessidades, mas o propósito é sempre fortalecer pessoas. Todo número representa indivíduos e famílias que precisam ser conhecidos, amados, ensinados e acompanhados.',
      ref: 'Manual Geral, 33.5.1.3; ver Helamã 15:13',
    },
    {
      title: 'Processo antes do resultado',
      desc: 'Resultados duradouros são precedidos por uma base maior de contatos, visitas, convites, entrevistas, classes e oportunidades de serviço. O membro do Sumo Conselho deve ajudar os líderes a medir também esses processos.',
      ref: 'Revelação e planejamento — Estaca Contagem',
    },
    {
      title: 'Ensinar, fazer junto e acompanhar',
      desc: 'O membro do Sumo Conselho não substitui os líderes locais. Em alguns casos, porém, será necessário ensinar, realizar a tarefa junto com eles e depois acompanhar até que o processo se torne parte natural do trabalho da unidade ou do quórum.',
      ref: 'Manual Geral, 4.2.5 e 4.4.5',
    },
    {
      title: 'Comunicação entre mordomias',
      desc: 'Nenhum indicador deve ser trabalhado isoladamente. Os responsáveis por VA, RT, unidades e quóruns devem manter comunicação frequente, compartilhar necessidades e coordenar ações.',
      ref: 'Manual Geral, 6.5.2',
    },
    {
      title: 'Confidencialidade e respeito às chaves',
      desc: 'Informações sensíveis, especialmente relacionadas à dignidade, devem ser tratadas somente pelos líderes que possuem as chaves e a responsabilidade correspondente. O Sumo Conselho apoia, ensina e coordena sem ultrapassar a mordomia do bispo ou da Presidência da Estaca.',
      ref: 'Manual Geral, 3.4.1 e 4.4.6',
    },
    {
      title: 'Síntese da visão da Estaca Contagem',
      desc: 'Grandes resultados espirituais normalmente são consequência de pequenos atos contínuos de amor, contato, ensino, entrevistas, visitas, convites e acompanhamento. O foco não deve estar apenas no resultado final, mas na quantidade e na qualidade das pessoas que estão sendo cuidadas no caminho do convênio.',
      ref: 'Revelação e planejamento — Estaca Contagem',
    },
  ],
};

// -------------------------------------------------------------
// CATÁLOGO OFICIAL DOS INDICADORES VA1-VA7 e RT1-RT9 (Páginas 11 a 56)
// -------------------------------------------------------------

export const OFFICIAL_INDICATORS: IndicatorGuideItem[] = [
  // --- VA1 ---
  {
    id: 'va1',
    code: 'VA1',
    type: 'VA',
    title: 'Frequência na Reunião Sacramental',
    objective:
      'Incentivar cada ala a criar um ambiente acolhedor e espiritualmente edificante, no qual indivíduos e famílias desejem participar regularmente da reunião sacramental.',
    definition:
      'A frequência sacramental é um indicador de conversão, renovação dos convênios e fortalecimento espiritual.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'RT7',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar a frequência em toda a estaca, fortalecer os responsáveis pelas unidades e compartilhar boas práticas.',
      responsibilities: [
        'Acompanhar o desempenho das alas.',
        'Identificar tendências e oportunidades.',
        'Compartilhar boas práticas.',
        'Apoiar planos de ação e reportar à Presidência da Estaca.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado (Bispo e Conselheiros)',
      whatToObserve: [
        'Frequência geral e nominal.',
        'Conversos recentes e membros retornando.',
        'Famílias que reduziram a frequência.',
        'Efetividade da ministração.',
      ],
    },
    questions: [
      'Quais famílias deixaram de participar regularmente?',
      'Quais ações estão sendo realizadas?',
      'Como as organizações apoiam esse trabalho?',
      'Há obstáculos que precisam ser removidos?',
    ],
    actions: [
      'Fortalecer o Conselho da Ala.',
      'Incentivar visitas e convites pessoais.',
      'Identificar rapidamente mudanças de frequência.',
      'Compartilhar resultados com o responsável pelo VA1.',
    ],
    expectedCommunication: 'Compartilhar ações, desafios e resultados com o responsável pelo VA1.',
    expectedResult:
      'Aumentar a participação regular e ajudar cada membro a compreender a importância de renovar seus convênios.',
    quickGuide: {
      indicator: 'VA1 – Frequência na Reunião Sacramental',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA1',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado',
      relatedIndicators: 'RT7',
      synthesis: 'Fortalecer o Conselho da Ala. Incentivar visitas e convites pessoais.',
    },
    footnotes: ['Manual Geral, 29.2.1 — Reunião sacramental.', 'Manual Geral, 7.1 — O bispo e seus conselheiros.'],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA2 ---
  {
    id: 'va2',
    code: 'VA2',
    type: 'VA',
    title: 'Membros Participantes',
    objective:
      'Promover o fortalecimento espiritual por meio da participação ativa na Igreja, do serviço e da permanência no caminho do convênio.',
    definition:
      'Considera-se participante o membro que atende a pelo menos um critério: frequência regular, chamado ativo, recomendação válida, frequência ao Seminário ou condição de dizimista integral/parcial.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'RT4, RT5, RT7 e RT8',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar o desenvolvimento do indicador em toda a estaca e promover boas práticas.',
      responsibilities: [
        'Acompanhar resultados das alas.',
        'Identificar critérios com maior necessidade.',
        'Apoiar responsáveis pelas unidades.',
        'Reportar progresso à Presidência.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado',
      whatToObserve: [
        'Membros sem chamado.',
        'Membros sem recomendação.',
        'Jovens sem frequência ao Seminário.',
        'Membros sem participação regular ou sem declaração de dízimo.',
      ],
    },
    questions: [
      'Quais critérios precisam de maior atenção?',
      'Existem membros sem oportunidade de servir?',
      'O Conselho da Ala acompanha esses dados?',
      'Há planos específicos para fortalecê-los?',
    ],
    actions: [
      'Criar oportunidades de serviço.',
      'Envolver as organizações.',
      'Fortalecer o Conselho da Ala.',
      'Compartilhar boas práticas.',
    ],
    expectedCommunication: 'Compartilhar avanços, desafios e práticas com o responsável pelo VA2.',
    expectedResult: 'Ampliar o número de membros que participam ativamente da vida da Igreja.',
    quickGuide: {
      indicator: 'VA2 – Membros Participantes',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA2',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado',
      relatedIndicators: 'RT4, RT5, RT7 e RT8',
      synthesis: 'Criar oportunidades de serviço. Envolver as organizações.',
    },
    footnotes: [
      'Manual Geral, 21.2 — Organizar a ministração.',
      'Manual Geral, 7.1.4 — Coordenar o trabalho de salvação e exaltação.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA3 ---
  {
    id: 'va3',
    code: 'VA3',
    type: 'VA',
    title: 'Membros Retornando',
    objective: 'Auxiliar indivíduos e famílias a retornarem e permanecerem no caminho do convênio.',
    definition: 'Membro retornando é aquele registrado na aba “Retornando” do Progresso no Caminho do Convênio.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'RT4, RT5, RT7 e RT8',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar o indicador em toda a estaca, fortalecer os responsáveis pelos quóruns e unidades e compartilhar boas práticas.',
      responsibilities: [
        'Acompanhar o número de pessoas registradas e seu progresso.',
        'Incentivar planos individuais.',
        'Identificar desafios recorrentes.',
        'Reportar resultados.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      whatToObserve: [
        'Pessoas registradas na aba Retornando.',
        'Planos individuais.',
        'Qualidade da ministração.',
        'Frequência e integração.',
      ],
    },
    questions: [
      'Todos estão sendo acompanhados?',
      'Existe um plano para cada pessoa ou família?',
      'Como a ministração apoia o retorno?',
      'Quais desafios dificultam o progresso?',
    ],
    actions: [
      'Contatar uma base ampla de famílias.',
      'Estabelecer visitas regulares.',
      'Registrar no Progresso no Caminho do Convênio aqueles que iniciam o retorno.',
      'Integrar essas famílias às reuniões e atividades.',
    ],
    expectedCommunication: 'Compartilhar progresso e dificuldades com o responsável pelo VA3.',
    expectedResult:
      'Aplicar a visão 3x: para 30 membros retornando, buscar aproximadamente 90 famílias com visitas regulares e 270 famílias contatadas.',
    quickGuide: {
      indicator: 'VA3 – Membros Retornando',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA3',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      relatedIndicators: 'RT4, RT5, RT7 e RT8',
      synthesis: 'Contatar uma base ampla de famílias. Estabelecer visitas regulares.',
    },
    footnotes: [
      'Manual Geral, 23.3 — Fortalecer os membros que estão retornando à atividade.',
      'Manual Geral, 8.2.3 — Convidar todos a receber o evangelho.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA4 ---
  {
    id: 'va4',
    code: 'VA4',
    type: 'VA',
    title: 'Jejum',
    objective: 'Fortalecer testemunho e conversão por meio do jejum, da revelação pessoal e do cuidado com os necessitados.',
    definition: 'A prioridade incentiva a compreensão e a prática regular do jejum e das ofertas de jejum.',
    consultationTable: {
      responsibleStewardship: 'Unidade e Quórum de Élderes',
      relatedIndicators: 'Não possui indicador específico',
      involvedStewardships: 'Unidade e Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Incentivar ações de ensino e compartilhar boas experiências em toda a estaca.',
      responsibilities: [
        'Promover o ensino da doutrina do jejum.',
        'Identificar oportunidades de fortalecimento.',
        'Apoiar unidades e quóruns.',
        'Reportar iniciativas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado e Presidência do Quórum de Élderes',
      whatToObserve: [
        'Ensino regular da doutrina.',
        'Exemplo dos líderes.',
        'Participação nos domingos de jejum.',
        'Uso adequado das ofertas.',
      ],
    },
    questions: [
      'O tema é ensinado regularmente?',
      'Os líderes dão exemplo?',
      'Como as organizações apoiam o ensino?',
    ],
    actions: [
      'Ensinar a doutrina em reuniões e entrevistas.',
      'Convidar os membros a viver o princípio.',
      'Compartilhar experiências edificantes.',
    ],
    expectedCommunication: 'Manter comunicação entre responsáveis por unidade, quórum e VA4.',
    expectedResult: 'Desenvolver uma cultura de jejum consciente, espiritual e caridoso.',
    quickGuide: {
      indicator: 'VA4 – Jejum',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA4',
      localStrengtheningLeader: 'Unidade e Quórum',
      mainLeaderToStrengthen: 'Bispado e Presidência do Quórum',
      relatedIndicators: 'Não possui indicador específico',
      synthesis: 'Ensinar a doutrina em reuniões e entrevistas. Convidar os membros a viver o princípio.',
    },
    footnotes: ['Manual Geral, 22.2.2 — A lei do jejum.'],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA5 ---
  {
    id: 'va5',
    code: 'VA5',
    type: 'VA',
    title: 'Batismos de Conversos',
    objective:
      'Auxiliar as alas a convidarem pessoas a achegarem-se a Cristo por meio da fé, arrependimento, batismo e dom do Espírito Santo.',
    definition: 'O indicador corresponde aos conversos batizados e confirmados no período.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'RT7 e RT8',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Fortalecer o trabalho missionário dos membros e a integração dos conversos.',
      responsibilities: [
        'Acompanhar resultados das alas.',
        'Incentivar trabalho conjunto com missionários.',
        'Compartilhar boas práticas.',
        'Fortalecer integração pós-batismo.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      whatToObserve: [
        'Convites para referências.',
        'Referências enviadas.',
        'Participação dos membros nas lições.',
        'Integração dos conversos.',
      ],
    },
    questions: [
      'Quantos convites estão sendo feitos?',
      'As referências estão sendo acompanhadas?',
      'Os membros participam das lições?',
      'Existe acompanhamento após o batismo?',
    ],
    actions: [
      'Trabalhar com uma base de convites três vezes maior em cada etapa.',
      'Realizar correlação missionária semanal.',
      'Receber e integrar amigos da Igreja.',
      'Acompanhar o Progresso no Caminho do Convênio.',
    ],
    expectedCommunication: 'Compartilhar dados de processo e resultados com o responsável pelo VA5.',
    expectedResult:
      'Aplicar a visão 3x: para 100 batismos, trabalhar aproximadamente com 300 referências e 900 convites para dar referências.',
    quickGuide: {
      indicator: 'VA5 – Batismos de Conversos',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA5',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      relatedIndicators: 'RT7 e RT8',
      synthesis: 'Trabalhar com uma base de convites três vezes maior em cada etapa. Realizar correlação missionária semanal.',
    },
    footnotes: [
      'Manual Geral, 23.1 — Compartilhar o evangelho.',
      'Manual Geral, 23.6.2 — Presidências do quórum de élderes e da Sociedade de Socorro.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA6 ---
  {
    id: 'va6',
    code: 'VA6',
    type: 'VA',
    title: 'Missionários Servindo',
    objective: 'Preparar jovens e adultos dignos para missão de tempo integral.',
    definition: 'O indicador acompanha membros da estaca que estão servindo como missionários de tempo integral.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'RT3 e RT6',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar a preparação missionária em toda a estaca e fortalecer os responsáveis pelas unidades.',
      responsibilities: [
        'Compartilhar boas práticas.',
        'Incentivar planejamento antecipado.',
        'Acompanhar resultados.',
        'Identificar obstáculos.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado',
      whatToObserve: [
        'Jovens e adultos em preparação.',
        'Chamado solene.',
        'Planos individuais.',
        'Apoio das famílias.',
      ],
    },
    questions: [
      'Todos os jovens receberam o chamado solene?',
      'Existe preparação regular?',
      'Quais obstáculos podem ser superados?',
    ],
    actions: [
      'Identificar todos os jovens, inclusive os menos ativos.',
      'Realizar visitas e entrevistas.',
      'Criar planos individuais.',
      'Fortalecer famílias e preparação espiritual.',
    ],
    expectedCommunication: 'Compartilhar progresso com os responsáveis pelo VA6, RT3 e RT6.',
    expectedResult: 'Criar uma cultura missionária em que todos os jovens sejam lembrados e preparados.',
    quickGuide: {
      indicator: 'VA6 – Missionários Servindo',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA6',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado',
      relatedIndicators: 'RT3 e RT6',
      synthesis: 'Identificar todos os jovens, inclusive os menos ativos. Realizar visitas e entrevistas.',
    },
    footnotes: [
      'Manual Geral, 24.3 — Preparar-se e se qualificar para servir missão.',
      'Manual Geral, 24.4.2 — Entrevistas e formulários de recomendação.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- VA7 ---
  {
    id: 'va7',
    code: 'VA7',
    type: 'VA',
    title: 'Recomendações para o Templo',
    objective:
      'Incentivar os membros a qualificarem-se para receber, manter e utilizar uma recomendação para o templo.',
    definition: 'O indicador acompanha os membros com recomendação válida.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'RT1, RT2 e RT9',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar recomendações em toda a estaca e promover boas práticas relacionadas ao templo.',
      responsibilities: [
        'Acompanhar resultados.',
        'Apoiar responsáveis pelas unidades.',
        'Integrar RT1, RT2 e RT9.',
        'Incentivar frequência ao templo.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado',
      whatToObserve: [
        'Membros sem recomendação válida.',
        'Recomendações próximas do vencimento.',
        'Primeiras recomendações.',
        'Frequência ao templo.',
      ],
    },
    questions: [
      'Existe acompanhamento dos vencimentos?',
      'Quem está preparado para a primeira recomendação?',
      'Como a ala ensina sobre o templo?',
    ],
    actions: [
      'Organizar entrevistas com antecedência.',
      'Acompanhar membros por grupos de necessidade.',
      'Fortalecer preparação e frequência ao templo.',
    ],
    expectedCommunication: 'Compartilhar os resultados com os responsáveis pelo VA7 e pelos RTs relacionados.',
    expectedResult: 'Aumentar o número de membros dignos, preparados e ligados regularmente ao templo.',
    quickGuide: {
      indicator: 'VA7 – Recomendações para o Templo',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo VA7',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado',
      relatedIndicators: 'RT1, RT2 e RT9',
      synthesis: 'Organizar entrevistas com antecedência. Acompanhar membros por grupos de necessidade.',
    },
    footnotes: [
      'Manual Geral, 25.1.1 — Responsabilidade individual pela adoração no templo.',
      'Manual Geral, 26.0 — Recomendações para o templo.',
      'Manual Geral, 26.3 — Diretrizes gerais para emitir recomendações.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // ==========================================
  // RELATÓRIO TRIMESTRAL: RT1 A RT9
  // ==========================================

  // --- RT1 ---
  {
    id: 'rt1',
    code: 'RT1',
    type: 'RT',
    title: 'Pessoas Seladas ao Cônjuge',
    objective:
      'Identificar membros casados que ainda não foram selados ao cônjuge e ajudá-los a avançar no caminho do convênio.',
    definition:
      'O indicador considera membros casados ainda não selados. Os dados iniciais podem ser obtidos com o secretário da estaca e devem ser trabalhados com as presidências do Quórum de Élderes e da Sociedade de Socorro.',
    familyClassification: [
      { classification: 'CCI / CCI', nextFocus: 'Recomendação válida, planejamento e preparação espiritual.' },
      { classification: 'CCI / CSI', nextFocus: 'Preparação do cônjuge sem investidura.' },
      { classification: 'CSI / CSI', nextFocus: 'Preparação de ambos para investidura e selamento.' },
      { classification: 'CSI / CNM', nextFocus: 'Batismo do cônjuge não membro; depois, preparação como CSI.' },
      { classification: 'CCI / CNM', nextFocus: 'Fortalecimento do lar e aproximação natural do cônjuge não membro.' },
    ],
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar o indicador em toda a estaca, ensinar os responsáveis pelas unidades e promover um processo contínuo de identificação, classificação e cuidado.',
      responsibilities: [
        'Obter e organizar os dados com o secretário da estaca.',
        'Ensinar a classificação CCI/CCI, CCI/CSI, CSI/CSI, CSI/CNM e CCI/CNM.',
        'Apoiar responsáveis pelas unidades.',
        'Compartilhar boas práticas e reportar progresso.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidências do Quórum de Élderes e da Sociedade de Socorro',
      whatToObserve: [
        'Casais ainda não selados.',
        'Classificação de cada família.',
        'Participação em classe de preparação para o templo.',
        'Próximo passo individual de cada casal.',
      ],
    },
    questions: [
      'Todas as famílias foram identificadas e classificadas?',
      'Qual é o próximo passo de cada casal?',
      'Os CSI participam da preparação para o templo?',
      'Os CNM estão sendo integrados e ensinados?',
    ],
    actions: [
      'Obter a lista inicial com o secretário da estaca.',
      'Classificar as famílias e definir próximos passos.',
      'Acompanhar CSI em preparação para o templo e CNM rumo ao batismo.',
      'Envolver o bispado somente no momento das entrevistas e emissão das recomendações.',
    ],
    expectedCommunication: 'Compartilhar regularmente os avanços e necessidades com o responsável pelo RT1.',
    expectedResult: 'Desenvolver nas alas uma cultura de identificação e acompanhamento das famílias rumo ao selamento.',
    quickGuide: {
      indicator: 'RT1 – Pessoas Seladas ao Cônjuge',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT1',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Presidências do Quórum de Élderes e da Sociedade de Socorro',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      synthesis: 'Obter a lista inicial com o secretário da estaca. Classificar as famílias e definir próximos passos.',
    },
    footnotes: [
      'Manual Geral, 27.3 — Selamento de marido e mulher.',
      'Manual Geral, 25.2.2 — Presidências do quórum de élderes e da Sociedade de Socorro.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT2 ---
  {
    id: 'rt2',
    code: 'RT2',
    type: 'RT',
    title: 'Recomendações para o Templo',
    objective:
      'Ajudar membros investidos a manterem recomendação de uso pleno válida e ligação contínua com o templo.',
    definition:
      'Existem recomendações de uso limitado, para batismos e confirmações vicárias, e de uso pleno, para participação em todas as ordenanças. O RT2 cuida dos membros investidos que precisam manter a recomendação de uso pleno válida.',
    statusAndGroups: [
      { statusOrGroup: 'Ativa', description: 'Recomendação válida.' },
      { statusOrGroup: 'Vencida', description: 'Não renovada no prazo; inicialmente sem problema de dignidade conhecido.' },
      { statusOrGroup: 'Cancelada', description: 'Cancelada antes do vencimento, geralmente por questão de dignidade.' },
      { statusOrGroup: '1 – Renovação', description: 'Normalmente vencida há menos de três meses; foco no agendamento.' },
      { statusOrGroup: '2 – Cuidado e renovação', description: 'Vencida há mais tempo; requer fortalecimento e acompanhamento.' },
      { statusOrGroup: '3 – Cuidado do bispo e renovação', description: 'Há questão de dignidade conhecida ou recomendação cancelada.' },
    ],
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar os status das recomendações em toda a estaca e orientar as unidades na organização do cuidado.',
      responsibilities: [
        'Obter informações com o secretário da estaca.',
        'Distinguir recomendações ativas, vencidas e canceladas.',
        'Apoiar os responsáveis pelas unidades.',
        'Compartilhar boas práticas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Secretário executivo, presidências do Quórum de Élderes e da Sociedade de Socorro',
      whatToObserve: [
        'Recomendações vencidas há menos de três meses.',
        'Recomendações vencidas há mais tempo.',
        'Recomendações canceladas.',
        'Possíveis necessidades de dignidade e cuidado pastoral.',
      ],
    },
    questions: [
      'Quem precisa apenas agendar entrevista?',
      'Quem necessita de cuidado e fortalecimento antes da renovação?',
      'Quais casos exigem a participação do bispo?',
    ],
    actions: [
      'Grupo 1 – Renovação: ajudar no agendamento.',
      'Grupo 2 – Cuidado e renovação: envolver as organizações no fortalecimento.',
      'Grupo 3 – Cuidado do bispo e renovação: encaminhar questões de dignidade ao bispo.',
      'Preservar confidencialidade e evitar exposição.',
    ],
    expectedCommunication: 'Compartilhar somente as informações necessárias, respeitando confidencialidade e mordomias.',
    expectedResult: 'Ajudar os membros a manterem-se dignos, preparados e ligados ao templo.',
    quickGuide: {
      indicator: 'RT2 – Recomendações para o Templo',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT2',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Secretário executivo, presidências do Quórum de Élderes e Sociedade de Socorro',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      synthesis: 'Grupo 1 – Renovação: ajudar no agendamento. Grupo 2 – Cuidado e renovação: envolver as organizações no fortalecimento.',
    },
    footnotes: [
      'Manual Geral, 26.3.2 — Recomendações para membros com investidura.',
      'Manual Geral, 25.1.1 — Responsabilidade individual pela adoração no templo.',
      'Manual Geral, 26.4 — Realizar uma entrevista de recomendação.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT3 ---
  {
    id: 'rt3',
    code: 'RT3',
    type: 'RT',
    title: 'Futuros Missionários',
    objective:
      'Ajudar todos os jovens homens em idade missionária a receberem o chamado solene e avançarem na preparação para servir missão de tempo integral.',
    definition:
      'O chamado solene deve ser feito a todos os jovens homens, e não apenas aos ativos ou já preparados. Ele permite ao bispo compreender o que precisa ser feito para que cada jovem possa chegar ao ponto de servir.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'VA6 – Missionários Servindo',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar a realização do chamado solene em toda a estaca e apoiar os responsáveis pelas unidades.',
      responsibilities: [
        'Ensinar a importância do convite a todos.',
        'Acompanhar listas de jovens em idade missionária.',
        'Apoiar visitas e planos individuais.',
        'Compartilhar boas práticas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado',
      whatToObserve: [
        'Jovens em idade missionária, ativos e menos ativos.',
        'Chamados solenes realizados.',
        'Planos individuais de preparação.',
        'Obstáculos espirituais, emocionais, físicos ou temporais.',
      ],
    },
    questions: [
      'Todos receberam o chamado solene?',
      'Quais jovens ainda precisam ser visitados?',
      'O que impede cada jovem de avançar?',
      'Como a ala e a família podem ajudar?',
    ],
    actions: [
      'Apoiar o bispado nas visitas, inclusive participando delas.',
      'Criar planos individuais.',
      'Fortalecer preparação espiritual, emocional, física e temporal.',
      'Acompanhar o progresso de forma contínua.',
    ],
    expectedCommunication: 'Compartilhar avanços com o responsável pelo RT3 e pelo VA6.',
    expectedResult: 'Fazer com que todos os jovens se sintam lembrados e tenham oportunidade real de preparar-se para servir.',
    quickGuide: {
      indicator: 'RT3 – Futuros Missionários',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT3',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado',
      relatedIndicators: 'VA6 – Missionários Servindo',
      synthesis: 'Apoiar o bispado nas visitas, inclusive participando delas. Criar planos individuais.',
    },
    footnotes: [
      'Manual Geral, 24.3.5 — O papel dos familiares e líderes na preparação dos missionários.',
      'Manual Geral, 24.4.2 — Entrevistas e formulários de recomendação.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT4 ---
  {
    id: 'rt4',
    code: 'RT4',
    type: 'RT',
    title: 'Portadores do Sacerdócio de Melquisedeque',
    objective:
      'Fortalecer a frequência, a dignidade e a participação dos homens portadores do Sacerdócio de Melquisedeque.',
    definition:
      'A atenção a esse grupo não diminui a importância das mulheres. Ela reconhece a necessidade de homens dignos para exercer o sacerdócio, ministrar, liderar e apoiar o crescimento do reino de Deus. Como referência de capacidade de cuidado, busca-se aproximadamente um élder digno para cada vinte membros.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'VA2 – Membros Participantes e VA3 – Membros Retornando',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar o fortalecimento dos homens em toda a estaca e apoiar os responsáveis pelos quóruns.',
      responsibilities: [
        'Acompanhar a relação entre élderes dignos e membros.',
        'Compartilhar boas práticas.',
        'Apoiar metas de cuidado e retorno.',
        'Reportar progresso.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      whatToObserve: [
        'Homens afastados ou com frequência reduzida.',
        'Ministração e entrevistas de ministração.',
        'Oportunidades de serviço.',
        'Dignidade e participação no templo.',
      ],
    },
    questions: [
      'Quais homens precisam de cuidado?',
      'Existem metas claras para contatá-los e visitá-los?',
      'Há oportunidades de serviço para todos?',
      'Como a ministração está funcionando?',
    ],
    actions: [
      'Traçar metas com a presidência do quórum.',
      'Ampliar contatos e visitas.',
      'Promover integração e serviço.',
      'Acompanhar o retorno e a permanência.',
    ],
    expectedCommunication: 'Compartilhar avanços e desafios com o responsável pelo RT4.',
    expectedResult: 'Aumentar a capacidade da ala de cuidar das pessoas por meio de homens dignos, ativos e preparados.',
    quickGuide: {
      indicator: 'RT4 – Portadores do Sacerdócio de Melquisedeque',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT4',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      relatedIndicators: 'VA2 – Membros Participantes e VA3 – Membros Retornando',
      synthesis: 'Traçar metas com a presidência do quórum. Ampliar contatos e visitas.',
    },
    footnotes: [
      'Manual Geral, 18.10.1 — Conferir o Sacerdócio de Melquisedeque.',
      'Manual Geral, 8.3.3.2 — Responsabilidades do presidente do quórum de élderes.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT5 ---
  {
    id: 'rt5',
    code: 'RT5',
    type: 'RT',
    title: 'Élderes em Perspectiva',
    objective:
      'Preparar homens adultos para receberem dignamente o Sacerdócio de Melquisedeque e serem ordenados élderes.',
    definition:
      'Élder em perspectiva é o homem da Igreja que ainda não foi ordenado élder. Jovens vindos da organização dos Rapazes são acompanhados e entrevistados pelo bispo e por um membro da presidência da estaca. Homens batizados com 18 anos ou mais participam de curso de preparação contínuo e depois seguem o mesmo processo.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'VA2 – Membros Participantes e VA3 – Membros Retornando',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Manter o tema constante nas conversas com as alas, evitando que o trabalho seja feito apenas próximo às conferências.',
      responsibilities: [
        'Acompanhar listas atualizadas.',
        'Incentivar curso contínuo durante todo o ano.',
        'Apoiar entrevistas e preparação.',
        'Compartilhar boas práticas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      whatToObserve: [
        'Homens vindos dos Rapazes.',
        'Conversos batizados aos 18 anos ou mais.',
        'Participação na preparação.',
        'Entrevistas e apoio na conferência da estaca.',
      ],
    },
    questions: [
      'Todos foram identificados?',
      'Quem precisa da classe de preparação?',
      'Quem está pronto para entrevistas?',
      'Quais obstáculos precisam ser superados?',
    ],
    actions: [
      'Manter curso de preparação ininterrupto.',
      'Criar plano individual para cada homem.',
      'Realizar entrevistas no tempo adequado.',
      'Preparar os nomes para apoio na conferência da estaca.',
    ],
    expectedCommunication: 'Compartilhar os avanços com o responsável pelo RT5 e a Presidência da Estaca.',
    expectedResult: 'Criar uma cultura contínua de identificação, preparação e ordenação digna.',
    quickGuide: {
      indicator: 'RT5 – Élderes em Perspectiva',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT5',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes',
      relatedIndicators: 'VA2 – Membros Participantes e VA3 – Membros Retornando',
      synthesis: 'Manter curso de preparação ininterrupto. Criar plano individual para cada homem.',
    },
    footnotes: ['Manual Geral, 8.4 — Ajudar os élderes em perspectiva a se prepararem.'],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT6 ---
  {
    id: 'rt6',
    code: 'RT6',
    type: 'RT',
    title: 'Rapazes com o Ofício Adequado',
    objective:
      'Ajudar todos os rapazes a possuir o ofício adequado no Sacerdócio Aarônico e a sentir que o Senhor e a liderança se lembram deles.',
    definition:
      'Os rapazes entram no quórum no início do ano em que completam a idade mínima: diáconos aos 12, mestres aos 14 e sacerdotes aos 16 anos. A mudança não ocorre apenas na data do aniversário.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'VA6 – Missionários Servindo',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Envolver-se diretamente para ajudar as alas a manterem todos os rapazes com o ofício correspondente.',
      responsibilities: [
        'Acompanhar as listas de ação e entrevistas.',
        'Ajudar os secretários das alas a lembrar os prazos.',
        'Incentivar entrevistas dos ativos e visitas aos menos ativos.',
        'Compartilhar boas práticas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado e secretários da ala',
      whatToObserve: [
        'Rapazes sem o ofício adequado.',
        'Entrevistas pendentes.',
        'Jovens ativos e menos ativos.',
        'Preparação das famílias e do quórum.',
      ],
    },
    questions: [
      'Todos os rapazes aparecem na lista de ação e entrevistas?',
      'Os ativos foram entrevistados?',
      'Os menos ativos foram visitados?',
      'As ordenações estão sendo preparadas no início do ano correto?',
    ],
    actions: [
      'Ajudar os secretários a acompanhar a lista.',
      'Entrevistar os jovens ativos.',
      'Visitar os inativos para demonstrar que não foram esquecidos.',
      'Preparar ordenações no momento adequado.',
    ],
    expectedCommunication: 'Compartilhar avanços com o responsável pelo RT6 e pelo VA6.',
    expectedResult: 'Garantir que cada rapaz seja lembrado, cuidado e preparado para exercer dignamente o sacerdócio.',
    quickGuide: {
      indicator: 'RT6 – Rapazes com o Ofício Adequado',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT6',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado e secretários da ala',
      relatedIndicators: 'VA6 – Missionários Servindo',
      synthesis: 'Ajudar os secretários a acompanhar a lista. Entrevistar os jovens ativos.',
    },
    footnotes: [
      'Manual Geral, 18.10.2 — Conferir o Sacerdócio Aarônico e ordenar a um ofício.',
      'Manual Geral, 10.3 — Bispado.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT7 ---
  {
    id: 'rt7',
    code: 'RT7',
    type: 'RT',
    title: 'Frequência na Reunião Sacramental',
    objective:
      'Acompanhar a frequência para identificar os membros que precisam compreender melhor a importância de tomar o sacramento e participar das reuniões.',
    definition:
      'A frequência nominal permite saber quem está presente, quem reduziu a participação e quem precisa de ajuda. A frequência nas classes também é essencial, pois ela determina o orçamento trimestral das organizações.',
    consultationTable: {
      responsibleStewardship: 'Unidade',
      relatedIndicators: 'VA1, VA2, VA3 e VA5',
      involvedStewardships: 'Unidade e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar a qualidade dos registros de frequência e apoiar os responsáveis pelas unidades.',
      responsibilities: [
        'Ensinar a importância da frequência nominal.',
        'Ajudar bispados e secretários na organização dos registros.',
        'Incentivar o registro correto nas classes.',
        'Compartilhar boas práticas.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Bispado, principalmente os secretários',
      whatToObserve: [
        'Realização da frequência nominal.',
        'Famílias ausentes ou com redução de participação.',
        'Registro nas classes e organizações.',
        'Qualidade e pontualidade dos dados.',
      ],
    },
    questions: [
      'A frequência nominal está sendo realizada?',
      'Quais membros precisam de ajuda?',
      'As classes registram corretamente a presença?',
      'Os líderes compreendem a relação com o orçamento?',
    ],
    actions: [
      'Apoiar o secretário na implantação e revisão dos registros.',
      'Usar a frequência para identificar pessoas, não apenas números.',
      'Ensinar sobre o sacramento e renovar convênios.',
      'Garantir registro correto nas classes.',
    ],
    expectedCommunication: 'Compartilhar tendências e necessidades com o responsável pelo RT7 e VA1.',
    expectedResult: 'Criar uma cultura em que a frequência seja uma ferramenta de cuidado espiritual e de boa administração.',
    quickGuide: {
      indicator: 'RT7 – Frequência na Reunião Sacramental',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT7',
      localStrengtheningLeader: 'Unidade',
      mainLeaderToStrengthen: 'Bispado, principalmente os secretários',
      relatedIndicators: 'VA1, VA2, VA3 e VA5',
      synthesis: 'Apoiar o secretário na implantação e revisão dos registros. Usar a frequência para identificar pessoas, não apenas números.',
    },
    footnotes: [
      'Manual Geral, 33.5.1.1 — Relatórios de frequência.',
      'Manual Geral, 33.4.2 — Secretário da ala.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT8 ---
  {
    id: 'rt8',
    code: 'RT8',
    type: 'RT',
    title: 'Conversos Recentes',
    objective:
      'Fortalecer a obra missionária e ajudar amigos da Igreja e recém-conversos a progredirem no caminho do convênio.',
    definition:
      'O indicador acompanha os conversos recentes registrados no Progresso no Caminho do Convênio. O trabalho começa antes do batismo, com referências, lições, recepção e integração, e continua após a confirmação.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'VA2, VA3 e VA5',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar a obra missionária das alas, a correlação semanal e o progresso dos amigos e conversos.',
      responsibilities: [
        'Acompanhar convites e referências.',
        'Incentivar membros nas lições e na recepção dos amigos.',
        'Fortalecer a reunião semanal de correlação missionária.',
        'Acompanhar o Progresso no Caminho do Convênio.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes e líder da missão da ala',
      whatToObserve: [
        'Referências e convites.',
        'Participação dos membros nas lições.',
        'Recepção dos amigos.',
        'Passos do Progresso no Caminho do Convênio.',
        'Primeira semana dos novos membros.',
      ],
    },
    questions: [
      'A correlação missionária acontece semanalmente?',
      'Os amigos têm membros participando das lições?',
      'Os conversos recebem acompanhamento após o batismo?',
      'Os homens receberam ofício e todos receberam recomendação na primeira semana?',
    ],
    actions: [
      'Aplicar a visão 3x nos convites e referências.',
      'Realizar correlação missionária semanal.',
      'Receber e integrar amigos e conversos.',
      'Providenciar recomendação para o templo e, para os homens, ofício no Sacerdócio Aarônico na primeira semana como membros.',
    ],
    expectedCommunication: 'Compartilhar processos e resultados com os responsáveis pelo RT8 e VA5.',
    expectedResult: 'Desenvolver uma cultura missionária contínua e ajudar os novos membros a avançarem rapidamente no caminho do convênio.',
    quickGuide: {
      indicator: 'RT8 – Conversos Recentes',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT8',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes e líder da missão da ala',
      relatedIndicators: 'VA2, VA3 e VA5',
      synthesis: 'Aplicar a visão 3x nos convites e referências. Realizar correlação missionária semanal.',
    },
    footnotes: [
      'Manual Geral, 23.2 — Fortalecer os membros novos.',
      'Manual Geral, 23.6.3 — Líder de missão da ala.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },

  // --- RT9 ---
  {
    id: 'rt9',
    code: 'RT9',
    type: 'RT',
    title: 'Trabalho do Templo e História da Família',
    objective:
      'Ajudar jovens e adultos a envolverem-se no trabalho de templo e história da família e desenvolverem o espírito de Elias.',
    definition:
      'Testemunha de Elias é o membro que gerou, em sua própria conta do FamilySearch, um cartão de ordenança de um familiar ou de uma ordenança pronta. Essas pessoas podem ajudar outros membros a viver experiências semelhantes.',
    consultationTable: {
      responsibleStewardship: 'Quórum de Élderes',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      involvedStewardships: 'Quórum de Élderes e responsáveis pelos indicadores relacionados',
    },
    leaderAction: {
      objective: 'Acompanhar o fortalecimento das Testemunhas de Elias e a realização regular da reunião de coordenação de templo e história da família.',
      responsibilities: [
        'Identificar e fortalecer Testemunhas de Elias.',
        'Incentivar a reunião regular de coordenação.',
        'Compartilhar boas práticas.',
        'Apoiar responsáveis pelos quóruns.',
      ],
    },
    localAction: {
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes e líder de templo e história da família',
      whatToObserve: [
        'Número e participação das Testemunhas de Elias.',
        'Regularidade da reunião de coordenação.',
        'Ajuda a jovens e recém-conversos.',
        'Nomes preparados para ordenanças.',
      ],
    },
    questions: [
      'As Testemunhas de Elias foram identificadas?',
      'Como elas estão ajudando outros membros?',
      'A reunião de coordenação ocorre regularmente?',
      'Jovens e conversos estão sendo envolvidos?',
    ],
    actions: [
      'Identificar e convidar Testemunhas de Elias a ajudar outros.',
      'Realizar reunião de coordenação regularmente.',
      'Promover experiências simples no FamilySearch.',
      'Acompanhar nomes preparados e ordenanças realizadas.',
    ],
    expectedCommunication: 'Compartilhar experiências e progresso com o responsável pelo RT9 e VA7.',
    expectedResult: 'Desenvolver uma cultura contínua de templo e história da família, sem centralizar o trabalho em poucas pessoas.',
    quickGuide: {
      indicator: 'RT9 – Trabalho do Templo e História da Família',
      strategicLeader: 'Membro do Sumo Conselho responsável pelo RT9',
      localStrengtheningLeader: 'Quórum de Élderes',
      mainLeaderToStrengthen: 'Presidência do Quórum de Élderes e líder de templo e história da família',
      relatedIndicators: 'VA7 – Recomendações para o Templo',
      synthesis: 'Identificar e convidar Testemunhas de Elias a ajudar outros. Realizar reunião de coordenação regularmente.',
    },
    footnotes: [
      'Manual Geral, 25.1 — Participação dos membros e líderes.',
      'Manual Geral, 25.1.1 — Responsabilidade individual pela adoração no templo.',
      'Manual Geral, 25.2.3 — Líder de templo e história da família da ala.',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },
];

// -------------------------------------------------------------
// RESOLUÇÃO DINÂMICA DE LÍDERES RESPONSÁVEIS
// -------------------------------------------------------------

function cleanPhoneNumber(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  const withDdd = digits.startsWith('55') ? digits : `55${digits}`;
  return withDdd;
}

/**
 * Busca automaticamente os líderes responsáveis por determinado indicador (VA ou RT)
 * cruzando dados do Perfil do Sumo Conselho, Designações da Gestão (mordomias) e Chamados Oficiais.
 */
export function resolveIndicatorLeaders(
  stakeId: string,
  indicatorCode: string,
  options?: {
    customProfiles?: StakeSumoProfile[];
    customAssignments?: StakeAssignment[];
    customCallings?: UnitCalling[];
    customMembers?: Member[];
    customUnits?: Unit[];
  }
): ResolvedIndicatorLeader[] {
  if (!stakeId || !indicatorCode) return [];
  const normalizedCode = indicatorCode.trim().toUpperCase();

  const members = options?.customMembers || db.getMembers();
  const units = options?.customUnits || db.getUnits();
  const membersMap = new Map(members.map((m) => [m.id, m]));
  const unitsMap = new Map(units.map((u) => [u.id, u.name]));

  const resolved: ResolvedIndicatorLeader[] = [];
  const seenMemberIds = new Set<string>();

  // 1. Prioridade A: Perfis específicos do Sumo Conselho (app/estaca/sumo/membros)
  const sumoProfiles = options?.customProfiles || (db.getStakeSumoProfiles ? db.getStakeSumoProfiles(stakeId) : []);
  for (const profile of sumoProfiles) {
    const hasResponsibility = profile.responsibilities?.some(
      (r) => r.code?.trim().toUpperCase() === normalizedCode
    );
    if (!hasResponsibility) continue;

    const member = membersMap.get(profile.memberId);
    if (!member) continue;

    let unitName = '';
    if (profile.unitId && unitsMap.has(profile.unitId)) {
      unitName = unitsMap.get(profile.unitId)!;
    } else if (member.unitId && unitsMap.has(member.unitId)) {
      unitName = unitsMap.get(member.unitId)!;
    }

    let scopeLabel = 'Responsável pela Unidade';
    if (profile.quorumType) {
      const q = profile.quorumType.toLowerCase();
      if (q.includes('quorum') || q.includes('élder')) {
        scopeLabel = 'Responsável pelo Quórum de Élderes';
      } else if (q.includes('unidade') || q.includes('ala') || q.includes('bispado')) {
        scopeLabel = 'Responsável pela Unidade';
      } else {
        scopeLabel = profile.quorumType;
      }
    } else {
      // Default pelo tipo do indicador conforme tabela da página 10 do Guia
      const quorumIndicators = ['VA3', 'VA5', 'RT4', 'RT5', 'RT8', 'RT9'];
      if (quorumIndicators.includes(normalizedCode)) {
        scopeLabel = 'Responsável pelo Quórum de Élderes';
      } else if (normalizedCode === 'VA4') {
        scopeLabel = 'Responsável pela Unidade e Quórum';
      } else {
        scopeLabel = 'Responsável pela Unidade';
      }
    }

    const cleanPhone = cleanPhoneNumber(member.phone);
    const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : null;

    resolved.push({
      id: profile.id || `sumo_${member.id}`,
      name: member.fullName,
      unitName: unitName || 'Estaca Contagem',
      scopeLabel,
      phone: member.phone,
      whatsappUrl,
      sourceType: 'sumo_profile',
    });
    seenMemberIds.add(member.id);
  }

  // 2. Prioridade B: Módulo Gestão - Designações / Mordomias da Estaca (app/estaca/gestao/mordomias)
  const assignments = options?.customAssignments || (db.getStakeAssignments ? db.getStakeAssignments(stakeId) : []);
  for (const assign of assignments) {
    if (assign.status === 'completed') continue;
    const titleMatch = assign.title?.toUpperCase().includes(normalizedCode);
    const typeMatch = assign.responsibilityType?.toUpperCase() === normalizedCode;
    if (!titleMatch && !typeMatch) continue;

    if (seenMemberIds.has(assign.memberId)) continue;
    const member = membersMap.get(assign.memberId);
    if (!member) continue;

    let unitName = '';
    const relUnitId = assign.relatedUnitIds?.[0];
    if (relUnitId && unitsMap.has(relUnitId)) {
      unitName = unitsMap.get(relUnitId)!;
    } else if (member.unitId && unitsMap.has(member.unitId)) {
      unitName = unitsMap.get(member.unitId)!;
    }

    let scopeLabel = 'Responsável pela Unidade';
    if (assign.responsibilityType === 'quorum') {
      scopeLabel = 'Responsável pelo Quórum de Élderes';
    } else if (assign.responsibilityType === 'unidade') {
      scopeLabel = 'Responsável pela Unidade';
    } else {
      const quorumIndicators = ['VA3', 'VA5', 'RT4', 'RT5', 'RT8', 'RT9'];
      scopeLabel = quorumIndicators.includes(normalizedCode)
        ? 'Responsável pelo Quórum de Élderes'
        : 'Responsável pela Unidade';
    }

    const cleanPhone = cleanPhoneNumber(member.phone);
    const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : null;

    resolved.push({
      id: assign.id,
      name: member.fullName,
      unitName: unitName || 'Estaca Contagem',
      scopeLabel,
      phone: member.phone,
      whatsappUrl,
      sourceType: 'gestao_assignment',
    });
    seenMemberIds.add(member.id);
  }

  // 3. Prioridade C: Chamados de Liderança da Estaca (Sumo Conselho com subtopic)
  const callings = options?.customCallings || (db.getStakeLeadershipCallings ? db.getStakeLeadershipCallings(stakeId) : []);
  for (const c of callings) {
    if (!c.memberName) continue;
    const subtopicMatch = c.subtopic?.toUpperCase().includes(normalizedCode);
    if (!subtopicMatch) continue;

    if (c.memberId && seenMemberIds.has(c.memberId)) continue;
    const member = c.memberId ? membersMap.get(c.memberId) : undefined;
    const memberPhone = member?.phone || (c as any).memberPhone;

    const cleanPhone = cleanPhoneNumber(memberPhone);
    const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : null;

    resolved.push({
      id: c.id,
      name: c.memberName,
      unitName: c.memberUnitName || 'Estaca Contagem',
      scopeLabel: normalizedCode.startsWith('RT4') || normalizedCode.startsWith('RT5') || normalizedCode.startsWith('VA3')
        ? 'Responsável pelo Quórum de Élderes'
        : 'Responsável pela Unidade',
      phone: memberPhone,
      whatsappUrl,
      sourceType: 'calling',
    });
    if (c.memberId) seenMemberIds.add(c.memberId);
  }

  return resolved;
}

// -------------------------------------------------------------
// ARMAZENAMENTO E PERSONALIZAÇÃO DE TEXTOS DO GUIA
// -------------------------------------------------------------

const GUIDE_OVERRIDE_PREFIX = 'contagem_plus_guide_override_';

export function getGuideCustomContent(stakeId: string): Record<string, Partial<IndicatorGuideItem>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${GUIDE_OVERRIDE_PREFIX}${stakeId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveGuideCustomContent(
  stakeId: string,
  sectionId: string,
  updatedData: Partial<IndicatorGuideItem>
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getGuideCustomContent(stakeId);
    existing[sectionId] = {
      ...(existing[sectionId] || {}),
      ...updatedData,
    };
    localStorage.setItem(`${GUIDE_OVERRIDE_PREFIX}${stakeId}`, JSON.stringify(existing));
    // Notifica outros listeners se houver
    window.dispatchEvent(new Event('contagem_plus_guide_updated'));
  } catch (err) {
    console.error('Erro ao salvar customização do guia:', err);
  }
}

export function removeGuideSectionOverrides(stakeId: string, sectionKeys: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const overrides = getGuideCustomContent(stakeId);
    for (const key of sectionKeys) {
      delete overrides[key];
    }
    localStorage.setItem(`${GUIDE_OVERRIDE_PREFIX}${stakeId}`, JSON.stringify(overrides));
    window.dispatchEvent(new Event('contagem_plus_guide_updated'));
  } catch (err) {
    console.error('Erro ao remover customização da seção do guia:', err);
  }
}

export function resetGuideCustomContent(stakeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${GUIDE_OVERRIDE_PREFIX}${stakeId}`);
    window.dispatchEvent(new Event('contagem_plus_guide_updated'));
  } catch (err) {
    console.error('Erro ao restaurar guia padrão:', err);
  }
}

export function getOfficialGuideIndicators(): IndicatorGuideItem[] {
  return OFFICIAL_INDICATORS;
}

export function getIndicatorGuideItem(stakeId: string, codeOrId: string): IndicatorGuideItem | undefined {
  const norm = codeOrId.trim().toLowerCase();
  const base = OFFICIAL_INDICATORS.find((i) => i.id.toLowerCase() === norm || i.code.toLowerCase() === norm);
  if (!base) return undefined;

  const overrides = getGuideCustomContent(stakeId);
  const custom = overrides[base.id] || overrides[base.code];
  if (!custom) return base;

  return {
    ...base,
    ...custom,
  };
}

// -------------------------------------------------------------
// COMPATIBILIDADE RETROATIVA COM O SCHEMA ANTERIOR
// -------------------------------------------------------------

export type GuideTopic = {
  id: string;
  type: 'VA' | 'RT' | 'MORDOMIA' | 'GERAL';
  code?: string;
  title: string;
  summary: string;
  objective?: string;
  responsibilities?: string[];
  questions?: string[];
  actions?: string[];
  source: string;
};

export const SUMO_GUIDE_TOPICS: GuideTopic[] = [
  {
    id: 'visao_processo',
    type: 'GERAL',
    title: 'Visão de Progresso da Estaca',
    summary: 'Princípio do funil 3x: resultado desejado, etapa intermediária e base de trabalho.',
    objective: 'Ampliar a base de pessoas cuidadas para que mais delas possam avançar no caminho do convênio.',
    responsibilities: [
      'Trabalhar com volume constante de ações de cuidado, contato, ensino, convite e acompanhamento',
      'Definir metas intermediárias e bases de trabalho pelo menos três vezes maiores',
    ],
    questions: [
      'Qual é o tamanho da nossa base de contatos atual?',
      'As etapas intermediárias estão sendo medidas?',
    ],
    actions: ['Multiplicar por 3 a base de trabalho em cada etapa do processo'],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },
  {
    id: 'mord_unidade',
    type: 'MORDOMIA',
    title: 'Mordomia sobre a Unidade',
    summary: 'Fortalecer o bispado e apoiar o desenvolvimento da unidade, respeitando a autoridade e mordomia do bispo.',
    objective: 'Fortalecer o bispado e apoiar o desenvolvimento da unidade.',
    responsibilities: [
      'Estabelecer relacionamento de confiança com o bispado',
      'Participar quando convidado de reuniões de bispado e Conselho da Ala',
      'Apoiar correlação missionária e coordenação de templo e história da família',
      'Acompanhar Visão da Área e Relatório Trimestral da unidade',
      'Acompanhar compromissos e planos de ação',
    ],
    questions: [
      'Como está o relacionamento com o bispado?',
      'Quais são os principais desafios atuais da unidade?',
      'Existem compromissos e planos de ação sendo acompanhados?',
    ],
    actions: [
      'Fortalecer conselhos e integração entre organizações',
      'Acompanhar necessidades apresentadas pelos líderes locais',
    ],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },
  {
    id: 'mord_quorum_elderes',
    type: 'MORDOMIA',
    title: 'Mordomia sobre o Quórum de Élderes',
    summary: 'Fortalecer a presidência do quórum para cuidar dos membros e apoiar a obra de salvação e exaltação.',
    objective: 'Fortalecer a Presidência do Quórum de Élderes.',
    responsibilities: [
      'Desenvolver relacionamento próximo com a presidência do quórum',
      'Participar quando convidado das reuniões de presidência',
      'Apoiar treinamento de entrevistas de ministração',
      'Auxiliar élderes em perspectiva e recém-conversos',
      'Acompanhar compromissos',
    ],
    questions: [
      'Como está o acompanhamento dos membros do quórum?',
      'Como estão as entrevistas de ministração?',
      'Existem élderes em perspectiva que precisam de apoio?',
    ],
    actions: ['Apoiar a presidência do quórum', 'Acompanhar planos definidos com os líderes'],
    source: 'Guia de Atuação do Sumo Conselho - Estaca Contagem',
  },
];

export function getGuideTopics(): GuideTopic[] {
  const convertedFromOfficial: GuideTopic[] = OFFICIAL_INDICATORS.map((ind) => ({
    id: ind.id,
    type: ind.type,
    code: ind.code,
    title: ind.title,
    summary: ind.definition,
    objective: ind.objective,
    responsibilities: ind.leaderAction.responsibilities,
    questions: ind.questions,
    actions: ind.actions,
    source: ind.source,
  }));
  return [...SUMO_GUIDE_TOPICS, ...convertedFromOfficial];
}

export function getGuideTopicsForResponsibilities(
  responsibilities: { type: string; code: string; label?: string }[]
): GuideTopic[] {
  const topics = getGuideTopics();
  const codes = responsibilities.map((r) => r.code?.toUpperCase());
  return topics.filter(
    (topic) =>
      (topic.code && codes.includes(topic.code.toUpperCase())) ||
      responsibilities.some(
        (r) =>
          r.type === 'MORDOMIA' &&
          topic.type === 'MORDOMIA' &&
          topic.title.toLowerCase().includes((r.label || r.code).toLowerCase())
      )
  );
}

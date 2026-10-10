import { db } from '../storage';

export type GuideTopic = {
  id: string;
  type: 'VA'|'RT'|'MORDOMIA'|'GERAL';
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
    id:'geral_sacramental',
    type:'GERAL',
    title:'Apoio à Reunião Sacramental',
    summary:'Orientações gerais para apoiar líderes locais e fortalecer a reunião sacramental quando designado.',
    objective:'Apoiar a realização da reunião sacramental com reverência, preparação e alinhamento com os líderes locais.',
    responsibilities:[
      'Apoiar conforme designações da Presidência da Estaca',
      'Manter comunicação adequada com os líderes locais',
      'Auxiliar no acompanhamento das necessidades da unidade'
    ],
    questions:[
      'Quais necessidades da unidade precisam de apoio?',
      'Como os líderes estão sendo fortalecidos?'
    ],
    actions:[
      'Confirmar alinhamentos antes das designações',
      'Registrar compromissos quando necessário'
    ],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'geral_entrevistas',
    type:'GERAL',
    title:'Entrevistas e Chamados',
    summary:'Princípios gerais para auxiliar em entrevistas, chamados e recomendações.',
    objective:'Apoiar a Presidência da Estaca e líderes locais seguindo os princípios do Manual Geral.',
    responsibilities:[
      'Preparar-se espiritualmente para entrevistas',
      'Ouvir e orientar com cuidado',
      'Respeitar a autoridade dos líderes responsáveis'
    ],
    questions:[
      'A pessoa compreende a responsabilidade do chamado?',
      'Há necessidade de apoio adicional?'
    ],
    actions:[
      'Acompanhar orientações dadas',
      'Manter confidencialidade adequada'
    ],
    source:'Manual Geral da Igreja / Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'geral_sacerdocio',
    type:'GERAL',
    title:'Ordenações e Avanços no Sacerdócio',
    summary:'Orientações gerais relacionadas ao apoio em avanços no sacerdócio.',
    objective:'Apoiar líderes no processo de preparação e acompanhamento.',
    responsibilities:[
      'Acompanhar preparação dos candidatos quando designado',
      'Apoiar líderes do sacerdócio'
    ],
    questions:[
      'O candidato está preparado?',
      'Os líderes responsáveis foram fortalecidos?'
    ],
    actions:[
      'Acompanhar compromissos definidos'
    ],
    source:'Manual Geral da Igreja / Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'unidade',
    type:'MORDOMIA',
    title:'Mordomia sobre a Unidade',
    summary:'Fortalecer o bispado e apoiar o desenvolvimento da unidade, respeitando a autoridade e mordomia do bispo.',
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'quorum',
    type:'MORDOMIA',
    title:'Mordomia sobre o Quórum de Élderes',
    summary:'Fortalecer a presidência do quórum e apoiar a obra de salvação e exaltação.',
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va5',
    type:'VA',
    code:'VA5',
    title:'Batismos de Conversos',
    summary:'Acompanhar ações que fortaleçam o trabalho missionário e a integração de conversos.',
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'mord_unidade',
    type:'MORDOMIA',
    title:'Mordomia sobre a Unidade',
    summary:'Fortalecer o bispado e apoiar o desenvolvimento da unidade, respeitando a autoridade e mordomia do bispo.',
    objective:'Fortalecer o bispado e apoiar o desenvolvimento da unidade.',
    responsibilities:[
      'Estabelecer relacionamento de confiança com o bispado',
      'Participar quando convidado de reuniões de bispado e Conselho da Ala',
      'Apoiar correlação missionária e coordenação de templo e história da família',
      'Acompanhar Visão da Área e Relatório Trimestral da unidade',
      'Acompanhar compromissos e planos de ação'
    ],
    questions:[
      'Como está o relacionamento com o bispado?',
      'Quais são os principais desafios atuais da unidade?',
      'Existem compromissos e planos de ação sendo acompanhados?'
    ],
    actions:[
      'Fortalecer conselhos e integração entre organizações',
      'Acompanhar necessidades apresentadas pelos líderes locais'
    ],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'mord_quorum_elderes',
    type:'MORDOMIA',
    title:'Mordomia sobre o Quórum de Élderes',
    summary:'Fortalecer a presidência do quórum para cuidar dos membros e apoiar a obra de salvação e exaltação.',
    objective:'Fortalecer a Presidência do Quórum de Élderes.',
    responsibilities:[
      'Desenvolver relacionamento próximo com a presidência do quórum',
      'Participar quando convidado das reuniões de presidência',
      'Apoiar treinamento de entrevistas de ministração',
      'Auxiliar élderes em perspectiva e recém-conversos',
      'Acompanhar compromissos'
    ],
    questions:[
      'Como está o acompanhamento dos membros do quórum?',
      'Como estão as entrevistas de ministração?',
      'Existem élderes em perspectiva que precisam de apoio?'
    ],
    actions:[
      'Apoiar a presidência do quórum',
      'Acompanhar planos definidos com os líderes'
    ],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
];


// Etapa 58 - catálogo inicial expandido de indicadores do Guia de Atuação.
// Os textos podem ser enriquecidos posteriormente com perguntas e ações sugeridas.
const GUIDE_INDICATORS: GuideTopic[] = [
  {
    id:'va1',
    type:'VA',
    code:'VA1',
    title:'Frequência na Reunião Sacramental',
    summary:'Acompanhar a participação dos membros na reunião sacramental e fortalecer líderes locais.',
    objective:'Ajudar as unidades a identificar oportunidades para aumentar a participação e fortalecer a adoração ao Senhor.',
    responsibilities:['Acompanhar o indicador com os líderes locais','Fortalecer conselhos e planos de ação da unidade'],
    questions:['Como os líderes estão acompanhando a frequência sacramental?','Quais grupos ou membros precisam de atenção?'],
    actions:['Revisar compromissos com líderes','Acompanhar planos de ação da unidade'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va2', type:'VA', code:'VA2', title:'Membros Participantes',
    summary:'Acompanhar o envolvimento dos membros na unidade.',
    objective:'Fortalecer a participação dos membros e apoiar líderes no cuidado individual.',
    responsibilities:['Acompanhar membros participantes','Apoiar líderes no cuidado e integração'],
    questions:['Quais membros precisam de apoio adicional?'],
    actions:['Acompanhar necessidades identificadas'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va3', type:'VA', code:'VA3', title:'Membros Retornando',
    summary:'Apoiar ações de resgate e fortalecimento de membros.',
    objective:'Auxiliar líderes no acompanhamento de membros que precisam retornar à participação ativa.',
    responsibilities:['Fortalecer líderes responsáveis pelo acompanhamento','Acompanhar compromissos'],
    questions:['Existem membros sendo acompanhados?'],
    actions:['Apoiar planos definidos pela unidade'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va4', type:'VA', code:'VA4', title:'Jejum',
    summary:'Acompanhar indicadores relacionados à prática do jejum e auxílio aos necessitados.',
    objective:'Fortalecer a compreensão e aplicação dos princípios de jejum.',
    responsibilities:['Acompanhar necessidades identificadas'],
    questions:['Os líderes possuem visão das necessidades da unidade?'],
    actions:['Apoiar orientações dos líderes locais'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va5', type:'VA', code:'VA5', title:'Batismos de Conversos',
    summary:'Acompanhar o fortalecimento do trabalho missionário e integração de conversos.',
    objective:'Apoiar líderes no desenvolvimento da obra missionária e retenção.',
    responsibilities:['Fortalecer líderes da obra missionária','Acompanhar integração dos conversos'],
    questions:['Como novos conversos estão sendo apoiados?'],
    actions:['Acompanhar compromissos missionários'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va6', type:'VA', code:'VA6', title:'Missionários Servindo',
    summary:'Acompanhar preparação e apoio aos missionários.',
    objective:'Fortalecer o acompanhamento de futuros missionários e missionários em serviço.',
    responsibilities:['Apoiar líderes na preparação missionária'],
    questions:['Existem jovens sendo preparados para servir?'],
    actions:['Acompanhar planos de preparação'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'va7', type:'VA', code:'VA7', title:'Recomendações para o Templo',
    summary:'Acompanhar o fortalecimento do trabalho do templo e história da família.',
    objective:'Apoiar líderes no incentivo ao templo e história da família.',
    responsibilities:['Acompanhar esforços relacionados ao templo'],
    questions:['Como os membros estão sendo incentivados?'],
    actions:['Fortalecer ações locais'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt1', type:'RT', code:'RT1',
    title:'RT1 - Pessoas Seladas ao Cônjuge',
    summary:'Acompanhar o fortalecimento das famílias e convênios do templo.',
    objective:'Apoiar líderes no acompanhamento das famílias e ordenanças do templo.',
    responsibilities:['Acompanhar necessidades familiares','Fortalecer o foco no templo'],
    questions:['Há famílias que precisam de apoio?'],
    actions:['Identificar oportunidades de fortalecimento'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt2', type:'RT', code:'RT2',
    title:'RT2 - Recomendações para o Templo',
    summary:'Acompanhar membros com recomendação e preparação para o templo.',
    objective:'Fortalecer a participação dos membros no trabalho do templo.',
    responsibilities:['Apoiar líderes no incentivo ao templo'],
    questions:['Existem membros que precisam de apoio para obter recomendação?'],
    actions:['Acompanhar planos relacionados ao templo'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt3', type:'RT', code:'RT3',
    title:'RT3 - Futuros Missionários',
    summary:'Acompanhar preparação dos futuros missionários.',
    objective:'Apoiar jovens e famílias na preparação missionária.',
    responsibilities:['Fortalecer preparação espiritual e familiar'],
    questions:['Há jovens sendo preparados para servir missão?'],
    actions:['Acompanhar líderes e famílias'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt4', type:'RT', code:'RT4',
    title:'RT4 - Portadores do Sacerdócio de Melquisedeque',
    summary:'Acompanhar fortalecimento do sacerdócio na unidade.',
    objective:'Apoiar líderes no desenvolvimento dos portadores do sacerdócio.',
    responsibilities:['Fortalecer o Quórum de Élderes'],
    questions:['Existem membros que precisam de apoio para avançar?'],
    actions:['Acompanhar planos do quórum'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt5', type:'RT', code:'RT5',
    title:'RT5 - Élderes em Perspectiva',
    summary:'Acompanhar preparação de élderes em perspectiva.',
    objective:'Apoiar a preparação para o Sacerdócio de Melquisedeque.',
    responsibilities:['Acompanhar líderes do quórum'],
    questions:['Quais membros precisam de preparação?'],
    actions:['Apoiar planos individuais'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt6', type:'RT', code:'RT6',
    title:'RT6 - Rapazes com Ofício Adequado',
    summary:'Acompanhar desenvolvimento dos jovens do sacerdócio.',
    objective:'Apoiar líderes dos Rapazes e bispado.',
    responsibilities:['Fortalecer preparação dos jovens'],
    questions:['Os jovens estão recebendo acompanhamento?'],
    actions:['Apoiar líderes locais'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt7', type:'RT', code:'RT7',
    title:'RT7 - Frequência Sacramental',
    summary:'Acompanhar participação dos membros na reunião sacramental.',
    objective:'Apoiar líderes no cuidado e acompanhamento dos membros.',
    responsibilities:['Analisar necessidades da unidade'],
    questions:['Quais membros precisam de atenção?'],
    actions:['Acompanhar planos de cuidado'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt8', type:'RT', code:'RT8',
    title:'RT8 - Conversos Recentes',
    summary:'Acompanhar integração e fortalecimento dos conversos recentes.',
    objective:'Apoiar líderes no processo de retenção.',
    responsibilities:['Fortalecer integração dos conversos'],
    questions:['Como os novos membros estão sendo apoiados?'],
    actions:['Acompanhar compromissos de integração'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  },
  {
    id:'rt9', type:'RT', code:'RT9',
    title:'RT9 - Trabalho do Templo e História da Família',
    summary:'Acompanhar esforços relacionados ao templo e história da família.',
    objective:'Fortalecer a participação dos membros nessas áreas.',
    responsibilities:['Apoiar líderes responsáveis'],
    questions:['Como os membros estão sendo incentivados?'],
    actions:['Fortalecer ações locais'],
    source:'Guia de Atuação do Sumo Conselho - Estaca Contagem'
  }

];


export function getGuideTopics() {
  return [...SUMO_GUIDE_TOPICS, ...GUIDE_INDICATORS];
}


export function getGuideTopicsForResponsibilities(responsibilities: {type:string; code:string; label?:string}[]) {
  const topics = getGuideTopics();
  const codes = responsibilities.map(r => r.code);
  return topics.filter(topic =>
    (topic.code && codes.includes(topic.code)) ||
    responsibilities.some(r => r.type === 'MORDOMIA' && topic.type === 'MORDOMIA' && topic.title.toLowerCase().includes((r.label || r.code).toLowerCase()))
  );
}

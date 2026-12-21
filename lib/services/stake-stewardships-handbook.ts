import { db } from '../storage';
import { CONTAGEM_STAKE_ID } from './stakes';
import { ensureDefaultLeaderAccounts } from './account-management';
import { getStakeLeadershipSummary } from './stake-leadership';

export type PresidencyGroupKey =
  | 'presidente'
  | 'primeiro_conselheiro'
  | 'segundo_conselheiro';

export interface HandbookLink {
  label: string;
  reference: string;
  url: string;
  sourceType?: 'manual_geral' | 'manual_oficial';
}

export interface StewardshipHandbookItem {
  id: string;
  /** Código principal salvo em highCouncilDetails.responsibilities (STEWARDSHIP_ORGANIZATIONS) */
  code: string;
  /** Termos alternativos para reconhecimento automático em contas, perfis ou designações */
  matchAliases: string[];
  /** Quando verdadeiro, também inclui líderes com highCouncilDetails.isAuditor === true */
  isAuditorStewardship?: boolean;
  title: string;
  shortAcronym?: string;
  icon: string;
  presidencyGroup: PresidencyGroupKey;
  handbookBadge: string;
  summary: string;
  purposeInHandbook: string;
  howToActAsHighCouncilor: string[];
  leadersToSupport: string;
  followUpQuestions: string[];
  handbookLinks: HandbookLink[];
}

export interface PresidencyGroupMetadata {
  key: PresidencyGroupKey;
  roleTitle: string;
  shortLabel: string;
  description: string;
  icon: string;
}

export interface ResolvedPresidencySupervisor extends PresidencyGroupMetadata {
  leaderName: string;
  isRegistered: boolean;
  phone?: string;
  whatsappUrl: string | null;
}

export interface ResolvedStewardshipLeader {
  id: string;
  name: string;
  callingTitle: string;
  unitName: string;
  scopeLabel: string;
  phone?: string;
  whatsappUrl: string | null;
  sourceType: 'user_account' | 'sumo_profile' | 'gestao_assignment' | 'calling';
}

export interface GeneralHandbookOrderSection {
  id: string;
  orderNumber: number;
  chapterLabel: string;
  title: string;
  subtitle: string;
  icon: string;
  isCoreFoundation?: boolean;
  renderKeyPointsAsDropdown?: boolean;
  keyPoints: {
    heading: string;
    reference: string;
    summary: string;
  }[];
  relatedStewardships?: string[];
  handbookLinks: HandbookLink[];
}

export interface OfficialChurchManualResource {
  id: string;
  title: string;
  description: string;
  icon: string;
  url: string;
}

export const HANDBOOK_URLS = {
  handbooksHub: 'https://www.churchofjesuschrist.org/study/handbooks-and-callings?lang=por',
  cap1: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/1-work-of-salvation?lang=por',
  cap4: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/4-leadership?lang=por',
  cap6: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/6-stake-leadership?lang=por',
  cap8: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/8-elders-quorum?lang=por',
  cap9: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/9-relief-society?lang=por',
  cap10: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/10-aaronic-priesthood-quorums?lang=por',
  cap11: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/11-young-women?lang=por',
  cap12: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/12-primary?lang=por',
  cap13: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/13-sunday-school?lang=por',
  cap14: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/14-single-members?lang=por',
  cap15: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/15-seminaries-and-institutes-of-religion?lang=por',
  cap18: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/18-performing-priesthood-ordinances-and-blessings?lang=por',
  cap19: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/19-music?lang=por',
  cap20: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/20-activities?lang=por',
  cap21: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/21-ministering?lang=por',
  cap22: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/22-providing-for-temporal-needs-and-self-reliance?lang=por',
  cap23: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23-sharing-the-gospel-and-strengthening-new-and-returning-members?lang=por',
  cap24: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/24-missionary-recommendations-and-service?lang=por',
  cap25: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/25-uniting-families-for-eternity-through-temple-and-family-history-work?lang=por',
  cap29: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/29-meetings-in-the-church?lang=por',
  cap30: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/30-callings-in-the-church?lang=por',
  cap32: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/32-repentance-and-church-membership-councils?lang=por',
  cap33: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/33-records-and-reports?lang=por',
  cap34: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/34-finances-and-audits?lang=por',
  cap35: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/35-care-and-use-of-meetinghouses?lang=por',
  teachingSaviorsWay: 'https://www.churchofjesuschrist.org/study/manual/teaching-in-the-saviors-way-2022?lang=por',
  forTheStrengthOfYouth: 'https://www.churchofjesuschrist.org/study/manual/for-the-strength-of-youth?lang=por',
  protectingChildrenYouth: 'https://www.churchofjesuschrist.org/callings/church-safety-and-health/protecting-children-and-youth?lang=por',
  gcnCommunication: 'https://gcn.churchofjesuschrist.org',
} as const;

export const PRESIDENCY_GROUPS: PresidencyGroupMetadata[] = [
  {
    key: 'presidente',
    roleTitle: 'Presidente da Estaca',
    shortLabel: 'Presidente',
    description: 'Sociedade de Socorro, Obra Missionária, Mais Missionários, Retenção e Reativação.',
    icon: 'shield_person',
  },
  {
    key: 'primeiro_conselheiro',
    roleTitle: 'Primeiro Conselheiro',
    shortLabel: '1º Conselheiro',
    description: 'Primária, Seminário, Escola Dominical, THF/FamilySearch, JAS, ORM, Despesas e Patrimônio.',
    icon: 'account_balance',
  },
  {
    key: 'segundo_conselheiro',
    roleTitle: 'Segundo Conselheiro',
    shortLabel: '2º Conselheiro',
    description: 'Comunicação, Autossuficiência, Ministração, MAS, Bem-Estar, Auditoria (ECA) e Música e Atividades.',
    icon: 'handshake',
  },
];

export const OFFICIAL_STEWARDSHIPS: StewardshipHandbookItem[] = [
  // =========================================================================
  // 1. LÍDER RESPONSÁVEL: PRESIDENTE DA ESTACA
  // =========================================================================
  {
    id: 'mord_sociedade_socorro',
    code: 'Sociedade de Socorro',
    matchAliases: ['sociedade de socorro', 'sociedade socorro', 'rs'],
    title: 'Sociedade de Socorro',
    icon: 'volunteer_activism',
    presidencyGroup: 'presidente',
    handbookBadge: 'Cap. 6 (6.7.1) · Cap. 9',
    summary: 'Apoio à presidência da Sociedade de Socorro da estaca no fortalecimento espiritual e temporal das irmãs e famílias.',
    purposeInHandbook:
      'A Sociedade de Socorro ajuda a preparar os filhos de Deus para as bênçãos da vida eterna, aumentando a fé em Jesus Cristo, fortalecendo indivíduos, famílias e lares por meio de ordenanças e convênios, e trabalhando em união para ajudar os necessitados (Manual Geral, 9.1). Na estaca, a presidência da Sociedade de Socorro atua sob a direção direta da presidência da estaca (6.7.1).',
    howToActAsHighCouncilor: [
      'Quando designado para apoiar essa interface ou ao atuar nas alas, trabalhar em estreita harmonia com a presidência da Sociedade de Socorro da estaca e com o presidente da estaca (que supervisiona diretamente a organização).',
      'Incentivar o alinhamento entre a presidência do Quórum de Élderes e a presidência da Sociedade de Socorro em cada ala na ministração, bem-estar, retenção e obra missionária.',
      'Apoiar a participação das irmãs nas reuniões de conselho, garantindo que suas perspectivas e revelações sejam ouvidas e valorizadas (4.4.3).',
      'Ajudar a garantir que as irmãs recém-chamadas nas alas recebam orientação contínua da presidência da Sociedade de Socorro da estaca.',
    ],
    leadersToSupport: 'Presidência da Sociedade de Socorro da Estaca e, nas alas, a coordenação entre Quórum de Élderes e Sociedade de Socorro.',
    followUpQuestions: [
      'Como o Quórum de Élderes e a Sociedade de Socorro nas alas estão se aconselhando juntos sobre ministração e cuidado aos necessitados?',
      'Há irmãs em situação de necessidade temporal ou espiritual que exigem coordenação em nível de estaca?',
      'De que forma o sumo conselho pode apoiar as conferências, treinamentos e iniciativas da Sociedade de Socorro da estaca?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 9 — Sociedade de Socorro',
        reference: 'Manual Geral 9.1–9.3',
        url: HANDBOOK_URLS.cap9,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 6 — Organizações da Estaca',
        reference: 'Manual Geral 6.7.1',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_obra_missionaria',
    code: 'Obra Missionária',
    matchAliases: ['obra missionaria', 'missionaria', 'compartilhar o evangelho', 'coordenacao missionaria'],
    title: 'Obra Missionária',
    icon: 'public',
    presidencyGroup: 'presidente',
    handbookBadge: 'Cap. 23 · 23.5.3',
    summary: 'Orientar e apoiar presidências de quóruns de élderes e líderes de missão das alas no convite a todos para receber o evangelho.',
    purposeInHandbook:
      'Conforme o Manual Geral (23.5.3), a presidência da estaca designa sumos conselheiros para instruir e apoiar as presidências dos quóruns de élderes e os líderes de missão das alas. O foco é ajudar os membros a viver os princípios simples de amar, compartilhar e convidar, trabalhando em união com os missionários de tempo integral.',
    howToActAsHighCouncilor: [
      'Apoiar e treinar a presidência do Quórum de Élderes e o líder de missão da ala para que conduzam reuniões semanais de coordenação missionária simples, breves e focadas em pessoas (23.4).',
      'Incentivar a cultura de "amar, compartilhar e convidar" nas alas, evitando cobranças baseadas apenas em metas frias.',
      'Acompanhar a integração entre bispados, quóruns de élderes, Sociedades de Socorro e missionários de tempo integral.',
      'Levar ao conselho da estaca e à presidência da estaca necessidades de apoio missionário das unidades e relatos edificantes de conversão.',
    ],
    leadersToSupport: 'Presidências dos Quóruns de Élderes, Líderes de Missão da Ala e coordenação com missionários de tempo integral.',
    followUpQuestions: [
      'As reuniões semanais de coordenação missionária estão acontecendo de forma breve e focada em amigos que estão aprendendo o evangelho?',
      'Como o quórum de élderes e a Sociedade de Socorro estão ajudando membros a amar, compartilhar e convidar com naturalidade?',
      'Que barreiras os missionários ou líderes de missão da ala estão encontrando hoje?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 23 — Sumos Conselheiros na Obra Missionária',
        reference: 'Manual Geral 23.5.3',
        url: HANDBOOK_URLS.cap23,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 6 — Sumo Conselho',
        reference: 'Manual Geral 6.5.1',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_mais_missionarios',
    code: 'Mais Missionários',
    matchAliases: ['mais missionarios', 'futuros missionarios', 'servico missionario', 'missionarios servindo'],
    title: 'Mais Missionários',
    icon: 'luggage',
    presidencyGroup: 'presidente',
    handbookBadge: 'Cap. 23 (23.5.3) · Cap. 24',
    summary: 'Incentivar a preparação espiritual, emocional e prática de jovens e casais para o serviço missionário de tempo integral e de serviço.',
    purposeInHandbook:
      'O serviço missionário abençoa tanto os que servem quanto os que recebem o evangelho (Manual Geral, cap. 24). O sumo conselheiro apoia a presidência da estaca, os bispados e os pais na preparação de rapazes, moças e membros seniores dignos e preparados, respeitando o arbítrio e as circunstâncias individuais.',
    howToActAsHighCouncilor: [
      'Acompanhar com os bispados e presidências de quóruns/moças a lista de jovens em idade de preparação missionária, fortalecendo o curso de preparação missionária na estaca ou nas alas.',
      'Incentivar conversas regulares de preparação espiritual, estudo do Livro de Mórmon, dignidade para o templo e frequência ao Seminário e Instituto.',
      'Divulgar com sensibilidade tanto missões de ensino quanto missões de serviço (24.2.2) e oportunidades para missionários seniores (24.2.3).',
      'Apoiar os pais e bispos para que o convite ao serviço seja sempre amoroso, centrado em Jesus Cristo e sem constrangimento.',
    ],
    leadersToSupport: 'Bispados, Presidências dos Quóruns de Élderes, Líderes de Jovens (ORM), Professores de Preparação Missionária e pais.',
    followUpQuestions: [
      'Quais jovens entre 16 e 25 anos demonstram desejo ou precisam de incentivo amoroso para se preparar para servir missão?',
      'Os jovens e casais da unidade conhecem as opções de missão de ensino, missão de serviço e missão sênior?',
      'Como o curso de preparação missionária e o testemunho dos recém-retornados estão abençoando os futuros missionários?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 24 — Recomendações e Serviço Missionário',
        reference: 'Manual Geral 24.1–24.4',
        url: HANDBOOK_URLS.cap24,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 23 — Apoio do Sumo Conselheiro',
        reference: 'Manual Geral 23.5.3',
        url: HANDBOOK_URLS.cap23,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_retencao',
    code: 'Retenção',
    matchAliases: ['retencao', 'novos membros', 'conversos recentes', 'fortalecer membros novos'],
    title: 'Retenção',
    icon: 'spa',
    presidencyGroup: 'presidente',
    handbookBadge: 'Cap. 23 · 23.2 e 23.5.3',
    summary: 'Assegurar amizade genuína, nutrição espiritual, chamados significativos e progresso no caminho dos convênios para novos membros.',
    purposeInHandbook:
      'Todo novo converso precisa de um amigo, de uma responsabilidade e de ser nutrido pela boa palavra de Deus (Manual Geral, 23.2 e 23.5.3). O sumo conselheiro ajuda as alas a acompanhar o Plano do Caminho do Convênio nos primeiros 12 a 24 meses após o batismo.',
    howToActAsHighCouncilor: [
      'Acompanhar junto às presidências dos Quóruns de Élderes e líderes de missão se cada novo membro recebeu irmãos e irmãs ministradores designados prontamente após o batismo.',
      'Verificar se os novos membros estão sendo acompanhados na ordenação ao Sacerdócio Aarônico (irmãos), preparação para o templo (batismos vicários e investidura) e integração em um chamado adequado.',
      'Incentivar o uso prático do recurso "Meu Caminho do Convênio" nas reuniões de conselho de ala e coordenação missionária.',
      'Ajudar as unidades a acompanhar a frequência dominical dos conversos recentes com cuidado pastoral — sem cobranças mecânicas, mas com amizade sincera.',
    ],
    leadersToSupport: 'Bispados, Presidências dos Quóruns de Élderes, Sociedades de Socorro e Líderes de Missão das Alas.',
    followUpQuestions: [
      'Todos os conversos dos últimos 12 meses têm amigos próximos na ala, ministradores ativos e um chamado ou designação?',
      'Os novos membros já tiveram a experiência de ir ao templo fazer batismos pelos seus antepassados?',
      'Qual converso recente tem faltado às reuniões e precisa de uma visita amorosa nesta semana?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 23 — Fortalecer Membros Novos',
        reference: 'Manual Geral 23.2 e 23.5.3',
        url: HANDBOOK_URLS.cap23,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 21 — Ministração',
        reference: 'Manual Geral 21.1–21.3',
        url: HANDBOOK_URLS.cap21,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_reativacao',
    code: 'Reativação',
    matchAliases: ['reativacao', 'membros retornando', 'menos ativos', 'fortalecer membros que estao retornando'],
    title: 'Reativação',
    icon: 'diversity_1',
    presidencyGroup: 'presidente',
    handbookBadge: 'Cap. 23 · 23.2 e 23.5.3',
    summary: 'Fortalecer membros que estão retornando à plena atividade na Igreja por meio de ministração cristã, acolhimento e convênios.',
    purposeInHandbook:
      'O Salvador ensinou a deixar as noventa e nove para buscar a ovelha perdida com amor (Lucas 15). O Manual Geral (23.2 e 23.5.3) orienta que o Quórum de Élderes e a Sociedade de Socorro lideram o cuidado aos membros que estão retornando, com apoio e orientação dos sumos conselheiros designados.',
    howToActAsHighCouncilor: [
      'Ajudar os conselhos de ala e presidências de Quóruns de Élderes a identificar em espírito de oração indivíduos e famílias preparados para receber visitas e convites de retorno.',
      'Promover uma abordagem centrada no amor genuíno, na escuta sem julgamento e na ministração consistente antes de convites formais.',
      'Acompanhar o progresso de élderes em perspectiva e famílias no retorno ao sacramento, à renovação de convênios e à preparação para o templo.',
      'Compartilhar no conselho da estaca práticas simples e inspiradas que têm ajudado pessoas a sentirem-se acolhidas de volta.',
    ],
    leadersToSupport: 'Presidências dos Quóruns de Élderes, Sociedades de Socorro, Bispados e Conselhos de Ala.',
    followUpQuestions: [
      'Quem são os membros ou famílias em espírito de retorno que a ala está ministrando em oração neste mês?',
      'Como a unidade está garantindo que quem retorna após muito tempo seja calorosamente acolhido desde a primeira visita?',
      'O que os élderes em perspectiva precisam para sentir segurança espiritual ao retomar sua caminhada?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 23 — Membros que Estão Retornando',
        reference: 'Manual Geral 23.2 e 23.5.3',
        url: HANDBOOK_URLS.cap23,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 8 — Quórum de Élderes',
        reference: 'Manual Geral 8.2.3',
        url: HANDBOOK_URLS.cap8,
        sourceType: 'manual_geral',
      },
    ],
  },

  // =========================================================================
  // 2. LÍDER RESPONSÁVEL: PRIMEIRO CONSELHEIRO
  // =========================================================================
  {
    id: 'mord_primaria',
    code: 'Primária',
    matchAliases: ['primaria', 'criancas'],
    title: 'Primária',
    icon: 'child_care',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 6 (6.5.1, 6.5.3, 6.7) · Cap. 12',
    summary: 'Apoiar a presidência da Primária da estaca no fortalecimento das crianças, dos pais e das líderes da Primária nas alas.',
    purposeInHandbook:
      'A Primária ajuda as crianças a aprender e viver o evangelho de Jesus Cristo, preparando-as para o batismo, a confirmação e o caminho dos convênios (Manual Geral, 12.1). Conforme 6.5.3 e 6.7, um sumo conselheiro é designado para apoiar e se aconselhar com a presidência da Primária da estaca.',
    howToActAsHighCouncilor: [
      'Aconselhar-se regularmente com a presidência da Primária da estaca, servindo de ponte com a presidência da estaca e o conselho da estaca (6.5.3 e 6.7).',
      'Garantir que todas as alas apliquem rigorosamente as diretrizes de proteção de crianças (dois adultos em cada sala, treinamento obrigatório de proteção de crianças e jovens).',
      'Apoiar o programa Crianças e Jovens, a preparação para o batismo (crianças de 7–8 anos) e a transição das crianças de 11 anos para os Quóruns do Sacerdócio Aarônico e Moças.',
      'Ajudar a identificar e encaminhar à presidência da estaca necessidades de treinamento ou chamados para a presidência da Primária da estaca.',
    ],
    leadersToSupport: 'Presidência da Primária da Estaca e, por meio dela, as presidências da Primária das alas.',
    followUpQuestions: [
      'Todos os professores e líderes da Primária concluíram o treinamento obrigatório de Proteção de Crianças e Jovens?',
      'Como a Primária está apoiando os pais na preparação das crianças de 8 anos para o batismo e das de 11 anos para o templo e o sacerdócio?',
      'Quais alas precisam de apoio ou treinamento prático para o Tempo de Cantar e o ensino das classes?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 12 — Primária',
        reference: 'Manual Geral 12.1–12.4',
        url: HANDBOOK_URLS.cap12,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 6 — Apoio às Organizações',
        reference: 'Manual Geral 6.5.3 e 6.7',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
      {
        label: 'Proteção de Crianças e Jovens',
        reference: 'Treinamento Oficial',
        url: HANDBOOK_URLS.protectingChildrenYouth,
        sourceType: 'manual_oficial',
      },
    ],
  },
  {
    id: 'mord_seminario',
    code: 'Seminário',
    matchAliases: ['seminario', 'seminarios', 'seminario e instituto'],
    title: 'Seminário',
    icon: 'menu_book',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 15 · 15.1',
    summary: 'Fortalecer a inscrição, a frequência e o aprendizado centralizado em Cristo dos jovens no programa do Seminário.',
    purposeInHandbook:
      'O Seminário ajuda os jovens de 14 a 18 anos a aprofundar sua conversão a Jesus Cristo e a Seu evangelho restaurado por meio do estudo diário das escrituras (Manual Geral, 15.1). A presidência da estaca supervisiona o programa na estaca e designa um sumo conselheiro para atuar junto ao coordenador e supervisores do Seminário.',
    howToActAsHighCouncilor: [
      'Trabalhar em estreita cooperação com o coordenador dos Seminários e Institutos (S&I), o supervisor da estaca e os bispados para promover matrículas e frequência regular.',
      'Apoiar a recomendação e o acompanhamento de professores chamados pela estaca (15.1.3), assegurando que tenham recursos e apoio espiritual.',
      'Ajudar a organizar e apoiar devocionais, formaturas do Seminário e a divulgação do calendário junto aos pais e líderes de jovens.',
      'Monitorar com amor os jovens que enfrentam dificuldades de horário ou transporte, apresentando alternativas previstas pelo S&I (ex.: estudo no lar ou online quando aplicável).',
    ],
    leadersToSupport: 'Supervisor do Seminário da Estaca, Coordenador de S&I, Professores do Seminário, Bispados e pais.',
    followUpQuestions: [
      'Qual a porcentagem de jovens matriculados e frequentando regularmente o Seminário em cada ala?',
      'Os professores do Seminário estão recebendo apoio, treinamento e reconhecimento adequados?',
      'Como os bispados e os pais estão incentivando os jovens de 13 anos que ingressarão no próximo ano?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 15 — Seminários e Institutos',
        reference: 'Manual Geral 15.1',
        url: HANDBOOK_URLS.cap15,
        sourceType: 'manual_geral',
      },
      {
        label: 'Ensinar à Maneira do Salvador',
        reference: 'Manual Oficial de Ensino',
        url: HANDBOOK_URLS.teachingSaviorsWay,
        sourceType: 'manual_oficial',
      },
    ],
  },
  {
    id: 'mord_escola_dominical',
    code: 'Escola Dominical',
    matchAliases: ['escola dominical', 'ensino do evangelho'],
    title: 'Escola Dominical',
    icon: 'school',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 6 (6.5.1, 6.5.3, 6.7) · Cap. 13',
    summary: 'Fortalecer o ensino e o aprendizado do evangelho no lar e na Igreja por meio da presidência da Escola Dominical da estaca.',
    purposeInHandbook:
      'A Escola Dominical ajuda a cumprir o trabalho de salvação e exaltação fortalecendo o estudo das escrituras centralizado no lar e apoiado pela Igreja (Vem, e Segue-Me) e melhorando a qualidade do ensino em todas as organizações (Manual Geral, 13.1). Um sumo conselheiro é designado pela presidência da estaca para apoiar a presidência da Escola Dominical da estaca (6.5.3, 6.7).',
    howToActAsHighCouncilor: [
      'Aconselhar-se com a presidência da Escola Dominical da estaca sobre o fortalecimento das reuniões de conselho de professores nas alas (13.4).',
      'Incentivar o uso de "Ensinar à Maneira do Salvador" como referência prática para professores e pais.',
      'Apoiar a presidência da Escola Dominical da estaca na orientação às presidências recém-chamadas da Escola Dominical nas alas.',
      'Acompanhar se todas as unidades mantêm classes organizadas de jovens e adultos e reuniões regulares de conselho de professores (inclusive para pais).',
    ],
    leadersToSupport: 'Presidência da Escola Dominical da Estaca e, por meio dela, presidências da Escola Dominical das alas.',
    followUpQuestions: [
      'As reuniões de conselho de professores estão acontecendo trimestralmente nas alas com participação ativa?',
      'Como o estudo do "Vem, e Segue-Me" no lar está sendo fortalecido nas aulas de domingo?',
      'Quais presidências de Escola Dominical nas alas precisam de orientação prática?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 13 — Escola Dominical',
        reference: 'Manual Geral 13.1–13.4',
        url: HANDBOOK_URLS.cap13,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 6 — Organizações da Estaca',
        reference: 'Manual Geral 6.5.3 e 6.7',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
      {
        label: 'Ensinar à Maneira do Salvador',
        reference: 'Manual Oficial',
        url: HANDBOOK_URLS.teachingSaviorsWay,
        sourceType: 'manual_oficial',
      },
    ],
  },
  {
    id: 'mord_thf_familysearch',
    code: 'Centro do FamilySearch',
    matchAliases: [
      'centro do familysearch',
      'familysearch',
      'thf',
      'templo e historia da familia',
      'historia da familia',
      'templo',
    ],
    title: 'Templo e História da Família / Centro do FamilySearch',
    shortAcronym: 'THF',
    icon: 'account_tree',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 25 · 25.3.3 e 25.3.6',
    summary: 'Apoiar o trabalho de unir as famílias pela eternidade, os consultores locais e o funcionamento do Centro do FamilySearch.',
    purposeInHandbook:
      'No Manual Geral (25.3.3), a presidência da estaca designa um ou mais sumos conselheiros para instruir e apoiar as presidências dos quóruns de élderes e os líderes de templo e história da família das alas, além de coordenar os esforços da estaca e supervisionar os Centros do FamilySearch (25.3.6).',
    howToActAsHighCouncilor: [
      'Instruir e apoiar as presidências dos Quóruns de Élderes e os líderes de Templo e História da Família nas alas na elaboração de planos simples e inspirados (25.3.3).',
      'Supervisionar e apoiar o diretor e a equipe do Centro do FamilySearch da estaca, cuidando para que o centro esteja acolhedor, funcional e aberto a membros e visitantes da comunidade (25.3.6).',
      'Promover experiências personalizadas de descoberta familiar e preparação de nomes para o templo — especialmente para jovens, novos conversos e membros que estão retornando.',
      'Apoiar caravanas e visitas regulares ao templo e o acompanhamento de recomendações válidas junto aos bispados e quóruns.',
    ],
    leadersToSupport: 'Presidências dos Quóruns de Élderes, Líderes de Templo e História da Família das Alas e Diretor do Centro do FamilySearch.',
    followUpQuestions: [
      'O Centro do FamilySearch está com horários claros, equipamentos funcionando e equipe preparada para receber membros e visitantes?',
      'As alas estão realizando reuniões breves de coordenação de templo e história da família e oferecendo experiências práticas aos novos membros?',
      'Como podemos ajudar mais jovens e famílias a levar nomes de seus próprios antepassados ao templo?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 25 — Sumos Conselheiros e Centros FamilySearch',
        reference: 'Manual Geral 25.3.3 e 25.3.6',
        url: HANDBOOK_URLS.cap25,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 1 — Unir as Famílias pela Eternidade',
        reference: 'Manual Geral 1.2',
        url: HANDBOOK_URLS.cap1,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_jas',
    code: 'JAS e Instituto',
    matchAliases: ['jas e instituto', 'jovens adultos solteiros', 'jas', 'instituto'],
    title: 'Jovens Adultos Solteiros',
    shortAcronym: 'JAS',
    icon: 'groups_3',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 14 (14.1.1.1) · Cap. 15 (15.2)',
    summary: 'Fortalecer jovens adultos solteiros (18–35 anos) por meio do comitê JAS da estaca, atividades edificantes e participação no Instituto.',
    purposeInHandbook:
      'Conforme o Manual Geral (14.1.1.1), a presidência da estaca designa um sumo conselheiro para apoiar os membros adultos solteiros e os jovens adultos solteiros, supervisionando o comitê JAS da estaca, incentivando a participação no Instituto de Religião (15.2) e promovendo pertencimento e progresso espiritual.',
    howToActAsHighCouncilor: [
      'Trabalhar em parceria com o comitê de Jovens Adultos Solteiros da estaca (composto pelos próprios JAS) para planejar devocionais, projetos de serviço, conferências e atividades sociais edificantes (14.1.1.1 e 14.2).',
      'Incentivar fortemente a inscrição e frequência no Instituto de Religião (15.2), atuando em sintonia com o coordenador de S&I.',
      'Apoiar os bispados e líderes de ala para que nenhum jovem adulto solteiro fique esquecido ao concluir o Ensino Médio ou retornar da missão.',
      'Promover oportunidades de liderança, serviço no templo, autossuficiência e convivência saudável entre JAS de toda a estaca e região.',
    ],
    leadersToSupport: 'Comitê JAS da Estaca, Líderes JAS nas alas, Coordenador do Instituto (S&I) e Bispados.',
    followUpQuestions: [
      'Os jovens adultos solteiros de todas as alas estão representados e ativos no comitê JAS da estaca?',
      'Como está a matrícula e participação dos JAS nas turmas do Instituto de Religião?',
      'Que apoio os jovens recém-saídos da Organização das Moças/Rapazes e missionários retornados precisam para se integrar?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 14 — Membros Solteiros (Liderança da Estaca)',
        reference: 'Manual Geral 14.1.1.1 e 14.2',
        url: HANDBOOK_URLS.cap14,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 15 — Instituto de Religião',
        reference: 'Manual Geral 15.2',
        url: HANDBOOK_URLS.cap15,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_orm',
    code: 'Rapazes e Moças',
    matchAliases: ['rapazes e mocas', 'orm', 'organizacoes dos rapazes e mocas', 'rapazes', 'mocas', 'jovens'],
    title: 'ORM (Rapazes e Moças)',
    shortAcronym: 'ORM',
    icon: 'hiking',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 6 (6.5.1, 6.5.3, 6.7) · Caps. 10 e 11',
    summary: 'Presidência dos Rapazes da estaca, apoio à presidência das Moças da estaca e fortalecimento da juventude pelo programa Crianças e Jovens.',
    purposeInHandbook:
      'Segundo o Manual Geral (6.5.3 e 6.7.2), a presidência da estaca chama um sumo conselheiro para servir como presidente dos Rapazes da estaca (e outros sumos conselheiros podem servir como conselheiros na presidência dos Rapazes), além de designar um sumo conselheiro para apoiar a presidência das Moças da estaca. O propósito é apoiar os bispados — que presidem os jovens na ala — e fortalecer as presidências de quóruns e classes.',
    howToActAsHighCouncilor: [
      'Servir na presidência dos Rapazes da estaca e/ou como consultor junto à presidência das Moças da estaca, coordenando atividades combinadas da estaca, acampamentos, conferências FSY e conferências de jovens (6.7.2).',
      'Fortalecer o princípio de que os próprios jovens (presidências de quóruns do Sacerdócio Aarônico e presidências de classes das Moças) lideram, planejam e ministram sob orientação adulta (caps. 10 e 11).',
      'Garantir 100% de adesão ao treinamento de Proteção de Crianças e Jovens e às normas de segurança em acampamentos e viagens (cap. 20).',
      'Apoiar os bispados na orientação aos consultores dos quóruns do Sacerdócio Aarônico e na promoção do guia "Força dos Jovens".',
    ],
    leadersToSupport: 'Presidência dos Rapazes da Estaca, Presidência das Moças da Estaca, Comitê de Liderança dos Jovens da Estaca e Bispados.',
    followUpQuestions: [
      'Os jovens estão liderando o planejamento das atividades e reuniões de quórum/classe em suas alas?',
      'Todos os líderes adultos de jovens estão com o treinamento de Proteção de Crianças e Jovens em dia?',
      'Como as atividades da estaca (como acampamentos, conferências e caravanas ao templo) estão fortalecendo o testemunho dos jovens?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 6 — Sumo Conselheiro em Rapazes e Moças',
        reference: 'Manual Geral 6.5.3 e 6.7.2',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 10 — Quóruns do Sacerdócio Aarônico',
        reference: 'Manual Geral 10.1–10.7',
        url: HANDBOOK_URLS.cap10,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 11 — Moças',
        reference: 'Manual Geral 11.1–11.6',
        url: HANDBOOK_URLS.cap11,
        sourceType: 'manual_geral',
      },
      {
        label: 'Força dos Jovens',
        reference: 'Guia Oficial para Escolhas',
        url: HANDBOOK_URLS.forTheStrengthOfYouth,
        sourceType: 'manual_oficial',
      },
    ],
  },
  {
    id: 'mord_aprovador_despesas',
    code: 'Aprovador de despesas da estaca',
    matchAliases: ['aprovador de despesas da estaca', 'aprovador de despesas', 'despesas da estaca', 'financas', 'orcamento'],
    title: 'Aprovador de Despesas da Estaca',
    icon: 'receipt_long',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 34 · 34.5 e 34.6',
    summary: 'Zelar pelo caráter sagrado dos fundos da Igreja, assegurando orçamento responsável, comprovantes e dupla aprovação conforme o Manual.',
    purposeInHandbook:
      'Os dízimos e demais fundos da Igreja são sagrados e representam a fé e o sacrifício dos membros (Manual Geral, 34.1). Nenhuma despesa da estaca pode ser assumida ou paga sem autorização prévia da presidência da estaca, e todo pagamento exige aprovação de dois líderes autorizados, incluindo um membro da presidência da estaca (34.5 e 34.6).',
    howToActAsHighCouncilor: [
      'Apoiar a presidência da estaca e o secretário financeiro no acompanhamento do orçamento anual das organizações da estaca, evitando gastos desnecessários ou fora do planejado.',
      'Verificar se toda solicitação de despesa ou reembolso possui autorização prévia, propósito alinhado às normas da Igreja e nota fiscal/recibo original legível.',
      'Reforçar o princípio do companheirismo e da separação de funções financeiras: quem aprova não é o beneficiário e toda transação é conferida por duas pessoas autorizadas (34.5).',
      'Orientar líderes de organizações da estaca sobre o uso prudente dos fundos de orçamento, evitando cobranças indevidas aos membros (20.2.6 e 34.6).',
    ],
    leadersToSupport: 'Presidência da Estaca, Secretário Financeiro da Estaca e Presidências das Organizações da Estaca.',
    followUpQuestions: [
      'As organizações da estaca estão acompanhando seu saldo orçamentário antes de assumir compromissos de compra?',
      'Todos os pedidos de pagamento e reembolso chegam acompanhados de documentação fiscal completa e aprovação prévia?',
      'Há despesas recorrentes ou eventos que podem ser simplificados para melhor mordomia dos fundos sagrados?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 34 — Finanças, Orçamento e Despesas',
        reference: 'Manual Geral 34.5 e 34.6',
        url: HANDBOOK_URLS.cap34,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_patrimonio',
    code: 'Patrimônio',
    matchAliases: ['patrimonio', 'propriedades', 'capelas', 'representante do patrimonio'],
    title: 'Patrimônio',
    icon: 'home_work',
    presidencyGroup: 'primeiro_conselheiro',
    handbookBadge: 'Cap. 35 · 35.2.3, 35.3 e 35.4',
    summary: 'Atuar como representante do patrimônio da estaca, cuidando da conservação, segurança, limpeza e uso adequado das capelas.',
    purposeInHandbook:
      'Conforme o Manual Geral (35.2.3), a presidência da estaca designa um sumo conselheiro para servir como representante do patrimônio da estaca. Ele ajuda a ensinar os líderes locais sobre o cuidado e uso reverente das capelas e coordena inspeções e manutenção com o gerente de propriedades (FM).',
    howToActAsHighCouncilor: [
      'Coordenar com os representantes de patrimônio das alas e bispos agentes o cuidado preventivo, a limpeza participativa pelos membros e a conservação das capelas (35.2.3 e 35.3).',
      'Servir de elo entre a presidência da estaca, os bispos agentes e o grupo de gerenciamento de propriedades (FM) para solicitações de manutenção e projetos.',
      'Orientar sobre normas de segurança, chaves, prevenção de incêndios e uso apropriado das capelas e terrenos (35.4 e 35.5).',
      'Acompanhar inspeções periódicas das edificações para preservar ambientes limpos, seguros e dignos da adoração ao Salvador.',
    ],
    leadersToSupport: 'Bispos Agentes, Representantes do Patrimônio das Alas e Gerente de Propriedades (FM).',
    followUpQuestions: [
      'Os bispos agentes e representantes de patrimônio das capelas têm cronogramas ativos de limpeza e revisão preventiva?',
      'Existem chamados de manutenção abertos junto ao departamento de propriedades (FM) que exigem acompanhamento?',
      'As normas de segurança, acesso de chaves e uso reverente da capela estão claras para todas as unidades?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 35 — Cuidado e Uso das Capelas',
        reference: 'Manual Geral 35.2.3–35.5',
        url: HANDBOOK_URLS.cap35,
        sourceType: 'manual_geral',
      },
    ],
  },

  // =========================================================================
  // 3. LÍDER RESPONSÁVEL: SEGUNDO CONSELHEIRO
  // =========================================================================
  {
    id: 'mord_comunicacao',
    code: 'Comunicação',
    matchAliases: ['comunicacao', 'assuntos publicos', 'conselho de comunicacao'],
    title: 'Comunicação',
    icon: 'campaign',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 6 · 6.2.1.7',
    summary: 'Apoiar o Conselho de Comunicação da estaca no relacionamento comunitário, divulgação responsável e clareza na comunicação.',
    purposeInHandbook:
      'A presidência da estaca dirige os esforços de comunicação da estaca (Manual Geral, 6.2.1.7). Quando designado, o sumo conselheiro apoia o diretor e o conselho de comunicação na construção de relacionamentos de confiança com líderes comunitários, mídia e sociedade, além de fortalecer a comunicação interna.',
    howToActAsHighCouncilor: [
      'Aconselhar-se com o diretor de comunicação da estaca e sua equipe para alinhar o plano anual de comunicação às prioridades da presidência da estaca.',
      'Apoiar iniciativas de relacionamento com líderes comunitários, inter-religiosos, cívicos e de serviço (como Mãos que Ajudam / JustServe), deixando resplandecer a luz do evangelho.',
      'Assegurar que manifestações públicas em nome da estaca e comunicações em situações delicadas ou emergências sigam sempre a aprovação direta do presidente da estaca.',
      'Incentivar o uso responsável, reverente e ético das mídias digitais e avisos oficiais das unidades.',
    ],
    leadersToSupport: 'Diretor de Comunicação da Estaca, Conselho de Comunicação da Estaca e especialistas de comunicação das alas.',
    followUpQuestions: [
      'O Conselho de Comunicação da estaca possui um plano simples para construir amizades com a comunidade e divulgar ações de serviço?',
      'As comunicações oficiais da estaca (conferências, projetos de serviço, avisos) estão chegando de forma clara aos membros?',
      'Os líderes sabem qual protocolo seguir caso a imprensa local procure a Igreja?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 6 — Comunicação na Estaca',
        reference: 'Manual Geral 6.2.1.7',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
      {
        label: 'Rede Global de Comunicação (GCN)',
        reference: 'Recursos Oficiais',
        url: HANDBOOK_URLS.gcnCommunication,
        sourceType: 'manual_oficial',
      },
    ],
  },
  {
    id: 'mord_autossuficiencia',
    code: 'Autossuficiência',
    matchAliases: ['autossuficiencia', 'grupos de autossuficiencia', 'educacao', 'emprego'],
    title: 'Autossuficiência',
    icon: 'trending_up',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 22 · Cap. 29 (29.3.8)',
    summary: 'Promover grupos de autossuficiência espiritual e temporal (emprego, finanças, negócio, educação e resiliência emocional).',
    purposeInHandbook:
      'A autossuficiência é a capacidade, o compromisso e o esforço de prover as necessidades espirituais e materiais de si mesmo e da família (Manual Geral, 22.1). Em 22.9 e 29.3.8, a presidência da estaca e os sumos conselheiros designados apoiam os especialistas de bem-estar e autossuficiência e os quóruns de élderes na formação de grupos e capacitação prática.',
    howToActAsHighCouncilor: [
      'Apoiar o especialista de bem-estar e autossuficiência da estaca na organização de grupos de autossuficiência (Finanças Pessoais, Buscar um Emprego Melhor, Educação para um Emprego Melhor, Iniciar e Melhorar Meu Negócio e Resiliência Emocional).',
      'Participar da Reunião do Comitê de Líderes Adultos da Estaca (29.3.8) e do conselho da estaca para coordenar recursos de emprego, educação (BYU-Pathway, Fundo Perpétuo de Educação) e capacitação.',
      'Orientar presidências de Quóruns de Élderes e bispos a integrar a autossuficiência ao acompanhamento de famílias com necessidades temporais.',
      'Incentivar a participação de membros e também de amigos da Igreja nos grupos como ponte de amizade e serviço.',
    ],
    leadersToSupport: 'Especialista de Bem-Estar e Autossuficiência da Estaca, Facilitadores de Grupos, Presidências de Quóruns de Élderes e Bispados.',
    followUpQuestions: [
      'Quais grupos de autossuficiência estão em andamento ou previstos para abrir na estaca neste semestre?',
      'Os bispos e presidências de quóruns estão indicando membros desempregados ou com desafios financeiros/emocionais para os grupos?',
      'A estaca possui facilitadores treinados e divulgação ativa sobre o BYU-Pathway e recursos de emprego?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 22 — Prover Necessidades Temporais e Autossuficiência',
        reference: 'Manual Geral Cap. 22',
        url: HANDBOOK_URLS.cap22,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 29 — Comitê de Líderes Adultos da Estaca',
        reference: 'Manual Geral 29.3.8',
        url: HANDBOOK_URLS.cap29,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_ministracao',
    code: 'Entrevistas de Ministração',
    matchAliases: ['entrevistas de ministracao', 'ministracao', 'ministradores'],
    title: 'Ministração',
    icon: 'favorite',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 21 · Cap. 8 (8.2.1.2)',
    summary: 'Fortalecer o cuidado cristão individualizado e a realização regular e inspirada das entrevistas trimestrais de ministração.',
    purposeInHandbook:
      'Ministrar é cuidar dos filhos de Deus como o Salvador cuidaria (Manual Geral, 21.1). As presidências de Quóruns de Élderes e de Sociedade de Socorro coordenam as designações e realizam entrevistas trimestrais de ministração (21.3 e 8.2.1.2). O sumo conselheiro apoia e instrui os quóruns de élderes nessa responsabilidade sagrada.',
    howToActAsHighCouncilor: [
      'Instruir e encorajar as presidências dos Quóruns de Élderes a realizarem entrevistas trimestrais de ministração de forma acolhedora, focadas nas necessidades reais das famílias e não em um simples "relatório de visitas" (21.3).',
      'Ajudar os líderes a organizar duplas inspiradas (incluindo jovens do Sacerdócio Aarônico a partir dos 14 anos com irmãos experientes, 21.2.2).',
      'Promover o aconselhamento conjunto entre a presidência do Quórum de Élderes e a presidência da Sociedade de Socorro sobre as necessidades identificadas nas entrevistas.',
      'Acompanhar os indicadores de entrevistas de ministração nas alas com foco em fortalecer os irmãos ministradores em seu chamado.',
    ],
    leadersToSupport: 'Presidências dos Quóruns de Élderes e coordenação com as Presidências das Sociedades de Socorro nas alas.',
    followUpQuestions: [
      'As entrevistas trimestrais de ministração estão ajudando a presidência do quórum a conhecer as reais necessidades espirituais e temporais de cada família?',
      'Os mestres e sacerdotes estão recebendo designações de ministração ao lado de companheiros dedicados?',
      'Que pontos fortes ou desafios de ministração o quórum de élderes precisa levar ao conselho de ala?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 21 — Ministração',
        reference: 'Manual Geral 21.1–21.4',
        url: HANDBOOK_URLS.cap21,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 8 — Ministração no Quórum de Élderes',
        reference: 'Manual Geral 8.2.1.2',
        url: HANDBOOK_URLS.cap8,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_mas',
    code: 'Membros Adultos Solteiros',
    matchAliases: ['membros adultos solteiros', 'mas', 'adultos solteiros'],
    title: 'MAS (Membros Adultos Solteiros)',
    shortAcronym: 'MAS',
    icon: 'group',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 14 · 14.1.1.1',
    summary: 'Assegurar acolhimento, senso de pertencimento, serviço e atividades significativas para Membros Adultos Solteiros (36+ anos).',
    purposeInHandbook:
      'Todos os membros solteiros são parte vital da Igreja de Jesus Cristo. Conforme o Manual Geral (14.1.1.1), a presidência da estaca designa um sumo conselheiro para apoiar os membros adultos solteiros, supervisionando o comitê MAS da estaca e ajudando as alas a integrá-los plenamente na obra de salvação e exaltação.',
    howToActAsHighCouncilor: [
      'Supervisionar e apoiar o comitê de Membros Adultos Solteiros da estaca (formado por irmãos e irmãs MAS), ajudando-os a planejar reuniões espirituais, serviço, templo e convívio edificante (14.1.1.1 e 14.3).',
      'Garantir que as alas incluam ativamente os adultos solteiros em chamados, conselhos, ministração e atividades sem que se sintam à margem.',
      'Acompanhar com sensibilidade a transição de irmãos que completam 36 anos ou que passaram por divórcio ou viuvez, promovendo acolhimento fraterno.',
      'Coordenar atividades multiestacas quando apropriado, em harmonia com a presidência da estaca e o comitê de atividades.',
    ],
    leadersToSupport: 'Comitê MAS da Estaca, Líderes MAS nas alas, Presidências de Quóruns de Élderes e Sociedades de Socorro.',
    followUpQuestions: [
      'Os membros adultos solteiros de cada ala conhecem e participam das atividades e oportunidades de serviço da estaca?',
      'O comitê MAS da estaca está completo e se reunindo regularmente para ouvir as necessidades do grupo?',
      'Como as alas estão integrando adultos solteiros em chamados relevantes e na ministração?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 14 — Membros Solteiros (Estaca e MAS)',
        reference: 'Manual Geral 14.1.1.1 e 14.3',
        url: HANDBOOK_URLS.cap14,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_bem_estar',
    code: 'Bem-Estar',
    matchAliases: ['bem-estar', 'bem estar', 'necessidades temporais', 'jejum', 'emergencias'],
    title: 'Bem-Estar',
    icon: 'volunteer_activism',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 22 · Cap. 29 (29.3.8)',
    summary: 'Apoiar o cuidado aos necessitados, a lei do jejum, o preparo para emergências e a coordenação de bem-estar da estaca.',
    purposeInHandbook:
      'Cuidar dos necessitados é uma das quatro responsabilidades divinamente atribuídas (1.2). O Manual Geral (cap. 22 e 29.3.8) ensina que o bispo tem o mandato divino de buscar e cuidar dos pobres na ala, apoiado pelas presidências do Quórum de Élderes e da Sociedade de Socorro. Na estaca, a presidência e os sumos conselheiros designados apoiam os recursos de bem-estar, serviço humanitário e preparação para emergências.',
    howToActAsHighCouncilor: [
      'Participar da coordenação de bem-estar e autossuficiência na estaca (22.9 e 29.3.8), apoiando bispados e quóruns de élderes no uso dos recursos do armazém do Senhor.',
      'Apoiar o plano de preparação e resposta a emergências da estaca, mantendo contatos e protocolos atualizados para momentos de crise.',
      'Incentivar o ensino fiel da lei do jejum e das ofertas de jejum generosas para abençoar os necessitados.',
      'Ajudar a identificar talentos, recursos comunitários e projetos de serviço (como doações de sangue, ações solidárias e apoio emocional) disponíveis para as alas.',
    ],
    leadersToSupport: 'Conselho de Bispos, Especialista de Bem-Estar e Autossuficiência da Estaca, Presidências de Quóruns de Élderes e Sociedades de Socorro.',
    followUpQuestions: [
      'As presidências de Quóruns de Élderes e Sociedades de Socorro estão auxiliando os bispos na avaliação das necessidades temporais de curto e longo prazo?',
      'O plano de preparação para emergências da estaca e das alas está revisado e acessível?',
      'Os membros compreendem e vivem com alegria a lei do jejum e o princípio de cuidar uns dos outros?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 22 — Cuidar das Necessidades Temporais',
        reference: 'Manual Geral Cap. 22',
        url: HANDBOOK_URLS.cap22,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 29 — Comitê de Líderes Adultos da Estaca',
        reference: 'Manual Geral 29.3.8',
        url: HANDBOOK_URLS.cap29,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_auditoria',
    code: 'Auditoria (ECA)',
    matchAliases: ['auditoria (eca)', 'auditoria', 'eca', 'auditor', 'auditor da estaca'],
    isAuditorStewardship: true,
    title: 'Auditoria (ECA)',
    shortAcronym: 'ECA',
    icon: 'fact_check',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 34 · 34.7.1 e 34.7.2',
    summary: 'Proteger os fundos sagrados da Igreja por meio de auditorias semestrais fiéis, orientações financeiras e acompanhamento de exceções.',
    purposeInHandbook:
      'Segundo o Manual Geral (34.7.1 e 34.7.2), o comitê de auditoria da estaca é presidido por um conselheiro na presidência da estaca e inclui dois membros versados em assuntos financeiros. A estaca chama auditores (frequentemente sumos conselheiros ou irmãos qualificados) para auditar semestralmente os registros financeiros da estaca e de todas as alas/ramos, assegurando conformidade e protegendo os líderes e os fundos sagrados.',
    howToActAsHighCouncilor: [
      'Realizar as auditorias semestrais com zelo, discrição e espírito de apoio — ajudando bispos e secretários a corrigir procedimentos e proteger os fundos sagrados (34.7.2).',
      'Verificar com rigor o cumprimento das políticas financeiras: dupla assinatura/aprovação, depósito ágil dos dízimos e ofertas, documentação fiscal de despesas e conferência de extratos.',
      'Acompanhar junto ao comitê de auditoria da estaca a resolução tempestiva de quaisquer exceções apontadas nas auditorias anteriores.',
      'Manter absoluta confidencialidade sobre informações financeiras e doações individuais de membros.',
    ],
    leadersToSupport: 'Comitê de Auditoria da Estaca, Auditores da Estaca, Bispados e Secretários Financeiros das Unidades.',
    followUpQuestions: [
      'Todas as unidades concluíram a auditoria semestral dentro do prazo estipulado pela Área?',
      'As exceções de auditoria anteriores foram devidamente corrigidas e os secretários receberam treinamento prático?',
      'Os bispados e secretários financeiros estão aplicando rigorosamente o princípio do companheirismo em toda contagem e pagamento?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 34 — Auditorias e Auditores da Estaca',
        reference: 'Manual Geral 34.7.1 e 34.7.2',
        url: HANDBOOK_URLS.cap34,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'mord_musica_atividades',
    code: 'Música e Atividades',
    matchAliases: ['musica e atividades', 'musica', 'atividades', 'comite de atividades'],
    title: 'Música e Atividades',
    icon: 'music_note',
    presidencyGroup: 'segundo_conselheiro',
    handbookBadge: 'Cap. 19 · Cap. 20 (20.3.2.2)',
    summary: 'Coordenar a música sagrada na estaca e supervisionar o comitê de atividades da estaca com foco em união, reverência e segurança.',
    purposeInHandbook:
      'A música sagrada convida o Espírito e fortalece a adoração (Manual Geral, cap. 19). As atividades da estaca promovem união, serviço e alegria centrada no evangelho sem sobrecarregar as famílias nem as alas (cap. 20). Em 20.3.2.2, a presidência da estaca designa um sumo conselheiro para supervisionar o comitê de atividades da estaca.',
    howToActAsHighCouncilor: [
      'Supervisionar o comitê de atividades da estaca (20.3.2.2), cuidando para que as atividades da estaca sejam equilibradas, de baixo custo, inclusivas e planejadas com antecedência no calendário anual.',
      'Apoiar o coordenador de música da estaca na preparação de coros para conferências da estaca, treinamentos musicais e apoio às alas com carência de pianistas ou regentes (19.6).',
      'Garantir o cumprimento das normas de segurança, orçamento, arrecadação e uso das instalações previstas no capítulo 20 (20.2 e 20.7).',
      'Ajudar a garantir que as atividades da estaca complementem — e nunca substituam nem sobrecarreguem — as atividades das alas e o tempo em família.',
    ],
    leadersToSupport: 'Encarregado e Comitê de Atividades da Estaca, Coordenador de Música da Estaca e líderes de música das alas.',
    followUpQuestions: [
      'O calendário de atividades da estaca respeita o equilíbrio entre estaca, alas e tempo das famílias no lar?',
      'Os preparativos musicais para a próxima conferência da estaca e o apoio musical às alas estão bem encaminhados?',
      'As atividades planejadas cumprem integralmente as normas de orçamento e segurança do capítulo 20?',
    ],
    handbookLinks: [
      {
        label: 'Cap. 20 — Atividades e Encarregado da Estaca',
        reference: 'Manual Geral 20.3.2.2',
        url: HANDBOOK_URLS.cap20,
        sourceType: 'manual_geral',
      },
      {
        label: 'Cap. 19 — Música na Igreja',
        reference: 'Manual Geral Cap. 19',
        url: HANDBOOK_URLS.cap19,
        sourceType: 'manual_geral',
      },
    ],
  },
];

/**
 * Guia estruturado na ORDEM OFICIAL do Manual Geral da Igreja,
 * incluindo trechos essenciais das seções 1, 4 e 6 que transcendem mordomias individuais,
 * além de todo o mapa de consulta para os membros do Sumo Conselho.
 */
export const GENERAL_HANDBOOK_ORDER_SECTIONS: GeneralHandbookOrderSection[] = [
  {
    id: 'gh_cap_1',
    orderNumber: 1,
    chapterLabel: 'Capítulo 1',
    title: 'O Plano de Deus e Seu Papel na Obra de Salvação e Exaltação',
    subtitle: 'Seções 1.1 – 1.4 · Fundamento doutrinário de toda designação do Sumo Conselho',
    icon: 'auto_awesome',
    isCoreFoundation: true,
    keyPoints: [
      {
        heading: 'As quatro responsabilidades divinamente atribuídas',
        reference: '1.2',
        summary:
          'Toda ação na estaca converge para ajudar os filhos de Deus a: (1) viver o evangelho de Jesus Cristo, (2) cuidar dos necessitados, (3) convidar todos a receber o evangelho e (4) unir as famílias pela eternidade.',
      },
      {
        heading: 'Centralizado no lar e apoiado pela Igreja',
        reference: '1.3',
        summary:
          'A Igreja existe para apoiar indivíduos e famílias em sua conversão diária — jamais para substituir o papel sagrado dos pais e do lar.',
      },
      {
        heading: 'Foco em pessoas, convênios e ordenanças',
        reference: '1.4',
        summary:
          'Programas, relatórios e reuniões são apenas meios; o objetivo final é aproximar cada pessoa de Jesus Cristo por meio de ordenanças e convênios.',
      },
    ],
    handbookLinks: [
      {
        label: 'Ler Capítulo 1 no Manual Geral',
        reference: 'Cap. 1 (1.1–1.4)',
        url: HANDBOOK_URLS.cap1,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'gh_cap_4',
    orderNumber: 4,
    chapterLabel: 'Capítulo 4',
    title: 'Liderança e Conselhos na Igreja de Jesus Cristo',
    subtitle: 'Seções 4.1 – 4.4 · Como liderar à maneira do Salvador e aconselhar-se em união',
    icon: 'diversity_3',
    isCoreFoundation: true,
    keyPoints: [
      {
        heading: 'Princípios de liderança cristã',
        reference: '4.2',
        summary:
          'Preparar-se espiritualmente, ministrar um a um, ensinar o evangelho pelo Espírito, delegar com confiança e prestar contas com amor e mansidão.',
      },
      {
        heading: 'Trabalhar em conselhos para receber revelação',
        reference: '4.4',
        summary:
          'Os conselhos não são reuniões apenas informativas: todos os participantes — homens e mulheres — compartilham impressões espirituais com abertura para buscar juntos a vontade do Senhor.',
      },
      {
        heading: 'Simplificar e acompanhar compromissos',
        reference: '4.4.3 – 4.4.4',
        summary:
          'Concentrar as pautas em pessoas e necessidades prioritárias, registrando designações claras e acompanhando os resultados com amor nas reuniões seguintes.',
      },
    ],
    handbookLinks: [
      {
        label: 'Ler Capítulo 4 no Manual Geral',
        reference: 'Cap. 4 (4.1–4.4)',
        url: HANDBOOK_URLS.cap4,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'gh_cap_6',
    orderNumber: 6,
    chapterLabel: 'Capítulo 6',
    title: 'Liderança da Estaca e Função Geral do Sumo Conselho',
    subtitle: 'Seções 6.2, 6.5, 6.5.1, 6.5.2, 6.5.3 e 6.7 · Chamado, chaves e atuação do Sumo Conselheiro',
    icon: 'shield_person',
    isCoreFoundation: true,
    keyPoints: [
      {
        heading: 'Chaves da Presidência da Estaca e natureza do Sumo Conselho',
        reference: '6.2 e 6.5',
        summary:
          'O presidente da estaca detém as chaves do sacerdócio na estaca. Os 12 sumos conselheiros não detêm chaves próprias e não se reúnem como conselho sem que um membro da presidência da estaca presida.',
      },
      {
        heading: 'Representar a Presidência da Estaca nas alas e quóruns de élderes',
        reference: '6.5.1',
        summary:
          'Cada sumo conselheiro é designado a uma ala e/ou quórum de élderes para apoiar bispados, orientar presidências recém-chamadas de quóruns de élderes (caps. 1–4 e 8), discursar e apresentar chamados quando designado.',
      },
      {
        heading: 'Servir no Conselho da Estaca, comitês e conselhos de condição de membro',
        reference: '6.5.2',
        summary:
          'Todos os sumos conselheiros integram o conselho da estaca, apoiam comitês específicos e podem ser convidados a servir em conselhos de condição de membro conforme o cap. 32.',
      },
      {
        heading: 'Apoiar organizações da estaca e comunicação',
        reference: '6.2.1.7, 6.5.3 e 6.7',
        summary:
          'Sumos conselheiros são designados para servir na presidência dos Rapazes e apoiar Primária, Moças, Escola Dominical, Comunicação e demais áreas da estaca.',
      },
    ],
    relatedStewardships: ['Sociedade de Socorro', 'Primária', 'Escola Dominical', 'ORM', 'Comunicação'],
    handbookLinks: [
      {
        label: 'Ler Capítulo 6 — Sumo Conselho',
        reference: 'Cap. 6 (6.2, 6.5–6.7)',
        url: HANDBOOK_URLS.cap6,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'gh_cap_8',
    orderNumber: 8,
    chapterLabel: 'Capítulo 8',
    title: 'Quórum de Élderes',
    subtitle: 'Seções 8.1 – 8.3 · Orientação direta do Sumo Conselheiro às presidências de quóruns',
    icon: 'groups',
    keyPoints: [
      {
        heading: 'Orientação a presidências recém-chamadas',
        reference: '8.3 e 6.5.1',
        summary:
          'O sumo conselheiro designado ajuda a presidência do Quórum de Élderes a compreender seu papel nas quatro áreas da obra de salvação e exaltação.',
      },
      {
        heading: 'Ministração, reuniões e aconselhamento com a Sociedade de Socorro',
        reference: '8.2.1 – 8.2.4',
        summary:
          'Apoiar o quórum nas entrevistas trimestrais de ministração, reuniões dominicais edificantes, cuidado aos necessitados e atenção a élderes em perspectiva.',
      },
    ],
    relatedStewardships: ['Ministração', 'Reativação', 'Obra Missionária', 'THF'],
    handbookLinks: [
      {
        label: 'Ler Capítulo 8 — Quórum de Élderes',
        reference: 'Cap. 8',
        url: HANDBOOK_URLS.cap8,
        sourceType: 'manual_geral',
      },
    ],
  },
  {
    id: 'gh_caps_9_13',
    orderNumber: 9,
    chapterLabel: 'Capítulos 9 a 13',
    title: 'Organizações: Sociedade de Socorro, Rapazes, Moças, Primária e Escola Dominical',
    subtitle: 'Caps. 9, 10, 11, 12 e 13 · Propósito e coordenação das organizações nas alas e na estaca',
    icon: 'hub',
    keyPoints: [
      {
        heading: 'Sociedade de Socorro (Cap. 9)',
        reference: 'Cap. 9',
        summary: 'Aumentar a fé em Cristo, fortalecer famílias e lares, e unir-se para aliviar o sofrimento e cuidar dos necessitados.',
      },
      {
        heading: 'Quóruns do Sacerdócio Aarônico e Moças (Caps. 10 e 11)',
        reference: 'Caps. 10 e 11',
        summary: 'Desenvolver jovens discípulos por meio do programa Crianças e Jovens, com presidências juvenis ativas sob a direção do bispado.',
      },
      {
        heading: 'Primária e Escola Dominical (Caps. 12 e 13)',
        reference: 'Caps. 12 e 13',
        summary: 'Preparar crianças para os convênios (com proteção rigorosa) e fortalecer o ensino centralizado no lar e nas reuniões de conselho de professores.',
      },
    ],
    relatedStewardships: ['Sociedade de Socorro', 'ORM', 'Primária', 'Escola Dominical'],
    handbookLinks: [
      { label: 'Cap. 9 — Soc. Socorro', reference: 'Cap. 9', url: HANDBOOK_URLS.cap9, sourceType: 'manual_geral' },
      { label: 'Cap. 10 — Rapazes', reference: 'Cap. 10', url: HANDBOOK_URLS.cap10, sourceType: 'manual_geral' },
      { label: 'Cap. 11 — Moças', reference: 'Cap. 11', url: HANDBOOK_URLS.cap11, sourceType: 'manual_geral' },
      { label: 'Cap. 12 — Primária', reference: 'Cap. 12', url: HANDBOOK_URLS.cap12, sourceType: 'manual_geral' },
      { label: 'Cap. 13 — Escola Dominical', reference: 'Cap. 13', url: HANDBOOK_URLS.cap13, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_14_15',
    orderNumber: 14,
    chapterLabel: 'Capítulos 14 e 15',
    title: 'Membros Solteiros (MAS e JAS) e Seminários e Institutos',
    subtitle: 'Seções 14.1.1.1, 15.1 e 15.2 · Pertencimento, educação religiosa e liderança jovem/adulta',
    icon: 'school',
    keyPoints: [
      {
        heading: 'Liderança da estaca para Membros Solteiros',
        reference: '14.1.1.1',
        summary: 'Sumos conselheiros designados apoiam os comitês de JAS e MAS, garantindo inclusão plena nas alas e atividades edificantes na estaca.',
      },
      {
        heading: 'Seminário (14–18 anos) e Instituto (18–35 anos)',
        reference: '15.1 e 15.2',
        summary: 'Apoiar o estudo diário das escrituras, matrículas, frequência e suporte aos professores e coordenadores de S&I.',
      },
    ],
    relatedStewardships: ['MAS', 'Jovens Adultos Solteiros', 'Seminário'],
    handbookLinks: [
      { label: 'Cap. 14 — Membros Solteiros', reference: '14.1.1.1', url: HANDBOOK_URLS.cap14, sourceType: 'manual_geral' },
      { label: 'Cap. 15 — Seminários e Institutos', reference: '15.1 e 15.2', url: HANDBOOK_URLS.cap15, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_cap_18_ordenancas',
    orderNumber: 18,
    chapterLabel: 'Capítulos 18 e 30',
    title: 'Ordenanças',
    subtitle: 'Seções 18.6, 18.10, 18.11, 18.15, 18.16, 30.3 e 30.6 · Atalho prático de consulta rápida',
    icon: 'menu_book',
    renderKeyPointsAsDropdown: true,
    keyPoints: [
      {
        heading: 'Dar nome e bênção a crianças',
        reference: '18.6 e 18.6.2',
        summary: [
          'Como realizar (sob direção do bispado): portadores dignos do Sacerdócio de Melquisedeque reúnem-se em círculo e colocam as mãos sob o bebê (ou levemente sobre a cabeça de uma criança mais velha).',
          '',
          'Aquele que atua como porta-voz:',
          '1. Dirige-se ao Pai Celestial como em uma oração.',
          '2. Declara que a bênção está sendo realizada pela autoridade do Sacerdócio de Melquisedeque.',
          '3. Dá um nome à criança.',
          '4. Chama a criança pelo nome.',
          '5. Profere uma bênção conforme guiado pelo Espírito.',
          '6. Encerra em nome de Jesus Cristo.',
          '',
          'Observação: normalmente realizada na reunião de jejum e testemunhos da ala onde os pais residem; o bispo incentiva o pai (se digno e portador do Sacerdócio de Melquisedeque) a realizar a ordenança.',
        ].join('\n'),
      },
      {
        heading: 'Conferir o sacerdócio e ordenar a um ofício',
        reference: '18.10 e 18.10.5',
        summary: [
          'Como realizar (com autorização de quem detém as chaves — presidente da estaca para Melquisedeque; bispo para Aarônico): um ou mais portadores autorizados colocam as mãos levemente sobre a cabeça da pessoa.',
          '',
          'Aquele que atua como porta-voz:',
          '1. Chama a pessoa pelo nome completo.',
          '2. Declara a autoridade que ele detém para realizar a ordenança (Sacerdócio Aarônico ou Sacerdócio de Melquisedeque).',
          '3. Confere o Sacerdócio Aarônico ou o Sacerdócio de Melquisedeque, a menos que já tenha sido conferido anteriormente.',
          '4. Ordena a pessoa a um ofício do Sacerdócio Aarônico ou de Melquisedeque e lhe concede os direitos, os poderes e a autoridade desse ofício.',
          '5. Profere uma bênção conforme guiado pelo Espírito.',
          '6. Encerra em nome de Jesus Cristo.',
          '',
          'Observação: quando a pessoa já possui aquele sacerdócio e recebe um novo ofício nele, não se confere novamente o sacerdócio — apenas se realiza a ordenação ao novo ofício.',
        ].join('\n'),
      },
      {
        heading: 'Designação de membros para servir em chamados',
        reference: '18.11 e 18.11.2',
        summary: [
          'Como realizar (após o apoio e sob a direção do líder com as chaves): um ou mais portadores do Sacerdócio de Melquisedeque autorizados colocam as mãos levemente sobre a cabeça da pessoa.',
          '',
          'Aquele que atua como porta-voz:',
          '1. Chama a pessoa pelo nome completo.',
          '2. Declara que está agindo pela autoridade do Sacerdócio de Melquisedeque.',
          '3. Designa a pessoa para o chamado na estaca, ala, quórum ou classe.',
          '4. Confere as chaves, caso a pessoa deva recebê-las.',
          '5. Profere palavras de bênção conforme guiado pelo Espírito.',
          '6. Encerra em nome de Jesus Cristo.',
          '',
          'Observação: cada membro deve ser designado individualmente (nunca em grupo).',
        ].join('\n'),
      },
      {
        heading: 'Dedicação do lar',
        reference: '18.15 e 18.15.2',
        summary: [
          'Quem realiza: um portador do Sacerdócio de Melquisedeque (não requer autorização prévia de líderes da Igreja; o lar não precisa ser próprio nem estar quitado).',
          '',
          'Aquele que atua como porta-voz:',
          '1. Dirige-se ao Pai Celestial como em uma oração.',
          '2. Declara que está agindo pela autoridade do Sacerdócio de Melquisedeque.',
          '3. Dedica o lar como um local sagrado onde o Santo Espírito possa habitar.',
          '4. Profere outras palavras conforme guiado pelo Espírito (refúgio, proteção, adoração e fortalecimento familiar).',
          '5. Encerra em nome de Jesus Cristo.',
        ].join('\n'),
      },
      {
        heading: 'Dedicação de sepulturas',
        reference: '18.16 e 18.16.2',
        summary: [
          'Quem realiza: um portador do Sacerdócio de Melquisedeque, com autorização do líder do sacerdócio que preside o funeral. (Se a família preferir, pode ser feita uma oração simples junto à sepultura por alguém escolhido pela família, em vez da oração dedicatória.)',
          '',
          'Aquele que atua como porta-voz:',
          '1. Dirige-se ao Pai Celestial como em uma oração.',
          '2. Declara que está agindo pela autoridade do Sacerdócio de Melquisedeque.',
          '3. Dedica e consagra a sepultura como um lugar de repouso para o corpo do falecido.',
          '4. Quando apropriado, ora para que o local seja santificado e protegido até a Ressurreição.',
          '5. Profere palavras de consolo à família e outras expressões conforme guiado pelo Espírito.',
          '6. Encerra em nome de Jesus Cristo.',
        ].join('\n'),
      },
      {
        heading: 'Desobrigar os membros de chamados na Igreja',
        reference: '30.6',
        summary: [
          'Antes do anúncio público, o líder reúne-se pessoalmente com o membro para informá-lo da desobrigação e expressar gratidão pelo serviço prestado.',
          '',
          'Ao anunciar no mesmo ambiente em que a pessoa foi apoiada, utilize:',
          '“[Nome] está sendo desobrigado(a) como [cargo]. Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.”',
          '',
          'Observação: na desobrigação, o líder não pergunta se há oposição.',
        ].join('\n'),
      },
      {
        heading: 'Apoiar os membros em seus chamados na Igreja',
        reference: '30.3',
        summary: [
          'Quando aplicável, anuncie primeiro a desobrigação do cargo anterior e peça que a pessoa chamada se levante. Utilize exatamente:',
          '“[Nome] foi chamado(a) para servir como [cargo]. Os que forem a favor, manifestem-se levantando a mão. [Pequena pausa.] Os que se opuserem, se houver, manifestem-se. [Pequena pausa.]”',
          '',
          'A pessoa que está sendo apresentada deve participar do apoio. Se mais de uma pessoa estiver sendo apresentada, elas podem ser apoiadas em grupo.',
        ].join('\n'),
      },
    ],
    handbookLinks: [
      { label: 'Cap. 18 — Ordenanças e Bênçãos do Sacerdócio', reference: 'Cap. 18', url: HANDBOOK_URLS.cap18, sourceType: 'manual_geral' },
      { label: 'Cap. 30 — Chamados na Igreja', reference: '30.3 e 30.6', url: HANDBOOK_URLS.cap30, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_19_20',
    orderNumber: 19,
    chapterLabel: 'Capítulos 19 e 20',
    title: 'Música e Atividades na Igreja',
    subtitle: 'Cap. 19 e Seção 20.3.2.2 · Adoração reverente, união comunitária e segurança em eventos',
    icon: 'music_note',
    keyPoints: [
      {
        heading: 'Música sagrada nas reuniões e conferências',
        reference: '19.1 – 19.6',
        summary: 'Utilizar hinos e músicas apropriadas para convidar o Espírito, apoiando coros, regentes e pianistas das unidades.',
      },
      {
        heading: 'Encarregado do comitê de atividades da estaca',
        reference: '20.3.2.2',
        summary: 'O sumo conselheiro supervisiona o comitê de atividades da estaca, prezando por propósito espiritual/social, segurança, orçamento adequado e simplicidade.',
      },
    ],
    relatedStewardships: ['Música e Atividades'],
    handbookLinks: [
      { label: 'Cap. 19 — Música', reference: 'Cap. 19', url: HANDBOOK_URLS.cap19, sourceType: 'manual_geral' },
      { label: 'Cap. 20 — Atividades', reference: '20.3.2.2', url: HANDBOOK_URLS.cap20, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_21_22',
    orderNumber: 21,
    chapterLabel: 'Capítulos 21 e 22',
    title: 'Ministração, Bem-Estar e Autossuficiência',
    subtitle: 'Cap. 21 e Cap. 22 · Cuidar dos filhos de Deus espiritual e temporalmente',
    icon: 'volunteer_activism',
    keyPoints: [
      {
        heading: 'Ministração à maneira do Salvador',
        reference: '21.1 – 21.4',
        summary: 'Cuidado inspirado, flexível e contínuo, fortalecido pelas entrevistas trimestrais conduzidas com amor e discrição.',
      },
      {
        heading: 'Prover necessidades temporais e desenvolver autossuficiência',
        reference: 'Cap. 22',
        summary: 'Apoiar o cuidado aos necessitados, grupos de autossuficiência, preparação para emergências e coordenação com o conselho de bispos.',
      },
    ],
    relatedStewardships: ['Ministração', 'Bem-Estar', 'Autossuficiência'],
    handbookLinks: [
      { label: 'Cap. 21 — Ministração', reference: 'Cap. 21', url: HANDBOOK_URLS.cap21, sourceType: 'manual_geral' },
      { label: 'Cap. 22 — Bem-Estar e Autossuficiência', reference: 'Cap. 22', url: HANDBOOK_URLS.cap22, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_23_25',
    orderNumber: 23,
    chapterLabel: 'Capítulos 23, 24 e 25',
    title: 'Obra Missionária, Serviço Missionário e Templo e História da Família',
    subtitle: 'Seções 23.5.3, Cap. 24, 25.3.3 e 25.3.6 · Coligação de Israel nos dois lados do véu',
    icon: 'public',
    keyPoints: [
      {
        heading: 'Compartilhar o evangelho e fortalecer membros novos e que estão retornando',
        reference: '23.5.3',
        summary: 'Apoiar quóruns de élderes e líderes de missão das alas no princípio de amar, compartilhar e convidar, além do cuidado dedicado na retenção e reativação.',
      },
      {
        heading: 'Preparação e recomendações para o serviço missionário',
        reference: 'Cap. 24',
        summary: 'Incentivar a preparação digna de jovens e casais para missões de ensino, de serviço e seniores.',
      },
      {
        heading: 'Templo, História da Família e Centros do FamilySearch',
        reference: '25.3.3 e 25.3.6',
        summary: 'Apoiar líderes locais de THF e supervisionar o Centro do FamilySearch para que membros e visitantes encontrem seus antepassados e façam convênios no templo.',
      },
    ],
    relatedStewardships: ['Obra Missionária', 'Mais Missionários', 'Retenção', 'Reativação', 'THF'],
    handbookLinks: [
      { label: 'Cap. 23 — Obra Missionária', reference: '23.5.3', url: HANDBOOK_URLS.cap23, sourceType: 'manual_geral' },
      { label: 'Cap. 24 — Serviço Missionário', reference: 'Cap. 24', url: HANDBOOK_URLS.cap24, sourceType: 'manual_geral' },
      { label: 'Cap. 25 — Templo e FamilySearch', reference: '25.3.3 e 25.3.6', url: HANDBOOK_URLS.cap25, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_29_33',
    orderNumber: 29,
    chapterLabel: 'Capítulos 29, 30, 32 e 33',
    title: 'Reuniões da Estaca, Chamados, Conselhos de Condição de Membro e Registros',
    subtitle: 'Seção 29.3.8, Cap. 30, Cap. 32 e Cap. 33 · Atuação institucional do Sumo Conselheiro',
    icon: 'gavel',
    keyPoints: [
      {
        heading: 'Reuniões da estaca e Comitê de Líderes Adultos',
        reference: '29.3 e 29.3.8',
        summary: 'Propósito e participação nas reuniões do sumo conselho, conselho da estaca e comitê de líderes adultos (alinhando bem-estar, autossuficiência e obra de salvação).',
      },
      {
        heading: 'Estender chamados, apoiar e designar por imposição de mãos',
        reference: 'Cap. 30',
        summary: 'Quando delegado pela presidência da estaca, o sumo conselheiro apresenta nomes para apoio e estende ou designa chamados conforme tabela do cap. 30.',
      },
      {
        heading: 'Conselhos de Condição de Membro e Registros',
        reference: 'Caps. 32 e 33',
        summary: 'Quando convocados em conselhos de condição de membro, os sumos conselheiros agem com amor cristão, oração e sigilo absoluto (32.9.2), zelando pela precisão dos registros (cap. 33).',
      },
    ],
    relatedStewardships: ['Autossuficiência', 'Bem-Estar'],
    handbookLinks: [
      { label: 'Cap. 29 — Reuniões (29.3.8)', reference: '29.3.8', url: HANDBOOK_URLS.cap29, sourceType: 'manual_geral' },
      { label: 'Cap. 30 — Chamados', reference: 'Cap. 30', url: HANDBOOK_URLS.cap30, sourceType: 'manual_geral' },
      { label: 'Cap. 32 — Conselhos de Membro', reference: 'Cap. 32', url: HANDBOOK_URLS.cap32, sourceType: 'manual_geral' },
      { label: 'Cap. 33 — Registros', reference: 'Cap. 33', url: HANDBOOK_URLS.cap33, sourceType: 'manual_geral' },
    ],
  },
  {
    id: 'gh_caps_34_35',
    orderNumber: 34,
    chapterLabel: 'Capítulos 34 e 35',
    title: 'Finanças, Auditorias e Cuidado com as Capelas (Patrimônio)',
    subtitle: 'Seções 34.5–34.7.2 e 35.2.3 · Mordomia dos recursos materiais e sagrados da Igreja',
    icon: 'account_balance',
    keyPoints: [
      {
        heading: 'Orçamento, despesas e princípio do companheirismo',
        reference: '34.5 – 34.6',
        summary: 'Proteger fundos sagrados com autorização prévia do líder presidente, dupla aprovação e notas fiscais íntegras.',
      },
      {
        heading: 'Auditores da estaca',
        reference: '34.7.2',
        summary: 'Realizar auditorias semestrais cuidadosas para resguardar as finanças e apoiar os líderes locais na correção de exceções.',
      },
      {
        heading: 'Representante do patrimônio da estaca',
        reference: '35.2.3',
        summary: 'Zelar pela conservação, limpeza, segurança e uso reverente das capelas em parceria com bispos agentes e FM.',
      },
    ],
    relatedStewardships: ['Aprovador de despesas da estaca', 'Auditoria (ECA)', 'Patrimônio'],
    handbookLinks: [
      { label: 'Cap. 34 — Finanças e Auditorias', reference: '34.5–34.7.2', url: HANDBOOK_URLS.cap34, sourceType: 'manual_geral' },
      { label: 'Cap. 35 — Cuidado das Capelas', reference: '35.2.3', url: HANDBOOK_URLS.cap35, sourceType: 'manual_geral' },
    ],
  },
];

export const OFFICIAL_CHURCH_MANUALS_RESOURCES: OfficialChurchManualResource[] = [
  {
    id: 'res_hub',
    title: 'Manuais e Chamados (Portal Oficial)',
    description: 'Biblioteca completa com o Manual Geral e manuais aprovados para todos os chamados da Igreja.',
    icon: 'library_books',
    url: HANDBOOK_URLS.handbooksHub,
  },
  {
    id: 'res_teaching',
    title: 'Ensinar à Maneira do Salvador',
    description: 'Guia oficial para fortalecer o ensino centralizado em Cristo nos lares, conselhos e classes.',
    icon: 'cast_for_education',
    url: HANDBOOK_URLS.teachingSaviorsWay,
  },
  {
    id: 'res_youth',
    title: 'Força dos Jovens: Guia para Fazer Escolhas',
    description: 'Referência doutrinária para apoiar pais, bispados e líderes de Rapazes e Moças (ORM).',
    icon: 'explore',
    url: HANDBOOK_URLS.forTheStrengthOfYouth,
  },
  {
    id: 'res_protection',
    title: 'Proteção de Crianças e Jovens',
    description: 'Treinamento obrigatório para todos os líderes e professores que servem com crianças e jovens.',
    icon: 'verified_user',
    url: HANDBOOK_URLS.protectingChildrenYouth,
  },
];

function normalizeText(value?: string): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanPhoneNumber(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

function buildWhatsappUrl(phone?: string): string | null {
  const clean = cleanPhoneNumber(phone);
  return clean ? `https://wa.me/${clean}` : null;
}

/**
 * Resolve os nomes reais dos 3 líderes da Presidência da Estaca
 * (Presidente, 1º Conselheiro e 2º Conselheiro) usando Liderança da Estaca + Contas.
 */
export function resolvePresidencySupervisors(
  stakeId: string = CONTAGEM_STAKE_ID
): Record<PresidencyGroupKey, ResolvedPresidencySupervisor> {
  const found: Record<
    PresidencyGroupKey,
    { name: string; phone?: string }
  > = {
    presidente: { name: '' },
    primeiro_conselheiro: { name: '' },
    segundo_conselheiro: { name: '' },
  };

  // 1. Prioridade: Resumo oficial de Liderança da Estaca (chamados ativos)
  try {
    const summary = getStakeLeadershipSummary(stakeId, db);
    for (const item of summary.presidency) {
      const norm = normalizeText(item.title);
      if (
        !found.presidente.name &&
        norm.includes('presidente') &&
        !norm.includes('conselheiro')
      ) {
        found.presidente = { name: item.memberName };
      } else if (
        !found.primeiro_conselheiro.name &&
        (norm.includes('1') || norm.includes('primeiro'))
      ) {
        found.primeiro_conselheiro = { name: item.memberName };
      } else if (
        !found.segundo_conselheiro.name &&
        (norm.includes('2') || norm.includes('segundo'))
      ) {
        found.segundo_conselheiro = { name: item.memberName };
      }
    }
  } catch {
    // Fallback seguro abaixo
  }

  // 2. Complemento / Fallback: Contas de Usuários ativas/pendentes na Estaca
  const accounts = ensureDefaultLeaderAccounts();
  for (const acc of accounts) {
    if (acc.accessArea !== 'estaca' || acc.status === 'inactive') continue;
    if (acc.stakeId && acc.stakeId !== stakeId) continue;

    const norm = normalizeText(acc.callingTitle);
    if (norm.includes('presidente') && !norm.includes('conselheiro')) {
      if (!found.presidente.name) found.presidente.name = acc.memberName;
      if (!found.presidente.phone && acc.phone) found.presidente.phone = acc.phone;
    } else if (norm.includes('1') || norm.includes('primeiro')) {
      if (!found.primeiro_conselheiro.name) found.primeiro_conselheiro.name = acc.memberName;
      if (!found.primeiro_conselheiro.phone && acc.phone) {
        found.primeiro_conselheiro.phone = acc.phone;
      }
    } else if (norm.includes('2') || norm.includes('segundo')) {
      if (!found.segundo_conselheiro.name) found.segundo_conselheiro.name = acc.memberName;
      if (!found.segundo_conselheiro.phone && acc.phone) {
        found.segundo_conselheiro.phone = acc.phone;
      }
    }
  }

  const result = {} as Record<PresidencyGroupKey, ResolvedPresidencySupervisor>;
  for (const meta of PRESIDENCY_GROUPS) {
    const match = found[meta.key];
    result[meta.key] = {
      ...meta,
      leaderName: match.name || 'Não registrado',
      isRegistered: Boolean(match.name),
      phone: match.phone,
      whatsappUrl: buildWhatsappUrl(match.phone),
    };
  }

  return result;
}

function matchesStewardship(candidate: string | undefined, item: StewardshipHandbookItem): boolean {
  const norm = normalizeText(candidate);
  if (!norm) return false;

  const codeNorm = normalizeText(item.code);
  const titleNorm = normalizeText(item.title);
  if (norm === codeNorm || norm === titleNorm) return true;

  return item.matchAliases.some((alias) => {
    const aliasNorm = normalizeText(alias);
    if (!aliasNorm) return false;
    if (aliasNorm.length <= 3) {
      // Siglas curtas (ex: JAS, MAS, THF, ORM, ECA) exigem correspondência exata ou fronteira de palavra
      const escapedAlias = aliasNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|\\b)${escapedAlias}($|\\b)`, 'i');
      return regex.test(norm);
    }
    return norm === aliasNorm || norm.includes(aliasNorm) || aliasNorm.includes(norm);
  });
}

/**
 * Resolve automaticamente todos os líderes responsáveis por uma mordomia específica,
 * consultando:
 * 1) Contas de Usuários (/estaca/gestao/contas/editar — highCouncilDetails.responsibilities e isAuditor)
 * 2) Perfis do Sumo Conselho (db.getStakeSumoProfiles)
 * 3) Designações da Estaca (db.getStakeAssignments)
 * 4) Chamados de Liderança da Estaca (db.getStakeLeadershipCallings)
 */
export function resolveStewardshipLeaders(
  stakeId: string,
  item: StewardshipHandbookItem
): ResolvedStewardshipLeader[] {
  const units = db.getUnitsByStake ? db.getUnitsByStake(stakeId) : db.getUnits();
  const unitsMap = new Map<string, string>();
  for (const u of units) unitsMap.set(u.id, u.name);

  const membersMap = new Map<string, { fullName: string; phone?: string; unitId?: string }>();
  for (const u of units) {
    const ms = db.getMembers ? db.getMembers(u.id) : [];
    for (const m of ms) {
      membersMap.set(m.id, { fullName: m.fullName, phone: m.phone, unitId: m.unitId });
    }
  }

  const resolved: ResolvedStewardshipLeader[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (leader: ResolvedStewardshipLeader, memberId?: string) => {
    const key = memberId || normalizeText(leader.name);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    resolved.push(leader);
  };

  // 1. Contas de Usuários (/estaca/gestao/contas/editar) — Fonte principal das mordomias
  const accounts = ensureDefaultLeaderAccounts();
  for (const acc of accounts) {
    if (acc.accessArea !== 'estaca' || acc.status === 'inactive') continue;
    if (acc.stakeId && acc.stakeId !== stakeId) continue;

    const hc = acc.highCouncilDetails;
    const hasRespMatch = Boolean(
      hc?.responsibilities?.some((r) => matchesStewardship(r, item))
    );
    const hasAuditorMatch = Boolean(item.isAuditorStewardship && hc?.isAuditor);

    if (!hasRespMatch && !hasAuditorMatch) continue;

    const member = membersMap.get(acc.memberId);
    const phone = acc.phone || member?.phone;
    const unitName =
      hc?.responsibleUnitName ||
      (hc?.responsibleUnitId ? unitsMap.get(hc.responsibleUnitId) : undefined) ||
      acc.memberUnitName ||
      'Estaca Contagem';

    const scopeLabel = hasAuditorMatch && !hasRespMatch
      ? 'Membro da Auditoria da Estaca (ECA)'
      : hc?.assignmentType === 'quorum_elderes'
      ? 'Designado ao Quórum de Élderes'
      : 'Sumo Conselho · Estaca';

    pushUnique(
      {
        id: acc.id,
        name: acc.memberName,
        callingTitle: acc.callingTitle || 'Sumo Conselheiro',
        unitName,
        scopeLabel,
        phone,
        whatsappUrl: buildWhatsappUrl(phone),
        sourceType: 'user_account',
      },
      acc.memberId
    );
  }

  // 2. Perfis do Sumo Conselho (db.getStakeSumoProfiles)
  const sumoProfiles = db.getStakeSumoProfiles ? db.getStakeSumoProfiles(stakeId) : [];
  for (const profile of sumoProfiles) {
    const matched = profile.responsibilities?.some(
      (r) => matchesStewardship(r.code, item) || matchesStewardship(r.label, item)
    );
    if (!matched) continue;

    const member = membersMap.get(profile.memberId);
    if (!member) continue;

    const unitName =
      (profile.unitId && unitsMap.get(profile.unitId)) ||
      (member.unitId && unitsMap.get(member.unitId)) ||
      'Estaca Contagem';

    pushUnique(
      {
        id: profile.id || `sumo_${profile.memberId}`,
        name: member.fullName,
        callingTitle: 'Sumo Conselheiro',
        unitName,
        scopeLabel: profile.quorumType || 'Perfil do Sumo Conselho',
        phone: member.phone,
        whatsappUrl: buildWhatsappUrl(member.phone),
        sourceType: 'sumo_profile',
      },
      profile.memberId
    );
  }

  // 3. Designações Administrativas ativas (db.getStakeAssignments)
  const assignments = db.getStakeAssignments ? db.getStakeAssignments(stakeId) : [];
  for (const assign of assignments) {
    if (assign.status === 'completed') continue;
    if (
      !matchesStewardship(assign.title, item) &&
      !matchesStewardship(assign.responsibilityType, item)
    ) {
      continue;
    }

    const member = membersMap.get(assign.memberId);
    if (!member) continue;

    const unitId = assign.relatedUnitIds?.[0] || member.unitId;
    const unitName = (unitId && unitsMap.get(unitId)) || 'Estaca Contagem';

    pushUnique(
      {
        id: assign.id,
        name: member.fullName,
        callingTitle: 'Líder Designado',
        unitName,
        scopeLabel: assign.title || 'Designação da Estaca',
        phone: member.phone,
        whatsappUrl: buildWhatsappUrl(member.phone),
        sourceType: 'gestao_assignment',
      },
      assign.memberId
    );
  }

  // 4. Chamados de Liderança da Estaca (db.getStakeLeadershipCallings)
  const callings = db.getStakeLeadershipCallings
    ? db.getStakeLeadershipCallings(stakeId)
    : [];
  for (const c of callings) {
    if (!c.memberName) continue;
    const isMatch =
      matchesStewardship(c.subtopic, item) ||
      (item.isAuditorStewardship &&
        normalizeText(c.title).includes('auditor'));

    if (!isMatch) continue;

    const member = c.memberId ? membersMap.get(c.memberId) : undefined;
    const phone = member?.phone;

    pushUnique(
      {
        id: c.id,
        name: c.memberName,
        callingTitle: c.title || 'Líder da Estaca',
        unitName: c.memberUnitName || 'Estaca Contagem',
        scopeLabel: c.subtopic || c.title || 'Liderança da Estaca',
        phone,
        whatsappUrl: buildWhatsappUrl(phone),
        sourceType: 'calling',
      },
      c.memberId
    );
  }

  return resolved;
}

/**
 * Resolve o mapa completo de líderes por ID da mordomia.
 */
export function resolveAllStewardshipLeaders(
  stakeId: string = CONTAGEM_STAKE_ID
): Map<string, ResolvedStewardshipLeader[]> {
  const map = new Map<string, ResolvedStewardshipLeader[]>();
  for (const item of OFFICIAL_STEWARDSHIPS) {
    map.set(item.id, resolveStewardshipLeaders(stakeId, item));
  }
  return map;
}

// =========================================================================
// PERSONALIZAÇÃO DE ATRIBUIÇÕES (PRESIDÊNCIA) E TEXTOS DO GUIA / MORDOMIAS
// =========================================================================

export const STEWARDSHIPS_HANDBOOK_UPDATED_EVENT =
  'contagem_plus_stewardships_handbook_updated';

const STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX =
  'contagem_plus_stewardships_handbook_override_';

export type StewardshipOverridePatch = Partial<
  Pick<
    StewardshipHandbookItem,
    | 'presidencyGroup'
    | 'title'
    | 'handbookBadge'
    | 'summary'
    | 'purposeInHandbook'
    | 'leadersToSupport'
    | 'howToActAsHighCouncilor'
    | 'followUpQuestions'
  >
>;

export type HandbookSectionOverridePatch = Partial<
  Pick<GeneralHandbookOrderSection, 'title' | 'subtitle' | 'keyPoints'>
>;

export interface StewardshipHandbookCustomOverrides {
  stewardships: Record<string, StewardshipOverridePatch>;
  handbookSections: Record<string, HandbookSectionOverridePatch>;
}

const memoryOverrideStore = new Map<string, StewardshipHandbookCustomOverrides>();

function createEmptyOverrides(): StewardshipHandbookCustomOverrides {
  return {
    stewardships: {},
    handbookSections: {},
  };
}

function cloneOverrides(
  data: StewardshipHandbookCustomOverrides
): StewardshipHandbookCustomOverrides {
  return {
    stewardships: { ...(data.stewardships || {}) },
    handbookSections: { ...(data.handbookSections || {}) },
  };
}

function readOverrides(stakeId: string): StewardshipHandbookCustomOverrides {
  if (typeof window === 'undefined') {
    const existing = memoryOverrideStore.get(stakeId);
    return existing ? cloneOverrides(existing) : createEmptyOverrides();
  }
  try {
    const raw = window.localStorage.getItem(
      `${STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX}${stakeId}`
    );
    if (!raw) return createEmptyOverrides();
    const parsed = JSON.parse(raw) as Partial<StewardshipHandbookCustomOverrides>;
    return {
      stewardships: parsed?.stewardships ? { ...parsed.stewardships } : {},
      handbookSections: parsed?.handbookSections
        ? { ...parsed.handbookSections }
        : {},
    };
  } catch {
    return createEmptyOverrides();
  }
}

function writeOverrides(
  stakeId: string,
  data: StewardshipHandbookCustomOverrides
): void {
  const sanitized = cloneOverrides(data);
  if (typeof window === 'undefined') {
    memoryOverrideStore.set(stakeId, sanitized);
    return;
  }
  try {
    const hasStewardships = Object.keys(sanitized.stewardships).length > 0;
    const hasSections = Object.keys(sanitized.handbookSections).length > 0;
    const key = `${STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX}${stakeId}`;
    if (!hasStewardships && !hasSections) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(sanitized));
    }
    window.dispatchEvent(new Event(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT));
  } catch (err) {
    console.error('Erro ao salvar personalização de mordomias:', err);
  }
}

export function getStewardshipHandbookOverrides(
  stakeId: string = CONTAGEM_STAKE_ID
): StewardshipHandbookCustomOverrides {
  return readOverrides(stakeId);
}

/**
 * Retorna a lista oficial de mordomias mesclada com as atribuições da Presidência
 * e os textos personalizados da Estaca.
 */
export function getEffectiveStewardships(
  stakeId: string = CONTAGEM_STAKE_ID
): StewardshipHandbookItem[] {
  const overrides = readOverrides(stakeId);
  return OFFICIAL_STEWARDSHIPS.map((base) => {
    const patch = overrides.stewardships[base.id];
    if (!patch) return base;
    return {
      ...base,
      ...patch,
      id: base.id,
      code: base.code,
      matchAliases: base.matchAliases,
      isAuditorStewardship: base.isAuditorStewardship,
      icon: base.icon,
      handbookLinks: base.handbookLinks,
    };
  });
}

/**
 * Retorna os capítulos do Manual Geral na ordem oficial mesclados com textos personalizados.
 */
export function getEffectiveHandbookSections(
  stakeId: string = CONTAGEM_STAKE_ID
): GeneralHandbookOrderSection[] {
  const overrides = readOverrides(stakeId);
  return GENERAL_HANDBOOK_ORDER_SECTIONS.map((base) => {
    const patch = overrides.handbookSections[base.id];
    if (!patch) return base;
    return {
      ...base,
      ...patch,
      id: base.id,
      orderNumber: base.orderNumber,
      chapterLabel: base.chapterLabel,
      icon: base.icon,
      isCoreFoundation: base.isCoreFoundation,
      renderKeyPointsAsDropdown: base.renderKeyPointsAsDropdown,
      relatedStewardships: base.relatedStewardships,
      handbookLinks: base.handbookLinks,
    };
  });
}

/**
 * Salva alterações de texto (e opcionalmente atribuição à Presidência) de uma mordomia.
 */
export function saveStewardshipOverride(
  stakeId: string,
  stewardshipId: string,
  patch: StewardshipOverridePatch
): void {
  const base = OFFICIAL_STEWARDSHIPS.find((item) => item.id === stewardshipId);
  if (!base) return;

  const current = readOverrides(stakeId);
  const merged: StewardshipOverridePatch = {
    ...(current.stewardships[stewardshipId] || {}),
    ...patch,
  };

  if (merged.presidencyGroup === base.presidencyGroup) {
    delete merged.presidencyGroup;
  }
  if (merged.title !== undefined && merged.title === base.title) {
    delete merged.title;
  }
  if (merged.handbookBadge !== undefined && merged.handbookBadge === base.handbookBadge) {
    delete merged.handbookBadge;
  }
  if (merged.summary !== undefined && merged.summary === base.summary) {
    delete merged.summary;
  }
  if (
    merged.purposeInHandbook !== undefined &&
    merged.purposeInHandbook === base.purposeInHandbook
  ) {
    delete merged.purposeInHandbook;
  }
  if (merged.leadersToSupport !== undefined && merged.leadersToSupport === base.leadersToSupport) {
    delete merged.leadersToSupport;
  }
  if (
    merged.howToActAsHighCouncilor !== undefined &&
    JSON.stringify(merged.howToActAsHighCouncilor) ===
      JSON.stringify(base.howToActAsHighCouncilor)
  ) {
    delete merged.howToActAsHighCouncilor;
  }
  if (
    merged.followUpQuestions !== undefined &&
    JSON.stringify(merged.followUpQuestions) ===
      JSON.stringify(base.followUpQuestions)
  ) {
    delete merged.followUpQuestions;
  }

  if (Object.keys(merged).length === 0) {
    delete current.stewardships[stewardshipId];
  } else {
    current.stewardships[stewardshipId] = merged;
  }

  writeOverrides(stakeId, current);
}

/**
 * Atualiza a distribuição de mordomias entre os 3 líderes da Presidência da Estaca,
 * preservando eventuais textos personalizados já salvos.
 */
export function saveStewardshipPresidencyAssignments(
  stakeId: string,
  assignments: Record<string, PresidencyGroupKey>
): void {
  const current = readOverrides(stakeId);

  for (const base of OFFICIAL_STEWARDSHIPS) {
    const nextGroup = assignments[base.id];
    if (!nextGroup) continue;

    const existingPatch: StewardshipOverridePatch = {
      ...(current.stewardships[base.id] || {}),
    };

    if (nextGroup === base.presidencyGroup) {
      delete existingPatch.presidencyGroup;
    } else {
      existingPatch.presidencyGroup = nextGroup;
    }

    if (Object.keys(existingPatch).length === 0) {
      delete current.stewardships[base.id];
    } else {
      current.stewardships[base.id] = existingPatch;
    }
  }

  writeOverrides(stakeId, current);
}

/**
 * Restaura uma única mordomia (atribuição e textos) para o padrão oficial.
 */
export function resetSingleStewardshipOverride(
  stakeId: string,
  stewardshipId: string
): void {
  const current = readOverrides(stakeId);
  if (current.stewardships[stewardshipId]) {
    delete current.stewardships[stewardshipId];
    writeOverrides(stakeId, current);
  }
}

/**
 * Salva alterações de texto de um capítulo do Manual Geral.
 */
export function saveHandbookSectionOverride(
  stakeId: string,
  sectionId: string,
  patch: HandbookSectionOverridePatch
): void {
  const base = GENERAL_HANDBOOK_ORDER_SECTIONS.find((sec) => sec.id === sectionId);
  if (!base) return;

  const current = readOverrides(stakeId);
  const merged: HandbookSectionOverridePatch = {
    ...(current.handbookSections[sectionId] || {}),
    ...patch,
  };

  if (merged.title !== undefined && merged.title === base.title) {
    delete merged.title;
  }
  if (merged.subtitle !== undefined && merged.subtitle === base.subtitle) {
    delete merged.subtitle;
  }
  if (
    merged.keyPoints !== undefined &&
    JSON.stringify(merged.keyPoints) === JSON.stringify(base.keyPoints)
  ) {
    delete merged.keyPoints;
  }

  if (Object.keys(merged).length === 0) {
    delete current.handbookSections[sectionId];
  } else {
    current.handbookSections[sectionId] = merged;
  }

  writeOverrides(stakeId, current);
}

/**
 * Restaura um único capítulo do Manual Geral para o padrão oficial.
 */
export function resetSingleHandbookSectionOverride(
  stakeId: string,
  sectionId: string
): void {
  const current = readOverrides(stakeId);
  if (current.handbookSections[sectionId]) {
    delete current.handbookSections[sectionId];
    writeOverrides(stakeId, current);
  }
}

/**
 * Restaura todas as atribuições à Presidência e todos os textos ao padrão original.
 */
export function resetAllStewardshipHandbookOverrides(
  stakeId: string = CONTAGEM_STAKE_ID
): void {
  memoryOverrideStore.delete(stakeId);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(
      `${STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX}${stakeId}`
    );
    window.dispatchEvent(new Event(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT));
  } catch (err) {
    console.error('Erro ao restaurar padrão de mordomias e manual:', err);
  }
}

export function hasStewardshipOverride(
  stakeId: string,
  stewardshipId: string
): boolean {
  const overrides = readOverrides(stakeId);
  const patch = overrides.stewardships[stewardshipId];
  return Boolean(patch && Object.keys(patch).length > 0);
}

export function hasHandbookSectionOverride(
  stakeId: string,
  sectionId: string
): boolean {
  const overrides = readOverrides(stakeId);
  const patch = overrides.handbookSections[sectionId];
  return Boolean(patch && Object.keys(patch).length > 0);
}

export function hasAnyStewardshipHandbookOverride(
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  const overrides = readOverrides(stakeId);
  return (
    Object.keys(overrides.stewardships).length > 0 ||
    Object.keys(overrides.handbookSections).length > 0
  );
}

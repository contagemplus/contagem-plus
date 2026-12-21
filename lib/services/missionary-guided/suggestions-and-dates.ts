import type {
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  MissionaryPersonDiscussion,
} from '../../types';
import { formatLocalDate } from '../../utils/local-date';
import { resolvePersonLanguage } from './eligibility-and-priority';
import type { GuidedEligiblePerson } from './types';

export const QUICK_ACTION_SUGGESTIONS = [
  'Visita com os missionários',
  'Acompanhar na Reunião Sacramental',
  'Convidar para atividade da ala',
  'Entregar exemplar do Livro de Mórmon',
  'Designar uma família da ala para acompanhar',
  'Auxiliar nas lições missionárias',
  'Auxiliar no FamilySearch / História da Família',
  'Conversar sobre recomendação para o templo',
  'Verificar entrevista com o bispado',
  'Coordenar apoio com o Quórum de Élderes',
  'Coordenar apoio com a Sociedade de Socorro',
  'Oferecer carona/transporte para as reuniões',
  'Almoço ou jantar no lar de membro',
] as const;

export const QUICK_HOW_SUGGESTIONS = [
  'Visita presencial no lar',
  'Mensagem acolhedora por WhatsApp',
  'Ligação telefônica',
  'Conversa pessoal na capela no domingo',
  'Alinhar no próximo Conselho da Ala',
  'Contato conjunto com missionários de tempo integral',
] as const;

export const QUICK_WHEN_SUGGESTIONS = [
  'Hoje',
  'Até o próximo domingo',
  'Em 1 semana',
  'Em 2 semanas',
  'Neste mês',
] as const;

/**
 * Converte data ISO AAAA-MM-DD em string formatada brasileira: DD/MM/AAAA.
 */
export function formatBrazilianDate(isoDateString?: string): string {
  if (!isoDateString) return '';
  const parts = isoDateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDateString;
}

/**
 * Converte um prazo ("Hoje", "Até o próximo domingo", "Em 1 semana", etc.)
 * ou data customizada em data ISO concreta e rótulo legível em formato brasileiro.
 */
export function resolveConcreteDueDate(
  whenOption: string,
  meetingDateStr?: string
): { dueDate: string; displayWhen: string } {
  const base = meetingDateStr || formatLocalDate(new Date());
  const [y, m, d] = base.split('-').map(Number);
  const meetingDate = new Date(y, m - 1, d, 12, 0, 0);

  const formatBr = (date: Date) => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const toIso = (date: Date) => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${year}-${month}-${day}`;
  };

  const trimmed = (whenOption || '').trim();

  if (trimmed === 'Hoje') {
    return {
      dueDate: toIso(meetingDate),
      displayWhen: `${formatBr(meetingDate)} (Hoje)`,
    };
  }

  if (trimmed === 'Amanhã' || trimmed.toLowerCase() === 'amanha') {
    const target = new Date(meetingDate.getTime() + 1 * 24 * 60 * 60 * 1000);
    return {
      dueDate: toIso(target),
      displayWhen: `${formatBr(target)} (Amanhã)`,
    };
  }

  if (trimmed === 'Até o próximo domingo' || trimmed.toLowerCase().includes('domingo')) {
    const curDay = meetingDate.getDay();
    let daysToAdd = (7 - curDay) % 7;
    if (daysToAdd === 0) daysToAdd = 7;
    const target = new Date(meetingDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
    return {
      dueDate: toIso(target),
      displayWhen: `${formatBr(target)} (Próximo domingo)`,
    };
  }

  if (trimmed === 'Em 1 semana') {
    const target = new Date(meetingDate.getTime() + 7 * 24 * 60 * 60 * 1000);
    return {
      dueDate: toIso(target),
      displayWhen: `${formatBr(target)} (Em 1 semana)`,
    };
  }

  if (trimmed === 'Em 15 dias') {
    const target = new Date(meetingDate.getTime() + 15 * 24 * 60 * 60 * 1000);
    return {
      dueDate: toIso(target),
      displayWhen: `${formatBr(target)} (Em 15 dias)`,
    };
  }

  if (trimmed === 'Em 2 semanas') {
    const target = new Date(meetingDate.getTime() + 14 * 24 * 60 * 60 * 1000);
    return {
      dueDate: toIso(target),
      displayWhen: `${formatBr(target)} (Em 2 semanas)`,
    };
  }

  if (trimmed === 'Neste mês') {
    const lastDayOfMonth = new Date(meetingDate.getFullYear(), meetingDate.getMonth() + 1, 0, 12, 0, 0);
    return {
      dueDate: toIso(lastDayOfMonth),
      displayWhen: `${formatBr(lastDayOfMonth)} (Fim do mês)`,
    };
  }

  // Se já for data ISO AAAA-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [cy, cm, cd] = trimmed.split('-').map(Number);
    const parsed = new Date(cy, cm - 1, cd, 12, 0, 0);
    return {
      dueDate: trimmed,
      displayWhen: formatBr(parsed),
    };
  }

  return {
    dueDate: toIso(meetingDate),
    displayWhen: trimmed || formatBr(meetingDate),
  };
}

export const MULTI_ANSWER_SEPARATOR = ' · ';

const TRACKABLE_MILESTONE_FIELDS = [
  'ministeringStatus',
  'postBaptismLessonsStatus',
  'churchAccount',
  'tithingOrientationStatus',
  'familySearchAccount',
  'templeRecommendStatus',
  'ordinanceCardStatus',
  'firstTempleTripStatus',
  'endowmentStatus',
  'aaronicPriesthoodStatus',
  'melchizedekPriesthoodStatus',
  'callingProgressStatus',
  'seminaryStatus',
  'instituteStatus',
] as const;

/**
 * Divide uma resposta serializada em múltiplas opções selecionadas (compatível com respostas únicas).
 */
export function parseMultiSelectAnswer(value?: string): string[] {
  if (!value || !value.trim()) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(MULTI_ANSWER_SEPARATOR)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Alterna uma opção em uma pergunta que permite múltipla seleção, respeitando opções e grupos exclusivos.
 */
export function toggleMultiSelectAnswer(
  currentValue: string | undefined,
  optionValue: string,
  config?: {
    exclusiveOptions?: string[];
    exclusiveGroups?: string[][];
  }
): string {
  const current = parseMultiSelectAnswer(currentValue);
  if (current.includes(optionValue)) {
    return current.filter(v => v !== optionValue).join(MULTI_ANSWER_SEPARATOR);
  }

  if (config?.exclusiveOptions?.includes(optionValue)) {
    return optionValue;
  }

  const exclusiveSet = new Set(config?.exclusiveOptions || []);
  let filtered = current.filter(v => !exclusiveSet.has(v));

  if (config?.exclusiveGroups) {
    for (const group of config.exclusiveGroups) {
      if (group.includes(optionValue)) {
        const groupSet = new Set(group);
        filtered = filtered.filter(v => !groupSet.has(v));
      }
    }
  }

  return [...filtered, optionValue].join(MULTI_ANSWER_SEPARATOR);
}

/**
 * Conta quantas opções/marcos foram marcados na discussão da pessoa e quantas designações formais foram criadas.
 */
export function countPersonSelectedActions(
  discussion?: MissionaryPersonDiscussion,
  createdActionsCount = 0
): {
  selectedTopicsCount: number;
  createdActionsCount: number;
  totalCount: number;
} {
  let selectedTopicsCount = 0;

  if (discussion?.answers) {
    for (const val of Object.values(discussion.answers)) {
      selectedTopicsCount += parseMultiSelectAnswer(val).length;
    }
  }

  if (discussion?.covenantProgressPatch) {
    const patchRecord = discussion.covenantProgressPatch as Record<string, unknown>;
    for (const field of TRACKABLE_MILESTONE_FIELDS) {
      const val = patchRecord[field];
      if (typeof val === 'string' && val.trim()) {
        selectedTopicsCount += 1;
      }
    }
  }

  return {
    selectedTopicsCount,
    createdActionsCount,
    totalCount: selectedTopicsCount + createdActionsCount,
  };
}

/**
 * Retorna sugestões contextuais de ações com base no tópico, nome da pessoa e perfil (gênero/idade).
 */
export function getContextualActionSuggestions(
  topicKey?: string,
  personName?: string,
  personContext?: Pick<GuidedEligiblePerson, 'gender' | 'ageGroup'>
): string[] {
  const name = personName ? personName.trim().split(/\s+/)[0] : '';
  const lang = resolvePersonLanguage(personContext);
  const withName = (template: string) => {
    if (name) return template.replace(/\{nome\}/g, name);
    return template
      .replace(/ (com|para|de|da|do|a|ao) \{nome\}/g, '')
      .replace(/ ?\{nome\}/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  switch (topicKey) {
    case 'amizades':
      return [
        withName('Visita de amizade e acolhimento com {nome}'),
        withName('Designar uma família da ala para acompanhar {nome}'),
        withName('Organizar acolhimento e aproximação com {nome}'),
        withName('Convidar para almoço ou lanche no lar de membros para {nome}'),
        withName('Apresentar membros da mesma faixa etária para {nome}'),
        withName('Combinar recepção acolhedora na entrada da capela para {nome}'),
      ];
    case 'integracao':
      return [
        withName('Acolhimento e amizade com {nome}'),
        withName('Apresentar membros da mesma faixa etária ou organização para {nome}'),
        withName('Convidar para almoço ou lanche no lar de membros para {nome}'),
        withName('Sentar junto e acompanhar na Reunião Sacramental e 2ª hora com {nome}'),
        withName('Convidar para atividade da ala com {nome}'),
      ];
    case 'acolhimento':
      return [
        withName('Visita de amizade e reaproximação com {nome}'),
        withName('Conversar com carinho para ouvir necessidades de {nome}'),
        withName('Visita de amizade no lar para {nome}'),
        withName('Prestar apoio pontual à necessidade de {nome}'),
        withName('Convidar para almoço ou lanche no lar de membros para {nome}'),
        withName('Reconectar com amigos próximos na ala com {nome}'),
      ];
    case 'ministracao':
    case 'ministradores':
      return [
        withName(`Designar ${lang.ministeringPhrase} para {nome}`),
        withName(
          lang.isFemale && lang.isAdult
            ? 'Acompanhar 1º contato das Ministradoras e Ministradores com {nome}'
            : `Acompanhar 1º contato da ${lang.ministeringPhrase} com {nome}`
        ),
        withName('Consultar presidência responsável sobre ministração de {nome}'),
        withName(
          lang.isFemale && lang.isAdult
            ? 'Coordenar visita com as Ministradoras ou Ministradores de {nome}'
            : 'Coordenar visita com os Ministradores de {nome}'
        ),
        'Alinhar situação de ministração no próximo Conselho da Ala',
        'Verificar contato da dupla designada',
      ];
    case 'licoes':
    case 'licoes_membro':
    case 'licoes_pos_batismo':
      return [
        withName('Acompanhar próxima lição dos missionários com {nome}'),
        withName('Coordenar lições pós-batismo com apoio de membros para {nome}'),
        withName('Retomar contato e lições com {nome}'),
        withName('Alinhar apoio de membro na próxima lição com {nome}'),
        withName('Oferecer o lar de um membro para realizar a lição com {nome}'),
        withName('Compartilhar exemplar do Livro de Mórmon ou folheto com {nome}'),
      ];
    case 'duvidas_desafios':
      return [
        withName('Apoiar nas dúvidas sobre o evangelho junto aos missionários com {nome}'),
        withName('Compartilhar testemunho e experiência pessoal com {nome}'),
        withName('Ler o Livro de Mórmon e orar juntos com {nome}'),
        withName('Aproximar de um membro que já superou desafio semelhante com {nome}'),
        withName('Oferecer apoio prático em desafio pessoal ou familiar de {nome}'),
      ];
    case 'templo':
    case 'recomendacao_templo':
      return [
        withName('Solicitar ao bispado entrevista de recomendação para o templo de {nome}'),
        withName('Confirmar entrevista agendada de recomendação para o templo de {nome}'),
        withName('Apoiar na preparação ou renovação da recomendação do templo de {nome}'),
        withName('Auxiliar no FamilySearch e preparação do cartão familiar para {nome}'),
        withName('Organizar 1ª ida ao templo com {nome}'),
      ];
    case 'first_temple_trip':
      return [
        withName('Acompanhar na 1ª ida ao templo (nos primeiros 15 dias) com {nome}'),
        withName('Organizar caravana ou acompanhante da ala para ir ao templo com {nome}'),
        withName('Confirmar recomendação e cartão familiar prontos para {nome}'),
        withName(`Convidar ${lang.ministeringPhrase} ou amigos para ir ao batistério com {nome}`),
      ];
    case 'conta_igreja':
      return [
        withName('Confirmar NRM da confirmação com o secretário para {nome}'),
        withName('Auxiliar na criação da Conta da Igreja de {nome}'),
        withName('Configurar Ferramentas do Membro e Biblioteca do Evangelho com {nome}'),
        withName('Agendar apoio com consultor de Templo e História da Família para {nome}'),
      ];
    case 'dizimo':
      return [
        withName('Ensinar a fazer doações de dízimo online pela Conta da Igreja para {nome}'),
        withName('Mostrar como preencher a papeleta de dízimo e entregar ao bispado para {nome}'),
        withName('Confirmar orientação sobre dízimo e ofertas de jejum com {nome}'),
        withName('Conversar sobre as bênçãos do dízimo e ofertas de jejum com {nome}'),
      ];
    case 'familysearch':
    case 'cartao_ordenanca':
      return [
        withName('Conectar conta do FamilySearch e cadastrar família com {nome}'),
        withName('Confirmar apoio agendado do FamilySearch com {nome}'),
        withName('Gerar cartão de ordenança familiar para a 1ª ida ao templo de {nome}'),
        withName('Agendar apoio do consultor de Templo e História da Família com {nome}'),
        withName('Ajudar na localização de antepassados (Ordenanças Prontas) para {nome}'),
      ];
    case 'batismo_preparacao':
      return [
        withName('Definir meta e preparativos batismais de {nome}'),
        withName('Organizar apoio de membros para o batismo de {nome}'),
        withName('Convidar para entrevista batismal e definir metas com os missionários para {nome}'),
        withName('Acompanhar frequência dominical pré-batismo de {nome}'),
        withName('Convidar familiares e amigos para o serviço batismal de {nome}'),
      ];
    case 'investidura':
      return [
        withName('Convidar para curso de preparação para o templo com {nome}'),
        withName('Acompanhar curso de preparação para o templo de {nome}'),
        withName('Acompanhar entrevista para investidura com bispado/estaca de {nome}'),
        withName('Auxiliar na preparação de nomes da família para o templo de {nome}'),
        withName('Organizar acompanhante para o dia da investidura de {nome}'),
      ];
    case 'sacerdocio':
    case 'sacerdocio_aaronico':
      return [
        withName('Alinhar entrevista com o bispado para o Sacerdócio Aarônico de {nome}'),
        withName('Confirmar entrevista do Sacerdócio Aarônico de {nome}'),
        withName('Confirmar apoio e ordenação ao Sacerdócio Aarônico de {nome}'),
        withName('Apoiar no aprendizado dos deveres do Sacerdócio Aarônico para {nome}'),
        withName('Convidar para auxiliar no preparo ou distribuição do sacramento com {nome}'),
      ];
    case 'sacerdocio_melquisedeque':
      return [
        withName('Acompanhar preparação para o Sacerdócio de Melquisedeque de {nome}'),
        withName('Iniciar preparação no Quórum de Élderes para {nome}'),
        withName('Solicitar entrevista com o Bispo para o Sacerdócio de Melquisedeque de {nome}'),
        withName('Encaminhar para entrevista do Sacerdócio de Melquisedeque na Estaca de {nome}'),
        withName('Incluir em dupla de ministração com irmão experiente para {nome}'),
      ];
    case 'participacao':
    case 'presenca':
      return [
        withName('Organizar carona / transporte para {nome}'),
        withName('Convidar e acolher neste domingo com {nome}'),
        withName('Combinar recepção na entrada da capela e sentar junto com {nome}'),
        withName('Acompanhar nas aulas da 2ª hora com {nome}'),
        withName('Enviar lembrete amigável com horário das reuniões para {nome}'),
      ];
    case 'convites':
      return [
        withName('Convidar para Reunião Sacramental com {nome}'),
        withName('Convidar para atividade da ala com {nome}'),
        withName('Almoço ou lanche no lar de membros para {nome}'),
        withName('Convidar para devocional ou noite familiar com {nome}'),
        withName('Oferecer carona / transporte para as reuniões de {nome}'),
      ];
    case 'nutricao_espiritual':
      return [
        withName('Compartilhar exemplar ou plano de estudo do Vem, e Segue-Me com {nome}'),
        withName('Convidar para noite familiar ou estudo das escrituras no lar com {nome}'),
        withName('Acompanhar nas aulas da 2ª hora e compartilhar mensagens do evangelho com {nome}'),
        withName('Apresentar recursos da Biblioteca do Evangelho para {nome}'),
      ];
    case 'contato':
      return [
        withName('Prestar apoio pontual à necessidade de {nome}'),
        withName('Enviar mensagem acolhedora e sem pressão para {nome}'),
        withName('Agendar visita breve de amizade com {nome}'),
        withName('Alinhar melhor abordagem com a organização responsável para {nome}'),
        withName('Combinar contato por um amigo próximo na ala para {nome}'),
      ];
    case 'apoio_missionario':
      return [
        withName('Visita conjunta com missionários para {nome}'),
        withName('Mensagem acolhedora com missionários para {nome}'),
        withName('Oferecer breve mensagem espiritual no lar com os missionários para {nome}'),
        withName('Convidar família parcialmente membro para conversa com missionários de {nome}'),
        withName('Coordenar visita de serviço dos missionários e membros para {nome}'),
      ];
    case 'servico':
    case 'chamados':
      return [
        withName('Sugerir ao bispado oportunidade de servir para {nome}'),
        withName('Oferecer designação de serviço na ala para {nome}'),
        withName('Convidar para fazer oração ou breve participação na reunião com {nome}'),
        withName('Incluir em projeto ou escala de serviço da ala para {nome}'),
        withName('Apresentar liderança da organização para integração de {nome}'),
      ];
    case 'seminario':
      return [
        withName('Apresentar liderança do Seminário e convidar {nome}'),
        withName('Acompanhar matrícula e início no Seminário de {nome}'),
        withName('Convidar para conhecer a classe do Seminário de {nome}'),
        withName(`Combinar com ${lang.youthPeerPhrase} para acompanhar no Seminário para {nome}`),
        withName('Compartilhar horários e formato (presencial/online) do Seminário com os pais de {nome}'),
      ];
    case 'instituto':
      return [
        withName('Convidar e conectar ao Instituto de Religião com {nome}'),
        withName('Convidar para a próxima aula ou atividade do Instituto de Religião de {nome}'),
        withName('Apresentar aos jovens adultos (JAS/JAC) e ao representante do Instituto para {nome}'),
        withName('Compartilhar horários e formatos (presencial/online) do Instituto com {nome}'),
        withName('Oferecer carona ou companhia ao Instituto para {nome}'),
      ];
    case 'visitas':
      return [
        'Visita missionária conjunta na semana',
        'Planejar visita conjunta com os missionários de tempo integral',
        'Organizar lista dos 5 nomes para visitação',
        'Organizar divisão de trabalho com os élderes / sisters',
        'Agendar visita de amizade a família ou vizinho convidado',
      ];
    case 'jovens':
      return [
        'Envolvimento dos jovens em ação missionária',
        'Organizar atividade dos Rapazes e Moças com convite a amigos',
        'Convidar jovens para acompanhar visitas ou lições com os missionários',
        'Alinhar esforço de amar, compartilhar e convidar com presidências de classe/quórum',
        'Apoiar jovens a convidarem amigos para o Seminário ou atividades da ala',
      ];
    case 'conselho_ala':
      return [
        'Pauta missionária para o Conselho da Ala',
        'Apresentar pauta missionária no próximo Conselho da Ala',
        'Alinhar com o bispado as metas e ações da semana',
        'Revisar ministração e integração de recém-batizados no Conselho da Ala',
        'Solicitar apoio das organizações para acolhimento de amigos da Igreja',
      ];
    case 'estaca':
    case 'apoioEstaca':
    case 'apoio_estaca':
      return [
        'Solicitar apoio ao sumo conselheiro responsável',
        'Agendar alinhamento missionário com a liderança da estaca',
        'Solicitar treinamento de coordenação ou integração para a ala',
        'Alinhar participação da ala em atividades missionárias ou JAS da estaca',
      ];
    default:
      return [
        'Visita com os missionários de tempo integral',
        'Acompanhar na Reunião Sacramental',
        'Convidar para atividade da ala',
        'Oferecer carona/transporte para as reuniões',
        'Conversar pessoalmente no domingo',
        'Coordenar apoio com o Quórum de Élderes',
        'Coordenar apoio com a Sociedade de Socorro',
      ];
  }
}

/**
 * Retorna opções de "Como será realizado" adaptadas ao tipo da ação.
 */
export function getContextualHowSuggestions(actionWhat?: string): string[] {
  const lower = (actionWhat || '').toLowerCase();

  if (
    lower.includes('presidência') ||
    lower.includes('bispado') ||
    lower.includes('conselho') ||
    lower.includes('sumo') ||
    lower.includes('alinhar') ||
    lower.includes('consultar')
  ) {
    return [
      'Conversa pessoal',
      'Mensagem por WhatsApp',
      'Ligação telefônica',
      'Alinhamento no conselho',
      'Alinhamento breve presencial',
    ];
  }

  if (lower.includes('carona') || lower.includes('transporte')) {
    return [
      'Carona no domingo para a Sacramental',
      'Combinar horário com motorista voluntário',
      'Apoio da presidência do Quórum/Sociedade',
    ];
  }

  if (lower.includes('almoço') || lower.includes('jantar') || lower.includes('lanche')) {
    return [
      'Almoço no domingo no lar de família de membros',
      'Jantar acolhedor durante a semana',
      'Lanche após as reuniões na capela',
    ];
  }

  return [
    'Visita presencial no lar',
    'Recepção e acolhimento no domingo',
    'Mensagem acolhedora por WhatsApp',
    'Ligação telefônica',
    'Contato conjunto com missionários de tempo integral',
  ];
}

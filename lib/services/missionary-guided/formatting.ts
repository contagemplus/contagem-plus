import type {
  CovenantProgressPatch,
  MemberCovenantProgress,
  MemberWardFriend,
  MissionaryCoordinationAction,
} from '../../types';
import { resolveEffectiveCovenantProgress } from './eligibility-and-priority';

const QUESTION_LABEL_MAP: Record<string, string> = {
  amizades: 'Amizades e acolhimento',
  presenca: 'Participação sacramental',
  licoes_membro: 'Ensino com apoio de membros',
  convites: 'Convites e integração',
  batismo_preparacao: 'Progresso para o batismo',
  ministradores: 'Ministração',
  ministracao: 'Ministração',
  licoes_pos_batismo: 'Lições pós-batismo',
  conta_igreja: 'Conta da Igreja',
  dizimo: 'Dízimo e ofertas',
  familysearch: 'FamilySearch e cartão familiar',
  templo: 'Templo e história da família',
  recomendacao_templo: 'Recomendação para o templo',
  investidura: 'Preparação para investidura',
  sacerdocio: 'Sacerdócio Aarônico',
  sacerdocio_aaronico: 'Sacerdócio Aarônico',
  sacerdocio_melquisedeque: 'Sacerdócio de Melquisedeque',
  chamados: 'Serviço e chamados',
  seminario: 'Seminário (14 a 18 anos)',
  instituto: 'Instituto de Religião (18 a 35 anos)',
  acolhimento: 'Acolhimento e reaproximação',
  contato: 'Contato e receptividade',
  apoio_missionario: 'Apoio dos missionários',
};

const COVENANT_MILESTONE_LABELS: Record<keyof MemberCovenantProgress, { label: string; values: Record<string, string> }> = {
  ministeringStatus: {
    label: 'Ministração',
    values: {
      sem_dupla: 'Sem dupla designada',
      designada_sem_contato: 'Designada, aguardando contato',
      em_contato: 'Designada e em contato ativo',
    },
  },
  ministeringNames: {
    label: 'Nomes da Dupla de Ministradores',
    values: {},
  },
  postBaptismLessonsStatus: {
    label: 'Lições Pós-Batismo',
    values: {
      a_iniciar: 'Coordenar início com missionários',
      em_andamento: 'Em andamento com apoio de membros',
      concluidas: '4 lições pós-batismo concluídas',
    },
  },
  churchAccount: {
    label: 'Conta da Igreja',
    values: {
      aguardando_nrm: 'Aguardando NRM da secretaria',
      precisa_ajuda: 'Precisa de ajuda para criar',
      ativa: 'Conta da Igreja ativa',
    },
  },
  tithingOrientationStatus: {
    label: 'Dízimo e Ofertas',
    values: {
      precisa_orientacao: 'Precisa de orientação para doar o dízimo',
      orientacao_agendada: 'Orientação agendada',
      orientado: 'Orientação sobre dízimo realizada',
    },
  },
  familySearchAccount: {
    label: 'Conta do FamilySearch',
    values: {
      nao_conectada: 'Ainda não conectada',
      apoio_agendado: 'Apoio agendado com consultor',
      conectada: 'Conta conectada',
    },
  },
  templeRecommendStatus: {
    label: 'Recomendação para o Templo',
    values: {
      aguardando_entrevista: 'Aguardando entrevista com bispado',
      entrevista_agendada: 'Entrevista agendada',
      emitida: 'Entrevistado / Recomendação emitida',
    },
  },
  ordinanceCardStatus: {
    label: 'Cartão de Ordenança Familiar',
    values: {
      em_preparacao: 'Em preparação com consultor de THF',
      pronto: 'Cartão de ordenança emitido',
    },
  },
  firstTempleTripStatus: {
    label: 'Primeira Ida ao Templo (15 dias)',
    values: {
      planejando: 'Planejando acompanhante/caravana',
      agendada: 'Data da ida ao templo marcada',
      realizada: '1ª ida ao templo realizada',
    },
  },
  aaronicPriesthoodStatus: {
    label: 'Sacerdócio Aarônico',
    values: {
      aguardando_entrevista: 'Aguardando entrevista com bispado',
      entrevista_agendada: 'Entrevista agendada com bispado',
      entrevistado: 'Já entrevistado (aguardando ordenação)',
      ordenado: 'Já recebeu o Sacerdócio Aarônico',
    },
  },
  melchizedekPriesthoodStatus: {
    label: 'Progressão ao Sacerdócio de Melquisedeque',
    values: {
      aguardando_aaronico: 'Aguardando Sacerdócio Aarônico',
      em_preparacao: 'Recebendo preparação (Quórum de Élderes)',
      entrevistado_bispo: 'Entrevistado pelo Bispo (encaminhado à Estaca)',
      ordenado_elder: 'Entrevistado pela Estaca / Ordenado Élder',
    },
  },
  endowmentStatus: {
    label: 'Preparação para Própria Investidura',
    values: {
      convidar_curso: 'Convidar para curso de preparação',
      em_curso: 'Em curso de preparação',
      entrevista_encaminhada: 'Entrevista encaminhada ao Bispo/Estaca',
      investidura_realizada: 'Investidura realizada',
    },
  },
  callingProgressStatus: {
    label: 'Oportunidade de Servir / Chamado',
    values: {
      aguardando: 'Aguardar momento oportuno',
      sugerir_bispado: 'Sugerir oportunidade ao bispado',
      atribuicao_pontual: 'Designação oferecida',
      chamado_ativo: 'Chamado ativo e atuando',
    },
  },
  callingAssignmentDetail: {
    label: 'Detalhe da designação oferecida',
    values: {},
  },
  seminaryStatus: {
    label: 'Seminário (14–18 anos)',
    values: {
      convidar: 'Convidar para o Seminário',
      matriculado_aguardando: 'Matriculado / aguardando início',
      frequentando: 'Frequentando o Seminário',
      nao_se_aplica: 'Não se aplica no momento',
    },
  },
  instituteStatus: {
    label: 'Instituto de Religião (18–35 anos)',
    values: {
      convidar: 'Convidar para o Instituto',
      inscrito: 'Inscrito no Instituto',
      frequentando: 'Frequentando o Instituto',
      nao_se_aplica: 'Não se aplica no momento',
    },
  },
  wardFriends: {
    label: 'Amizade na Igreja',
    values: {},
  },
  coordinationNotes: {
    label: 'Observação salva',
    values: {},
  },
  coordinationNotesUpdatedAt: {
    label: 'Observação atualizada em',
    values: {},
  },
  milestoneCompletedAt: {
    label: 'Datas de conclusão de marcos únicos',
    values: {},
  },
  updatedAt: {
    label: 'Atualizado em',
    values: {},
  },
};

/**
 * Formata um patch ou registro completo de MemberCovenantProgress em itens legíveis para atas e histórico.
 */
export function formatCovenantMilestoneSummary(
  progress?: Partial<MemberCovenantProgress> | CovenantProgressPatch
): Array<{ key: string; label: string; valueLabel: string; isCompleted: boolean }> {
  if (!progress) return [];
  const effectiveProgress = resolveEffectiveCovenantProgress(undefined, progress);

  const result: Array<{ key: string; label: string; valueLabel: string; isCompleted: boolean }> = [];

  if (Array.isArray(effectiveProgress.wardFriends) && effectiveProgress.wardFriends.length > 0) {
    const names = effectiveProgress.wardFriends.map(f => f.name?.trim()).filter(Boolean);
    if (names.length > 0) {
      result.push({
        key: 'wardFriends',
        label: 'Amizade na Igreja',
        valueLabel: names.join(', '),
        isCompleted: true,
      });
    }
  }

  const orderedKeys: Array<keyof MemberCovenantProgress> = [
    'ministeringStatus',
    'ministeringNames',
    'postBaptismLessonsStatus',
    'churchAccount',
    'tithingOrientationStatus',
    'familySearchAccount',
    'templeRecommendStatus',
    'ordinanceCardStatus',
    'firstTempleTripStatus',
    'aaronicPriesthoodStatus',
    'melchizedekPriesthoodStatus',
    'endowmentStatus',
    'callingProgressStatus',
    'callingAssignmentDetail',
    'seminaryStatus',
    'instituteStatus',
  ];

  const completedValues = new Set([
    'em_contato',
    'concluidas',
    'ativa',
    'orientado',
    'conectada',
    'emitida',
    'pronto',
    'realizada',
    'ordenado',
    'ordenado_elder',
    'investidura_realizada',
    'chamado_ativo',
    'atribuicao_pontual',
    'frequentando',
  ]);

  for (const key of orderedKeys) {
    const rawVal = effectiveProgress[key];
    if (!rawVal || !String(rawVal).trim()) continue;
    const config = COVENANT_MILESTONE_LABELS[key];
    const valueLabel = config?.values[String(rawVal)] || String(rawVal);
    result.push({
      key,
      label: config?.label || String(key),
      valueLabel,
      isCompleted: completedValues.has(String(rawVal)),
    });
  }

  return result;
}

/**
 * Traduz a chave interna de discussão para um rótulo legível em português.
 */
export function formatMissionaryQuestionLabel(key: string): string {
  if (QUESTION_LABEL_MAP[key]) return QUESTION_LABEL_MAP[key];
  const clean = key.replace(/_/g, ' ').trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : key;
}

const ACTION_STATUS_LABEL_MAP: Record<MissionaryCoordinationAction['status'], string> = {
  completed: 'Realizada',
  planned: 'Planejada',
  in_progress: 'Em andamento',
  not_completed: 'Não realizada',
  unverified: 'Não verificada',
  cancelled: 'Cancelada',
  reviewed: 'Revisada',
};

/**
 * Retorna o rótulo amigável em português para o status de uma designação missionária.
 */
export function formatMissionaryActionStatusLabel(
  status: MissionaryCoordinationAction['status']
): string {
  return ACTION_STATUS_LABEL_MAP[status] || status;
}


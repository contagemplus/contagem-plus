import {
  MissionaryGuideBlock,
  MissionaryGuideData,
  MissionaryGuideTopic,
} from '../types';
import { db } from '../storage';
import {
  canEditStakeModuleCard,
  getEffectivePermissionsForUser,
} from './account-permissions';
import { generateId } from '../utils/id';

/**
 * Conteúdo padrão oficial dos 6 tópicos iniciais conforme orientações oficiais da Igreja
 * (Manual Geral 23.4, 23.5 e Pregar Meu Evangelho 13).
 */
export const DEFAULT_MISSIONARY_GUIDE_TOPICS: MissionaryGuideTopic[] = [
  {
    id: 'topic-1-papel-sumo-conselheiro',
    title: 'Qual é o papel do sumo conselheiro?',
    description: 'Instruir e apoiar as presidências dos quóruns e líderes de missão.',
    order: 1,
    icon: 'account_circle',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-1-1',
        type: 'paragraph',
        order: 1,
        text: 'Sob a direção da presidência da estaca, os sumos conselheiros instruem e apoiam as presidências dos quóruns de élderes e os líderes de missão das alas, nas unidades e quóruns de suas designações.',
        isOriginal: true,
      },
      {
        id: 'block-1-2',
        type: 'subtitle',
        order: 2,
        text: 'Na prática, como pode ajudar?',
        isOriginal: true,
      },
      {
        id: 'block-1-3',
        type: 'list',
        order: 3,
        items: [
          'Ajudar os líderes a compreender suas responsabilidades missionárias.',
          'Orientá-los sobre como realizar reuniões semanais eficazes.',
          'Incentivar a participação dos missionários, jovens e organizações.',
          'Acompanhar as necessidades das unidades e oferecer apoio.',
          'Ajudar os líderes a trabalhar em união, respeitando suas responsabilidades.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-1-4',
        type: 'highlight',
        order: 4,
        title: 'Importante',
        text: 'O sumo conselheiro não é responsável por dirigir regularmente a coordenação missionária semanal da ala.\n\nSua função principal é instruir, orientar e fortalecer os líderes locais para que desempenhem suas próprias responsabilidades.',
        isOriginal: true,
      },
      {
        id: 'block-1-5',
        type: 'references',
        order: 5,
        references: [
          {
            source: 'Manual Geral',
            section: '23.5.3',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
  {
    id: 'topic-2-como-funciona-reuniao',
    title: 'Como funciona a reunião de coordenação missionária?',
    description: 'Frequência, formato, quem dirige e participantes convidados.',
    order: 2,
    icon: 'schedule',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-2-1',
        type: 'list',
        order: 1,
        items: [
          'Frequência: Semanal.',
          'Formato: Breve e informal, presencial ou on-line.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-2-2',
        type: 'subtitle',
        order: 2,
        text: 'Quem dirige?',
        isOriginal: true,
      },
      {
        id: 'block-2-3',
        type: 'list',
        order: 3,
        items: [
          'O líder de missão da ala, quando chamado.',
          'Caso não exista, um membro da presidência do quórum de élderes designado para essa responsabilidade.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-2-4',
        type: 'subtitle',
        order: 4,
        text: 'Quem deve ser convidado?',
        isOriginal: true,
      },
      {
        id: 'block-2-5',
        type: 'list',
        order: 5,
        items: [
          'Representantes designados das presidências do quórum de élderes, Sociedade de Socorro e Primária.',
          'Missionários de ala.',
          'Missionários de tempo integral.',
          'Um assistente do quórum de sacerdotes ou, se não houver sacerdotes, o presidente do quórum de mestres ou diáconos.',
          'Uma integrante da presidência da classe das Moças mais velhas.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-2-6',
        type: 'paragraph',
        order: 6,
        text: 'Os participantes contribuem conforme suas designações e as necessidades da unidade.',
        isOriginal: true,
      },
      {
        id: 'block-2-7',
        type: 'subtitle',
        order: 7,
        text: 'Qual é o objetivo?',
        isOriginal: true,
      },
      {
        id: 'block-2-8',
        type: 'paragraph',
        order: 8,
        text: 'Coordenar esforços para ajudar as pessoas que estão sendo ensinadas, os membros novos e os que estão retornando à Igreja a se aproximarem de Jesus Cristo e progredirem no caminho do convênio.',
        isOriginal: true,
      },
      {
        id: 'block-2-9',
        type: 'paragraph',
        order: 9,
        text: 'A reunião não deve se concentrar apenas em números ou relatórios, mas em identificar necessidades e planejar como ajudar as pessoas.',
        isOriginal: true,
      },
      {
        id: 'block-2-10',
        type: 'references',
        order: 10,
        references: [
          {
            source: 'Manual Geral',
            section: '23.4',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
  {
    id: 'topic-3-quais-assuntos-abordados',
    title: 'Quais assuntos devem ser abordados?',
    description: 'Os quatro focos prioritários voltados para as necessidades das pessoas.',
    order: 3,
    icon: 'checklist',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-3-1',
        type: 'paragraph',
        order: 1,
        text: 'A reunião deve considerar quatro assuntos principais, dando prioridade às necessidades das pessoas.',
        isOriginal: true,
      },
      {
        id: 'block-3-2',
        type: 'subtitle',
        order: 2,
        text: '1. Pessoas que estão sendo ensinadas pelos missionários',
        isOriginal: true,
      },
      {
        id: 'block-3-3',
        type: 'questions',
        order: 3,
        items: [
          'Como os membros podem participar das lições?',
          'Quem pode oferecer amizade e acolhimento?',
          'Como ajudar essas pessoas a participar das reuniões e atividades?',
          'De que apoio os missionários precisam nesta semana?',
        ],
        isOriginal: true,
      },
      {
        id: 'block-3-4',
        type: 'subtitle',
        order: 4,
        text: '2. Membros recentemente batizados',
        isOriginal: true,
      },
      {
        id: 'block-3-5',
        type: 'questions',
        order: 5,
        items: [
          'Estão sendo acolhidos e desenvolvendo amizades na ala?',
          'Estão recebendo apoio e oportunidades de servir?',
          'As lições missionárias estão sendo ensinadas novamente?',
          'Como ajudá-los a continuar no caminho do convênio?',
        ],
        isOriginal: true,
      },
      {
        id: 'block-3-5b',
        type: 'subtitle',
        order: 6,
        text: 'Quem faz o quê nos primeiros 15 dias pós-batismo',
        isOriginal: true,
      },
      {
        id: 'block-3-5c',
        type: 'list',
        order: 7,
        items: [
          'Lições pós-batismo (4 lições): Os missionários de tempo integral lideram o reensino, acompanhados por missionários de ala, dupla de ministradores ou amigos membros.',
          'Ministração: Presidências do Quórum de Élderes e da Sociedade de Socorro designam rapidamente irmãos e irmãs ministradores.',
          'Recomendação e Sacerdócio Aarônico (1ª semana): O bispado entrevista membros elegíveis (a partir do ano dos 12 anos) para recomendação de uso limitado e, para homens/rapazes, para o Sacerdócio Aarônico.',
          'Conta da Igreja, FamilySearch, Cartão Familiar e 1ª Ida ao Templo (primeiros 15 dias): Secretário fornece o NRM e o Consultor de Templo e História da Família auxilia na conta, cartão de ordenança e primeira caravana ao templo.',
          'Sacerdócio de Melquisedeque e Chamado: O Quórum de Élderes prepara irmãos adultos (18+) para o Sacerdócio de Melquisedeque e o bispado estende uma oportunidade de servir.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-3-6',
        type: 'subtitle',
        order: 8,
        text: '3. Membros que estão retornando e famílias em que nem todos são membros',
        isOriginal: true,
      },
      {
        id: 'block-3-7',
        type: 'questions',
        order: 7,
        items: [
          'Como demonstrar amizade, amor e apoio?',
          'Que convites ou oportunidades de participação seriam apropriados?',
          'Como os missionários e membros podem trabalhar juntos?',
          'Existe alguma necessidade que os líderes possam ajudar a atender?',
        ],
        isOriginal: true,
      },
      {
        id: 'block-3-8',
        type: 'subtitle',
        order: 8,
        text: '4. Encontrar pessoas para ensinar',
        isOriginal: true,
      },
      {
        id: 'block-3-9',
        type: 'questions',
        order: 9,
        items: [
          'Como incentivar os membros a amar, compartilhar e convidar?',
          'Quais atividades podem envolver amigos e vizinhos?',
          'Como os jovens podem participar do trabalho missionário?',
          'Existem oportunidades naturais de compartilhar o evangelho?',
        ],
        isOriginal: true,
      },
      {
        id: 'block-3-10',
        type: 'highlight',
        order: 10,
        title: 'Orientação prática',
        text: 'Não é necessário dedicar o mesmo tempo a todos os assuntos em todas as reuniões.\n\nA coordenação deve priorizar as necessidades mais importantes daquela semana.',
        isOriginal: true,
      },
      {
        id: 'block-3-11',
        type: 'references',
        order: 11,
        references: [
          {
            source: 'Manual Geral',
            section: '23.4',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por',
            isOfficial: true,
          },
          {
            source: 'Pregar Meu Evangelho',
            section: 'Capítulo 13',
            url: 'https://www.churchofjesuschrist.org/study/manual/preach-my-gospel-2023/21-chapter-13?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
  {
    id: 'topic-4-passo-a-passo-reuniao',
    title: 'Passo a passo para realizar a reunião',
    description: 'Sugestão prática de roteiro de 5 passos para guiar o encontro.',
    order: 4,
    icon: 'format_list_numbered',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-4-1',
        type: 'paragraph',
        order: 1,
        text: 'O roteiro abaixo é uma sugestão prática baseada nas orientações oficiais da Igreja.\n\nO Manual Geral não exige essa sequência exata nem estabelece uma duração específica.',
        isOriginal: true,
      },
      {
        id: 'block-4-2',
        type: 'steps',
        order: 2,
        steps: [
          {
            stepNumber: 1,
            title: '1º — Preparação',
            description:
              'O líder responsável conversa com os missionários, consulta os recursos oficiais de progresso e identifica as necessidades que precisam ser discutidas.',
          },
          {
            stepNumber: 2,
            title: '2º — Abertura e acompanhamento',
            description:
              'Inicia a reunião de forma breve e verifica os compromissos anteriores.\n\nPerguntas úteis:\n• O que foi realizado?\n• O que ainda está pendente?\n• A ação ajudou?\n• Precisamos continuar ou mudar alguma abordagem?',
          },
          {
            stepNumber: 3,
            title: '3º — Discussão das necessidades',
            description:
              'Percorre os assuntos da coordenação, priorizando as pessoas que precisam de apoio naquela semana.',
          },
          {
            stepNumber: 4,
            title: '4º — Definição das ações',
            description:
              'Para cada necessidade que exigir encaminhamento, procurar responder:\n• O que será feito?\n• Quem ficará responsável?\n• Como será realizado?\n• Quando acontecerá?\n• Quem acompanhará o resultado?',
          },
          {
            stepNumber: 5,
            title: '5º — Encerramento',
            description:
              'Confirmar as designações e incentivar os participantes a colocar os planos em prática durante a semana.',
          },
        ],
        isOriginal: true,
      },
      {
        id: 'block-4-3',
        type: 'highlight',
        order: 3,
        title: 'Lembrete',
        text: 'O trabalho mais importante acontece depois da reunião, por meio do serviço, dos convites, da amizade e do acompanhamento das pessoas.',
        isOriginal: true,
      },
      {
        id: 'block-4-4',
        type: 'references',
        order: 4,
        references: [
          {
            source: 'Ideias para as reuniões de coordenação missionária semanais',
            url: 'https://www.churchofjesuschrist.org/study/manual/sharing-the-gospel-resources-for-leaders/02-effective-coordination-with-missionaries?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
  {
    id: 'topic-5-acompanhar-alas',
    title: 'Como o sumo conselheiro pode acompanhar as alas?',
    description: 'Sugestões de acompanhamento e cinco perguntas úteis para orientar as lideranças.',
    order: 5,
    icon: 'support_agent',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-5-1',
        type: 'paragraph',
        order: 1,
        text: 'O sumo conselheiro pode utilizar algumas perguntas práticas em seus contatos e treinamentos com os líderes das unidades.\n\nEssas perguntas são sugestões de acompanhamento, não um relatório adicional exigido pelo Manual Geral.',
        isOriginal: true,
      },
      {
        id: 'block-5-2',
        type: 'subtitle',
        order: 2,
        text: 'Cinco perguntas úteis',
        isOriginal: true,
      },
      {
        id: 'block-5-3',
        type: 'questions',
        order: 3,
        items: [
          '1. A coordenação missionária está acontecendo semanalmente?',
          '2. Os participantes compreendem suas responsabilidades?',
          '3. As reuniões estão concentradas nas necessidades das pessoas?',
          '4. As ações combinadas estão sendo realizadas e acompanhadas?',
          '5. De que orientação ou apoio a unidade precisa?',
        ],
        isOriginal: true,
      },
      {
        id: 'block-5-4',
        type: 'subtitle',
        order: 4,
        text: 'Como o sumo conselheiro pode ajudar?',
        isOriginal: true,
      },
      {
        id: 'block-5-5',
        type: 'list',
        order: 5,
        items: [
          'Oferecer instrução e orientação.',
          'Compartilhar recursos oficiais da Igreja.',
          'Incentivar soluções apropriadas à realidade de cada unidade.',
          'Ajudar os líderes a identificar dificuldades na coordenação.',
          'Encaminhar à presidência da estaca as necessidades que exigirem apoio adicional.',
        ],
        isOriginal: true,
      },
      {
        id: 'block-5-6',
        type: 'highlight',
        order: 6,
        title: 'Importante',
        text: 'Evite transformar o acompanhamento em cobrança de números ou relatórios adicionais.\n\nO objetivo é fortalecer os líderes para que possam cuidar melhor das pessoas.',
        isOriginal: true,
      },
      {
        id: 'block-5-7',
        type: 'references',
        order: 7,
        references: [
          {
            source: 'Manual Geral',
            section: '23.5.2 e 23.5.3',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
  {
    id: 'topic-6-principios-coordenacao-eficaz',
    title: 'Princípios para uma coordenação eficaz',
    description: 'Foco nas pessoas, união entre organizações e acompanhamento na semana.',
    order: 6,
    icon: 'verified',
    visible: true,
    isOriginal: true,
    blocks: [
      {
        id: 'block-6-1',
        type: 'subtitle',
        order: 1,
        text: 'Concentre-se nas pessoas',
        isOriginal: true,
      },
      {
        id: 'block-6-2',
        type: 'paragraph',
        order: 2,
        text: 'O propósito é ajudá-las a se achegarem a Jesus Cristo.',
        isOriginal: true,
      },
      {
        id: 'block-6-3',
        type: 'subtitle',
        order: 3,
        text: 'Planeje ações específicas',
        isOriginal: true,
      },
      {
        id: 'block-6-4',
        type: 'paragraph',
        order: 4,
        text: 'Cada designação deve ter um responsável e um acompanhamento apropriado.',
        isOriginal: true,
      },
      {
        id: 'block-6-5',
        type: 'subtitle',
        order: 5,
        text: 'Envolva os jovens',
        isOriginal: true,
      },
      {
        id: 'block-6-6',
        type: 'paragraph',
        order: 6,
        text: 'Valorize suas ideias e ofereça oportunidades significativas de participação.',
        isOriginal: true,
      },
      {
        id: 'block-6-7',
        type: 'subtitle',
        order: 7,
        text: 'Trabalhe em união',
        isOriginal: true,
      },
      {
        id: 'block-6-8',
        type: 'paragraph',
        order: 8,
        text: 'Incentive a cooperação entre organizações, líderes e missionários.',
        isOriginal: true,
      },
      {
        id: 'block-6-9',
        type: 'subtitle',
        order: 9,
        text: 'Acompanhe durante a semana',
        isOriginal: true,
      },
      {
        id: 'block-6-10',
        type: 'paragraph',
        order: 10,
        text: 'Não espere pela próxima reunião para cumprir os compromissos.',
        isOriginal: true,
      },
      {
        id: 'block-6-11',
        type: 'subtitle',
        order: 11,
        text: 'Respeite a confidencialidade',
        isOriginal: true,
      },
      {
        id: 'block-6-12',
        type: 'paragraph',
        order: 12,
        text: 'Utilize os sistemas oficiais da Igreja para consultar e registrar informações pessoais protegidas.',
        isOriginal: true,
      },
      {
        id: 'block-6-13',
        type: 'highlight',
        order: 13,
        title: 'Lembrete final',
        text: 'Uma coordenação missionária eficaz não é medida pela quantidade de assuntos discutidos, mas pela maneira como os participantes trabalham juntos para abençoar vidas.',
        isOriginal: true,
      },
      {
        id: 'block-6-14',
        type: 'references',
        order: 14,
        references: [
          {
            source: 'Manual Geral',
            section: '23.4',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook/23?lang=por',
            isOfficial: true,
          },
          {
            source: 'Ideias para as reuniões de coordenação missionária semanais',
            url: 'https://www.churchofjesuschrist.org/study/manual/sharing-the-gospel-resources-for-leaders/02-effective-coordination-with-missionaries?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: true,
      },
    ],
  },
];

/**
 * Chave de armazenamento no storage local
 */
export function getMissionaryGuideStorageKey(stakeId: string): string {
  const safeStakeId = (stakeId || 's1').trim();
  return `contagem_plus_missionary_guide_${safeStakeId}`;
}

/**
 * Clona profundamente os tópicos padrão para evitar mutação indesejada
 */
export function cloneDefaultMissionaryGuideTopics(): MissionaryGuideTopic[] {
  return JSON.parse(JSON.stringify(DEFAULT_MISSIONARY_GUIDE_TOPICS));
}

/**
 * Cria um objeto guia padrão para a estaca
 */
export function createDefaultMissionaryGuide(stakeId: string): MissionaryGuideData {
  const safeStakeId = (stakeId || 's1').trim();
  return {
    id: `guide-${safeStakeId}`,
    stakeId: safeStakeId,
    version: 1,
    updatedAt: new Date().toISOString(),
    title: 'Guia de Coordenação Missionária',
    subtitle: 'Orientações para sumos conselheiros e condução das reuniões nas alas.',
    topics: cloneDefaultMissionaryGuideTopics(),
  };
}

/**
 * Obtém o Guia de Coordenação Missionária da Estaca
 */
export function getMissionaryGuide(stakeId: string, store?: any): MissionaryGuideData {
  const safeStakeId = (stakeId || 's1').trim();
  const key = getMissionaryGuideStorageKey(safeStakeId);

  try {
    let raw: string | null = null;
    if (store && typeof store.getItem === 'function') {
      raw = store.getItem(key);
    } else if (typeof window !== 'undefined' && window.localStorage) {
      raw = window.localStorage.getItem(key);
    } else if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      raw = (globalThis as any).localStorage.getItem(key);
    }

    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.topics)) {
        if (!parsed.title || parsed.title === 'Guia Prático de Coordenação Missionária') {
          parsed.title = 'Guia de Coordenação Missionária';
        }
        if (!parsed.subtitle || parsed.subtitle.includes('Orientações fundamentais')) {
          parsed.subtitle = 'Orientações para sumos conselheiros e condução das reuniões nas alas.';
        }
        // Garantir ordenação correta por order
        parsed.topics.sort((a: MissionaryGuideTopic, b: MissionaryGuideTopic) => (a.order || 0) - (b.order || 0));
        return parsed as MissionaryGuideData;
      }
    }
  } catch (err) {
    console.error('Erro ao ler Guia de Coordenação Missionária:', err);
  }

  return createDefaultMissionaryGuide(safeStakeId);
}

/**
 * Salva o Guia de Coordenação Missionária no armazenamento
 */
export function saveMissionaryGuide(
  stakeId: string,
  guide: MissionaryGuideData,
  user?: any,
  store?: any
): MissionaryGuideData {
  const safeStakeId = (stakeId || 's1').trim();
  const key = getMissionaryGuideStorageKey(safeStakeId);

  // Reindexar a ordem dos tópicos para manter sequência natural 1, 2, 3...
  const sanitizedTopics: MissionaryGuideTopic[] = (guide.topics || []).map((t, idx) => ({
    ...t,
    order: idx + 1,
    blocks: (t.blocks || []).map((b, bIdx) => ({
      ...b,
      order: bIdx + 1,
    })),
  }));

  const toSave: MissionaryGuideData = {
    id: guide.id || `guide-${safeStakeId}`,
    stakeId: safeStakeId,
    version: (guide.version || 1) + 1,
    updatedAt: new Date().toISOString(),
    title: guide.title || 'Guia de Coordenação Missionária',
    subtitle: guide.subtitle || 'Orientações para sumos conselheiros e condução das reuniões nas alas.',
    topics: sanitizedTopics,
  };

  try {
    const serialized = JSON.stringify(toSave);
    if (store && typeof store.setItem === 'function') {
      store.setItem(key, serialized);
    } else if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, serialized);
      // Dispara evento para atualização reativa
      window.dispatchEvent(new CustomEvent('contagem_plus_missionary_guide_updated', { detail: { stakeId: safeStakeId } }));
    } else if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      (globalThis as any).localStorage.setItem(key, serialized);
    }
  } catch (err) {
    console.error('Erro ao salvar Guia Prático de Coordenação Missionária:', err);
    throw new Error('Falha ao salvar Guia de Coordenação Missionária');
  }

  return toSave;
}

/**
 * Restaura um tópico original específico para o seu conteúdo padrão de fábrica
 * Mantém intactos os tópicos personalizados criados pelo usuário.
 */
export function resetMissionaryGuideTopic(
  stakeId: string,
  topicId: string,
  store?: any
): MissionaryGuideData {
  const currentGuide = getMissionaryGuide(stakeId, store);
  const defaultTopic = DEFAULT_MISSIONARY_GUIDE_TOPICS.find((t) => t.id === topicId);

  if (!defaultTopic) {
    throw new Error(`Tópico padrão "${topicId}" não encontrado.`);
  }

  const clonedDefault = JSON.parse(JSON.stringify(defaultTopic));

  // Substitui no guia atual
  const topicIdx = currentGuide.topics.findIndex((t) => t.id === topicId);
  if (topicIdx >= 0) {
    // Preserva a posição atual (order) e visibilidade atual caso desejado
    clonedDefault.order = currentGuide.topics[topicIdx].order;
    currentGuide.topics[topicIdx] = clonedDefault;
  } else {
    // Se havia sido removido ou não estava na lista, reinsere
    currentGuide.topics.push(clonedDefault);
  }

  return saveMissionaryGuide(stakeId, currentGuide, undefined, store);
}

/**
 * Restaura todos os tópicos originais (1 a 6) para o conteúdo padrão,
 * preservando com segurança quaisquer tópicos personalizados criados posteriormente.
 */
export function resetAllOriginalMissionaryGuideTopics(
  stakeId: string,
  store?: any
): MissionaryGuideData {
  const currentGuide = getMissionaryGuide(stakeId, store);
  const defaultMap = new Map(DEFAULT_MISSIONARY_GUIDE_TOPICS.map((t) => [t.id, t]));

  // Separar tópicos personalizados criados pelo usuário
  const customTopics = currentGuide.topics.filter((t) => !defaultMap.has(t.id));

  // Tópicos originais restaurados na ordem padrão
  const restoredOriginals = cloneDefaultMissionaryGuideTopics();

  // Junta originais restaurados com tópicos personalizados ao final
  const nextTopics = [...restoredOriginals, ...customTopics];

  currentGuide.topics = nextTopics;
  return saveMissionaryGuide(stakeId, currentGuide, undefined, store);
}

/**
 * Permissão de edição do Guia de Coordenação Missionária:
 * Apenas usuários da Estaca com Acesso Geral (Presidência / Secretariado) e permissão de edição.
 */
export function canManageMissionaryGuide(user: any, stakeId: string): boolean {
  if (!user || user.role !== 'estaca') return false;
  return (
    getEffectivePermissionsForUser(user, stakeId).accessMode === 'geral' &&
    canEditStakeModuleCard(user, 'conselho', 'coordenacao_missionaria', stakeId)
  );
}

/**
 * Busca tópicos por palavra-chave em todos os tópicos e blocos do guia
 */
export function searchMissionaryGuide(
  guide: MissionaryGuideData,
  query: string
): MissionaryGuideTopic[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return guide.topics || [];

  return (guide.topics || []).filter((topic) => {
    if (topic.title && topic.title.toLowerCase().includes(q)) return true;
    if (topic.description && topic.description.toLowerCase().includes(q)) return true;

    for (const block of topic.blocks || []) {
      if (block.text && block.text.toLowerCase().includes(q)) return true;
      if (block.title && block.title.toLowerCase().includes(q)) return true;
      if (Array.isArray(block.items)) {
        for (const item of block.items) {
          if (item && item.toLowerCase().includes(q)) return true;
        }
      }
      if (Array.isArray(block.steps)) {
        for (const s of block.steps) {
          if (s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)) {
            return true;
          }
        }
      }
      if (Array.isArray(block.references)) {
        for (const r of block.references) {
          if (
            (r.title && r.title.toLowerCase().includes(q)) ||
            (r.source && r.source.toLowerCase().includes(q)) ||
            (r.section && r.section.toLowerCase().includes(q)) ||
            (r.url && r.url.toLowerCase().includes(q))
          ) {
            return true;
          }
        }
      }
    }
    return false;
  });
}

/**
 * Busca inteligente com snippets de correspondência
 */
export interface MissionaryGuideSearchResult {
  topicId: string;
  topicTitle: string;
  topicOrder: number;
  matchedSnippets: string[];
}

export function searchMissionaryGuideWithSnippets(
  guide: MissionaryGuideData,
  query: string
): MissionaryGuideSearchResult[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];

  const results: MissionaryGuideSearchResult[] = [];

  for (const topic of guide.topics || []) {
    if (!topic.visible) continue;

    const snippets: string[] = [];

    // Busca no título e descrição do tópico
    if (topic.title.toLowerCase().includes(q)) {
      snippets.push(`Título: ${topic.title}`);
    }
    if (topic.description && topic.description.toLowerCase().includes(q)) {
      snippets.push(`Descrição: ${topic.description}`);
    }

    // Busca dentro dos blocos de conteúdo
    for (const block of topic.blocks || []) {
      if (block.text && block.text.toLowerCase().includes(q)) {
        snippets.push(block.text);
      }
      if (block.title && block.title.toLowerCase().includes(q)) {
        snippets.push(block.title);
      }
      if (Array.isArray(block.items)) {
        for (const item of block.items) {
          if (item && item.toLowerCase().includes(q)) {
            snippets.push(item);
          }
        }
      }
      if (Array.isArray(block.steps)) {
        for (const s of block.steps) {
          if (s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)) {
            snippets.push(`${s.title}: ${s.description}`);
          }
        }
      }
      if (Array.isArray(block.references)) {
        for (const r of block.references) {
          if (
            (r.title && r.title.toLowerCase().includes(q)) ||
            r.source.toLowerCase().includes(q) ||
            (r.section && r.section.toLowerCase().includes(q)) ||
            (r.url && r.url.toLowerCase().includes(q))
          ) {
            snippets.push(`Referência: ${r.title || r.source} ${r.section || ''}`);
          }
        }
      }
    }

    if (snippets.length > 0) {
      results.push({
        topicId: topic.id,
        topicTitle: topic.title,
        topicOrder: topic.order,
        matchedSnippets: snippets.slice(0, 3),
      });
    }
  }

  return results;
}

/**
 * Cria um novo bloco vazio de um determinado tipo
 */
export function createEmptyGuideBlock(
  type: MissionaryGuideBlock['type'],
  order: number = 1
): MissionaryGuideBlock {
  const id = `block-${generateId()}`;

  switch (type) {
    case 'subtitle':
      return { id, type, order, text: 'Novo Subtítulo', isOriginal: false };
    case 'paragraph':
      return { id, type, order, text: '', isOriginal: false };
    case 'list':
      return { id, type, order, items: ['Novo item'], ordered: false, isOriginal: false };
    case 'steps':
      return {
        id,
        type,
        order,
        steps: [
          {
            stepNumber: 1,
            title: '1º — Etapa',
            description: 'Descrição da etapa.',
          },
        ],
        isOriginal: false,
      };
    case 'highlight':
      return { id, type, order, title: 'Importante', text: '', isOriginal: false };
    case 'questions':
      return {
        id,
        type,
        order,
        items: ['Pergunta de acompanhamento...'],
        isOriginal: false,
      };
    case 'references':
      return {
        id,
        type,
        order,
        references: [
          {
            title: 'Manual Geral da Igreja',
            source: 'Manual Geral',
            section: '23.4',
            url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook?lang=por',
            isOfficial: true,
          },
        ],
        isOriginal: false,
      };
    default:
      return { id, type: 'paragraph', order, text: '', isOriginal: false };
  }
}


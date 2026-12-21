'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, FilterChip, Input, MaterialSymbol, StatusChip } from '@/components/design-system';
import {
  countPersonSelectedActions,
  isPersonWeeklyPriority,
  resolvePersonLanguage,
  resolveSuggestedResponsible,
  sortEligiblePeopleByPriority,
  type GuidedEligiblePerson,
  type PersonHistoryTopicItem,
} from '@/lib/services/missionary-guided-service';
import type {
  MemberCovenantProgress,
  MemberWardFriend,
  MissionaryCoordinationAction,
  MissionaryPersonDiscussion,
} from '@/lib/types';
import { PersonGuidancePanel, type PersonGuidanceTopic } from './person-guidance-panel';
import type { WardFriendCandidate } from './ward-friends-picker-dialog';
import type { ActionReviewUpdate } from './missionary-actions-review-section';

export interface MissionaryReturningMembersSectionProps {
  returningMembers: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  effectiveProgressByPerson?: Record<string, MemberCovenantProgress>;
  onUpdateDiscussion: (
    personId: string,
    personName: string,
    category: 'retornando',
    questionKey: string,
    answerValue: string
  ) => void;
  onUpdateMilestone?: (
    personId: string,
    personName: string,
    category: 'retornando',
    field: keyof MemberCovenantProgress,
    value: string | undefined
  ) => void;
  onUpdatePersonNotes?: (
    personId: string,
    personName: string,
    category: 'retornando',
    notes: string
  ) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction> & { topicKey?: string }) => void;
  onDeleteAction?: (actionId: string) => void;
  createdActionsForPerson: Record<string, MissionaryCoordinationAction[]>;
  pendingActionsForPerson?: Record<string, MissionaryCoordinationAction[]>;
  reviewUpdates?: Record<string, ActionReviewUpdate>;
  onUpdateActionReview?: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onViewPersonHistory?: (personId: string) => void;
  wardMembers?: WardFriendCandidate[];
  onUpdateWardFriends?: (
    personId: string,
    personName: string,
    category: 'retornando',
    friends: MemberWardFriend[]
  ) => void;
  onRemoveHistoryItems?: (personId: string, items: PersonHistoryTopicItem[]) => void;
  initialSelectedPersonId?: string | null;
}

const RETURNING_TOPICS: PersonGuidanceTopic[] = [
  {
    key: 'acolhimento',
    title: '1. Acolhimento e Reaproximação',
    icon: 'volunteer_activism',
    questions: [
      {
        questionKey: 'acolhimento',
        prompt: 'Como podemos cultivar amizade genuína e acolhimento sem julgamento?',
        responsibleLabel: p => `Resp.: ${resolvePersonLanguage(p).organizationLabel}`,
        allowMultiple: true,
        exclusiveGroups: [['Acolhido calorosamente', 'Necessita de reaproximação com a ala']],
        options: [
          {
            value: 'Acolhido calorosamente',
            label: p => (p.gender === 'F' ? 'Acolhida calorosamente' : 'Acolhido calorosamente'),
          },
          'Amizades ativas na ala',
          'Necessita de reaproximação com a ala',
          'Visita de amizade no lar',
          'Ouvir necessidades e interesses com carinho',
        ],
        friendPickerTrigger: ans => ans === 'Amizades ativas na ala',
        suggestionCondition: (ans, member) => {
          if (ans === 'Ouvir necessidades e interesses com carinho') {
            return {
              text: `Sugestão: Conversar com carinho para ouvir necessidades e interesses de ${member.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'acolhimento',
                what: `Conversar com carinho para ouvir necessidades de ${member.fullName}`,
                who: resolveSuggestedResponsible(member, 'fellowship'),
                relatedPersonId: member.id,
                relatedPersonName: member.fullName,
                relatedCategory: 'retornando',
              },
            };
          }
          if (ans === 'Necessita de reaproximação com a ala' || ans === 'Visita de amizade no lar') {
            return {
              text: `Sugestão: Visita de amizade e aproximação com ${member.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'acolhimento',
                what: `Visita de amizade e acolhimento com ${member.fullName}`,
                who: resolveSuggestedResponsible(member, 'fellowship'),
                relatedPersonId: member.id,
                relatedPersonName: member.fullName,
                relatedCategory: 'retornando',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'ministracao',
    title: p => `2. ${resolvePersonLanguage(p).ministeringTitle}`,
    icon: 'handshake',
    questions: [
      {
        questionKey: 'ministracao',
        milestoneField: 'ministeringStatus',
        prompt: p => {
          const lang = resolvePersonLanguage(p);
          if (lang.isChild) {
            return 'A família da criança já possui dupla de Ministradores acompanhando com constância?';
          }
          if (lang.isYouth) {
            return 'A família já possui dupla de Ministradores em contato acompanhando o retorno?';
          }
          if (lang.isFemale) {
            return 'A irmã já possui dupla de Ministradoras e uma dupla de Ministradores em contato?';
          }
          if (lang.isMale) {
            return 'O irmão já possui dupla de Ministradores em contato?';
          }
          return 'Já possui dupla de ministração em contato acompanhando o retorno?';
        },
        responsibleLabel: p => resolvePersonLanguage(p).ministeringResponsibleLabel,
        options: [
          { value: 'sem_dupla', label: 'Sem dupla designada' },
          { value: 'designada_sem_contato', label: 'Designada, aguardando contato' },
          { value: 'em_contato', label: 'Em contato ativo', isCompleted: true },
        ],
        optionalTextField: {
          field: 'ministeringNames',
          label: p =>
            resolvePersonLanguage(p).isFemale && resolvePersonLanguage(p).isAdult
              ? 'Nomes das duplas (opcional)'
              : 'Nomes da dupla (opcional)',
          placeholder: p => resolvePersonLanguage(p).ministeringNamesPlaceholder,
          showWhen: val => val === 'designada_sem_contato' || val === 'em_contato',
        },
        suggestionCondition: (ans, member) => {
          if (ans !== 'sem_dupla' && ans !== 'designada_sem_contato') return null;
          const lang = resolvePersonLanguage(member);
          return {
            text: `Sugestão: Coordenar ministração de ${member.fullName.split(' ')[0]} com a presidência responsável`,
            actionInitial: {
              topicKey: 'ministracao',
              what: `Alinhar ${lang.ministeringPhrase} para ${member.fullName}`,
              who: resolveSuggestedResponsible(member, 'ministering'),
              relatedPersonId: member.id,
              relatedPersonName: member.fullName,
              relatedCategory: 'retornando',
            },
          };
        },
      },
    ],
  },
  {
    key: 'convites',
    title: '3. Participação, Convites e Nutrição Espiritual',
    icon: 'celebration',
    questions: [
      {
        questionKey: 'convites',
        prompt: 'Quais convites ou apoios espirituais no lar são mais apropriados no momento?',
        allowMultiple: true,
        exclusiveOptions: ['Sem convite no momento'],
        options: [
          {
            value: 'Convidado para Sacramental',
            label: p => (p.gender === 'F' ? 'Convidada para Sacramental' : 'Convidado para Sacramental'),
          },
          {
            value: 'Convidado para atividade da ala',
            label: p =>
              p.gender === 'F' ? 'Convidada para atividade da ala' : 'Convidado para atividade da ala',
          },
          'Apoiar estudo do Vem, e Segue-Me no lar',
          'Reuniu-se recentemente',
          'Sem convite no momento',
        ],
        suggestionCondition: (ans, member) => {
          if (!ans || ans === 'Sem convite no momento') return null;
          if (ans === 'Apoiar estudo do Vem, e Segue-Me no lar') {
            return {
              text: `Sugestão: Compartilhar estudo do Vem, e Segue-Me no lar com ${member.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'nutricao_espiritual',
                what: `Apoiar estudo do Vem, e Segue-Me no lar com ${member.fullName}`,
                who: resolveSuggestedResponsible(member, 'fellowship'),
                relatedPersonId: member.id,
                relatedPersonName: member.fullName,
                relatedCategory: 'retornando',
              },
            };
          }
          const resolvedAns = ans === 'Convidado para atividade social' ? 'Convidado para atividade da ala' : ans;
          return {
            text: `Sugestão: ${resolvedAns}`,
            actionInitial: {
              topicKey: 'convites',
              what: `${resolvedAns} com ${member.fullName}`,
              who: resolveSuggestedResponsible(member, 'fellowship'),
              relatedPersonId: member.id,
              relatedPersonName: member.fullName,
              relatedCategory: 'retornando',
            },
          };
        },
      },
    ],
  },
  {
    key: 'contato',
    title: '4. Contato e Receptividade',
    icon: 'forum',
    questions: [
      {
        questionKey: 'contato',
        prompt: 'Como foi a receptividade da pessoa e qual a melhor abordagem?',
        options: [
          'Contato positivo e receptivo',
          'Aproximação gradual e respeitosa',
          'Aguardar momento oportuno',
          'Apoio pontual em necessidade específica',
        ],
        suggestionCondition: (ans, member) => {
          if (ans === 'Apoio pontual em necessidade específica') {
            return {
              text: `Sugestão: Organizar apoio pontual para ${member.fullName.split(' ')[0]} com a organização responsável`,
              actionInitial: {
                topicKey: 'contato',
                what: `Prestar apoio pontual à necessidade de ${member.fullName}`,
                who: resolveSuggestedResponsible(member, 'fellowship'),
                relatedPersonId: member.id,
                relatedPersonName: member.fullName,
                relatedCategory: 'retornando',
              },
            };
          }
          if (ans === 'Aproximação gradual e respeitosa') {
            return {
              text: `Sugestão: Manter contato acolhedor e sem pressão com ${member.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'contato',
                what: `Enviar mensagem acolhedora e sem pressão para ${member.fullName}`,
                who: resolveSuggestedResponsible(member, 'fellowship'),
                relatedPersonId: member.id,
                relatedPersonName: member.fullName,
                relatedCategory: 'retornando',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'missionario',
    title: '5. Apoio dos Missionários de Tempo Integral',
    icon: 'badge',
    questions: [
      {
        questionKey: 'apoio_missionario',
        prompt: 'Os missionários podem apoiar a unidade na aproximação ou ensino do lar (especialmente famílias parciais)?',
        responsibleLabel: 'Resp.: Missionários + Ala',
        allowMultiple: true,
        exclusiveOptions: ['Apenas liderança local no momento'],
        options: [
          'Visita conjunta com os missionários',
          'Mensagem acolhedora com os élderes/sisters',
          'Apenas liderança local no momento',
        ],
        suggestionCondition: (ans, member) =>
          ans === 'Visita conjunta com os missionários' ||
          ans === 'Mensagem acolhedora com os élderes/sisters'
            ? {
                text:
                  ans === 'Visita conjunta com os missionários'
                    ? `Sugestão: Visita conjunta com missionários no lar de ${member.fullName.split(' ')[0]}`
                    : `Sugestão: Enviar mensagem acolhedora com os missionários para ${member.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'apoio_missionario',
                  what:
                    ans === 'Visita conjunta com os missionários'
                      ? `Visita conjunta com missionários a ${member.fullName}`
                      : `Mensagem acolhedora com missionários para ${member.fullName}`,
                  who: resolveSuggestedResponsible(member, 'missionaries'),
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
    ],
  },
  {
    key: 'caminho_convenio_retorno',
    title: (p, prog) => {
      const parts: string[] = [];
      if (p.eligibleForTempleBaptistry !== false) parts.push('Templo');
      const showsPriesthood =
        (Boolean(p.eligibleForAaronicPriesthood) &&
          (!p.hasAaronicPriesthood || Boolean(prog?.aaronicPriesthoodStatus))) ||
        Boolean(p.eligibleForMelchizedekPriesthood);
      if (showsPriesthood) parts.push('Sacerdócio');
      parts.push('Serviço');
      if (p.eligibleForSeminary) parts.push('Seminário');
      if (p.eligibleForInstitute) parts.push('Instituto');
      return `6. ${parts.join(', ')}`;
    },
    icon: 'account_balance',
    questions: [
      {
        questionKey: 'recomendacao_templo',
        milestoneField: 'templeRecommendStatus',
        subLabel: 'Recomendação para o Templo e História da Família (renovação / reaproximação):',
        responsibleLabel: 'Resp.: Bispado e Consultor THF',
        visibleWhen: p => p.eligibleForTempleBaptistry !== false,
        options: [
          { value: 'aguardando_entrevista', label: 'Convidar / agendar com bispado' },
          { value: 'entrevista_agendada', label: 'Entrevista agendada' },
          { value: 'emitida', label: 'Recomendação ativa', isCompleted: true },
        ],
        suggestionCondition: (ans, member) =>
          ans === 'aguardando_entrevista'
            ? {
                text: `Sugestão: Convidar e alinhar entrevista para renovação da recomendação de ${member.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'recomendacao_templo',
                  what: `Apoiar ${member.fullName} na preparação para recomendação do templo`,
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
      {
        questionKey: 'sacerdocio_aaronico',
        milestoneField: 'aaronicPriesthoodStatus',
        subLabel: p =>
          p.ageGroup === 'youth'
            ? 'Sacerdócio Aarônico (quóruns dos Rapazes):'
            : 'Sacerdócio Aarônico (para adultos sem ordenação):',
        responsibleLabel: p =>
          p.ageGroup === 'youth'
            ? 'Resp.: Bispado e Rapazes'
            : 'Resp.: Bispado e Quórum de Élderes',
        visibleWhen: (p, prog) =>
          Boolean(p.eligibleForAaronicPriesthood) &&
          (!p.hasAaronicPriesthood || Boolean(prog?.aaronicPriesthoodStatus)),
        options: [
          { value: 'aguardando_entrevista', label: 'Aguardando entrevista com bispado' },
          { value: 'entrevista_agendada', label: 'Entrevista agendada' },
          { value: 'entrevistado', label: 'Já entrevistado (aguardando ordenação)' },
          { value: 'ordenado', label: 'Já recebeu o Sacerdócio Aarônico', isCompleted: true },
        ],
        suggestionCondition: (ans, member) =>
          ans === 'aguardando_entrevista' || ans === 'entrevista_agendada'
            ? {
                text: `Sugestão: Alinhar entrevista do Sacerdócio Aarônico de ${member.fullName.split(' ')[0]} com o bispado`,
                actionInitial: {
                  topicKey: 'sacerdocio_aaronico',
                  what: `Alinhar entrevista de ${member.fullName} para o Sacerdócio Aarônico`,
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
      {
        questionKey: 'sacerdocio_melquisedeque',
        milestoneField: 'melchizedekPriesthoodStatus',
        subLabel: 'Progressão ao Sacerdócio de Melquisedeque (ofício de Élder):',
        responsibleLabel: 'Resp.: Quórum de Élderes → Bispo → Estaca',
        visibleWhen: p => Boolean(p.eligibleForMelchizedekPriesthood),
        options: [
          { value: 'em_preparacao', label: 'Recebendo preparação (Quórum de Élderes)' },
          { value: 'entrevistado_bispo', label: 'Entrevistado pelo Bispo (encaminhado à Estaca)' },
          { value: 'ordenado_elder', label: 'Já é Élder / Ordenado', isCompleted: true },
        ],
        suggestionCondition: (ans, member) =>
          ans === 'em_preparacao'
            ? {
                text: `Sugestão: Acompanhar preparação de ${member.fullName.split(' ')[0]} no Quórum de Élderes`,
                actionInitial: {
                  topicKey: 'sacerdocio_melquisedeque',
                  what: `Acompanhar preparação de ${member.fullName} para o Sacerdócio de Melquisedeque`,
                  who: 'Presidência do Quórum de Élderes',
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
      {
        questionKey: 'chamados',
        milestoneField: 'callingProgressStatus',
        subLabel: 'Oportunidade de servir ou chamado na ala:',
        responsibleLabel: p => `Resp.: Bispado e ${resolvePersonLanguage(p).organizationLabel}`,
        options: [
          { value: 'aguardando', label: 'Aguardar momento oportuno' },
          { value: 'sugerir_bispado', label: 'Sugerir designação ao bispado' },
          { value: 'atribuicao_pontual', label: 'Designação oferecida', isCompleted: true },
          { value: 'chamado_ativo', label: 'Chamado ativo', isCompleted: true },
        ],
        optionalTextField: {
          field: 'callingAssignmentDetail',
          label: 'Qual foi a designação oferecida? (opcional)',
          placeholder: 'Ex.: Oração na Sacramental, recepção na capela, apoio em atividade...',
          showWhen: val => val === 'atribuicao_pontual',
        },
        suggestionCondition: (ans, member) =>
          ans === 'sugerir_bispado'
            ? {
                text: `Sugestão: Sugerir ao bispado oportunidade de serviço para ${member.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'servico',
                  what: `Sugerir ao bispado oportunidade de servir para ${member.fullName}`,
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
      {
        questionKey: 'seminario',
        milestoneField: 'seminaryStatus',
        subLabel: 'Seminário (jovens de 14 a 18 anos — Manual Geral 15.1):',
        responsibleLabel: p =>
          p.gender === 'F'
            ? 'Resp.: Seminário e Moças'
            : p.gender === 'M'
              ? 'Resp.: Seminário e Rapazes'
              : 'Resp.: Seminário',
        visibleWhen: p => Boolean(p.eligibleForSeminary),
        options: [
          { value: 'convidar', label: 'Convidar para o Seminário' },
          {
            value: 'matriculado_aguardando',
            label: p => (p.gender === 'F' ? 'Matriculada / aguardando início' : 'Matriculado / aguardando início'),
          },
          { value: 'frequentando', label: 'Frequentando o Seminário', isCompleted: true },
          { value: 'nao_se_aplica', label: 'Não se aplica no momento' },
        ],
        suggestionCondition: (ans, member) =>
          ans === 'convidar' || ans === 'matriculado_aguardando'
            ? {
                text: `Sugestão: Convidar e apoiar retorno de ${member.fullName.split(' ')[0]} ao Seminário`,
                actionInitial: {
                  topicKey: 'seminario',
                  what: `Convidar e acompanhar ${member.fullName} no Seminário`,
                  who: resolveSuggestedResponsible(member, 'seminary'),
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
      {
        questionKey: 'instituto',
        milestoneField: 'instituteStatus',
        subLabel: 'Instituto de Religião (jovens adultos 18 a 35 anos — Manual Geral 15.2):',
        responsibleLabel: p =>
          p.gender === 'F'
            ? 'Resp.: Instituto e Sociedade de Socorro'
            : p.gender === 'M'
              ? 'Resp.: Instituto e Quórum de Élderes'
              : 'Resp.: Instituto',
        visibleWhen: p => Boolean(p.eligibleForInstitute),
        options: [
          { value: 'convidar', label: 'Convidar para o Instituto' },
          {
            value: 'inscrito',
            label: p => (p.gender === 'F' ? 'Inscrita no Instituto' : 'Inscrito no Instituto'),
          },
          { value: 'frequentando', label: 'Frequentando o Instituto', isCompleted: true },
          { value: 'nao_se_aplica', label: 'Não se aplica no momento' },
        ],
        suggestionCondition: (ans, member) =>
          ans === 'convidar' || ans === 'inscrito'
            ? {
                text: `Sugestão: Convidar ${member.fullName.split(' ')[0]} para o Instituto de Religião`,
                actionInitial: {
                  topicKey: 'instituto',
                  what: `Convidar ${member.fullName} para o Instituto de Religião`,
                  who: resolveSuggestedResponsible(member, 'institute'),
                  relatedPersonId: member.id,
                  relatedPersonName: member.fullName,
                  relatedCategory: 'retornando',
                },
              }
            : null,
      },
    ],
  },
];

export function MissionaryReturningMembersSection({
  returningMembers,
  discussions,
  effectiveProgressByPerson = {},
  onUpdateDiscussion,
  onUpdateMilestone,
  onUpdatePersonNotes,
  onOpenCreateActionDialog,
  onDeleteAction,
  createdActionsForPerson,
  pendingActionsForPerson = {},
  reviewUpdates = {},
  onUpdateActionReview,
  onViewPersonHistory,
  wardMembers = [],
  onUpdateWardFriends,
  onRemoveHistoryItems,
  initialSelectedPersonId,
}: MissionaryReturningMembersSectionProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(initialSelectedPersonId || null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<
    'todos' | 'prioridades' | 'retornou' | 'queda' | 'sem_presenca' | 'familia_mista'
  >('todos');

  useEffect(() => {
    if (initialSelectedPersonId && returningMembers.some(m => m.id === initialSelectedPersonId)) {
      setSelectedMemberId(initialSelectedPersonId);
      setSelectedFilter('todos');
      setSearchQuery('');
    }
  }, [initialSelectedPersonId, returningMembers]);

  const hasPartMemberFamilies = useMemo(
    () => returningMembers.some(m => Boolean(m.isPartMemberFamily)),
    [returningMembers]
  );

  // Filtra, deduplica e ordena por prioridade (não realizadas no topo)
  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const seen = new Set<string>();

    const filtered = returningMembers.filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);

      if (q && !m.fullName.toLowerCase().includes(q)) {
        return false;
      }

      if (selectedFilter === 'prioridades') {
        return isPersonWeeklyPriority(
          m,
          pendingActionsForPerson[m.id]?.length || 0,
          effectiveProgressByPerson[m.id] || m.covenantProgress
        );
      }
      if (selectedFilter === 'retornou') {
        return m.attendanceNotes?.includes('Retornou');
      }
      if (selectedFilter === 'queda') {
        return m.attendanceNotes?.includes('Queda');
      }
      if (selectedFilter === 'sem_presenca') {
        return m.attendanceNotes?.includes('Sem presença');
      }
      if (selectedFilter === 'familia_mista') {
        return Boolean(m.isPartMemberFamily);
      }

      return true;
    });

    return sortEligiblePeopleByPriority(filtered, pendingActionsForPerson, effectiveProgressByPerson);
  }, [returningMembers, searchQuery, selectedFilter, pendingActionsForPerson, effectiveProgressByPerson]);

  const toggleSelectMember = (id: string) => {
    setSelectedMemberId(prev => (prev === id ? null : id));
  };

  const handleSelectNextMember = (nextId: string) => {
    setSelectedMemberId(nextId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        cardRefs.current[nextId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  return (
    <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-5 rounded-2xl shadow-xs">
      {/* Cabeçalho da Seção */}
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              5
            </span>
            <span>Membros Retornando e Famílias Parcialmente Membros ({returningMembers.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Acolhimento respeitoso, dupla de ministradores, caminho do convênio e famílias (Manual Geral 23.4)
          </p>
        </div>
      </div>

      {returningMembers.length > 0 ? (
        <div className="space-y-4">
          {/* Barra de Busca Rápida e Filtros */}
          <div className="space-y-2.5">
            <div className="relative">
              <Input
                placeholder="Buscar por nome do membro..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                iconLeft="search"
                className="text-xs sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <MaterialSymbol name="close" size={18} />
                </button>
              )}
            </div>

            {/* Chips de Filtro Rápido */}
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar membros para acompanhamento">
              {[
                { key: 'todos', label: `Todos (${returningMembers.length})` },
                { key: 'prioridades', label: 'Prioridades da semana' },
                { key: 'retornou', label: 'Retornaram recentemente' },
                { key: 'queda', label: 'Queda recente' },
                { key: 'sem_presenca', label: 'Sem presença recente' },
                ...(hasPartMemberFamilies
                  ? [{ key: 'familia_mista', label: 'Famílias parcialmente membros' }]
                  : []),
              ].map(f => (
                <FilterChip
                  key={f.key}
                  label={f.label}
                  isSelected={selectedFilter === f.key}
                  onClick={() => setSelectedFilter(f.key as any)}
                  className="min-h-[44px]"
                />
              ))}
            </div>
          </div>

          {/* Lista de Membros Filtrada */}
          {filteredMembers.length > 0 ? (
            <div className="space-y-2.5">
              {filteredMembers.map((member, index) => {
                const isExpanded = selectedMemberId === member.id;
                const currentDiscussion = discussions[member.id];
                const effectiveProgress = effectiveProgressByPerson[member.id] || member.covenantProgress;
                const hasDiscussed = Boolean(
                  currentDiscussion &&
                    (Object.values(currentDiscussion.answers || {}).some(v => Boolean(v && v.trim())) ||
                      Boolean(currentDiscussion.notes?.trim()) ||
                      Boolean(
                        currentDiscussion.covenantProgressPatch &&
                          Object.keys(currentDiscussion.covenantProgressPatch).length > 0
                      ))
                );
                const actions = createdActionsForPerson[member.id] || [];
                const selectionCounts = countPersonSelectedActions(currentDiscussion, actions.length);
                const pendingList = pendingActionsForPerson[member.id] || [];
                const notCompletedCount = pendingList.filter(
                  a => (reviewUpdates[a.id]?.status || a.status) === 'not_completed'
                ).length;
                const otherPendingCount = pendingList.length - notCompletedCount;
                const nextMember = index + 1 < filteredMembers.length ? filteredMembers[index + 1] : null;

                return (
                  <div
                    key={member.id}
                    ref={el => {
                      cardRefs.current[member.id] = el;
                    }}
                    className={`scroll-mt-24 rounded-2xl border transition-all overflow-hidden ${
                      isExpanded
                        ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/50 shadow-xs'
                        : notCompletedCount > 0
                          ? 'border-error-border bg-error-container/15 hover:border-error'
                          : 'border-outline-variant/40 bg-surface-container-lowest hover:border-outline'
                    }`}
                  >
                    {/* Linha do Membro */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleSelectMember(member.id)}
                      className="w-full p-3.5 sm:p-4 min-h-[56px] cursor-pointer flex items-center justify-between gap-3 select-none text-left hover:bg-surface-container-low/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-full bg-attention-container text-on-attention-container flex items-center justify-center shrink-0">
                          <MaterialSymbol name="favorite" size={20} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                              {member.fullName}
                            </span>
                            {member.isPartMemberFamily && (
                              <StatusChip size="sm" variant="primary" label="Família mista" />
                            )}
                            {notCompletedCount > 0 && (
                              <StatusChip
                                size="sm"
                                variant="error"
                                icon="priority_high"
                                label={`${notCompletedCount} não realizada${notCompletedCount > 1 ? 's' : ''}`}
                              />
                            )}
                            {otherPendingCount > 0 && (
                              <StatusChip
                                size="sm"
                                variant="warning"
                                label={`${otherPendingCount} ${otherPendingCount === 1 ? 'pendência' : 'pendências'}`}
                              />
                            )}
                            {actions.length > 0 && (
                              <StatusChip
                                size="sm"
                                variant="primary"
                                icon="task_alt"
                                label={`${actions.length} ${actions.length === 1 ? 'designação' : 'designações'}`}
                              />
                            )}
                            {selectionCounts.selectedTopicsCount > 0 ? (
                              <StatusChip
                                size="sm"
                                variant="success"
                                icon="check"
                                label={`${selectionCounts.selectedTopicsCount} ${
                                  selectionCounts.selectedTopicsCount === 1
                                    ? 'ação selecionada'
                                    : 'ações selecionadas'
                                }`}
                              />
                            ) : hasDiscussed ? (
                              <StatusChip size="sm" variant="success" icon="check" label="Atualizado" />
                            ) : null}
                          </div>

                          <p className="text-xs text-on-surface-variant truncate mt-0.5">
                            {member.attendanceNotes || 'Apoio e acolhimento da unidade'}
                          </p>
                        </div>
                      </div>

                      <MaterialSymbol
                        name="expand_more"
                        size={22}
                        className={`text-on-surface-variant shrink-0 transition-transform motion-reduce:transition-none ${
                          isExpanded ? 'rotate-180 text-primary' : ''
                        }`}
                      />
                    </button>

                    {/* Conteúdo Expandido Focado */}
                    {isExpanded && (
                      <div className="p-3.5 sm:p-5 pt-3 border-t border-outline-variant/25 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                          <span className="font-bold text-xs uppercase tracking-wider text-primary">
                            Apoio e Acompanhamento
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCreateActionDialog({
                                topicKey: 'acolhimento',
                                what: `Acolhimento com ${member.fullName}`,
                                relatedPersonId: member.id,
                                relatedPersonName: member.fullName,
                                relatedCategory: 'retornando',
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 w-full sm:w-auto"
                          >
                            <MaterialSymbol name="add_task" size={18} />
                            <span>Nova ação para {member.fullName.split(' ')[0]}</span>
                          </button>
                        </div>

                        <PersonGuidancePanel
                          person={member}
                          category="retornando"
                          topics={RETURNING_TOPICS}
                          discussion={currentDiscussion}
                          effectiveProgress={effectiveProgress}
                          createdActions={actions}
                          pendingActionsForPerson={pendingActionsForPerson[member.id] || []}
                          reviewUpdates={reviewUpdates}
                          onUpdateActionReview={onUpdateActionReview}
                          onUpdateDiscussion={onUpdateDiscussion}
                          onUpdateMilestone={onUpdateMilestone}
                          onUpdatePersonNotes={onUpdatePersonNotes}
                          onOpenCreateActionDialog={onOpenCreateActionDialog}
                          onDeleteAction={onDeleteAction}
                          onViewPersonHistory={onViewPersonHistory}
                          wardMembers={wardMembers}
                          onUpdateWardFriends={onUpdateWardFriends}
                          onRemoveHistoryItems={onRemoveHistoryItems}
                          onNextPerson={
                            nextMember ? () => handleSelectNextMember(nextMember.id) : undefined
                          }
                          nextPersonName={nextMember?.fullName}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center p-5 bg-surface-container-low/40 rounded-xl border border-outline-variant/25">
              <p className="text-xs font-semibold text-on-surface-variant">
                Nenhum membro encontrado com o filtro &ldquo;{searchQuery || selectedFilter}&rdquo;.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center p-6 bg-surface-container-low/50 rounded-2xl border border-outline-variant/25 space-y-2">
          <div className="w-12 h-12 rounded-full bg-attention-container text-on-attention-container flex items-center justify-center mx-auto">
            <MaterialSymbol name="favorite" size={26} />
          </div>
          <p className="text-sm font-bold text-on-surface">Nenhuma necessidade identificada no momento</p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto leading-relaxed">
            Membros que retornaram recentemente, que necessitam de apoio de frequência ou de famílias parcialmente membros aparecerão aqui automaticamente.
          </p>
        </div>
      )}
    </Card>
  );
}

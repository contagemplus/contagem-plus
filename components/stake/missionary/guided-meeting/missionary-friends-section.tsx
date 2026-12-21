'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, FilterChip, Input, MaterialSymbol, StatusChip, Switch } from '@/components/design-system';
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

export interface MissionaryFriendsSectionProps {
  friends: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  effectiveProgressByPerson?: Record<string, MemberCovenantProgress>;
  onUpdateDiscussion: (
    personId: string,
    personName: string,
    category: 'amigo',
    questionKey: string,
    answerValue: string
  ) => void;
  onUpdateMilestone?: (
    personId: string,
    personName: string,
    category: 'amigo',
    field: keyof MemberCovenantProgress,
    value: string | undefined
  ) => void;
  onUpdateFriendInfo?: (
    personId: string,
    personName: string,
    updates: { beingTaughtByMissionaries?: boolean; targetBaptismDate?: string }
  ) => void;
  onUpdatePersonNotes?: (
    personId: string,
    personName: string,
    category: 'amigo',
    notes: string
  ) => void;
  onOpenCreateActionDialog: (initial?: Partial<MissionaryCoordinationAction> & { topicKey?: string }) => void;
  onDeleteAction?: (actionId: string) => void;
  createdActionsForPerson: Record<string, MissionaryCoordinationAction[]>;
  pendingActionsForPerson?: Record<string, MissionaryCoordinationAction[]>;
  reviewUpdates?: Record<string, ActionReviewUpdate>;
  onUpdateActionReview?: (actionId: string, update: Partial<ActionReviewUpdate>) => void;
  onOpenAddFriend?: () => void;
  onViewPersonHistory?: (personId: string) => void;
  wardMembers?: WardFriendCandidate[];
  onUpdateWardFriends?: (
    personId: string,
    personName: string,
    category: 'amigo',
    friends: MemberWardFriend[]
  ) => void;
  onRemoveHistoryItems?: (personId: string, items: PersonHistoryTopicItem[]) => void;
  initialSelectedPersonId?: string | null;
}

const FRIEND_TOPICS: PersonGuidanceTopic[] = [
  {
    key: 'amizades',
    title: '1. Amizades e Acolhimento',
    icon: 'group',
    questions: [
      {
        questionKey: 'amizades',
        prompt: 'Como podemos ajudar essa pessoa a desenvolver amizades genuínas e sentir-se acolhida?',
        responsibleLabel: 'Resp.: Líder de Missão / Organização',
        allowMultiple: true,
        exclusiveGroups: [['Vínculo forte com membros', 'Amizades em desenvolvimento', 'Precisa de acolhimento e amizades']],
        options: [
          'Vínculo forte com membros',
          'Amizades em desenvolvimento',
          'Precisa de acolhimento e amizades',
          'Designar família para acompanhar',
        ],
        friendPickerTrigger: ans =>
          ans === 'Vínculo forte com membros' || ans === 'Amizades em desenvolvimento',
        suggestionCondition: (ans, person) =>
          ans === 'Precisa de acolhimento e amizades' ||
          ans === 'Designar família para acompanhar' ||
          ans === 'Designar família anfitriã'
            ? {
                text: `Sugestão: Convidar uma família da ala para acompanhar ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'amizades',
                  what:
                    ans === 'Designar família para acompanhar' || ans === 'Designar família anfitriã'
                      ? `Designar uma família da ala para acompanhar ${person.fullName}`
                      : `Acolhimento e amizade com ${person.fullName}`,
                  who: resolveSuggestedResponsible(person, 'fellowship'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'amigo',
                },
              }
            : null,
      },
    ],
  },
  {
    key: 'participacao',
    title: '2. Participação nas Reuniões e Atividades',
    icon: 'church',
    questions: [
      {
        questionKey: 'presenca',
        prompt: 'Existe alguma dificuldade prática para participar das reuniões dominicais?',
        responsibleLabel: p => `Resp.: ${resolvePersonLanguage(p).organizationLabel}`,
        allowMultiple: true,
        exclusiveGroups: [['Frequente na Sacramental', 'Participa ocasionalmente', 'Não tem comparecido']],
        options: [
          'Frequente na Sacramental',
          'Participa ocasionalmente',
          'Não tem comparecido',
          'Precisa de carona / transporte',
          {
            value: 'Convidado para este domingo',
            label: p => (p.gender === 'F' ? 'Convidada para este domingo' : 'Convidado para este domingo'),
          },
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'Precisa de carona / transporte') {
            return {
              text: `Sugestão: Oferecer carona no domingo para ${person.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'participacao',
                what: `Oferecer carona no domingo para ${person.fullName}`,
                how: 'Carona no domingo para a Sacramental',
                who: resolveSuggestedResponsible(person, 'transport'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          if (ans === 'Não tem comparecido') {
            return {
              text: `Sugestão: Fazer contato acolhedor e convidar ${person.fullName.split(' ')[0]} para este domingo`,
              actionInitial: {
                topicKey: 'participacao',
                what: `Convidar ${person.fullName} para a Reunião Sacramental`,
                who: resolveSuggestedResponsible(person, 'fellowship'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          if (ans === 'Convidado para este domingo') {
            return {
              text: `Sugestão: Recepcionar ${person.fullName.split(' ')[0]} na capela neste domingo`,
              actionInitial: {
                topicKey: 'participacao',
                what: `Recepcionar e acompanhar ${person.fullName} na Reunião Sacramental`,
                how: 'Recepção e acolhimento no domingo',
                who: resolveSuggestedResponsible(person, 'fellowship'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'licoes',
    title: '3. Ensino Missionário e Apoio de Membros',
    icon: 'auto_stories',
    questions: [
      {
        questionKey: 'licoes_membro',
        prompt: 'Os missionários precisam do apoio de algum membro para as lições?',
        responsibleLabel: 'Resp.: Missionários + Membros',
        options: [
          'Membro sempre presente nas lições',
          'Sem membro presente recentemente',
          'Escalar membro para a próxima lição',
          'Alinhar horário com os missionários',
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'Escalar membro para a próxima lição' || ans === 'Sem membro presente recentemente') {
            return {
              text: `Sugestão: Acompanhar os missionários na lição com ${person.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'licoes',
                what: `Acompanhar lição missionária com ${person.fullName}`,
                who: 'Missionários da Ala',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          if (ans === 'Alinhar horário com os missionários') {
            return {
              text: `Sugestão: Confirmar dia e horário da próxima lição com ${person.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'licoes',
                what: `Alinhar horário da próxima lição com ${person.fullName}`,
                who: resolveSuggestedResponsible(person, 'missionaries'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'convites',
    title: p => {
      if (p.eligibleForSeminary && p.eligibleForInstitute) {
        return '4. Convites, Integração, Seminário e Instituto';
      }
      if (p.eligibleForSeminary) return '4. Convites, Integração e Seminário';
      if (p.eligibleForInstitute) return '4. Convites, Integração e Instituto';
      return '4. Convites e Oportunidades de Integração';
    },
    icon: 'celebration',
    questions: [
      {
        questionKey: 'convites',
        prompt: 'Oportunidades de convite para reuniões, atividades ou lares de membros:',
        allowMultiple: true,
        exclusiveOptions: ['Sem convite no momento'],
        options: [
          'Convidar para Reunião Sacramental',
          'Convidar para atividade da ala',
          'Almoço ou lanche no lar de membros',
          'Sem convite no momento',
        ],
        suggestionCondition: (ans, person) =>
          ans && ans !== 'Sem convite no momento'
            ? {
                text: `Sugestão: ${ans}`,
                actionInitial: {
                  topicKey: 'convites',
                  what: `${ans} (${person.fullName.split(' ')[0]})`,
                  who: resolveSuggestedResponsible(person, 'fellowship'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'amigo',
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
        suggestionCondition: (ans, person) =>
          ans === 'convidar' || ans === 'matriculado_aguardando'
            ? {
                text: `Sugestão: Apresentar a liderança do Seminário e convidar ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'seminario',
                  what:
                    ans === 'convidar'
                      ? `Convidar ${person.fullName} e os pais para o Seminário`
                      : `Acompanhar ingresso de ${person.fullName} na classe do Seminário`,
                  who: resolveSuggestedResponsible(person, 'seminary'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'amigo',
                },
              }
            : null,
      },
      {
        questionKey: 'instituto',
        milestoneField: 'instituteStatus',
        subLabel: 'Instituto de Religião (18 a 35 anos — Manual Geral 15.2):',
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
        suggestionCondition: (ans, person) =>
          ans === 'convidar' || ans === 'inscrito'
            ? {
                text: `Sugestão: Convidar ${person.fullName.split(' ')[0]} para aula ou atividade do Instituto`,
                actionInitial: {
                  topicKey: 'instituto',
                  what: `Convidar ${person.fullName} para o Instituto de Religião`,
                  who: resolveSuggestedResponsible(person, 'institute'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'amigo',
                },
              }
            : null,
      },
    ],
  },
  {
    key: 'batismo_preparacao',
    title: '5. Progresso para o Batismo e Confirmação',
    icon: 'water_drop',
    questions: [
      {
        questionKey: 'batismo_preparacao',
        prompt: 'Em que etapa a pessoa se encontra no caminho do convênio em direção ao batismo?',
        responsibleLabel: p => `Resp.: Missionários e ${resolvePersonLanguage(p).organizationLabel}`,
        options: [
          'Preparando-se com data batismal',
          'Progredindo nas lições',
          'Superando dúvidas ou desafios',
          'Apenas visitando no momento',
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'Preparando-se com data batismal') {
            return {
              text: `Sugestão: Apoiar ${person.fullName.split(' ')[0]} na preparação batismal`,
              actionInitial: {
                topicKey: 'batismo_preparacao',
                what: `Organizar apoio aos preparativos batismais de ${person.fullName}`,
                who: resolveSuggestedResponsible(person, 'missionaries'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          if (ans === 'Superando dúvidas ou desafios') {
            return {
              text: `Sugestão: Apoiar ${person.fullName.split(' ')[0]} nas dúvidas ou desafios com acolhimento`,
              actionInitial: {
                topicKey: 'duvidas_desafios',
                what: `Apoiar ${person.fullName} nas dúvidas e desafios junto aos missionários`,
                who: resolveSuggestedResponsible(person, 'fellowship'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'amigo',
              },
            };
          }
          return null;
        },
      },
    ],
  },
];

export function MissionaryFriendsSection({
  friends,
  discussions,
  effectiveProgressByPerson = {},
  onUpdateDiscussion,
  onUpdateMilestone,
  onUpdateFriendInfo,
  onUpdatePersonNotes,
  onOpenCreateActionDialog,
  onDeleteAction,
  createdActionsForPerson,
  pendingActionsForPerson = {},
  reviewUpdates = {},
  onUpdateActionReview,
  onOpenAddFriend,
  onViewPersonHistory,
  wardMembers = [],
  onUpdateWardFriends,
  onRemoveHistoryItems,
  initialSelectedPersonId,
}: MissionaryFriendsSectionProps) {
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(
    initialSelectedPersonId || null
  );
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [friendFilter, setFriendFilter] = useState<'todos' | 'prioridades' | 'ensinados' | 'acompanhados'>('todos');

  useEffect(() => {
    if (initialSelectedPersonId && friends.some(f => f.id === initialSelectedPersonId)) {
      setSelectedFriendId(initialSelectedPersonId);
      setFriendFilter('todos');
      setSearchQuery('');
    }
  }, [initialSelectedPersonId, friends]);

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = friends.filter(f => {
      if (q && !f.fullName.toLowerCase().includes(q)) return false;
      if (friendFilter === 'prioridades') {
        return isPersonWeeklyPriority(
          f,
          pendingActionsForPerson[f.id]?.length || 0,
          effectiveProgressByPerson[f.id] || f.covenantProgress
        );
      }
      if (friendFilter === 'ensinados') {
        return Boolean(f.friendInfo?.beingTaughtByMissionaries);
      }
      if (friendFilter === 'acompanhados') {
        const d = discussions[f.id];
        const hasDisc = Boolean(
          d &&
            (Object.values(d.answers || {}).some(v => Boolean(v && v.trim())) ||
              Boolean(d.notes?.trim()) ||
              Boolean(d.friendUpdates) ||
              Boolean(d.covenantProgressPatch && Object.keys(d.covenantProgressPatch).length > 0))
        );
        return hasDisc || (createdActionsForPerson[f.id]?.length || 0) > 0;
      }
      return true;
    });

    return sortEligiblePeopleByPriority(base, pendingActionsForPerson, effectiveProgressByPerson);
  }, [friends, searchQuery, friendFilter, discussions, createdActionsForPerson, pendingActionsForPerson, effectiveProgressByPerson]);

  const toggleSelectFriend = (id: string) => {
    setSelectedFriendId(prev => (prev === id ? null : id));
  };

  const handleSelectNextFriend = (nextId: string) => {
    setSelectedFriendId(nextId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        cardRefs.current[nextId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  return (
    <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-5 rounded-2xl shadow-xs">
      {/* Cabeçalho da Seção */}
      <div className="pb-2 border-b border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              3
            </span>
            <span>Amigos da Igreja ({friends.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Pessoas sendo ensinadas ou acolhidas pela ala em sua caminhada rumo ao convênio
          </p>
        </div>

        {onOpenAddFriend && (
          <button
            type="button"
            onClick={onOpenAddFriend}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary-container hover:bg-primary-container/80 text-on-primary-container border border-primary/25 text-xs font-bold transition cursor-pointer select-none active:scale-95 w-full sm:w-auto shrink-0"
          >
            <MaterialSymbol name="person_add" size={18} />
            <span>Adicionar amigo da Igreja</span>
          </button>
        )}
      </div>

      {friends.length > 0 ? (
        <div className="space-y-4">
          {/* Busca e Filtros */}
          <div className="space-y-2.5">
            {friends.length > 4 && (
              <div className="relative">
                <Input
                  placeholder="Buscar amigo da Igreja pelo nome..."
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
            )}

            {friends.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar amigos da Igreja">
                <FilterChip
                  label={`Todos (${friends.length})`}
                  isSelected={friendFilter === 'todos'}
                  onClick={() => setFriendFilter('todos')}
                  className="min-h-[44px]"
                />
                <FilterChip
                  label="Prioridades da semana"
                  isSelected={friendFilter === 'prioridades'}
                  onClick={() => setFriendFilter('prioridades')}
                  className="min-h-[44px]"
                />
                <FilterChip
                  label="Sendo ensinados"
                  isSelected={friendFilter === 'ensinados'}
                  onClick={() => setFriendFilter('ensinados')}
                  className="min-h-[44px]"
                />
                <FilterChip
                  label="Com apontamento hoje"
                  isSelected={friendFilter === 'acompanhados'}
                  onClick={() => setFriendFilter('acompanhados')}
                  className="min-h-[44px]"
                />
              </div>
            )}
          </div>

          {/* Lista Acordeão Vertical (Consistente com Recém-Batizados e Retornando) */}
          {filteredFriends.length > 0 ? (
            <div className="space-y-3">
              {filteredFriends.map((friend, index) => {
                const isExpanded = selectedFriendId === friend.id;
                const currentDiscussion = discussions[friend.id];
                const upd = currentDiscussion?.friendUpdates;
                const effectiveFriend: GuidedEligiblePerson = upd
                  ? {
                      ...friend,
                      friendInfo: {
                        ...(friend.friendInfo || {}),
                        ...(upd.beingTaughtByMissionaries !== undefined
                          ? { beingTaughtByMissionaries: upd.beingTaughtByMissionaries }
                          : {}),
                        ...(upd.targetBaptismDate !== undefined
                          ? { targetBaptismDate: upd.targetBaptismDate || undefined }
                          : {}),
                      },
                    }
                  : friend;

                const effectiveProgress = effectiveProgressByPerson[friend.id] || friend.covenantProgress;
                const hasDiscussed = Boolean(
                  currentDiscussion &&
                    (Object.values(currentDiscussion.answers || {}).some(v => Boolean(v && v.trim())) ||
                      Boolean(currentDiscussion.notes?.trim()) ||
                      Boolean(currentDiscussion.friendUpdates) ||
                      Boolean(
                        currentDiscussion.covenantProgressPatch &&
                          Object.keys(currentDiscussion.covenantProgressPatch).length > 0
                      ))
                );
                const actions = createdActionsForPerson[friend.id] || [];
                const selectionCounts = countPersonSelectedActions(currentDiscussion, actions.length);
                const pendingList = pendingActionsForPerson[friend.id] || [];
                const notCompletedCount = pendingList.filter(
                  a => (reviewUpdates[a.id]?.status || a.status) === 'not_completed'
                ).length;
                const otherPendingCount = pendingList.length - notCompletedCount;
                const nextFriend =
                  index + 1 < filteredFriends.length ? filteredFriends[index + 1] : null;

                return (
                  <div
                    key={friend.id}
                    ref={el => {
                      cardRefs.current[friend.id] = el;
                    }}
                    className={`scroll-mt-24 rounded-2xl border transition-all overflow-hidden ${
                      isExpanded
                        ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/50 shadow-xs'
                        : notCompletedCount > 0
                          ? 'border-error-border bg-error-container/15 hover:border-error'
                          : 'border-outline-variant/40 bg-surface-container-lowest hover:border-outline'
                    }`}
                  >
                    {/* Cabeçalho clicável */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleSelectFriend(friend.id)}
                      className="w-full p-3.5 sm:p-4 min-h-[56px] cursor-pointer flex items-center justify-between gap-3 select-none text-left hover:bg-surface-container-low/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-xs shrink-0">
                          {friend.fullName.slice(0, 2).toUpperCase()}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                              {friend.fullName}
                            </span>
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
                                label={`${otherPendingCount} pend.`}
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
                            {effectiveFriend.friendInfo?.targetBaptismDate
                              ? `Meta batismal: ${effectiveFriend.friendInfo.targetBaptismDate}`
                              : effectiveFriend.friendInfo?.invitedByName
                                ? `${effectiveFriend.gender === 'F' ? 'Convidada por' : 'Convidado por'}: ${effectiveFriend.friendInfo.invitedByName}`
                                : effectiveFriend.friendInfo?.beingTaughtByMissionaries
                                  ? 'Recebendo lições dos missionários'
                                  : resolvePersonLanguage(effectiveFriend).friendTitle}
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

                    {/* Ficha expandida */}
                    {isExpanded && (
                      <div className="p-3.5 sm:p-5 pt-3 border-t border-outline-variant/25 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                          <span className="font-bold text-xs uppercase tracking-wider text-primary">
                            Acompanhamento de Amigo da Igreja
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCreateActionDialog({
                                topicKey: 'amizades',
                                what: `Acolhimento com ${effectiveFriend.fullName}`,
                                who: resolveSuggestedResponsible(effectiveFriend, 'fellowship'),
                                relatedPersonId: effectiveFriend.id,
                                relatedPersonName: effectiveFriend.fullName,
                                relatedCategory: 'amigo',
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 w-full sm:w-auto"
                          >
                            <MaterialSymbol name="add_task" size={18} />
                            <span>Nova ação para {effectiveFriend.fullName.split(' ')[0]}</span>
                          </button>
                        </div>

                        <PersonGuidancePanel
                          person={effectiveFriend}
                          category="amigo"
                          topics={FRIEND_TOPICS}
                          discussion={currentDiscussion}
                          effectiveProgress={effectiveProgress}
                          createdActions={actions}
                          pendingActionsForPerson={pendingList}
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
                            nextFriend ? () => handleSelectNextFriend(nextFriend.id) : undefined
                          }
                          nextPersonName={nextFriend?.fullName}
                          extraTopSlot={
                            onUpdateFriendInfo ? (
                              <div className="p-3 rounded-xl bg-surface border border-outline-variant/40 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                                <Switch
                                  label="Sendo ensinado pelos missionários"
                                  checked={Boolean(effectiveFriend.friendInfo?.beingTaughtByMissionaries)}
                                  onCheckedChange={checked =>
                                    onUpdateFriendInfo(effectiveFriend.id, effectiveFriend.fullName, {
                                      beingTaughtByMissionaries: checked,
                                    })
                                  }
                                />
                                <Input
                                  label="Meta batismal prevista"
                                  type="date"
                                  value={effectiveFriend.friendInfo?.targetBaptismDate || ''}
                                  onChange={e =>
                                    onUpdateFriendInfo(effectiveFriend.id, effectiveFriend.fullName, {
                                      targetBaptismDate: e.target.value,
                                    })
                                  }
                                />
                              </div>
                            ) : null
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant py-2">
              Nenhum amigo corresponde ao filtro selecionado.
            </p>
          )}
        </div>
      ) : (
        <div className="text-center p-6 bg-surface-container-low/50 rounded-2xl border border-outline-variant/25 space-y-2.5">
          <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center mx-auto">
            <MaterialSymbol name="person_search" size={26} />
          </div>
          <p className="text-sm font-bold text-on-surface">Nenhum Amigo da Igreja registrado na unidade</p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto leading-relaxed">
            Quando pessoas estiverem sendo ensinadas pelos missionários ou registradas como visitantes, aparecerão automaticamente aqui.
          </p>
          {onOpenAddFriend && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenAddFriend}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-primary text-on-primary text-xs font-bold shadow-2xs hover:bg-primary-hover transition cursor-pointer active:scale-95"
              >
                <MaterialSymbol name="person_add" size={18} />
                <span>Adicionar amigo da Igreja</span>
              </button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

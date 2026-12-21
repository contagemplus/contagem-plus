'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, FilterChip, MaterialSymbol, StatusChip } from '@/components/design-system';
import {
  computeConvertMilestoneStats,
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

export interface MissionaryRecentConvertsSectionProps {
  recentConverts: GuidedEligiblePerson[];
  secondYearConverts?: GuidedEligiblePerson[];
  discussions: Record<string, MissionaryPersonDiscussion>;
  effectiveProgressByPerson?: Record<string, MemberCovenantProgress>;
  onUpdateDiscussion: (
    personId: string,
    personName: string,
    category: 'novo_membro',
    questionKey: string,
    answerValue: string
  ) => void;
  onUpdateMilestone?: (
    personId: string,
    personName: string,
    category: 'novo_membro',
    field: keyof MemberCovenantProgress,
    value: string | undefined
  ) => void;
  onUpdatePersonNotes?: (
    personId: string,
    personName: string,
    category: 'novo_membro',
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
    category: 'novo_membro',
    friends: MemberWardFriend[]
  ) => void;
  onRemoveHistoryItems?: (personId: string, items: PersonHistoryTopicItem[]) => void;
  initialSelectedPersonId?: string | null;
}

const CONVERT_TOPICS: PersonGuidanceTopic[] = [
  {
    key: 'integracao',
    title: '1. Integração, Frequência e Amizades',
    icon: 'group',
    questions: [
      {
        questionKey: 'amizades',
        prompt: 'Como está a frequência sacramental e o vínculo de amizade com os membros?',
        responsibleLabel: 'Resp.: Líder de Missão e Membros',
        allowMultiple: true,
        exclusiveOptions: ['Bem integrado e frequente', 'Bem integrado e assíduo'],
        exclusiveGroups: [['Fazendo amizades na ala', 'Precisa de apoio e acolhimento']],
        options: [
          {
            value: 'Bem integrado e frequente',
            label: p => (p.gender === 'F' ? 'Bem integrada e frequente' : 'Bem integrado e frequente'),
          },
          'Fazendo amizades na ala',
          'Precisa de apoio e acolhimento',
          'Frequência dominical irregular',
        ],
        friendPickerTrigger: ans =>
          ans === 'Bem integrado e frequente' ||
          ans === 'Bem integrado e assíduo' ||
          ans === 'Fazendo amizades na ala',
        suggestionCondition: (ans, person) =>
          ans === 'Precisa de apoio e acolhimento' || ans === 'Frequência dominical irregular'
            ? {
                text: `Sugestão: Designar membros para acolhimento de ${person.fullName.split(' ')[0]} no domingo`,
                actionInitial: {
                  topicKey: 'integracao',
                  what: `Acolhimento e amizade com ${person.fullName}`,
                  who: resolveSuggestedResponsible(person, 'fellowship'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
    ],
  },
  {
    key: 'ministracao',
    title: p => `2. ${resolvePersonLanguage(p).ministeringTitle}`,
    icon: 'handshake',
    questions: [
      {
        questionKey: 'ministradores',
        milestoneField: 'ministeringStatus',
        prompt: p => {
          const lang = resolvePersonLanguage(p);
          if (lang.isChild) {
            return 'A família da criança já possui dupla de Ministradores em contato?';
          }
          if (lang.isYouth) {
            return lang.isFemale
              ? 'A família da jovem já possui dupla de Ministradores em contato?'
              : 'A família do jovem já possui dupla de Ministradores em contato?';
          }
          if (lang.isFemale) {
            return 'A nova membra já possui dupla de Ministradoras e uma dupla de Ministradores em contato?';
          }
          if (lang.isMale) {
            return 'O novo membro já possui dupla de Ministradores em contato?';
          }
          return 'O novo membro já possui dupla de ministração em contato?';
        },
        responsibleLabel: p => resolvePersonLanguage(p).ministeringResponsibleLabel,
        options: [
          { value: 'sem_dupla', label: 'Sem dupla designada' },
          { value: 'designada_sem_contato', label: 'Designada, aguardando 1º contato' },
          { value: 'em_contato', label: 'Designada e em contato ativo', isCompleted: true },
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
        suggestionCondition: (ans, person) => {
          if (ans !== 'sem_dupla' && ans !== 'designada_sem_contato') return null;
          const lang = resolvePersonLanguage(person);
          return {
            text: `Sugestão: Alinhar ${lang.ministeringPhrase} para ${person.fullName.split(' ')[0]}`,
            actionInitial: {
              topicKey: 'ministracao',
              what:
                ans === 'sem_dupla'
                  ? `Designar ${lang.ministeringPhrase} para ${person.fullName}`
                  : lang.isFemale && lang.isAdult
                    ? `Acompanhar 1º contato das Ministradoras e Ministradores com ${person.fullName}`
                    : `Acompanhar 1º contato da ${lang.ministeringPhrase} com ${person.fullName}`,
              how: 'Conversa pessoal na capela no domingo',
              who: resolveSuggestedResponsible(person, 'ministering'),
              relatedPersonId: person.id,
              relatedPersonName: person.fullName,
              relatedCategory: 'novo_membro',
            },
          };
        },
      },
    ],
  },
  {
    key: 'licoes',
    title: '3. Lições Pós-Batismo (com Apoio de Membros)',
    icon: 'auto_stories',
    questions: [
      {
        questionKey: 'licoes_pos_batismo',
        milestoneField: 'postBaptismLessonsStatus',
        prompt: 'Reensino das 4 lições pelos missionários de tempo integral junto com missionários de ala ou ministradores:',
        responsibleLabel: 'Resp.: Missionários + Ala / Ministradores',
        options: [
          { value: 'a_iniciar', label: 'Coordenar início com missionários' },
          { value: 'em_andamento', label: 'Em andamento com apoio de membros' },
          { value: 'concluidas', label: '4 lições pós-batismo concluídas', isCompleted: true },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'a_iniciar' || ans === 'em_andamento'
            ? {
                text:
                  ans === 'a_iniciar'
                    ? `Sugestão: Escalar membro ou dupla para acompanhar as lições pós-batismo de ${person.fullName.split(' ')[0]}`
                    : `Sugestão: Acompanhar conclusão das lições pós-batismo de ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'licoes',
                  what:
                    ans === 'a_iniciar'
                      ? `Coordenar lições pós-batismo de ${person.fullName} com apoio de membros`
                      : `Acompanhar próxima lição pós-batismo de ${person.fullName} com os missionários`,
                  who: resolveSuggestedResponsible(person, 'missionaries'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
    ],
  },
  {
    key: 'templo',
    title: '4. Conta da Igreja, Dízimo, FamilySearch e Templo (Primeiros 15 dias)',
    icon: 'account_balance',
    questions: [
      {
        questionKey: 'conta_igreja',
        milestoneField: 'churchAccount',
        subLabel: 'Conta da Igreja (acesso a Ferramentas do Membro e Biblioteca):',
        responsibleLabel: 'Resp.: Secretário (NRM) e Consultor THF',
        options: [
          { value: 'aguardando_nrm', label: 'Aguardando NRM da secretaria' },
          { value: 'precisa_ajuda', label: 'Precisa de ajuda para criar' },
          { value: 'ativa', label: 'Já possui Conta da Igreja ativa', isCompleted: true },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'aguardando_nrm' || ans === 'precisa_ajuda'
            ? {
                text:
                  ans === 'aguardando_nrm'
                    ? `Sugestão: Confirmar NRM de ${person.fullName.split(' ')[0]} com o secretário`
                    : `Sugestão: Auxiliar ${person.fullName.split(' ')[0]} a criar a Conta da Igreja`,
                actionInitial: {
                  topicKey: 'conta_igreja',
                  what:
                    ans === 'aguardando_nrm'
                      ? `Confirmar NRM da confirmação de ${person.fullName} com o secretário`
                      : `Auxiliar ${person.fullName} a criar sua Conta da Igreja`,
                  who:
                    ans === 'aguardando_nrm'
                      ? 'Secretário da Ala (Registros / NRM)'
                      : 'Líder / Consultor de Templo e História da Família',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'dizimo',
        milestoneField: 'tithingOrientationStatus',
        subLabel: 'Dízimo e Ofertas (como fazer doações online pela Conta da Igreja ou com o bispado):',
        responsibleLabel: p =>
          p.gender === 'F' && p.ageGroup !== 'youth' && p.ageGroup !== 'child'
            ? 'Resp.: Bispado e Ministradoras'
            : 'Resp.: Bispado e Ministradores',
        options: [
          { value: 'precisa_orientacao', label: 'Precisa de orientação para doar o dízimo' },
          { value: 'orientacao_agendada', label: 'Orientação agendada' },
          {
            value: 'orientado',
            label: p =>
              p.gender === 'F'
                ? 'Já orientada sobre como doar o dízimo'
                : 'Já orientado sobre como doar o dízimo',
            isCompleted: true,
          },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'precisa_orientacao' || ans === 'orientacao_agendada'
            ? {
                text:
                  ans === 'precisa_orientacao'
                    ? `Sugestão: Ensinar ${person.fullName.split(' ')[0]} a fazer o pagamento do dízimo (online ou papeleta)`
                    : `Sugestão: Confirmar orientação agendada sobre o dízimo com ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'dizimo',
                  what:
                    ans === 'precisa_orientacao'
                      ? `Ensinar ${person.fullName} a fazer doações de dízimo online ou com o bispado`
                      : `Confirmar orientação sobre o dízimo com ${person.fullName}`,
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'familysearch',
        milestoneField: 'familySearchAccount',
        subLabel: 'Conta do FamilySearch (árvore familiar):',
        responsibleLabel: 'Resp.: Consultor de Templo e Hist. Família',
        options: [
          { value: 'nao_conectada', label: 'Ainda não criada' },
          { value: 'apoio_agendado', label: 'Apoio agendado com consultor' },
          { value: 'conectada', label: 'Conta FamilySearch conectada', isCompleted: true },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'nao_conectada' || ans === 'apoio_agendado'
            ? {
                text:
                  ans === 'nao_conectada'
                    ? `Sugestão: Agendar apoio do consultor de História da Família com ${person.fullName.split(' ')[0]}`
                    : `Sugestão: Confirmar atendimento agendado de FamilySearch com ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'familysearch',
                  what:
                    ans === 'nao_conectada'
                      ? `Conectar conta do FamilySearch e cadastrar família com ${person.fullName}`
                      : `Confirmar apoio agendado do FamilySearch com ${person.fullName}`,
                  who: 'Líder / Consultor de Templo e História da Família',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'recomendacao_templo',
        milestoneField: 'templeRecommendStatus',
        subLabel: 'Recomendação para o Templo (batismos vicários — a partir do ano dos 12 anos):',
        responsibleLabel: 'Resp.: Bispado',
        visibleWhen: p => p.eligibleForTempleBaptistry !== false,
        options: [
          { value: 'aguardando_entrevista', label: 'Aguardando entrevista com bispado' },
          { value: 'entrevista_agendada', label: 'Entrevista agendada' },
          {
            value: 'emitida',
            label: p =>
              p.gender === 'F'
                ? 'Já entrevistada / Recomendação emitida'
                : 'Já entrevistado / Recomendação emitida',
            isCompleted: true,
          },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'aguardando_entrevista' || ans === 'entrevista_agendada'
            ? {
                text:
                  ans === 'aguardando_entrevista'
                    ? `Sugestão: Agendar entrevista de ${person.fullName.split(' ')[0]} com o bispado para recomendação`
                    : `Sugestão: Acompanhar realização da entrevista de recomendação de ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'recomendacao_templo',
                  what:
                    ans === 'aguardando_entrevista'
                      ? `Solicitar ao bispado entrevista de recomendação para o templo de ${person.fullName}`
                      : `Confirmar entrevista agendada de recomendação para o templo de ${person.fullName}`,
                  how: 'Alinhamento breve no domingo',
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'cartao_ordenanca',
        milestoneField: 'ordinanceCardStatus',
        subLabel: 'Cartão de Ordenança Familiar (Ordenanças Prontas / antepassado):',
        responsibleLabel: 'Resp.: Consultor de Templo e Hist. Família',
        visibleWhen: p => p.eligibleForTempleBaptistry !== false,
        options: [
          { value: 'em_preparacao', label: 'Em preparação com consultor' },
          { value: 'pronto', label: 'Cartão de ordenança emitido', isCompleted: true },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'em_preparacao'
            ? {
                text: `Sugestão: Preparar cartão de ordenança familiar com ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'familysearch',
                  what: `Gerar cartão de ordenança familiar para a 1ª ida ao templo de ${person.fullName}`,
                  who: 'Líder / Consultor de Templo e História da Família',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'primeira_ida_templo',
        milestoneField: 'firstTempleTripStatus',
        subLabel: 'Primeira Ida ao Templo (meta preferencial nos primeiros 15 dias pós-batismo):',
        responsibleLabel: 'Resp.: Consultor THF + Ministradores',
        visibleWhen: p => p.eligibleForTempleBaptistry !== false,
        options: [
          { value: 'planejando', label: 'Planejando acompanhante / caravana' },
          { value: 'agendada', label: 'Data da ida ao templo marcada' },
          { value: 'realizada', label: '1ª ida ao templo realizada', isCompleted: true },
        ],
        suggestionCondition: (ans, person) =>
          ans === 'planejando'
            ? {
                text: `Sugestão: Organizar caravana/acompanhante para a 1ª ida de ${person.fullName.split(' ')[0]} ao templo`,
                actionInitial: {
                  topicKey: 'first_temple_trip',
                  what: `Acompanhar ${person.fullName} na 1ª ida ao templo (nos primeiros 15 dias)`,
                  who: 'Líder / Consultor de Templo e História da Família',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
      {
        questionKey: 'investidura',
        milestoneField: 'endowmentStatus',
        subLabel: 'Preparação para a própria investidura e selamento (2º ano no Caminho do Convênio):',
        responsibleLabel: 'Resp.: Bispado + Estaca',
        visibleWhen: (p, prog) =>
          p.ageGroup === 'adult' &&
          ((p.monthsSinceBaptism ?? 0) >= 10 || Boolean(prog?.endowmentStatus)),
        options: [
          { value: 'convidar_curso', label: 'Convidar para curso de preparação' },
          { value: 'em_curso', label: 'Em curso de preparação' },
          { value: 'entrevista_encaminhada', label: 'Entrevista encaminhada ao Bispo/Estaca' },
          { value: 'investidura_realizada', label: 'Investidura realizada', isCompleted: true },
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'convidar_curso' || ans === 'em_curso') {
            return {
              text:
                ans === 'convidar_curso'
                  ? `Sugestão: Convidar ${person.fullName.split(' ')[0]} para curso de preparação para o templo`
                  : `Sugestão: Acompanhar participação de ${person.fullName.split(' ')[0]} no curso de preparação`,
              actionInitial: {
                topicKey: 'investidura',
                what:
                  ans === 'convidar_curso'
                    ? `Convidar ${person.fullName} para curso de preparação para o templo`
                    : `Acompanhar curso de preparação para o templo de ${person.fullName}`,
                who: resolveSuggestedResponsible(person, 'endowment'),
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          if (ans === 'entrevista_encaminhada') {
            return {
              text: `Sugestão: Acompanhar encaminhamento de entrevista para investidura de ${person.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'investidura',
                what: `Acompanhar entrevista para investidura de ${person.fullName} com bispado/estaca`,
                who: 'Bispado (Agendamento / Entrevista)',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'sacerdocio',
    title: p =>
      p.eligibleForMelchizedekPriesthood ? '5. Sacerdócio e Progressão' : '5. Sacerdócio Aarônico',
    icon: 'workspace_premium',
    visibleWhen: p => Boolean(p.eligibleForAaronicPriesthood),
    questions: [
      {
        questionKey: 'sacerdocio_aaronico',
        milestoneField: 'aaronicPriesthoodStatus',
        subLabel: p =>
          p.ageGroup === 'youth'
            ? 'Sacerdócio Aarônico (quóruns dos Rapazes):'
            : 'Sacerdócio Aarônico (ofício de Sacerdote):',
        responsibleLabel: p =>
          p.ageGroup === 'youth'
            ? 'Resp.: Bispado e Rapazes'
            : 'Resp.: Bispado e Quórum de Élderes',
        options: [
          { value: 'aguardando_entrevista', label: 'Aguardando entrevista com bispado' },
          { value: 'entrevista_agendada', label: 'Entrevista agendada' },
          { value: 'entrevistado', label: 'Já entrevistado (aguardando ordenação)' },
          { value: 'ordenado', label: 'Já recebeu o Sacerdócio Aarônico', isCompleted: true },
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'aguardando_entrevista' || ans === 'entrevista_agendada') {
            return {
              text:
                ans === 'aguardando_entrevista'
                  ? `Sugestão: Agendar entrevista de ${person.fullName.split(' ')[0]} com o bispado para o Sacerdócio Aarônico`
                  : `Sugestão: Confirmar entrevista agendada do Sacerdócio Aarônico de ${person.fullName.split(' ')[0]}`,
              actionInitial: {
                topicKey: 'sacerdocio_aaronico',
                what:
                  ans === 'aguardando_entrevista'
                    ? `Alinhar entrevista de ${person.fullName} com o bispado para o Sacerdócio Aarônico`
                    : `Confirmar entrevista do Sacerdócio Aarônico de ${person.fullName}`,
                how: 'Conversa pessoal no domingo',
                who: 'Bispado (Agendamento / Entrevista)',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          if (ans === 'entrevistado') {
            return {
              text: `Sugestão: Acompanhar apoio e ordenação de ${person.fullName.split(' ')[0]} no próximo domingo`,
              actionInitial: {
                topicKey: 'sacerdocio_aaronico',
                what: `Confirmar apoio e ordenação ao Sacerdócio Aarônico de ${person.fullName}`,
                who:
                  person.ageGroup === 'youth'
                    ? 'Liderança dos Rapazes / Quórum do Sacerdócio Aarônico'
                    : 'Bispado (Agendamento / Entrevista)',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          return null;
        },
      },
      {
        questionKey: 'sacerdocio_melquisedeque',
        milestoneField: 'melchizedekPriesthoodStatus',
        subLabel: 'Progressão ao Sacerdócio de Melquisedeque — Élder (homens adultos 18+):',
        responsibleLabel: 'Resp.: Quórum de Élderes → Bispo → Estaca',
        visibleWhen: p => Boolean(p.eligibleForMelchizedekPriesthood),
        options: [
          { value: 'aguardando_aaronico', label: 'Aguardar Sacerdócio Aarônico primeiro' },
          { value: 'em_preparacao', label: 'Recebendo preparação (Quórum de Élderes)' },
          { value: 'entrevistado_bispo', label: 'Entrevistado pelo Bispo (encaminhado à Estaca)' },
          { value: 'ordenado_elder', label: 'Entrevistado pela Estaca / Ordenado Élder', isCompleted: true },
        ],
        suggestionCondition: (ans, person) => {
          if (ans === 'em_preparacao') {
            return {
              text: `Sugestão: Acompanhar preparação de ${person.fullName.split(' ')[0]} no Quórum de Élderes`,
              actionInitial: {
                topicKey: 'sacerdocio_melquisedeque',
                what: `Acompanhar preparação de ${person.fullName} para o Sacerdócio de Melquisedeque`,
                who: 'Presidência do Quórum de Élderes',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          if (ans === 'entrevistado_bispo') {
            return {
              text: `Sugestão: Coordenar entrevista de ${person.fullName.split(' ')[0]} com a Presidência da Estaca`,
              actionInitial: {
                topicKey: 'sacerdocio_melquisedeque',
                what: `Encaminhar ${person.fullName} para entrevista do Sacerdócio de Melquisedeque na Estaca`,
                who: 'Presidência do Quórum de Élderes',
                relatedPersonId: person.id,
                relatedPersonName: person.fullName,
                relatedCategory: 'novo_membro',
              },
            };
          }
          return null;
        },
      },
    ],
  },
  {
    key: 'servico',
    title: p => {
      if (p.eligibleForSeminary && p.eligibleForInstitute) {
        return '6. Serviço, Chamados, Seminário e Instituto';
      }
      if (p.eligibleForSeminary) return '6. Serviço, Chamados e Seminário';
      if (p.eligibleForInstitute) return '6. Serviço, Chamados e Instituto';
      return '6. Serviço e Chamados';
    },
    icon: 'volunteer_activism',
    questions: [
      {
        questionKey: 'chamados',
        milestoneField: 'callingProgressStatus',
        prompt: 'Chamado ou designação de serviço na ala (Meu Caminho do Convênio):',
        responsibleLabel: p => `Resp.: Bispado e ${resolvePersonLanguage(p).organizationLabel}`,
        options: [
          { value: 'aguardando', label: 'Aguardar momento oportuno' },
          { value: 'sugerir_bispado', label: 'Sugerir oportunidade ao bispado' },
          { value: 'atribuicao_pontual', label: 'Designação oferecida', isCompleted: true },
          { value: 'chamado_ativo', label: 'Chamado ativo e atuando', isCompleted: true },
        ],
        optionalTextField: {
          field: 'callingAssignmentDetail',
          label: 'Qual foi a designação oferecida? (opcional)',
          placeholder: 'Ex.: Oração na Sacramental, recepção na capela, apoio em atividade...',
          showWhen: val => val === 'atribuicao_pontual',
        },
        suggestionCondition: (ans, person) =>
          ans === 'sugerir_bispado'
            ? {
                text: `Sugestão: Sugerir oportunidade de serviço para ${person.fullName.split(' ')[0]} ao bispado`,
                actionInitial: {
                  topicKey: 'servico',
                  what: `Sugerir ao bispado oportunidade de servir para ${person.fullName}`,
                  who: 'Bispado (Agendamento / Entrevista)',
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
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
                text: `Sugestão: Apresentar a liderança do Seminário e apoiar matrícula de ${person.fullName.split(' ')[0]}`,
                actionInitial: {
                  topicKey: 'seminario',
                  what:
                    ans === 'convidar'
                      ? `Apresentar liderança do Seminário e convidar ${person.fullName}`
                      : `Acompanhar matrícula e início no Seminário de ${person.fullName}`,
                  who: resolveSuggestedResponsible(person, 'seminary'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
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
        suggestionCondition: (ans, person) =>
          ans === 'convidar' || ans === 'inscrito'
            ? {
                text: `Sugestão: Convidar ${person.fullName.split(' ')[0]} para o Instituto e apresentar aos jovens adultos`,
                actionInitial: {
                  topicKey: 'instituto',
                  what: `Convidar e conectar ${person.fullName} ao Instituto de Religião`,
                  who: resolveSuggestedResponsible(person, 'institute'),
                  relatedPersonId: person.id,
                  relatedPersonName: person.fullName,
                  relatedCategory: 'novo_membro',
                },
              }
            : null,
      },
    ],
  },
];

export function MissionaryRecentConvertsSection({
  recentConverts,
  secondYearConverts = [],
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
}: MissionaryRecentConvertsSectionProps) {
  const initialInSecondYear = Boolean(
    initialSelectedPersonId && secondYearConverts.some(c => c.id === initialSelectedPersonId)
  );
  const [cohortTab, setCohortTab] = useState<'first_year' | 'second_year'>(
    initialInSecondYear ? 'second_year' : 'first_year'
  );
  const [onlyPriorities, setOnlyPriorities] = useState(false);
  const [selectedConvertId, setSelectedConvertId] = useState<string | null>(initialSelectedPersonId || null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!initialSelectedPersonId) return;
    if (secondYearConverts.some(c => c.id === initialSelectedPersonId)) {
      setCohortTab('second_year');
      setOnlyPriorities(false);
      setSelectedConvertId(initialSelectedPersonId);
    } else if (recentConverts.some(c => c.id === initialSelectedPersonId)) {
      setCohortTab('first_year');
      setOnlyPriorities(false);
      setSelectedConvertId(initialSelectedPersonId);
    }
  }, [initialSelectedPersonId, recentConverts, secondYearConverts]);

  const baseList = useMemo(
    () => (cohortTab === 'second_year' ? secondYearConverts : recentConverts),
    [cohortTab, recentConverts, secondYearConverts]
  );

  const displayedList = useMemo(() => {
    const filtered = onlyPriorities
      ? baseList.filter(c =>
          isPersonWeeklyPriority(
            c,
            pendingActionsForPerson[c.id]?.length || 0,
            effectiveProgressByPerson[c.id] || c.covenantProgress
          )
        )
      : baseList;

    return sortEligiblePeopleByPriority(filtered, pendingActionsForPerson, effectiveProgressByPerson);
  }, [baseList, onlyPriorities, pendingActionsForPerson, effectiveProgressByPerson]);

  const toggleSelectConvert = (id: string) => {
    setSelectedConvertId(prev => (prev === id ? null : id));
  };

  const handleSelectNextConvert = (nextId: string) => {
    setSelectedConvertId(nextId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        cardRefs.current[nextId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  return (
    <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-5 rounded-2xl shadow-xs">
      {/* Cabeçalho da Seção */}
      <div className="pb-2 border-b border-outline-variant/20 flex flex-col gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              4
            </span>
            <span>Membros Recentemente Batizados ({recentConverts.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Marcos persistentes no Caminho do Convênio: ministração, primeiros 15 dias, templo, sacerdócio e serviço
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtros de recém-batizados">
          {secondYearConverts.length > 0 && (
            <>
              <FilterChip
                label={`1º ano · Raízes (${recentConverts.length})`}
                isSelected={cohortTab === 'first_year'}
                onClick={() => setCohortTab('first_year')}
                className="min-h-[44px]"
              />
              <FilterChip
                label={`2º ano · Investidura (${secondYearConverts.length})`}
                isSelected={cohortTab === 'second_year'}
                onClick={() => setCohortTab('second_year')}
                className="min-h-[44px]"
              />
            </>
          )}
          {baseList.length > 0 && (
            <FilterChip
              label="Prioridades da semana"
              isSelected={onlyPriorities}
              onClick={() => setOnlyPriorities(prev => !prev)}
              className="min-h-[44px]"
            />
          )}
        </div>
      </div>

      {displayedList.length > 0 ? (
        <div className="space-y-3">
          {displayedList.map((convert, index) => {
            const isExpanded = selectedConvertId === convert.id;
            const currentDiscussion = discussions[convert.id];
            const effectiveProgress = effectiveProgressByPerson[convert.id] || convert.covenantProgress;
            const stats = computeConvertMilestoneStats(convert, effectiveProgress);
            const hasDiscussed = Boolean(
              currentDiscussion &&
                (Object.values(currentDiscussion.answers || {}).some(v => Boolean(v && v.trim())) ||
                  Boolean(currentDiscussion.notes?.trim()) ||
                  Boolean(
                    currentDiscussion.covenantProgressPatch &&
                      Object.keys(currentDiscussion.covenantProgressPatch).length > 0
                  ))
            );
            const actions = createdActionsForPerson[convert.id] || [];
            const selectionCounts = countPersonSelectedActions(currentDiscussion, actions.length);
            const pendingList = pendingActionsForPerson[convert.id] || [];
            const notCompletedCount = pendingList.filter(
              a => (reviewUpdates[a.id]?.status || a.status) === 'not_completed'
            ).length;
            const otherPendingCount = pendingList.length - notCompletedCount;
            const show15DaysBadge =
              Boolean(convert.isFirst15Days) && effectiveProgress?.firstTempleTripStatus !== 'realizada';
            const nextConvert = index + 1 < displayedList.length ? displayedList[index + 1] : null;

            // Filtra pergunta de investidura mantendo contexto da aba de 2º ano
            const topicsForConvert = CONVERT_TOPICS.map(t => {
              if (t.key !== 'templo') return t;
              return {
                ...t,
                questions: t.questions.map(q => {
                  if (q.questionKey !== 'investidura') return q;
                  return {
                    ...q,
                    visibleWhen: (p: GuidedEligiblePerson, prog?: MemberCovenantProgress) =>
                      p.ageGroup === 'adult' &&
                      (cohortTab === 'second_year' ||
                        (p.monthsSinceBaptism ?? 0) >= 10 ||
                        Boolean(prog?.endowmentStatus)),
                  };
                }),
              };
            });

            return (
              <div
                key={convert.id}
                ref={el => {
                  cardRefs.current[convert.id] = el;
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
                  onClick={() => toggleSelectConvert(convert.id)}
                  className="w-full p-3.5 sm:p-4 min-h-[56px] cursor-pointer flex items-center justify-between gap-3 select-none text-left hover:bg-surface-container-low/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-new-member-container text-on-new-member-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="water_drop" size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                          {convert.fullName}
                        </span>
                        {show15DaysBadge && (
                          <StatusChip size="sm" variant="warning" icon="schedule" label="15 dias" />
                        )}
                        <StatusChip
                          size="sm"
                          variant={stats.completedCount === stats.totalCount ? 'success' : 'neutral'}
                          label={`${stats.completedCount}/${stats.totalCount} marcos`}
                        />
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

                      <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3 text-xs text-on-surface-variant mt-0.5">
                        <span className="font-semibold text-primary">
                          {convert.durationText || 'Novo membro'}
                        </span>
                        {convert.baptismDate && (
                          <span className="text-on-surface-variant">Batismo: {convert.baptismDate}</span>
                        )}
                      </div>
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
                        Marcos e Acompanhamento
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCreateActionDialog({
                            topicKey: 'integracao',
                            what: `Acompanhamento com ${convert.fullName}`,
                            relatedPersonId: convert.id,
                            relatedPersonName: convert.fullName,
                            relatedCategory: 'novo_membro',
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 w-full sm:w-auto"
                      >
                        <MaterialSymbol name="add_task" size={18} />
                        <span>Nova ação para {convert.fullName.split(' ')[0]}</span>
                      </button>
                    </div>

                    <PersonGuidancePanel
                      person={convert}
                      category="novo_membro"
                      topics={topicsForConvert}
                      discussion={currentDiscussion}
                      effectiveProgress={effectiveProgress}
                      createdActions={actions}
                      pendingActionsForPerson={pendingActionsForPerson[convert.id] || []}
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
                        nextConvert ? () => handleSelectNextConvert(nextConvert.id) : undefined
                      }
                      nextPersonName={nextConvert?.fullName}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center p-6 bg-surface-container-low/50 rounded-2xl border border-outline-variant/25 space-y-2">
          <div className="w-12 h-12 rounded-full bg-new-member-container text-on-new-member-container flex items-center justify-center mx-auto">
            <MaterialSymbol name="water_drop" size={26} />
          </div>
          <p className="text-sm font-bold text-on-surface">
            {onlyPriorities
              ? 'Nenhuma prioridade pendente neste grupo'
              : cohortTab === 'second_year'
              ? 'Nenhum membro no 2º ano pós-batismo'
              : 'Nenhum recém-batizado no período de 12 meses'}
          </p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto leading-relaxed">
            {onlyPriorities
              ? 'Toque em "Prioridades da semana" novamente para ver todos os membros deste grupo.'
              : cohortTab === 'second_year'
              ? 'Membros entre 12 e 23 meses de batismo em preparação para o templo aparecerão aqui.'
              : 'Membros batizados recentemente nesta unidade aparecerão aqui automaticamente durante o primeiro ano de batismo.'}
          </p>
        </div>
      )}
    </Card>
  );
}

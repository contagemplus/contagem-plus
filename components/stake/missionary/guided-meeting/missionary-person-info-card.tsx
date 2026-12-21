'use client';

import React from 'react';
import { MaterialSymbol, StatusChip } from '@/components/design-system';
import {
  computeConvertMilestoneStats,
  formatBrazilianDate,
  formatMissionaryQuestionLabel,
  type GuidedEligiblePerson,
} from '@/lib/services/missionary-guided-service';
import type { MemberCovenantProgress } from '@/lib/types';

export interface MissionaryPersonInfoCardProps {
  person: GuidedEligiblePerson;
  effectiveProgress?: MemberCovenantProgress;
  onViewHistory?: (personId: string) => void;
  className?: string;
}

/**
 * Seção compacta com informações principais de um membro ou amigo da Igreja
 * apresentada no início do cartão expandido, antes das perguntas de acompanhamento.
 * Exibe apenas dados existentes, sem campos vazios nem mensagens como "Não informado".
 */
export function MissionaryPersonInfoCard({
  person,
  effectiveProgress,
  onViewHistory,
  className = '',
}: MissionaryPersonInfoCardProps) {
  const hasAge = Boolean(person.ageText);
  const hasOrg = Boolean(person.organization);
  const hasCallings = Boolean(person.callings && person.callings.length > 0);
  const hasFamily = Boolean(person.familyInfo);
  const hasInvitedBy = Boolean(person.friendInfo?.invitedByName);
  const progress = effectiveProgress || person.covenantProgress;
  const wardFriends = (progress?.wardFriends || []).filter(f => f && f.name && f.name.trim());
  const wardFriendsText = wardFriends.map(f => f.name.trim()).join(', ');

  // Marcos do Progresso no Caminho do Convênio já conhecidos no sistema
  const hasSacramentWindow = (person.recentSacramentWindow ?? 0) > 0;
  const sacramentCount = person.recentSacramentCount ?? 0;
  const sacramentWindow = person.recentSacramentWindow ?? 0;
  const sacramentVariant =
    sacramentCount >= 2 ? 'success' : sacramentCount === 1 ? 'warning' : 'neutral';

  const isBeingTaught =
    person.category === 'amigo' && Boolean(person.friendInfo?.beingTaughtByMissionaries);
  const targetBaptismDate =
    person.category === 'amigo' ? person.friendInfo?.targetBaptismDate : undefined;

  const isAaronicEligible =
    person.category === 'novo_membro' &&
    Boolean(person.eligibleForAaronicPriesthood ?? (person.gender === 'M'));
  const hasReceivedAaronic =
    Boolean(person.hasAaronicPriesthood) || progress?.aaronicPriesthoodStatus === 'ordenado';

  const showFirst15DaysChip =
    person.category === 'novo_membro' &&
    Boolean(person.isFirst15Days) &&
    progress?.firstTempleTripStatus !== 'realizada';

  const milestoneStats =
    person.category === 'novo_membro' ? computeConvertMilestoneStats(person, progress) : null;

  const showCallingStatusChip = person.category === 'novo_membro';
  const isPartMember = Boolean(person.isPartMemberFamily);

  const hasMilestones =
    hasSacramentWindow ||
    isBeingTaught ||
    Boolean(targetBaptismDate) ||
    isAaronicEligible ||
    showFirst15DaysChip ||
    Boolean(milestoneStats) ||
    showCallingStatusChip ||
    isPartMember;

  // Se não houver nenhum dado adicional nem histórico, não renderiza container vazio
  const hasAnyInfo =
    hasAge || hasOrg || hasCallings || hasFamily || hasInvitedBy || wardFriends.length > 0;

  const lastDiscAnswers = person.lastDiscussionSummary
    ? Object.entries(person.lastDiscussionSummary.answers || {}).filter(([, val]) =>
        Boolean(val && val.trim())
      )
    : [];

  return (
    <div
      className={`rounded-xl bg-surface-container-low/80 p-3 sm:p-3.5 space-y-3 ${className}`}
    >
      {/* Título da seção compacta */}
      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
        <MaterialSymbol name="badge" size={16} className="text-primary shrink-0" />
        <span>Informações Principais</span>
      </div>

      {/* Marcos do Caminho do Convênio (automáticos a partir da unidade) */}
      {hasMilestones && (
        <div className="flex flex-wrap gap-1.5" aria-label="Marcos no Caminho do Convênio">
          {hasSacramentWindow && (
            <StatusChip
              size="sm"
              icon="event_available"
              variant={sacramentVariant}
              label={`Sacramental: ${sacramentCount}/${sacramentWindow}`}
            />
          )}

          {isBeingTaught && (
            <StatusChip
              size="sm"
              icon="menu_book"
              variant="primary"
              label="Sendo ensinado"
            />
          )}

          {targetBaptismDate && (
            <StatusChip
              size="sm"
              icon="water_drop"
              variant="friend"
              label={`Meta batismal: ${formatBrazilianDate(targetBaptismDate)}`}
            />
          )}

          {showFirst15DaysChip && (
            <StatusChip
              size="sm"
              icon="schedule"
              variant="warning"
              label="Meta: Primeiros 15 dias"
            />
          )}

          {milestoneStats && (
            <StatusChip
              size="sm"
              icon="checklist"
              variant={milestoneStats.completedCount === milestoneStats.totalCount ? 'success' : 'info'}
              label={`${milestoneStats.completedCount}/${milestoneStats.totalCount} marcos`}
            />
          )}

          {isAaronicEligible && (
            <StatusChip
              size="sm"
              icon="workspace_premium"
              variant={hasReceivedAaronic ? 'success' : 'warning'}
              label={
                hasReceivedAaronic
                  ? 'Sacerdócio Aarônico recebido'
                  : 'Sacerdócio Aarônico pendente'
              }
            />
          )}

          {showCallingStatusChip && (
            <StatusChip
              size="sm"
              icon="volunteer_activism"
              variant={hasCallings ? 'success' : 'neutral'}
              label={hasCallings ? 'Com chamado ativo' : 'Sem chamado atual'}
            />
          )}

          {isPartMember && (
            <StatusChip
              size="sm"
              icon="diversity_1"
              variant="primary"
              label="Família parcialmente membro"
            />
          )}
        </div>
      )}

      {/* Grade de dados existentes */}
      {hasAnyInfo && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {hasAge && (
            <div className="flex items-center gap-2 text-on-surface">
              <MaterialSymbol name="cake" size={16} className="text-on-surface-variant shrink-0" />
              <span>
                <strong className="font-semibold text-on-surface-variant">Idade:</strong>{' '}
                {person.ageText}
              </span>
            </div>
          )}

          {hasOrg && (
            <div className="flex items-center gap-2 text-on-surface">
              <MaterialSymbol name="diversity_3" size={16} className="text-on-surface-variant shrink-0" />
              <span>
                <strong className="font-semibold text-on-surface-variant">Organização:</strong>{' '}
                {person.organization}
              </span>
            </div>
          )}

          {hasCallings && (
            <div className="flex items-start gap-2 text-on-surface sm:col-span-2">
              <MaterialSymbol name="assignment_ind" size={16} className="text-on-surface-variant shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-on-surface-variant">Chamado atual:</strong>{' '}
                {person.callings!.join(', ')}
              </span>
            </div>
          )}

          {hasFamily && (
            <div className="flex items-start gap-2 text-on-surface sm:col-span-2">
              <MaterialSymbol name="family_restroom" size={16} className="text-on-surface-variant shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-on-surface-variant">
                  Família {person.familyInfo!.familyName}:
                </strong>{' '}
                {person.familyInfo!.membersSummary || 'Família cadastrada'}
              </span>
            </div>
          )}

          {hasInvitedBy && (
            <div className="flex items-center gap-2 text-on-surface sm:col-span-2">
              <MaterialSymbol name="handshake" size={16} className="text-on-surface-variant shrink-0" />
              <span>
                <strong className="font-semibold text-on-surface-variant">
                  {person.gender === 'F' ? 'Convidada por:' : 'Convidado por:'}
                </strong>{' '}
                {person.friendInfo!.invitedByName}
              </span>
            </div>
          )}

          {wardFriendsText && (
            <div className="flex items-start gap-2 text-on-surface sm:col-span-2">
              <MaterialSymbol name="group" size={16} className="text-primary shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-on-surface-variant">Amizade na Igreja:</strong>{' '}
                {wardFriendsText}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Memória discreta do último acompanhamento */}
      {person.lastDiscussionSummary && (
        <div className="rounded-xl bg-primary-container/60 text-on-primary-container px-3 py-2 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <MaterialSymbol name="history" size={15} className="shrink-0" />
            <span>Último acompanhamento ({person.lastDiscussionSummary.displayDate}):</span>
          </div>
          {lastDiscAnswers.length > 0 && (
            <p className="leading-relaxed">
              {lastDiscAnswers
                .map(([k, v]) => `${formatMissionaryQuestionLabel(k)}: ${v}`)
                .join(' · ')}
            </p>
          )}
          {person.lastDiscussionSummary.milestones &&
            person.lastDiscussionSummary.milestones.length > 0 && (
              <p className="leading-relaxed font-medium">
                Marcos salvos: {person.lastDiscussionSummary.milestones.join(' · ')}
              </p>
            )}
          {person.lastDiscussionSummary.notes && (
            <p className="italic opacity-90">&ldquo;{person.lastDiscussionSummary.notes}&rdquo;</p>
          )}
        </div>
      )}

      {/* Botão de Atalho para o Histórico Individual */}
      {onViewHistory && (
        <div className={`pt-1 flex items-center justify-between ${hasAnyInfo || hasMilestones ? 'border-t border-outline-variant/20' : ''}`}>
          <button
            type="button"
            onClick={() => onViewHistory(person.id)}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-bold text-primary hover:text-primary-hover hover:underline px-2.5 -ml-2.5 rounded-xl transition cursor-pointer select-none active:scale-95"
            title="Abrir histórico individual de frequência e ordenanças"
          >
            <MaterialSymbol name="history" size={16} />
            <span>Ver histórico individual</span>
          </button>
        </div>
      )}
    </div>
  );
}

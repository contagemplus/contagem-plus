import React from 'react';
import {
  ContactActionButton,
  MaterialSymbol,
  MemberListItem,
  StatusChip,
} from '@/components/design-system';
import type { StakeLeadershipBirthdaysResult } from '@/lib/services/stake-home';

interface StakeBirthdaysSectionProps {
  leadershipBirthdays: StakeLeadershipBirthdaysResult | null;
  onOpenAll: () => void;
}

export function StakeBirthdaysSection({
  leadershipBirthdays,
  onOpenAll,
}: StakeBirthdaysSectionProps) {
  const items = leadershipBirthdays?.items ?? [];
  const preview = leadershipBirthdays?.upcomingPreview ?? [];

  return (
    <section className="space-y-3" id="section-aniversariantes-estaca">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-on-surface">
          Aniversariantes
        </h2>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onOpenAll}
            className="inline-flex items-center gap-1 min-h-[44px] -my-2 px-2.5 rounded-lg text-xs font-semibold text-management hover:bg-management/10 transition-colors cursor-pointer shrink-0 tabular-nums"
          >
            <span>Ver todos ({items.length})</span>
            <MaterialSymbol name="chevron_right" size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {preview.length > 0 ? (
        <div className="bg-surface rounded-xl border border-outline-variant/35 shadow-card divide-y divide-outline-variant/20 overflow-hidden">
          {preview.map((item) => {
            const firstName = item.fullName.split(' ')[0];
            const subtitleParts = [
              item.callingTitle,
              item.unitName,
              item.age ? `${item.age} anos` : null,
            ].filter(Boolean);

            return (
              <MemberListItem
                key={item.memberId}
                isGrouped={true}
                name={item.fullName}
                subtitle={subtitleParts.join(' · ')}
                chips={
                  <>
                    {item.isToday ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary text-on-primary">
                        <MaterialSymbol name="cake" size={14} aria-hidden="true" />
                        Hoje
                      </span>
                    ) : (
                      <StatusChip
                        label={item.displayDate}
                        variant={item.isTomorrow ? 'info' : 'neutral'}
                      />
                    )}
                    <StatusChip
                      label={item.categoryLabel}
                      variant={
                        item.category === 'estaca'
                          ? 'info'
                          : item.category === 'bispado'
                          ? 'success'
                          : 'neutral'
                      }
                    />
                  </>
                }
                actions={
                  <ContactActionButton
                    phone={item.phone}
                    whatsappText={`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`}
                  />
                }
              />
            );
          })}
        </div>
      ) : (
        <div className="bg-surface rounded-xl border border-outline-variant/30 px-4 py-3.5 text-xs text-on-surface-variant">
          Nenhum aniversariante encontrado entre os líderes cadastrados.
        </div>
      )}
    </section>
  );
}

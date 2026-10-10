'use client';

import React from 'react';
import { Card } from '@/components/design-system/cards/Card';
import { MaterialSymbol } from '@/components/design-system';
import { FamilyWithDetails, formatFamilyRoleLabel } from '@/lib/services/families';
import { getMemberAgeSummary } from '@/lib/utils';

interface FamilyCardProps {
  familyDetails: FamilyWithDetails;
  onEdit: () => void;
}

export function FamilyCard({ familyDetails, onEdit }: FamilyCardProps) {
  const { family, displayName, leader, members } = familyDetails;

  return (
    <Card className="flex flex-col p-4 sm:p-5 hover:border-primary/40 transition-all border border-outline-variant/40 shadow-sm bg-surface">
      {/* Top Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant/30">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-bold text-on-surface tracking-tight truncate">
              Família {displayName}
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
              {members.length} {members.length === 1 ? 'integrante' : 'integrantes'}
            </span>
          </div>

          {leader && (
            <div className="flex items-center gap-1.5 mt-1 text-xs text-on-surface-variant">
              <MaterialSymbol name="star" size={15} className="text-amber-700 dark:text-amber-400 fill-current" />
              <span>
                Líder da Família: <strong className="text-on-surface font-semibold">{leader.fullName}</strong>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-primary hover:bg-primary/10 transition-colors shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[36px]"
          aria-label={`Gerenciar Família ${displayName}`}
        >
          <MaterialSymbol name="edit" size={16} />
          <span>Gerenciar</span>
        </button>
      </div>

      {/* Members List in Consistent Hierarchy */}
      <div className="flex flex-col divide-y divide-outline-variant/20 pt-2">
        {members.map(({ member, role, isLeader }) => {
          const ageSummary = getMemberAgeSummary(member);
          const roleLabel = formatFamilyRoleLabel(role, member.gender);

          return (
            <div
              key={member.id}
              className="flex items-center justify-between py-2.5 gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Avatar Icon */}
                <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center shrink-0 text-on-surface-variant">
                  <MaterialSymbol
                    name={
                      role === 'pai'
                        ? 'man'
                        : role === 'mae'
                        ? 'woman'
                        : role === 'filho'
                        ? member.gender === 'F'
                          ? 'girl'
                          : 'boy'
                        : 'person'
                    }
                    size={18}
                  />
                </div>

                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-medium text-on-surface truncate">
                      {member.fullName}
                    </span>
                    {isLeader && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                        <MaterialSymbol name="star" size={12} className="fill-current text-amber-700 dark:text-amber-400" />
                        Líder
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                    {ageSummary.ageText && <span>{ageSummary.ageText}</span>}
                    {ageSummary.ageText && ageSummary.birthdayText && <span>&middot;</span>}
                    {ageSummary.birthdayText && <span>Aniv. {ageSummary.birthdayText}</span>}
                  </div>
                </div>
              </div>

              {/* Role Chip */}
              <div className="shrink-0">
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-lg border ${
                    role === 'pai'
                      ? 'bg-blue-500/10 text-blue-800 dark:text-blue-300 border-blue-500/20'
                      : role === 'mae'
                      ? 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/20'
                      : role === 'filho'
                      ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant/30'
                  }`}
                >
                  {roleLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

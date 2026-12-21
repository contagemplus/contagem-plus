'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MaterialSymbol } from '@/components/design-system';
import {
  getMemberLastSacramentalParticipation,
} from '@/lib/analytics/sacramental-indicators';
import {
  SACRAMENTAL_MINUTES_UPDATED_EVENT,
  SacramentalMinutesService,
} from '@/lib/services/sacramental-minutes';
import { SACRAMENTAL_MINUTES_KEY } from '@/lib/storage/keys';
import type { Member } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface MemberSacramentalParticipationInfoProps {
  unitId?: string | null;
  member?: Pick<Member, 'id' | 'fullName'> | null;
  variant?: 'strip' | 'inline';
  className?: string;
}

function formatSacramentalDateLabel(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR });
  } catch {
    return dateStr;
  }
}

/**
 * Indicativo discreto da última oração e último discurso do membro
 * na Reunião Sacramental. Fica invisível quando não há registro.
 */
export function MemberSacramentalParticipationInfo({
  unitId,
  member,
  variant = 'inline',
  className,
}: MemberSacramentalParticipationInfoProps) {
  const [minutesVersion, setMinutesVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setMinutesVersion((prev) => prev + 1);
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === SACRAMENTAL_MINUTES_KEY) {
        refresh();
      }
    };

    window.addEventListener(SACRAMENTAL_MINUTES_UPDATED_EVENT, refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(SACRAMENTAL_MINUTES_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const participation = useMemo(() => {
    void minutesVersion;
    if (!unitId || !member?.id) {
      return null;
    }
    const atas = SacramentalMinutesService.getAll(unitId);
    const result = getMemberLastSacramentalParticipation(member, atas);
    return result.hasAnyParticipation ? result : null;
  }, [unitId, member, minutesVersion]);

  if (!participation) {
    return null;
  }

  return (
    <div
      className={cn(
        'rounded-xl bg-surface-container-low/75 border border-outline-variant/40',
        variant === 'strip' ? 'px-4 py-3' : 'px-3.5 py-2.5',
        className
      )}
    >
      <p className="text-xs font-semibold text-on-surface-variant">
        Participação na Reunião Sacramental
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-1.5 text-xs text-on-surface-variant">
        {participation.lastPrayer && (
          <div className="inline-flex items-center gap-1.5">
            <MaterialSymbol
              name="volunteer_activism"
              size={15}
              className="text-on-surface-variant shrink-0"
            />
            <span>
              Última oração:{' '}
              <strong className="font-semibold text-on-surface">
                {formatSacramentalDateLabel(participation.lastPrayer.date)}
              </strong>
            </span>
          </div>
        )}
        {participation.lastSpeech && (
          <div className="inline-flex items-center gap-1.5">
            <MaterialSymbol
              name="record_voice_over"
              size={15}
              className="text-on-surface-variant shrink-0"
            />
            <span>
              Último discurso:{' '}
              <strong className="font-semibold text-on-surface">
                {formatSacramentalDateLabel(participation.lastSpeech.date)}
              </strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

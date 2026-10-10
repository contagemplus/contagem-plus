import React from 'react';
import { Card, EmptyState, MaterialSymbol } from '@/components/design-system';
import type { StakeCouncilMeeting } from '@/lib/types';
import { formatMeetingDateDisplay } from '@/lib/services/stake-summary';

interface CouncilMeetingHistoryProps {
  meetings: StakeCouncilMeeting[];
  onSelect?: (meeting: StakeCouncilMeeting) => void;
}

/**
 * Histórico de reuniões do Conselho.
 * Exibe registros para consulta, sem criar acompanhamento de tarefas.
 */
export function CouncilMeetingHistory({ meetings, onSelect }: CouncilMeetingHistoryProps) {
  if (!meetings.length) {
    return (
      <EmptyState
        icon="history"
        title="Nenhuma reunião registrada"
        description="As reuniões do Conselho aparecerão aqui após serem registradas."
      />
    );
  }

  return (
    <div className="space-y-3">
      {meetings.map((meeting) => (
        <Card key={meeting.id} className="p-4">
          <button
            type="button"
            className="w-full text-left"
            onClick={() => onSelect?.(meeting)}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-on-surface">
                  Reunião do Conselho
                </p>
                <p className="text-sm text-on-surface-variant">
                  {formatMeetingDateDisplay(meeting.date)}
                </p>
              </div>
              <MaterialSymbol icon="chevron_right" />
            </div>
          </button>
        </Card>
      ))}
    </div>
  );
}

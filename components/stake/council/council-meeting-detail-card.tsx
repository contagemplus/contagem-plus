import React from 'react';
import { Card, MaterialSymbol } from '@/components/design-system';
import type { StakeCouncilMeeting } from '@/lib/types';

interface Props {
  meeting: StakeCouncilMeeting;
}

export function CouncilMeetingDetailCard({ meeting }: Props) {
  return (
    <Card className="p-4 sm:p-5 space-y-4 border border-outline-variant/30">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-management/10 text-management">
          <MaterialSymbol name="description" size={21} />
        </span>
        <div>
          <h2 className="font-semibold text-on-surface">Informações da reunião</h2>
          <p className="text-sm text-on-surface-variant">Registro da reunião do Conselho</p>
        </div>
      </div>

      <div className="space-y-3 text-sm">
        {meeting.date && <p><strong>Data:</strong> {meeting.date}</p>}
        {meeting.location && <p><strong>Local:</strong> {meeting.location}</p>}
        {meeting.onlineUrl && <p><strong>Reunião online:</strong> disponível</p>}
        {meeting.agendaTopics?.length ? (
          <div>
            <strong>Assuntos da reunião</strong>
            <ul className="mt-2 list-disc pl-5">
              {meeting.agendaTopics.map((topic, index) => <li key={index}>{topic}</li>)}
            </ul>
          </div>
        ) : null}
        {meeting.notes && <p><strong>Informações da reunião:</strong> {meeting.notes}</p>}
        {meeting.firstPrayerMemberId && <p><strong>Primeira oração:</strong> {meeting.firstPrayerMemberId}</p>}
        {meeting.spiritualMessage && <p><strong>Mensagem espiritual:</strong> {meeting.spiritualMessage}</p>}
        {meeting.spiritualMessageSpeakerId && <p><strong>Compartilhada por:</strong> {meeting.spiritualMessageSpeakerId}</p>}
        {meeting.conclusions && <p><strong>Encaminhamentos:</strong> {meeting.conclusions}</p>}
        {meeting.attendeeMemberIds?.length ? (
          <div>
            <strong>Participantes da reunião:</strong>
            <p className="mt-1 text-xs text-on-surface-variant">
              Líderes presentes registrados nesta reunião.
            </p>
            <ul className="mt-2 list-disc pl-5">
              {meeting.attendeeMemberIds.map((memberId) => <li key={memberId}>{memberId}</li>)}
            </ul>
          </div>
        ) : null}
        {meeting.closingPrayerMemberId && <p><strong>Última oração:</strong> {meeting.closingPrayerMemberId}</p>}
      </div>
    </Card>
  );
}

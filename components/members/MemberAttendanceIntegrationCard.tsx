import React from 'react';

type Props = {
  presenceRate?: number;
  lastAttendance?: string;
  totalMeetings?: number;
  currentStreak?: number;
  meetingsSinceLastPresence?: number | null;
};

export function MemberAttendanceIntegrationCard({
  presenceRate = 0,
  lastAttendance = 'Sem registro',
  totalMeetings = 0,
  currentStreak = 0,
  meetingsSinceLastPresence = null,
}: Props) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">Frequência individual</h2>
      <div className="mt-3 space-y-2 text-sm">
        <p>Presença: {presenceRate}%</p>
        <p>Reuniões avaliadas: {totalMeetings}</p>
        <p>Última participação: {lastAttendance}</p>
        <p>Sequência atual: {currentStreak} reunião(ões)</p>
        <p>
          Reuniões desde a última presença:{' '}
          {meetingsSinceLastPresence ?? 'Sem registro'}
        </p>
      </div>
    </section>
  );
}

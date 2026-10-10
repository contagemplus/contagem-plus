import React from 'react';

type Props = {
  memberName?: string;
  attendanceCount?: number;
  notesCount?: number;
  lastAttendance?: string;
  status?: string;
  presenceRate?: number;
  totalMeetings?: number;
};

export function MemberProfileInsightsCard({
  memberName,
  attendanceCount = 0,
  notesCount = 0,
  lastAttendance = 'Sem registro',
  status = 'Não informado',
  presenceRate = 0,
  totalMeetings = 0,
}: Props) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-base font-semibold">
        Resumo de acompanhamento
      </h2>

      <p className="mt-1 text-sm">
        {memberName || 'Membro'}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-lg border p-3">
          <p className="text-xs">Registros de frequência</p>
          <p className="text-lg font-semibold">{attendanceCount}</p>
        </div>

        <div className="rounded-lg border p-3">
          <p className="text-xs">Anotações</p>
          <p className="text-lg font-semibold">{notesCount}</p>
        </div>

        <div className="rounded-lg border p-3">
          <p className="text-xs">Última frequência</p>
          <p className="text-sm font-medium">{lastAttendance}</p>
        </div>

        <div className="rounded-lg border p-3">
          <p className="text-xs">Status</p>
          <p className="text-sm font-medium">{status}</p>
        </div>

        <div className="rounded-lg border p-3">
          <p className="text-xs">Presença</p>
          <p className="text-sm font-medium">{presenceRate}%</p>
          <p className="text-xs">{totalMeetings} reuniões avaliadas</p>
        </div>
      </div>
    </section>
  );
}

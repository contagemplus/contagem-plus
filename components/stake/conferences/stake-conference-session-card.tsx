'use client';

import { Card, MaterialSymbol } from '@/components/design-system';

type Props = {
  session: any;
};

const SESSION_LABELS: Record<string, string> = {
  opening_ball: 'Baile de abertura',
  youth_session: 'Sessão dos jovens',
  leadership_session: 'Sessão de líderes',
  adult_session: 'Sessão para adultos',
  general_session: 'Sessão geral',
  sunday_session: 'Sessão de domingo',
};

export function StakeConferenceSessionCard({ session }: Props) {
  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol name="event" size={20} />
        <h2 className="font-semibold">{session.title}</h2>
        {session.type && <span className="text-xs opacity-70">{SESSION_LABELS[session.type] || session.type}</span>}
      </div>
      {session.date && <p className="text-sm">{session.date}{session.startTime ? ` · ${session.startTime}` : ''}</p>}
      {session.location && <p className="text-sm">Local: {session.location}</p>}
      {session.presidingAuthority && <p className="text-sm">Presidida por: {session.presidingAuthority}</p>}
      {session.theme && <p className="text-sm">Tema: {session.theme}</p>}
      {session.onlineUrl && (
        <a
          href={session.onlineUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm underline"
        >
          Abrir transmissão online
        </a>
      )}
      {session.description && <p className="text-sm">{session.description}</p>}
      {session.assignedUnits?.length > 0 && (
        <div>
          <p className="text-sm font-semibold">Unidades com transmissão</p>
          <ul className="text-sm list-disc ml-5">
            {session.assignedUnits.map((unit:any)=><li key={unit.id}>{unit.name}</li>)}
          </ul>
        </div>
      )}
    </Card>
  );
}

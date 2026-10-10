'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card, MaterialSymbol } from '@/components/design-system';
import { getStakeConferenceProgramPreview } from '@/lib/services/stake-conferences';
import { StakeConferenceSessionCard } from '@/components/stake/conferences/stake-conference-session-card';

export default function ConferenciaProgramacaoPage() {
  const params = useParams();
  const id = String(params.id);
  const preview = getStakeConferenceProgramPreview(id);

  if (!preview?.conference) {
    return <Card className="p-5">Conferência não encontrada.</Card>;
  }

  return (
    <div className="space-y-5">
      <Link href={`/estaca/sumo/conferencias/${id}`} className="text-sm">← Voltar para conferência</Link>
      <header>
        <h1 className="text-2xl font-bold">Programação da Conferência</h1>
        <p className="text-sm text-on-surface-variant">Sessões e participantes</p>
      </header>
      <Card className="p-5 space-y-2">
        <h2 className="font-semibold">{preview.conference.title}</h2>
        {preview.conference.theme && <p>Tema: {preview.conference.theme}</p>}
      </Card>
      {preview.sessions.map((session: any) => (
        <StakeConferenceSessionCard key={session.id} session={session} />
      ))}
      {preview.sessions.length === 0 && <Card className="p-5">Nenhuma sessão cadastrada.</Card>}
    </div>
  );
}

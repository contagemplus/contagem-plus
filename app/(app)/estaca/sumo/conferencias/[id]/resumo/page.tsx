'use client';

import Link from 'next/link';
import { Card } from '@/components/design-system';
import { useParams } from 'next/navigation';
import { StakeConferenceFullSummaryCard } from '@/components/stake/conferences/stake-conference-full-summary-card';
import { 
  getStakeConferenceDetail,
  getStakeConferenceContent,
  getStakeConferenceProgramPreview,
  getStakeConferenceTransmissionOverview,
  getStakeConferenceAttendanceOverview,
  getConferenceAssignments
} from '@/lib/services/stake-conferences';

export default function ConferenciaResumo(){
  const params = useParams();
  const id = String(params.id);

  const detail = getStakeConferenceDetail(id);
  const content = getStakeConferenceContent(id);
  const transmissions = getStakeConferenceTransmissionOverview(id) || [];
  const attendance = getStakeConferenceAttendanceOverview(id);
  const assignments = getConferenceAssignments(id) || [];

  const { conference, sessions } = detail;

  if (!conference) {
    return <Card className="p-5">Conferência não encontrada.</Card>;
  }

  return (
    <div className="space-y-5">
      <Link href={`/estaca/sumo/conferencias/${id}`}>← Voltar para conferência</Link>

      <div>
        <h1 className="text-2xl font-bold">{conference.title}</h1>
        <p className="text-sm">Resumo administrativo da conferência</p>
      </div>

      <StakeConferenceFullSummaryCard title={conference.title} theme={conference.theme} authority={conference.presidingAuthority} />

      <section>
        <h2 className="font-semibold mb-2">Sessões</h2>
        {sessions.map(session => (
          <Card key={session.id} className="p-4 mb-2">
            <strong>{session.title}</strong>
            <div className="text-sm">{session.date} {session.startTime}</div>
            {session.location && <div className="text-sm">Local: {session.location}</div>}
          </Card>
        ))}
      </section>

      <section>
        <h2 className="font-semibold mb-2">Unidades por transmissão</h2>
        <Card className="p-4">
          {transmissions.length ? transmissions.map((item:any)=>(
            <div key={item.id}>{item.unitName || item.unitId}</div>
          )) : 'Nenhuma unidade cadastrada.'}
        </Card>
      </section>

      <section>
        <h2 className="font-semibold mb-2">Responsabilidades</h2>
        <Card className="p-4">
          {assignments.length ? assignments.map((item:any)=>(
            <div key={item.id}>{item.type}: {item.leaderName || item.leaderId || 'Sem responsável'}</div>
          )) : 'Nenhuma responsabilidade cadastrada.'}
        </Card>
      </section>

      <section>
        <h2 className="font-semibold mb-2">Participação numérica</h2>
        <Card className="p-4">
          Total registrado: {attendance?.total || 0}
        </Card>
      </section>

      {content && (
        <section>
          <h2 className="font-semibold mb-2">Informações adicionais</h2>
          <Card className="p-4">
            {content.generalNotes}
          </Card>
        </section>
      )}
    </div>
  );
}

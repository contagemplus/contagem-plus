'use client';

import { use } from 'react';
import Link from 'next/link';
import { BackButton, Card } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeSpeakingScheduleDetails } from '@/lib/services/stake-schedules';

export default function ScheduleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { stake } = useStakeScope();
  const data = stake ? getStakeSpeakingScheduleDetails(stake.id, id) : null;

  if (!data) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/escalas" />
        </div>
        <Card className="p-6 text-on-surface">
          <h1 className="text-xl font-semibold">Programação não encontrada</h1>
          <p className="mt-2 text-on-surface-variant">A programação de escala solicitada não foi encontrada ou não pertence a esta estaca.</p>
        </Card>
      </div>
    );
  }

 const program=data.program;

 return (
  <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
    <div className="pt-1">
      <BackButton href="/estaca/sumo/escalas" />
    </div>

    <header>
      <h1 className="text-2xl font-bold mt-1 text-on-surface">Escala de 4º Domingo</h1>
      <p className="text-on-surface-variant text-sm">{program.date}</p>
    </header>

  {program.topics?.length ? (
    <Card className="p-4">
      <h2 className="font-semibold">Tema da programação</h2>
      <div className="mt-2 space-y-1">
       {program.topics.map((topic:any,index:number)=>
        <div key={index}>
          <p>{topic.title}</p>
          {topic.link ? <a className="text-sm underline" href={topic.link}>Abrir referência</a> : null}
        </div>
       )}
      </div>
    </Card>
  ):null}

  <Card className="p-4">
   <b>Status:</b> {program.status}
   {program.generalNotes ? <p className="mt-2">{program.generalNotes}</p> : null}
  </Card>

  <Card className="p-4">
   <h2 className="font-semibold">Designações</h2>
   {data.assignments.length===0 ? (
    <p className="mt-3 text-sm">Nenhuma designação adicionada.</p>
   ) : data.assignments.map((a:any)=>
    <div key={a.id} className="mt-4 border-b pb-3">
      <p className="font-semibold">{a.speakerName || 'Sem discursante definido'}</p>
      <p className="text-sm">Unidade responsável: {a.responsibleUnitId}</p>
      {a.groupId ? <p className="text-sm">Grupo vinculado: {a.groupId}</p> : <p className="text-sm">Reunião principal</p>}
      {a.assignmentNotes ? <p className="text-sm mt-1">{a.assignmentNotes}</p> : null}
    </div>
   )}
  </Card>
 </div>
 );
}

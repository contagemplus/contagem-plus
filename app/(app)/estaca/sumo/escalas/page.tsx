'use client';

import Link from 'next/link';
import { MaterialSymbol, Card, PrimaryButton } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeSpeakingScheduleOverview } from '@/lib/services/stake-schedules';

export default function StakeSchedulesPage() {
  const { stake } = useStakeScope();
  const overview = stake ? getStakeSpeakingScheduleOverview(stake.id) : {
    upcomingPrograms: [],
    completedPrograms: [],
    canceledPrograms: [],
    nextProgram: undefined,
    nextMonthPrograms: [],
    metrics: { upcoming: 0, completed: 0 }
  };

  return (
    <div className="space-y-6">
      <header>
        <Link href="/estaca/sumo" className="text-sm">← Voltar para SUMO</Link>
        <h1 className="text-2xl font-bold text-management mt-3">Escalas de 4º Domingo</h1>
        <p className="text-on-surface-variant">Programação de discursos e designações da Estaca</p>
      </header>

      <Card className="p-4">
        <div className="flex gap-3 items-center">
          <MaterialSymbol name="calendar_month" size={24}/>
          <div>
            <p className="font-semibold">Próxima programação</p>
            <p className="text-sm">{overview.nextProgram ? overview.nextProgram.date : 'Nenhuma programação próxima'}</p>
            {overview.nextProgram?.topics?.length ? (
              <p className="text-sm mt-1">{overview.nextProgram.topics.map(t=>t.title).join(', ')}</p>
            ) : null}
          </div>
        </div>
      </Card>

      <section className="space-y-3">
        <div className="flex justify-between items-center"><h2 className="font-semibold">Programações</h2><Link href="/estaca/sumo/escalas/nova"><PrimaryButton>Nova escala</PrimaryButton></Link></div>
        {overview.upcomingPrograms.length === 0 && (
          <Card className="p-5">Nenhuma escala cadastrada</Card>
        )}
        {overview.upcomingPrograms.map(program => (
          <Card key={program.id} className="p-4">
            <div className="flex justify-between">
              <Link href={`/estaca/sumo/escalas/${program.id}`}><strong>{program.date}</strong></Link>
              <span>{program.status}</span>
            </div>
            {program.topics?.length ? (
              <p className="text-sm mt-2">{program.topics.map(t=>t.title).join(', ')}</p>
            ): null}
          </Card>
        ))}
      </section>
    </div>
  );
}

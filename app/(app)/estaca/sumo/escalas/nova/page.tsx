'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import { BackButton, Card, PrimaryButton, Input } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { createStakeSpeakingProgram } from '@/lib/services/stake-schedules';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';

export default function NewSchedulePage() {
  const { stake } = useStakeScope();
  const router = useRouter();
  const [date, setDate] = useState('');

  return (
    <CouncilEditGuard cardId="escalas" backHref="/estaca/sumo/escalas">
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/escalas" />
        </div>

        <header>
          <h1 className="text-2xl font-bold mt-1 text-on-surface">Nova escala de 4º Domingo</h1>
        </header>

        <Card className="p-4 space-y-4">
          <Input label="Data" value={date} onChange={(e: any) => setDate(e.target.value)} />
          <PrimaryButton
            onClick={() => {
              if (stake) {
                const p = createStakeSpeakingProgram(stake.id, { date });
                router.push(`/estaca/sumo/escalas/${p.id}/editar`);
              }
            }}
          >
            Criar rascunho
          </PrimaryButton>
        </Card>
      </div>
    </CouncilEditGuard>
  );
}

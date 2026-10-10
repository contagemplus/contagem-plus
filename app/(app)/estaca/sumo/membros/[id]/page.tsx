'use client';

import { use } from 'react';
import Link from 'next/link';
import { Card } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeSumoProfiles } from '@/lib/services/stake-sumo-profiles';
import { db } from '@/lib/storage';

export default function SumoMemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { stake } = useStakeScope();
  const member = db.getMember(id);
  const profile = getStakeSumoProfiles(stake.id).find(p => p.memberId === id);

  if (!member) {
    return <Card>Membro não encontrado.</Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-3"><Link href="/estaca/sumo/membros" className="text-sm">← Voltar para membros do Conselho da Estaca</Link><Link href={`/estaca/sumo/membros/${id}/editar`} className="text-sm">Editar perfil</Link></div>

      <Card>
        <h1 className="text-xl font-bold">{member.fullName}</h1>
        <p className="text-sm mt-1">Perfil de atuação do Conselho da Estaca</p>

        <div className="mt-4 space-y-2">
          <p><strong>Dia de relato:</strong> {profile?.reportSunday || 'Não informado'}</p>
          <p><strong>Data de apoio:</strong> {profile?.supportDate || 'Não informado'}</p>
          <p><strong>Quórum/Bispado:</strong> {profile?.quorumType || 'Não informado'}</p>
          <p><strong>Auditoria:</strong> {profile?.isAuditor ? 'Sim' : 'Não'}</p>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold">Resumo de atuação</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="border rounded p-3">
            <div className="text-xs">Unidade</div>
            <div className="font-medium">{profile?.unitId || 'Não informado'}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-xs">Responsável da Presidência</div>
            <div className="font-medium">{profile?.stakeLeaderId || 'Não informado'}</div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold">Responsabilidades</h2>
        {profile?.responsibilities?.length ? (
          <div className="mt-3 space-y-4">
            {['VA','RT','MORDOMIA','ORGANIZACAO'].map(type => {
              const items = profile.responsibilities.filter(r => r.type === type);
              if (!items.length) return null;
              return (
                <div key={type}>
                  <h3 className="text-sm font-semibold">{type}</h3>
                  <ul className="mt-2 space-y-2">
                    {items.map(r => (
                      <li key={r.id} className="border rounded p-2">
                        <strong>{r.code}</strong>
                        <div className="text-sm">{r.label}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm mt-2">Nenhuma responsabilidade cadastrada.</p>
        )}
      </Card>
    </div>
  );
}

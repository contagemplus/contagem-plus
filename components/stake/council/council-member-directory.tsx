import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';
import { getCouncilMemberResponsibilities } from '@/lib/services/stake-council-responsibilities';

export function CouncilMemberDirectory() {
  const members = getCouncilMemberResponsibilities();

  if (!members.length) {
    return (
      <section className="rounded-3xl border border-outline-variant bg-surface p-5">
        <div className="flex items-center gap-3">
          <MaterialSymbol name="group" size={26} className="text-management" />
          <h2 className="text-lg font-semibold text-management">Membros do Conselho</h2>
        </div>
        <p className="mt-3 text-sm text-on-surface-variant">
          Os membros do Conselho serão cadastrados pela administração da Estaca com
          suas responsabilidades, unidades acompanhadas, mordomias e indicadores relacionados.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {members.map((member) => (
        <Link href={`/estaca/conselho/membros/${member.id}`} key={member.id} className="block rounded-3xl border border-outline-variant bg-surface p-5">
          <h3 className="font-semibold text-management">{member.name}</h3>
          <p className="text-sm text-on-surface-variant">{member.originUnit}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {member.responsibilities.map((item) => (
              <span key={item} className="rounded-full bg-neutral-container text-on-neutral-container px-3 py-1">{item}</span>
            ))}
          </div>
        </Link>
      ))}
    </div>
  );
}

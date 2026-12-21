import { MaterialSymbol } from '@/components/design-system';
import type { CouncilMemberResponsibilityRecord } from '@/lib/services/stake-council-responsibilities';

export function CouncilMemberLeadershipProfileCard({ member }: { member: CouncilMemberResponsibilityRecord }) {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="account_circle" size={28} className="text-management" />
        <div>
          <h2 className="font-bold text-management">Perfil de atuação</h2>
          <p className="text-sm text-on-surface-variant">
            Visão geral das responsabilidades deste membro do Sumo Conselho
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 text-sm">
        <div className="rounded-2xl bg-neutral-container text-on-neutral-container p-3">
          <strong>Unidade de origem</strong>
          <p>{member.originUnit || 'Não informado'}</p>
        </div>

        <div className="rounded-2xl bg-neutral-container text-on-neutral-container p-3">
          <strong>Presidência responsável</strong>
          <p>{member.supportedBy || 'Não informado'}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-outline-variant p-3">
        <strong className="text-management">Resumo da atuação</strong>
        <p className="mt-1 text-sm text-on-surface-variant">
          Este perfil organiza responsabilidades, unidades acompanhadas e indicadores
          relacionados. Ele serve como referência para apoiar líderes locais e manter
          a integração das mordomias.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {member.assignedUnits.map(unit => (
          <span key={unit} className="rounded-full bg-neutral-container text-on-neutral-container px-3 py-1 text-sm">
            Unidade: {unit}
          </span>
        ))}
      </div>
    </section>
  );
}

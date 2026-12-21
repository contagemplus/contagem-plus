import { MaterialSymbol } from '@/components/design-system';
import type { CouncilMemberResponsibilityRecord } from '@/lib/services/stake-council-responsibilities';

export function CouncilMemberProfile({ member }: { member: CouncilMemberResponsibilityRecord }) {
  const sections = [
    {title:'Responsabilidades', icon:'assignment', items: member.responsibilities},
    {title:'Mordomias', icon:'stars', items: member.organizations},
    {title:'Indicadores relacionados', icon:'monitoring', items: member.relatedIndicators},
    {title:'Unidades acompanhadas', icon:'location_on', items: member.assignedUnits},
  ];

  return <div className="space-y-4">
    <section className="rounded-3xl border border-outline-variant bg-surface p-5">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="person" size={28} className="text-management" />
        <div>
          <h2 className="text-xl font-bold text-management">{member.name}</h2>
          <p className="text-sm text-on-surface-variant">{member.originUnit || 'Unidade não informada'}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 text-sm">
        {member.supportedBy && <p><strong>Presidência responsável:</strong> {member.supportedBy}</p>}
        {member.supportDate && <p><strong>Data de apoio:</strong> {member.supportDate}</p>}
        {member.phone && <p><strong>Telefone:</strong> {member.phone}</p>}
      </div>
    </section>
    {sections.filter(s=>s.items.length).map(s=><section key={s.title} className="rounded-3xl border border-outline-variant bg-surface p-5">
      <div className="flex items-center gap-2"><MaterialSymbol name={s.icon} size={22} className="text-management"/><h3 className="font-semibold text-management">{s.title}</h3></div>
      <div className="mt-3 flex flex-wrap gap-2">{s.items.map(i=><span key={i} className="rounded-full bg-neutral-container text-on-neutral-container px-3 py-1 text-sm">{i}</span>)}</div>
    </section>)}
  </div>
}

import { Card, MaterialSymbol } from '@/components/design-system';

export interface CouncilMemberResponsibility {
  name: string;
  originUnit?: string;
  stakeLeader?: string;
  responsibilities?: string[];
  organizations?: string[];
  indicators?: string[];
}

export default function CouncilMemberProfileCard({
  member,
}: {
  member: CouncilMemberResponsibility;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <MaterialSymbol name="person" size={24} />
        <div>
          <h2 className="font-semibold text-on-surface">{member.name}</h2>
          <p className="text-sm text-on-surface-variant">
            Perfil de responsabilidade no Conselho
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3 text-sm">
        {member.originUnit && (
          <div>
            <span className="font-medium">Unidade de origem:</span> {member.originUnit}
          </div>
        )}
        {member.stakeLeader && (
          <div>
            <span className="font-medium">Responsável pela Presidência:</span>{' '}
            {member.stakeLeader}
          </div>
        )}
        {member.responsibilities?.length ? (
          <div>
            <span className="font-medium">Responsabilidades:</span>
            <ul className="mt-1 list-disc pl-5">
              {member.responsibilities.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ) : null}
        {member.organizations?.length ? (
          <div>
            <span className="font-medium">Organizações:</span> {member.organizations.join(', ')}
          </div>
        ) : null}
        {member.indicators?.length ? (
          <div>
            <span className="font-medium">Indicadores relacionados:</span>{' '}
            {member.indicators.join(', ')}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

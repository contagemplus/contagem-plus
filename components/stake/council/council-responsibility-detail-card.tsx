import { Card, MaterialSymbol } from '@/components/design-system';

export interface CouncilResponsibilityDetail {
  title: string;
  member?: string;
  units?: string[];
  stewardship?: string;
  indicators?: string[];
  history?: string;
}

export default function CouncilResponsibilityDetailCard({
  responsibility,
}: {
  responsibility: CouncilResponsibilityDetail;
}) {
  return (
    <Card className="p-5">
      <div className="flex gap-3 items-start">
        <MaterialSymbol name="assignment_ind" size={24} />
        <div>
          <h2 className="font-semibold text-on-surface">{responsibility.title}</h2>
          <p className="text-sm text-on-surface-variant">
            Visão detalhada da responsabilidade no Conselho
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3 text-sm">
        {responsibility.member && <p><strong>Responsável:</strong> {responsibility.member}</p>}
        {responsibility.stewardship && <p><strong>Mordomia:</strong> {responsibility.stewardship}</p>}
        {responsibility.units?.length ? (
          <div><strong>Unidades relacionadas:</strong>
            <ul className="list-disc pl-5 mt-1">{responsibility.units.map(u => <li key={u}>{u}</li>)}</ul>
          </div>
        ) : null}
        {responsibility.indicators?.length ? (
          <p><strong>Indicadores relacionados:</strong> {responsibility.indicators.join(', ')}</p>
        ) : null}
        {responsibility.history && <p><strong>Histórico:</strong> {responsibility.history}</p>}
      </div>
    </Card>
  );
}

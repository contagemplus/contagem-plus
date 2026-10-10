import { Card, MaterialSymbol } from '@/components/design-system';

interface Props {
  attendeeMemberIds?: string[];
}

export function CouncilMeetingAttendeesCard({ attendeeMemberIds = [] }: Props) {
  if (!attendeeMemberIds.length) return null;

  return (
    <Card className="p-4 border border-outline-variant/30 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol name="groups" size={21} />
        <h2 className="font-semibold">Participantes da reunião</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Líderes registrados como participantes desta reunião.
      </p>
      <ul className="space-y-1 text-sm">
        {attendeeMemberIds.map((memberId) => (
          <li key={memberId}>{memberId}</li>
        ))}
      </ul>
    </Card>
  );
}

import { Card } from '@/components/design-system';

export function CouncilMeetingAdvancedSummary({
  meeting,
}: {
  meeting?: {
    date?: string;
    president?: string;
    topics?: string[];
    conclusions?: string[];
  };
}) {
  if (!meeting) return null;

  return (
    <Card className="p-4 space-y-2">
      <h3 className="font-semibold">Resumo da última reunião</h3>
      {meeting.date && <p className="text-sm">{meeting.date}</p>}
      {meeting.president && (
        <p className="text-sm">Presidida por: {meeting.president}</p>
      )}

      {meeting.topics?.length ? (
        <div>
          <p className="font-medium">Assuntos discutidos</p>
          {meeting.topics.map((topic) => (
            <p key={topic} className="text-sm">{topic}</p>
          ))}
        </div>
      ) : null}

      {meeting.conclusions?.length ? (
        <div>
          <p className="font-medium">Conclusões</p>
          {meeting.conclusions.map((item) => (
            <p key={item} className="text-sm">{item}</p>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

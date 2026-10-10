export function CouncilMeetingSummary({
  meeting,
}: {
  meeting?: {
    date?: string;
    topics?: string[];
    decisions?: string[];
  };
}) {
  if (!meeting) return null;

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Última reunião do Conselho
      </h3>

      {meeting.date && (
        <p className="text-sm">{meeting.date}</p>
      )}

      {meeting.topics?.map((topic) => (
        <p key={topic} className="text-sm">
          {topic}
        </p>
      ))}

      {meeting.decisions?.length ? (
        <div className="mt-2">
          <p className="font-medium">Encaminhamentos</p>
          {meeting.decisions.map((item) => (
            <p key={item} className="text-sm">{item}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

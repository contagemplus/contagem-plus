export function StakeConferenceCard({
  title,
  date,
  visible = true,
}: {
  title: string;
  date?: string;
  visible?: boolean;
}) {
  if (!visible) return null;

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">{title}</h3>
      {date && <p className="text-sm mt-2">{date}</p>}
    </section>
  );
}

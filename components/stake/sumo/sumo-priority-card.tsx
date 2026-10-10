export function SumoPriorityCard({
  title,
  priority,
}: {
  title: string;
  priority: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm mt-2">
        Prioridade: {priority}
      </p>
    </section>
  );
}

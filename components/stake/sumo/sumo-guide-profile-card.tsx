import Link from 'next/link';

export function SumoGuideProfileCard({ memberId }: { memberId: string }) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">📘 Guia de Atuação</h3>
      <p className="text-sm">
        Consulte as orientações relacionadas às suas mordomias e responsabilidades.
      </p>
      <Link href={`/estaca/sumo/guia-atuacao?member=${memberId}`}>
        Abrir Guia
      </Link>
    </section>
  );
}

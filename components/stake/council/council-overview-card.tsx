import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';

const items = [
  { title: 'Minhas responsabilidades', description: 'Consulte unidades, organizações e responsabilidades designadas.', icon: 'person_search', href: '/estaca/conselho/responsabilidades' },
  { title: 'Membros do Conselho', description: 'Visualize os líderes e suas responsabilidades na Estaca.', icon: 'groups', href: '/estaca/conselho/membros' },
  { title: 'Reuniões do Conselho', description: 'Acesse registros e informações das reuniões do Conselho.', icon: 'event_note', href: '/estaca/conselho/reunioes' },
  { title: 'Guia de Atuação', description: 'Consulte orientações e referências para as responsabilidades.', icon: 'menu_book', href: '/estaca/conselho/guia-atuacao' },
];

export default function CouncilOverviewCard() {
  return (
    <section className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <Link key={item.title} href={item.href}>
          <Card className="h-full p-4 transition hover:shadow-md">
            <div className="flex gap-3">
              <MaterialSymbol name={item.icon} size={24} />
              <div>
                <h2 className="font-semibold text-on-surface">{item.title}</h2>
                <p className="mt-1 text-sm text-on-surface-variant">{item.description}</p>
              </div>
            </div>
          </Card>
        </Link>
      ))}
    </section>
  );
}

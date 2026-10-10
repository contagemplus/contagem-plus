import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';

const members = [
  { name: 'Membros do Conselho', description: 'Visualize os líderes, suas unidades acompanhadas e responsabilidades.' },
];

export default function CouncilMembersListCard() {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="groups" size={28} className="text-management" />
        <div>
          <h2 className="text-lg font-semibold text-management">Membros do Conselho</h2>
          <p className="text-sm text-on-surface-variant">
            Líderes do Conselho da Estaca e suas responsabilidades.
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-surface-container p-4">
        <p className="text-sm text-on-surface-variant">
          A estrutura está preparada para receber os dados dos membros do Conselho,
          incluindo unidades acompanhadas, mordomias, organizações e indicadores relacionados.
        </p>
      </div>
      <Link href="/estaca/conselho/membros" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
        Acessar membros do Conselho
        <MaterialSymbol name="arrow_forward" size={18} />
      </Link>
    </section>
  );
}

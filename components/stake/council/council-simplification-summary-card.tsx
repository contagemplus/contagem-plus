import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';

export default function CouncilSimplificationSummaryCard() {
  const sections = [
    ['Responsabilidades', 'Definir quem acompanha cada área e unidade.'],
    ['Guia de Atuação', 'Consultar orientações relacionadas às mordomias.'],
    ['Registros', 'Manter memória institucional das reuniões e conferências.'],
    ['Indicadores', 'Acompanhar informações relacionadas às responsabilidades.'],
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="account_tree" size={24} />
        <div>
          <h2 className="font-bold">Organização do Conselho</h2>
          <p className="text-sm text-on-surface-variant">
            Visão simplificada das áreas do módulo e como elas se relacionam.
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        {sections.map(([title, description]) => (
          <div key={title} className="rounded-xl bg-surface-container p-3">
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-on-surface-variant">{description}</p>
          </div>
        ))}
      </div>

      <Link href="/estaca/conselho" className="text-sm font-semibold text-primary">
        Ver estrutura do Conselho
      </Link>
    </section>
  );
}

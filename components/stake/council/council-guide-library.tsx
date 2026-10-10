import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';

const sections = [
  {
    title: 'Responsabilidades do Conselho',
    description: 'Consulte responsabilidades, mordomias e áreas de atuação dos líderes.',
    icon: 'groups',
  },
  {
    title: 'Visão da Área (VA)',
    description: 'Consulte os indicadores relacionados às responsabilidades do Conselho.',
    icon: 'analytics',
  },
  {
    title: 'Relatório Trimestral (RT)',
    description: 'Consulte referências e informações relacionadas ao acompanhamento das unidades.',
    icon: 'description',
  },
  {
    title: 'Manual Geral da Igreja',
    description: 'Acesso rápido às referências oficiais relacionadas às responsabilidades dos líderes.',
    icon: 'menu_book',
  },
];

export default function CouncilGuideLibrary() {
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start gap-3">
          <MaterialSymbol name="school" size={24} />
          <div>
            <h2 className="font-semibold">Guia de Atuação</h2>
            <p className="text-sm text-on-surface-variant">
              Material de consulta para apoiar os líderes do Conselho em suas responsabilidades.
            </p>
          </div>
        </div>
      </Card>

      {sections.map((section) => (
        <Card key={section.title}>
          <div className="flex items-start gap-3">
            <MaterialSymbol name={section.icon} size={22} />
            <div>
              <h3 className="font-semibold">{section.title}</h3>
              <p className="text-sm text-on-surface-variant">{section.description}</p>
            </div>
          </div>
        </Card>
      ))}

      <Link
        href="https://www.churchofjesuschrist.org/study/manual/general-handbook?lang=por"
        target="_blank"
        className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
      >
        <MaterialSymbol name="open_in_new" size={18} />
        Abrir Manual Geral
      </Link>
    </div>
  );
}

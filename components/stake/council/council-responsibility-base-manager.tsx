import { MaterialSymbol } from '@/components/design-system';

const sections = [
  { title: 'Mordomias', icon: 'assignment_ind', description: 'Adicionar, editar ou organizar as áreas de responsabilidade dos líderes.' },
  { title: 'Organizações', icon: 'groups', description: 'Gerenciar as organizações relacionadas às responsabilidades.' },
  { title: 'Visão da Área', icon: 'insights', description: 'Manter referências utilizadas pelos líderes do Conselho.' },
  { title: 'Relatório Trimestral', icon: 'description', description: 'Organizar referências relacionadas aos relatórios.' },
];

export default function CouncilResponsibilityBaseManager() {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-management">Gerenciar bases de responsabilidades</h2>
        <p className="text-sm text-on-surface-variant">
          Cadastros que podem ser mantidos pela liderança da Estaca para organizar as responsabilidades do Conselho.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {sections.map((item) => (
          <button key={item.title} className="rounded-2xl bg-surface-container p-4 text-left flex gap-3 hover:opacity-90">
            <MaterialSymbol name={item.icon} size={24} />
            <div>
              <h3 className="font-semibold">{item.title}</h3>
              <p className="text-sm text-on-surface-variant">{item.description}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';
import CouncilResponsibilityBasesAdminCard from '@/components/stake/council/council-responsibility-bases-admin-card';

export default function BasesResponsabilidadesPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link href="/estaca/conselho" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <MaterialSymbol name="arrow_back" size={18} /> Voltar para Conselho
        </Link>
        <h1 className="text-2xl font-bold text-management">Bases de responsabilidades</h1>
        <p className="text-sm text-on-surface-variant">
          Cadastros que apoiam a organização das responsabilidades dos membros do Conselho.
        </p>
      </header>
      <CouncilResponsibilityBasesAdminCard />
    </div>
  );
}

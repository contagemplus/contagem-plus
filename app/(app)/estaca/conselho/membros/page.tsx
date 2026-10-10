import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';
import { CouncilMemberDirectory } from '@/components/stake/council/council-member-directory';
import { CouncilMemberManagementPanel } from '@/components/stake/council/council-member-management-panel';

export default function ConselhoMembrosPage() {
  return (
    <div className="space-y-6">
      <Link href="/estaca/conselho" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
        <MaterialSymbol name="arrow_back" size={18} /> Voltar para Conselho
      </Link>

      <header>
        <h1 className="text-2xl font-bold text-management">Membros do Conselho</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Consulte os membros do Conselho, suas responsabilidades e mordomias.
        </p>
      </header>

      <CouncilMemberDirectory />
      <CouncilMemberManagementPanel />
    </div>
  );
}

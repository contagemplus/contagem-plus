import { BackButton } from '@/components/design-system';
import { CouncilMemberDirectory } from '@/components/stake/council/council-member-directory';
import { CouncilMemberManagementPanel } from '@/components/stake/council/council-member-management-panel';

export default function ConselhoMembrosPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
            Membros do Conselho
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            Consulte os membros do Conselho, suas responsabilidades e mordomias.
          </p>
        </header>
      </div>

      <CouncilMemberDirectory />
      <CouncilMemberManagementPanel />
    </div>
  );
}

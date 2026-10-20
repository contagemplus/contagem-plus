import { BackButton } from '@/components/design-system';
import CouncilResponsibilityBasesAdminCard from '@/components/stake/council/council-responsibility-bases-admin-card';

export default function BasesResponsabilidadesPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
            Bases de responsabilidades
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            Cadastros que apoiam a organização das responsabilidades dos membros do Conselho.
          </p>
        </header>
      </div>
      <CouncilResponsibilityBasesAdminCard />
    </div>
  );
}

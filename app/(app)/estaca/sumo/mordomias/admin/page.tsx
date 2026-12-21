import Link from 'next/link';
import { BackButton } from '@/components/design-system';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import { getGuideTopics } from '@/lib/services/stake-sumo-guide';

export default function GuiaAtuacaoAdminPage() {
  const topics = getGuideTopics ? getGuideTopics() : [];

  return (
    <CouncilEditGuard cardId="mordomias" backHref="/estaca/sumo/mordomias">
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/sumo/mordomias" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Administração do Guia de Atuação
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-1">
              Área destinada à Presidência da Estaca para organizar conteúdos do Guia.
            </p>
          </div>
        </div>

        <section className="space-y-3">
          {topics.map((topic:any) => (
            <div key={topic.id} className="rounded-lg border p-3">
              <div className="font-medium">{topic.title}</div>
              <div className="text-sm">{topic.type} {topic.code ? `• ${topic.code}` : ''}</div>
              <Link href={`/estaca/sumo/mordomias/admin/${topic.id}`} className="mt-2 inline-block rounded border px-3 py-1 text-sm">
                Editar conteúdo
              </Link>
            </div>
          ))}
        </section>
      </div>
    </CouncilEditGuard>
  );
}

import { BackButton } from '@/components/design-system';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import { getGuideTopics } from '@/lib/services/stake-sumo-guide';
import GuideTopicEditor from '@/components/stake/management/guide-topic-editor';

export default async function EditarGuiaTopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const topics = getGuideTopics ? getGuideTopics() : [];
  const topic = topics.find((item: any) => item.id === id);

  if(!topic){
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/mordomias/admin" />
        </div>
        <p className="p-4 text-sm text-on-surface-variant">Tópico não encontrado.</p>
      </div>
    );
  }

  return (
    <CouncilEditGuard cardId="mordomias" backHref="/estaca/sumo/mordomias">
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/sumo/mordomias/admin" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Editar tópico do Guia
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-1">
              Atualize o conteúdo utilizado na orientação dos membros do SUMO.
            </p>
          </div>
        </div>
        <GuideTopicEditor topic={topic} />
      </div>
    </CouncilEditGuard>
  );
}

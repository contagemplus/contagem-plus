'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { BackButton, Card, PrimaryButton, Input, TextArea, toast } from '@/components/design-system';
import { getStakeScheduleUnits, getUnitGroupsForSchedule, addStakeSpeakingAssignmentForStake } from '@/lib/services/stake-schedules';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeSpeakingScheduleDetails, updateStakeSpeakingProgram, publishStakeSpeakingProgram } from '@/lib/services/stake-schedules';
import { getStakeSpeakerOptions } from '@/lib/services/stake-leadership';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';

export default function EditSchedulePage() {
  const { stake } = useStakeScope();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const details = stake ? getStakeSpeakingScheduleDetails(stake.id, params.id) : null;
  const [date, setDate] = useState(details?.program.date || '');
  const [notes, setNotes] = useState(details?.program.generalNotes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  if (!details || !stake) {
    return (
      <CouncilEditGuard cardId="escalas" backHref="/estaca/sumo/escalas">
        <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
          <div className="pt-1">
            <BackButton href="/estaca/sumo/escalas" />
          </div>
          <Card className="p-6 text-on-surface">
            <h1 className="text-xl font-semibold">Programação não encontrada</h1>
            <p className="mt-2 text-on-surface-variant">A programação solicitada para edição não foi encontrada ou não pertence a esta estaca.</p>
          </Card>
        </div>
      </CouncilEditGuard>
    );
  }

  const handleSave = () => {
    setIsSaving(true);
    try {
      updateStakeSpeakingProgram(stake.id, params.id, { date, generalNotes: notes });
      toast.success('Programação salva com sucesso!');
      router.push(`/estaca/sumo/escalas/${params.id}`);
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao salvar programação.');
      setIsSaving(false);
    }
  };

  const handlePublish = () => {
    setIsPublishing(true);
    try {
      publishStakeSpeakingProgram(stake.id, params.id);
      toast.success('Programação publicada com sucesso!');
      router.refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao publicar programação.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <CouncilEditGuard cardId="escalas" backHref="/estaca/sumo/escalas">
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/escalas/${params.id}`} />
        </div>
        <header>
          <h1 className="text-2xl font-bold mt-1 text-on-surface">Editar escala de 4º Domingo</h1>
        </header>
        <Card className="p-4 space-y-4">
          <Input label="Data" value={date} onChange={(e: any) => setDate(e.target.value)} />
          <TextArea label="Observações" value={notes} onChange={(e: any) => setNotes(e.target.value)} />
          <div className="flex gap-3">
            <PrimaryButton onClick={handleSave} isLoading={isSaving}>
              Salvar
            </PrimaryButton>
            {details.program.status === 'draft' && (
              <PrimaryButton onClick={handlePublish} isLoading={isPublishing}>
                Publicar
              </PrimaryButton>
            )}
          </div>
        </Card>
        <AssignmentEditor stakeId={stake.id} programId={params.id} />
      </div>
    </CouncilEditGuard>
  );
}

function AssignmentEditor({ stakeId, programId }: { stakeId: string; programId: string }) {
  const units = getStakeScheduleUnits(stakeId);
  const speakers = getStakeSpeakerOptions(stakeId);
  const [unitId, setUnitId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [speakerLeaderId, setSpeakerLeaderId] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const groups = unitId ? getUnitGroupsForSchedule(unitId) : [];
  const selectedSpeaker = speakers.find(s => s.id === speakerLeaderId);

  const handleAddAssignment = () => {
    if (!unitId) {
      toast.error('Selecione uma unidade para a designação.');
      return;
    }
    setIsAdding(true);
    try {
      addStakeSpeakingAssignmentForStake(stakeId, {
        programId,
        responsibleUnitId: unitId,
        groupId: groupId || undefined,
        speakerLeaderId: speakerLeaderId || undefined,
        speakerMemberId: speakerLeaderId || undefined,
        speakerName: selectedSpeaker?.name,
        status: 'scheduled'
      });
      toast.success('Designação adicionada com sucesso!');
      location.reload();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao adicionar designação.');
      setIsAdding(false);
    }
  };

  return (
    <Card className="p-4 space-y-3">
      <h2 className="font-semibold">Designações</h2>

      <select value={unitId} onChange={e => { setUnitId(e.target.value); setGroupId(''); }} className="w-full border rounded p-2">
        <option value="">Selecionar unidade</option>
        {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>

      {groups.length > 0 && (
        <select value={groupId} onChange={e => setGroupId(e.target.value)} className="w-full border rounded p-2">
          <option value="">Reunião principal</option>
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}

      <select value={speakerLeaderId} onChange={e => setSpeakerLeaderId(e.target.value)} className="w-full border rounded p-2">
        <option value="">Selecionar líder</option>
        {speakers.map(s => <option key={s.id} value={s.id}>{s.name} — {s.role}</option>)}
      </select>

      <PrimaryButton onClick={handleAddAssignment} isLoading={isAdding}>
        Adicionar designação
      </PrimaryButton>
    </Card>
  );
}

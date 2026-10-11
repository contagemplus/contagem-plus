'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { Card, PrimaryButton, toast } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { db } from '@/lib/storage';
import { getStakeSumoProfiles, saveStakeSumoProfile, SUMO_RESPONSIBILITY_OPTIONS, SUMO_MORDOMIA_OPTIONS, SUMO_ORGANIZATION_OPTIONS } from '@/lib/services/stake-sumo-profiles';
import { getStakeLeadershipSummary } from '@/lib/services/stake-leadership';
import { generateId } from '@/lib/utils/id';
import type { StakeSumoResponsibility } from '@/lib/types';

interface SumoOptionItem {
  type: StakeSumoResponsibility['type'];
  code: string;
  label: string;
}

interface StakeLeaderOption {
  id: string;
  name: string;
}

export default function EditSumoProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { stake } = useStakeScope();
  const member = db.getMember(id);
  const old = getStakeSumoProfiles(stake.id).find(p => p.memberId === id);
  const [items, setItems] = useState<StakeSumoResponsibility[]>(old?.responsibilities || []);
  const [auditor, setAuditor] = useState(!!old?.isAuditor);
  const [reportSunday, setReportSunday] = useState(old?.reportSunday || '');
  const [supportDate, setSupportDate] = useState(old?.supportDate || '');
  const [quorumType, setQuorumType] = useState(old?.quorumType || '');
  const [unitId, setUnitId] = useState(old?.unitId || member?.unitId || '');
  const [stakeLeaderId, setStakeLeaderId] = useState(old?.stakeLeaderId || '');
  const [isSaving, setIsSaving] = useState(false);
  const selectedUnit = db.getUnits().find(u => u.id === unitId);
  const quorumOptions = selectedUnit ? [
    `Bispado - ${selectedUnit.name}`,
    `Quórum de Élderes - ${selectedUnit.name}`
  ] : [];

  function toggle(option: SumoOptionItem) {
    setItems(prev => prev.some(r => r.type === option.type && r.code === option.code)
      ? prev.filter(r => !(r.type === option.type && r.code === option.code))
      : [...prev, { id: generateId(), ...option }]);
  }

  function save() {
    setIsSaving(true);
    try {
      saveStakeSumoProfile({
        id: old?.id || generateId(),
        stakeId: stake.id,
        memberId: id,
        responsibilities: items,
        isAuditor: auditor,
        reportSunday,
        supportDate,
        quorumType,
        stakeLeaderId,
        unitId,
        createdAt: old?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      toast.success('Perfil atualizado com sucesso!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar perfil.');
    } finally {
      setIsSaving(false);
    }
  }

  if (!member) {
    return (
      <div className="space-y-4">
        <Link href="/estaca/sumo/membros" className="text-sm">← Voltar</Link>
        <Card className="p-6 text-on-surface">
          <h1 className="text-xl font-semibold">Membro não encontrado</h1>
          <p className="mt-2 text-on-surface-variant">O membro solicitado não foi localizado nesta base de dados.</p>
        </Card>
      </div>
    );
  }
  const options: SumoOptionItem[] = [...SUMO_RESPONSIBILITY_OPTIONS, ...SUMO_MORDOMIA_OPTIONS, ...SUMO_ORGANIZATION_OPTIONS];
  const leadership = getStakeLeadershipSummary(stake.id);
  const stakeLeaders: StakeLeaderOption[] = (leadership.presidency || [])
    .map(item => ({ id: item.memberId, name: item.memberName }))
    .filter((v, i, a) => a.findIndex(x => x.id === v.id) === i);
 return <div className="space-y-4">
 <Link href={`/estaca/sumo/membros/${id}`}>← Voltar</Link>
 <Card>
 <h1 className="font-bold text-xl">Editar perfil do Conselho da Estaca</h1>
 <p>{member.fullName}</p>
 </Card>
 <Card>
 <h2 className="font-bold">Dados administrativos</h2>
 <div className="grid gap-3 mt-3">
  <label>Dia de relato
   <select className="border rounded p-2 w-full" value={reportSunday} onChange={e=>setReportSunday(e.target.value)}>
    <option value="">Selecionar</option>
    {['1º domingo','2º domingo','3º domingo','4º domingo'].map(x=><option key={x}>{x}</option>)}
   </select>
  </label>
  <label>Data de apoio
   <input className="border rounded p-2 w-full" type="date" value={supportDate} onChange={e=>setSupportDate(e.target.value)}/>
  </label>
  <label>Quórum/Bispado
   <select className="border rounded p-2 w-full" value={quorumType} onChange={e=>setQuorumType(e.target.value)}>
    <option value="">Selecionar</option>
    {quorumOptions.map((q:string)=><option key={q} value={q}>{q}</option>)}
   </select>
  </label>
  <label>Líder da Presidência da Estaca responsável
   <select className="border rounded p-2 w-full" value={stakeLeaderId} onChange={e=>setStakeLeaderId(e.target.value)}>
    <option value="">Selecionar</option>
    {stakeLeaders.map(leader => <option key={leader.id} value={leader.id}>{leader.name}</option>)}
   </select>
  </label>
  <label>Unidade
   <select className="border rounded p-2 w-full" value={unitId} onChange={e=>setUnitId(e.target.value)}>
    <option value="">Selecionar</option>
    {db.getUnits().map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
   </select>
  </label>
 </div>
 </Card>
 <Card>
 <h2 className="font-bold">Responsabilidades e mordomias</h2>
 <div className="grid gap-2 mt-3">
 {options.map(o=><button className="border rounded p-2 text-left" key={`${o.type}_${o.code}`} onClick={()=>toggle(o)}>
 {items.some(i=>i.type === o.type && i.code===o.code)?'✓ ':''}{o.label}
 </button>)}
 </div>
 </Card>
 <Card>
 <label><input type="checkbox" checked={auditor} onChange={e=>setAuditor(e.target.checked)}/> Participa da Auditoria da Estaca</label>
 </Card>
 <PrimaryButton onClick={save} isLoading={isSaving}>Salvar alterações</PrimaryButton>
 </div>
}

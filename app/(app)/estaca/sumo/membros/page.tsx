'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { Card, Input, PrimaryButton, Select, Checkbox, toast } from '@/components/design-system';
import { db } from '@/lib/storage';
import { getStakeSumoProfiles, saveStakeSumoProfile, SUMO_RESPONSIBILITY_OPTIONS, SUMO_MORDOMIA_OPTIONS, SUMO_ORGANIZATION_OPTIONS } from '@/lib/services/stake-sumo-profiles';
import { getStakeLeadershipSummary } from '@/lib/services/stake-leadership';
import { generateId } from '@/lib/utils/id';
import type { StakeSumoProfile, StakeSumoResponsibility } from '@/lib/types';

export default function SumoMembersPage() {
  const { stake } = useStakeScope();
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState('');
  const [responsibilities,setResponsibilities]=useState<StakeSumoResponsibility[]>([]);
  const [auditor,setAuditor]=useState(false);
  const [reportSunday,setReportSunday]=useState('');
  const [supportDate,setSupportDate]=useState('');
  const [quorumType,setQuorumType]=useState('');
  const [stakeLeaderId,setStakeLeaderId]=useState('');
  const [unitId,setUnitId]=useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [,refresh]=useState(0);

  useEffect(()=>{},[]);

  const leadership = useMemo(() => getStakeLeadershipSummary(stake.id), [stake.id]);
  const councilMembers = useMemo(() => [
    ...leadership.presidency.map(p=>({id:p.memberId, fullName:p.memberName, role:p.title})),
    ...leadership.highCouncil.map(p=>({id:p.memberId, fullName:p.memberName, role:p.title})),
  ].filter((m,index,arr)=>arr.findIndex(x=>x.id===m.id)===index), [leadership]);
  const members = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return councilMembers;
    return councilMembers.filter(m=>m.fullName.toLowerCase().includes(q));
  }, [councilMembers, search]);
  const profiles = useMemo(() => getStakeSumoProfiles(stake.id), [stake.id]);
  const selectedMember = useMemo(() => {
    if (!selected) return undefined;
    return db.getMembers().find(m=>m.id===selected);
  }, [selected]);

  function toggle(option:any){
    setResponsibilities(prev=>{
      const exists=prev.some(r=>r.type === option.type && r.code===option.code);
      if(exists) return prev.filter(r=>!(r.type === option.type && r.code===option.code));
      return [...prev,{id:generateId(),...option}];
    });
  }

  function open(memberId:string){
    setSelected(memberId);
    const old=profiles.find(p=>p.memberId===memberId);
    setResponsibilities(old?.responsibilities||[]);
    setAuditor(old?.isAuditor||false);
    setReportSunday(old?.reportSunday||'');
    setSupportDate(old?.supportDate||'');
    setQuorumType(old?.quorumType||'');
    setStakeLeaderId(old?.stakeLeaderId||'');
    setUnitId(old?.unitId||'');
  }

  function save(){
    if(!selected) return;
    setIsSaving(true);
    try {
      const old=profiles.find(p=>p.memberId===selected);
      const profile:StakeSumoProfile={
        id:old?.id||generateId(),
        stakeId:stake.id,
        memberId:selected,
        responsibilities,
        isAuditor:auditor,
        reportSunday,
        supportDate,
        quorumType,
        stakeLeaderId,
        unitId,
        createdAt:old?.createdAt||new Date().toISOString(),
        updatedAt:new Date().toISOString()
      };
      saveStakeSumoProfile(profile);
      toast.success('Perfil salvo com sucesso!');
      refresh(v=>v+1);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar perfil.');
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="space-y-6">
    <Link href="/estaca/sumo">← Voltar SUMO</Link>
    <h1 className="text-2xl font-bold">Membros do Conselho da Estaca</h1>
    <Card>
      <h2 className="font-bold">Perfis cadastrados</h2>
      <p className="text-sm text-on-surface-variant">Apenas membros que participam da reunião do Sumo Conselho: Presidência da Estaca, Secretários e membros do Sumo Conselho.</p>
      <div className="mt-3 space-y-2">
        {profiles.map(p=>{
          const member=db.getMembers().find(m=>m.id===p.memberId);
          return <div key={p.id} className="block w-full text-left border rounded p-3">
            <button className="w-full text-left" onClick={()=>open(p.memberId)}>
              <strong>{member?.fullName || 'Membro'}</strong>
              <div className="text-sm mt-1">{p.responsibilities.map(r=>r.code).join(' • ') || 'Sem responsabilidades cadastradas'}{p.isAuditor ? ' • Auditoria' : ''}</div>
            </button>
            <Link className="text-sm underline mt-2 inline-block" href={`/estaca/sumo/membros/${p.memberId}`}>
              Abrir perfil
            </Link>
          </div>
        })}
        {profiles.length===0 && <div className="text-sm">Nenhum perfil de Sumo cadastrado.</div>}
      </div>
    </Card>
    <Card>
      <Input placeholder="Pesquisar membro" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="mt-4 space-y-2">
        {members.slice(0,20).map(m=><button className="block w-full text-left p-3 border rounded" key={m.id} onClick={()=>open(m.id)}>{m.fullName}</button>)}
      </div>
    </Card>
    {selected && <Card>
      <h2 className="font-bold">Perfil administrativo</h2>
      <p className="text-sm">Membro: {selectedMember?.fullName}</p>
      <Input placeholder="Dia de relato (ex: 1º domingo)" value={reportSunday} onChange={e=>setReportSunday(e.target.value)}/>
      <Input placeholder="Data de apoio" value={supportDate} onChange={e=>setSupportDate(e.target.value)}/>
      <Select value={unitId} onChange={e=>setUnitId(e.target.value)}>
        <option value="">Selecionar Ala/Ramo</option>
        {db.getUnits().filter(u=>u.stakeId===stake.id || !u.stakeId).map(u=>
          <option key={u.id} value={u.id}>{u.name}</option>
        )}
      </Select>
      <Input placeholder="Quórum ou Bispado" value={quorumType} onChange={e=>setQuorumType(e.target.value)}/>
      <Input placeholder="Líder da Presidência da Estaca responsável" value={stakeLeaderId} onChange={e=>setStakeLeaderId(e.target.value)}/>

      <h2 className="font-bold mt-4">Responsabilidades</h2>
      {SUMO_RESPONSIBILITY_OPTIONS.map(o=><Checkbox key={`${o.type}_${o.code}`} label={o.label} checked={responsibilities.some(r=>r.type === o.type && r.code===o.code)} onChange={()=>toggle(o)} />)}
      <h3 className="font-semibold mt-4">Mordomias</h3>
      {SUMO_MORDOMIA_OPTIONS.map(o=><Checkbox key={`${o.type}_${o.code}`} label={o.label} checked={responsibilities.some(r=>r.type === o.type && r.code===o.code)} onChange={()=>toggle(o)} />)}
      <h3 className="font-semibold mt-4">Organizações</h3>
      {SUMO_ORGANIZATION_OPTIONS.map(o=><Checkbox key={`${o.type}_${o.code}`} label={o.label} checked={responsibilities.some(r=>r.type === o.type && r.code===o.code)} onChange={()=>toggle(o)} />)}
      <Checkbox label="Participa da Auditoria da Estaca" checked={auditor} onChange={()=>setAuditor(!auditor)}/>
      <PrimaryButton onClick={save} isLoading={isSaving}>Salvar perfil</PrimaryButton>
    </Card>}
  </div>
}

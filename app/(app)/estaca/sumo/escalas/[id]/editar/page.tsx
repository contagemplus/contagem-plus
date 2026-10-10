'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {Card, PrimaryButton, Input, TextArea} from '@/components/design-system';
import {getStakeScheduleUnits, getUnitGroupsForSchedule, addStakeSpeakingAssignmentForStake} from '@/lib/services/stake-schedules';
import {useStakeScope} from '@/components/stake/management/stake-scope-provider';
import {getStakeSpeakingScheduleDetails, updateStakeSpeakingProgram, publishStakeSpeakingProgram} from '@/lib/services/stake-schedules';
import {getStakeSpeakerOptions} from '@/lib/services/stake-leadership';

export default function EditSchedulePage(){
 const {stake}=useStakeScope(); const params=useParams<{id:string}>(); const router=useRouter();
 const details=stake?getStakeSpeakingScheduleDetails(stake.id,params.id):null;
 const [date,setDate]=useState(details?.program.date||'');
 const [notes,setNotes]=useState(details?.program.generalNotes||'');
 if(!details||!stake) return <Card className="p-5">Programação não encontrada.</Card>;
 return <div className="space-y-5"><header><Link href={`/estaca/sumo/escalas/${params.id}`}>← Voltar</Link><h1 className="text-2xl font-bold mt-3">Editar escala de 4º Domingo</h1></header><Card className="p-4 space-y-4"><Input label="Data" value={date} onChange={(e:any)=>setDate(e.target.value)}/><TextArea label="Observações" value={notes} onChange={(e:any)=>setNotes(e.target.value)}/><div className="flex gap-3"><PrimaryButton onClick={()=>{updateStakeSpeakingProgram(stake.id,params.id,{date,generalNotes:notes});router.push(`/estaca/sumo/escalas/${params.id}`)}}>Salvar</PrimaryButton>{details.program.status==='draft'&&<PrimaryButton onClick={()=>{publishStakeSpeakingProgram(stake.id,params.id);router.refresh()}}>Publicar</PrimaryButton>}</div></Card><AssignmentEditor stakeId={stake.id} programId={params.id} /></div>
}

function AssignmentEditor({stakeId, programId}:{stakeId:string;programId:string}){
 const units=getStakeScheduleUnits(stakeId);
 const speakers=getStakeSpeakerOptions(stakeId);
 const [unitId,setUnitId]=useState('');
 const [groupId,setGroupId]=useState('');
 const [speakerLeaderId,setSpeakerLeaderId]=useState('');
 const groups=unitId?getUnitGroupsForSchedule(unitId):[];
 const selectedSpeaker=speakers.find(s=>s.id===speakerLeaderId);

 return <Card className="p-4 space-y-3">
  <h2 className="font-semibold">Designações</h2>

  <select value={unitId} onChange={e=>{setUnitId(e.target.value);setGroupId('')}} className="w-full border rounded p-2">
   <option value="">Selecionar unidade</option>
   {units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
  </select>

  {groups.length>0 && <select value={groupId} onChange={e=>setGroupId(e.target.value)} className="w-full border rounded p-2">
   <option value="">Reunião principal</option>
   {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
  </select>}

  <select value={speakerLeaderId} onChange={e=>setSpeakerLeaderId(e.target.value)} className="w-full border rounded p-2">
   <option value="">Selecionar líder</option>
   {speakers.map(s=><option key={s.id} value={s.id}>{s.name} — {s.role}</option>)}
  </select>

  <PrimaryButton onClick={()=>{
    if(!unitId) return;
    addStakeSpeakingAssignmentForStake(stakeId,{
      programId,
      responsibleUnitId:unitId,
      groupId:groupId||undefined,
      speakerLeaderId:speakerLeaderId||undefined,
      speakerMemberId:speakerLeaderId||undefined,
      speakerName:selectedSpeaker?.name,
      status:'scheduled'
    });
    location.reload();
  }}>Adicionar designação</PrimaryButton>
 </Card>
}

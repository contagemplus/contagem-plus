'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Card, PrimaryButton, Input} from '@/components/design-system';
import {useStakeScope} from '@/components/stake/management/stake-scope-provider';
import {createStakeSpeakingProgram} from '@/lib/services/stake-schedules';
export default function NewSchedulePage(){
 const {stake}=useStakeScope(); const router=useRouter(); const [date,setDate]=useState('');
 return <div className="space-y-5"><header><Link href="/estaca/sumo/escalas">← Voltar</Link><h1 className="text-2xl font-bold mt-3">Nova escala de 4º Domingo</h1></header><Card className="p-4 space-y-4"><Input label="Data" value={date} onChange={(e:any)=>setDate(e.target.value)}/><PrimaryButton onClick={()=>{if(stake){const p=createStakeSpeakingProgram(stake.id,{date});router.push(`/estaca/sumo/escalas/${p.id}/editar`)}}}>Criar rascunho</PrimaryButton></Card></div>
}

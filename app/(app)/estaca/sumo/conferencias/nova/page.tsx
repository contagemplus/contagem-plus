'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, PrimaryButton } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { createStakeConference } from '@/lib/services/stake-conferences';

export default function NovaConferenciaPage() {
 const router=useRouter();
 const {stake}=useStakeScope();
 const [title,setTitle]=useState('');
 const [theme,setTheme]=useState('');
 const [scripture,setScripture]=useState('');
 const [authority,setAuthority]=useState('');
 const [year,setYear]=useState(String(new Date().getFullYear()));

 function save(){
  if(!stake) return;
  createStakeConference(stake.id,{title,theme,scripture,presidingAuthority: authority, year: Number(year)});
  router.push('/estaca/sumo/conferencias');
 }
 return <div className="space-y-5">
  <h1 className="text-2xl font-bold">Nova Conferência da Estaca</h1>
  <Card className="p-5 space-y-3">
   <input className="w-full rounded border p-3" placeholder="Título" value={title} onChange={e=>setTitle(e.target.value)}/>
   <input className="w-full rounded border p-3" placeholder="Tema (opcional)" value={theme} onChange={e=>setTheme(e.target.value)}/>
   <input className="w-full rounded border p-3" placeholder="Escritura tema (opcional)" value={scripture} onChange={e=>setScripture(e.target.value)}/>
   <input className="w-full rounded border p-3" placeholder="Autoridade visitante (opcional)" value={authority} onChange={e=>setAuthority(e.target.value)}/>
   <input className="w-full rounded border p-3" placeholder="Ano" value={year} onChange={e=>setYear(e.target.value)}/>
   <PrimaryButton onClick={save}>Salvar rascunho</PrimaryButton>
  </Card>
 </div>
}

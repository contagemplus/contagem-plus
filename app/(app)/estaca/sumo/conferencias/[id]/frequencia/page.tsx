'use client';

import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Card } from '@/components/design-system';
import { db } from '@/lib/storage';
import { saveStakeConferenceAttendance, getStakeConferenceAttendanceOverview } from '@/lib/services/stake-conferences';

export default function FrequenciaConferencia(){
 const params=useParams();
 const id=String(params.id);
 const sessions=db.getStakeConferenceSessions(id);
 const units=db.getUnits().filter((u:any)=>u.status !== 'inactive');
 const [sessionId,setSessionId]=useState(sessions[0]?.id || '');
 const [values,setValues]=useState<Record<string,string>>({});
 const [saved,setSaved]=useState('');
 const summary=getStakeConferenceAttendanceOverview(id);

 const sessionTotal = useMemo(()=>summary.attendances.filter((a:any)=>a.sessionId===sessionId).reduce((sum:number,a:any)=>sum+a.quantity,0),[summary,sessionId]);

 function currentValue(unitId:string){
   const item=summary.attendances.find((a:any)=>a.sessionId===sessionId && a.unitId===unitId);
   return values[unitId] ?? (item ? String(item.quantity) : '');
 }

 function save(unitId:string){
   saveStakeConferenceAttendance({conferenceId:id, sessionId, unitId, quantity:Number(values[unitId] ?? currentValue(unitId) ?? 0)});
   setSaved(unitId);
   setTimeout(()=>setSaved(''),1500);
 }

 return <div className="space-y-5">
  <div><h1 className="text-2xl font-bold">Frequência da Conferência</h1><p className="text-sm">Participação numérica por unidade e sessão.</p></div>
  <Card className="p-4"><label className="text-sm">Sessão</label><select className="w-full mt-2 p-2 rounded" value={sessionId} onChange={e=>setSessionId(e.target.value)}>{sessions.map((s:any)=><option key={s.id} value={s.id}>{s.title} - {s.date}</option>)}</select></Card>
  <Card className="p-4"><h2 className="font-semibold">Resumo da sessão</h2><p className="text-sm mt-2">Total registrado: <strong>{sessionTotal}</strong></p><p className="text-sm">Unidades com lançamento: {summary.attendances.filter((a:any)=>a.sessionId===sessionId).length}</p></Card>
  <Card className="p-4"><h2 className="font-semibold mb-3">Lançamentos</h2>{units.map((u:any)=><div key={u.id} className="flex gap-2 items-center mb-3"><span className="flex-1">{u.name}</span><input className="border p-2 w-24 rounded" type="number" min="0" value={currentValue(u.id)} onChange={e=>setValues({...values,[u.id]:e.target.value})}/><button className="px-3 py-2 rounded bg-slate-200" onClick={()=>save(u.id)}>Salvar</button>{saved===u.id&&<span className="text-sm">Salvo</span>}</div>)}</Card>
 </div>
}

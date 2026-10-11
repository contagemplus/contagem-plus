'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { db } from '@/lib/storage';
import { Card } from '@/components/design-system';
import { createStakeConferenceTransmission, getStakeConferenceTransmissionOverview } from '@/lib/services/stake-conferences';

export default function TransmissaoConferencia(){
  const params = useParams();
  const id = String(params.id);
  const sessions = db.getStakeConferenceSessions(id);
  const units = db.getUnits().filter((u:any)=>u.active !== false);
  const [sessionId,setSessionId] = useState(sessions[0]?.id || '');
  const [unitId,setUnitId] = useState('');
  const [leader,setLeader] = useState('');
  const [refresh,setRefresh] = useState(0);
  const items = getStakeConferenceTransmissionOverview(id);

  function save(){
    if(!sessionId || !unitId) return;
    const unit:any = units.find((u:any)=>u.id===unitId);
    createStakeConferenceTransmission({
      conferenceId:id,
      sessionId,
      unitId,
      responsibleLeaderName: leader || undefined
    });
    setLeader('');
    setRefresh(refresh+1);
  }

  return <div className="space-y-5 p-4">
    <Card>
      <h1 className="text-xl font-semibold">Unidades por transmissão</h1>
      <p className="text-sm">Defina quais unidades acompanharão a conferência por transmissão e o responsável do Sumo Conselho.</p>
      <div className="space-y-3 mt-4">
        <select value={sessionId} onChange={e=>setSessionId(e.target.value)} className="w-full p-3 rounded">
          {sessions.map((s:any)=><option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <select value={unitId} onChange={e=>setUnitId(e.target.value)} className="w-full p-3 rounded">
          <option value="">Selecionar unidade</option>
          {units.map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input value={leader} onChange={e=>setLeader(e.target.value)} placeholder="Responsável da transmissão" className="w-full p-3 rounded"/>
        <button onClick={save} className="px-4 py-2 rounded">Salvar</button>
      </div>
    </Card>
    <Card>
      <h2 className="font-semibold">Responsabilidades de transmissão</h2>
      <div className="mt-3 space-y-2">
      {items.map((i:any)=><div key={i.id}>{units.find((u:any)=>u.id===i.unitId)?.name}: {i.responsibleLeaderName || 'Sem responsável definido'}</div>)}
      {items.length===0 && <div>Nenhuma unidade configurada.</div>}
      </div>
    </Card>
  </div>
}

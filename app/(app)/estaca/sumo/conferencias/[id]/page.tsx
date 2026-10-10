'use client';

import Link from 'next/link';
import { Card, Input, PrimaryButton } from '@/components/design-system';
import { useParams } from 'next/navigation';
import { db } from '@/lib/storage';
import { getStakeConferenceDetail, getStakeConferenceContent, getStakeConferenceSessionSpeakers, createConferenceAssignment, getStakeConferenceTransmissionOverview } from '@/lib/services/stake-conferences';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Policies } from '@/lib/auth/permissions';

export default function ConferenciaDetalhe(){
 const params=useParams();
 const id=String(params.id);
 const [refresh, setRefresh] = useState(0);
 const [responsibility, setResponsibility] = useState('');
 const [leader, setLeader] = useState('');
 const { user } = useAuth();
 const canManage = Policies.canManageConferences(user);
 const { conference, sessions, assignments, attendances } = getStakeConferenceDetail(id);
 const content = getStakeConferenceContent(id);
 const transmissions = getStakeConferenceTransmissionOverview(id);
 return <div className="space-y-5">
  <Link href="/estaca/sumo/conferencias">← Voltar</Link>
  <h1 className="text-2xl font-bold">{conference?.title || 'Conferência'}</h1>
  <section className="grid grid-cols-2 gap-3">
   <Link href={`/estaca/sumo/conferencias/${id}/resumo`}>
    <Card className="p-4 h-full">
     <div className="font-semibold">Resumo</div>
     <div className="text-sm opacity-70">Visão geral da conferência</div>
    </Card>
   </Link>
   <Link href={`/estaca/sumo/conferencias/${id}/programacao`}>
    <Card className="p-4 h-full">
     <div className="font-semibold">Programação</div>
     <div className="text-sm opacity-70">Sessões e oradores</div>
    </Card>
   </Link>
   <Link href={`/estaca/sumo/conferencias/${id}/frequencia`}>
    <Card className="p-4 h-full">
     <div className="font-semibold">Frequência</div>
     <div className="text-sm opacity-70">Participação numérica</div>
    </Card>
   </Link>
   <Link href={`/estaca/sumo/conferencias/${id}/transmissao`}>
    <Card className="p-4 h-full">
     <div className="font-semibold">Transmissão</div>
     <div className="text-sm opacity-70">Unidades participantes</div>
    </Card>
   </Link>
  </section>

  <Card className="p-5">
   <p>{conference?.theme ? `Tema: ${conference.theme}` : 'Sem tema definido'}</p>
  </Card>

  <section>
   <h2 className="font-semibold mb-3">Resumo da conferência</h2>
   <Card className="p-5 space-y-2">
    {content?.devotionalSpeaker && <p><strong>Devocional:</strong> {content.devotionalSpeaker}</p>}
    {content?.devotionalSummary && <p>{content.devotionalSummary}</p>}
    {content?.openingPrayer && <p><strong>Oração inicial:</strong> {content.openingPrayer}</p>}
    {content?.closingPrayer && <p><strong>Oração final:</strong> {content.closingPrayer}</p>}
    {content?.generalNotes && <p>{content.generalNotes}</p>}
    {!content && <p>Nenhuma informação adicional cadastrada.</p>}
   </Card>
  </section>
  <section>
   <h2 className="font-semibold mb-3">Sessões</h2>
   {sessions.length ? sessions.map(s=>{
     const speakers = getStakeConferenceSessionSpeakers(s.id);
     return <Card className="p-4 mb-2" key={s.id}>
     <div className="font-semibold">{s.title}</div>
     <div className="text-sm">{s.date}{s.startTime ? ` · ${s.startTime}` : ''}</div>
     {s.location && <div className="text-sm">Local: {s.location}</div>}
     {s.presidingAuthority && <div className="text-sm">Presidida por: {s.presidingAuthority}</div>}
     {s.theme && <div className="text-sm">Tema: {s.theme}</div>}
     {s.scripture && <div className="text-sm">Escritura: {s.scripture}</div>}
     {s.onlineUrl && <div className="text-sm">Transmissão disponível</div>}
     {speakers.length > 0 && <div className="mt-2 text-sm">Oradores: {speakers.map(sp=>sp.name).join(', ')}</div>}
   </Card>
   }) :
   <Card className="p-4">Nenhuma sessão cadastrada</Card>}
  </section>
  <section>
   <h2 className="font-semibold mb-3">Unidades por transmissão</h2>
   <Card className="p-4 space-y-2">
    {transmissions.length > 0 ? transmissions.map((t:any) => (
      <div key={t.id} className="text-sm">
       <strong>{t.unitName || t.unitId}</strong>
       {t.responsibleLeaderName ? ` — Responsável: ${t.responsibleLeaderName}` : ''}
      </div>
    )) : <p className="text-sm">Nenhuma unidade de transmissão cadastrada.</p>}
   </Card>
  </section>
  <section>
   <h2 className="font-semibold mb-3">Responsabilidades na Conferência</h2>
   <Card className="p-4 space-y-3">
    <div className="text-sm">Informações administrativas para que os líderes saibam as responsabilidades definidas.</div>
    {canManage ? <>
    <div className="space-y-3 mt-4">
      <Input placeholder="Responsabilidade (ex: Limpeza, Transmissão - Ala Barreiro)" value={responsibility} onChange={e=>setResponsibility(e.target.value)} />
      <Input placeholder="Responsável" value={leader} onChange={e=>setLeader(e.target.value)} />
      <PrimaryButton onClick={()=>{
        if(!responsibility || !leader) return;
        createConferenceAssignment({conferenceId:id, type:responsibility, leaderName:leader});
        setResponsibility('');
        setLeader('');
        setRefresh(refresh+1);
      }}>
        Adicionar responsabilidade
      </PrimaryButton>
    </div>
    </> : <div className="text-sm">Somente a Presidência da Estaca e secretários autorizados podem editar responsabilidades.</div>}
   </Card>
   {assignments.filter(a => (a as any).leaderName).map(a=>
    <Card className="p-4 mb-2" key={a.id}>
      <strong>{a.type}</strong>
      <div className="text-sm">{(a as any).leaderName}</div>
    </Card>
   )}
  </section>
  <section>
   <h2 className="font-semibold mb-3">Designações</h2>
   {assignments.length ? assignments.map(a=><Card className="p-4 mb-2" key={a.id}>{a.type}{a.notes ? ` · ${a.notes}` : ''}</Card>) :
   <Card className="p-4">Nenhuma designação cadastrada</Card>}
  </section>
  <section>
   <h2 className="font-semibold mb-3">Frequência da Conferência</h2>
   {attendances.length ? attendances.map(a=><Card className="p-4 mb-2" key={a.id}>Unidade: {a.unitId} · {a.quantity} presentes</Card>) :
   <Card className="p-4">Nenhuma frequência registrada</Card>}
  </section>
 </div>
}

'use client';

import React, { useState } from 'react';
import { BackButton, Card, MaterialSymbol } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { db } from '@/lib/storage';
import { getGuideTopicsForResponsibilities } from '@/lib/services/stake-sumo-guide';

const general = [
 'Apoio na reunião sacramental conforme designação',
 'Entrevistas para chamados e ordenações',
 'Apoio à preparação para avanços no sacerdócio',
 'Participação em conselhos e reuniões'
];

export default function GuiaAtuacaoPage() {
 const [openTopic, setOpenTopic] = useState<string | null>(null);
 const { user } = useAuth();
 const { stake } = useStakeScope();
 const profile = stake?.id && user?.id ? db.getStakeSumoProfiles(stake.id).find(p => p.memberId === user.id) : undefined;
 const responsibilities = profile?.responsibilities || [];
 const topics = getGuideTopicsForResponsibilities(responsibilities);

 return (
  <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
    <div className="space-y-3 pt-1">
      <BackButton href="/estaca/sumo" />
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-management/10 text-management text-xs font-semibold">
          <MaterialSymbol name="menu_book" size={16}/> Guia de Atuação
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface mt-2">
          Meu Guia de Atuação
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-1">
          Orientações conforme as responsabilidades cadastradas no perfil do SUMO.
        </p>
      </div>
    </div>

  <Card className="p-5 space-y-3">
   <h2 className="font-bold text-lg">Minhas responsabilidades</h2>
   <div className="flex flex-wrap gap-2">
    {responsibilities.length ? responsibilities.map((r:any)=><span key={r.code} className="px-3 py-1 rounded-full text-xs bg-surface-container">{r.label || r.code}</span>) : <span className="text-sm">Perfil sem responsabilidades cadastradas.</span>}
   </div>
  </Card>

  <section className="space-y-3">
   <h2 className="text-sm font-semibold uppercase text-on-surface-variant">Minhas orientações</h2>
   <div className="grid gap-3 md:grid-cols-3">
    {[
      {title:'📌 Minhas Mordomias', type:'MORDOMIA'},
      {title:'📊 Visão da Área', type:'VA'},
      {title:'📋 Relatório Trimestral', type:'RT'}
    ].map(c => (
      <Card key={c.type} className="p-4">
       <p className="font-semibold text-sm">{c.title}</p>
       <p className="text-xs text-on-surface-variant mt-1">
        {topics.filter(t=>t.type===c.type).length} orientação(ões)
       </p>
      </Card>
    ))}
   </div>
   {topics.map(t=>{
 const expanded = openTopic === t.id;
 return <Card key={t.id} className="p-5">
  <button className="w-full text-left" onClick={()=>setOpenTopic(expanded ? null : t.id)}>
    <div className="flex items-center justify-between">
      <h3 className="font-bold">{t.code ? `${t.code} - `:''}{t.title}</h3>
      <MaterialSymbol name={expanded ? 'expand_less' : 'expand_more'} size={20}/>
    </div>
    <p className="text-sm mt-2">{t.summary}</p>
  </button>
  {expanded && <div className="mt-4 space-y-3">
    {t.objective && <div><b className="text-sm">Objetivo</b><p className="text-sm">{t.objective}</p></div>}
    {t.responsibilities && <div><b className="text-sm">Responsabilidades</b><ul className="list-disc ml-5 text-sm">{t.responsibilities.map((r:string)=><li key={r}>{r}</li>)}</ul></div>}
    {t.questions && <div><b className="text-sm">Perguntas</b><ul className="list-disc ml-5 text-sm">{t.questions.map((q:string)=><li key={q}>{q}</li>)}</ul></div>}
    {t.actions && <div><b className="text-sm">Ações sugeridas</b><ul className="list-disc ml-5 text-sm">{t.actions.map((a:string)=><li key={a}>{a}</li>)}</ul></div>}
    <p className="text-xs text-on-surface-variant">Fonte: {t.source}</p>
  </div>}
 </Card>
})}
  </section>

  <details className="rounded-xl border border-outline-variant/30 p-4">
   <summary className="font-semibold cursor-pointer">Outras orientações gerais do Sumo Conselho</summary>
   <div className="mt-4 space-y-2 text-sm">
    {general.map(x=><p key={x}>• {x}</p>)}
   </div>
  </details>
 </div>
 );
}

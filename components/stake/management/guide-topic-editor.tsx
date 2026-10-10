
'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Policies } from '@/lib/auth/permissions';

export default function GuideTopicEditor({topic}:{topic:any}){
 const { user } = useAuth();
 const [saved,setSaved]=useState(false);
 const canEdit = Policies.canManageGuide(user);
 const [title,setTitle]=useState(topic.title||'');
 const [summary,setSummary]=useState(topic.summary||'');
 const [objective,setObjective]=useState(topic.objective||'');
 const [responsibilities,setResponsibilities]=useState((topic.responsibilities||[]).join('\n'));
 const [questions,setQuestions]=useState((topic.questions||[]).join('\n'));
 const [actions,setActions]=useState((topic.actions||[]).join('\n'));
 const [source,setSource]=useState(topic.source||'');

 function save(){
   if (!canEdit) return;
   const updatedAt = new Date().toISOString();
   const payload = {
     id: topic.id,
     title,summary,objective,
     responsibilities: responsibilities.split('\n').filter(Boolean),
     questions: questions.split('\n').filter(Boolean),
     actions: actions.split('\n').filter(Boolean),
     source,
     updatedAt
   };

   localStorage.setItem('contagem_plus_guide_draft_'+topic.id, JSON.stringify(payload));

   const historyKey = 'contagem_plus_guide_history_'+topic.id;
   const history = JSON.parse(localStorage.getItem(historyKey) || '[]');
   history.unshift({
     ...payload,
     changedBy: 'Usuário atual',
     changedAt: updatedAt
   });
   localStorage.setItem(historyKey, JSON.stringify(history.slice(0,20)));

   setSaved(true);
 }

 return <section className="rounded-lg border p-4 space-y-3">
 {[
  ['Título',title,setTitle],['Resumo',summary,setSummary],['Objetivo',objective,setObjective],
  ['Responsabilidades',responsibilities,setResponsibilities],['Perguntas',questions,setQuestions],
  ['Ações',actions,setActions],['Fonte',source,setSource]
 ].map(([label,value,setter]:any)=><div key={label}>
 <label className="text-sm">{label}</label>
 {label==='Responsabilidades'||label==='Perguntas'||label==='Ações' ?
 <textarea className="w-full rounded border p-2" value={value} onChange={e=>setter(e.target.value)} disabled={!canEdit}/>:
 <input className="w-full rounded border p-2" value={value} onChange={e=>setter(e.target.value)} disabled={!canEdit}/>}
 </div>)}
 <button disabled={!canEdit} onClick={save} className="rounded border px-4 py-2">Salvar alterações</button>
 {saved && <p className="text-sm">Rascunho salvo.</p>}{!canEdit && <p className="text-sm">Visualização somente leitura.</p>}
 </section>
}

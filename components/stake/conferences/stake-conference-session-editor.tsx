'use client';

import { Card, Input, PrimaryButton } from '@/components/design-system';

type Props = {
  session: any;
  onChange: (data:any)=>void;
  onSave: ()=>void;
};

export function StakeConferenceSessionEditor({session,onChange,onSave}:Props){
  if(!session) return null;
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold">Editar sessão</h2>
      <Input label="Título" value={session.title || ''} onChange={(e:any)=>onChange({...session,title:e.target.value})}/>
      <Input label="Data" value={session.date || ''} onChange={(e:any)=>onChange({...session,date:e.target.value})}/>
      <Input label="Horário" value={session.startTime || ''} onChange={(e:any)=>onChange({...session,startTime:e.target.value})}/>
      <Input label="Local" value={session.location || ''} onChange={(e:any)=>onChange({...session,location:e.target.value})}/>
      <Input label="Autoridade/presidente" value={session.presidingAuthority || ''} onChange={(e:any)=>onChange({...session,presidingAuthority:e.target.value})}/>
      <Input label="Tema da sessão" value={session.theme || ''} onChange={(e:any)=>onChange({...session,theme:e.target.value})}/>
      <Input label="Escritura relacionada" value={session.scripture || ''} onChange={(e:any)=>onChange({...session,scripture:e.target.value})}/>
      <Input label="Link da transmissão" value={session.onlineUrl || ''} onChange={(e:any)=>onChange({...session,onlineUrl:e.target.value})}/>
      <PrimaryButton onClick={onSave}>Salvar sessão</PrimaryButton>
    </Card>
  );
}

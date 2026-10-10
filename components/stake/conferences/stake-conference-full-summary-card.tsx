'use client';

import { Card } from '@/components/design-system';

export function StakeConferenceFullSummaryCard({title, theme, authority}:{title?:string; theme?:string; authority?:string}){
 return <Card className="p-5 space-y-2">
  <h2 className="font-semibold">Resumo da conferência</h2>
  {title && <p>{title}</p>}
  {theme && <p className="text-sm">Tema: {theme}</p>}
  {authority && <p className="text-sm">Presidida por: {authority}</p>}
 </Card>;
}

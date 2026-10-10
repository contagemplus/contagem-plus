import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CouncilMemberProfile } from '@/components/stake/council/council-member-profile';
import { CouncilMemberLeadershipProfileCard } from '@/components/stake/council/council-member-leadership-profile-card';
import { getCouncilMemberResponsibilities } from '@/lib/services/stake-council-responsibilities';

export default async function ConselhoMembroPerfil({ params }: { params: Promise<{id:string}> }) {
 const {id}=await params;
 const member=getCouncilMemberResponsibilities().find(m=>m.id===id);
 if(!member) return notFound();
 return <div className="space-y-6">
  <Link href="/estaca/conselho/membros" className="text-sm font-semibold text-primary">Voltar para membros</Link>
  <CouncilMemberLeadershipProfileCard member={member}/>
  <CouncilMemberProfile member={member}/>
 </div>;
}

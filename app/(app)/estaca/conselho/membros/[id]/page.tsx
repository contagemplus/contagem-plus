import { BackButton } from '@/components/design-system';
import { notFound } from 'next/navigation';
import { CouncilMemberProfile } from '@/components/stake/council/council-member-profile';
import { CouncilMemberLeadershipProfileCard } from '@/components/stake/council/council-member-leadership-profile-card';
import { getCouncilMemberResponsibilities } from '@/lib/services/stake-council-responsibilities';

export default async function ConselhoMembroPerfil({ params }: { params: Promise<{id:string}> }) {
 const {id}=await params;
 const member=getCouncilMemberResponsibilities().find(m=>m.id===id);
 if(!member) return notFound();
 return (
  <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
    <div className="pt-1">
      <BackButton href="/estaca/conselho/membros" />
    </div>
    <CouncilMemberLeadershipProfileCard member={member}/>
    <CouncilMemberProfile member={member}/>
  </div>
 );
}

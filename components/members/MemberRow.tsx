import React, { memo } from 'react';
import { Member } from '@/lib/types';
import { MemberAttendanceSummary } from '@/lib/analytics/member-attendance';
import { getMemberAgeSummary, getMemberAttendanceGroup } from '@/lib/utils';
import { calculateMemberStatus } from '@/lib/analytics/member-status';
import { MemberListItem } from '../design-system/lists/MemberListItem';
import { StatusChip } from '../design-system/chips/StatusChip';
import { CategoryChip } from '../design-system/chips/CategoryChip';
import { SquishSwitch } from '../design-system/forms/SquishSwitch';
import { ContactActionButton } from '../design-system/buttons/ContactActionButton';
import { db } from '@/lib/storage';

interface MemberRowProps {
  member: Member;
  summary?: MemberAttendanceSummary;
  onClick: (member: Member) => void;
  onToggleParticipation?: (member: Member, participates: boolean) => void;
  isGrouped?: boolean;
}

export const MemberRow = memo(({ 
  member, 
  summary, 
  onClick, 
  onToggleParticipation,
  isGrouped = true
}: MemberRowProps) => {
  const isReturned = summary?.isReturned ?? false;
  const eligibleCount = summary?.eligibleMeetingsCount ?? 0;
  const hasPresence = summary?.hasAnyPresence ?? false;
  const meetingsSince = summary?.meetingsSinceLastPresence ?? null;
  const memberStatus = summary ? summary.memberStatus : calculateMemberStatus(member);

  const chips: React.ReactNode[] = [];

  // 1. Member Status (Only the requested ones)
  if (member.isFriendOfChurch || memberStatus === 'amigo_da_igreja') {
    chips.push(<StatusChip key="friend" label="Amigo da Igreja" variant="friend" />);
  } else if (memberStatus === 'novo_membro') {
    chips.push(<StatusChip key="new-member" label="Novo Membro" variant="new-member" />);
  }

  // 1.5 Assigned Unit Group (only if active)
  const activeAssignedGroup = member.assignedGroupId ? db.getActiveAssignedGroup(member) : undefined;
  if (activeAssignedGroup) {
    chips.push(
      <CategoryChip
        key="assigned-group"
        label={activeAssignedGroup.name.replace(/^Grupo\s+/i, '')}
        icon="groups"
      />
    );
  }

  // 2. Attendance Status
  if (isReturned) {
    chips.push(<StatusChip key="returned" label="Retorno observado" variant="info" />);
  } else if (eligibleCount === 0) {
    chips.push(<StatusChip key="no-base" label="Sem base de frequência" variant="neutral" />);
  } else if (summary?.isNoRecentPresence || !hasPresence || (meetingsSince !== null && meetingsSince >= 4)) {
    chips.push(<StatusChip key="no-recent" label="Sem presença recente" variant="attention" />);
  } else if (meetingsSince === 0) {
    chips.push(<StatusChip key="present" label="Presente na última reunião" variant="success" />);
  } else if (meetingsSince !== null) {
    chips.push(<StatusChip key="missed" label={`Última presença há ${meetingsSince} ${meetingsSince === 1 ? 'reunião' : 'reuniões'}`} variant="attention" />);
  }

  // 3. Subtitle Generation
  const ageSummary = getMemberAgeSummary(member);
  let ageLabel: string | null = ageSummary.ageText;
  if (!ageLabel && ageSummary.hasPartialDate && ageSummary.birthdayText) {
    ageLabel = `Aniversário: ${ageSummary.birthdayText}`;
  }
  
  const group = summary ? summary.group : getMemberAttendanceGroup(member);
  const groupLabel = group && group !== 'Não definido' ? group : null;
  
  const subtitlePieces = [
    groupLabel,
    ageLabel,
    member.gender === 'M' ? 'Masc' : 'Fem'
  ].filter(Boolean);
  
  const subtitle = subtitlePieces.join(' • ');

  // 4. Actions
  const actions = (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <ContactActionButton 
        phone={member.phone} 
        whatsappText={`Olá, ${member.fullName.split(' ')[0]}! Como você está?`} 
      />
      {onToggleParticipation && (
        <div
          className="shrink-0 flex items-center"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          title={
            member.participatesInAttendance !== false
              ? 'Participa da contagem de frequência'
              : 'Não participa da contagem de frequência'
          }
        >
          <SquishSwitch
            checked={member.participatesInAttendance !== false}
            onChange={(participates) => {
              onToggleParticipation(member, participates);
            }}
            trackColor="var(--color-outline, #64748B)"
            trackOnColor="var(--color-primary, #0F766E)"
            thumbColor="var(--color-surface, #FFFFFF)"
            thumbOnColor="var(--color-surface, #FFFFFF)"
            width={52}
            height={28}
            radius={14}
            speed={50}
            stretch={36}
            hoverScale={1.035}
            colorDuration={320}
            ariaLabel={`Participação de ${member.fullName} na contagem`}
          />
        </div>
      )}
    </div>
  );

  return (
    <MemberListItem
      name={member.fullName}
      subtitle={subtitle}
      chips={chips.length > 0 ? chips : undefined}
      actions={actions}
      onClick={() => onClick(member)}
      isGrouped={isGrouped}
      showChevron={true}
    />
  );
});

MemberRow.displayName = 'MemberRow';

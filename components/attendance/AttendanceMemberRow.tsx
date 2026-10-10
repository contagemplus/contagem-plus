import React, { memo } from 'react';
import { Member } from '@/lib/types';
import { calculateMemberStatus } from '@/lib/analytics/member-status';
import { SelectableListItem, StatusChip, MaterialSymbol } from '@/components/design-system';

interface AttendanceMemberRowProps {
  member: Member;
  isPresent: boolean;
  onToggle: (member: Member) => void;
  isInactive?: boolean;
  currentGroupId?: string;
}

export const AttendanceMemberRow = memo(({ member, isPresent, onToggle, isInactive, currentGroupId }: AttendanceMemberRowProps) => {
  const isFriend = !isInactive && member.isFriendOfChurch;
  const isNewMember = !isInactive && !isFriend && calculateMemberStatus(member) === 'novo_membro';
  const isDesignatedForCurrentGroup = Boolean(currentGroupId && member.assignedGroupId === currentGroupId);

  const subtitleContent = (isFriend || isNewMember || isDesignatedForCurrentGroup) ? (
    <div className="flex gap-1.5 mt-1 flex-wrap items-center">
      {isFriend && <StatusChip label="Amigo da Igreja" variant="friend" />}
      {isNewMember && <StatusChip label="Novo membro" variant="new-member" />}
      {isDesignatedForCurrentGroup && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/10 text-primary border border-primary/20">
          <MaterialSymbol name="groups" size={13} className="shrink-0" />
          <span>Designado</span>
        </span>
      )}
    </div>
  ) : undefined;

  return (
    <SelectableListItem
      id={`row-member-${member.id}`}
      title={member.fullName}
      subtitle={subtitleContent}
      isSelected={isPresent}
      isDisabled={false}
      onChange={() => onToggle(member)}
      className={isInactive ? 'opacity-50 grayscale' : ''}
    />
  );
});

AttendanceMemberRow.displayName = 'AttendanceMemberRow';

import React, { memo, useState, useEffect } from 'react';
import { Member } from '@/lib/types';
import { AttendanceMemberRow } from './AttendanceMemberRow';
import { EmptyState, ListSection, SecondaryButton } from '@/components/design-system';

interface AttendanceMemberListProps {
  searchResults: { activeList: Member[]; inactiveList: Member[] };
  attendanceMap: Record<string, boolean>;
  handleToggle: (member: Member) => void;
  currentGroupId?: string;
  resetKey?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

const BATCH_SIZE = 100;

export const AttendanceMemberList = memo(function AttendanceMemberList({
  searchResults,
  attendanceMap,
  handleToggle,
  currentGroupId,
  resetKey,
  emptyTitle,
  emptyDescription,
}: AttendanceMemberListProps) {
  const [visibleActiveCount, setVisibleActiveCount] = useState(BATCH_SIZE);
  const [visibleInactiveCount, setVisibleInactiveCount] = useState(BATCH_SIZE);

  useEffect(() => {
    setVisibleActiveCount(BATCH_SIZE);
    setVisibleInactiveCount(BATCH_SIZE);
  }, [resetKey]);

  if (searchResults.activeList.length === 0 && searchResults.inactiveList.length === 0) {
    return (
      <div id="msg-empty-members" className="py-8">
        <EmptyState
          icon="group_off"
          title={emptyTitle || "Nenhum membro encontrado"}
          description={emptyDescription || "Ajuste os filtros de busca ou verifique se o membro está cadastrado."}
        />
      </div>
    );
  }

  const visibleActive = searchResults.activeList.slice(0, visibleActiveCount);
  const remainingActive = searchResults.activeList.length - visibleActiveCount;

  const visibleInactive = searchResults.inactiveList.slice(0, visibleInactiveCount);
  const remainingInactive = searchResults.inactiveList.length - visibleInactiveCount;

  return (
    <div className="flex flex-col gap-6" id="list-members-attendance">
      {/* Membros Ativos */}
      {searchResults.activeList.length > 0 && (
        <div className="flex flex-col gap-2">
          {visibleActive.map((member) => (
            <div key={member.id} className="cv-auto-item">
              <AttendanceMemberRow 
                member={member} 
                isPresent={!!attendanceMap[member.id]} 
                onToggle={handleToggle} 
                currentGroupId={currentGroupId}
              />
            </div>
          ))}
          {remainingActive > 0 && (
            <div className="pt-2">
              <SecondaryButton
                onClick={() => setVisibleActiveCount(prev => prev + BATCH_SIZE)}
                className="w-full text-xs font-semibold py-2.5"
              >
                Carregar mais ({remainingActive} restantes)
              </SecondaryButton>
            </div>
          )}
        </div>
      )}

      {/* Divisória e Membros Ocultos */}
      {searchResults.inactiveList.length > 0 && (
        <ListSection 
          title="Ocultos da Frequência" 
          description="Pessoas que não estão incluídas na lista de frequência. Toque para adicionar."
        >
          {visibleInactive.map((member) => (
            <div key={member.id} className="cv-auto-item">
              <AttendanceMemberRow 
                member={member} 
                isPresent={false} 
                onToggle={handleToggle} 
                isInactive 
                currentGroupId={currentGroupId}
              />
            </div>
          ))}
          {remainingInactive > 0 && (
            <div className="pt-2">
              <SecondaryButton
                onClick={() => setVisibleInactiveCount(prev => prev + BATCH_SIZE)}
                className="w-full text-xs font-semibold py-2.5"
              >
                Carregar mais ocultos ({remainingInactive} restantes)
              </SecondaryButton>
            </div>
          )}
        </ListSection>
      )}
    </div>
  );
});

"use client";
import dynamic from 'next/dynamic';
import { MaterialSymbol } from '@/components/design-system';
import { getUnitMemberAttendanceAnalysis } from '@/lib/analytics/member-unit-attendance';

const MemberProfileSheet = dynamic(
  () => import('@/components/MemberProfileSheet').then(m => m.MemberProfileSheet),
  { ssr: false }
);

const MemberFilters = dynamic(
  () => import('@/components/members/MemberFilters').then(m => m.MemberFilters),
  { ssr: false }
);

import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { MemberRow } from '@/components/members/MemberRow';
import { Input } from '@/components/design-system';
import { PageHeader } from '@/components/design-system/navigation/PageHeader';
import { ActiveFilterTag } from '@/components/design-system/chips/ActiveFilterTag';
import { ListSection } from '@/components/design-system/lists/ListSection';
import { EmptyState } from '@/components/design-system/EmptyState';
import { PrimaryButton, SecondaryButton, TextButton } from '@/components/design-system';
import { SkeletonList, SkeletonPage } from '@/components/design-system/skeletons';

import Link from 'next/link';
import { Member } from '@/lib/types';
import { getMemberAgeSummary, getMemberAttendanceGroup, normalizeBrazilWhatsAppNumber } from '@/lib/utils';
import { calculateMemberStatus } from '@/lib/analytics/member-status';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MemberAttendanceSummary } from '@/lib/analytics/member-attendance';
import { matchesNormalizedSearch } from '@/lib/utils/member-search';
import { getMembersWithAttendanceRecords } from '@/lib/services/attendance-filter';

export default function MembrosList() {
  const { user, isLoading } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [orgFilter, setOrgFilter] = useState('todas');
  const [listadoFilter, setListadoFilter] = useState<'todos' | 'listados' | 'nao_listados'>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'membros' | 'amigos'>('todos');
  const [trackingFilter, setTrackingFilter] = useState<'todos' | 'novo_membro' | 'membro'>('todos');
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  
  const unitId = user?.unitId;
  const dbTick = useDbSubscribe();

  useEffect(() => {
    if (unitId) {
      setMembers(db.getMembers(unitId));
    }
  }, [unitId, dbTick]);

  const [attendanceFilter, setAttendanceFilter] = useState('todos');
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [pendingOrgFilter, setPendingOrgFilter] = useState('todas');
  const [pendingListadoFilter, setPendingListadoFilter] = useState<'todos' | 'listados' | 'nao_listados'>('todos');
  const [pendingStatusFilter, setPendingStatusFilter] = useState<'todos' | 'membros' | 'amigos'>('todos');
  const [pendingTrackingFilter, setPendingTrackingFilter] = useState<'todos' | 'novo_membro' | 'membro'>('todos');
  const [pendingAttendanceFilter, setPendingAttendanceFilter] = useState('todos');

  const [visibleCount, setVisibleCount] = useState(30);

  useEffect(() => {
    setVisibleCount(30);
  }, [searchTerm, orgFilter, listadoFilter, statusFilter, trackingFilter, attendanceFilter]);

  const applyFilters = () => {
    setOrgFilter(pendingOrgFilter);
    setListadoFilter(pendingListadoFilter);
    setStatusFilter(pendingStatusFilter);
    setTrackingFilter(pendingTrackingFilter);
    setAttendanceFilter(pendingAttendanceFilter);
    setIsFilterSheetOpen(false);
  };

  const clearPendingFilters = () => {
    setPendingOrgFilter('todas');
    setPendingListadoFilter('todos');
    setPendingStatusFilter('todos');
    setPendingTrackingFilter('todos');
    setPendingAttendanceFilter('todos');
  };

  const openFilterSheet = () => {
    setPendingOrgFilter(orgFilter);
    setPendingListadoFilter(listadoFilter);
    setPendingStatusFilter(statusFilter);
    setPendingTrackingFilter(trackingFilter);
    setPendingAttendanceFilter(attendanceFilter);
    setIsFilterSheetOpen(true);
  };

  const hasFilterChanges = pendingOrgFilter !== orgFilter || 
                           pendingListadoFilter !== listadoFilter || 
                           pendingStatusFilter !== statusFilter || 
                           pendingTrackingFilter !== trackingFilter || 
                           pendingAttendanceFilter !== attendanceFilter;

  // Uma única análise nominal da unidade: reunião principal + grupos, consolidada por domingo.
  const unitAttendanceAnalysis = useMemo(() => {
    if (!unitId || members.length === 0) return null;
    return getUnitMemberAttendanceAnalysis(unitId, members);
  }, [unitId, members]);

  // 4. Map<memberId, summary> calculado UMA ÚNICA VEZ para todos os membros
  const memberAttendanceSummaryMap = useMemo(() => {
    const map = new Map<string, MemberAttendanceSummary>();
    if (!unitId || members.length === 0) return map;

    for (const member of members) {
      const attendance = unitAttendanceAnalysis?.summaries.get(member.id);
      const memberStatus = calculateMemberStatus(member);
      const group = getMemberAttendanceGroup(member);

      map.set(member.id, {
        timeline: attendance?.timeline || [],
        eligibleMeetingsCount: attendance?.eligibleSundays || 0,
        lastPresenceDate: attendance?.lastPresenceDate || null,
        hasAnyPresence: attendance?.hasAnyPresence || false,
        meetingsSinceLastPresence: attendance?.meetingsSinceLastPresence ?? null,
        currentPresenceStreak: attendance?.currentPresenceStreak || 0,
        isNoRecentPresence: attendance?.isNoRecentPresence || false,
        isRecentPresence: attendance?.isRecentPresence || false,
        isReturned: attendance?.isReturned || false,
        isDropRecent: attendance?.isDropRecent || false,
        memberStatus,
        group
      });
    }

    return map;
  }, [unitId, members, unitAttendanceAnalysis]);

  // Conjunto de IDs de membros que possuem ao menos um registro nominal de frequência
  const membersWithRecords = useMemo(() => {
    if (!unitId) return new Set<string>();
    return getMembersWithAttendanceRecords(unitId);
  }, [unitId]);

  const handleToggleParticipation = useCallback((member: any, participates: boolean) => {
    if (!unitId) return;
    const updatedMember = { ...member, participatesInAttendance: participates };
    db.saveMemberForUnit(updatedMember, unitId);
    setMembers(prev => prev.map(m => m.id === member.id ? updatedMember : m));
  }, [unitId]);

  // 5. filteredMembers apenas consulta memberAttendanceSummaryMap.get(m.id)
  const filteredMembers = useMemo(() => {
    const query = searchTerm.trim();

    return members.filter(m => {
      if (query && !matchesNormalizedSearch(m.fullName, query)) {
        return false;
      }
      
      const summary = memberAttendanceSummaryMap.get(m.id);
      const group = summary ? summary.group : getMemberAttendanceGroup(m);
      if (orgFilter !== 'todas' && group !== orgFilter) {
        return false;
      }
      
      if (listadoFilter === 'listados' && !m.participatesInAttendance) return false;
      if (listadoFilter === 'nao_listados' && m.participatesInAttendance) return false;
      
      if (statusFilter === 'membros' && m.isFriendOfChurch) return false;
      if (statusFilter === 'amigos' && !m.isFriendOfChurch) return false;

      if (trackingFilter !== 'todos') {
        if (m.isFriendOfChurch) {
          return false;
        } else {
          const memStatus = summary ? summary.memberStatus : calculateMemberStatus(m);
          if (memStatus !== trackingFilter) return false;
        }
      }

      if (attendanceFilter === 'recentes') {
        if (!summary?.isRecentPresence) return false;
      } else if (attendanceFilter === 'sem_presenca') {
        const hasEligible = (summary?.eligibleMeetingsCount ?? 0) > 0;
        const isNoRecent = summary?.isNoRecentPresence || (hasEligible && (!summary?.hasAnyPresence || (summary?.meetingsSinceLastPresence !== null && summary?.meetingsSinceLastPresence >= 4)));
        if (!isNoRecent) return false;
      } else if (attendanceFilter === 'retornaram') {
        if (!summary?.isReturned) return false;
      } else if (attendanceFilter === 'sem_base') {
        const hasRecords = membersWithRecords.has(m.id);
        const hasEligible = (summary?.eligibleMeetingsCount ?? 0) > 0;
        if (hasRecords && hasEligible) return false;
      }

      return true;
    }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  }, [members, searchTerm, orgFilter, listadoFilter, statusFilter, trackingFilter, attendanceFilter, memberAttendanceSummaryMap, membersWithRecords]);

  if (isLoading) {
    return <SkeletonPage />;
  }

  const isFiltering = Boolean(searchTerm || orgFilter !== 'todas' || listadoFilter !== 'todos' || statusFilter !== 'todos' || trackingFilter !== 'todos' || attendanceFilter !== 'todos');
  const sectionTitle = isFiltering 
    ? `${filteredMembers.length} ${filteredMembers.length === 1 ? 'pessoa encontrada' : 'pessoas encontradas'}`
    : `${filteredMembers.length} ${filteredMembers.length === 1 ? 'pessoa' : 'pessoas'}`;

  const activeFiltersCount = (orgFilter !== 'todas' ? 1 : 0) + 
                             (listadoFilter !== 'todos' ? 1 : 0) + 
                             (statusFilter !== 'todos' ? 1 : 0) + 
                             (trackingFilter !== 'todos' ? 1 : 0) + 
                             (attendanceFilter !== 'todos' ? 1 : 0);

  return (
    <div className="flex flex-col pb-8 gap-3">
      <PageHeader 
        title="Membros"
        description="Gerencie pessoas e acompanhe sua participação na unidade."
        action={
          <div className="flex flex-col gap-2 items-start md:items-end">
            <div className="flex items-center gap-2 flex-wrap">
              <Link href="/unidade/membros/chamados" className="inline-block">
                <SecondaryButton iconLeft="badge">
                  Chamados
                </SecondaryButton>
              </Link>
              <Link href="/unidade/membros/familias" className="inline-block">
                <SecondaryButton iconLeft="family_restroom">
                  Famílias
                </SecondaryButton>
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <SecondaryButton iconLeft="filter_list" onClick={openFilterSheet}>
                {activeFiltersCount > 0 ? `Filtros · ${activeFiltersCount}` : 'Filtros'}
              </SecondaryButton>
              <Link href="/unidade/membros/novo" className="inline-block">
                <PrimaryButton iconLeft="add">
                  <span className="hidden sm:inline">Adicionar</span>
                  <span className="sm:hidden">Novo</span>
                </PrimaryButton>
              </Link>
            </div>
          </div>
        }
      />

      <div className="flex flex-col gap-2.5 mt-0.5 mb-1.5">
        <div className="relative w-full max-w-md">
          <Input
            type="text"
            placeholder="Buscar por nome..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            className="w-full bg-surface"
          />
        </div>
        
        {isFiltering && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {activeFiltersCount > 1 && (
              <button 
                onClick={() => {
                  setOrgFilter('todas');
                  setListadoFilter('todos');
                  setStatusFilter('todos');
                  setTrackingFilter('todos');
                  setAttendanceFilter('todos');
                  clearPendingFilters();
                }} 
                className="text-xs font-medium text-on-surface-variant hover:text-on-surface underline-offset-2 hover:underline px-2 min-h-[28px] whitespace-nowrap shrink-0 transition-colors"
              >
                Limpar todos
              </button>
            )}
            {statusFilter === 'amigos' && (
              <ActiveFilterTag 
                label="Amigos da Igreja" 
                onClick={() => { setStatusFilter('todos'); setPendingStatusFilter('todos'); }} 
              />
            )}
            {trackingFilter === 'novo_membro' && (
              <ActiveFilterTag 
                label="Novo membro" 
                onClick={() => { setTrackingFilter('todos'); setPendingTrackingFilter('todos'); }} 
              />
            )}
            {listadoFilter !== 'todos' && (
              <ActiveFilterTag 
                label={listadoFilter === 'listados' ? 'Na lista' : 'Fora da lista'} 
                onClick={() => { setListadoFilter('todos'); setPendingListadoFilter('todos'); }} 
              />
            )}
            {orgFilter !== 'todas' && (
              <ActiveFilterTag 
                label={orgFilter} 
                onClick={() => { setOrgFilter('todas'); setPendingOrgFilter('todas'); }} 
              />
            )}
            {attendanceFilter !== 'todos' && (
              <ActiveFilterTag 
                label={
                  attendanceFilter === 'recentes' 
                    ? 'Presença recente' 
                    : attendanceFilter === 'sem_presenca' 
                    ? 'Sem presença recente (4+)' 
                    : attendanceFilter === 'retornaram'
                    ? 'Retorno observado'
                    : 'Sem base de frequência'
                } 
                onClick={() => { setAttendanceFilter('todos'); setPendingAttendanceFilter('todos'); }} 
              />
            )}
          </div>
        )}
      </div>
      
      <div className="mt-0.5">
        {filteredMembers.length === 0 ? (
          <EmptyState 
            icon="person_search"
            title="Nenhuma pessoa encontrada"
            description="Tente ajustar os filtros ou a busca para encontrar o que procura."
            action={
              isFiltering ? (
                <SecondaryButton 
                  onClick={() => {
                    setSearchTerm('');
                    setOrgFilter('todas');
                    setListadoFilter('todos');
                    setStatusFilter('todos');
                    setTrackingFilter('todos');
                    setAttendanceFilter('todos');
                    clearPendingFilters();
                  }}
                >
                  {activeFiltersCount > 0 ? 'Limpar filtros' : 'Limpar busca'}
                </SecondaryButton>
              ) : (
                <Link href="/unidade/membros/novo" className="inline-block mt-2">
                  <PrimaryButton iconLeft="person_add">Adicionar Pessoa</PrimaryButton>
                </Link>
              )
            }
          />
        ) : (
          <ListSection title={sectionTitle}>
            {filteredMembers.slice(0, visibleCount).map(member => (
              <MemberRow 
                key={member.id}
                member={member}
                summary={memberAttendanceSummaryMap.get(member.id)}
                onClick={setSelectedMember}
                onToggleParticipation={handleToggleParticipation}
              />
            ))}
            {filteredMembers.length > visibleCount && (
              <div className="flex justify-center pt-3 pb-2">
                <SecondaryButton onClick={() => setVisibleCount(prev => prev + 30)}>
                  Carregar mais ({filteredMembers.length - visibleCount} restantes)
                </SecondaryButton>
              </div>
            )}
          </ListSection>
        )}
      </div>
      {selectedMember && (
        <MemberProfileSheet 
          member={selectedMember} 
          summaryData={memberAttendanceSummaryMap.get(selectedMember.id)}
          onClose={() => setSelectedMember(null)} 
          user={user} 
          onUpdate={(updated) => {
            setSelectedMember(updated);
            if (user?.unitId) setMembers(db.getMembers(user.unitId));
          }} 
        />
      )}
      {isFilterSheetOpen && (
        <MemberFilters 
          isOpen={isFilterSheetOpen}
          onClose={() => setIsFilterSheetOpen(false)}
          pendingStatusFilter={pendingStatusFilter}
          setPendingStatusFilter={setPendingStatusFilter}
          pendingTrackingFilter={pendingTrackingFilter}
          setPendingTrackingFilter={setPendingTrackingFilter}
          pendingListadoFilter={pendingListadoFilter}
          setPendingListadoFilter={setPendingListadoFilter}
          pendingOrgFilter={pendingOrgFilter}
          setPendingOrgFilter={setPendingOrgFilter}
          pendingAttendanceFilter={pendingAttendanceFilter}
          setPendingAttendanceFilter={setPendingAttendanceFilter}
          hasFilterChanges={hasFilterChanges}
          clearPendingFilters={clearPendingFilters}
          applyFilters={applyFilters}
        />
      )}
    </div>
  );
}

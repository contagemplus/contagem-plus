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
import { useListScrollRestoration } from '@/lib/hooks/useListScrollRestoration';
import { useEffect, useState, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import { MemberRow } from '@/components/members/MemberRow';
import { MemberSubnav } from '@/components/members/MemberSubnav';
import { Input, PrimaryButton, SecondaryButton, EmptyState } from '@/components/design-system';
import { ActiveFilterTag } from '@/components/design-system/chips/ActiveFilterTag';
import { SkeletonPage } from '@/components/design-system/skeletons';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Member } from '@/lib/types';
import { getMemberAgeSummary, getMemberAttendanceGroup, normalizeBrazilWhatsAppNumber, cn } from '@/lib/utils';
import { calculateMemberStatus } from '@/lib/analytics/member-status';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MemberAttendanceSummary } from '@/lib/analytics/member-attendance';
import { matchesNormalizedSearch } from '@/lib/utils/member-search';
import { getMembersWithAttendanceRecords } from '@/lib/services/attendance-filter';

const MEMBERS_BATCH_SIZE = 200;

export default function MembrosList() {
  const router = useRouter();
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
  useListScrollRestoration('unidade-membros', !isLoading && Boolean(unitId));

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

  const [visibleCount, setVisibleCount] = useState(MEMBERS_BATCH_SIZE);

  useEffect(() => {
    setVisibleCount(MEMBERS_BATCH_SIZE);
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

  const deferredSearchTerm = useDeferredValue(searchTerm);

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR')),
    [members]
  );

  // 5. filteredMembers apenas consulta memberAttendanceSummaryMap.get(m.id) sobre a lista já ordenada
  const filteredMembers = useMemo(() => {
    const query = deferredSearchTerm.trim();

    return sortedMembers.filter(m => {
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
    });
  }, [sortedMembers, deferredSearchTerm, orgFilter, listadoFilter, statusFilter, trackingFilter, attendanceFilter, memberAttendanceSummaryMap, membersWithRecords]);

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
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      {/* Top Header App-First */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Membros
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Gerencie pessoas e acompanhe a frequência na unidade.
          </p>
        </div>
        <div className="shrink-0">
          <PrimaryButton 
            iconLeft="add" 
            onClick={() => router.push('/unidade/membros/novo')}
          >
            <span className="hidden sm:inline">Adicionar Pessoa</span>
            <span className="sm:hidden">Novo</span>
          </PrimaryButton>
        </div>
      </div>

      {/* Segmented Control / Navegação de Subseções (App-First) */}
      <MemberSubnav activeSection="membros" />

      {/* App Search Bar Integrada com Botão de Filtro e Limpar */}
      <div className="flex flex-col gap-2 mt-0.5">
        <div className="flex items-center gap-2 w-full max-w-xl">
          <div className="relative flex-1">
            <Input
              type="text"
              placeholder="Buscar por nome..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              iconLeft={<MaterialSymbol name="search" size={20} />}
              iconRight={
                searchTerm ? (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label="Limpar busca"
                  >
                    <MaterialSymbol name="close" size={18} className="leading-none" />
                  </button>
                ) : undefined
              }
              className="w-full bg-surface"
            />
          </div>
          <button
            type="button"
            onClick={openFilterSheet}
            className={cn(
              "flex items-center justify-center gap-1.5 px-3.5 sm:px-4 h-[44px] min-h-[44px] min-w-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0",
              activeFiltersCount > 0
                ? "bg-primary-container text-primary-hover border border-primary/30 shadow-xs"
                : "bg-surface hover:bg-surface-container-low text-on-surface border border-outline-variant/60"
            )}
            aria-label="Filtrar membros"
          >
            <MaterialSymbol name="tune" size={19} />
            <span className="hidden xs:inline">Filtros</span>
            {activeFiltersCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-primary text-on-primary text-[11px] font-bold flex items-center justify-center -mr-0.5">
                {activeFiltersCount}
              </span>
            )}
          </button>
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
      
      {/* Listagem com Grouped Inset List (App-First) */}
      <div className="mt-1">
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
                <div className="mt-2">
                  <PrimaryButton 
                    iconLeft="person_add" 
                    onClick={() => router.push('/unidade/membros/novo')}
                  >
                    Adicionar Pessoa
                  </PrimaryButton>
                </div>
              )
            }
          />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                {sectionTitle}
              </span>
            </div>

            <div className="w-full bg-surface rounded-2xl border border-surface-container/60 shadow-card divide-y divide-surface-container/40 overflow-hidden">
              {filteredMembers.slice(0, visibleCount).map(member => (
                <div key={member.id} className="cv-auto-item">
                  <MemberRow 
                    member={member}
                    summary={memberAttendanceSummaryMap.get(member.id)}
                    onClick={setSelectedMember}
                    onToggleParticipation={handleToggleParticipation}
                    isGrouped={true}
                  />
                </div>
              ))}
            </div>

            {filteredMembers.length > visibleCount && (
              <div className="flex justify-center pt-3 pb-2">
                <SecondaryButton onClick={() => setVisibleCount(prev => prev + MEMBERS_BATCH_SIZE)}>
                  Carregar mais ({filteredMembers.length - visibleCount} restantes)
                </SecondaryButton>
              </div>
            )}
          </div>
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

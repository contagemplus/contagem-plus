'use client';

import React, { useState, useMemo } from 'react';
import { MaterialSymbol, Switch } from '@/components/design-system';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { SectionCard } from '@/components/design-system/cards/SectionCard';
import { StatusChip } from '@/components/design-system/chips/StatusChip';
import { CategoryChip } from '@/components/design-system/chips/CategoryChip';
import { ContactActionButton } from '@/components/design-system/buttons/ContactActionButton';
import { PrimaryButton } from '@/components/design-system/buttons/PrimaryButton';
import { SecondaryButton } from '@/components/design-system/buttons/SecondaryButton';
import { TextArea } from '@/components/design-system/forms';
import Link from 'next/link';
import { Member, UnitCalling } from '@/lib/types';
import { CallingEditSheet } from './members/CallingEditSheet';
import { parseISO, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MemberAttendanceTimelineItem } from '@/lib/analytics/member-attendance';
import { MemberAttendanceEvolutionCard } from './MemberAttendanceEvolutionCard';
import { MemberSacramentalParticipationInfo } from './members/MemberSacramentalParticipationInfo';
import { getMemberAttendanceSummary } from '@/lib/analytics/member-unit-attendance';
import { resolveMemberAttendanceGroup, getMemberAgeSummary, formatAddressLines, getGoogleMapsUrl, formatarTelefoneBrasil } from '@/lib/utils';
import { db } from '@/lib/storage';
import { 
  calculateMemberStatus, 
  formatBaptismDate, 
  formatMembershipDurationLabel,
  getNewMemberDurationText, 
  getMemberBaptismDate 
} from '@/lib/analytics/member-status';
import { formatFamilyRoleLabel } from '@/lib/services/families';

interface MemberProfileSheetProps {
  member: Member | null;
  onClose: () => void;
  user: any;
  onUpdate?: (updatedMember: Member) => void;
  summaryData?: any;
}

export function MemberProfileSheet({ member, onClose, user, onUpdate, summaryData } : MemberProfileSheetProps) {
  const unitId = member?.unitId || user?.unitId;
  const isStakeRole = user?.role === 'estaca';

  const [editingCalling, setEditingCalling] = useState<UnitCalling | null>(null);
  const [callingsVersion, setCallingsVersion] = useState(0);

  const memberCallings = useMemo(() => {
    void callingsVersion;
    if (!unitId || !member) return [];
    return db.getMemberCallings(unitId, member.id, member.fullName);
  }, [unitId, member, callingsVersion]);

  const unitMembers = useMemo(() => {
    if (!unitId) return [];
    return db.getMembers(unitId);
  }, [unitId]);

  const allCallings = useMemo(() => {
    void callingsVersion;
    if (!unitId) return [];
    return db.getUnitCallings(unitId);
  }, [unitId, callingsVersion]);

  const formatCallingDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      return format(parseISO(dateStr), "dd/MM/yyyy", { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  const handleSaveCalling = (updated: UnitCalling) => {
    db.saveUnitCalling(updated);
    setCallingsVersion(v => v + 1);
  };

  const handleDeleteCalling = (callingId: string) => {
    db.deleteUnitCalling(callingId);
    setCallingsVersion(v => v + 1);
  };

  // Resolve stats using core functions, with memoization or pre-calculated summaryData
  const { timeline, part, isReturned, isNoRecentPresence } = useMemo(() => {
    if (!member) {
      return { 
        timeline: [] as MemberAttendanceTimelineItem[], 
        part: { eligibleMeetingsCount: 0, currentPresenceStreak: 0, meetingsSinceLastPresence: null, lastPresenceDate: null, hasAnyPresence: false }, 
        isReturned: false,
        isNoRecentPresence: false,
      };
    }
    if (summaryData) {
      return {
        timeline: (summaryData.timeline || []) as MemberAttendanceTimelineItem[],
        part: {
          eligibleMeetingsCount: summaryData.eligibleMeetingsCount || 0,
          currentPresenceStreak: summaryData.currentPresenceStreak || 0,
          meetingsSinceLastPresence: summaryData.meetingsSinceLastPresence !== undefined ? summaryData.meetingsSinceLastPresence : null,
          lastPresenceDate: summaryData.lastPresenceDate || null,
          hasAnyPresence: summaryData.hasAnyPresence || false
        },
        isReturned: summaryData.isReturned || false,
        isNoRecentPresence: summaryData.isNoRecentPresence || false,
      };
    }

    if (!unitId) {
      return {
        timeline: [] as MemberAttendanceTimelineItem[],
        part: { eligibleMeetingsCount: 0, currentPresenceStreak: 0, meetingsSinceLastPresence: null, lastPresenceDate: null, hasAnyPresence: false },
        isReturned: false,
        isNoRecentPresence: false,
      };
    }

    const summary = getMemberAttendanceSummary(unitId, member.id);
    return {
      timeline: summary.timeline,
      part: {
        eligibleMeetingsCount: summary.eligibleSundays,
        currentPresenceStreak: summary.currentPresenceStreak,
        meetingsSinceLastPresence: summary.meetingsSinceLastPresence,
        lastPresenceDate: summary.lastPresenceDate,
        hasAnyPresence: summary.hasAnyPresence,
      },
      isReturned: summary.isReturned,
      isNoRecentPresence: summary.isNoRecentPresence,
    };
  }, [member, unitId, summaryData]);

  const memberFamily = useMemo(() => {
    if (!unitId || !member) return null;
    return db.getFamilyForMember(unitId, member.id);
  }, [unitId, member]);

  const familyRole = useMemo(() => {
    if (!memberFamily || !member) return null;
    const link = memberFamily.members.find(m => m.memberId === member.id);
    return link ? link.role : null;
  }, [memberFamily, member]);

  const otherFamilyMembers = useMemo(() => {
    if (!memberFamily || !member) return [];
    return memberFamily.members
      .filter(m => m.memberId !== member.id)
      .map(m => {
        const mem = db.getMember(m.memberId);
        return mem ? { member: mem, role: m.role, isLeader: memberFamily.leaderMemberId === m.memberId } : null;
      })
      .filter((item): item is { member: Member; role: any; isLeader: boolean } => item !== null);
  }, [memberFamily, member]);

  if (!member) {
    return (
      <AppBottomSheet isOpen={false} onClose={onClose} title="Perfil">
        <div />
      </AppBottomSheet>
    );
  }

  const attendanceGroupDisplay = member.isFriendOfChurch
    ? (member.friendInfo?.responsibleOrg || 'Amigo da Igreja')
    : resolveMemberAttendanceGroup(member);

  const ageSummary = getMemberAgeSummary(member);
  const genderText = member.gender === 'M' ? 'Masculino' : member.gender === 'F' ? 'Feminino' : null;

  const activeAssignedGroup = member?.assignedGroupId ? db.getActiveAssignedGroup(member) : undefined;
  
  const isFamilyLeader = Boolean(memberFamily && member && memberFamily.leaderMemberId === member.id);

  const summaryParts = [];
  if (attendanceGroupDisplay && attendanceGroupDisplay !== 'Não definido') {
    summaryParts.push(attendanceGroupDisplay);
  }
  if (ageSummary.ageText) {
    summaryParts.push(ageSummary.ageText);
  } else if (ageSummary.hasPartialDate && ageSummary.birthdayText) {
    summaryParts.push(`Aniversário: ${ageSummary.birthdayText}`);
  }
  if (genderText) {
    summaryParts.push(genderText);
  }

  const handleUpdate = (updates: Partial<Member>) => {
    if (!unitId) return;
    const updated = { ...member, ...updates };
    db.saveMemberForUnit(updated, unitId);
    if (onUpdate) onUpdate(updated);
  };

  const hasAttendanceHistory = timeline.length > 0;
  const lastParticipationDate = part.lastPresenceDate;
  const presentCount = timeline.filter(t => t.present).length;

  let formattedLastPresence = '';
  if (part.lastPresenceDate) {
    try {
      formattedLastPresence = format(parseISO(part.lastPresenceDate), "dd 'de' MMM, yyyy", { locale: ptBR });
    } catch(e) {}
  }


  const memberStatus = calculateMemberStatus(member);
  const isNewMember = !member.isFriendOfChurch && memberStatus === 'novo_membro';
  const newMemberBadgeText = getNewMemberDurationText(member, ' ');
  const rawBaptismDate = getMemberBaptismDate(member);
  const formattedBaptismDate = formatBaptismDate(rawBaptismDate);
  const membershipDurationLabel = !member.isFriendOfChurch
    ? formatMembershipDurationLabel(rawBaptismDate)
    : null;

  const attendanceChip = (() => {
    if (isReturned) {
      return <StatusChip label="Retorno observado" variant="info" />;
    }
    if (part.eligibleMeetingsCount === 0) {
      return <StatusChip label="Sem base de frequência" variant="neutral" />;
    }
    if (isNoRecentPresence || !part.hasAnyPresence || (part.meetingsSinceLastPresence !== null && part.meetingsSinceLastPresence >= 4)) {
      return <StatusChip label="Sem presença recente" variant="attention" />;
    }
    if (part.meetingsSinceLastPresence === 0) {
      return <StatusChip label="Presente na última reunião" variant="success" />;
    }
    if (part.meetingsSinceLastPresence !== null) {
      return <StatusChip label={`Última presença há ${part.meetingsSinceLastPresence} ${part.meetingsSinceLastPresence === 1 ? 'reunião' : 'reuniões'}`} variant="attention" />;
    }
    return null;
  })();

  return (
    <>
    <AppBottomSheet 
      isOpen={true} 
      onClose={onClose} 
      title={member.fullName}
      actions={
        <div className="flex w-full gap-3">
          <Link href={`/unidade/membros/${member.id}/historico`} className="flex-1" tabIndex={-1}>
            <SecondaryButton className="w-full" iconLeft="history">
              Histórico
            </SecondaryButton>
          </Link>
          <Link
            href={isStakeRole ? `/estaca/conselho/membros/${member.id}` : `/unidade/membros/${member.id}`}
            className="flex-1"
            tabIndex={-1}
          >
            <PrimaryButton className="w-full" iconLeft={isStakeRole ? "person" : "edit"}>
              {isStakeRole ? "Ver perfil" : "Editar"}
            </PrimaryButton>
          </Link>
        </div>
      }
    >
      <div className="flex flex-col gap-6 pb-2">
        
        {/* 1. Resumo principal */}
        <div className="flex flex-col gap-2">
          {(member.isFriendOfChurch || isNewMember || activeAssignedGroup || attendanceChip) && (
            <div className="flex flex-wrap gap-2">
              {member.isFriendOfChurch && (
                <StatusChip label="Amigo da Igreja" variant="friend" />
              )}
              {isNewMember && (
                <StatusChip label={newMemberBadgeText || 'Novo membro'} variant="new-member" />
              )}
              {activeAssignedGroup && (
                <CategoryChip 
                  label={activeAssignedGroup.name.replace(/^Grupo\s+/i, '')} 
                  icon="groups" 
                />
              )}
              {memberFamily && (
                <CategoryChip
                  label={`Família ${memberFamily.name}`}
                  icon="family_restroom"
                />
              )}
              {attendanceChip}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
            {summaryParts.map((part, index) => (
              <React.Fragment key={index}>
                {index > 0 && <span>&middot;</span>}
                <span>{part}</span>
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* 2. Endereço */}
        {member.isFriendOfChurch && formatAddressLines(member.address) && (
          <SectionCard title="Endereço">
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <MaterialSymbol name="home" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                  <div className="flex flex-col">
                    <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold mb-1">Endereço</span>
                    {formatAddressLines(member.address)?.streetLine && (
                      <span className="typography-body text-on-surface font-medium">{formatAddressLines(member.address)?.streetLine}</span>
                    )}
                    {formatAddressLines(member.address)?.neighborhood && (
                      <span className="text-xs text-on-surface-variant mt-0.5">{formatAddressLines(member.address)?.neighborhood}</span>
                    )}
                    {formatAddressLines(member.address)?.cityState && (
                      <span className="text-xs text-on-surface-variant">{formatAddressLines(member.address)?.cityState}</span>
                    )}
                  </div>
                </div>
                {getGoogleMapsUrl(member.address) && (
                  <a 
                    href={getGoogleMapsUrl(member.address)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 flex items-center justify-center min-w-[44px] min-h-[44px] p-2 rounded-full bg-info-container text-on-info-container hover:opacity-90 transition-opacity"
                    aria-label="Abrir no Google Maps"
                    tabIndex={-1}
                  >
                    <MaterialSymbol name="map" size={22} />
                  </a>
                )}
              </div>
            </div>
          </SectionCard>
        )}

        {/* 2.5 Contato */}
        {(member.phone || member.contactAvailability) && (
          <SectionCard title="Contato">
            <div className="flex flex-col gap-4">
              {member.phone && (
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <MaterialSymbol name="call" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                    <div className="flex flex-col">
                      <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Telefone</span>
                      <span className="typography-body text-on-surface font-medium mt-0.5">{formatarTelefoneBrasil(member.phone)}</span>
                    </div>
                  </div>
                  <ContactActionButton 
                    phone={member.phone} 
                    whatsappText={`Olá, ${member.fullName.split(' ')[0]}! Como você está?`} 
                    size={22}
                  />
                </div>
              )}

              {member.phone && member.contactAvailability && <div className="h-px bg-outline-variant/30 w-full" />}

              {member.contactAvailability && (
                <div className="flex items-start gap-3">
                  <MaterialSymbol name="schedule" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                  <div className="flex flex-col">
                    <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Disponibilidade para contato</span>
                    <span className="typography-body text-on-surface font-medium mt-0.5">{member.contactAvailability}</span>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* 3. Jornada / Situação */}
        {(formattedBaptismDate || (member.isFriendOfChurch && member.friendInfo) || member.hasAaronicPriesthood) && (
          <SectionCard title="Jornada">
            <div className="flex flex-col gap-4">
              {formattedBaptismDate && (
                <div className="flex items-start gap-3">
                  <MaterialSymbol name="water_drop" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                  <div className="flex flex-col">
                    <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Data de batismo</span>
                    <span className="typography-body text-on-surface font-medium mt-0.5">{formattedBaptismDate}</span>
                    {membershipDurationLabel && (
                      <div className="mt-1.5">
                        <StatusChip
                          size="sm"
                          variant="info"
                          label={membershipDurationLabel}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {member.hasAaronicPriesthood && (
                <div className="flex items-start gap-3">
                  <MaterialSymbol name="military_tech" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                  <div className="flex flex-col">
                    <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Sacerdócio Aarônico</span>
                    <span className="typography-body text-on-surface font-medium mt-0.5">
                      {member.aaronicPriesthoodDate ? `Ordenado em ${formatBaptismDate(member.aaronicPriesthoodDate)}` : 'Recebeu o Sacerdócio Aarônico'}
                    </span>
                  </div>
                </div>
              )}

              {formattedBaptismDate && member.isFriendOfChurch && member.friendInfo && <div className="h-px bg-outline-variant/30 w-full" />}

              {member.isFriendOfChurch && member.friendInfo && (
                <div className="flex flex-col gap-3">
                  {member.friendInfo.howMet && (
                    <div className="flex items-start gap-3">
                      <MaterialSymbol name="handshake" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                      <div className="flex flex-col">
                        <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Como conheceu</span>
                        <span className="typography-body text-on-surface font-medium mt-0.5">{member.friendInfo.howMet}</span>
                      </div>
                    </div>
                  )}
                  {member.friendInfo.invitedBy && (
                    <div className="flex items-start gap-3">
                      <MaterialSymbol name="person_add" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                      <div className="flex flex-col">
                        <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Convidado por</span>
                        <span className="typography-body text-on-surface font-medium mt-0.5">
                          {member.friendInfo.invitedBy}
                          {member.friendInfo.invitedByName ? ` (${member.friendInfo.invitedByName})` : ''}
                        </span>
                      </div>
                    </div>
                  )}
                  {member.friendInfo.notes && (
                    <div className="flex items-start gap-3">
                      <MaterialSymbol name="notes" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                      <div className="flex flex-col">
                        <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Observações</span>
                        <span className="typography-body text-on-surface font-medium mt-0.5 whitespace-pre-wrap">{member.friendInfo.notes}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* Família */}
        {memberFamily && (
          <SectionCard
            title={`Família ${memberFamily.name}`}
            headerAction={
              <Link
                href={`/unidade/membros/familias?id=${memberFamily.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span>Ver família</span>
                <MaterialSymbol name="arrow_forward" size={14} />
              </Link>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs pb-2 border-b border-outline-variant/30">
                <span className="text-on-surface-variant">Papel nesta família:</span>
                <span className="font-semibold text-on-surface">
                  {familyRole ? formatFamilyRoleLabel(familyRole, member.gender) : 'Integrante'}
                  {isFamilyLeader && ' · Líder da Família'}
                </span>
              </div>

              {otherFamilyMembers.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <span className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">
                    Outros integrantes ({otherFamilyMembers.length})
                  </span>
                  <div className="flex flex-col divide-y divide-outline-variant/20">
                    {otherFamilyMembers.map(({ member: otherMem, role: otherRole, isLeader: otherLeader }) => (
                      <div
                        key={otherMem.id}
                        className="flex items-center justify-between py-2 gap-2"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-medium text-on-surface truncate">
                            {otherMem.fullName}
                          </span>
                          <span className="text-xs text-on-surface-variant">
                            {formatFamilyRoleLabel(otherRole, otherMem.gender)}
                            {otherLeader && ' · Líder'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant">
                  Nenhum outro integrante vinculado a esta família.
                </p>
              )}
            </div>
          </SectionCard>
        )}

        {/* Chamados */}
        {memberCallings.length > 0 && (
          <SectionCard title="Chamados">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col divide-y divide-outline-variant/30">
                {memberCallings.map(calling => (
                  <div
                    key={calling.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setEditingCalling(calling)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setEditingCalling(calling);
                      }
                    }}
                    className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-xl hover:bg-surface-container-low transition-colors cursor-pointer group"
                  >
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-primary uppercase tracking-wider">
                        {calling.organization}
                      </span>
                      <span className="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors mt-0.5">
                        {calling.title}
                      </span>
                      {calling.designation && (
                        <span className="inline-flex self-start mt-1 text-xs font-medium bg-info-container text-on-info-container px-2.5 py-0.5 rounded-full">
                          {calling.designation}
                        </span>
                      )}
                      {calling.dateAssigned && (
                        <span className="text-xs text-on-surface-variant mt-0.5">
                          Designado em {formatCallingDate(calling.dateAssigned)}
                        </span>
                      )}
                    </div>
                    <div className="text-on-surface-variant/70 group-hover:text-primary transition-colors shrink-0 p-1">
                      <MaterialSymbol name="edit" size={18} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        )}

        {/* 4. Frequência e acompanhamento */}
        <SectionCard title="Frequência e Acompanhamento">
          <div className="flex flex-col gap-5">
            {activeAssignedGroup && (
              <div className="flex items-start gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/40">
                <MaterialSymbol name="groups" size={20} className="text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Designação</p>
                  <p className="typography-body text-on-surface font-semibold mt-0.5">
                    Designado para o {activeAssignedGroup.name}
                  </p>
                </div>
              </div>
            )}

            {member.participatesInAttendance === false && (
              <div className="flex items-center gap-2 bg-surface-container-low px-3 py-2 rounded-lg border border-outline-variant/50">
                <MaterialSymbol name="visibility_off" size={18} className="text-on-surface-variant" />
                <span className="text-sm font-medium text-on-surface-variant">Fora da lista atual de frequência</span>
              </div>
            )}

            <div className="flex flex-col gap-4">
              {hasAttendanceHistory ? (
                <>
                  <div className="flex items-start gap-3">
                    <MaterialSymbol name="event_available" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
                    <div>
                      <p className="typography-caption text-on-surface-variant uppercase tracking-wider font-bold">Última participação</p>
                      <p className="typography-body text-on-surface font-semibold mt-0.5">
                        {lastParticipationDate ? format(parseISO(lastParticipationDate), "dd 'de' MMM, yyyy", { locale: ptBR }) : 'Nenhuma presença registrada'}
                      </p>
                    </div>
                  </div>

                  <MemberAttendanceEvolutionCard
                    presenceRate={part.hasAnyPresence ? Math.round((presentCount / Math.max(part.eligibleMeetingsCount, 1)) * 100) : 0}
                    currentStreak={part.currentPresenceStreak}
                    meetingsSinceLastPresence={part.meetingsSinceLastPresence}
                    presentCount={presentCount}
                    totalMeetings={part.eligibleMeetingsCount}
                    absentCount={Math.max(0, part.eligibleMeetingsCount - presentCount)}
                    recentTimeline={timeline}
                  />
                </>
              ) : (
                <div className="flex items-center gap-3 py-2">
                  <MaterialSymbol name="history_off" size={20} className="text-on-surface-variant shrink-0" />
                  <p className="text-sm text-on-surface-variant font-medium">Sem histórico de frequência registrado.</p>
                </div>
              )}

              <MemberSacramentalParticipationInfo
                unitId={unitId}
                member={member}
                variant="inline"
              />
            </div>

            <div className="h-px bg-outline-variant/30 w-full" />

            {/* Toggle de participação */}
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm text-on-surface">Visível na Lista de frequência</p>
                <p className="text-xs text-on-surface-variant mt-0.5">Permite receber chamadas de presença</p>
              </div>
              <div className="shrink-0">
                <Switch 
                  checked={member.participatesInAttendance !== false} 
                  onChange={(e) => handleUpdate({ participatesInAttendance: e.target.checked })} 
                  aria-label="Visível na Lista de frequência"
                />
              </div>
            </div>

            {/* Anotações */}
            <TextArea
              label="Anotações de acompanhamento"
              helperText="Registre somente informações necessárias ao acompanhamento. Não registre confissões, questões de dignidade ou outras informações confidenciais."
              placeholder="Adicione apenas informações práticas para o acompanhamento."
              maxLength={500}
              rows={3}
              defaultValue={member.ministrationNotes || ''}
              onBlur={(e) => {
                if (member.ministrationNotes !== e.target.value) {
                  handleUpdate({ ministrationNotes: e.target.value });
                }
              }}
            />

          </div>
        </SectionCard>

      </div>
    </AppBottomSheet>

    {unitId && editingCalling && (
      <CallingEditSheet
        isOpen={Boolean(editingCalling)}
        onClose={() => setEditingCalling(null)}
        calling={editingCalling}
        mode="edit"
        unitMembers={unitMembers}
        allCallings={allCallings}
        unitId={unitId}
        onSave={handleSaveCalling}
        onDelete={handleDeleteCalling}
      />
    )}
    </>
  );
}

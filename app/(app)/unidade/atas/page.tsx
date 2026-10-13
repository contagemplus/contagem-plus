"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord, Member } from '@/lib/types';
import { 
  PageHeader, 
  Card, 
  PrimaryButton, 
  StatusChip, 
  MaterialSymbol, 
  SecondaryButton, 
  EmptyState, 
  Input, 
  WardIcon,
  IconButton,
  AppBottomSheet,
  ContactActionButton
} from '@/components/design-system';
import { format, isSunday, startOfDay, nextSunday, parseISO, isAfter, isBefore, getYear, getMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import dynamic from 'next/dynamic';

const AtaLaunchDialog = dynamic(
  () => import('@/components/unit/AtaLaunchDialog').then(m => m.AtaLaunchDialog),
  { ssr: false }
);
import { OFFICIAL_HYMNS } from '@/lib/data/hymns';
import {
  calculateParticipationAnalytics,
  calculateHymnsAnalytics,
} from '@/lib/analytics/sacramental-indicators';

function formatAtaDate(dateStr: string, formatStr: string = "dd 'de' MMMM 'de' yyyy") {
  try {
    const safeStr = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
    return format(parseISO(safeStr), formatStr, { locale: ptBR });
  } catch {
    return dateStr;
  }
}

export default function AtasPage() {
  const { user } = useAuth();
  const router = useRouter();
  
  const [atas, setAtas] = useState<SacramentalMeetingRecord[]>([]);
  const [unitProfile, setUnitProfile] = useState<any>(null);
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isAtaLaunchOpen, setIsAtaLaunchOpen] = useState(false);
  
  const [filterYear, setFilterYear] = useState<number>(getYear(new Date()));
  const [filterMonth, setFilterMonth] = useState<number>(-1); // -1 for all months
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Estados dos novos Modais e Bottom Sheets dos Indicadores
  const [infoModalData, setInfoModalData] = useState<{
    title: string;
    description: string;
    link?: string;
    linkLabel?: string;
  } | null>(null);

  // Bottom Sheet de Participação
  const [isParticipationSheetOpen, setIsParticipationSheetOpen] = useState(false);
  const [participationTab, setParticipationTab] = useState<'all' | 'speakers' | 'prayers' | 'suggested'>('all');
  const [participationSearch, setParticipationSearch] = useState('');
  const [participationSubFilter, setParticipationSubFilter] = useState<'all' | 'youth' | 'converts' | 'multiple'>('all');
  const [speakerSubFilter, setSpeakerSubFilter] = useState<'all' | 'mensagem' | 'testemunho'>('all');
  const [prayerSubFilter, setPrayerSubFilter] = useState<'all' | 'Abertura' | 'Encerramento'>('all');
  const [suggestedOrgFilter, setSuggestedOrgFilter] = useState<string>('all');
  const [suggestedOnlyWithPhone, setSuggestedOnlyWithPhone] = useState<boolean>(false);

  // Bottom Sheet de Hinos
  const [isHymnsSheetOpen, setIsHymnsSheetOpen] = useState(false);
  const [hymnsTab, setHymnsTab] = useState<'ranking' | 'meetings' | 'unsung'>('ranking');
  const [hymnsSearch, setHymnsSearch] = useState('');
  const [hymnsCategoryFilter, setHymnsCategoryFilter] = useState('todos');
  const [hymnSlotFilter, setHymnSlotFilter] = useState<'all' | 'Sacramento' | 'Abertura' | 'Intermediário' | 'Encerramento' | 'repeated'>('all');
  const [hymnMeetingFilter, setHymnMeetingFilter] = useState<'all' | 'normal' | 'fast'>('all');

  useEffect(() => {
    if (user?.unitId) {
      setAtas(SacramentalMinutesService.getAll(user.unitId));
      setUnitProfile(db.getUnitProfile(user.unitId));
      setAllMembers(db.getMembers(user.unitId));
    }
  }, [user]);

  const availableGroups = useMemo(() => {
    if (!user?.unitId) return [];
    return db.getActiveGroupsForUnit(user.unitId);
  }, [user]);

  const unit = useMemo(() => {
    if (!user?.unitId) return null;
    return db.getUnit(user.unitId);
  }, [user]);

  const selectedGroup = useMemo(() => {
    if (!selectedGroupId) return null;
    return db.getGroup(selectedGroupId);
  }, [selectedGroupId]);

  const nextSundayDate = useMemo(() => {
    const now = new Date();
    return isSunday(now) ? startOfDay(now) : nextSunday(now);
  }, []);
  
  const nextSundayStr = format(nextSundayDate, 'yyyy-MM-dd');
  const nextSundayAta = useMemo(() => {
    return atas.find(a => 
      a.date === nextSundayStr && 
      (selectedGroupId === null ? !a.groupId : a.groupId === selectedGroupId)
    );
  }, [atas, nextSundayStr, selectedGroupId]);
  
  const filteredAtas = useMemo(() => {
    return atas.filter(a => {
      // Filtrar pelo grupo ou unidade principal
      if (selectedGroupId === null && a.groupId) return false;
      if (selectedGroupId !== null && a.groupId !== selectedGroupId) return false;

      if (a.date === nextSundayStr) return false; // Handled separately in hero card
      const safeStr = a.date.includes('T') ? a.date : `${a.date}T12:00:00`;
      const date = parseISO(safeStr);
      if (getYear(date) !== filterYear) return false;
      if (filterMonth !== -1 && getMonth(date) !== filterMonth) return false;
      
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesDate = formatAtaDate(a.date).toLowerCase().includes(query);
        const matchesPresided = a.presidedBy?.toLowerCase().includes(query);
        const matchesConducted = a.conductedBy?.toLowerCase().includes(query);
        const matchesMessages = a.messages?.some(m => m.person?.toLowerCase().includes(query) || m.theme?.toLowerCase().includes(query));
        return matchesDate || matchesPresided || matchesConducted || matchesMessages;
      }
      return true;
    });
  }, [atas, filterYear, filterMonth, nextSundayStr, searchQuery, selectedGroupId]);

  const futureAtas = filteredAtas.filter(a => {
    const safeStr = a.date.includes('T') ? a.date : `${a.date}T12:00:00`;
    return isAfter(parseISO(safeStr), nextSundayDate);
  });

  const pastAtas = filteredAtas.filter(a => {
    const safeStr = a.date.includes('T') ? a.date : `${a.date}T12:00:00`;
    return isBefore(parseISO(safeStr), nextSundayDate);
  });

  const years = useMemo(() => {
    const y = new Set<number>();
    y.add(getYear(new Date()));
    atas.forEach(a => {
      const safeStr = a.date.includes('T') ? a.date : `${a.date}T12:00:00`;
      y.add(getYear(parseISO(safeStr)));
    });
    return Array.from(y).sort((a, b) => b - a);
  }, [atas]);

  // Atas do período selecionado para os indicadores (independentes da busca por texto)
  const periodAtas = useMemo(() => {
    return atas.filter(a => {
      if (selectedGroupId === null && a.groupId) return false;
      if (selectedGroupId !== null && a.groupId !== selectedGroupId) return false;

      const safeStr = a.date.includes('T') ? a.date : `${a.date}T12:00:00`;
      const date = parseISO(safeStr);
      if (getYear(date) !== filterYear) return false;
      if (filterMonth !== -1 && getMonth(date) !== filterMonth) return false;
      return true;
    });
  }, [atas, selectedGroupId, filterYear, filterMonth]);

  // Analytics de Participação e Hinos
  const participationAnalytics = useMemo(() => {
    return calculateParticipationAnalytics(periodAtas, allMembers, selectedGroupId);
  }, [periodAtas, allMembers, selectedGroupId]);

  const hymnsAnalytics = useMemo(() => {
    return calculateHymnsAnalytics(periodAtas, OFFICIAL_HYMNS);
  }, [periodAtas]);

  // Contagens para os subfiltros de Participação
  const participationCounts = useMemo(() => {
    const youth = participationAnalytics.participantsSummary.filter(p => p.isYouth).length;
    const converts = participationAnalytics.participantsSummary.filter(p => p.isNewConvert).length;
    const multiple = participationAnalytics.participantsSummary.filter(p => p.totalParticipations > 1).length;
    const messages = participationAnalytics.speakersList.filter(s => s.type !== 'testemunho').length;
    const testimonies = participationAnalytics.speakersList.filter(s => s.type === 'testemunho').length;
    const openingPrayers = participationAnalytics.prayersList.filter(p => p.slot === 'Abertura').length;
    const closingPrayers = participationAnalytics.prayersList.filter(p => p.slot === 'Encerramento').length;
    const suggestedWithPhone = participationAnalytics.suggestedMembers.filter(s => s.hasPhone).length;
    return { youth, converts, multiple, messages, testimonies, openingPrayers, closingPrayers, suggestedWithPhone };
  }, [participationAnalytics]);

  // Organizações presentes nos membros sugeridos
  const suggestedOrganizations = useMemo(() => {
    const orgs = new Set<string>();
    participationAnalytics.suggestedMembers.forEach(s => {
      if (s.organization && s.organization !== 'Não definido') {
        orgs.add(s.organization);
      }
    });
    return Array.from(orgs).sort();
  }, [participationAnalytics.suggestedMembers]);

  // Filtros internos do Bottom Sheet de Participação
  const filteredParticipantsSummary = useMemo(() => {
    let list = participationAnalytics.participantsSummary;
    if (participationSubFilter === 'youth') {
      list = list.filter(p => p.isYouth);
    } else if (participationSubFilter === 'converts') {
      list = list.filter(p => p.isNewConvert);
    } else if (participationSubFilter === 'multiple') {
      list = list.filter(p => p.totalParticipations > 1);
    }

    if (participationSearch.trim()) {
      const q = participationSearch.toLowerCase().trim();
      list = list.filter(p => 
        p.name.toLowerCase().includes(q) || 
        (p.organization && p.organization.toLowerCase().includes(q))
      );
    }
    return list;
  }, [participationAnalytics.participantsSummary, participationSubFilter, participationSearch]);

  const filteredSpeakersList = useMemo(() => {
    let list = participationAnalytics.speakersList;
    if (speakerSubFilter !== 'all') {
      list = list.filter(s => s.type === speakerSubFilter);
    }
    if (participationSearch.trim()) {
      const q = participationSearch.toLowerCase().trim();
      list = list.filter(s => 
        s.person.toLowerCase().includes(q) || 
        (s.theme && s.theme.toLowerCase().includes(q))
      );
    }
    return list;
  }, [participationAnalytics.speakersList, speakerSubFilter, participationSearch]);

  const filteredPrayersList = useMemo(() => {
    let list = participationAnalytics.prayersList;
    if (prayerSubFilter !== 'all') {
      list = list.filter(p => p.slot === prayerSubFilter);
    }
    if (participationSearch.trim()) {
      const q = participationSearch.toLowerCase().trim();
      list = list.filter(p => 
        p.person.toLowerCase().includes(q) || 
        p.slot.toLowerCase().includes(q)
      );
    }
    return list;
  }, [participationAnalytics.prayersList, prayerSubFilter, participationSearch]);

  const filteredSuggestedMembers = useMemo(() => {
    let list = participationAnalytics.suggestedMembers;
    if (suggestedOnlyWithPhone) {
      list = list.filter(s => s.hasPhone);
    }
    if (suggestedOrgFilter !== 'all') {
      list = list.filter(s => s.organization === suggestedOrgFilter);
    }
    if (participationSearch.trim()) {
      const q = participationSearch.toLowerCase().trim();
      list = list.filter(s => 
        s.member.fullName.toLowerCase().includes(q) || 
        s.organization.toLowerCase().includes(q)
      );
    }
    return list;
  }, [participationAnalytics.suggestedMembers, suggestedOnlyWithPhone, suggestedOrgFilter, participationSearch]);

  // Contagens para os subfiltros de Hinos
  const hymnCounts = useMemo(() => {
    const sacrament = hymnsAnalytics.ranking.filter(h => h.executions.some(e => e.slot === 'Sacramento')).length;
    const opening = hymnsAnalytics.ranking.filter(h => h.executions.some(e => e.slot === 'Abertura')).length;
    const intermediate = hymnsAnalytics.ranking.filter(h => h.executions.some(e => e.slot === 'Intermediário')).length;
    const closing = hymnsAnalytics.ranking.filter(h => h.executions.some(e => e.slot === 'Encerramento')).length;
    const repeated = hymnsAnalytics.ranking.filter(h => h.count > 1).length;
    const normalMeetings = hymnsAnalytics.meetingHistory.filter(m => !m.isFastAndTestimony).length;
    const fastMeetings = hymnsAnalytics.meetingHistory.filter(m => m.isFastAndTestimony).length;
    return { sacrament, opening, intermediate, closing, repeated, normalMeetings, fastMeetings };
  }, [hymnsAnalytics]);

  // Categorias de Hinos não cantados
  const unsungCategories = useMemo(() => {
    const cats = new Set<string>();
    cats.add('todos');
    hymnsAnalytics.unsungHymns.forEach(h => {
      if (h.category) cats.add(h.category);
    });
    return Array.from(cats);
  }, [hymnsAnalytics.unsungHymns]);

  const filteredUnsungHymns = useMemo(() => {
    let list = hymnsAnalytics.unsungHymns;
    if (hymnsCategoryFilter !== 'todos') {
      list = list.filter(h => h.category === hymnsCategoryFilter);
    }
    if (hymnsSearch.trim()) {
      const q = hymnsSearch.toLowerCase().trim();
      list = list.filter(h => 
        String(h.number).includes(q) || 
        h.title.toLowerCase().includes(q) || 
        (h.category && h.category.toLowerCase().includes(q))
      );
    }
    return list;
  }, [hymnsAnalytics.unsungHymns, hymnsCategoryFilter, hymnsSearch]);

  const filteredHymnsRanking = useMemo(() => {
    let list = hymnsAnalytics.ranking;
    if (hymnSlotFilter === 'repeated') {
      list = list.filter(h => h.count > 1);
    } else if (hymnSlotFilter !== 'all') {
      list = list.filter(h => h.executions.some(e => e.slot === hymnSlotFilter));
    }

    if (hymnsSearch.trim()) {
      const q = hymnsSearch.toLowerCase().trim();
      list = list.filter(h => 
        (h.hymnNumber && String(h.hymnNumber).includes(q)) || 
        h.hymnTitle.toLowerCase().includes(q) || 
        (h.category && h.category.toLowerCase().includes(q))
      );
    }
    return list;
  }, [hymnsAnalytics.ranking, hymnSlotFilter, hymnsSearch]);

  const filteredMeetingHistory = useMemo(() => {
    let list = hymnsAnalytics.meetingHistory;
    if (hymnMeetingFilter === 'normal') {
      list = list.filter(m => !m.isFastAndTestimony);
    } else if (hymnMeetingFilter === 'fast') {
      list = list.filter(m => m.isFastAndTestimony);
    }

    if (hymnsSearch.trim()) {
      const q = hymnsSearch.toLowerCase().trim();
      list = list.filter(m => {
        const matchesDate = formatAtaDate(m.date).toLowerCase().includes(q);
        const matchesOpening = m.opening?.hymnTitle.toLowerCase().includes(q) || String(m.opening?.hymnNumber || '').includes(q);
        const matchesSacrament = m.sacrament?.hymnTitle.toLowerCase().includes(q) || String(m.sacrament?.hymnNumber || '').includes(q);
        const matchesInter = m.intermediate?.hymnTitle.toLowerCase().includes(q) || String(m.intermediate?.hymnNumber || '').includes(q);
        const matchesClosing = m.closing?.hymnTitle.toLowerCase().includes(q) || String(m.closing?.hymnNumber || '').includes(q);
        return matchesDate || matchesOpening || matchesSacrament || matchesInter || matchesClosing;
      });
    }
    return list;
  }, [hymnsAnalytics.meetingHistory, hymnMeetingFilter, hymnsSearch]);

  const handleOpenLaunchModal = () => {
    if (availableGroups.length > 0) {
      setIsAtaLaunchOpen(true);
    } else {
      router.push('/unidade/atas/nova');
    }
  };

  const handleRegistrarAtaCard = () => {
    if (selectedGroupId) {
      router.push(`/unidade/atas/nova?groupId=${selectedGroupId}&date=${nextSundayStr}`);
    } else if (availableGroups.length > 0) {
      setIsAtaLaunchOpen(true);
    } else {
      router.push(`/unidade/atas/nova?date=${nextSundayStr}`);
    }
  };

  if (!user) return null;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full min-w-0">
      {/* Top Header App-First */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Atas da Reunião Sacramental
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Planeje, registre e consulte as atas sacramentais da sua unidade.
          </p>
        </div>
        <div className="shrink-0">
          <PrimaryButton 
            iconLeft="add" 
            onClick={handleOpenLaunchModal}
          >
            <span className="hidden sm:inline">Registrar nova ata</span>
            <span className="sm:hidden">Nova ata</span>
          </PrimaryButton>
        </div>
      </div>

      {/* SELEÇÃO DE UNIDADE/GRUPO (QUANDO HOUVER GRUPOS) */}
      {availableGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5 w-full" id="meeting-ata-unit-selector">
          <button
            type="button"
            id="btn-ata-main-meeting"
            onClick={() => setSelectedGroupId(null)}
            className={cn(
              "px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 select-none shrink-0 cursor-pointer border",
              selectedGroupId === null
                ? "bg-primary text-on-primary border-primary shadow-xs"
                : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
            )}
          >
            <WardIcon
              size={18}
              className={selectedGroupId === null ? "text-on-primary" : "text-primary"}
            />
            <span>{unit?.name || "Reunião Principal"}</span>
          </button>

          {availableGroups.map((group) => {
            const isSelected = selectedGroupId === group.id;
            return (
              <button
                key={group.id}
                type="button"
                id={`btn-ata-group-${group.id}`}
                onClick={() => setSelectedGroupId(group.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 select-none shrink-0 cursor-pointer border",
                  isSelected
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol
                  name="groups"
                  size={18}
                  className={isSelected ? "text-on-primary" : "text-primary"}
                />
                <span>{group.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* HORÁRIO DA UNIDADE / GRUPO */}
      {selectedGroup ? (
        <Card className="bg-surface-container-lowest border-outline-variant/30">
          <div className="p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="schedule" size={22} className="text-on-primary-container" />
            </div>
            <div>
              <p className="typography-body font-bold text-on-surface text-sm">Horário Oficial da Reunião Sacramental</p>
              <p className="typography-caption text-on-surface-variant">
                {selectedGroup.dayOfWeek || 'Domingo'} às {selectedGroup.time || '09:00'} • {selectedGroup.name} (Grupo Vinculado)
              </p>
            </div>
          </div>
        </Card>
      ) : unitProfile && unitProfile.sacramentMeeting ? (
        <Card className="bg-surface-container-lowest border-outline-variant/30">
          <div className="p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="schedule" size={22} className="text-on-primary-container" />
            </div>
            <div>
              <p className="typography-body font-bold text-on-surface text-sm">Horário Oficial da Reunião Sacramental</p>
              <p className="typography-caption text-on-surface-variant">
                {unitProfile.sacramentMeeting.dayOfWeek || 'Domingo'} às {unitProfile.sacramentMeeting.time || '09:00'}
                {unitProfile.name && ` • ${unitProfile.name}`}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* HERO CARD: PRÓXIMO DOMINGO */}
      <div className="space-y-2 mt-0.5">
        <div className="flex items-center justify-between">
          <h3 className="typography-title text-on-surface text-base flex items-center gap-2">
            <MaterialSymbol name="event" size={20} className="text-primary" />
            Próxima Reunião Sacramental
          </h3>
        </div>

        <Card className="overflow-hidden border border-outline-variant/30 shadow-card rounded-2xl">
          <div className="p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-lg font-bold text-on-surface">
                    {formatAtaDate(nextSundayStr)}
                  </span>
                  {nextSundayAta ? (
                    <StatusChip label="Ata Registrada" variant="success" />
                  ) : (
                    <StatusChip label="Ata Pendente" variant="attention" />
                  )}
                  {nextSundayAta?.isFastAndTestimony && (
                    <StatusChip label="Jejum e Testemunho" variant="attention" />
                  )}
                </div>
                <p className="text-xs text-on-surface-variant">
                  {nextSundayAta 
                    ? `Horário: ${nextSundayAta.time || selectedGroup?.time || unitProfile?.sacramentMeeting?.time || '09:00'}`
                    : 'A ata para este domingo ainda não foi iniciada. Planeje os oradores e hinos.'}
                </p>
              </div>

              {nextSundayAta && (
                <div className="flex items-center gap-2 shrink-0">
                  <SecondaryButton onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}/editar`)} iconLeft="edit" className="text-xs">
                    Editar
                  </SecondaryButton>
                  <PrimaryButton onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}`)} iconLeft="visibility" className="text-xs">
                    Ver ata
                  </PrimaryButton>
                </div>
              )}
            </div>

            {/* BOTÃO REGISTRAR ATA SE PENDENTE */}
            {!nextSundayAta && (
              <div className="flex justify-start items-center w-full pt-1">
                <PrimaryButton onClick={handleRegistrarAtaCard} iconLeft="edit_document" className="w-full sm:w-auto">
                  Registrar ata
                </PrimaryButton>
              </div>
            )}

            {/* PREVIEW DA ATA DO PRÓXIMO DOMINGO SE EXISTIR */}
            {nextSundayAta && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 border-t border-outline-variant/30 text-xs">
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Presidida por</span>
                  <span className="font-semibold text-on-surface truncate block">{nextSundayAta.presidedBy || 'A definir'}</span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Dirigida por</span>
                  <span className="font-semibold text-on-surface truncate block">{nextSundayAta.conductedBy || 'A definir'}</span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Hino de Abertura</span>
                  <span className="font-semibold text-on-surface truncate block">
                    {nextSundayAta.openingHymn ? (nextSundayAta.openingHymnNumber ? `Nº ${nextSundayAta.openingHymnNumber}` : nextSundayAta.openingHymn) : 'A definir'}
                  </span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Mensagens</span>
                  <span className="font-semibold text-on-surface truncate block">
                    {nextSundayAta.isFastAndTestimony ? 'Testemunhos' : `${nextSundayAta.messages?.length || 0} discursos`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* FILTROS E BUSCA (PADRONIZADO) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mt-2">
        <div className="relative flex-1">
          <Input 
            type="text"
            placeholder="Pesquisar por discursante, data ou dirigente..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            iconRight={searchQuery ? (
              <button 
                type="button" 
                onClick={() => setSearchQuery('')}
                className="p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                aria-label="Limpar busca"
              >
                <MaterialSymbol name="close" size={18} />
              </button>
            ) : undefined}
            className="w-full bg-surface"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select 
            className="h-[44px] min-h-[44px] bg-surface border border-outline-variant/60 rounded-xl px-3 text-xs sm:text-sm font-semibold text-on-surface outline-none focus:border-primary cursor-pointer hover:bg-surface-container-low transition-colors shadow-2xs"
            value={filterYear}
            onChange={(e) => setFilterYear(Number(e.target.value))}
            aria-label="Filtrar por ano"
          >
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          
          <select 
            className="h-[44px] min-h-[44px] bg-surface border border-outline-variant/60 rounded-xl px-3 text-xs sm:text-sm font-semibold text-on-surface outline-none focus:border-primary cursor-pointer hover:bg-surface-container-low transition-colors shadow-2xs"
            value={filterMonth}
            onChange={(e) => setFilterMonth(Number(e.target.value))}
            aria-label="Filtrar por mês"
          >
            <option value={-1}>Todos os meses</option>
            {Array.from({ length: 12 }).map((_, i) => (
              <option key={i} value={i}>
                {format(new Date(2000, i, 1), 'MMMM', { locale: ptBR })}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* CARDS INDICADORES DAS REUNIÕES SACRAMENTAIS (MESMO MODELO DA PÁGINA INDICADORES) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
        {/* Card 1: Participação nas Reuniões (Discursos e Orações) */}
        <div
          id="sacramental-participation-card"
          className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
          onClick={() => {
            setParticipationTab('all');
            setParticipationSubFilter('all');
            setParticipationSearch('');
            setIsParticipationSheetOpen(true);
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                Participação nas Reuniões
              </h3>
              <MaterialSymbol
                name="open_in_new"
                size={16}
                className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
              />
            </div>

            <div
              className="flex items-center gap-1.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <IconButton
                icon="info"
                onClick={() =>
                  setInfoModalData({
                    title: "Participação nas Reuniões Sacramentais",
                    description:
                      "Acompanha a participação dos membros nas reuniões sacramentais por meio de discursos e orações no período selecionado.\n\n• Oportunidades concedidas: Quantidade de discursos e orações proferidas.\n• Discursantes e Orações: Total de membros distintos que participaram, auxiliando a evitar repetições excessivas.\n• Jovens e Novos Conversos: Registra a inclusão ativa das moças, rapazes e recém-batizados nas oportunidades de falar e orar.\n• Membros sem participação: Lista membros da unidade que ainda não discursaram nem oraram no período, facilitando novos convites da liderança com atalho de contato via WhatsApp.\n\nReferência: Manual Geral: Servir em A Igreja de Jesus Cristo dos Santos dos Últimos Dias, Seções 29.2.1 e 29.2.2.",
                  })
                }
                aria-label="Informações sobre participação"
                title="Informações sobre participação"
              />
            </div>
          </div>

          {/* Métrica principal */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-on-surface tracking-tight">
                  {participationAnalytics.uniqueParticipantsCount}
                </span>
                <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  {participationAnalytics.uniqueParticipantsCount === 1 ? "membro participou" : "membros participaram"}
                </span>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-on-surface">
                {participationAnalytics.totalMeetings > 0
                  ? `${participationAnalytics.totalParticipationsCount} ${participationAnalytics.totalParticipationsCount === 1 ? "oportunidade" : "oportunidades"} em ${participationAnalytics.totalMeetings} ${participationAnalytics.totalMeetings === 1 ? "reunião" : "reuniões"}`
                  : "Nenhuma ata no período"}
              </p>
            </div>

            {/* Barra horizontal */}
            <div className="h-[5px] w-full bg-surface-container-highest rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-700",
                  participationAnalytics.uniqueParticipantsCount === 0
                    ? "bg-outline-variant/30"
                    : participationAnalytics.uniqueParticipantsCount >= 10
                      ? "bg-success"
                      : participationAnalytics.uniqueParticipantsCount >= 4
                        ? "bg-primary"
                        : "bg-warning"
                )}
                style={{
                  width: `${Math.min(100, participationAnalytics.totalMeetings > 0 ? (participationAnalytics.uniqueParticipantsCount / Math.max(1, participationAnalytics.totalMeetings * 4)) * 100 : 0)}%`,
                }}
              />
            </div>

            {/* Submétricas detalhadas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-outline-variant/20 mt-3">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Discursantes
                </span>
                <span className="text-base font-bold text-on-surface">
                  {participationAnalytics.uniqueSpeakersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.uniqueSpeakersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-[11px] text-on-surface-variant block mt-0.5">
                  {participationAnalytics.totalSpeechesCount} {participationAnalytics.totalSpeechesCount === 1 ? "discurso" : "discursos"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Orações
                </span>
                <span className="text-base font-bold text-on-surface">
                  {participationAnalytics.uniquePrayersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.uniquePrayersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-[11px] text-on-surface-variant block mt-0.5">
                  {participationAnalytics.totalPrayersCount} {participationAnalytics.totalPrayersCount === 1 ? "oração" : "orações"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Jovens e Novos
                </span>
                <span className="text-base font-bold text-on-surface">
                  {participationAnalytics.youthAndConvertsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.youthAndConvertsCount === 1 ? "incluído" : "incluídos"}
                  </span>
                </span>
                <span className="text-[11px] text-success block mt-0.5 font-medium">
                  {participationAnalytics.youthAndConvertsCount > 0 ? "Participando" : "Aguardando"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Sem Convite
                </span>
                <span className="text-base font-bold text-on-surface">
                  {participationAnalytics.suggestedMembersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.suggestedMembersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-[11px] text-primary block mt-0.5 font-medium">
                  Ver sugestões
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Hinos nas Reuniões Sacramentais */}
        <div
          id="sacramental-hymns-card"
          className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
          onClick={() => {
            setHymnsTab('ranking');
            setHymnSlotFilter('all');
            setHymnsSearch('');
            setHymnsCategoryFilter('todos');
            setIsHymnsSheetOpen(true);
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                Hinos nas Reuniões
              </h3>
              <MaterialSymbol
                name="open_in_new"
                size={16}
                className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
              />
            </div>

            <div
              className="flex items-center gap-1.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <IconButton
                icon="info"
                onClick={() =>
                  setInfoModalData({
                    title: "Hinos nas Reuniões Sacramentais",
                    description:
                      "Apresenta os hinos executados na unidade durante o período, histórico detalhado domingo a domingo e catálogo de sugestões para enriquecer e variar as escolhas musicais.\n\n• Taxa de Variedade: Percentual de hinos distintos cantados em relação ao total de execuções.\n• Mais Cantados: Identifica os hinos repetidos para apoiar diretores de música e bispados no equilíbrio das escolhas.\n• Por Reunião: Histórico cronológico completo com hinos de abertura, sacramento, intermediário e encerramento.\n• Sugestões para Variar: Catálogo de hinos oficiais da Igreja que ainda NÃO foram cantados no período, permitindo filtrar e planejar novas opções de louvor.\n\nReferência: Manual Geral: Servir em A Igreja de Jesus Cristo dos Santos dos Últimos Dias, Seção 19.3.1.",
                  })
                }
                aria-label="Informações sobre hinos"
                title="Informações sobre hinos"
              />
            </div>
          </div>

          {/* Métrica principal */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-on-surface tracking-tight">
                  {hymnsAnalytics.varietyRate}%
                </span>
                <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  de variedade musical no período
                </span>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-on-surface">
                {hymnsAnalytics.totalExecutions > 0
                  ? `${hymnsAnalytics.uniqueHymnsCount} ${hymnsAnalytics.uniqueHymnsCount === 1 ? "hino diferente" : "hinos diferentes"} em ${hymnsAnalytics.totalExecutions} execuções`
                  : "Nenhum hino registrado no período"}
              </p>
            </div>

            {/* Barra horizontal de variedade */}
            <div className="h-[5px] w-full bg-surface-container-highest rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-700",
                  hymnsAnalytics.totalExecutions === 0
                    ? "bg-outline-variant/30"
                    : hymnsAnalytics.varietyRate >= 80
                      ? "bg-success"
                      : hymnsAnalytics.varietyRate >= 60
                        ? "bg-primary"
                        : "bg-warning"
                )}
                style={{
                  width: `${hymnsAnalytics.totalExecutions > 0 ? hymnsAnalytics.varietyRate : 0}%`,
                }}
              />
            </div>

            {/* Submétricas detalhadas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-outline-variant/20 mt-3">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Total Cantados
                </span>
                <span className="text-base font-bold text-on-surface">
                  {hymnsAnalytics.totalExecutions}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {hymnsAnalytics.totalExecutions === 1 ? "hino" : "hinos"}
                  </span>
                </span>
                <span className="text-[11px] text-on-surface-variant block mt-0.5">
                  {hymnsAnalytics.sacramentExecutionsCount} do sacramento
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Hinos Únicos
                </span>
                <span className="text-base font-bold text-on-surface">
                  {hymnsAnalytics.uniqueHymnsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {hymnsAnalytics.uniqueHymnsCount === 1 ? "título" : "títulos"}
                  </span>
                </span>
                <span className="text-[11px] text-success block mt-0.5 font-medium">
                  {hymnsAnalytics.totalExecutions > hymnsAnalytics.uniqueHymnsCount
                    ? `${hymnsAnalytics.totalExecutions - hymnsAnalytics.uniqueHymnsCount} repetições`
                    : "Sem repetições"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Mais Cantado
                </span>
                <span className="text-base font-bold text-on-surface truncate block" title={hymnsAnalytics.topHymn ? `${hymnsAnalytics.topHymn.hymnTitle} (${hymnsAnalytics.topHymn.count}x)` : "Nenhum"}>
                  {hymnsAnalytics.topHymn
                    ? hymnsAnalytics.topHymn.hymnNumber
                      ? `Nº ${hymnsAnalytics.topHymn.hymnNumber} (${hymnsAnalytics.topHymn.count}x)`
                      : `${hymnsAnalytics.topHymn.count}x cantado`
                    : "Nenhum"}
                </span>
                <span className="text-[11px] text-on-surface-variant block mt-0.5 truncate">
                  {hymnsAnalytics.topHymn ? hymnsAnalytics.topHymn.hymnTitle : "Sem repetições"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                  Para Variar
                </span>
                <span className="text-base font-bold text-on-surface">
                  {hymnsAnalytics.unsungHymnsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    opções
                  </span>
                </span>
                <span className="text-[11px] text-primary block mt-0.5 font-medium">
                  Ver sugestões
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FUTURAS ATAS */}
      {futureAtas.length > 0 && (
        <div className="space-y-2 mt-2">
          <h3 className="typography-title text-on-surface text-base flex items-center gap-2">
            <MaterialSymbol name="update" size={20} className="text-primary" />
            Futuras atas planejadas ({futureAtas.length})
          </h3>
          <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden shadow-card">
            {futureAtas.map(ata => (
              <AtaListItem key={ata.id} ata={ata} onClick={() => router.push(`/unidade/atas/${ata.id}`)} />
            ))}
          </div>
        </div>
      )}

      {/* ATAS ANTERIORES */}
      <div className="space-y-2 mt-2 mb-8">
        <h3 className="typography-title text-on-surface text-base flex items-center gap-2">
          <MaterialSymbol name="history" size={20} className="text-primary" />
          Atas anteriores ({pastAtas.length})
        </h3>
        {pastAtas.length > 0 ? (
          <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden shadow-card">
            {pastAtas.map(ata => (
              <AtaListItem key={ata.id} ata={ata} onClick={() => router.push(`/unidade/atas/${ata.id}`)} />
            ))}
          </div>
        ) : (
          <EmptyState 
            icon="history" 
            title="Nenhuma ata encontrada" 
            description={searchQuery ? "Nenhuma ata corresponde aos termos pesquisados." : "Não há registros de atas para o período selecionado."} 
          />
        )}
      </div>

      {/* DIÁLOGO REGISTRAR NOVA ATA */}
      {isAtaLaunchOpen && (
        <AtaLaunchDialog
          isOpen={isAtaLaunchOpen}
          onClose={() => setIsAtaLaunchOpen(false)}
          unitName={unit?.name || 'Reunião Principal'}
          groups={availableGroups}
          onSelect={(groupId) => {
            if (groupId) {
              router.push(`/unidade/atas/nova?groupId=${groupId}`);
            } else {
              router.push('/unidade/atas/nova');
            }
          }}
        />
      )}

      {/* BOTTOM SHEET: PARTICIPAÇÃO NAS REUNIÕES SACRAMENTAIS */}
      <AppBottomSheet
        title="Participação nas Reuniões"
        isOpen={isParticipationSheetOpen}
        onClose={() => setIsParticipationSheetOpen(false)}
      >
        <div className="flex flex-col h-full max-h-[85vh]">
          {/* Cabeçalho do modal */}
          <div className="mb-3 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                {participationAnalytics.uniqueParticipantsCount} membros únicos &middot; {participationAnalytics.totalSpeechesCount} discursos &middot; {participationAnalytics.totalPrayersCount} orações
              </p>
              <button
                type="button"
                onClick={() =>
                  setInfoModalData({
                    title: "Participação nas Reuniões Sacramentais",
                    description:
                      "Acompanha a participação dos membros nas reuniões sacramentais por meio de discursos e orações no período selecionado.\n\n• Oportunidades concedidas: Quantidade de discursos e orações proferidas.\n• Discursantes e Orações: Total de membros distintos que participaram, auxiliando a evitar repetições excessivas.\n• Jovens e Novos Conversos: Registra a inclusão ativa das moças, rapazes e recém-batizados nas oportunidades de falar e orar.\n• Membros sem participação: Lista membros da unidade que ainda não discursaram nem oraram no período, facilitando novos convites da liderança com atalho de contato via WhatsApp.\n\nReferência: Manual Geral: Servir em A Igreja de Jesus Cristo dos Santos dos Últimos Dias, Seções 29.2.1 e 29.2.2.",
                  })
                }
                className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
              >
                <MaterialSymbol name="info" size={15} />
                Orientações
              </button>
            </div>

            {/* SELETOR DE ABAS PRINCIPAIS (SEGMENTED TABS) - RESPONSIVO E SEM QUEBRA DE LINHAS */}
            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-1 -mx-1 px-1 shrink-0">
              <button
                type="button"
                onClick={() => { setParticipationTab('all'); setParticipationSubFilter('all'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  participationTab === 'all'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="groups" size={16} className={participationTab === 'all' ? "text-on-primary" : "text-primary"} />
                <span>Todos</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  participationTab === 'all' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {participationAnalytics.participantsSummary.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setParticipationTab('speakers'); setSpeakerSubFilter('all'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  participationTab === 'speakers'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="record_voice_over" size={16} className={participationTab === 'speakers' ? "text-on-primary" : "text-primary"} />
                <span>Discursos</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  participationTab === 'speakers' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {participationAnalytics.speakersList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setParticipationTab('prayers'); setPrayerSubFilter('all'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  participationTab === 'prayers'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="volunteer_activism" size={16} className={participationTab === 'prayers' ? "text-on-primary" : "text-primary"} />
                <span>Orações</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  participationTab === 'prayers' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {participationAnalytics.prayersList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setParticipationTab('suggested'); setSuggestedOrgFilter('all'); setSuggestedOnlyWithPhone(false); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  participationTab === 'suggested'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="person_add_alt_1" size={16} className={participationTab === 'suggested' ? "text-on-primary" : "text-primary"} />
                <span>Sugeridos para Convite</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  participationTab === 'suggested' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {participationAnalytics.suggestedMembers.length}
                </span>
              </button>
            </div>

            {/* SUBFILTROS CONTEXTUAIS DA ABA ATIVA */}
            {participationTab === 'all' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setParticipationSubFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    participationSubFilter === 'all'
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todos ({participationAnalytics.participantsSummary.length})
                </button>
                <button
                  type="button"
                  onClick={() => setParticipationSubFilter('youth')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    participationSubFilter === 'youth'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Jovens ({participationCounts.youth})
                </button>
                <button
                  type="button"
                  onClick={() => setParticipationSubFilter('converts')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    participationSubFilter === 'converts'
                      ? "bg-success text-on-primary border-success font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Novos Conversos ({participationCounts.converts})
                </button>
                <button
                  type="button"
                  onClick={() => setParticipationSubFilter('multiple')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    participationSubFilter === 'multiple'
                      ? "bg-amber-500 text-white border-amber-600 font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Mais de 1 vez ({participationCounts.multiple})
                </button>
              </div>
            )}

            {participationTab === 'speakers' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSpeakerSubFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    speakerSubFilter === 'all'
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todos ({participationAnalytics.speakersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakerSubFilter('mensagem')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    speakerSubFilter === 'mensagem'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Discursos ({participationCounts.messages})
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakerSubFilter('testemunho')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    speakerSubFilter === 'testemunho'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Testemunhos ({participationCounts.testimonies})
                </button>
              </div>
            )}

            {participationTab === 'prayers' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrayerSubFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    prayerSubFilter === 'all'
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todas ({participationAnalytics.prayersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPrayerSubFilter('Abertura')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    prayerSubFilter === 'Abertura'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Abertura ({participationCounts.openingPrayers})
                </button>
                <button
                  type="button"
                  onClick={() => setPrayerSubFilter('Encerramento')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    prayerSubFilter === 'Encerramento'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Encerramento ({participationCounts.closingPrayers})
                </button>
              </div>
            )}

            {participationTab === 'suggested' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => { setSuggestedOrgFilter('all'); setSuggestedOnlyWithPhone(false); }}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    suggestedOrgFilter === 'all' && !suggestedOnlyWithPhone
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todos ({participationAnalytics.suggestedMembers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSuggestedOnlyWithPhone(!suggestedOnlyWithPhone)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border flex items-center gap-1",
                    suggestedOnlyWithPhone
                      ? "bg-success text-on-primary border-success font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  <span>Com WhatsApp ({participationCounts.suggestedWithPhone})</span>
                </button>
                {suggestedOrganizations.map((org) => (
                  <button
                    key={org}
                    type="button"
                    onClick={() => setSuggestedOrgFilter(suggestedOrgFilter === org ? 'all' : org)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                      suggestedOrgFilter === org
                        ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                        : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                    )}
                  >
                    {org}
                  </button>
                ))}
              </div>
            )}

            {/* Campo de busca rápida */}
            <div className="pt-0.5">
              <Input
                type="text"
                placeholder={
                  participationTab === 'suggested'
                    ? "Buscar por nome ou organização..."
                    : participationTab === 'speakers'
                    ? "Buscar por discursante ou tema..."
                    : "Buscar por nome do membro..."
                }
                value={participationSearch}
                onChange={(e) => setParticipationSearch(e.target.value)}
                iconLeft={<MaterialSymbol name="search" size={18} />}
                iconRight={participationSearch ? (
                  <button
                    type="button"
                    onClick={() => setParticipationSearch('')}
                    className="p-1 rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <MaterialSymbol name="close" size={16} />
                  </button>
                ) : undefined}
                className="w-full bg-surface text-xs"
              />
            </div>
          </div>

          {/* Conteúdo rolável */}
          <div className="flex-1 overflow-y-auto pr-1 pb-6 space-y-3">
            {/* Aba 1: Todos os participantes no período */}
            {participationTab === 'all' && (
              filteredParticipantsSummary.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                  Nenhum participante encontrado com os filtros selecionados.
                </p>
              ) : (
                <div className="divide-y divide-surface-border">
                  {filteredParticipantsSummary.map((item, idx) => (
                    <div
                      key={item.personId || `${item.name}-${idx}`}
                      className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                    >
                      <div
                        className="flex-1 min-w-0 pr-3 cursor-pointer"
                        onClick={() => {
                          if (item.personId) {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-on-surface text-sm truncate">
                            {item.name}
                          </p>
                          {item.isYouth && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 uppercase">
                              Jovem
                            </span>
                          )}
                          {item.isNewConvert && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/30 uppercase">
                              Novo Converso
                            </span>
                          )}
                          {item.organization && !item.isYouth && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
                              {item.organization}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-on-surface-variant">
                          <span>
                            {item.speechesCount} {item.speechesCount === 1 ? 'discurso' : 'discursos'}
                          </span>
                          <span className="opacity-40">&bull;</span>
                          <span>
                            {item.prayersCount} {item.prayersCount === 1 ? 'oração' : 'orações'}
                          </span>
                          {item.lastDate && (
                            <>
                              <span className="opacity-40">&bull;</span>
                              <span>Última vez: {formatAtaDate(item.lastDate, "dd/MM/yyyy")}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.member?.phone && (
                          <ContactActionButton
                            phone={item.member.phone}
                            whatsappText={`Olá ${item.name}! Gostaria de conversar com você sobre a Reunião Sacramental.`}
                          />
                        )}
                        {item.personId && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsParticipationSheetOpen(false);
                              router.push(`/unidade/membros/${item.personId}/historico`);
                            }}
                            className="text-on-surface-variant hover:text-primary p-1"
                            title="Ver histórico do membro"
                          >
                            <MaterialSymbol name="chevron_right" size={20} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Aba 2: Lista de Discursos */}
            {participationTab === 'speakers' && (
              filteredSpeakersList.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                  Nenhum discurso encontrado com os filtros selecionados.
                </p>
              ) : (
                <div className="divide-y divide-surface-border">
                  {filteredSpeakersList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                    >
                      <div
                        className="flex-1 min-w-0 pr-3 cursor-pointer"
                        onClick={() => {
                          if (item.personId) {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-on-surface text-sm truncate">
                            {item.person}
                          </p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                            {item.type === 'testemunho' ? 'Testemunho' : 'Discurso'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-on-surface-variant">
                          <span>Data: {formatAtaDate(item.date, "dd/MM/yyyy")}</span>
                          {item.theme && (
                            <>
                              <span className="opacity-40">&bull;</span>
                              <span className="text-on-surface font-medium truncate">Tema: &quot;{item.theme}&quot;</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.member?.phone && (
                          <ContactActionButton
                            phone={item.member.phone}
                            whatsappText={`Olá ${item.person}! Gostaria de conversar com você sobre a Reunião Sacramental.`}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/atas/${item.ataId}`);
                          }}
                          className="text-primary hover:underline text-xs flex items-center gap-0.5 font-medium ml-1"
                        >
                          Ver ata
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Aba 3: Lista de Orações */}
            {participationTab === 'prayers' && (
              filteredPrayersList.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                  Nenhuma oração encontrada com os filtros selecionados.
                </p>
              ) : (
                <div className="divide-y divide-surface-border">
                  {filteredPrayersList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                    >
                      <div
                        className="flex-1 min-w-0 pr-3 cursor-pointer"
                        onClick={() => {
                          if (item.personId) {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-on-surface text-sm truncate">
                            {item.person}
                          </p>
                          <span className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0",
                            item.slot === 'Abertura'
                              ? "bg-amber-500/10 text-amber-900 border-amber-500/20"
                              : "bg-primary/10 text-primary border-primary/20"
                          )}>
                            {item.slot === 'Abertura' ? 'Oração de Abertura' : 'Oração de Encerramento'}
                          </span>
                        </div>

                        <p className="text-xs text-on-surface-variant mt-1">
                          Data: {formatAtaDate(item.date, "dd/MM/yyyy")}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.member?.phone && (
                          <ContactActionButton
                            phone={item.member.phone}
                            whatsappText={`Olá ${item.person}! Gostaria de conversar com você sobre a Reunião Sacramental.`}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/atas/${item.ataId}`);
                          }}
                          className="text-primary hover:underline text-xs flex items-center gap-0.5 font-medium ml-1"
                        >
                          Ver ata
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Aba 4: Sugeridos para Convite (Sem participação no período) */}
            {participationTab === 'suggested' && (
              <div className="space-y-3">
                <div className="bg-primary/10 border border-primary/20 p-3 rounded-xl flex items-start gap-2.5">
                  <MaterialSymbol name="lightbulb" size={20} className="text-primary shrink-0 mt-0.5" />
                  <p className="text-xs text-on-surface leading-relaxed">
                    Membros da unidade sem discursos ou orações registrados no período selecionado. Excelente oportunidade para estender novos convites e fortalecer a congregação.
                  </p>
                </div>

                {filteredSuggestedMembers.length === 0 ? (
                  <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                    Nenhum membro encontrado com os critérios de busca.
                  </p>
                ) : (
                  <div className="divide-y divide-surface-border">
                    {filteredSuggestedMembers.map((item) => (
                      <div
                        key={item.member.id}
                        className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                      >
                        <div
                          className="flex-1 min-w-0 pr-3 cursor-pointer"
                          onClick={() => {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.member.id}/historico`);
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-on-surface text-sm truncate">
                              {item.member.fullName}
                            </p>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant truncate shrink-0">
                              {item.organization}
                            </span>
                          </div>

                          <p className="text-xs text-on-surface-variant mt-1">
                            {item.hasPhone ? "Disponível para contato WhatsApp" : "Telefone não cadastrado"}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.member.phone && (
                            <ContactActionButton
                              phone={item.member.phone}
                              whatsappText={`Olá ${item.member.fullName}! Gostaria de conversar com você sobre uma oportunidade para a nossa Reunião Sacramental.`}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setIsParticipationSheetOpen(false);
                              router.push(`/unidade/membros/${item.member.id}/historico`);
                            }}
                            className="text-on-surface-variant hover:text-primary p-1"
                            title="Ver histórico do membro"
                          >
                            <MaterialSymbol name="chevron_right" size={20} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </AppBottomSheet>

      {/* BOTTOM SHEET: HINOS NAS REUNIÕES SACRAMENTAIS */}
      <AppBottomSheet
        title="Hinos nas Reuniões"
        isOpen={isHymnsSheetOpen}
        onClose={() => setIsHymnsSheetOpen(false)}
      >
        <div className="flex flex-col h-full max-h-[85vh]">
          {/* Cabeçalho do modal */}
          <div className="mb-3 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                {hymnsAnalytics.uniqueHymnsCount} hinos diferentes em {hymnsAnalytics.totalExecutions} execuções &middot; {hymnsAnalytics.varietyRate}% variedade
              </p>
              <button
                type="button"
                onClick={() =>
                  setInfoModalData({
                    title: "Hinos nas Reuniões Sacramentais",
                    description:
                      "Apresenta os hinos executados na unidade durante o período, histórico detalhado domingo a domingo e catálogo de sugestões para enriquecer e variar as escolhas musicais.\n\n• Taxa de Variedade: Percentual de hinos distintos cantados em relação ao total de execuções.\n• Mais Cantados: Identifica os hinos repetidos para apoiar diretores de música e bispados no equilíbrio das escolhas.\n• Por Reunião: Histórico cronológico completo com hinos de abertura, sacramento, intermediário e encerramento.\n• Sugestões para Variar: Catálogo de hinos oficiais da Igreja que ainda NÃO foram cantados no período, permitindo filtrar e planejar novas opções de louvor.\n\nReferência: Manual Geral: Servir em A Igreja de Jesus Cristo dos Santos dos Últimos Dias, Seção 19.3.1.",
                  })
                }
                className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
              >
                <MaterialSymbol name="info" size={15} />
                Orientações
              </button>
            </div>

            {/* SELETOR DE ABAS PRINCIPAIS (SEGMENTED TABS) - RESPONSIVO E SEM QUEBRA DE LINHAS */}
            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-1 -mx-1 px-1 shrink-0">
              <button
                type="button"
                onClick={() => { setHymnsTab('ranking'); setHymnSlotFilter('all'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  hymnsTab === 'ranking'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="leaderboard" size={16} className={hymnsTab === 'ranking' ? "text-on-primary" : "text-primary"} />
                <span>Mais Cantados</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  hymnsTab === 'ranking' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {hymnsAnalytics.ranking.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setHymnsTab('meetings'); setHymnMeetingFilter('all'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  hymnsTab === 'meetings'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="calendar_month" size={16} className={hymnsTab === 'meetings' ? "text-on-primary" : "text-primary"} />
                <span>Por Reunião</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  hymnsTab === 'meetings' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {hymnsAnalytics.meetingHistory.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setHymnsTab('unsung'); setHymnsCategoryFilter('todos'); }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 border select-none cursor-pointer",
                  hymnsTab === 'unsung'
                    ? "bg-primary text-on-primary border-primary shadow-xs"
                    : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <MaterialSymbol name="auto_awesome" size={16} className={hymnsTab === 'unsung' ? "text-on-primary" : "text-primary"} />
                <span>Sugestões para Variar</span>
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                  hymnsTab === 'unsung' ? "bg-white/20 text-on-primary" : "bg-surface-container-high text-on-surface-variant"
                )}>
                  {hymnsAnalytics.unsungHymnsCount}
                </span>
              </button>
            </div>

            {/* SUBFILTROS CONTEXTUAIS DE HINOS */}
            {hymnsTab === 'ranking' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setHymnSlotFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnSlotFilter === 'all'
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todos ({hymnsAnalytics.ranking.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnSlotFilter('Sacramento')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnSlotFilter === 'Sacramento'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Sacramento ({hymnCounts.sacrament})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnSlotFilter('Abertura')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnSlotFilter === 'Abertura'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Abertura ({hymnCounts.opening})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnSlotFilter('Intermediário')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnSlotFilter === 'Intermediário'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Intermediário ({hymnCounts.intermediate})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnSlotFilter('Encerramento')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnSlotFilter === 'Encerramento'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Encerramento ({hymnCounts.closing})
                </button>
                {hymnCounts.repeated > 0 && (
                  <button
                    type="button"
                    onClick={() => setHymnSlotFilter(hymnSlotFilter === 'repeated' ? 'all' : 'repeated')}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                      hymnSlotFilter === 'repeated'
                        ? "bg-amber-500 text-white border-amber-600 font-semibold shadow-xs"
                        : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                    )}
                  >
                    Repetidos &gt;1x ({hymnCounts.repeated})
                  </button>
                )}
              </div>
            )}

            {hymnsTab === 'meetings' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setHymnMeetingFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnMeetingFilter === 'all'
                      ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Todas ({hymnsAnalytics.meetingHistory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnMeetingFilter('normal')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnMeetingFilter === 'normal'
                      ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Reuniões Normais ({hymnCounts.normalMeetings})
                </button>
                <button
                  type="button"
                  onClick={() => setHymnMeetingFilter('fast')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                    hymnMeetingFilter === 'fast'
                      ? "bg-amber-500 text-white border-amber-600 font-semibold shadow-xs"
                      : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                  )}
                >
                  Jejum e Testemunho ({hymnCounts.fastMeetings})
                </button>
              </div>
            )}

            {/* Categorias para Sugestões para Variar */}
            {hymnsTab === 'unsung' && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1 shrink-0">
                {unsungCategories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHymnsCategoryFilter(cat)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border",
                      hymnsCategoryFilter === cat
                        ? "bg-primary text-on-primary border-primary font-semibold shadow-xs"
                        : "bg-surface text-on-surface-variant border-surface-border hover:bg-surface-container-low"
                    )}
                  >
                    {cat === 'todos' ? 'Todas as Categorias' : cat}
                  </button>
                ))}
              </div>
            )}

            {/* Campo de busca interativa */}
            <div className="pt-0.5">
              <Input
                type="text"
                placeholder={
                  hymnsTab === 'unsung'
                    ? "Buscar no hinário por número ou título do hino..."
                    : hymnsTab === 'meetings'
                    ? "Buscar ata por data ou título de hino..."
                    : "Buscar por número ou título do hino..."
                }
                value={hymnsSearch}
                onChange={(e) => setHymnsSearch(e.target.value)}
                iconLeft={<MaterialSymbol name="search" size={18} />}
                iconRight={hymnsSearch ? (
                  <button
                    type="button"
                    onClick={() => setHymnsSearch('')}
                    className="p-1 rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <MaterialSymbol name="close" size={16} />
                  </button>
                ) : undefined}
                className="w-full bg-surface text-xs"
              />
            </div>
          </div>

          {/* Conteúdo rolável */}
          <div className="flex-1 overflow-y-auto pr-1 pb-6 space-y-3">
            {/* Aba 1: Ranking dos Mais Cantados */}
            {hymnsTab === 'ranking' && (
              filteredHymnsRanking.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                  Nenhum hino encontrado com os filtros selecionados.
                </p>
              ) : (
                <div className="divide-y divide-surface-border">
                  {filteredHymnsRanking.map((item) => (
                    <div
                      key={item.key}
                      className="py-3 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.hymnNumber ? (
                            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-xs shrink-0">
                              {item.hymnNumber}
                            </span>
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0">
                              <MaterialSymbol name="music_note" size={18} className="text-primary" />
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface text-sm truncate">
                              {item.hymnTitle}
                            </p>
                            {item.category && (
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {item.category}
                              </p>
                            )}
                          </div>
                        </div>

                        <span className={cn(
                          "text-xs font-bold px-2.5 py-1 rounded-full border shrink-0",
                          item.count > 1
                            ? "bg-amber-500/10 text-amber-900 border-amber-500/20"
                            : "bg-surface-container-high text-on-surface-variant border-surface-border"
                        )}>
                          {item.count} {item.count === 1 ? 'execução' : 'execuções'}
                        </span>
                      </div>

                      {/* Momentos em que foi cantado */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-11">
                        {item.executions.map((exec, eIdx) => (
                          <span
                            key={eIdx}
                            className="text-[10px] font-medium bg-surface-container px-2 py-0.5 rounded-md text-on-surface-variant"
                          >
                            {formatAtaDate(exec.date, "dd/MM")} &bull; {exec.slot}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Aba 2: Histórico por Reunião */}
            {hymnsTab === 'meetings' && (
              filteredMeetingHistory.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                  Nenhuma ata encontrada com os filtros selecionados.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredMeetingHistory.map((meeting) => (
                    <div
                      key={meeting.ataId}
                      className="bg-surface border border-surface-container rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between border-b border-surface-container pb-2">
                        <div className="flex items-center gap-2">
                          <MaterialSymbol name="event" size={16} className="text-primary" />
                          <span className="font-bold text-sm text-on-surface">
                            {formatAtaDate(meeting.date, "EEEE, dd 'de' MMMM",)}
                          </span>
                          {meeting.isFastAndTestimony && (
                            <span className="text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-900 border border-amber-500/20 px-2 py-0.5 rounded-full">
                              Jejum
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsHymnsSheetOpen(false);
                            router.push(`/unidade/atas/${meeting.ataId}`);
                          }}
                          className="text-primary hover:underline text-xs font-medium flex items-center gap-0.5"
                        >
                          Ver ata
                          <MaterialSymbol name="chevron_right" size={16} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {/* Abertura */}
                        <div className="bg-surface-container-low p-2 rounded-lg flex items-center gap-2">
                          <span className="text-[10px] font-bold text-on-surface-variant w-16 shrink-0 uppercase">Abertura:</span>
                          <span className="font-semibold text-on-surface truncate">
                            {meeting.opening ? (meeting.opening.hymnNumber ? `Nº ${meeting.opening.hymnNumber} - ${meeting.opening.hymnTitle}` : meeting.opening.hymnTitle) : 'Não informado'}
                          </span>
                        </div>

                        {/* Sacramento */}
                        <div className="bg-surface-container-low p-2 rounded-lg flex items-center gap-2">
                          <span className="text-[10px] font-bold text-on-surface-variant w-16 shrink-0 uppercase">Sacramento:</span>
                          <span className="font-semibold text-on-surface truncate">
                            {meeting.sacrament ? (meeting.sacrament.hymnNumber ? `Nº ${meeting.sacrament.hymnNumber} - ${meeting.sacrament.hymnTitle}` : meeting.sacrament.hymnTitle) : 'Não informado'}
                          </span>
                        </div>

                        {/* Intermediário */}
                        <div className="bg-surface-container-low p-2 rounded-lg flex items-center gap-2">
                          <span className="text-[10px] font-bold text-on-surface-variant w-16 shrink-0 uppercase">Especial:</span>
                          <span className="font-semibold text-on-surface truncate">
                            {meeting.intermediate ? (meeting.intermediate.hymnNumber ? `Nº ${meeting.intermediate.hymnNumber} - ${meeting.intermediate.hymnTitle}` : meeting.intermediate.hymnTitle) : 'Não houve'}
                          </span>
                        </div>

                        {/* Encerramento */}
                        <div className="bg-surface-container-low p-2 rounded-lg flex items-center gap-2">
                          <span className="text-[10px] font-bold text-on-surface-variant w-16 shrink-0 uppercase">Encerram.:</span>
                          <span className="font-semibold text-on-surface truncate">
                            {meeting.closing ? (meeting.closing.hymnNumber ? `Nº ${meeting.closing.hymnNumber} - ${meeting.closing.hymnTitle}` : meeting.closing.hymnTitle) : 'Não informado'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Aba 3: Sugestões para Variar (Hinos Oficiais Não Cantados) */}
            {hymnsTab === 'unsung' && (
              <div className="space-y-3">
                <div className="bg-success/10 border border-success/20 p-3 rounded-xl flex items-start gap-2.5">
                  <MaterialSymbol name="auto_awesome" size={20} className="text-success shrink-0 mt-0.5" />
                  <p className="text-xs text-on-surface leading-relaxed">
                    Hinos do hinário oficial da Igreja que ainda NÃO foram executados no período selecionado. Escolha entre essas opções para diversificar a experiência musical da congregação.
                  </p>
                </div>

                {filteredUnsungHymns.length === 0 ? (
                  <p className="text-sm text-on-surface-variant text-center py-8 bg-surface rounded-xl border border-surface-container">
                    Nenhum hino encontrado com os termos pesquisados.
                  </p>
                ) : (
                  <div className="divide-y divide-surface-border">
                    {filteredUnsungHymns.map((hymn) => (
                      <div
                        key={hymn.id}
                        className="flex items-center justify-between py-2.5 px-2 rounded-xl hover:bg-surface-container-low transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-surface-container-high text-on-surface font-bold text-xs flex items-center justify-center shrink-0 border border-surface-border">
                            {hymn.number}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface text-sm truncate">
                              {hymn.title}
                            </p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {hymn.category}
                            </p>
                          </div>
                        </div>

                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20 shrink-0">
                          Disponível
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </AppBottomSheet>

      {/* MODAL INFORMATIVO (PADRÃO DO SISTEMA) */}
      <AppBottomSheet
        title={infoModalData?.title || "Informações"}
        isOpen={!!infoModalData}
        onClose={() => setInfoModalData(null)}
        actions={
          <PrimaryButton onClick={() => setInfoModalData(null)}>
            Entendi
          </PrimaryButton>
        }
      >
        <p className="text-on-surface-variant whitespace-pre-wrap leading-relaxed text-sm">
          {infoModalData?.description}
        </p>

        {infoModalData?.link && (
          <a
            href={infoModalData.link}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 text-primary font-medium hover:underline text-sm"
          >
            <MaterialSymbol name="open_in_new" className="text-[18px]" />
            {infoModalData.linkLabel || "Acessar link"}
          </a>
        )}
      </AppBottomSheet>
    </div>
  );
}

function AtaListItem({ 
  ata, 
  onClick,
  isGrouped = true
}: { 
  ata: SacramentalMeetingRecord; 
  onClick: () => void;
  isGrouped?: boolean;
}) {
  return (
    <div 
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
      className={cn(
        "flex items-center justify-between gap-3 p-3.5 sm:p-4 bg-surface transition-colors cursor-pointer hover:bg-surface-container-low/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary select-none",
        !isGrouped && "rounded-2xl border border-outline-variant/30 shadow-card"
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-primary-container/20 text-primary flex items-center justify-center shrink-0 border border-primary/20">
          <MaterialSymbol name="menu_book" size={20} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="text-sm font-bold text-on-surface">
              {formatAtaDate(ata.date)}
            </span>
            {ata.groupName && (
              <span className="text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full">
                {ata.groupName}
              </span>
            )}
            {ata.isFastAndTestimony && (
              <span className="text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-900 border border-amber-500/20 px-2 py-0.5 rounded-full">
                Jejum e Testemunho
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
            {ata.presidedBy && (
              <span className="truncate">Presidida: {ata.presidedBy}</span>
            )}
            {ata.conductedBy && (
              <span className="truncate">Dirigida: {ata.conductedBy}</span>
            )}
            <span>
              {ata.isFastAndTestimony ? 'Testemunhos' : `${ata.messages?.length || 0} discursos`}
            </span>
          </div>
        </div>
      </div>
      <div className="shrink-0 text-on-surface-variant flex items-center">
        <MaterialSymbol name="chevron_right" size={20} />
      </div>
    </div>
  );
}

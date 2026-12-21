"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useListScrollRestoration } from '@/lib/hooks/useListScrollRestoration';
import { SacramentalMinutesService, formatAtaDate } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord, Member } from '@/lib/types';
import {
  Card,
  PrimaryButton, 
  StatusChip, 
  FilterChip,
  MaterialSymbol, 
  SecondaryButton, 
  EmptyState, 
  Input, 
  WardIcon,
  IconButton,
  AppBottomSheet,
  ContactActionButton,
  SkeletonPage,
} from '@/components/design-system';
import { format, isSunday, startOfDay, nextSunday, parseISO, isAfter, isBefore, getYear, getMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { matchesNormalizedSearch } from '@/lib/utils/member-search';
import dynamic from 'next/dynamic';

const AtaLaunchDialog = dynamic(
  () => import('@/components/unit/AtaLaunchDialog').then(m => m.AtaLaunchDialog),
  { ssr: false }
);
const ExportSacramentalReportsSheet = dynamic(
  () =>
    import('@/components/unit/ExportSacramentalReportsSheet').then(
      (m) => m.ExportSacramentalReportsSheet
    ),
  { ssr: false }
);
import { OFFICIAL_HYMNS } from '@/lib/data/hymns';
import {
  calculateParticipationAnalytics,
  calculateHymnsAnalytics,
} from '@/lib/analytics/sacramental-indicators';
import {
  getUnitConferenceForDate,
  getUnitConferenceLabel,
} from '@/lib/services/unit-conferences';

export default function AtasPage() {
  const { user } = useAuth();
  const router = useRouter();
  
  const [atas, setAtas] = useState<SacramentalMeetingRecord[]>([]);
  const [unitProfile, setUnitProfile] = useState<any>(null);
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isAtaLaunchOpen, setIsAtaLaunchOpen] = useState(false);
  const [isExportSheetOpen, setIsExportSheetOpen] = useState(false);
  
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
      const members = db.getMembers(user.unitId);
      SacramentalMinutesService.ensureDemoMinutesForUnit(user.unitId, members);
      setAtas(SacramentalMinutesService.getAll(user.unitId));
      setUnitProfile(db.getUnitProfile(user.unitId));
      setAllMembers(members);
      setIsDataLoaded(true);
    }
  }, [user]);

  useListScrollRestoration('unidade-atas', Boolean(user?.unitId) && isDataLoaded);

  const userUnitId = user?.unitId;

  const availableGroups = useMemo(() => {
    if (!userUnitId) return [];
    const groupsWithAtas = new Set(atas.map((a) => a.groupId).filter(Boolean));
    return db
      .getGroupsForUnit(userUnitId, true)
      .filter((g) => g.status === 'active' || groupsWithAtas.has(g.id));
  }, [userUnitId, atas]);

  const unit = useMemo(() => {
    if (!user?.unitId) return null;
    return db.getUnit(user.unitId);
  }, [user]);

  const selectedGroup = useMemo(() => {
    if (!selectedGroupId) return null;
    return db.getGroup(selectedGroupId);
  }, [selectedGroupId]);

  const reportUnitName = selectedGroup
    ? selectedGroup.name
    : unit?.name || unitProfile?.name || 'Unidade';

  const periodLabel = useMemo(() => {
    if (filterMonth === -1) return `Todos os meses de ${filterYear}`;
    const monthName = format(new Date(filterYear, filterMonth, 1), 'MMMM', { locale: ptBR });
    const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);
    return `${capitalizedMonth} de ${filterYear}`;
  }, [filterYear, filterMonth]);

  const periodSlug =
    filterMonth === -1
      ? String(filterYear)
      : `${filterYear}-${String(filterMonth + 1).padStart(2, '0')}`;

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

  const nextSundayUnitConference = useMemo(() => {
    if (!userUnitId || selectedGroupId !== null || !nextSundayStr) return null;
    return getUnitConferenceForDate(userUnitId, nextSundayStr);
  }, [userUnitId, selectedGroupId, nextSundayStr]);
  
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
        const matchesDate = matchesNormalizedSearch(formatAtaDate(a.date), searchQuery);
        const matchesPresided = Boolean(a.presidedBy && matchesNormalizedSearch(a.presidedBy, searchQuery));
        const matchesConducted = Boolean(a.conductedBy && matchesNormalizedSearch(a.conductedBy, searchQuery));
        const matchesMessages = Boolean(
          a.messages?.some(
            m =>
              (m.person && matchesNormalizedSearch(m.person, searchQuery)) ||
              (m.theme && matchesNormalizedSearch(m.theme, searchQuery))
          )
        );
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
      list = list.filter(p =>
        matchesNormalizedSearch(p.name, participationSearch) ||
        Boolean(p.organization && matchesNormalizedSearch(p.organization, participationSearch))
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
      list = list.filter(s =>
        matchesNormalizedSearch(s.person, participationSearch) ||
        Boolean(s.theme && matchesNormalizedSearch(s.theme, participationSearch))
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
      list = list.filter(p =>
        matchesNormalizedSearch(p.person, participationSearch) ||
        matchesNormalizedSearch(p.slot, participationSearch)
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
      list = list.filter(s =>
        matchesNormalizedSearch(s.member.fullName, participationSearch) ||
        matchesNormalizedSearch(s.organization, participationSearch)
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
        matchesNormalizedSearch(h.title, hymnsSearch) ||
        Boolean(h.category && matchesNormalizedSearch(h.category, hymnsSearch))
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
        matchesNormalizedSearch(h.hymnTitle, hymnsSearch) ||
        Boolean(h.category && matchesNormalizedSearch(h.category, hymnsSearch))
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
        const matchesDate = matchesNormalizedSearch(formatAtaDate(m.date), hymnsSearch);
        const matchesOpening = Boolean(m.opening && (matchesNormalizedSearch(m.opening.hymnTitle, hymnsSearch) || String(m.opening.hymnNumber || '').includes(q)));
        const matchesSacrament = Boolean(m.sacrament && (matchesNormalizedSearch(m.sacrament.hymnTitle, hymnsSearch) || String(m.sacrament.hymnNumber || '').includes(q)));
        const matchesInter = Boolean(m.intermediate && (matchesNormalizedSearch(m.intermediate.hymnTitle, hymnsSearch) || String(m.intermediate.hymnNumber || '').includes(q)));
        const matchesClosing = Boolean(m.closing && (matchesNormalizedSearch(m.closing.hymnTitle, hymnsSearch) || String(m.closing.hymnNumber || '').includes(q)));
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
  if (!isDataLoaded) return <SkeletonPage />;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full min-w-0">
      {/* Top Header App-First */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Atas da Reunião Sacramental
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Planeje, registre e consulte as atas sacramentais da sua unidade.
          </p>
        </div>
        <div className="shrink-0 w-full sm:w-auto">
          <PrimaryButton
            iconLeft="add"
            onClick={handleOpenLaunchModal}
            className="w-full sm:w-auto justify-center"
          >
            Registrar nova ata
          </PrimaryButton>
        </div>
      </div>

      {/* SELEÇÃO DE UNIDADE/GRUPO (QUANDO HOUVER GRUPOS) */}
      {availableGroups.length > 0 && (
        <div
          className="flex items-center gap-2 pt-0.5 w-full overflow-x-auto no-scrollbar"
          id="meeting-ata-unit-selector"
          role="group"
          aria-label="Filtrar atas por reunião"
        >
          <button
            type="button"
            id="btn-ata-main-meeting"
            aria-pressed={selectedGroupId === null}
            onClick={() => setSelectedGroupId(null)}
            className={cn(
              "min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 select-none shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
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
                aria-pressed={isSelected}
                onClick={() => setSelectedGroupId(group.id)}
                className={cn(
                  "min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 select-none shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="typography-title text-on-surface text-base flex items-center gap-2">
            <MaterialSymbol name="event" size={20} className="text-primary" />
            Próxima Reunião Sacramental
          </h3>
          {nextSundayUnitConference && (
            <StatusChip
              size="sm"
              variant="info"
              icon="event_available"
              label={getUnitConferenceLabel(unit?.name)}
            />
          )}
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
                    <StatusChip label="Ata Pendente" variant="warning" />
                  )}
                  {nextSundayAta?.isFastAndTestimony && (
                    <StatusChip label="Jejum e Testemunho" variant="info" icon="auto_awesome" />
                  )}
                </div>
                <p className="text-xs text-on-surface-variant">
                  {nextSundayAta 
                    ? `Horário: ${nextSundayAta.time || selectedGroup?.time || unitProfile?.sacramentMeeting?.time || '09:00'}`
                    : 'A ata para este domingo ainda não foi iniciada. Planeje os oradores e hinos.'}
                </p>
              </div>

              {nextSundayAta && (
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0 w-full sm:w-auto">
                  <SecondaryButton onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}/editar`)} iconLeft="edit" className="w-full sm:w-auto justify-center text-xs">
                    Editar
                  </SecondaryButton>
                  <PrimaryButton onClick={() => router.push(`/unidade/atas/${nextSundayAta.id}`)} iconLeft="visibility" className="w-full sm:w-auto justify-center text-xs">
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
                  <span className="text-[11px] font-semibold text-on-surface-variant block">Presidida por</span>
                  <span className="font-semibold text-on-surface truncate block">{nextSundayAta.presidedBy || 'A definir'}</span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[11px] font-semibold text-on-surface-variant block">Dirigida por</span>
                  <span className="font-semibold text-on-surface truncate block">{nextSundayAta.conductedBy || 'A definir'}</span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[11px] font-semibold text-on-surface-variant block">Hino de abertura</span>
                  <span className="font-semibold text-on-surface truncate block">
                    {nextSundayAta.openingHymn ? (nextSundayAta.openingHymnNumber ? `Nº ${nextSundayAta.openingHymnNumber}` : nextSundayAta.openingHymn) : 'A definir'}
                  </span>
                </div>
                <div className="bg-surface-container-low p-2.5 rounded-xl">
                  <span className="text-[11px] font-semibold text-on-surface-variant block">Mensagens</span>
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
      <search aria-label="Filtrar atas sacramentais" className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mt-1">
        <div className="relative flex-1 min-w-0">
          <Input
            type="search"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Pesquisar por discursante, data ou dirigente..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            iconRight={searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Limpar busca"
              >
                <MaterialSymbol name="close" size={18} />
              </button>
            ) : undefined}
            className="w-full bg-surface"
          />
        </div>

        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <select
            className="h-[44px] min-h-[44px] bg-surface border border-outline-variant/60 rounded-xl px-2.5 sm:px-3 text-base sm:text-sm font-semibold text-on-surface outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer hover:bg-surface-container-low transition-colors shadow-2xs"
            value={filterYear}
            onChange={(e) => setFilterYear(Number(e.target.value))}
            aria-label="Filtrar por ano"
          >
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            className="h-[44px] min-h-[44px] bg-surface border border-outline-variant/60 rounded-xl px-2.5 sm:px-3 text-base sm:text-sm font-semibold text-on-surface outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer hover:bg-surface-container-low transition-colors shadow-2xs min-w-0 w-full sm:w-auto"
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

          <button
            type="button"
            id="btn-export-atas-pdf"
            onClick={() => setIsExportSheetOpen(true)}
            aria-label="Imprimir relação de participação e hinos em PDF"
            className="h-[44px] min-h-[44px] px-3 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface border border-outline-variant/60 text-on-surface hover:border-primary/50 hover:bg-primary/5 hover:text-primary active:scale-[0.98] font-semibold text-sm shadow-2xs transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <MaterialSymbol name="picture_as_pdf" size={18} className="text-error shrink-0" />
            <span>PDF</span>
          </button>
        </div>
      </search>

      {/* CARDS INDICADORES DAS REUNIÕES SACRAMENTAIS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
        {/* Card 1: Participação nas Reuniões (Discursos e Orações) */}
        <div
          id="sacramental-participation-card"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setParticipationTab('all');
              setParticipationSubFilter('all');
              setParticipationSearch('');
              setIsParticipationSheetOpen(true);
            }
          }}
          className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
                <span className="text-xl font-bold text-on-surface tracking-tight tabular-nums">
                  {participationAnalytics.uniqueParticipantsCount}
                </span>
                <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  {participationAnalytics.uniqueParticipantsCount === 1 ? "membro participou" : "membros participaram"}
                </span>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-on-surface tabular-nums">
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2.5 border-t border-outline-variant/20 mt-3">
              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Discursantes
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {participationAnalytics.uniqueSpeakersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.uniqueSpeakersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5 tabular-nums">
                  {participationAnalytics.totalSpeechesCount} {participationAnalytics.totalSpeechesCount === 1 ? "discurso" : "discursos"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Orações
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {participationAnalytics.uniquePrayersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.uniquePrayersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5 tabular-nums">
                  {participationAnalytics.totalPrayersCount} {participationAnalytics.totalPrayersCount === 1 ? "oração" : "orações"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Jovens e novos
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {participationAnalytics.youthAndConvertsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.youthAndConvertsCount === 1 ? "incluído" : "incluídos"}
                  </span>
                </span>
                <span className="text-xs text-success-deep block mt-0.5 font-medium">
                  {participationAnalytics.youthAndConvertsCount > 0 ? "Participando" : "Aguardando"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Sem convite
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {participationAnalytics.suggestedMembersCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {participationAnalytics.suggestedMembersCount === 1 ? "membro" : "membros"}
                  </span>
                </span>
                <span className="text-xs text-primary block mt-0.5 font-semibold">
                  Ver sugestões
                </span>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-primary">
              <span>Explorar participação e convites</span>
              <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>

        {/* Card 2: Hinos nas Reuniões Sacramentais */}
        <div
          id="sacramental-hymns-card"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setHymnsTab('ranking');
              setHymnSlotFilter('all');
              setHymnsSearch('');
              setHymnsCategoryFilter('todos');
              setIsHymnsSheetOpen(true);
            }
          }}
          className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
                <span className="text-xl font-bold text-on-surface tracking-tight tabular-nums">
                  {hymnsAnalytics.varietyRate}%
                </span>
                <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  de variedade musical no período
                </span>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-on-surface tabular-nums">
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2.5 border-t border-outline-variant/20 mt-3">
              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Total cantados
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {hymnsAnalytics.totalExecutions}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {hymnsAnalytics.totalExecutions === 1 ? "hino" : "hinos"}
                  </span>
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5 tabular-nums">
                  {hymnsAnalytics.sacramentExecutionsCount} do sacramento
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Hinos únicos
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {hymnsAnalytics.uniqueHymnsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    {hymnsAnalytics.uniqueHymnsCount === 1 ? "título" : "títulos"}
                  </span>
                </span>
                <span className="text-xs text-success-deep block mt-0.5 font-medium tabular-nums">
                  {hymnsAnalytics.totalExecutions > hymnsAnalytics.uniqueHymnsCount
                    ? `${hymnsAnalytics.totalExecutions - hymnsAnalytics.uniqueHymnsCount} repetições`
                    : "Sem repetições"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Mais cantado
                </span>
                <span className="text-base font-bold text-on-surface truncate block tabular-nums" title={hymnsAnalytics.topHymn ? `${hymnsAnalytics.topHymn.hymnTitle} (${hymnsAnalytics.topHymn.count}x)` : "Nenhum"}>
                  {hymnsAnalytics.topHymn
                    ? hymnsAnalytics.topHymn.hymnNumber
                      ? `Nº ${hymnsAnalytics.topHymn.hymnNumber} (${hymnsAnalytics.topHymn.count}x)`
                      : `${hymnsAnalytics.topHymn.count}x cantado`
                    : "Nenhum"}
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5 truncate">
                  {hymnsAnalytics.topHymn ? hymnsAnalytics.topHymn.hymnTitle : "Sem repetições"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block">
                  Para variar
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {hymnsAnalytics.unsungHymnsCount}
                  <span className="text-xs font-normal text-on-surface-variant ml-1">
                    opções
                  </span>
                </span>
                <span className="text-xs text-primary block mt-0.5 font-semibold">
                  Ver sugestões
                </span>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-primary">
              <span>Explorar hinos e sugestões</span>
              <MaterialSymbol name="chevron_right" size={18} className="group-hover:translate-x-1 transition-transform" />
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
        subtitle={`${participationAnalytics.uniqueParticipantsCount} membros únicos · ${participationAnalytics.totalSpeechesCount} discursos · ${participationAnalytics.totalPrayersCount} orações`}
        isOpen={isParticipationSheetOpen}
        onClose={() => setIsParticipationSheetOpen(false)}
      >
        <div className="space-y-3 pb-2">
          {/* SELETOR DE ABAS PRINCIPAIS */}
          <div
            role="tablist"
            aria-label="Visualizações de participação nas reuniões"
            className="flex items-center gap-2 overflow-x-auto hide-scrollbar snap-x snap-proximity py-1 -mx-1 px-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={participationTab === 'all'}
              onClick={(e) => {
                setParticipationTab('all');
                setParticipationSubFilter('all');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                participationTab === 'all'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="groups" size={16} className={participationTab === 'all' ? "text-on-primary" : "text-primary"} />
              <span>Todos</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                participationTab === 'all' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {participationAnalytics.participantsSummary.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={participationTab === 'speakers'}
              onClick={(e) => {
                setParticipationTab('speakers');
                setSpeakerSubFilter('all');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                participationTab === 'speakers'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="record_voice_over" size={16} className={participationTab === 'speakers' ? "text-on-primary" : "text-primary"} />
              <span>Discursos</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                participationTab === 'speakers' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {participationAnalytics.speakersList.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={participationTab === 'prayers'}
              onClick={(e) => {
                setParticipationTab('prayers');
                setPrayerSubFilter('all');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                participationTab === 'prayers'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="volunteer_activism" size={16} className={participationTab === 'prayers' ? "text-on-primary" : "text-primary"} />
              <span>Orações</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                participationTab === 'prayers' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {participationAnalytics.prayersList.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={participationTab === 'suggested'}
              onClick={(e) => {
                setParticipationTab('suggested');
                setSuggestedOrgFilter('all');
                setSuggestedOnlyWithPhone(false);
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                participationTab === 'suggested'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="person_add" size={16} className={participationTab === 'suggested' ? "text-on-primary" : "text-primary"} />
              <span>Para convidar</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                participationTab === 'suggested' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {participationAnalytics.suggestedMembers.length}
              </span>
            </button>
          </div>

          {/* SUBFILTROS CONTEXTUAIS DA ABA ATIVA */}
          {participationTab === 'all' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todos (${participationAnalytics.participantsSummary.length})`}
                isSelected={participationSubFilter === 'all'}
                onClick={() => setParticipationSubFilter('all')}
              />
              <FilterChip
                label={`Jovens (${participationCounts.youth})`}
                isSelected={participationSubFilter === 'youth'}
                onClick={() => setParticipationSubFilter('youth')}
              />
              <FilterChip
                label={`Novos Conversos (${participationCounts.converts})`}
                isSelected={participationSubFilter === 'converts'}
                onClick={() => setParticipationSubFilter('converts')}
              />
              <FilterChip
                label={`Mais de 1 vez (${participationCounts.multiple})`}
                isSelected={participationSubFilter === 'multiple'}
                onClick={() => setParticipationSubFilter('multiple')}
              />
            </div>
          )}

          {participationTab === 'speakers' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todos (${participationAnalytics.speakersList.length})`}
                isSelected={speakerSubFilter === 'all'}
                onClick={() => setSpeakerSubFilter('all')}
              />
              <FilterChip
                label={`Discursos (${participationCounts.messages})`}
                isSelected={speakerSubFilter === 'mensagem'}
                onClick={() => setSpeakerSubFilter('mensagem')}
              />
              <FilterChip
                label={`Testemunhos (${participationCounts.testimonies})`}
                isSelected={speakerSubFilter === 'testemunho'}
                onClick={() => setSpeakerSubFilter('testemunho')}
              />
            </div>
          )}

          {participationTab === 'prayers' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todas (${participationAnalytics.prayersList.length})`}
                isSelected={prayerSubFilter === 'all'}
                onClick={() => setPrayerSubFilter('all')}
              />
              <FilterChip
                label={`Abertura (${participationCounts.openingPrayers})`}
                isSelected={prayerSubFilter === 'Abertura'}
                onClick={() => setPrayerSubFilter('Abertura')}
              />
              <FilterChip
                label={`Encerramento (${participationCounts.closingPrayers})`}
                isSelected={prayerSubFilter === 'Encerramento'}
                onClick={() => setPrayerSubFilter('Encerramento')}
              />
            </div>
          )}

          {participationTab === 'suggested' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todos (${participationAnalytics.suggestedMembers.length})`}
                isSelected={suggestedOrgFilter === 'all' && !suggestedOnlyWithPhone}
                onClick={() => { setSuggestedOrgFilter('all'); setSuggestedOnlyWithPhone(false); }}
              />
              <FilterChip
                label={`Com WhatsApp (${participationCounts.suggestedWithPhone})`}
                isSelected={suggestedOnlyWithPhone}
                onClick={() => setSuggestedOnlyWithPhone(!suggestedOnlyWithPhone)}
              />
              {suggestedOrganizations.map((org) => (
                <FilterChip
                  key={org}
                  label={org}
                  isSelected={suggestedOrgFilter === org}
                  onClick={() => setSuggestedOrgFilter(suggestedOrgFilter === org ? 'all' : org)}
                />
              ))}
            </div>
          )}

          {/* Campo de busca rápida */}
          <search aria-label="Buscar em participação">
            <Input
              type="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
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
                  aria-label="Limpar busca"
                  className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MaterialSymbol name="close" size={16} />
                </button>
              ) : undefined}
              className="w-full bg-surface"
            />
          </search>

          {/* Painel da aba ativa */}
          <div role="tabpanel" className="pt-1">
            {/* Aba 1: Todos os participantes no período */}
            {participationTab === 'all' && (
              filteredParticipantsSummary.length === 0 ? (
                <EmptyState
                  icon="groups"
                  title="Nenhum participante encontrado"
                  description="Nenhum participante corresponde aos filtros selecionados."
                  action={
                    (participationSearch || participationSubFilter !== 'all') ? (
                      <SecondaryButton onClick={() => { setParticipationSearch(''); setParticipationSubFilter('all'); }}>
                        Limpar filtros
                      </SecondaryButton>
                    ) : undefined
                  }
                />
              ) : (
                <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                  {filteredParticipantsSummary.map((item, idx) => (
                    <div
                      key={item.personId || `${item.name}-${idx}`}
                      className="flex items-center justify-between py-3 px-3.5 hover:bg-surface-container-low/70 transition-colors gap-2"
                    >
                      <div
                        role={item.personId ? "button" : undefined}
                        tabIndex={item.personId ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (item.personId && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                        className={cn(
                          "flex-1 min-w-0 pr-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          item.personId && "cursor-pointer"
                        )}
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
                            <StatusChip size="sm" variant="primary" label="Jovem" />
                          )}
                          {item.isNewConvert && (
                            <StatusChip size="sm" variant="success" label="Novo Converso" />
                          )}
                          {item.organization && !item.isYouth && (
                            <StatusChip size="sm" variant="neutral" label={item.organization} />
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-on-surface-variant tabular-nums">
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

                      <div className="flex items-center gap-1 shrink-0">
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
                            aria-label={`Ver histórico de ${item.name}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                <EmptyState
                  icon="record_voice_over"
                  title="Nenhum discurso encontrado"
                  description="Nenhum discurso ou testemunho corresponde aos filtros selecionados."
                  action={
                    (participationSearch || speakerSubFilter !== 'all') ? (
                      <SecondaryButton onClick={() => { setParticipationSearch(''); setSpeakerSubFilter('all'); }}>
                        Limpar filtros
                      </SecondaryButton>
                    ) : undefined
                  }
                />
              ) : (
                <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                  {filteredSpeakersList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3 px-3.5 hover:bg-surface-container-low/70 transition-colors gap-2"
                    >
                      <div
                        role={item.personId ? "button" : undefined}
                        tabIndex={item.personId ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (item.personId && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                        className={cn(
                          "flex-1 min-w-0 pr-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          item.personId && "cursor-pointer"
                        )}
                        onClick={() => {
                          if (item.personId) {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-on-surface text-sm truncate">
                            {item.person}
                          </p>
                          <StatusChip
                            size="sm"
                            variant={item.type === 'testemunho' ? 'info' : 'primary'}
                            label={item.type === 'testemunho' ? 'Testemunho' : 'Discurso'}
                          />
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

                      <div className="flex items-center gap-1.5 shrink-0">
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
                          className="min-h-[40px] px-3 rounded-xl bg-primary-container/50 text-on-primary-container hover:bg-primary-container font-semibold text-xs inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                <EmptyState
                  icon="volunteer_activism"
                  title="Nenhuma oração encontrada"
                  description="Nenhuma oração corresponde aos filtros selecionados."
                  action={
                    (participationSearch || prayerSubFilter !== 'all') ? (
                      <SecondaryButton onClick={() => { setParticipationSearch(''); setPrayerSubFilter('all'); }}>
                        Limpar filtros
                      </SecondaryButton>
                    ) : undefined
                  }
                />
              ) : (
                <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                  {filteredPrayersList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3 px-3.5 hover:bg-surface-container-low/70 transition-colors gap-2"
                    >
                      <div
                        role={item.personId ? "button" : undefined}
                        tabIndex={item.personId ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (item.personId && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                        className={cn(
                          "flex-1 min-w-0 pr-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          item.personId && "cursor-pointer"
                        )}
                        onClick={() => {
                          if (item.personId) {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.personId}/historico`);
                          }
                        }}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-on-surface text-sm truncate">
                            {item.person}
                          </p>
                          <StatusChip
                            size="sm"
                            variant={item.slot === 'Abertura' ? 'warning' : 'primary'}
                            label={item.slot === 'Abertura' ? 'Oração de Abertura' : 'Oração de Encerramento'}
                          />
                        </div>

                        <p className="text-xs text-on-surface-variant mt-1">
                          Data: {formatAtaDate(item.date, "dd/MM/yyyy")}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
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
                          className="min-h-[40px] px-3 rounded-xl bg-primary-container/50 text-on-primary-container hover:bg-primary-container font-semibold text-xs inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                <div className="bg-info-container text-on-info-container border border-info-border/60 p-3 rounded-xl flex items-start gap-2.5">
                  <MaterialSymbol name="lightbulb" size={20} className="shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed">
                    Membros da unidade sem discursos ou orações registrados no período selecionado. Excelente oportunidade para estender novos convites e fortalecer a congregação.
                  </p>
                </div>

                {filteredSuggestedMembers.length === 0 ? (
                  <EmptyState
                    icon="person_add"
                    title="Nenhum membro encontrado"
                    description="Nenhum membro sem participação corresponde aos filtros selecionados."
                    action={
                      (participationSearch || suggestedOrgFilter !== 'all' || suggestedOnlyWithPhone) ? (
                        <SecondaryButton onClick={() => { setParticipationSearch(''); setSuggestedOrgFilter('all'); setSuggestedOnlyWithPhone(false); }}>
                          Limpar filtros
                        </SecondaryButton>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                    {filteredSuggestedMembers.map((item) => (
                      <div
                        key={item.member.id}
                        className="flex items-center justify-between py-3 px-3.5 hover:bg-surface-container-low/70 transition-colors gap-2"
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setIsParticipationSheetOpen(false);
                              router.push(`/unidade/membros/${item.member.id}/historico`);
                            }
                          }}
                          className="flex-1 min-w-0 pr-2 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          onClick={() => {
                            setIsParticipationSheetOpen(false);
                            router.push(`/unidade/membros/${item.member.id}/historico`);
                          }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-on-surface text-sm truncate">
                              {item.member.fullName}
                            </p>
                            <StatusChip size="sm" variant="neutral" label={item.organization} />
                          </div>

                          <p className="text-xs text-on-surface-variant mt-1">
                            {item.hasPhone ? "Disponível para contato WhatsApp" : "Telefone não cadastrado"}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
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
                            aria-label={`Ver histórico de ${item.member.fullName}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
        subtitle={`${hymnsAnalytics.uniqueHymnsCount} hinos diferentes em ${hymnsAnalytics.totalExecutions} execuções · ${hymnsAnalytics.varietyRate}% variedade`}
        isOpen={isHymnsSheetOpen}
        onClose={() => setIsHymnsSheetOpen(false)}
      >
        <div className="space-y-3 pb-2">
          {/* SELETOR DE ABAS PRINCIPAIS */}
          <div
            role="tablist"
            aria-label="Visualizações de hinos nas reuniões"
            className="flex items-center gap-2 overflow-x-auto hide-scrollbar snap-x snap-proximity py-1 -mx-1 px-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hymnsTab === 'ranking'}
              onClick={(e) => {
                setHymnsTab('ranking');
                setHymnSlotFilter('all');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                hymnsTab === 'ranking'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="leaderboard" size={16} className={hymnsTab === 'ranking' ? "text-on-primary" : "text-primary"} />
              <span>Mais Cantados</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                hymnsTab === 'ranking' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {hymnsAnalytics.ranking.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hymnsTab === 'meetings'}
              onClick={(e) => {
                setHymnsTab('meetings');
                setHymnMeetingFilter('all');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                hymnsTab === 'meetings'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="calendar_month" size={16} className={hymnsTab === 'meetings' ? "text-on-primary" : "text-primary"} />
              <span>Por Reunião</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                hymnsTab === 'meetings' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {hymnsAnalytics.meetingHistory.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hymnsTab === 'unsung'}
              onClick={(e) => {
                setHymnsTab('unsung');
                setHymnsCategoryFilter('todos');
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className={cn(
                "min-h-[44px] px-3.5 rounded-xl snap-start font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                hymnsTab === 'unsung'
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="auto_awesome" size={16} className={hymnsTab === 'unsung' ? "text-on-primary" : "text-primary"} />
              <span>Para variar</span>
              <span className={cn(
                "text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                hymnsTab === 'unsung' ? "bg-white/20 text-on-primary" : "bg-neutral-container text-on-neutral-container"
              )}>
                {hymnsAnalytics.unsungHymnsCount}
              </span>
            </button>
          </div>

          {/* SUBFILTROS CONTEXTUAIS DE HINOS */}
          {hymnsTab === 'ranking' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todos (${hymnsAnalytics.ranking.length})`}
                isSelected={hymnSlotFilter === 'all'}
                onClick={() => setHymnSlotFilter('all')}
              />
              <FilterChip
                label={`Sacramento (${hymnCounts.sacrament})`}
                isSelected={hymnSlotFilter === 'Sacramento'}
                onClick={() => setHymnSlotFilter('Sacramento')}
              />
              <FilterChip
                label={`Abertura (${hymnCounts.opening})`}
                isSelected={hymnSlotFilter === 'Abertura'}
                onClick={() => setHymnSlotFilter('Abertura')}
              />
              <FilterChip
                label={`Intermediário (${hymnCounts.intermediate})`}
                isSelected={hymnSlotFilter === 'Intermediário'}
                onClick={() => setHymnSlotFilter('Intermediário')}
              />
              <FilterChip
                label={`Encerramento (${hymnCounts.closing})`}
                isSelected={hymnSlotFilter === 'Encerramento'}
                onClick={() => setHymnSlotFilter('Encerramento')}
              />
              {hymnCounts.repeated > 0 && (
                <FilterChip
                  label={`Repetidos >1x (${hymnCounts.repeated})`}
                  isSelected={hymnSlotFilter === 'repeated'}
                  onClick={() => setHymnSlotFilter(hymnSlotFilter === 'repeated' ? 'all' : 'repeated')}
                />
              )}
            </div>
          )}

          {hymnsTab === 'meetings' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              <FilterChip
                label={`Todas (${hymnsAnalytics.meetingHistory.length})`}
                isSelected={hymnMeetingFilter === 'all'}
                onClick={() => setHymnMeetingFilter('all')}
              />
              <FilterChip
                label={`Reuniões Normais (${hymnCounts.normalMeetings})`}
                isSelected={hymnMeetingFilter === 'normal'}
                onClick={() => setHymnMeetingFilter('normal')}
              />
              <FilterChip
                label={`Jejum e Testemunho (${hymnCounts.fastMeetings})`}
                isSelected={hymnMeetingFilter === 'fast'}
                onClick={() => setHymnMeetingFilter('fast')}
              />
            </div>
          )}

          {hymnsTab === 'unsung' && (
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 -mx-1 px-1">
              {unsungCategories.map(cat => (
                <FilterChip
                  key={cat}
                  label={cat === 'todos' ? 'Todas as Categorias' : cat}
                  isSelected={hymnsCategoryFilter === cat}
                  onClick={() => setHymnsCategoryFilter(cat)}
                />
              ))}
            </div>
          )}

          {/* Campo de busca interativa */}
          <search aria-label="Buscar hinos">
            <Input
              type="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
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
                  aria-label="Limpar busca"
                  className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MaterialSymbol name="close" size={16} />
                </button>
              ) : undefined}
              className="w-full bg-surface"
            />
          </search>

          {/* Painel da aba ativa */}
          <div role="tabpanel" className="pt-1">
            {/* Aba 1: Ranking dos Mais Cantados */}
            {hymnsTab === 'ranking' && (
              filteredHymnsRanking.length === 0 ? (
                <EmptyState
                  icon="leaderboard"
                  title="Nenhum hino encontrado"
                  description="Nenhum hino executado corresponde aos filtros selecionados."
                  action={
                    (hymnsSearch || hymnSlotFilter !== 'all') ? (
                      <SecondaryButton onClick={() => { setHymnsSearch(''); setHymnSlotFilter('all'); }}>
                        Limpar filtros
                      </SecondaryButton>
                    ) : undefined
                  }
                />
              ) : (
                <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                  {filteredHymnsRanking.map((item) => (
                    <div
                      key={item.key}
                      className="py-3 px-3.5 hover:bg-surface-container-low/70 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.hymnNumber ? (
                            <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                              {item.hymnNumber}
                            </span>
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                              <MaterialSymbol name="music_note" size={18} />
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface text-sm leading-snug">
                              {item.hymnTitle}
                            </p>
                            {item.category && (
                              <p className="text-xs text-on-surface-variant truncate">
                                {item.category}
                              </p>
                            )}
                          </div>
                        </div>

                        <StatusChip
                          size="sm"
                          variant={item.count > 1 ? 'warning' : 'neutral'}
                          label={`${item.count} ${item.count === 1 ? 'vez' : 'vezes'}`}
                        />
                      </div>

                      {/* Momentos em que foi cantado */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-[52px]">
                        {item.executions.map((exec, eIdx) => (
                          <span
                            key={eIdx}
                            className="text-xs font-medium bg-neutral-container text-on-neutral-container px-2 py-0.5 rounded-md tabular-nums"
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
                <EmptyState
                  icon="calendar_month"
                  title="Nenhuma ata encontrada"
                  description="Nenhuma reunião corresponde aos filtros selecionados."
                  action={
                    (hymnsSearch || hymnMeetingFilter !== 'all') ? (
                      <SecondaryButton onClick={() => { setHymnsSearch(''); setHymnMeetingFilter('all'); }}>
                        Limpar filtros
                      </SecondaryButton>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-3">
                  {filteredMeetingHistory.map((meeting) => (
                    <div
                      key={meeting.ataId}
                      className="bg-surface border border-outline-variant/30 rounded-2xl p-3.5 space-y-2.5 shadow-card"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 pb-2.5">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <MaterialSymbol name="event" size={18} className="text-primary shrink-0" />
                          <span className="font-bold text-sm text-on-surface capitalize">
                            {formatAtaDate(meeting.date, "EEEE, dd 'de' MMMM")}
                          </span>
                          {meeting.isFastAndTestimony && (
                            <StatusChip size="sm" variant="warning" label="Jejum" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsHymnsSheetOpen(false);
                            router.push(`/unidade/atas/${meeting.ataId}`);
                          }}
                          className="min-h-[40px] px-2.5 rounded-xl bg-primary-container/50 text-on-primary-container hover:bg-primary-container text-xs font-semibold inline-flex items-center gap-0.5 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span>Ver ata</span>
                          <MaterialSymbol name="chevron_right" size={16} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {/* Abertura */}
                        <div className="bg-surface-container-low px-3 py-2 rounded-xl flex flex-col gap-0.5">
                          <span className="text-xs font-semibold text-on-surface-variant">Abertura</span>
                          <span className="font-semibold text-on-surface leading-snug">
                            {meeting.opening ? (meeting.opening.hymnNumber ? `Nº ${meeting.opening.hymnNumber} - ${meeting.opening.hymnTitle}` : meeting.opening.hymnTitle) : 'Não informado'}
                          </span>
                        </div>

                        {/* Sacramento */}
                        <div className="bg-surface-container-low px-3 py-2 rounded-xl flex flex-col gap-0.5">
                          <span className="text-xs font-semibold text-on-surface-variant">Sacramento</span>
                          <span className="font-semibold text-on-surface leading-snug">
                            {meeting.sacrament ? (meeting.sacrament.hymnNumber ? `Nº ${meeting.sacrament.hymnNumber} - ${meeting.sacrament.hymnTitle}` : meeting.sacrament.hymnTitle) : 'Não informado'}
                          </span>
                        </div>

                        {/* Intermediário */}
                        <div className="bg-surface-container-low px-3 py-2 rounded-xl flex flex-col gap-0.5">
                          <span className="text-xs font-semibold text-on-surface-variant">Especial / Intermediário</span>
                          <span className="font-semibold text-on-surface leading-snug">
                            {meeting.intermediate ? (meeting.intermediate.hymnNumber ? `Nº ${meeting.intermediate.hymnNumber} - ${meeting.intermediate.hymnTitle}` : meeting.intermediate.hymnTitle) : 'Não houve'}
                          </span>
                        </div>

                        {/* Encerramento */}
                        <div className="bg-surface-container-low px-3 py-2 rounded-xl flex flex-col gap-0.5">
                          <span className="text-xs font-semibold text-on-surface-variant">Encerramento</span>
                          <span className="font-semibold text-on-surface leading-snug">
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
                <div className="bg-success-container text-on-success-container border border-success-border/70 p-3 rounded-xl flex items-start gap-2.5">
                  <MaterialSymbol name="auto_awesome" size={20} className="shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed">
                    Hinos do hinário oficial da Igreja que ainda NÃO foram executados no período selecionado. Escolha entre essas opções para diversificar a experiência musical da congregação.
                  </p>
                </div>

                {filteredUnsungHymns.length === 0 ? (
                  <EmptyState
                    icon="music_note"
                    title="Nenhum hino encontrado"
                    description="Nenhum hino não cantado corresponde aos filtros selecionados."
                    action={
                      (hymnsSearch || hymnsCategoryFilter !== 'todos') ? (
                        <SecondaryButton onClick={() => { setHymnsSearch(''); setHymnsCategoryFilter('todos'); }}>
                          Limpar filtros
                        </SecondaryButton>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="bg-surface rounded-2xl border border-outline-variant/30 divide-y divide-outline-variant/20 overflow-hidden">
                    {filteredUnsungHymns.map((hymn) => (
                      <div
                        key={hymn.id}
                        className="flex items-center justify-between py-2.5 px-3.5 hover:bg-surface-container-low/70 transition-colors gap-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-full bg-neutral-container text-on-neutral-container font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                            {hymn.number}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface text-sm leading-snug">
                              {hymn.title}
                            </p>
                            <p className="text-xs text-on-surface-variant truncate">
                              {hymn.category}
                            </p>
                          </div>
                        </div>

                        <StatusChip size="sm" variant="success" label="Disponível" />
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

      <ExportSacramentalReportsSheet
        isOpen={isExportSheetOpen}
        onClose={() => setIsExportSheetOpen(false)}
        unitName={reportUnitName}
        periodLabel={periodLabel}
        periodSlug={periodSlug}
        participationAnalytics={participationAnalytics}
        hymnsAnalytics={hymnsAnalytics}
      />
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
        <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
          <MaterialSymbol name="menu_book" size={20} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="text-sm font-bold text-on-surface">
              {formatAtaDate(ata.date)}
            </span>
            {ata.groupName && (
              <StatusChip size="sm" variant="primary" label={ata.groupName} />
            )}
            {ata.isFastAndTestimony && (
              <StatusChip size="sm" variant="warning" label="Jejum e Testemunho" />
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

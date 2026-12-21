'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ConfirmDialog,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  MaterialSymbol,
  StatusChip,
  Switch,
  toast,
} from '@/components/design-system';
import { RichTextEditor } from './rich-text-editor';
import { CouncilMemberSearchInput } from './council-member-search-input';
import { CouncilCallingSearchInput } from './council-calling-search-input';
import type {
  CouncilCallingAction,
  CouncilMeetingFormat,
  CouncilMeetingTopicItem,
  Member,
  StakeCouncilMeeting,
  Unit,
} from '@/lib/types';
import {
  calculateSundayMeetingDefault,
  getCouncilPotentialAttendees,
  getDefaultCouncilMeetingUrl,
  getMemberCurrentCallingsForRelease,
  getStakeCouncilRegularSchedule,
  type CouncilPotentialAttendee,
  type CreateStakeCouncilMeetingInput,
  type SundayMeetingCalculation,
  type UpdateStakeCouncilMeetingInput,
} from '@/lib/services/stake-council';
import { generateId } from '@/lib/utils/id';
import { cn } from '@/lib/utils';

export interface CouncilMeetingFormProps {
  stakeId: string;
  initialMeeting?: StakeCouncilMeeting | null;
  units: Unit[];
  allMembers: Member[];
  onSave: (data: CreateStakeCouncilMeetingInput | UpdateStakeCouncilMeetingInput) => void;
  onCancel: () => void;
  onDelete?: (meetingId: string) => void;
  isLoading?: boolean;
}

type OptionalSectionKey =
  | 'leadership'
  | 'spiritual'
  | 'releases'
  | 'sustainings'
  | 'announcements'
  | 'attendance'
  | 'notes';

interface CollapsibleFormSectionProps {
  title: string;
  subtitle?: string;
  icon: string;
  isOpen: boolean;
  onToggle: () => void;
  badgeLabel?: string;
  badgeVariant?: 'info' | 'success' | 'warning' | 'neutral';
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

function CollapsibleFormSection({
  title,
  subtitle,
  icon,
  isOpen,
  onToggle,
  badgeLabel,
  badgeVariant = 'neutral',
  headerAction,
  children,
}: CollapsibleFormSectionProps) {
  return (
    <div className="rounded-2xl bg-surface border border-outline-variant/60 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-3 sm:px-5 sm:py-3.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex items-center justify-between gap-3 w-full text-left min-h-[44px] cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
              <MaterialSymbol name={icon} size={20} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-bold text-on-surface leading-snug">
                {title}
              </span>
              {subtitle && (
                <span className="block text-xs text-on-surface-variant mt-0.5 leading-snug">
                  {subtitle}
                </span>
              )}
            </span>
          </span>

          <span className="flex items-center gap-2 shrink-0">
            {badgeLabel && <StatusChip label={badgeLabel} variant={badgeVariant} />}
            <MaterialSymbol
              name={isOpen ? 'expand_less' : 'expand_more'}
              size={20}
              className="text-on-surface-variant"
            />
          </span>
        </button>

        {isOpen && headerAction && (
          <div className="shrink-0 sm:pl-2">{headerAction}</div>
        )}
      </div>

      {isOpen && (
        <div className="px-3.5 pb-4 pt-3 sm:px-5 sm:pb-5 border-t border-outline-variant/25 space-y-4">
          {children}
        </div>
      )}
    </div>
  );
}

export function CouncilMeetingForm({
  stakeId,
  initialMeeting,
  units,
  allMembers,
  onSave,
  onCancel,
  onDelete,
  isLoading = false,
}: CouncilMeetingFormProps) {
  const isEditing = Boolean(initialMeeting?.id);

  // 1. Dados Básicos da Reunião
  const [date, setDate] = useState('');
  const [time, setTime] = useState('06:30');
  const [isTimeManuallySet, setIsTimeManuallySet] = useState(false);
  const [meetingFormat, setMeetingFormat] = useState<CouncilMeetingFormat>('online');
  const [location, setLocation] = useState('Sede da Estaca');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [sundayHint, setSundayHint] = useState<SundayMeetingCalculation | null>(null);

  // 2. Assuntos da Reunião / Deliberações (topo junto aos dados básicos)
  const [minuteTopics, setMinuteTopics] = useState<CouncilMeetingTopicItem[]>([]);

  // 3. Presidência, Direção e Orações
  const [presidedBy, setPresidedBy] = useState('');
  const [conductedBy, setConductedBy] = useState('');
  const [firstPrayer, setFirstPrayer] = useState('');
  const [closingPrayer, setClosingPrayer] = useState('');

  // 4. Ensinamento Doutrinário
  const [spiritualMessageSpeaker, setSpiritualMessageSpeaker] = useState('');
  const [spiritualMessage, setSpiritualMessage] = useState('');

  // 5. Desobrigações (antes de Apoios)
  const [releasesNote, setReleasesNote] = useState('');
  const [callingsReleased, setCallingsReleased] = useState<CouncilCallingAction[]>([]);

  // 6. Apoios e Modo de Leitura
  const [sustainingsNote, setSustainingsNote] = useState('');
  const [callingsSustained, setCallingsSustained] = useState<CouncilCallingAction[]>([]);
  const [simplifiedAffairs, setSimplifiedAffairs] = useState(false);

  // 7. Anúncios da Estaca
  const [announcementsText, setAnnouncementsText] = useState('');

  // 8. Frequência dos Líderes
  const [attendeeMemberIds, setAttendeeMemberIds] = useState<string[]>([]);
  const [occupiedLeaders, setOccupiedLeaders] = useState<CouncilPotentialAttendee[]>([]);

  // 9. Notas gerais
  const [notes, setNotes] = useState('');

  // Controle de seções expansíveis
  const [openSections, setOpenSections] = useState<Record<OptionalSectionKey, boolean>>({
    leadership: false,
    spiritual: false,
    releases: false,
    sustainings: false,
    announcements: false,
    attendance: false,
    notes: false,
  });

  // Confirmações seguras sem window.confirm()
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');

  const regularSchedule = useMemo(
    () => (stakeId ? getStakeCouncilRegularSchedule(stakeId) : undefined),
    [stakeId]
  );

  const toggleSection = (key: OptionalSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Carrega líderes ocupados da Gestão e Estaca
  useEffect(() => {
    if (stakeId) {
      const leaders = getCouncilPotentialAttendees(stakeId);
      setOccupiedLeaders(leaders);
    }
  }, [stakeId]);

  // Inicializa o formulário
  useEffect(() => {
    if (initialMeeting) {
      const initDate = initialMeeting.date || '';
      const initTime = initialMeeting.time || '06:30';
      const initFormat: CouncilMeetingFormat =
        initialMeeting.meetingFormat ||
        (initialMeeting.onlineUrl && !initialMeeting.location ? 'online' : 'in_person');
      const initLocation = initialMeeting.location || 'Sede da Estaca';
      const initOnlineUrl = initialMeeting.onlineUrl || '';
      const initPresided = initialMeeting.presidedBy || '';
      const initConducted = initialMeeting.conductedBy || '';
      const initFirstPrayer = initialMeeting.firstPrayer || '';
      const initClosingPrayer = initialMeeting.closingPrayer || '';
      const initSpeaker = initialMeeting.spiritualMessageSpeaker || '';
      const initSpiritual = initialMeeting.spiritualMessage || '';
      const initRelNote = initialMeeting.releasesNote || '';
      const initReleased = initialMeeting.callingsReleased
        ? initialMeeting.callingsReleased.map((c) => ({ ...c }))
        : [];
      const initSusNote = initialMeeting.sustainingsNote || '';
      const initSustained = initialMeeting.callingsSustained
        ? initialMeeting.callingsSustained.map((c) => ({ ...c }))
        : [];
      const initSimplified = initialMeeting.simplifiedAffairs ?? false;
      const initAnnouncements =
        initialMeeting.announcements && initialMeeting.announcements.length > 0
          ? initialMeeting.announcements.join('\n')
          : '';
      const initTopics =
        initialMeeting.minuteTopics && initialMeeting.minuteTopics.length > 0
          ? initialMeeting.minuteTopics.map((t) => ({ ...t }))
          : initialMeeting.agendaTopics && initialMeeting.agendaTopics.length > 0
          ? initialMeeting.agendaTopics.map((title) => ({ id: generateId(), title, discussion: '' }))
          : [];
      const initAttendees = initialMeeting.attendeeMemberIds
        ? [...initialMeeting.attendeeMemberIds]
        : [];
      const initNotes = initialMeeting.notes || '';

      setDate(initDate);
      setTime(initTime);
      setMeetingFormat(initFormat);
      setLocation(initLocation);
      setOnlineUrl(initOnlineUrl);
      setIsTimeManuallySet(true);
      setSundayHint(
        initDate
          ? calculateSundayMeetingDefault(initDate, initOnlineUrl, regularSchedule)
          : null
      );

      setPresidedBy(initPresided);
      setConductedBy(initConducted);
      setFirstPrayer(initFirstPrayer);
      setClosingPrayer(initClosingPrayer);
      setSpiritualMessageSpeaker(initSpeaker);
      setSpiritualMessage(initSpiritual);
      setReleasesNote(initRelNote);
      setCallingsReleased(initReleased);
      setSustainingsNote(initSusNote);
      setCallingsSustained(initSustained);
      setSimplifiedAffairs(initSimplified);
      setAnnouncementsText(initAnnouncements);
      setMinuteTopics(initTopics);
      setAttendeeMemberIds(initAttendees);
      setNotes(initNotes);

      setOpenSections({
        leadership: Boolean(initPresided || initConducted || initFirstPrayer || initClosingPrayer),
        spiritual: Boolean(initSpeaker || initSpiritual),
        releases: Boolean(initRelNote || initReleased.length > 0),
        sustainings: Boolean(initSusNote || initSustained.length > 0),
        announcements: Boolean(initAnnouncements),
        attendance: initAttendees.length > 0,
        notes: Boolean(initNotes),
      });

      setInitialSnapshot(
        JSON.stringify({
          date: initDate,
          time: initTime,
          meetingFormat: initFormat,
          location: initFormat === 'in_person' ? initLocation : '',
          onlineUrl: initFormat === 'online' ? initOnlineUrl : '',
          presidedBy: initPresided,
          conductedBy: initConducted,
          firstPrayer: initFirstPrayer,
          closingPrayer: initClosingPrayer,
          spiritualMessageSpeaker: initSpeaker,
          spiritualMessage: initSpiritual,
          releasesNote: initRelNote,
          callingsReleased: initReleased,
          sustainingsNote: initSusNote,
          callingsSustained: initSustained,
          simplifiedAffairs: initSimplified,
          announcementsText: initAnnouncements,
          minuteTopics: initTopics,
          attendeeMemberIds: initAttendees,
          notes: initNotes,
        })
      );
    } else {
      const defaultUrl = getDefaultCouncilMeetingUrl(stakeId);
      setDate('');
      setTime('06:30');
      setIsTimeManuallySet(false);
      setMeetingFormat('online');
      setLocation('Sede da Estaca');
      setOnlineUrl(defaultUrl);
      setSundayHint(null);
      setPresidedBy('');
      setConductedBy('');
      setFirstPrayer('');
      setClosingPrayer('');
      setSpiritualMessageSpeaker('');
      setSpiritualMessage('');
      setReleasesNote('');
      setCallingsReleased([]);
      setSustainingsNote('');
      setCallingsSustained([]);
      setSimplifiedAffairs(false);
      setAnnouncementsText('');
      setMinuteTopics([]);
      setAttendeeMemberIds([]);
      setNotes('');

      setOpenSections({
        leadership: false,
        spiritual: false,
        releases: false,
        sustainings: false,
        announcements: false,
        attendance: false,
        notes: false,
      });

      setInitialSnapshot(
        JSON.stringify({
          date: '',
          time: '06:30',
          meetingFormat: 'online',
          location: '',
          onlineUrl: defaultUrl,
          presidedBy: '',
          conductedBy: '',
          firstPrayer: '',
          closingPrayer: '',
          spiritualMessageSpeaker: '',
          spiritualMessage: '',
          releasesNote: '',
          callingsReleased: [],
          sustainingsNote: '',
          callingsSustained: [],
          simplifiedAffairs: false,
          announcementsText: '',
          minuteTopics: [],
          attendeeMemberIds: [],
          notes: '',
        })
      );
    }
  }, [initialMeeting, stakeId, regularSchedule]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        date,
        time,
        meetingFormat,
        location: meetingFormat === 'in_person' ? location : '',
        onlineUrl: meetingFormat === 'online' ? onlineUrl : '',
        presidedBy,
        conductedBy,
        firstPrayer,
        closingPrayer,
        spiritualMessageSpeaker,
        spiritualMessage,
        releasesNote,
        callingsReleased,
        sustainingsNote,
        callingsSustained,
        simplifiedAffairs,
        announcementsText,
        minuteTopics,
        attendeeMemberIds,
        notes,
      }),
    [
      date,
      time,
      meetingFormat,
      location,
      onlineUrl,
      presidedBy,
      conductedBy,
      firstPrayer,
      closingPrayer,
      spiritualMessageSpeaker,
      spiritualMessage,
      releasesNote,
      callingsReleased,
      sustainingsNote,
      callingsSustained,
      simplifiedAffairs,
      announcementsText,
      minuteTopics,
      attendeeMemberIds,
      notes,
    ]
  );

  const isDirty = Boolean(initialSnapshot && currentSnapshot !== initialSnapshot);

  useEffect(() => {
    if (!isDirty || isLoading) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, isLoading]);

  // Ao mudar a data, autopreencher horário, formato e transmissão com base na programação regular
  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (!newDate) {
      setSundayHint(null);
      return;
    }

    const defaultUrl = getDefaultCouncilMeetingUrl(stakeId);
    const calculation = calculateSundayMeetingDefault(newDate, defaultUrl, regularSchedule);
    setSundayHint(calculation);

    if (calculation.isSunday) {
      if (!isTimeManuallySet && !isEditing) {
        setTime(calculation.time);
      }
      if (!isEditing) {
        setMeetingFormat(calculation.format);
        if (calculation.format === 'online') {
          if (!onlineUrl) setOnlineUrl(calculation.onlineUrl || defaultUrl);
        } else {
          if (!location || location === 'Centro da Estaca') {
            setLocation(calculation.location || 'Sede da Estaca');
          }
        }
      }
    }
  };

  const handleFormatChange = (newFormat: CouncilMeetingFormat) => {
    setMeetingFormat(newFormat);
    if (newFormat === 'in_person') {
      if (!location || location === 'Centro da Estaca') {
        setLocation('Sede da Estaca');
      }
    } else if (newFormat === 'online') {
      if (!onlineUrl?.trim()) {
        const defaultUrl = getDefaultCouncilMeetingUrl(stakeId);
        if (defaultUrl) setOnlineUrl(defaultUrl);
      }
    }
  };

  // Detecção automática de gênero a partir do cadastro do membro
  const detectGender = (name: string, explicitGender?: string): 'M' | 'F' => {
    if (explicitGender === 'M' || explicitGender === 'F') return explicitGender;
    const match = allMembers.find(
      (m) => m.fullName.trim().toLowerCase() === name.trim().toLowerCase()
    );
    return match?.gender || 'M';
  };

  const handlePersonReleaseSelect = (
    idx: number,
    name: string,
    memberId?: string,
    gender?: string,
    uName?: string
  ) => {
    const g = detectGender(name, gender);
    const matchedMember = memberId ? allMembers.find((m) => m.id === memberId) : undefined;
    const autoCallings = memberId
      ? getMemberCurrentCallingsForRelease(stakeId, {
          memberId,
          personName: name,
          unitId: matchedMember?.unitId,
          occupiedLeaders,
        })
      : [];

    setCallingsReleased((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        personName: name,
        gender: g,
        ...(uName ? { unitName: uName } : {}),
        ...(memberId ? { callingName: autoCallings[0] || '' } : {}),
      };
      return copy;
    });
  };

  const handlePersonSustainingSelect = (
    idx: number,
    name: string,
    _memberId?: string,
    gender?: string,
    uName?: string
  ) => {
    const g = detectGender(name, gender);
    setCallingsSustained((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        personName: name,
        gender: g,
        ...(uName ? { unitName: uName } : {}),
      };
      return copy;
    });
  };

  // Manipuladores de Desobrigações
  const handleAddRelease = () => {
    setOpenSections((prev) => ({ ...prev, releases: true }));
    setCallingsReleased((prev) => [
      ...prev,
      {
        id: generateId(),
        personName: '',
        callingName: '',
        gender: 'M',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
        responsibleLeaderName: '',
        targetUnitIds: [],
        targetUnitNames: [],
      },
    ]);
  };

  const handleUpdateRelease = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      if (field === 'unitId') {
        const u = units.find((item) => item.id === value);
        copy[index].unitName = u?.name;
      }
      return copy;
    });
  };

  const handleToggleReleaseUnit = (index: number, unitId: string, unitName: string) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const currentNames = item.targetUnitNames || [];
      const exists = currentIds.includes(unitId);

      const nextIds = exists
        ? currentIds.filter((id) => id !== unitId)
        : [...currentIds, unitId];
      const nextNames = exists
        ? currentNames.filter((name) => name !== unitName)
        : [...currentNames, unitName];

      copy[index] = {
        ...item,
        targetUnitIds: nextIds,
        targetUnitNames: nextNames,
      };
      return copy;
    });
  };

  const handleToggleAllReleaseUnits = (index: number) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const allSelected = currentIds.length === units.length;

      copy[index] = {
        ...item,
        targetUnitIds: allSelected ? [] : units.map((u) => u.id),
        targetUnitNames: allSelected ? [] : units.map((u) => u.name),
      };
      return copy;
    });
  };

  const handleRemoveRelease = (index: number) => {
    setCallingsReleased((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Apoios
  const handleAddSustaining = () => {
    setOpenSections((prev) => ({ ...prev, sustainings: true }));
    setCallingsSustained((prev) => [
      ...prev,
      {
        id: generateId(),
        personName: '',
        callingName: '',
        gender: 'M',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
        responsibleLeaderName: '',
        targetUnitIds: [],
        targetUnitNames: [],
      },
    ]);
  };

  const handleUpdateSustaining = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      if (field === 'unitId') {
        const u = units.find((item) => item.id === value);
        copy[index].unitName = u?.name;
      }
      return copy;
    });
  };

  const handleToggleSustainingUnit = (index: number, unitId: string, unitName: string) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const currentNames = item.targetUnitNames || [];
      const exists = currentIds.includes(unitId);

      const nextIds = exists
        ? currentIds.filter((id) => id !== unitId)
        : [...currentIds, unitId];
      const nextNames = exists
        ? currentNames.filter((name) => name !== unitName)
        : [...currentNames, unitName];

      copy[index] = {
        ...item,
        targetUnitIds: nextIds,
        targetUnitNames: nextNames,
      };
      return copy;
    });
  };

  const handleToggleAllSustainingUnits = (index: number) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const allSelected = currentIds.length === units.length;

      copy[index] = {
        ...item,
        targetUnitIds: allSelected ? [] : units.map((u) => u.id),
        targetUnitNames: allSelected ? [] : units.map((u) => u.name),
      };
      return copy;
    });
  };

  const handleRemoveSustaining = (index: number) => {
    setCallingsSustained((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Assuntos da Reunião
  const handleAddTopic = () => {
    setMinuteTopics((prev) => [
      ...prev,
      { id: generateId(), title: '', discussion: '', direction: '' },
    ]);
  };

  const handleUpdateTopic = (
    index: number,
    field: keyof CouncilMeetingTopicItem,
    val: string
  ) => {
    setMinuteTopics((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleRemoveTopic = (index: number) => {
    setMinuteTopics((prev) => prev.filter((_, i) => i !== index));
  };

  // Presença de Líderes
  const toggleLeaderPresence = (memberId: string) => {
    setAttendeeMemberIds((prev) => {
      if (prev.includes(memberId)) {
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const handleMarkAllPresent = () => {
    setAttendeeMemberIds(occupiedLeaders.map((l) => l.memberId));
  };

  const handleClearAllPresent = () => {
    setAttendeeMemberIds([]);
  };

  const presidencyLeaders = useMemo(
    () => occupiedLeaders.filter((l) => l.group === 'presidencia'),
    [occupiedLeaders]
  );
  const councilLeaders = useMemo(
    () => occupiedLeaders.filter((l) => l.group !== 'presidencia'),
    [occupiedLeaders]
  );

  // Salvamento: envia strings vazias / arrays vazios explicitamente para permitir limpeza na edição
  const handleSave = () => {
    if (!date) {
      toast.error('Informe a data da reunião.');
      return;
    }

    const cleanReleases = callingsReleased.filter((r) => r.personName?.trim());
    const cleanSustainings = callingsSustained.filter((s) => s.personName?.trim());
    const cleanTopics = minuteTopics.filter((t) => t.title?.trim() || t.discussion?.trim());
    const cleanAgendaTitles = cleanTopics
      .map((t) => t.title?.trim())
      .filter((t): t is string => Boolean(t));
    const cleanAnnouncements = announcementsText.trim() ? [announcementsText.trim()] : [];

    const payload: CreateStakeCouncilMeetingInput | UpdateStakeCouncilMeetingInput = {
      date,
      time,
      meetingFormat,
      location: meetingFormat === 'in_person' ? location.trim() : '',
      onlineUrl: meetingFormat === 'online' ? onlineUrl.trim() : '',
      presidedBy: presidedBy.trim(),
      conductedBy: conductedBy.trim(),
      firstPrayer: firstPrayer.trim(),
      closingPrayer: closingPrayer.trim(),
      spiritualMessageSpeaker: spiritualMessageSpeaker.trim(),
      spiritualMessage: spiritualMessage.trim(),
      releasesNote: releasesNote.trim(),
      callingsReleased: cleanReleases,
      sustainingsNote: sustainingsNote.trim(),
      callingsSustained: cleanSustainings,
      simplifiedAffairs,
      announcements: cleanAnnouncements,
      minuteTopics: cleanTopics,
      agendaTopics: cleanAgendaTitles,
      attendeeMemberIds,
      notes: notes.trim(),
    };

    setInitialSnapshot(currentSnapshot);
    onSave(payload);
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onCancel();
  };

  const leadershipCount = [presidedBy, conductedBy, firstPrayer, closingPrayer].filter((v) =>
    v.trim()
  ).length;
  const hasSpiritualContent = Boolean(spiritualMessageSpeaker.trim() || spiritualMessage.trim());
  const hasAnnouncementsContent = Boolean(announcementsText.trim());
  const hasNotesContent = Boolean(notes.trim());

  const renderLeaderChecklistGroup = (groupTitle: string, list: CouncilPotentialAttendee[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          {groupTitle}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {list.map((leader) => {
            const isPresent = attendeeMemberIds.includes(leader.memberId);
            return (
              <button
                key={leader.memberId}
                type="button"
                aria-pressed={isPresent}
                onClick={() => toggleLeaderPresence(leader.memberId)}
                className={cn(
                  'flex items-center justify-between p-3 min-h-[48px] rounded-xl border text-left transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isPresent
                    ? 'bg-success-container/60 border-success-border text-on-surface font-semibold'
                    : 'bg-surface-container-low/40 border-outline-variant/40 text-on-surface hover:bg-surface-container-low'
                )}
              >
                <div className="min-w-0 pr-2">
                  <span className="text-xs sm:text-sm block truncate font-bold text-on-surface">
                    {leader.name}
                  </span>
                  <span className="text-xs text-on-surface-variant block truncate">
                    {leader.callingTitle}
                    {leader.unitName ? ` · ${leader.unitName}` : ''}
                  </span>
                </div>

                <span
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors',
                    isPresent
                      ? 'bg-success border-success text-white'
                      : 'border-outline-variant bg-surface'
                  )}
                >
                  {isPresent && <MaterialSymbol name="check" size={14} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-8 select-text">
      {/* 1. DATA, HORÁRIO, FORMATO E TRANSMISSÃO (SEMPRE ABERTO) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
            <MaterialSymbol name="event" size={20} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              1. Data, Horário e Transmissão
            </h3>
            <p className="text-xs text-on-surface-variant">
              Essencial para agendar e enviar o convite da reunião.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Input
              label="Data da Reunião"
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              required
            />
          </div>

          <div>
            <Input
              label="Horário"
              type="time"
              value={time}
              step="300"
              onChange={(e) => {
                setIsTimeManuallySet(true);
                setTime(e.target.value);
              }}
              onClick={(e) => {
                try {
                  (e.target as HTMLInputElement).showPicker?.();
                } catch {}
              }}
              iconLeft={<MaterialSymbol name="schedule" size={20} className="text-primary" />}
            />
          </div>

          <div>
            <Select
              label="Formato"
              value={meetingFormat}
              onChange={(e) => handleFormatChange(e.target.value as CouncilMeetingFormat)}
              options={[
                { label: 'Online', value: 'online' },
                { label: 'Presencial', value: 'in_person' },
              ]}
            />
          </div>
        </div>

        {sundayHint?.isSunday && sundayHint.message && (
          <div
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium',
              sundayHint.hasMeeting
                ? 'bg-info-container text-on-info-container border-info-border'
                : 'bg-warning-container text-on-warning-container border-warning-border'
            )}
          >
            <MaterialSymbol
              name={sundayHint.hasMeeting ? 'event_available' : 'info'}
              size={16}
              className="shrink-0"
            />
            <span>{sundayHint.message}</span>
          </div>
        )}

        {meetingFormat === 'online' ? (
          <Input
            label="Link da Transmissão"
            type="url"
            placeholder="https://zoom.us/..."
            value={onlineUrl}
            onChange={(e) => setOnlineUrl(e.target.value)}
            iconLeft={<MaterialSymbol name="videocam" size={20} className="text-primary" />}
          />
        ) : (
          <Input
            label="Local da Reunião"
            placeholder="Ex: Sede da Estaca, Sala do Sumo Conselho"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            iconLeft={<MaterialSymbol name="location_on" size={20} className="text-primary" />}
          />
        )}
      </div>

      {/* 2. ASSUNTOS DA REUNIÃO / PAUTA (SEMPRE ABERTO PARA AGENDAMENTO RÁPIDO) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
              <MaterialSymbol name="forum" size={20} />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-on-surface">
                2. Assuntos da Reunião ({minuteTopics.length})
              </h3>
              <p className="text-xs text-on-surface-variant">
                Adicione os pontos de pauta ou deliberações discutidas.
              </p>
            </div>
          </div>

          <SecondaryButton
            iconLeft="add"
            onClick={handleAddTopic}
            className="text-xs py-2 px-3.5 min-h-[44px] w-full sm:w-auto justify-center"
          >
            Adicionar Assunto
          </SecondaryButton>
        </div>

        {minuteTopics.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-1">
            Nenhum assunto específico registrado ainda.
          </p>
        ) : (
          <div className="space-y-3">
            {minuteTopics.map((topic, idx) => (
              <div
                key={topic.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">
                    Assunto #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTopic(idx)}
                    className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-lg text-error hover:bg-error-container/60 text-xs font-semibold cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <Input
                  label="Título do Assunto"
                  placeholder="Ex: Conferência de Estaca / Metas Missionárias..."
                  value={topic.title}
                  onChange={(e) => handleUpdateTopic(idx, 'title', e.target.value)}
                />

                <RichTextEditor
                  label="Conteúdo / Deliberações (opcional)"
                  placeholder="Registre os pontos discutidos, decisões e encaminhamentos..."
                  value={topic.discussion || ''}
                  onChange={(val) => handleUpdateTopic(idx, 'discussion', val)}
                  minRows={3}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. DIREÇÃO E ORAÇÕES */}
      <CollapsibleFormSection
        title="3. Direção e Orações"
        subtitle="Presidência, direção da reunião e orações de abertura e encerramento."
        icon="how_to_reg"
        isOpen={openSections.leadership}
        onToggle={() => toggleSection('leadership')}
        badgeLabel={leadershipCount > 0 ? `${leadershipCount}/4 definidos` : 'Opcional'}
        badgeVariant={leadershipCount > 0 ? 'info' : 'neutral'}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <CouncilMemberSearchInput
            label="Presidida por"
            value={presidedBy}
            onChange={(name) => setPresidedBy(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            priorityGroup="presidencia"
            placeholder="Pesquisar líder da presidência..."
          />

          <CouncilMemberSearchInput
            label="Dirigida por"
            value={conductedBy}
            onChange={(name) => setConductedBy(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar líder que dirigirá..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <CouncilMemberSearchInput
            label="Oração de Abertura"
            value={firstPrayer}
            onChange={(name) => setFirstPrayer(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar quem fará a oração..."
          />

          <CouncilMemberSearchInput
            label="Oração de Encerramento"
            value={closingPrayer}
            onChange={(name) => setClosingPrayer(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar quem fará o encerramento..."
          />
        </div>
      </CollapsibleFormSection>

      {/* 4. ENSINAMENTO DOUTRINÁRIO */}
      <CollapsibleFormSection
        title="4. Ensinamento Doutrinário"
        subtitle="Responsável e resumo da mensagem ou escrituras compartilhadas."
        icon="menu_book"
        isOpen={openSections.spiritual}
        onToggle={() => toggleSection('spiritual')}
        badgeLabel={hasSpiritualContent ? 'Preenchido' : 'Opcional'}
        badgeVariant={hasSpiritualContent ? 'info' : 'neutral'}
      >
        <CouncilMemberSearchInput
          label="Responsável pelo Ensinamento"
          value={spiritualMessageSpeaker}
          onChange={(name) => setSpiritualMessageSpeaker(name)}
          occupiedLeaders={occupiedLeaders}
          allMembers={allMembers}
          units={units}
          placeholder="Pesquisar líder ou membro responsável..."
        />

        <RichTextEditor
          label="Tema / Mensagem do Ensinamento"
          placeholder="Descreva o tema, referências de escrituras ou pontos ensinados..."
          value={spiritualMessage}
          onChange={setSpiritualMessage}
          minRows={3}
        />
      </CollapsibleFormSection>

      {/* 5. DESOBRIGAÇÕES (Vem antes de Apoios, como na Sacramental) */}
      <CollapsibleFormSection
        title={`5. Desobrigações (${callingsReleased.length})`}
        subtitle="Registre desobrigações e defina em quais unidades devem ser anunciadas."
        icon="person_remove"
        isOpen={openSections.releases}
        onToggle={() => toggleSection('releases')}
        badgeLabel={
          callingsReleased.length > 0
            ? `${callingsReleased.length} ${callingsReleased.length === 1 ? 'item' : 'itens'}`
            : releasesNote.trim()
            ? 'Com nota'
            : 'Opcional'
        }
        badgeVariant={callingsReleased.length > 0 || releasesNote.trim() ? 'warning' : 'neutral'}
        headerAction={
          <SecondaryButton
            iconLeft="add"
            onClick={handleAddRelease}
            className="text-xs py-2 px-3.5 min-h-[40px] w-full sm:w-auto justify-center"
          >
            Adicionar Desobrigação
          </SecondaryButton>
        }
      >
        <RichTextEditor
          label="Observações (opcional)"
          placeholder="Adicione uma observação sobre as desobrigações."
          value={releasesNote}
          onChange={setReleasesNote}
          minRows={2}
        />

        {callingsReleased.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-1">
            Nenhuma desobrigação cadastrada nesta reunião.
          </p>
        ) : (
          <div className="space-y-3 pt-1">
            {callingsReleased.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-on-warning-container bg-warning-container px-2.5 py-1 rounded-md">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateRelease(idx, 'gender', item.gender === 'F' ? 'M' : 'F')}
                      className={cn(
                        'inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                        item.gender === 'F'
                          ? 'bg-info-container text-on-info-container border-info-border'
                          : 'bg-neutral-container text-on-neutral-container border-outline-variant/60'
                      )}
                      title="Alternar tratamento (Irmão / Irmã)"
                    >
                      <MaterialSymbol name={item.gender === 'F' ? 'female' : 'male'} size={15} />
                      <span>{item.gender === 'F' ? 'Irmã' : 'Irmão'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRelease(idx)}
                    className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-lg text-error hover:bg-error-container/60 text-xs font-semibold cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CouncilMemberSearchInput
                    label="Pessoa"
                    value={item.personName}
                    onChange={(name, memberId, gender, uName) =>
                      handlePersonReleaseSelect(idx, name, memberId, gender, uName)
                    }
                    allMembers={allMembers}
                    occupiedLeaders={occupiedLeaders}
                    units={units}
                    placeholder="Pesquisar membro a ser desobrigado..."
                  />

                  <CouncilCallingSearchInput
                    label="Chamado a ser desobrigado"
                    placeholder="Pesquisar cargo da liderança ou digitar..."
                    value={item.callingName}
                    stakeId={stakeId}
                    priorityCallings={getMemberCurrentCallingsForRelease(stakeId, {
                      memberId: allMembers.find(
                        (m) =>
                          m.fullName.trim().toLowerCase() ===
                          (item.personName || '').trim().toLowerCase()
                      )?.id,
                      personName: item.personName,
                      unitId: allMembers.find(
                        (m) =>
                          m.fullName.trim().toLowerCase() ===
                          (item.personName || '').trim().toLowerCase()
                      )?.unitId,
                      occupiedLeaders,
                    })}
                    onChange={(name) => handleUpdateRelease(idx, 'callingName', name)}
                  />
                </div>

                <div className="pt-2 border-t border-outline-variant/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <MaterialSymbol name="campaign" size={16} className="text-management" />
                      <span>
                        Anunciar desobrigação nas unidades ({item.targetUnitIds?.length || 0} de {units.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllReleaseUnits(idx)}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 cursor-pointer"
                    >
                      {(item.targetUnitIds?.length || 0) === units.length
                        ? 'Desmarcar Todas'
                        : 'Todas as Unidades'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {units.map((u) => {
                      const isSelected = item.targetUnitIds?.includes(u.id);
                      return (
                        <button
                          key={`rel-u-${idx}-${u.id}`}
                          type="button"
                          onClick={() => handleToggleReleaseUnit(idx, u.id, u.name)}
                          className={cn(
                            'inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer select-none active:scale-95',
                            isSelected
                              ? 'bg-warning-container text-on-warning-container border border-warning-border font-semibold shadow-2xs'
                              : 'bg-surface text-on-surface border border-outline-variant/60 hover:bg-surface-container font-medium'
                          )}
                        >
                          <MaterialSymbol
                            name={isSelected ? 'check_circle' : 'add_circle'}
                            size={15}
                            className={isSelected ? 'text-on-warning-container' : 'text-on-surface-variant'}
                          />
                          <span>{u.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CollapsibleFormSection>

      {/* 6. APOIOS E MODO DE LEITURA */}
      <CollapsibleFormSection
        title={`6. Apoios (${callingsSustained.length})`}
        subtitle="Chamados propostos para apoio, designação e guia de leitura."
        icon="person_add"
        isOpen={openSections.sustainings}
        onToggle={() => toggleSection('sustainings')}
        badgeLabel={
          callingsSustained.length > 0
            ? `${callingsSustained.length} ${callingsSustained.length === 1 ? 'item' : 'itens'}`
            : sustainingsNote.trim()
            ? 'Com nota'
            : 'Opcional'
        }
        badgeVariant={callingsSustained.length > 0 || sustainingsNote.trim() ? 'info' : 'neutral'}
        headerAction={
          <SecondaryButton
            iconLeft="add"
            onClick={handleAddSustaining}
            className="text-xs py-2 px-3.5 min-h-[40px] w-full sm:w-auto justify-center"
          >
            Adicionar Apoio
          </SecondaryButton>
        }
      >
        <RichTextEditor
          label="Observações (opcional)"
          placeholder="Adicione uma observação sobre os apoios."
          value={sustainingsNote}
          onChange={setSustainingsNote}
          minRows={2}
        />

        {callingsSustained.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-1">
            Nenhum apoio cadastrado nesta reunião.
          </p>
        ) : (
          <div className="space-y-3 pt-1">
            {callingsSustained.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-on-info-container bg-info-container px-2.5 py-1 rounded-md">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateSustaining(idx, 'gender', item.gender === 'F' ? 'M' : 'F')}
                      className={cn(
                        'inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                        item.gender === 'F'
                          ? 'bg-info-container text-on-info-container border-info-border'
                          : 'bg-neutral-container text-on-neutral-container border-outline-variant/60'
                      )}
                      title="Alternar tratamento (Irmão / Irmã)"
                    >
                      <MaterialSymbol name={item.gender === 'F' ? 'female' : 'male'} size={15} />
                      <span>{item.gender === 'F' ? 'Irmã' : 'Irmão'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSustaining(idx)}
                    className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-lg text-error hover:bg-error-container/60 text-xs font-semibold cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CouncilMemberSearchInput
                    label="Pessoa"
                    value={item.personName}
                    onChange={(name, memberId, gender, uName) =>
                      handlePersonSustainingSelect(idx, name, memberId, gender, uName)
                    }
                    allMembers={allMembers}
                    occupiedLeaders={occupiedLeaders}
                    units={units}
                    placeholder="Pesquisar membro chamado..."
                  />

                  <CouncilCallingSearchInput
                    label="Chamado para o qual está sendo apoiado"
                    placeholder="Pesquisar cargo da liderança ou digitar..."
                    value={item.callingName}
                    stakeId={stakeId}
                    onChange={(name) => handleUpdateSustaining(idx, 'callingName', name)}
                  />
                </div>

                <CouncilMemberSearchInput
                  label="Responsável pela Designação"
                  value={item.responsibleLeaderName || ''}
                  onChange={(name) => handleUpdateSustaining(idx, 'responsibleLeaderName', name)}
                  occupiedLeaders={occupiedLeaders}
                  allMembers={allMembers}
                  units={units}
                  placeholder="Quem da Presidência ou Sumo..."
                />

                <div className="pt-2 border-t border-outline-variant/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <MaterialSymbol name="campaign" size={16} className="text-primary" />
                      <span>
                        Anunciar apoio nas unidades ({item.targetUnitIds?.length || 0} de {units.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllSustainingUnits(idx)}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 cursor-pointer"
                    >
                      {(item.targetUnitIds?.length || 0) === units.length
                        ? 'Desmarcar Todas'
                        : 'Todas as Unidades'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {units.map((u) => {
                      const isSelected = item.targetUnitIds?.includes(u.id);
                      return (
                        <button
                          key={`sus-u-${idx}-${u.id}`}
                          type="button"
                          onClick={() => handleToggleSustainingUnit(idx, u.id, u.name)}
                          className={cn(
                            'inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer select-none active:scale-95',
                            isSelected
                              ? 'bg-info-container text-on-info-container border border-info-border font-semibold shadow-2xs'
                              : 'bg-surface text-on-surface border border-outline-variant/60 hover:bg-surface-container font-medium'
                          )}
                        >
                          <MaterialSymbol
                            name={isSelected ? 'check_circle' : 'add_circle'}
                            size={15}
                            className={isSelected ? 'text-on-info-container' : 'text-on-surface-variant'}
                          />
                          <span>{u.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/40 bg-surface-container-low/70 mt-2">
          <Switch
            checked={!simplifiedAffairs}
            onChange={(e) => setSimplifiedAffairs(!e.target.checked)}
            label="Modo Completo na Ata"
            description={
              !simplifiedAffairs
                ? 'Exibe o texto oficial completo de apoio e desobrigação para leitura.'
                : 'Exibe apenas nome e chamado no formato resumido.'
            }
          />
        </div>
      </CollapsibleFormSection>

      {/* 7. ANÚNCIOS DA ESTACA */}
      <CollapsibleFormSection
        title="7. Anúncios da Estaca"
        subtitle="Comunicados, datas e avisos gerais para o conselho."
        icon="campaign"
        isOpen={openSections.announcements}
        onToggle={() => toggleSection('announcements')}
        badgeLabel={hasAnnouncementsContent ? 'Preenchido' : 'Opcional'}
        badgeVariant={hasAnnouncementsContent ? 'info' : 'neutral'}
      >
        <RichTextEditor
          value={announcementsText}
          onChange={setAnnouncementsText}
          placeholder="Digite os anúncios e comunicados da Estaca (use negrito, marcadores ou listas à vontade)..."
          minRows={3}
        />
      </CollapsibleFormSection>

      {/* 8. FREQUÊNCIA DOS LÍDERES */}
      <CollapsibleFormSection
        title="8. Presença dos Líderes na Reunião"
        subtitle="Marque os membros da Presidência e do Sumo Conselho presentes."
        icon="fact_check"
        isOpen={openSections.attendance}
        onToggle={() => toggleSection('attendance')}
        badgeLabel={
          attendeeMemberIds.length > 0
            ? `${attendeeMemberIds.length}/${occupiedLeaders.length} presentes`
            : 'Opcional'
        }
        badgeVariant={attendeeMemberIds.length > 0 ? 'success' : 'neutral'}
        headerAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="min-h-[38px] px-3 rounded-xl text-xs font-bold text-on-info-container bg-info-container hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              Marcar Todos
            </button>
            <button
              type="button"
              onClick={handleClearAllPresent}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-on-surface-variant bg-surface-container-low hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Limpar
            </button>
          </div>
        }
      >
        <div className="text-xs font-semibold text-on-info-container bg-info-container px-3 py-1.5 rounded-xl border border-info-border w-fit">
          {attendeeMemberIds.length} de {occupiedLeaders.length} presentes
          {occupiedLeaders.length > 0 && (
            <span className="font-normal opacity-85 ml-1">
              ({Math.round((attendeeMemberIds.length / occupiedLeaders.length) * 100)}%)
            </span>
          )}
        </div>

        <div className="space-y-4">
          {renderLeaderChecklistGroup('Presidência da Estaca', presidencyLeaders)}
          {renderLeaderChecklistGroup('Sumo Conselho', councilLeaders)}
        </div>
      </CollapsibleFormSection>

      {/* 9. NOTAS GERAIS */}
      <CollapsibleFormSection
        title="9. Anotações Gerais"
        subtitle="Lembretes internos e observações para a próxima reunião."
        icon="notes"
        isOpen={openSections.notes}
        onToggle={() => toggleSection('notes')}
        badgeLabel={hasNotesContent ? 'Preenchido' : 'Opcional'}
        badgeVariant={hasNotesContent ? 'info' : 'neutral'}
      >
        <RichTextEditor
          placeholder="Anotações gerais e lembretes para a próxima reunião..."
          value={notes}
          onChange={setNotes}
          minRows={2}
        />
      </CollapsibleFormSection>

      {/* BARRA DE AÇÕES FIXA NO FLUXO AO FINAL DO FORMULÁRIO */}
      <div className="pt-5 pb-2 border-t border-outline-variant/30 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
        {isEditing && onDelete ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="px-4 py-2.5 min-h-[44px] text-sm sm:text-base font-bold text-error hover:bg-error-container/70 rounded-xl transition-colors cursor-pointer select-none w-full sm:w-auto text-center"
          >
            Excluir reunião
          </button>
        ) : (
          <div className="hidden sm:block" />
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <SecondaryButton
            onClick={handleCancelClick}
            disabled={isLoading}
            className="text-sm sm:text-base font-bold min-h-[44px] px-5 py-2.5 justify-center w-full sm:w-auto"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            iconLeft="check"
            onClick={handleSave}
            isLoading={isLoading}
            className="text-sm sm:text-base font-bold min-h-[44px] px-6 py-2.5 justify-center w-full sm:w-auto"
          >
            Salvar
          </PrimaryButton>
        </div>
      </div>

      {/* Confirmação de exclusão */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Excluir reunião do Sumo Conselho?"
        description="Esta ação remove permanentemente esta ata e seus registros. Deseja continuar?"
        confirmText="Excluir"
        isDestructive
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (initialMeeting?.id && onDelete) {
            onDelete(initialMeeting.id);
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      {/* Confirmação de descarte de alterações não salvas */}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Descartar alterações não salvas?"
        description="Você fez alterações nesta ata que ainda não foram salvas. Deseja sair sem salvar?"
        confirmText="Descartar alterações"
        cancelText="Continuar editando"
        isDestructive
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onCancel();
        }}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </div>
  );
}

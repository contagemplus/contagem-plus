'use client';

import React, { useEffect, useId, useMemo, useRef, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  FilterChip,
  IconBadge,
  IconButton,
  Input,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StatusChip,
  TextArea,
  toast,
} from '@/components/design-system';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import { HymnSelector } from '@/components/unit/hymn-selector';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useLayoutControls } from '@/components/layout/layout-context';
import {
  CONFERENCE_AUTHORITY_ROLE_OPTIONS,
  deleteStakeConferenceSession,
  getStakeConferenceDetail,
  updateStakeConferenceSession,
} from '@/lib/services/stake-conferences';
import { getCouncilPotentialAttendees } from '@/lib/services/stake-council';
import { db } from '@/lib/storage';
import type {
  MelchizedekOrdinationCandidate,
  StakeConferenceSession,
  StakeConferenceSessionType,
  StakeConferenceSpeakerItem,
  StakeOfficerRelease,
  StakeOfficerSustaining,
} from '@/lib/types';

const OPENING_ORGANIZATIONS = [
  'Rapazes',
  'Moças',
  'Jovens Adultos',
  'Primária',
  'Sociedade de Socorro',
  'Quórum de Élderes',
  'Coral da Estaca',
] as const;

export default function EditConferenceSessionMinutePage({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;
  const sessionId = resolvedParams.sessionId;

  const { stake, units: stakeUnits } = useStakeScope();
  const { registerNavigationGuard, unregisterNavigationGuard } = useLayoutControls();
  const leadersDatalistId = useId();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Confirmações seguras
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const [pendingDraftConfirmOpen, setPendingDraftConfirmOpen] = useState(false);

  // Etapa ativa para destaque na barra de salto rápido
  const [activeJumpSection, setActiveJumpSection] = useState<string>('sec-info');

  // ==========================================
  // CAMPOS DO FORMULÁRIO
  // ==========================================

  // 1. Informações Gerais
  const [title, setTitle] = useState('');
  const [sessionType, setSessionType] = useState<StakeConferenceSessionType>('general_session');
  const [dateIso, setDateIso] = useState('');
  const [startTime, setStartTime] = useState('');
  const [location, setLocation] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [presidingAuthority, setPresidingAuthority] = useState('');
  const [presidingAuthorityRole, setPresidingAuthorityRole] = useState('Setenta de Área');
  const [conductingLeader, setConductingLeader] = useState('');
  const [conductingLeaderRole, setConductingLeaderRole] = useState('Presidente da Estaca');
  const [theme, setTheme] = useState('');
  const [scripture, setScripture] = useState('');
  const [description, setDescription] = useState('');
  const [activityTheme, setActivityTheme] = useState('');
  const [responsibleOrganizations, setResponsibleOrganizations] = useState<string[]>([]);

  // 2. Músicos, Prelúdio e Abertura
  const [preludeMusic, setPreludeMusic] = useState('');
  const [chorister, setChorister] = useState('');
  const [organist, setOrganist] = useState('');
  const [signLanguageInterpreter, setSignLanguageInterpreter] = useState('');
  const [welcomeAndAnnouncements, setWelcomeAndAnnouncements] = useState('');
  const [openingHymnTitle, setOpeningHymnTitle] = useState('');
  const [openingHymnNumber, setOpeningHymnNumber] = useState<number | undefined>();
  const [openingPrayer, setOpeningPrayer] = useState('');

  // 3. Assuntos da Estaca e Apoios
  const [hasStakeAffairs, setHasStakeAffairs] = useState(true);
  const [generalOfficersSustained, setGeneralOfficersSustained] = useState(true);
  const [stakeOfficersSustained, setStakeOfficersSustained] = useState(true);
  const [melchizedekOrdinations, setMelchizedekOrdinations] = useState<
    MelchizedekOrdinationCandidate[]
  >([]);
  const [stakeReleases, setStakeReleases] = useState<StakeOfficerRelease[]>([]);
  const [stakeSustainings, setStakeSustainings] = useState<StakeOfficerSustaining[]>([]);

  // Rascunhos + edição inline da seção 3
  const [tempMelchName, setTempMelchName] = useState('');
  const [tempMelchOffice, setTempMelchOffice] = useState<'elder' | 'high_priest'>('elder');
  const [tempMelchUnit, setTempMelchUnit] = useState('');
  const [editingMelchId, setEditingMelchId] = useState<string | null>(null);

  const [tempRelPerson, setTempRelPerson] = useState('');
  const [tempRelCalling, setTempRelCalling] = useState('');
  const [editingRelId, setEditingRelId] = useState<string | null>(null);

  const [tempSustPerson, setTempSustPerson] = useState('');
  const [tempSustCalling, setTempSustCalling] = useState('');
  const [editingSustId, setEditingSustId] = useState<string | null>(null);

  // 4. Mensagens do Evangelho e Hino Intermediário
  const [speakersList, setSpeakersList] = useState<StakeConferenceSpeakerItem[]>([]);
  const [intermediateHymnTitle, setIntermediateHymnTitle] = useState('');
  const [intermediateHymnNumber, setIntermediateHymnNumber] = useState<number | undefined>();
  const [intermediateHymnType, setIntermediateHymnType] = useState<
    'congregation' | 'choir' | 'special'
  >('congregation');
  const [intermediatePerformer, setIntermediatePerformer] = useState('');

  // Rascunho + edição inline de orador
  const [tempSpeakerName, setTempSpeakerName] = useState('');
  const [tempSpeakerRole, setTempSpeakerRole] = useState('');
  const [tempSpeakerTopic, setTempSpeakerTopic] = useState('');
  const [tempSpeakerTime, setTempSpeakerTime] = useState('10 min');
  const [tempSpeakerBlock, setTempSpeakerBlock] = useState<'first' | 'second'>('first');
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);

  // 5. Encerramento e Notas
  const [closingHymnTitle, setClosingHymnTitle] = useState('');
  const [closingHymnNumber, setClosingHymnNumber] = useState<number | undefined>();
  const [closingPrayer, setClosingPrayer] = useState('');
  const [postludeMusic, setPostludeMusic] = useState('');
  const [minuteNotes, setMinuteNotes] = useState('');

  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const hydratedSessionIdRef = useRef<string>('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const detail = useMemo(() => {
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId]);

  const conference = detail?.conference;

  const session = useMemo(() => {
    if (!mounted || !sessionId) return null;
    return db.getStakeConferenceSession(sessionId) || null;
  }, [mounted, sessionId]);

  const activeUnits = useMemo(() => {
    if (!mounted) return [];
    const base =
      stakeUnits && stakeUnits.length > 0 ? stakeUnits : db.getUnitsByStake(stakeId);
    return base
      .filter((u) => u.active !== false)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [mounted, stakeUnits, stakeId]);

  const potentialLeaders = useMemo(() => {
    if (!mounted) return [];
    return getCouncilPotentialAttendees(conference?.stakeId || stakeId);
  }, [mounted, conference?.stakeId, stakeId]);

  // Serializador para detecção de alterações não salvas (isDirty)
  const currentSnapshot = useMemo(() => {
    return JSON.stringify({
      title,
      sessionType,
      dateIso,
      startTime,
      location,
      onlineUrl,
      presidingAuthority,
      presidingAuthorityRole,
      conductingLeader,
      conductingLeaderRole,
      theme,
      scripture,
      description,
      activityTheme,
      responsibleOrganizations,
      preludeMusic,
      chorister,
      organist,
      signLanguageInterpreter,
      welcomeAndAnnouncements,
      openingHymnTitle,
      openingHymnNumber: openingHymnNumber ?? null,
      openingPrayer,
      hasStakeAffairs,
      generalOfficersSustained,
      stakeOfficersSustained,
      melchizedekOrdinations,
      stakeReleases,
      stakeSustainings,
      speakersList,
      intermediateHymnTitle,
      intermediateHymnNumber: intermediateHymnNumber ?? null,
      intermediateHymnType,
      intermediatePerformer,
      closingHymnTitle,
      closingHymnNumber: closingHymnNumber ?? null,
      closingPrayer,
      postludeMusic,
      minuteNotes,
    });
  }, [
    title,
    sessionType,
    dateIso,
    startTime,
    location,
    onlineUrl,
    presidingAuthority,
    presidingAuthorityRole,
    conductingLeader,
    conductingLeaderRole,
    theme,
    scripture,
    description,
    activityTheme,
    responsibleOrganizations,
    preludeMusic,
    chorister,
    organist,
    signLanguageInterpreter,
    welcomeAndAnnouncements,
    openingHymnTitle,
    openingHymnNumber,
    openingPrayer,
    hasStakeAffairs,
    generalOfficersSustained,
    stakeOfficersSustained,
    melchizedekOrdinations,
    stakeReleases,
    stakeSustainings,
    speakersList,
    intermediateHymnTitle,
    intermediateHymnNumber,
    intermediateHymnType,
    intermediatePerformer,
    closingHymnTitle,
    closingHymnNumber,
    closingPrayer,
    postludeMusic,
    minuteNotes,
  ]);

  // Hidrata formulário uma única vez por sessão carregada
  useEffect(() => {
    if (!session || hydratedSessionIdRef.current === session.id) return;
    hydratedSessionIdRef.current = session.id;

    const initialType = session.type || 'general_session';
    const initialTitle = session.title || '';
    const initialDate = session.date || '';
    const initialTime = session.startTime || '';
    const initialLocation = session.location || 'Capela da Sede da Estaca';
    const initialOnlineUrl = session.onlineUrl || '';
    const initialPresiding =
      session.presidingAuthority || conference?.presidingAuthority || 'Presidente da Estaca';
    const initialPresidingRole =
      session.presidingAuthorityRole || conference?.presidingAuthorityRole || 'Setenta de Área';
    const initialConducting = session.conductingLeader || 'Presidente da Estaca';
    const initialConductingRole = session.conductingLeaderRole || 'Presidência da Estaca';
    const initialTheme = session.theme || conference?.theme || '';
    const initialScripture = session.scripture || conference?.scripture || '';
    const initialDesc = session.description || '';
    const initialActivityTheme = session.activityTheme || '';
    const initialRespOrgs = session.responsibleOrganizations || [];

    const initialPrelude = session.preludeMusic || '';
    const initialChorister = session.chorister || '';
    const initialOrganist = session.organist || '';
    const initialSign = session.signLanguageInterpreter || '';
    const initialWelcome = session.welcomeAndAnnouncements || '';
    const initialOpenHymnTitle = session.openingHymnTitle || '';
    const initialOpenHymnNum = session.openingHymnNumber;
    const initialOpenPrayer = session.openingPrayer || '';

    const initialHasAffairs =
      session.hasStakeAffairs ??
      (initialType === 'general_session' || initialType === 'leadership_session');
    const initialGenSust = session.generalOfficersSustained ?? true;
    const initialStakeSust = session.stakeOfficersSustained ?? true;
    const initialMelch = session.melchizedekOrdinations || [];
    const initialReleases = session.stakeReleases || [];
    const initialSustainings = session.stakeSustainings || [];

    let initialSpeakers: StakeConferenceSpeakerItem[] = [];
    if (session.speakersList && session.speakersList.length > 0) {
      initialSpeakers = session.speakersList;
    } else {
      const rawSpeakers = db.getStakeConferenceSessionSpeakers(session.id);
      initialSpeakers = rawSpeakers.map((s, idx) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        topic: s.topic,
        expectedTime: '10 min',
        block: idx === 0 ? 'first' : 'second',
      }));
    }

    const initialInterTitle = session.intermediateHymnTitle || '';
    const initialInterNum = session.intermediateHymnNumber;
    const initialInterType = session.intermediateHymnType || 'congregation';
    const initialInterPerf = session.intermediatePerformer || '';

    const initialCloseTitle = session.closingHymnTitle || '';
    const initialCloseNum = session.closingHymnNumber;
    const initialClosePrayer = session.closingPrayer || '';
    const initialPostlude = session.postludeMusic || '';
    const initialNotes = session.minuteNotes || '';

    setTitle(initialTitle);
    setSessionType(initialType);
    setDateIso(initialDate);
    setStartTime(initialTime);
    setLocation(initialLocation);
    setOnlineUrl(initialOnlineUrl);
    setPresidingAuthority(initialPresiding);
    setPresidingAuthorityRole(initialPresidingRole);
    setConductingLeader(initialConducting);
    setConductingLeaderRole(initialConductingRole);
    setTheme(initialTheme);
    setScripture(initialScripture);
    setDescription(initialDesc);
    setActivityTheme(initialActivityTheme);
    setResponsibleOrganizations(initialRespOrgs);

    setPreludeMusic(initialPrelude);
    setChorister(initialChorister);
    setOrganist(initialOrganist);
    setSignLanguageInterpreter(initialSign);
    setWelcomeAndAnnouncements(initialWelcome);
    setOpeningHymnTitle(initialOpenHymnTitle);
    setOpeningHymnNumber(initialOpenHymnNum);
    setOpeningPrayer(initialOpenPrayer);

    setHasStakeAffairs(initialHasAffairs);
    setGeneralOfficersSustained(initialGenSust);
    setStakeOfficersSustained(initialStakeSust);
    setMelchizedekOrdinations(initialMelch);
    setStakeReleases(initialReleases);
    setStakeSustainings(initialSustainings);

    setSpeakersList(initialSpeakers);
    setIntermediateHymnTitle(initialInterTitle);
    setIntermediateHymnNumber(initialInterNum);
    setIntermediateHymnType(initialInterType);
    setIntermediatePerformer(initialInterPerf);

    setClosingHymnTitle(initialCloseTitle);
    setClosingHymnNumber(initialCloseNum);
    setClosingPrayer(initialClosePrayer);
    setPostludeMusic(initialPostlude);
    setMinuteNotes(initialNotes);

    setInitialSnapshot(JSON.stringify({
      title: initialTitle,
      sessionType: initialType,
      dateIso: initialDate,
      startTime: initialTime,
      location: initialLocation,
      onlineUrl: initialOnlineUrl,
      presidingAuthority: initialPresiding,
      presidingAuthorityRole: initialPresidingRole,
      conductingLeader: initialConducting,
      conductingLeaderRole: initialConductingRole,
      theme: initialTheme,
      scripture: initialScripture,
      description: initialDesc,
      activityTheme: initialActivityTheme,
      responsibleOrganizations: initialRespOrgs,
      preludeMusic: initialPrelude,
      chorister: initialChorister,
      organist: initialOrganist,
      signLanguageInterpreter: initialSign,
      welcomeAndAnnouncements: initialWelcome,
      openingHymnTitle: initialOpenHymnTitle,
      openingHymnNumber: initialOpenHymnNum ?? null,
      openingPrayer: initialOpenPrayer,
      hasStakeAffairs: initialHasAffairs,
      generalOfficersSustained: initialGenSust,
      stakeOfficersSustained: initialStakeSust,
      melchizedekOrdinations: initialMelch,
      stakeReleases: initialReleases,
      stakeSustainings: initialSustainings,
      speakersList: initialSpeakers,
      intermediateHymnTitle: initialInterTitle,
      intermediateHymnNumber: initialInterNum ?? null,
      intermediateHymnType: initialInterType,
      intermediatePerformer: initialInterPerf,
      closingHymnTitle: initialCloseTitle,
      closingHymnNumber: initialCloseNum ?? null,
      closingPrayer: initialClosePrayer,
      postludeMusic: initialPostlude,
      minuteNotes: initialNotes,
    }));
  }, [session, conference]);

  const hasPendingInlineDrafts = Boolean(
    tempSpeakerName.trim() ||
      tempMelchName.trim() ||
      tempRelPerson.trim() ||
      tempSustPerson.trim()
  );

  const isDirty = useMemo(() => {
    if (!initialSnapshot) return false;
    return currentSnapshot !== initialSnapshot || hasPendingInlineDrafts;
  }, [currentSnapshot, initialSnapshot, hasPendingInlineDrafts]);

  // Proteção de saída com alterações não salvas
  useEffect(() => {
    if (!isDirty) {
      unregisterNavigationGuard();
      return;
    }

    registerNavigationGuard((href: string) => {
      setPendingNavHref(href);
      return false;
    });

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unregisterNavigationGuard();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty, registerNavigationGuard, unregisterNavigationGuard]);

  const viewHref = `/estaca/sumo/conferencias/${conferenceId}/sessao/${sessionId}`;

  const jumpToSection = (sectionId: string) => {
    setActiveJumpSection(sectionId);
    if (typeof document !== 'undefined') {
      document.getElementById(sectionId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  // ==========================================
  // HANDLERS DE LISTAS (ADICIONAR / EDITAR / REORDENAR / REMOVER)
  // ==========================================

  const toggleResponsibleOrg = (org: string) => {
    setResponsibleOrganizations((prev) =>
      prev.includes(org) ? prev.filter((item) => item !== org) : [...prev, org]
    );
  };

  const commitTempMelch = (): MelchizedekOrdinationCandidate[] => {
    if (!tempMelchName.trim()) return melchizedekOrdinations;
    const officeLabel = tempMelchOffice === 'high_priest' ? 'Sumo Sacerdote' : 'Élder';
    if (editingMelchId) {
      const next = melchizedekOrdinations.map((c) =>
        c.id === editingMelchId
          ? {
              ...c,
              name: tempMelchName.trim(),
              office: officeLabel,
              unitName: tempMelchUnit.trim() || undefined,
            }
          : c
      );
      setMelchizedekOrdinations(next);
      setEditingMelchId(null);
      setTempMelchName('');
      setTempMelchUnit('');
      return next;
    }
    const newCand: MelchizedekOrdinationCandidate = {
      id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: tempMelchName.trim(),
      office: officeLabel,
      unitName: tempMelchUnit.trim() || undefined,
      sustained: true,
    };
    const next = [...melchizedekOrdinations, newCand];
    setMelchizedekOrdinations(next);
    setTempMelchName('');
    setTempMelchUnit('');
    return next;
  };

  const handleSaveMelchCandidate = () => {
    if (!tempMelchName.trim()) {
      toast.error('Informe o nome do irmão a ser ordenado.');
      return;
    }
    const wasEditing = Boolean(editingMelchId);
    commitTempMelch();
    toast.success(
      wasEditing ? 'Candidato atualizado.' : 'Candidato ao Sacerdócio de Melquisedeque adicionado.'
    );
  };

  const handleEditMelchCandidate = (cand: MelchizedekOrdinationCandidate) => {
    setEditingMelchId(cand.id);
    setTempMelchName(cand.name);
    setTempMelchOffice(
      cand.office === 'Sumo Sacerdote' || cand.office === 'high_priest'
        ? 'high_priest'
        : 'elder'
    );
    setTempMelchUnit(cand.unitName || '');
  };

  const commitTempRelease = (): StakeOfficerRelease[] => {
    if (!tempRelPerson.trim() || !tempRelCalling.trim()) return stakeReleases;
    if (editingRelId) {
      const next = stakeReleases.map((r) =>
        r.id === editingRelId
          ? { ...r, name: tempRelPerson.trim(), calling: tempRelCalling.trim() }
          : r
      );
      setStakeReleases(next);
      setEditingRelId(null);
      setTempRelPerson('');
      setTempRelCalling('');
      return next;
    }
    const newRel: StakeOfficerRelease = {
      id: `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: tempRelPerson.trim(),
      calling: tempRelCalling.trim(),
      voteOfThanks: true,
    };
    const next = [...stakeReleases, newRel];
    setStakeReleases(next);
    setTempRelPerson('');
    setTempRelCalling('');
    return next;
  };

  const handleSaveRelease = () => {
    if (!tempRelPerson.trim() || !tempRelCalling.trim()) {
      toast.error('Informe o nome e o chamado desobrigado.');
      return;
    }
    const wasEditing = Boolean(editingRelId);
    commitTempRelease();
    toast.success(wasEditing ? 'Desobrigação atualizada.' : 'Desobrigação adicionada.');
  };

  const handleEditRelease = (rel: StakeOfficerRelease) => {
    setEditingRelId(rel.id);
    setTempRelPerson(rel.name);
    setTempRelCalling(rel.calling);
  };

  const commitTempSustaining = (): StakeOfficerSustaining[] => {
    if (!tempSustPerson.trim() || !tempSustCalling.trim()) return stakeSustainings;
    if (editingSustId) {
      const next = stakeSustainings.map((s) =>
        s.id === editingSustId
          ? { ...s, name: tempSustPerson.trim(), calling: tempSustCalling.trim() }
          : s
      );
      setStakeSustainings(next);
      setEditingSustId(null);
      setTempSustPerson('');
      setTempSustCalling('');
      return next;
    }
    const newSust: StakeOfficerSustaining = {
      id: `sust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: tempSustPerson.trim(),
      calling: tempSustCalling.trim(),
      sustained: true,
    };
    const next = [...stakeSustainings, newSust];
    setStakeSustainings(next);
    setTempSustPerson('');
    setTempSustCalling('');
    return next;
  };

  const handleSaveSustaining = () => {
    if (!tempSustPerson.trim() || !tempSustCalling.trim()) {
      toast.error('Informe o nome e o chamado apoiado.');
      return;
    }
    const wasEditing = Boolean(editingSustId);
    commitTempSustaining();
    toast.success(wasEditing ? 'Apoio atualizado.' : 'Novo apoio adicionado.');
  };

  const handleEditSustaining = (sust: StakeOfficerSustaining) => {
    setEditingSustId(sust.id);
    setTempSustPerson(sust.name);
    setTempSustCalling(sust.calling);
  };

  const commitTempSpeaker = (): StakeConferenceSpeakerItem[] => {
    if (!tempSpeakerName.trim()) return speakersList;
    if (editingSpeakerId) {
      const next = speakersList.map((s) =>
        s.id === editingSpeakerId
          ? {
              ...s,
              name: tempSpeakerName.trim(),
              role: tempSpeakerRole.trim() || undefined,
              topic: tempSpeakerTopic.trim() || undefined,
              expectedTime: tempSpeakerTime.trim() || undefined,
              block: tempSpeakerBlock,
            }
          : s
      );
      setSpeakersList(next);
      setEditingSpeakerId(null);
      setTempSpeakerName('');
      setTempSpeakerRole('');
      setTempSpeakerTopic('');
      setTempSpeakerTime('10 min');
      return next;
    }
    const newSp: StakeConferenceSpeakerItem = {
      id: `spk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: tempSpeakerName.trim(),
      role: tempSpeakerRole.trim() || undefined,
      topic: tempSpeakerTopic.trim() || undefined,
      expectedTime: tempSpeakerTime.trim() || undefined,
      block: tempSpeakerBlock,
    };
    const next = [...speakersList, newSp];
    setSpeakersList(next);
    setTempSpeakerName('');
    setTempSpeakerRole('');
    setTempSpeakerTopic('');
    setTempSpeakerTime('10 min');
    return next;
  };

  const handleSaveSpeaker = () => {
    if (!tempSpeakerName.trim()) {
      toast.error('Informe o nome do orador.');
      return;
    }
    const wasEditing = Boolean(editingSpeakerId);
    commitTempSpeaker();
    toast.success(wasEditing ? 'Orador atualizado.' : 'Orador adicionado à ata.');
  };

  const handleEditSpeaker = (spk: StakeConferenceSpeakerItem) => {
    setEditingSpeakerId(spk.id);
    setTempSpeakerName(spk.name);
    setTempSpeakerRole(spk.role || '');
    setTempSpeakerTopic(spk.topic || '');
    setTempSpeakerTime(spk.expectedTime || '10 min');
    setTempSpeakerBlock(spk.block === 'second' ? 'second' : 'first');
  };

  const moveSpeaker = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= speakersList.length) return;
    const copy = [...speakersList];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setSpeakersList(copy);
  };

  // ==========================================
  // SALVAMENTO & EXCLUSÃO
  // ==========================================

  const performSave = (includePendingDrafts: boolean) => {
    if (!session) return;
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      toast.error('Informe o título e uma data válida para a sessão.');
      return;
    }

    setIsSaving(true);
    try {
      const finalMelch = includePendingDrafts ? commitTempMelch() : melchizedekOrdinations;
      const finalReleases = includePendingDrafts ? commitTempRelease() : stakeReleases;
      const finalSustainings = includePendingDrafts
        ? commitTempSustaining()
        : stakeSustainings;
      const finalSpeakers = includePendingDrafts ? commitTempSpeaker() : speakersList;

      const updatedSession: StakeConferenceSession = {
        ...session,
        type: sessionType,
        title: title.trim() || session.title,
        date: dateIso,
        startTime: startTime.trim(),
        location: location.trim() || 'Capela da Sede da Estaca',
        onlineUrl: onlineUrl.trim(),
        presidingAuthority: presidingAuthority.trim(),
        presidingAuthorityRole: presidingAuthorityRole.trim(),
        conductingLeader: conductingLeader.trim(),
        conductingLeaderRole: conductingLeaderRole.trim(),
        theme: theme.trim(),
        scripture: scripture.trim(),
        description: description.trim(),
        activityTheme: activityTheme.trim(),
        responsibleOrganizations,

        preludeMusic: preludeMusic.trim(),
        chorister: chorister.trim(),
        organist: organist.trim(),
        signLanguageInterpreter: signLanguageInterpreter.trim(),
        welcomeAndAnnouncements: welcomeAndAnnouncements.trim(),
        openingHymnTitle: openingHymnTitle.trim(),
        openingHymnNumber,
        openingPrayer: openingPrayer.trim(),

        hasStakeAffairs,
        generalOfficersSustained,
        stakeOfficersSustained,
        melchizedekOrdinations: finalMelch,
        stakeReleases: finalReleases,
        stakeSustainings: finalSustainings,

        speakersList: finalSpeakers,
        intermediateHymnTitle: intermediateHymnTitle.trim(),
        intermediateHymnNumber,
        intermediateHymnType,
        intermediatePerformer:
          intermediateHymnType === 'congregation' ? '' : intermediatePerformer.trim(),

        closingHymnTitle: closingHymnTitle.trim(),
        closingHymnNumber,
        closingPrayer: closingPrayer.trim(),
        postludeMusic: postludeMusic.trim(),
        minuteNotes: minuteNotes.trim(),
      };

      updateStakeConferenceSession(updatedSession);
      unregisterNavigationGuard();
      toast.success('Ata oficial da sessão salva com sucesso!');
      router.push(viewHref);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar ata da sessão.';
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (hasPendingInlineDrafts) {
      setPendingDraftConfirmOpen(true);
      return;
    }
    performSave(false);
  };

  const handleDeleteSession = () => {
    try {
      deleteStakeConferenceSession(sessionId);
      unregisterNavigationGuard();
      toast.success('Sessão excluída com sucesso.');
      router.push(`/estaca/sumo/conferencias/${conferenceId}`);
    } catch {
      toast.error('Erro ao excluir sessão.');
    }
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setPendingNavHref(viewHref);
    } else {
      router.push(viewHref);
    }
  };

  if (!mounted) {
    return (
      <CouncilEditGuard cardId="conferencias" backHref={viewHref}>
        <div className="flex flex-col pb-8 gap-3.5 w-full max-w-4xl mx-auto">
          <div className="pt-1">
            <BackButton href={viewHref} />
          </div>
          <RouteLoadingView title="Carregando editor da ata..." variant="detail" />
        </div>
      </CouncilEditGuard>
    );
  }

  if (!conference || !session) {
    return (
      <CouncilEditGuard cardId="conferencias" backHref={`/estaca/sumo/conferencias/${conferenceId}`}>
        <div className="flex flex-col pb-8 gap-3.5 w-full max-w-4xl mx-auto">
          <div className="pt-1">
            <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
          </div>
          <EmptyState
            icon="event_busy"
            title="Sessão não encontrada"
            description="Não foi possível localizar esta sessão para edição."
            action={
              <PrimaryButton
                type="button"
                onClick={() => router.push(`/estaca/sumo/conferencias/${conferenceId}`)}
                iconLeft="arrow_back"
              >
                Voltar para Conferência
              </PrimaryButton>
            }
          />
        </div>
      </CouncilEditGuard>
    );
  }

  const jumpSteps = [
    { id: 'sec-info', label: '1. Informações' },
    { id: 'sec-opening', label: '2. Abertura' },
    { id: 'sec-affairs', label: '3. Assuntos' },
    { id: 'sec-messages', label: '4. Mensagens' },
    { id: 'sec-closing', label: '5. Encerramento' },
  ];

  return (
    <CouncilEditGuard cardId="conferencias" backHref={viewHref}>
      <div className="flex flex-col pb-10 gap-4 w-full max-w-4xl mx-auto min-w-0">
        {/* Botão Voltar */}
        <div className="pt-1">
          <BackButton
            href={viewHref}
            onClick={(e) => {
              if (isDirty) {
                e.preventDefault();
                setPendingNavHref(viewHref);
              }
            }}
          />
        </div>

        {/* Cabeçalho */}
        <header className="pb-3 border-b border-outline-variant/30 space-y-1">
          <span className="typography-caption font-bold uppercase tracking-wider text-management block truncate">
            {conference.title}
          </span>
          <h1 className="typography-headline text-on-surface">
            Editar Ata · {session.title}
          </h1>
          <p className="typography-body-sm text-on-surface-variant">
            Preencha os oficiais, hinos, oradores, apoios e observações desta sessão.
          </p>
        </header>

        {/* Navegação rápida entre seções */}
        <nav
          aria-label="Navegação rápida das seções da ata"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          {jumpSteps.map((step) => (
            <FilterChip
              key={step.id}
              label={step.label}
              isSelected={activeJumpSection === step.id}
              onClick={() => jumpToSection(step.id)}
              className="min-h-[44px]"
            />
          ))}
        </nav>

        <datalist id={leadersDatalistId}>
          {potentialLeaders.map((leader) => (
            <option key={leader.memberId} value={leader.name} />
          ))}
        </datalist>

        {/* SEÇÃO 1: INFORMAÇÕES GERAIS */}
        <section id="sec-info" className="scroll-mt-20">
          <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
              <IconBadge icon="info" variant="management" size="sm" />
              <h2 className="typography-title text-on-surface font-bold">
                1. Informações e Oficiais
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Título da Sessão"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Sessão Geral, Sessão de Liderança"
              />

              <Select
                label="Tipo de Sessão"
                value={sessionType}
                onChange={(e) =>
                  setSessionType(e.target.value as StakeConferenceSessionType)
                }
                options={[
                  { value: 'general_session', label: 'Sessão Geral (Domingo)' },
                  { value: 'adult_session', label: 'Sessão para Adultos (Sábado)' },
                  { value: 'leadership_session', label: 'Sessão de Liderança (Sábado)' },
                  { value: 'youth_session', label: 'Sessão dos Jovens (Sábado)' },
                  { value: 'opening_event', label: 'Atividade de Abertura (Sexta)' },
                  { value: 'custom', label: 'Outra / Sessão Personalizada' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Data"
                type="date"
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
              />

              <Input
                label="Horário de Início"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Local da Sessão"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />

              <Input
                label="Link da Transmissão (opcional)"
                type="url"
                value={onlineUrl}
                onChange={(e) => setOnlineUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Autoridade Presidente"
                list={leadersDatalistId}
                value={presidingAuthority}
                onChange={(e) => setPresidingAuthority(e.target.value)}
              />

              <Select
                label="Chamado da Autoridade"
                value={presidingAuthorityRole}
                onChange={(e) => setPresidingAuthorityRole(e.target.value)}
                options={CONFERENCE_AUTHORITY_ROLE_OPTIONS.map((role) => ({
                  value: role,
                  label: role,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Líder Dirigente"
                list={leadersDatalistId}
                value={conductingLeader}
                onChange={(e) => setConductingLeader(e.target.value)}
              />

              <Input
                label="Chamado do Dirigente"
                value={conductingLeaderRole}
                onChange={(e) => setConductingLeaderRole(e.target.value)}
                placeholder="Ex: Presidente da Estaca, 1º Conselheiro"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Tema Específico da Sessão"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="Ex: Prosseguir com Firmeza em Cristo"
              />

              <Input
                label="Escritura de Referência"
                value={scripture}
                onChange={(e) => setScripture(e.target.value)}
                placeholder="Ex: 2 Néfi 31:20"
              />
            </div>

            {sessionType === 'opening_event' && (
              <div className="p-3.5 rounded-xl bg-friend-container/50 border border-friend/25 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-on-friend-container block">
                  Detalhes da Atividade de Abertura
                </span>

                <Input
                  label="Tema da Atividade"
                  value={activityTheme}
                  onChange={(e) => setActivityTheme(e.target.value)}
                  placeholder="Ex: Noite de Louvor e Testemunho dos Jovens"
                />

                <div className="space-y-1.5">
                  <span className="text-sm font-medium text-on-surface block">
                    Organizações Responsáveis
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {OPENING_ORGANIZATIONS.map((org) => (
                      <FilterChip
                        key={org}
                        label={org}
                        isSelected={responsibleOrganizations.includes(org)}
                        onClick={() => toggleResponsibleOrg(org)}
                        className="min-h-[44px]"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            <TextArea
              label="Descrição / Resumo da Sessão (opcional)"
              autoGrow
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contexto ou orientações gerais desta reunião..."
            />
          </Card>
        </section>

        {/* SEÇÃO 2: MÚSICOS, PRELÚDIO E ABERTURA */}
        <section id="sec-opening" className="scroll-mt-20">
          <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
              <IconBadge icon="music_note" variant="info" size="sm" />
              <h2 className="typography-title text-on-surface font-bold">
                2. Músicos, Prelúdio e Abertura
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                label="Regente de Música"
                value={chorister}
                onChange={(e) => setChorister(e.target.value)}
                placeholder="Nome do regente"
              />

              <Input
                label="Pianista / Organista"
                value={organist}
                onChange={(e) => setOrganist(e.target.value)}
                placeholder="Nome do pianista"
              />

              <Input
                label="Intérprete (LIBRAS)"
                value={signLanguageInterpreter}
                onChange={(e) => setSignLanguageInterpreter(e.target.value)}
                placeholder="Nome do intérprete"
              />
            </div>

            <Input
              label="Prelúdio Musical"
              value={preludeMusic}
              onChange={(e) => setPreludeMusic(e.target.value)}
              placeholder="Ex: Hinos ao piano / Órgão"
            />

            <HymnSelector
              label="Hino de Abertura (Hinário Oficial)"
              titleValue={openingHymnTitle}
              numberValue={openingHymnNumber}
              onChange={(newTitle, newNumber) => {
                setOpeningHymnTitle(newTitle);
                setOpeningHymnNumber(newNumber);
              }}
              placeholder="Pesquisar número ou nome do hino de abertura"
            />

            <Input
              label="Primeira Oração / Oração de Abertura"
              value={openingPrayer}
              onChange={(e) => setOpeningPrayer(e.target.value)}
              placeholder="Nome do irmão ou irmã"
            />

            <TextArea
              label="Boas-vindas e Avisos do Púlpito"
              autoGrow
              value={welcomeAndAnnouncements}
              onChange={(e) => setWelcomeAndAnnouncements(e.target.value)}
              placeholder="Reconhecimento de autoridades visitantes, boas-vindas às famílias e avisos..."
            />
          </Card>
        </section>

        {/* SEÇÃO 3: ASSUNTOS DA ESTACA E MELQUISEDEQUE */}
        <section id="sec-affairs" className="scroll-mt-20">
          <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
              <IconBadge icon="how_to_vote" variant="primary" size="sm" />
              <h2 className="typography-title text-on-surface font-bold">
                3. Assuntos da Estaca e Apoios
              </h2>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
              <Checkbox
                label="Esta sessão inclui assuntos administrativos e apoios da estaca"
                description="Típico da Sessão Geral de Domingo e da Sessão de Liderança do Sacerdócio."
                checked={hasStakeAffairs}
                onChange={(e) => setHasStakeAffairs(e.target.checked)}
              />
            </div>

            {hasStakeAffairs && (
              <div className="space-y-4 pt-1">
                {/* Votos canônicos */}
                <div className="p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/25 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-management block">
                    Votos Canônicos de Apoio
                  </span>
                  <Checkbox
                    label="Apoio às Autoridades Gerais, Setentas de Área e Oficiais Gerais da Igreja"
                    checked={generalOfficersSustained}
                    onChange={(e) => setGeneralOfficersSustained(e.target.checked)}
                  />
                  <Checkbox
                    label="Apoio à Presidência da Estaca, Sumo Conselho, Patriarca e Organizações da Estaca"
                    checked={stakeOfficersSustained}
                    onChange={(e) => setStakeOfficersSustained(e.target.checked)}
                  />
                </div>

                {/* Sacerdócio de Melquisedeque */}
                <div className="space-y-3 p-3.5 rounded-xl bg-info-container/40 border border-info-border">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-info-container block">
                    Apoio para Ordenação ao Sacerdócio de Melquisedeque
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      label="Nome do Irmão"
                      value={tempMelchName}
                      onChange={(e) => setTempMelchName(e.target.value)}
                      placeholder="Ex: João da Silva"
                    />
                    <Select
                      label="Ofício"
                      value={tempMelchOffice}
                      onChange={(e) =>
                        setTempMelchOffice(e.target.value as 'elder' | 'high_priest')
                      }
                      options={[
                        { value: 'elder', label: 'Élder' },
                        { value: 'high_priest', label: 'Sumo Sacerdote' },
                      ]}
                    />
                    <Select
                      label="Ala / Ramo"
                      value={tempMelchUnit}
                      onChange={(e) => setTempMelchUnit(e.target.value)}
                      options={[
                        { value: '', label: 'Selecione (opcional)' },
                        ...activeUnits.map((u) => ({ value: u.name, label: u.name })),
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {editingMelchId && (
                      <SecondaryButton
                        type="button"
                        onClick={() => {
                          setEditingMelchId(null);
                          setTempMelchName('');
                          setTempMelchUnit('');
                        }}
                      >
                        Cancelar edição
                      </SecondaryButton>
                    )}
                    <SecondaryButton
                      type="button"
                      onClick={handleSaveMelchCandidate}
                      iconLeft={editingMelchId ? 'check' : 'add'}
                      className="w-full sm:w-auto"
                    >
                      {editingMelchId ? 'Atualizar candidato' : 'Adicionar candidato'}
                    </SecondaryButton>
                  </div>

                  {melchizedekOrdinations.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-info-border/70">
                      {melchizedekOrdinations.map((cand) => (
                        <div
                          key={cand.id}
                          className="p-2.5 rounded-xl bg-surface border border-outline-variant/35 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-on-surface truncate">
                              {cand.name}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              {cand.office}
                              {cand.unitName ? ` · ${cand.unitName}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <IconButton
                              type="button"
                              icon="edit"
                              aria-label={`Editar candidato ${cand.name}`}
                              onClick={() => handleEditMelchCandidate(cand)}
                            />
                            <IconButton
                              type="button"
                              icon="delete"
                              aria-label={`Remover candidato ${cand.name}`}
                              onClick={() =>
                                setMelchizedekOrdinations((prev) =>
                                  prev.filter((c) => c.id !== cand.id)
                                )
                              }
                              className="text-error"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Desobrigações */}
                <div className="space-y-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-error-container block">
                    Desobrigações e Votos de Agradecimento
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Nome do Líder Desobrigado"
                      value={tempRelPerson}
                      onChange={(e) => setTempRelPerson(e.target.value)}
                    />
                    <Input
                      label="Chamado Anterior"
                      value={tempRelCalling}
                      onChange={(e) => setTempRelCalling(e.target.value)}
                      placeholder="Ex: Conselheiro do Sumo Conselho"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {editingRelId && (
                      <SecondaryButton
                        type="button"
                        onClick={() => {
                          setEditingRelId(null);
                          setTempRelPerson('');
                          setTempRelCalling('');
                        }}
                      >
                        Cancelar edição
                      </SecondaryButton>
                    )}
                    <SecondaryButton
                      type="button"
                      onClick={handleSaveRelease}
                      iconLeft={editingRelId ? 'check' : 'add'}
                      className="w-full sm:w-auto"
                    >
                      {editingRelId ? 'Atualizar desobrigação' : 'Adicionar desobrigação'}
                    </SecondaryButton>
                  </div>

                  {stakeReleases.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {stakeReleases.map((r) => (
                        <div
                          key={r.id}
                          className="p-2.5 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-on-surface truncate">{r.name}</p>
                            <p className="text-xs text-on-surface-variant">{r.calling}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <IconButton
                              type="button"
                              icon="edit"
                              aria-label={`Editar desobrigação ${r.name}`}
                              onClick={() => handleEditRelease(r)}
                            />
                            <IconButton
                              type="button"
                              icon="delete"
                              aria-label={`Remover desobrigação ${r.name}`}
                              onClick={() =>
                                setStakeReleases((prev) => prev.filter((item) => item.id !== r.id))
                              }
                              className="text-error"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Novos Chamados Apoiados */}
                <div className="space-y-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                  <span className="text-xs font-bold uppercase tracking-wider text-management block">
                    Novos Líderes Chamados e Apoiados
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Nome do Líder Apoiado"
                      value={tempSustPerson}
                      onChange={(e) => setTempSustPerson(e.target.value)}
                    />
                    <Input
                      label="Novo Chamado"
                      value={tempSustCalling}
                      onChange={(e) => setTempSustCalling(e.target.value)}
                      placeholder="Ex: Presidente da Sociedade de Socorro da Estaca"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {editingSustId && (
                      <SecondaryButton
                        type="button"
                        onClick={() => {
                          setEditingSustId(null);
                          setTempSustPerson('');
                          setTempSustCalling('');
                        }}
                      >
                        Cancelar edição
                      </SecondaryButton>
                    )}
                    <SecondaryButton
                      type="button"
                      onClick={handleSaveSustaining}
                      iconLeft={editingSustId ? 'check' : 'add'}
                      className="w-full sm:w-auto"
                    >
                      {editingSustId ? 'Atualizar apoio' : 'Adicionar apoio'}
                    </SecondaryButton>
                  </div>

                  {stakeSustainings.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {stakeSustainings.map((s) => (
                        <div
                          key={s.id}
                          className="p-2.5 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-on-surface truncate">{s.name}</p>
                            <p className="text-xs text-on-surface-variant">{s.calling}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <IconButton
                              type="button"
                              icon="edit"
                              aria-label={`Editar apoio ${s.name}`}
                              onClick={() => handleEditSustaining(s)}
                            />
                            <IconButton
                              type="button"
                              icon="delete"
                              aria-label={`Remover apoio ${s.name}`}
                              onClick={() =>
                                setStakeSustainings((prev) =>
                                  prev.filter((item) => item.id !== s.id)
                                )
                              }
                              className="text-error"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        </section>

        {/* SEÇÃO 4: MENSAGENS DO EVANGELHO E HINO INTERMEDIÁRIO */}
        <section id="sec-messages" className="scroll-mt-20">
          <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
              <IconBadge icon="mic" variant="purple" size="sm" />
              <h2 className="typography-title text-on-surface font-bold">
                4. Mensagens e Hino Intermediário
              </h2>
            </div>

            {/* Hino Intermediário */}
            <div className="p-3.5 rounded-xl bg-friend-container/50 border border-friend/25 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-on-friend-container block">
                Hino Intermediário / Apresentação Especial
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Execução"
                  value={intermediateHymnType}
                  onChange={(e) =>
                    setIntermediateHymnType(
                      e.target.value as 'congregation' | 'choir' | 'special'
                    )
                  }
                  options={[
                    { value: 'congregation', label: 'Congregação (Toda a Assembleia)' },
                    { value: 'choir', label: 'Coral da Estaca' },
                    { value: 'special', label: 'Música Especial / Solista' },
                  ]}
                />

                {intermediateHymnType !== 'congregation' && (
                  <Input
                    label="Nome do Coral ou Solista"
                    value={intermediatePerformer}
                    onChange={(e) => setIntermediatePerformer(e.target.value)}
                    placeholder="Ex: Coral da Estaca Contagem"
                  />
                )}
              </div>

              <HymnSelector
                label="Hino Intermediário (Hinário Oficial)"
                titleValue={intermediateHymnTitle}
                numberValue={intermediateHymnNumber}
                onChange={(newTitle, newNumber) => {
                  setIntermediateHymnTitle(newTitle);
                  setIntermediateHymnNumber(newNumber);
                }}
                placeholder="Pesquisar hino intermediário"
              />
            </div>

            {/* Adicionar / Editar Orador */}
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-management block">
                {editingSpeakerId ? 'Editando Orador' : 'Adicionar Orador / Mensagem'}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Input
                  label="Nome do Participante"
                  value={tempSpeakerName}
                  onChange={(e) => setTempSpeakerName(e.target.value)}
                />

                <Input
                  label="Chamado / Unidade"
                  value={tempSpeakerRole}
                  onChange={(e) => setTempSpeakerRole(e.target.value)}
                  placeholder="Ex: Presidente das Moças, Ala Amazonas"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  label="Tema do Discurso"
                  value={tempSpeakerTopic}
                  onChange={(e) => setTempSpeakerTopic(e.target.value)}
                  placeholder="Ex: A Luz de Cristo"
                />

                <Input
                  label="Tempo Previsto"
                  value={tempSpeakerTime}
                  onChange={(e) => setTempSpeakerTime(e.target.value)}
                  placeholder="Ex: 10 min"
                />

                <Select
                  label="Momento da Fala"
                  value={tempSpeakerBlock}
                  onChange={(e) =>
                    setTempSpeakerBlock(e.target.value as 'first' | 'second')
                  }
                  options={[
                    { value: 'first', label: 'Antes do Hino Interm.' },
                    { value: 'second', label: 'Depois do Hino Interm.' },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {editingSpeakerId && (
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      setEditingSpeakerId(null);
                      setTempSpeakerName('');
                      setTempSpeakerRole('');
                      setTempSpeakerTopic('');
                      setTempSpeakerTime('10 min');
                    }}
                  >
                    Cancelar edição
                  </SecondaryButton>
                )}
                <SecondaryButton
                  type="button"
                  onClick={handleSaveSpeaker}
                  iconLeft={editingSpeakerId ? 'check' : 'add'}
                  className="w-full sm:w-auto"
                >
                  {editingSpeakerId ? 'Atualizar orador' : 'Adicionar orador'}
                </SecondaryButton>
              </div>
            </div>

            {/* Lista de Oradores */}
            {speakersList.length > 0 && (
              <div className="space-y-2 pt-1">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                  Oradores Programados ({speakersList.length})
                </span>
                {speakersList.map((spk, idx) => (
                  <div
                    key={spk.id || idx}
                    className="p-3 rounded-xl bg-surface border border-outline-variant/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-on-surface">
                          {idx + 1}. {spk.name}
                        </span>
                        {spk.expectedTime && (
                          <StatusChip size="sm" variant="neutral" label={spk.expectedTime} />
                        )}
                        <StatusChip
                          size="sm"
                          variant={spk.block === 'second' ? 'info' : 'primary'}
                          label={spk.block === 'second' ? '2º Bloco' : '1º Bloco'}
                        />
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        {spk.role ? `${spk.role}` : ''}
                        {spk.role && spk.topic ? ' · ' : ''}
                        {spk.topic ? `Tema: "${spk.topic}"` : ''}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1 shrink-0">
                      <IconButton
                        type="button"
                        icon="arrow_upward"
                        disabled={idx === 0}
                        aria-label={`Mover ${spk.name} para cima`}
                        onClick={() => moveSpeaker(idx, -1)}
                      />
                      <IconButton
                        type="button"
                        icon="arrow_downward"
                        disabled={idx === speakersList.length - 1}
                        aria-label={`Mover ${spk.name} para baixo`}
                        onClick={() => moveSpeaker(idx, 1)}
                      />
                      <IconButton
                        type="button"
                        icon="edit"
                        aria-label={`Editar orador ${spk.name}`}
                        onClick={() => handleEditSpeaker(spk)}
                      />
                      <IconButton
                        type="button"
                        icon="delete"
                        aria-label={`Remover orador ${spk.name}`}
                        onClick={() =>
                          setSpeakersList((prev) => prev.filter((item) => item.id !== spk.id))
                        }
                        className="text-error"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

        {/* SEÇÃO 5: ENCERRAMENTO E NOTAS */}
        <section id="sec-closing" className="scroll-mt-20">
          <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
              <IconBadge icon="task_alt" variant="success" size="sm" />
              <h2 className="typography-title text-on-surface font-bold">
                5. Encerramento e Observações
              </h2>
            </div>

            <HymnSelector
              label="Último Hino / Hino de Encerramento (Hinário Oficial)"
              titleValue={closingHymnTitle}
              numberValue={closingHymnNumber}
              onChange={(newTitle, newNumber) => {
                setClosingHymnTitle(newTitle);
                setClosingHymnNumber(newNumber);
              }}
              placeholder="Pesquisar hino de encerramento"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Última Oração / Oração de Encerramento"
                value={closingPrayer}
                onChange={(e) => setClosingPrayer(e.target.value)}
                placeholder="Nome do irmão ou irmã"
              />

              <Input
                label="Pós-lúdio Musical"
                value={postludeMusic}
                onChange={(e) => setPostludeMusic(e.target.value)}
                placeholder="Ex: Hino ao piano / Órgão"
              />
            </div>

            <TextArea
              label="Observações e Notas Livres da Ata"
              autoGrow
              value={minuteNotes}
              onChange={(e) => setMinuteNotes(e.target.value)}
              placeholder="Registre aqui anotações administrativas, instruções espirituais da autoridade presidente ou observações para o arquivo da estaca..."
            />
          </Card>
        </section>

        {/* AÇÕES PRINCIPAIS NO FLUXO NORMAL (NÃO FLUTUANTE) */}
        <Card className="p-4 bg-surface border border-outline-variant/40 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <SecondaryButton
            type="button"
            onClick={handleCancelClick}
            className="w-full sm:w-auto"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            type="button"
            onClick={handleSaveClick}
            isLoading={isSaving}
            iconLeft="save"
            className="w-full sm:w-auto font-bold"
          >
            Salvar Ata da Conferência
          </PrimaryButton>
        </Card>

        {/* ZONA DE PERIGO ISOLADA */}
        <Card className="p-4 bg-surface border border-error-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-on-error-container">Excluir esta sessão</p>
            <p className="text-xs text-on-surface-variant">
              Remove permanentemente esta sessão, sua ata e seus oradores da conferência.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-error-container text-on-error-container border border-error-border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer hover:opacity-95"
          >
            <MaterialSymbol name="delete" size={18} />
            <span>Excluir sessão</span>
          </button>
        </Card>

        {/* CONFIRMAÇÃO DE RASCUNHOS PENDENTES ANTES DE SALVAR */}
        <ConfirmDialog
          isOpen={pendingDraftConfirmOpen}
          onCancel={() => setPendingDraftConfirmOpen(false)}
          onConfirm={() => {
            setPendingDraftConfirmOpen(false);
            performSave(true);
          }}
          title="Há itens digitados ainda não adicionados"
          description="Você preencheu campos de orador ou apoio que ainda não foram adicionados à lista. Deseja incluí-los automaticamente e salvar a ata?"
          confirmText="Incluir e salvar"
          cancelText="Voltar e revisar"
        />

        {/* CONFIRMAÇÃO DE SAÍDA SEM SALVAR */}
        <ConfirmDialog
          isOpen={pendingNavHref !== null}
          onCancel={() => setPendingNavHref(null)}
          onConfirm={() => {
            const target = pendingNavHref || viewHref;
            setPendingNavHref(null);
            unregisterNavigationGuard();
            router.push(target);
          }}
          title="Sair sem salvar alterações?"
          description="Existem alterações nesta ata que ainda não foram salvas. Deseja sair e descartar essas mudanças?"
          confirmText="Sair e descartar"
          cancelText="Continuar editando"
          isDestructive={true}
        />

        {/* CONFIRMAÇÃO DE EXCLUSÃO DA SESSÃO */}
        <ConfirmDialog
          isOpen={confirmDeleteOpen}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={handleDeleteSession}
          title="Excluir Sessão da Conferência"
          description="Tem certeza de que deseja excluir esta sessão? A ata e os oradores vinculados serão removidos permanentemente."
          confirmText="Sim, excluir sessão"
          cancelText="Voltar"
          isDestructive={true}
        />
      </div>
    </CouncilEditGuard>
  );
}

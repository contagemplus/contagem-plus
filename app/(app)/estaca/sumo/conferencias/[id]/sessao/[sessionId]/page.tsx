'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  IconBadge,
  Input,
  Select,
  ConfirmDialog,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { HymnSelector } from '@/components/unit/hymn-selector';
import { useAuth } from '@/components/auth-provider';
import {
  getStakeConferenceDetail,
  updateStakeConferenceSession,
  deleteStakeConferenceSession,
  canManageStakeConference,
} from '@/lib/services/stake-conferences';
import { db } from '@/lib/storage';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type {
  StakeConferenceSession,
  MelchizedekOrdinationCandidate,
  StakeOfficerSustaining,
  StakeOfficerRelease,
  StakeConferenceSpeakerItem,
} from '@/lib/types';

// ==========================================
// FUNÇÕES UTILITÁRIAS
// ==========================================

function toBrazilianDate(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  }
  return isoDate;
}

function fromBrazilianDate(brDate?: string): string {
  if (!brDate) return '';
  const clean = brDate.trim().replace(/[-.]/g, '/');
  const parts = clean.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    if (y.length === 4 && m.length <= 2 && d.length <= 2) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(brDate.trim())) {
    return brDate.trim();
  }
  return brDate;
}

function HymnDisplay({
  number,
  title,
  performer,
  isPulpit = false,
}: {
  number?: string | number | null;
  title?: string | null;
  performer?: string | null;
  isPulpit?: boolean;
}) {
  if (!number && !title) {
    return <span className="text-on-surface-variant italic font-normal text-sm">—</span>;
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {number && (
        <span
          className={cn(
            'inline-flex items-center font-bold rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0',
            isPulpit ? 'px-3 py-1 text-sm sm:text-base font-extrabold' : 'px-2.5 py-0.5 text-xs sm:text-sm'
          )}
        >
          <MaterialSymbol name="music_note" size={isPulpit ? 18 : 15} className="mr-1 text-primary" />
          Hino nº {number}
        </span>
      )}
      {title && (
        <span
          className={cn(
            'font-bold text-on-surface leading-snug',
            isPulpit ? 'text-lg sm:text-xl font-extrabold' : 'text-base sm:text-lg'
          )}
        >
          {title}
        </span>
      )}
      {performer && (
        <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-900 border border-purple-200 shrink-0">
          {performer}
        </span>
      )}
    </div>
  );
}

function SectionCard({
  id,
  number,
  title,
  activeSectionId,
  onToggleFocus,
  isPulpitMode,
  children,
}: {
  id: string;
  number: string | number;
  title: string;
  activeSectionId: string | null;
  onToggleFocus: (id: string) => void;
  isPulpitMode: boolean;
  children: React.ReactNode;
}) {
  const isFocused = activeSectionId === id;
  const isFaded = activeSectionId !== null && !isFocused;

  return (
    <section
      id={`section-${id}`}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('a') || target.closest('input')) {
          return;
        }
        onToggleFocus(id);
      }}
      className={cn(
        'group bg-surface rounded-2xl border transition-all duration-300 p-4 sm:p-6 cursor-pointer select-text',
        isFocused
          ? 'border-management ring-4 ring-management/15 shadow-md opacity-100'
          : isFaded
          ? 'border-outline-variant/30 opacity-40 hover:opacity-80 shadow-none'
          : 'border-outline-variant/30 shadow-xs hover:border-outline-variant hover:shadow-sm opacity-100'
      )}
    >
      <div className="flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              'w-7 h-7 sm:w-8 sm:h-8 rounded-full font-black flex items-center justify-center shrink-0 transition-colors',
              isFocused ? 'bg-management text-on-management' : 'bg-management/10 text-management',
              isPulpitMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
            )}
          >
            {number}
          </span>
          <h2
            className={cn(
              'font-bold tracking-tight text-on-surface',
              isPulpitMode ? 'text-xl sm:text-2xl font-black' : 'text-lg sm:text-xl'
            )}
          >
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isFocused ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-management bg-management/15 border border-management/30 px-2 py-0.5 rounded-full">
              <MaterialSymbol name="visibility" size={13} />
              <span className="hidden sm:inline">Etapa focada</span>
              <span className="sm:hidden">Foco</span>
            </span>
          ) : (
            <span className="text-[11px] font-medium text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center gap-1">
              <MaterialSymbol name="ads_click" size={13} />
              <span>Focar etapa</span>
            </span>
          )}
        </div>
      </div>

      <div>{children}</div>
    </section>
  );
}

// ==========================================
// COMPONENTE PRINCIPAL DA PÁGINA
// ==========================================

export default function SessionDetailAndMinutePage({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;
  const sessionId = resolvedParams.sessionId;

  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Estados de Interface e Modo Púlpito
  const [isPulpitMode, setIsPulpitMode] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [editMinuteModalOpen, setEditMinuteModalOpen] = useState(false);
  const [confirmDeleteSessionOpen, setConfirmDeleteSessionOpen] = useState(false);

  // Aba ativa do editor da ata ('info' | 'opening' | 'affairs' | 'messages' | 'closing')
  const [activeEditorTab, setActiveEditorTab] = useState<'info' | 'opening' | 'affairs' | 'messages' | 'closing'>('info');

  // ==========================================
  // CAMPOS DA ATA DA SESSÃO
  // ==========================================

  // Aba 1: Informações Gerais
  const [title, setTitle] = useState('');
  const [dateBR, setDateBR] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [presidingAuthority, setPresidingAuthority] = useState('');
  const [presidingAuthorityRole, setPresidingAuthorityRole] = useState('Setenta de Área');
  const [conductingLeader, setConductingLeader] = useState('');
  const [conductingLeaderRole, setConductingLeaderRole] = useState('Presidente da Estaca');
  const [theme, setTheme] = useState('');
  const [scripture, setScripture] = useState('');

  // Aba 2: Músicos, Prelúdio e Abertura
  const [preludeMusic, setPreludeMusic] = useState('');
  const [chorister, setChorister] = useState('');
  const [organist, setOrganist] = useState('');
  const [signLanguageInterpreter, setSignLanguageInterpreter] = useState('');
  const [welcomeAndAnnouncements, setWelcomeAndAnnouncements] = useState('');
  const [openingHymnTitle, setOpeningHymnTitle] = useState('');
  const [openingHymnNumber, setOpeningHymnNumber] = useState<number | undefined>();
  const [openingPrayer, setOpeningPrayer] = useState('');

  // Aba 3: Assuntos da Estaca & Apoios Melquisedeque
  const [hasStakeAffairs, setHasStakeAffairs] = useState(true);
  const [generalOfficersSustained, setGeneralOfficersSustained] = useState(true);
  const [stakeOfficersSustained, setStakeOfficersSustained] = useState(true);
  const [melchizedekOrdinations, setMelchizedekOrdinations] = useState<MelchizedekOrdinationCandidate[]>([]);
  const [stakeReleases, setStakeReleases] = useState<StakeOfficerRelease[]>([]);
  const [stakeSustainings, setStakeSustainings] = useState<StakeOfficerSustaining[]>([]);

  // Campos temporários para adição em Assuntos da Estaca
  const [tempMelchName, setTempMelchName] = useState('');
  const [tempMelchOffice, setTempMelchOffice] = useState('elder');
  const [tempMelchUnit, setTempMelchUnit] = useState('');

  const [tempRelPerson, setTempRelPerson] = useState('');
  const [tempRelCalling, setTempRelCalling] = useState('');

  const [tempSustPerson, setTempSustPerson] = useState('');
  const [tempSustCalling, setTempSustCalling] = useState('');

  // Aba 4: Mensagens do Evangelho e Música Intermediária
  const [speakersList, setSpeakersList] = useState<StakeConferenceSpeakerItem[]>([]);
  const [intermediateHymnTitle, setIntermediateHymnTitle] = useState('');
  const [intermediateHymnNumber, setIntermediateHymnNumber] = useState<number | undefined>();
  const [intermediateHymnType, setIntermediateHymnType] = useState<'congregation' | 'choir' | 'special'>('congregation');
  const [intermediatePerformer, setIntermediatePerformer] = useState('');

  // Campos temporários para novo orador
  const [tempSpeakerName, setTempSpeakerName] = useState('');
  const [tempSpeakerRole, setTempSpeakerRole] = useState('');
  const [tempSpeakerTopic, setTempSpeakerTopic] = useState('');
  const [tempSpeakerTime, setTempSpeakerTime] = useState('10 min');
  const [tempSpeakerBlock, setTempSpeakerBlock] = useState<'first' | 'second'>('first');

  // Aba 5: Encerramento e Observações
  const [closingHymnTitle, setClosingHymnTitle] = useState('');
  const [closingHymnNumber, setClosingHymnNumber] = useState<number | undefined>();
  const [closingPrayer, setClosingPrayer] = useState('');
  const [postludeMusic, setPostludeMusic] = useState('');
  const [minuteNotes, setMinuteNotes] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = mounted ? canManageStakeConference(user) : true;

  // Carrega conferência e sessão
  const detail = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey]);

  const conference = detail?.conference;
  const session = useMemo(() => {
    void refreshKey;
    if (!mounted || !sessionId) return null;
    return db.getStakeConferenceSession(sessionId);
  }, [mounted, sessionId, refreshKey]);

  // Frequência cadastrada para esta sessão
  const sessionAttendance = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId || !sessionId) return [];
    return db.getConferenceAttendances(conferenceId).filter((a) => a.sessionId === sessionId);
  }, [mounted, conferenceId, sessionId, refreshKey]);

  const totalAttendance = useMemo(() => {
    return sessionAttendance.reduce((acc, curr) => acc + (curr.quantity || 0), 0);
  }, [sessionAttendance]);

  // Carrega valores nos estados da ata quando a sessão é carregada
  useEffect(() => {
    if (session) {
      setTitle(session.title || '');
      setDateBR(toBrazilianDate(session.date));
      setTime(session.startTime || '');
      setLocation(session.location || 'Capela da Sede da Estaca');
      setPresidingAuthority(session.presidingAuthority || conference?.presidingAuthority || 'Presidente da Estaca');
      setPresidingAuthorityRole(session.presidingAuthorityRole || conference?.presidingAuthorityRole || 'Setenta de Área');
      setConductingLeader(session.conductingLeader || 'Presidente da Estaca');
      setConductingLeaderRole(session.conductingLeaderRole || 'Presidência da Estaca');
      setTheme(session.theme || conference?.theme || '');
      setScripture(session.scripture || conference?.scripture || '');

      setPreludeMusic(session.preludeMusic || '');
      setChorister(session.chorister || '');
      setOrganist(session.organist || '');
      setSignLanguageInterpreter(session.signLanguageInterpreter || '');
      setWelcomeAndAnnouncements(session.welcomeAndAnnouncements || '');
      setOpeningHymnTitle(session.openingHymnTitle || '');
      setOpeningHymnNumber(session.openingHymnNumber);
      setOpeningPrayer(session.openingPrayer || '');

      setHasStakeAffairs(session.hasStakeAffairs ?? (session.type === 'general_session' || session.type === 'leadership_session'));
      setGeneralOfficersSustained(session.generalOfficersSustained ?? true);
      setStakeOfficersSustained(session.stakeOfficersSustained ?? true);
      setMelchizedekOrdinations(session.melchizedekOrdinations || []);
      setStakeReleases(session.stakeReleases || []);
      setStakeSustainings(session.stakeSustainings || []);

      // Migração / Carregamento de Oradores
      if (session.speakersList && session.speakersList.length > 0) {
        setSpeakersList(session.speakersList);
      } else {
        const rawSpeakers = db.getStakeConferenceSessionSpeakers(session.id);
        if (rawSpeakers.length > 0) {
          setSpeakersList(
            rawSpeakers.map((s, idx) => ({
              id: s.id,
              name: s.name,
              role: s.role,
              topic: s.topic,
              expectedTime: '10 min',
              block: idx === 0 ? 'first' : 'second',
            }))
          );
        } else {
          setSpeakersList([]);
        }
      }

      setIntermediateHymnTitle(session.intermediateHymnTitle || '');
      setIntermediateHymnNumber(session.intermediateHymnNumber);
      setIntermediateHymnType(session.intermediateHymnType || 'congregation');
      setIntermediatePerformer(session.intermediatePerformer || '');

      setClosingHymnTitle(session.closingHymnTitle || '');
      setClosingHymnNumber(session.closingHymnNumber);
      setClosingPrayer(session.closingPrayer || '');
      setPostludeMusic(session.postludeMusic || '');
      setMinuteNotes(session.minuteNotes || '');
    }
  }, [session, conference]);

  if (!mounted || !conference || !session) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <Card className="p-8 text-center text-on-surface-variant text-sm">
          Carregando ata da sessão...
        </Card>
      </div>
    );
  }

  // ==========================================
  // HANDLERS DE EDIÇÃO DA ATA
  // ==========================================

  const handleSaveMinute = () => {
    try {
      const updatedSession: StakeConferenceSession = {
        ...session,
        title: title.trim() || session.title,
        date: fromBrazilianDate(dateBR) || session.date,
        startTime: time.trim() || session.startTime,
        location: location.trim() || session.location,
        presidingAuthority: presidingAuthority.trim(),
        presidingAuthorityRole: presidingAuthorityRole.trim(),
        conductingLeader: conductingLeader.trim(),
        conductingLeaderRole: conductingLeaderRole.trim(),
        theme: theme.trim(),
        scripture: scripture.trim(),

        preludeMusic: preludeMusic.trim(),
        chorister: chorister.trim(),
        organist: organist.trim(),
        signLanguageInterpreter: signLanguageInterpreter.trim(),
        welcomeAndAnnouncements: welcomeAndAnnouncements.trim(),
        openingHymnTitle: openingHymnTitle.trim(),
        openingHymnNumber: openingHymnNumber,
        openingPrayer: openingPrayer.trim(),

        hasStakeAffairs,
        generalOfficersSustained,
        stakeOfficersSustained,
        melchizedekOrdinations,
        stakeReleases,
        stakeSustainings,

        speakersList,
        intermediateHymnTitle: intermediateHymnTitle.trim(),
        intermediateHymnNumber: intermediateHymnNumber,
        intermediateHymnType,
        intermediatePerformer: intermediatePerformer.trim(),

        closingHymnTitle: closingHymnTitle.trim(),
        closingHymnNumber: closingHymnNumber,
        closingPrayer: closingPrayer.trim(),
        postludeMusic: postludeMusic.trim(),
        minuteNotes: minuteNotes.trim(),
      };

      updateStakeConferenceSession(updatedSession);
      toast.success('Ata oficial da conferência salva com sucesso!');
      setEditMinuteModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao salvar ata da sessão.');
    }
  };

  const handleDeleteSession = () => {
    try {
      deleteStakeConferenceSession(sessionId);
      toast.success('Sessão excluída com sucesso.');
      router.push(`/estaca/sumo/conferencias/${conferenceId}`);
    } catch (err: any) {
      toast.error('Erro ao excluir sessão.');
    }
  };

  const handleToggleFocus = (sectionId: string) => {
    setActiveSectionId((prev) => (prev === sectionId ? null : sectionId));
  };

  const handlePrint = () => {
    window.print();
  };

  // Funções para adicionar itens nas abas
  const handleAddMelchCandidate = () => {
    if (!tempMelchName.trim()) {
      toast.error('Informe o nome do irmão a ser ordenado.');
      return;
    }
    const newCand: MelchizedekOrdinationCandidate = {
      id: `ord_${Date.now()}`,
      name: tempMelchName.trim(),
      office: tempMelchOffice === 'high_priest' ? 'Sumo Sacerdote' : 'Élder',
      unitName: tempMelchUnit.trim() || undefined,
      sustained: true,
    };
    setMelchizedekOrdinations([...melchizedekOrdinations, newCand]);
    setTempMelchName('');
    setTempMelchUnit('');
    toast.success('Candidato ao Sacerdócio de Melquisedeque adicionado.');
  };

  const handleRemoveMelchCandidate = (id: string) => {
    setMelchizedekOrdinations(melchizedekOrdinations.filter((c) => c.id !== id));
  };

  const handleAddRelease = () => {
    if (!tempRelPerson.trim() || !tempRelCalling.trim()) {
      toast.error('Informe o nome e o chamado desobrigado.');
      return;
    }
    const newRel: StakeOfficerRelease = {
      id: `rel_${Date.now()}`,
      name: tempRelPerson.trim(),
      calling: tempRelCalling.trim(),
      voteOfThanks: true,
    };
    setStakeReleases([...stakeReleases, newRel]);
    setTempRelPerson('');
    setTempRelCalling('');
  };

  const handleRemoveRelease = (id: string) => {
    setStakeReleases(stakeReleases.filter((r) => r.id !== id));
  };

  const handleAddSustaining = () => {
    if (!tempSustPerson.trim() || !tempSustCalling.trim()) {
      toast.error('Informe o nome e o chamado apoiado.');
      return;
    }
    const newSust: StakeOfficerSustaining = {
      id: `sust_${Date.now()}`,
      name: tempSustPerson.trim(),
      calling: tempSustCalling.trim(),
      sustained: true,
    };
    setStakeSustainings([...stakeSustainings, newSust]);
    setTempSustPerson('');
    setTempSustCalling('');
  };

  const handleRemoveSustaining = (id: string) => {
    setStakeSustainings(stakeSustainings.filter((s) => s.id !== id));
  };

  const handleAddSpeaker = () => {
    if (!tempSpeakerName.trim()) {
      toast.error('Informe o nome do orador.');
      return;
    }
    const newSp: StakeConferenceSpeakerItem = {
      id: `spk_${Date.now()}`,
      name: tempSpeakerName.trim(),
      role: tempSpeakerRole.trim() || undefined,
      topic: tempSpeakerTopic.trim() || undefined,
      expectedTime: tempSpeakerTime.trim() || undefined,
      block: tempSpeakerBlock,
    };
    setSpeakersList([...speakersList, newSp]);
    setTempSpeakerName('');
    setTempSpeakerRole('');
    setTempSpeakerTopic('');
    toast.success('Orador adicionado à ata.');
  };

  const handleRemoveSpeaker = (id: string) => {
    setSpeakersList(speakersList.filter((s) => s.id !== id));
  };

  // Separação dos oradores em blocos
  const firstBlockSpeakers = speakersList.filter((s) => s.block === 'first' || !s.block);
  const secondBlockSpeakers = speakersList.filter((s) => s.block === 'second');

  let formattedDate = session.date;
  try {
    const parsed = parseISO(session.date);
    formattedDate = format(parsed, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    formattedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
  } catch {
    // Fallback
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto min-w-0">
      {/* Botão Voltar */}
      <div className="pt-1 print:hidden">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Topo da Sessão com Barra de Ações */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/20 print:border-none">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-management">
            {conference.title}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight mt-0.5">
            {session.title}
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            {formattedDate} {session.startTime ? `· ${session.startTime}` : ''} · {session.location || 'Sede da Estaca'}
          </p>
        </div>

        {/* Botões de Ação da Ata */}
        <div className="flex items-center gap-2 flex-wrap shrink-0 print:hidden">
          <SecondaryButton
            type="button"
            onClick={() => setIsPulpitMode(!isPulpitMode)}
            iconLeft={isPulpitMode ? 'view_agenda' : 'podium'}
            className={cn(
              'text-xs sm:text-sm font-semibold transition-all',
              isPulpitMode && 'bg-management/15 text-management border-management/40 font-bold'
            )}
          >
            {isPulpitMode ? 'Modo Normal' : 'Modo Púlpito'}
          </SecondaryButton>

          <SecondaryButton
            type="button"
            onClick={handlePrint}
            iconLeft="print"
            className="text-xs sm:text-sm font-semibold"
          >
            Imprimir
          </SecondaryButton>

          {canManage && (
            <PrimaryButton
              type="button"
              onClick={() => setEditMinuteModalOpen(true)}
              iconLeft="edit_note"
              className="text-xs sm:text-sm font-bold shadow-xs"
            >
              Editar ata
            </PrimaryButton>
          )}
        </div>
      </header>

      {/* ======================================================== */}
      {/* 1. DESTAQUE: FREQUÊNCIA REGISTRADA DA SESSÃO             */}
      {/* ======================================================== */}
      <section aria-label="Frequência da Sessão" className="print:hidden">
        <Card className="p-4 sm:p-5 bg-surface border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Frequência Registrada
              </span>
              {totalAttendance > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-success-container/70 text-success-deep border border-success-container">
                  <MaterialSymbol name="check_circle" size={12} />
                  <span>Lançada</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container-high text-on-surface-variant border border-outline-variant/30">
                  Pendente
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-2">
              <p className="text-2xl sm:text-3xl font-black text-management tabular-nums">
                {totalAttendance}
              </p>
              <span className="text-sm font-semibold text-on-surface-variant">
                pessoas registradas nesta sessão
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <Link
              href={`/estaca/sumo/conferencias/${conferenceId}/frequencia`}
              className="no-underline"
            >
              <PrimaryButton
                type="button"
                iconLeft="fact_check"
                className="text-xs sm:text-sm font-bold"
              >
                {totalAttendance > 0 ? 'Ver / Ajustar contagem' : 'Lançar frequência da sessão'}
              </PrimaryButton>
            </Link>
          </div>
        </Card>
      </section>

      {/* ======================================================== */}
      {/* 2. ATA OFICIAL E ORDEM DO DIA DA CONFERÊNCIA DA ESTACA   */}
      {/* ======================================================== */}
      <main className="space-y-4 pt-1" id="stake-conference-minute-content">
        
        {/* ETAPA 1: INFORMAÇÕES E OFICIAIS */}
        <SectionCard
          id="info"
          number="1"
          title="Informações e Oficiais da Sessão"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Autoridade Presidente
              </span>
              <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl' : 'text-base')}>
                {session.presidingAuthority || 'Presidente da Estaca'}
              </p>
              {session.presidingAuthorityRole && (
                <p className="text-xs font-semibold text-management">{session.presidingAuthorityRole}</p>
              )}
            </div>

            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Líder Dirigente
              </span>
              <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl' : 'text-base')}>
                {session.conductingLeader || 'Presidência da Estaca'}
              </p>
              {session.conductingLeaderRole && (
                <p className="text-xs text-on-surface-variant">{session.conductingLeaderRole}</p>
              )}
            </div>

            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Local e Horário
              </span>
              <p className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={17} className="text-management" />
                <span>{session.location || 'Capela da Sede da Estaca'}</span>
                {session.startTime && <span>· {session.startTime}</span>}
              </p>
            </div>

            {(session.theme || session.scripture) && (
              <div className="space-y-1 sm:col-span-2 pt-2 border-t border-outline-variant/15">
                {session.theme && (
                  <p className="text-sm sm:text-base font-bold text-on-surface">
                    Tema: &ldquo;{session.theme}&rdquo;
                  </p>
                )}
                {session.scripture && (
                  <p className="text-xs font-semibold text-management flex items-center gap-1">
                    <MaterialSymbol name="menu_book" size={14} />
                    <span>{session.scripture}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        {/* ETAPA 2: PRELÚDIO, MÚSICOS E ABERTURA */}
        <SectionCard
          id="opening"
          number="2"
          title="Prelúdio, Músicos e Abertura"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-4">
            {/* Bloco de Músicos Oficiais e LIBRAS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20">
              <div className="space-y-0.5">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                  Regente de Música
                </span>
                <p className="text-sm font-bold text-on-surface">
                  {session.chorister || <span className="text-on-surface-variant font-normal italic">—</span>}
                </p>
              </div>

              <div className="space-y-0.5">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                  Pianista / Organista
                </span>
                <p className="text-sm font-bold text-on-surface">
                  {session.organist || <span className="text-on-surface-variant font-normal italic">—</span>}
                </p>
              </div>

              <div className="space-y-0.5">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                  Intérprete de Sinais (LIBRAS)
                </span>
                <p className="text-sm font-bold text-on-surface">
                  {session.signLanguageInterpreter || <span className="text-on-surface-variant font-normal italic">—</span>}
                </p>
              </div>
            </div>

            {session.preludeMusic && (
              <div className="text-xs text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="headphones" size={16} className="text-management shrink-0" />
                <span>Prelúdio: <strong>{session.preludeMusic}</strong></span>
              </div>
            )}

            {session.welcomeAndAnnouncements && (
              <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-xs sm:text-sm text-on-surface leading-relaxed">
                <strong className="block text-management mb-1 uppercase font-bold text-xs">Boas-vindas e Avisos do Púlpito:</strong>
                {session.welcomeAndAnnouncements}
              </div>
            )}

            {/* Hino de Abertura */}
            <div className="pt-2 border-t border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Hino de Abertura
              </span>
              <HymnDisplay
                number={session.openingHymnNumber}
                title={session.openingHymnTitle}
                isPulpit={isPulpitMode}
              />
            </div>

            {/* Primeira Oração */}
            <div className="pt-2 border-t border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Primeira Oração / Oração de Abertura
              </span>
              <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl font-extrabold' : 'text-base')}>
                {session.openingPrayer || <span className="text-on-surface-variant font-normal italic">—</span>}
              </p>
            </div>
          </div>
        </SectionCard>

        {/* ETAPA 3: ASSUNTOS DA ESTACA E MELQUISEDEQUE */}
        {(session.hasStakeAffairs ?? (session.type === 'general_session' || session.type === 'leadership_session')) && (
          <SectionCard
            id="affairs"
            number="3"
            title="Assuntos da Estaca e Apoios ao Sacerdócio de Melquisedeque"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-4">
              {/* Proposta Oficial de Apoio Geral e da Estaca */}
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-management">
                  Votos Canônicos de Apoio da Conferência
                </p>
                <div className="space-y-1.5 text-xs sm:text-sm text-on-surface leading-relaxed">
                  <p className="flex items-start gap-2">
                    <MaterialSymbol name="check" size={16} className="text-success-deep shrink-0 mt-0.5" />
                    <span>Apoio às Autoridades Gerais, Setentas de Área e Oficiais Gerais da Igreja.</span>
                  </p>
                  <p className="flex items-start gap-2">
                    <MaterialSymbol name="check" size={16} className="text-success-deep shrink-0 mt-0.5" />
                    <span>Apoio à Presidência da Estaca, Sumo Conselho, Patriarca e Presidências das Organizações Auxiliares.</span>
                  </p>
                </div>
              </div>

              {/* APOIO PARA ORDENAÇÃO AO SACERDÓCIO DE MELQUISEDEQUE */}
              <div className="space-y-2 pt-1 border-t border-outline-variant/15">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm sm:text-base text-on-surface flex items-center gap-2">
                    <IconBadge icon="military_tech" variant="primary" size="sm" />
                    <span>Apoios para o Sacerdócio de Melquisedeque</span>
                  </h3>
                  <span className="text-xs font-semibold text-on-surface-variant">
                    {session.melchizedekOrdinations?.length || 0} candidato(s)
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-primary/5 border border-primary/15 text-xs text-on-surface leading-relaxed italic">
                  &ldquo;Propõe-se que apoiemos os seguintes irmãos para receberem o Sacerdócio de Melquisedeque e serem ordenados ao respectivo ofício. Os que forem a favor queiram manifestar-se pelo voto de apoio.&rdquo;
                </div>

                {(!session.melchizedekOrdinations || session.melchizedekOrdinations.length === 0) ? (
                  <p className="text-xs text-on-surface-variant italic py-1">
                    Nenhum irmão indicado para ordenação nesta sessão.
                  </p>
                ) : (
                  <div className="grid gap-2 pt-1">
                    {session.melchizedekOrdinations.map((cand, idx) => (
                      <div
                        key={cand.id || idx}
                        className="p-3 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div>
                            <p className="font-bold text-sm sm:text-base text-on-surface">{cand.name}</p>
                            <p className="text-xs text-on-surface-variant">
                              Para o ofício de <strong>{cand.office}</strong> {cand.unitName ? `· ${cand.unitName}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-success-container/70 text-success-deep border border-success-container">
                          Apoiado
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Desobrigações e Novos Chamados */}
              {((session.stakeReleases && session.stakeReleases.length > 0) || (session.stakeSustainings && session.stakeSustainings.length > 0)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant/15">
                  {session.stakeReleases && session.stakeReleases.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-error block">
                        Desobrigações e Votos de Agradecimento
                      </span>
                      <div className="space-y-1">
                        {session.stakeReleases.map((r, idx) => (
                          <div key={r.id || idx} className="text-xs p-2 rounded-lg bg-surface-container-low border border-outline-variant/20">
                            <strong className="text-on-surface block">{r.name}</strong>
                            <span className="text-on-surface-variant">{r.calling}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {session.stakeSustainings && session.stakeSustainings.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-management block">
                        Novos Oficiais Apoiados na Estaca
                      </span>
                      <div className="space-y-1">
                        {session.stakeSustainings.map((s, idx) => (
                          <div key={s.id || idx} className="text-xs p-2 rounded-lg bg-surface-container-low border border-outline-variant/20">
                            <strong className="text-on-surface block">{s.name}</strong>
                            <span className="text-on-surface-variant">{s.calling}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* ETAPA 4: MENSAGENS DO EVANGELHO E MÚSICA */}
        <SectionCard
          id="messages"
          number="4"
          title="Mensagens do Evangelho e Hino Intermediário"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-4">
            {/* 1º Bloco de Mensagens */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Primeiro Bloco de Mensagens
              </span>

              {firstBlockSpeakers.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1">
                  Nenhum orador programado para o primeiro bloco.
                </p>
              ) : (
                <div className="grid gap-2">
                  {firstBlockSpeakers.map((spk, idx) => (
                    <div
                      key={spk.id || idx}
                      className="p-3.5 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div>
                          <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl font-black' : 'text-sm sm:text-base')}>
                            {spk.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant pt-0.5">
                            {spk.role && <span className="font-semibold text-management">{spk.role}</span>}
                            {spk.topic && <span>Tema: &ldquo;{spk.topic}&rdquo;</span>}
                          </div>
                        </div>
                      </div>

                      {spk.expectedTime && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant shrink-0">
                          {spk.expectedTime}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HINO INTERMEDIÁRIO (OU CORAL DA ESTACA) */}
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-900">
                  Hino Intermediário / Apresentação Musical Especial
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-300">
                  {session.intermediateHymnType === 'choir' ? (session.intermediatePerformer || 'Coral da Estaca') : 'Congregação'}
                </span>
              </div>

              <HymnDisplay
                number={session.intermediateHymnNumber}
                title={session.intermediateHymnTitle}
                performer={session.intermediatePerformer}
                isPulpit={isPulpitMode}
              />
            </div>

            {/* 2º Bloco de Mensagens: Presidência da Estaca & Autoridade Presidente */}
            <div className="space-y-2 pt-2 border-t border-outline-variant/15">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Segundo Bloco de Mensagens & Autoridade Presidente
              </span>

              {secondBlockSpeakers.length === 0 ? (
                <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 text-xs text-on-surface-variant">
                  <p>
                    Geralmente composto pelos Conselheiros da Estaca, Presidente da Estaca e Discurso de Encerramento pela <strong>Autoridade Presidente</strong> ({session.presidingAuthority || 'Presidente da Estaca'}).
                  </p>
                </div>
              ) : (
                <div className="grid gap-2">
                  {secondBlockSpeakers.map((spk, idx) => (
                    <div
                      key={spk.id || idx}
                      className="p-3.5 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-management/10 text-management font-bold text-xs flex items-center justify-center shrink-0">
                          {firstBlockSpeakers.length + idx + 1}
                        </span>
                        <div>
                          <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl font-black' : 'text-sm sm:text-base')}>
                            {spk.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant pt-0.5">
                            {spk.role && <span className="font-semibold text-management">{spk.role}</span>}
                            {spk.topic && <span>Tema: &ldquo;{spk.topic}&rdquo;</span>}
                          </div>
                        </div>
                      </div>

                      {spk.expectedTime && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant shrink-0">
                          {spk.expectedTime}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </SectionCard>

        {/* ETAPA 5: ENCERRAMENTO */}
        <SectionCard
          id="closing"
          number="5"
          title="Encerramento"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-4">
            {/* Último Hino */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Último Hino / Hino de Encerramento
              </span>
              <HymnDisplay
                number={session.closingHymnNumber}
                title={session.closingHymnTitle}
                isPulpit={isPulpitMode}
              />
            </div>

            {/* Oração de Encerramento */}
            <div className="pt-2 border-t border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Última Oração / Oração de Encerramento
              </span>
              <p className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg sm:text-xl font-extrabold' : 'text-base')}>
                {session.closingPrayer || <span className="text-on-surface-variant font-normal italic">—</span>}
              </p>
            </div>

            {session.postludeMusic && (
              <div className="pt-2 border-t border-outline-variant/15 text-xs text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="headphones" size={16} className="text-management shrink-0" />
                <span>Pós-lúdio: <strong>{session.postludeMusic}</strong></span>
              </div>
            )}
          </div>
        </SectionCard>

        {/* ETAPA 6: ANOTAÇÕES E ATAS LIVRES */}
        {session.minuteNotes && (
          <SectionCard
            id="notes"
            number="6"
            title="Anotações e Ata Oficial da Reunião"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-xs sm:text-sm text-on-surface whitespace-pre-wrap leading-relaxed">
              {session.minuteNotes}
            </div>
          </SectionCard>
        )}
      </main>

      {/* ======================================================== */}
      {/* MODAL COMPLETO DE EDIÇÃO DA ATA DA CONFERÊNCIA DA ESTACA  */}
      {/* ======================================================== */}
      <AppDialog
        isOpen={editMinuteModalOpen}
        onClose={() => setEditMinuteModalOpen(false)}
        title="Editar Ata da Sessão da Conferência"
        className="max-w-3xl"
      >
        <div className="space-y-4 pt-1">
          {/* Navegação por Abas do Editor */}
          <div className="flex border-b border-outline-variant/20 overflow-x-auto gap-2 pb-1" role="tablist">
            <button
              type="button"
              onClick={() => setActiveEditorTab('info')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer',
                activeEditorTab === 'info'
                  ? 'bg-management/15 text-management border border-management/30'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              1. Informações
            </button>
            <button
              type="button"
              onClick={() => setActiveEditorTab('opening')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer',
                activeEditorTab === 'opening'
                  ? 'bg-management/15 text-management border border-management/30'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              2. Músicos & Abertura
            </button>
            <button
              type="button"
              onClick={() => setActiveEditorTab('affairs')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer',
                activeEditorTab === 'affairs'
                  ? 'bg-management/15 text-management border border-management/30'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              3. Assuntos & Melquisedeque
            </button>
            <button
              type="button"
              onClick={() => setActiveEditorTab('messages')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer',
                activeEditorTab === 'messages'
                  ? 'bg-management/15 text-management border border-management/30'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              4. Mensagens & Hino Interm.
            </button>
            <button
              type="button"
              onClick={() => setActiveEditorTab('closing')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer',
                activeEditorTab === 'closing'
                  ? 'bg-management/15 text-management border border-management/30'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              5. Encerramento & Notas
            </button>
          </div>

          {/* CONTEÚDO DAS ABAS */}
          <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-4">
            {/* ABA 1: INFORMAÇÕES GERAIS */}
            {activeEditorTab === 'info' && (
              <div className="space-y-3.5">
                <Input
                  label="Título da Sessão"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Sessão Geral, Sessão de Liderança"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Data (DD/MM/AAAA)"
                    value={dateBR}
                    onChange={(e) => setDateBR(e.target.value)}
                    placeholder="DD/MM/AAAA"
                  />

                  <Input
                    label="Horário"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>

                <Input
                  label="Local da Sessão"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Autoridade Presidente"
                    value={presidingAuthority}
                    onChange={(e) => setPresidingAuthority(e.target.value)}
                  />

                  <Select
                    label="Chamado da Autoridade"
                    value={presidingAuthorityRole}
                    onChange={(e) => setPresidingAuthorityRole(e.target.value)}
                    options={[
                      { value: 'Setenta de Área', label: 'Setenta de Área' },
                      { value: 'Autoridade Geral', label: 'Autoridade Geral' },
                      { value: 'Presidente da Estaca', label: 'Presidente da Estaca' },
                      { value: 'Líder Designado', label: 'Líder Designado' },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Líder Dirigente"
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

                <Input
                  label="Tema Específico da Sessão"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  placeholder="Ex: Prosseguir com Firmeza em Cristo"
                />
              </div>
            )}

            {/* ABA 2: MÚSICOS E ABERTURA */}
            {activeEditorTab === 'opening' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    label="Intérprete de Sinais (LIBRAS)"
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

                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                    Boas-vindas e Avisos do Púlpito
                  </span>
                  <textarea
                    rows={2}
                    value={welcomeAndAnnouncements}
                    onChange={(e) => setWelcomeAndAnnouncements(e.target.value)}
                    placeholder="Reconhecimento de visitantes, boas-vindas às famílias e avisos da estaca..."
                    className="w-full text-xs sm:text-sm p-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest text-on-surface focus:outline-none focus:border-management"
                  />
                </div>
              </div>
            )}

            {/* ABA 3: ASSUNTOS DA ESTACA & SACERDÓCIO DE MELQUISEDEQUE */}
            {activeEditorTab === 'affairs' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-container-low border border-outline-variant/30">
                  <input
                    type="checkbox"
                    id="chk-stake-affairs"
                    checked={hasStakeAffairs}
                    onChange={(e) => setHasStakeAffairs(e.target.checked)}
                    className="w-4 h-4 rounded text-management accent-management cursor-pointer"
                  />
                  <label htmlFor="chk-stake-affairs" className="text-xs text-on-surface cursor-pointer space-y-0.5">
                    <span className="font-bold block">Esta sessão inclui assuntos administrativos e apoios da estaca</span>
                    <span className="text-on-surface-variant block">
                      Típico da Sessão Geral de Domingo e da Sessão de Liderança do Sacerdócio.
                    </span>
                  </label>
                </div>

                {hasStakeAffairs && (
                  <div className="space-y-4 pt-2">
                    {/* Candidatos ao Sacerdócio de Melquisedeque */}
                    <div className="space-y-2 p-3.5 rounded-xl bg-primary/5 border border-primary/20">
                      <span className="text-xs font-black uppercase tracking-wider text-primary block">
                        Apoio para Ordenação ao Sacerdócio de Melquisedeque
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input
                          label="Nome do Irmão"
                          value={tempMelchName}
                          onChange={(e) => setTempMelchName(e.target.value)}
                          placeholder="Ex: João da Silva"
                        />
                        <Select
                          label="Ofício"
                          value={tempMelchOffice}
                          onChange={(e) => setTempMelchOffice(e.target.value)}
                          options={[
                            { value: 'elder', label: 'Élder' },
                            { value: 'high_priest', label: 'Sumo Sacerdote' },
                          ]}
                        />
                        <Input
                          label="Ala / Ramo"
                          value={tempMelchUnit}
                          onChange={(e) => setTempMelchUnit(e.target.value)}
                          placeholder="Ex: Ala Amazonas"
                        />
                      </div>

                      <div className="flex justify-end pt-1">
                        <SecondaryButton type="button" onClick={handleAddMelchCandidate} iconLeft="add">
                          Adicionar candidato
                        </SecondaryButton>
                      </div>

                      {melchizedekOrdinations.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-primary/15">
                          {melchizedekOrdinations.map((cand) => (
                            <div
                              key={cand.id}
                              className="p-2.5 rounded-lg bg-surface border border-outline-variant/30 flex items-center justify-between text-xs"
                            >
                              <span>
                                <strong>{cand.name}</strong> — {cand.office} {cand.unitName ? `(${cand.unitName})` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveMelchCandidate(cand.id)}
                                className="text-error hover:underline font-bold"
                              >
                                Remover
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Desobrigações e Agradecimentos */}
                    <div className="space-y-2 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                      <span className="text-xs font-bold uppercase tracking-wider text-error block">
                        Desobrigações e Votos de Agradecimento da Estaca
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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

                      <div className="flex justify-end pt-1">
                        <SecondaryButton type="button" onClick={handleAddRelease} iconLeft="add">
                          Adicionar desobrigação
                        </SecondaryButton>
                      </div>

                      {stakeReleases.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {stakeReleases.map((r) => (
                            <div
                              key={r.id}
                              className="p-2 rounded-lg bg-surface border border-outline-variant/20 flex items-center justify-between text-xs"
                            >
                              <span><strong>{r.name}</strong> · {r.calling}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveRelease(r.id)}
                                className="text-error hover:underline"
                              >
                                Remover
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Novos Chamados Apoiados na Estaca */}
                    <div className="space-y-2 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                      <span className="text-xs font-bold uppercase tracking-wider text-management block">
                        Novos Líderes Chamados e Apoiados na Estaca
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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

                      <div className="flex justify-end pt-1">
                        <SecondaryButton type="button" onClick={handleAddSustaining} iconLeft="add">
                          Adicionar apoio
                        </SecondaryButton>
                      </div>

                      {stakeSustainings.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {stakeSustainings.map((s) => (
                            <div
                              key={s.id}
                              className="p-2 rounded-lg bg-surface border border-outline-variant/20 flex items-center justify-between text-xs"
                            >
                              <span><strong>{s.name}</strong> · {s.calling}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSustaining(s.id)}
                                className="text-error hover:underline"
                              >
                                Remover
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ABA 4: MENSAGENS & HINO INTERMEDIÁRIO */}
            {activeEditorTab === 'messages' && (
              <div className="space-y-4">
                {/* Hino Intermediário */}
                <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-900 block">
                    Hino Intermediário / Apresentação Especial
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Select
                      label="Execução"
                      value={intermediateHymnType}
                      onChange={(e) => setIntermediateHymnType(e.target.value as any)}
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

                {/* Adicionar Oradores */}
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-management block">
                    Adicionar Orador / Mensagem
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="Nome do Participante"
                      value={tempSpeakerName}
                      onChange={(e) => setTempSpeakerName(e.target.value)}
                    />

                    <Input
                      label="Chamado / Unidade"
                      value={tempSpeakerRole}
                      onChange={(e) => setTempSpeakerRole(e.target.value)}
                      placeholder="Ex: Presidente da Moças, Ala Amazonas"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <Input
                        label="Tema do Discurso"
                        value={tempSpeakerTopic}
                        onChange={(e) => setTempSpeakerTopic(e.target.value)}
                        placeholder="Ex: A Luz de Cristo em Nossa Vida"
                      />
                    </div>

                    <Select
                      label="Momento da Fala"
                      value={tempSpeakerBlock}
                      onChange={(e) => setTempSpeakerBlock(e.target.value as any)}
                      options={[
                        { value: 'first', label: 'Antes do Hino Interm.' },
                        { value: 'second', label: 'Depois do Hino Interm.' },
                      ]}
                    />
                  </div>

                  <div className="flex justify-end pt-1">
                    <SecondaryButton type="button" onClick={handleAddSpeaker} iconLeft="add">
                      Adicionar orador à ata
                    </SecondaryButton>
                  </div>
                </div>

                {/* Lista de Oradores Cadastrados */}
                {speakersList.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                      Oradores Programados ({speakersList.length})
                    </span>
                    {speakersList.map((spk, idx) => (
                      <div
                        key={spk.id || idx}
                        className="p-3 rounded-xl bg-surface border border-outline-variant/30 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-sm text-on-surface">
                            {idx + 1}. {spk.name} {spk.role ? `(${spk.role})` : ''}
                          </p>
                          <p className="text-on-surface-variant">
                            {spk.topic ? `Tema: "${spk.topic}" · ` : ''}
                            {spk.block === 'second' ? 'Após o hino intermediário' : 'Antes do hino intermediário'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSpeaker(spk.id)}
                          className="text-error hover:underline font-bold"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ABA 5: ENCERRAMENTO E NOTAS */}
            {activeEditorTab === 'closing' && (
              <div className="space-y-3.5">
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

                <div className="space-y-1 pt-2 border-t border-outline-variant/20">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                    Observações e Notas Livres da Ata
                  </span>
                  <textarea
                    rows={4}
                    value={minuteNotes}
                    onChange={(e) => setMinuteNotes(e.target.value)}
                    placeholder="Registre aqui anotações administrativas, instruções espirituais da autoridade presidente ou observações para o arquivo da estaca..."
                    className="w-full text-xs sm:text-sm p-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest text-on-surface focus:outline-none focus:border-management"
                  />
                </div>
              </div>
            )}
          </div>

          {/* RODAPÉ DO MODAL */}
          <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20">
            <button
              type="button"
              onClick={() => {
                setEditMinuteModalOpen(false);
                setConfirmDeleteSessionOpen(true);
              }}
              className="text-xs font-bold text-error hover:underline cursor-pointer"
            >
              Excluir sessão
            </button>

            <div className="flex items-center gap-2">
              <SecondaryButton type="button" onClick={() => setEditMinuteModalOpen(false)}>
                Cancelar
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleSaveMinute}>
                Salvar Ata da Conferência
              </PrimaryButton>
            </div>
          </div>
        </div>
      </AppDialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO DA SESSÃO */}
      <ConfirmDialog
        isOpen={confirmDeleteSessionOpen}
        onCancel={() => setConfirmDeleteSessionOpen(false)}
        onConfirm={handleDeleteSession}
        title="Excluir Sessão da Conferência"
        description="Tem certeza de que deseja excluir esta sessão? A ata, oradores e frequências vinculadas serão removidos."
        confirmText="Sim, excluir sessão"
        cancelText="Voltar"
        isDestructive={true}
      />
    </div>
  );
}

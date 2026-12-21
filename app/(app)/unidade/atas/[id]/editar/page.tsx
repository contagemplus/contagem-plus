'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  AppBottomSheet,
  Card,
  Input,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StepTransition,
  TextArea,
  Switch,
  useSlidingIndicator,
  toast,
} from '@/components/design-system';
import { cn } from '@/lib/utils';
import type { SacramentalMeetingRecord, Member, WelcomeMemberTemplates, UnitCalling } from '@/lib/types';
import { generateId } from '@/lib/utils/id';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import {
  WelcomeMemberTemplatesService,
  SacramentalMinutesService,
  formatAtaDate,
  resolveAtaUnitDisplay,
} from '@/lib/services/sacramental-minutes';
import { MemberAutocomplete } from '@/components/unit/member-autocomplete';
import { CallingAutocomplete } from '@/components/unit/calling-autocomplete';
import { HymnSelector } from '@/components/unit/hymn-selector';

type MinuteEditorSection = 'info' | 'opening' | 'affairs' | 'sacrament' | 'messages' | 'closing';

export default function EditarAtaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const routeParams = useParams();
  const ataId = typeof routeParams?.id === 'string' ? routeParams.id : Array.isArray(routeParams?.id) ? routeParams.id[0] : '';

  const [meeting, setMeeting] = useState<SacramentalMeetingRecord | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Aba 1: Informações
  const [time, setTime] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<'ala' | 'ramo'>('ala');
  const [presidedBy, setPresidedBy] = useState('');
  const [presidedById, setPresidedById] = useState<string | undefined>();
  const [conductedBy, setConductedBy] = useState('');
  const [conductedById, setConductedById] = useState<string | undefined>();
  const [isFastAndTestimony, setIsFastAndTestimony] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Aba 2: Abertura
  const [welcomeAndAcknowledgments, setWelcomeAndAcknowledgments] = useState('');
  const [announcements, setAnnouncements] = useState('');
  const [chorister, setChorister] = useState('');
  const [choristerId, setChoristerId] = useState<string | undefined>();
  const [organist, setOrganist] = useState('');
  const [organistId, setOrganistId] = useState<string | undefined>();
  const [openingHymn, setOpeningHymn] = useState('');
  const [openingHymnId, setOpeningHymnId] = useState<string | undefined>();
  const [openingHymnNumber, setOpeningHymnNumber] = useState<number | undefined>();
  const [openingPrayer, setOpeningPrayer] = useState('');
  const [openingPrayerId, setOpeningPrayerId] = useState<string | undefined>();

  // Aba 3: Assuntos da Ala e Estaca
  const [releases, setReleases] = useState<{ id: string; person: string; personId?: string; gender?: string; calling: string }[]>([]);
  const [sustainings, setSustainings] = useState<{ id: string; person: string; personId?: string; gender?: string; calling: string }[]>([]);
  const [ordinations, setOrdinations] = useState<{ id: string; name: string; nameId?: string; office: string }[]>([]);
  const [welcomes, setWelcomes] = useState<{ 
    id: string; 
    personFamily: string; 
    personFamilyId?: string; 
    type: 'mudanca' | 'novo_membro';
    quantity?: 'uma_pessoa' | 'mais_pessoas' | 'familia';
    gender?: 'M' | 'F' | 'grupo' | 'familia';
    templateUsed?: string;
    finalGeneratedText?: string;
  }[]>([]);
  const [simplifiedAffairs, setSimplifiedAffairs] = useState<boolean>(false);

  // Aba 4: Sacramento
  const [sacramentHymn, setSacramentHymn] = useState('');
  const [sacramentHymnId, setSacramentHymnId] = useState<string | undefined>();
  const [sacramentHymnNumber, setSacramentHymnNumber] = useState<number | undefined>();

  // Aba 5: Mensagens do Evangelho
  const [messages, setMessages] = useState<{ id: string; person: string; personId?: string; type: 'mensagem' | 'testemunho'; theme?: string; expectedTime?: string; }[]>([]);
  const [specialHymn, setSpecialHymn] = useState('');
  const [specialHymnId, setSpecialHymnId] = useState<string | undefined>();
  const [specialHymnNumber, setSpecialHymnNumber] = useState<number | undefined>();
  const [specialHymnAfterMessageIndex, setSpecialHymnAfterMessageIndex] = useState<number>(0);

  // Aba 6: Encerramento
  const [closingMessage, setClosingMessage] = useState('');
  const [closingHymn, setClosingHymn] = useState('');
  const [closingHymnId, setClosingHymnId] = useState<string | undefined>();
  const [closingHymnNumber, setClosingHymnNumber] = useState<number | undefined>();
  const [closingPrayer, setClosingPrayer] = useState('');
  const [closingPrayerId, setClosingPrayerId] = useState<string | undefined>();

  // Navegação de abas
  const [activeSection, setActiveSection] = useState<MinuteEditorSection>('info');
  const [sectionDirection, setSectionDirection] = useState<'forward' | 'backward'>('forward');
  const sectionTabsRef = useRef<HTMLDivElement>(null);
  const sectionPillRef = useSlidingIndicator(activeSection, sectionTabsRef);
  const [tabsMounted, setTabsMounted] = useState(false);

  useEffect(() => {
    if (isLoaded && meeting) {
      setTabsMounted(true);
    }
  }, [isLoaded, meeting]);

  const [members, setMembers] = useState<Member[]>([]);
  const [unitCallings, setUnitCallings] = useState<UnitCalling[]>([]);
  const [welcomeTemplates, setWelcomeTemplates] = useState<WelcomeMemberTemplates | null>(null);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [activeTemplateCategory, setActiveTemplateCategory] = useState<'mudanca' | 'converso'>('mudanca');

  useEffect(() => {
    if (user?.unitId) {
      const dbMembers = db.getMembers(user.unitId);
      if (dbMembers) setMembers(dbMembers);

      const dbCallings = db.getUnitCallings(user.unitId);
      if (dbCallings) setUnitCallings(dbCallings);
      
      const templates = WelcomeMemberTemplatesService.get(user.unitId);
      setWelcomeTemplates(templates);

      if (ataId) {
        const found = SacramentalMinutesService.getById(user.unitId, ataId);
        if (found) {
          setMeeting(found);
          setTime(found.time || '');

          const profile = db.getUnitProfile(user.unitId);
          const unit = db.getUnit(user.unitId);
          const resolvedUnit = resolveAtaUnitDisplay(unit, profile);
          const currentUnitType: 'ala' | 'ramo' = found.unitType || resolvedUnit.unitType;
          const currentUnitName =
            found.unitName ||
            SacramentalMinutesService.resolveUnitInfo(unit?.id || '', unit?.name, currentUnitType).fullUnitName;

          setUnitType(currentUnitType);
          setUnitName(currentUnitName);
          setPresidedBy(found.presidedBy || '');
          setPresidedById(found.presidedById);
          setConductedBy(found.conductedBy || '');
          setConductedById(found.conductedById);
          setIsFastAndTestimony(found.isFastAndTestimony || false);

          setWelcomeAndAcknowledgments(found.welcomeAndAcknowledgments || '');
          setAnnouncements(found.announcements || '');
          setChorister(found.chorister || '');
          setChoristerId(found.choristerId);
          setOrganist(found.organist || '');
          setOrganistId(found.organistId);
          setOpeningHymn(found.openingHymn || '');
          setOpeningHymnId(found.openingHymnId);
          setOpeningHymnNumber(found.openingHymnNumber);
          setOpeningPrayer(found.openingPrayer || '');
          setOpeningPrayerId(found.openingPrayerId);

          setReleases(found.releases || []);
          setSustainings(found.sustainings || []);
          setOrdinations(found.ordinations || []);
          setWelcomes(found.welcomes || []);
          setSimplifiedAffairs(found.simplifiedAffairs ?? false);

          setSacramentHymn(found.sacramentHymn || '');
          setSacramentHymnId(found.sacramentHymnId);
          setSacramentHymnNumber(found.sacramentHymnNumber);

          setMessages(found.messages || []);
          setSpecialHymn(found.specialHymn || '');
          setSpecialHymnId(found.specialHymnId);
          setSpecialHymnNumber(found.specialHymnNumber);
          setSpecialHymnAfterMessageIndex(found.specialHymnAfterMessageIndex ?? 0);

          setClosingMessage(found.closingMessage || '');
          setClosingHymn(found.closingHymn || '');
          setClosingHymnId(found.closingHymnId);
          setClosingHymnNumber(found.closingHymnNumber);
          setClosingPrayer(found.closingPrayer || '');
          setClosingPrayerId(found.closingPrayerId);
        }
        setIsLoaded(true);
      }
    }
  }, [user?.unitId, ataId]);

  // Mapa de membroId -> Chamado atual para busca e preenchimento
  const callingsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of unitCallings) {
      if (c.memberId && c.title) {
        map.set(c.memberId, c.title);
      }
    }
    return map;
  }, [unitCallings]);

  // Lista de atas anteriores para auto-preenchimento
  const pastAtas = useMemo(() => {
    if (!user?.unitId || !meeting) return [];
    return SacramentalMinutesService.getAll(user.unitId)
      .filter(a => a.id !== meeting.id && a.date <= meeting.date)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [user, meeting]);

  const handleAutoFillFromPrevious = (prevId: string) => {
    if (!user?.unitId) return;
    const prev = SacramentalMinutesService.getById(user.unitId, prevId);
    if (!prev) return;

    if (prev.time) setTime(prev.time);
    if (prev.presidedBy) {
      setPresidedBy(prev.presidedBy);
      setPresidedById(prev.presidedById);
    }
    if (prev.conductedBy) {
      setConductedBy(prev.conductedBy);
      setConductedById(prev.conductedById);
    }
    if (prev.chorister) {
      setChorister(prev.chorister);
      setChoristerId(prev.choristerId);
    }
    if (prev.organist) {
      setOrganist(prev.organist);
      setOrganistId(prev.organistId);
    }
    if (prev.welcomeAndAcknowledgments) setWelcomeAndAcknowledgments(prev.welcomeAndAcknowledgments);
    if (prev.announcements) setAnnouncements(prev.announcements);

    if (prev.openingHymn) {
      setOpeningHymn(prev.openingHymn);
      setOpeningHymnId(prev.openingHymnId);
      setOpeningHymnNumber(prev.openingHymnNumber);
    }
    if (prev.openingPrayer) {
      setOpeningPrayer(prev.openingPrayer);
      setOpeningPrayerId(prev.openingPrayerId);
    }
    if (prev.sacramentHymn) {
      setSacramentHymn(prev.sacramentHymn);
      setSacramentHymnId(prev.sacramentHymnId);
      setSacramentHymnNumber(prev.sacramentHymnNumber);
    }
    if (prev.specialHymn) {
      setSpecialHymn(prev.specialHymn);
      setSpecialHymnId(prev.specialHymnId);
      setSpecialHymnNumber(prev.specialHymnNumber);
      setSpecialHymnAfterMessageIndex(prev.specialHymnAfterMessageIndex ?? 0);
    }
    if (prev.closingHymn) {
      setClosingHymn(prev.closingHymn);
      setClosingHymnId(prev.closingHymnId);
      setClosingHymnNumber(prev.closingHymnNumber);
    }
    if (prev.closingPrayer) {
      setClosingPrayer(prev.closingPrayer);
      setClosingPrayerId(prev.closingPrayerId);
    }

    toast.success(`Dados da ata de ${formatAtaDate(prev.date)} preenchidos com sucesso!`);
  };

  const handleSaveTemplates = () => {
    if (welcomeTemplates) {
      WelcomeMemberTemplatesService.save(welcomeTemplates);
      setShowTemplatesModal(false);
      toast.success('Modelos de frases salvos com sucesso!');
    }
  };

  const computeWelcomeText = (
    w: { personFamily: string; type: 'mudanca' | 'novo_membro'; quantity?: 'uma_pessoa' | 'mais_pessoas' | 'familia'; gender?: 'M' | 'F' | 'grupo' | 'familia' | string },
    templates: WelcomeMemberTemplates
  ) => {
    if (!w.personFamily) return '';
    const isNovo = w.type === 'novo_membro';

    let tmpl = isNovo 
      ? (templates.convertMaleTemplate || 'Gostaríamos de dar as boas-vindas ao irmão [Nome], que foi recentemente batizado e confirmado membro da Igreja.')
      : templates.maleTemplate;

    if (w.quantity === 'familia' || w.gender === 'familia') {
      tmpl = isNovo 
        ? (templates.convertFamilyTemplate || 'Gostaríamos de dar as boas-vindas à família [Nome], que foram recentemente batizados e confirmados membros da Igreja.')
        : templates.familyTemplate;
    } else if (w.quantity === 'mais_pessoas' || w.gender === 'grupo') {
      tmpl = isNovo 
        ? (templates.convertPluralTemplate || 'Gostaríamos de dar as boas-vindas aos irmãos e irmãs [Nomes], que foram recentemente batizados e confirmados membros da Igreja.')
        : templates.pluralTemplate;
    } else if (w.gender === 'F') {
      tmpl = isNovo 
        ? (templates.convertFemaleTemplate || 'Gostaríamos de dar as boas-vindas à irmã [Nome], que foi recentemente batizada e confirmada membro da Igreja.')
        : templates.femaleTemplate;
    }
    return tmpl.replace(/\[Nomes?\]/i, w.personFamily);
  };

  const handleSave = () => {
    if (!meeting || isSubmitting) return;
    setIsSubmitting(true);
    
    try {
      const processedWelcomes = welcomes.map(w => {
        let finalGeneratedText = w.finalGeneratedText;
        const templateUsed = w.type === 'novo_membro' ? 'converso' : 'mudanca';
        if (!finalGeneratedText && welcomeTemplates) {
          finalGeneratedText = computeWelcomeText(w, welcomeTemplates);
        }
        return { ...w, templateUsed, finalGeneratedText: finalGeneratedText || '' };
      });

      const hasNewConvertWelcomes = processedWelcomes.some(w => w.type === 'novo_membro');
      const hasTransferWelcomes = processedWelcomes.some(w => w.type !== 'novo_membro');
      const resolvedSupportText =
        hasNewConvertWelcomes && !hasTransferWelcomes
          ? (welcomeTemplates?.convertSupportTemplate || welcomeTemplates?.supportTemplate || "Estamos felizes em recebê-los. Aqueles que desejarem demonstrar apoio, manifestem-se.")
          : (welcomeTemplates?.supportTemplate || welcomeTemplates?.convertSupportTemplate || "Estamos felizes em recebê-los. Aqueles que desejarem demonstrar apoio, manifestem-se.");

      const updatedRecord: SacramentalMeetingRecord = {
        ...meeting,
        time,
        unitType,
        unitName,
        presidedBy,
        presidedById,
        conductedBy,
        conductedById,
        isFastAndTestimony,
        welcomeAndAcknowledgments,
        announcements,
        chorister,
        choristerId,
        organist,
        organistId,
        openingHymn,
        openingHymnId,
        openingHymnNumber,
        openingPrayer,
        openingPrayerId,
        releases,
        sustainings,
        ordinations,
        welcomes: processedWelcomes,
        welcomeSupportText: resolvedSupportText,
        simplifiedAffairs,
        sacramentHymn,
        sacramentHymnId,
        sacramentHymnNumber,
        messages: isFastAndTestimony
          ? messages.map(m => ({ ...m, type: 'testemunho' as const, theme: '', expectedTime: '' }))
          : messages,
        specialHymn,
        specialHymnId,
        specialHymnNumber,
        specialHymnAfterMessageIndex,
        closingMessage,
        closingHymn,
        closingHymnId,
        closingHymnNumber,
        closingPrayer,
        closingPrayerId,
        updatedAt: new Date().toISOString()
      };

      SacramentalMinutesService.save(updatedRecord);
      toast.success('Ata sacramental salva com sucesso!');
      router.push(`/unidade/atas/${meeting.id}`);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao salvar ata. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  // Seções com o ícone do sacramento atualizado para pão (bakery_dining)
  const sections: { id: MinuteEditorSection; title: string; shortTitle: string; icon: string; hasData: boolean }[] = [
    { id: 'info', title: '1. Informações', shortTitle: '1. Info', icon: 'info', hasData: Boolean(presidedBy || conductedBy || time) },
    { id: 'opening', title: '2. Abertura', shortTitle: '2. Abertura', icon: 'door_open', hasData: Boolean(openingHymn || openingPrayer || chorister || organist) },
    { id: 'affairs', title: '3. Assuntos da Ala e Estaca', shortTitle: '3. Assuntos', icon: 'assignment', hasData: Boolean(releases.length || sustainings.length || ordinations.length || welcomes.length) },
    { id: 'sacrament', title: '4. Sacramento', shortTitle: '4. Sacramento', icon: 'bakery_dining', hasData: Boolean(sacramentHymn) },
    { id: 'messages', title: isFastAndTestimony ? '5. Testemunhos' : '5. Mensagens do Evangelho', shortTitle: isFastAndTestimony ? '5. Testemunhos' : '5. Mensagens', icon: isFastAndTestimony ? 'record_voice_over' : 'menu_book', hasData: Boolean(messages.length || specialHymn) },
    { id: 'closing', title: '6. Encerramento', shortTitle: '6. Fim', icon: 'task_alt', hasData: Boolean(closingHymn || closingPrayer || closingMessage) },
  ];

  const currentSectionIndex = sections.findIndex(s => s.id === activeSection);
  const isFirstSection = currentSectionIndex === 0;
  const isLastSection = currentSectionIndex === sections.length - 1;

  const selectSection = (nextId: MinuteEditorSection) => {
    const nextIdx = sections.findIndex(s => s.id === nextId);
    setSectionDirection(nextIdx >= currentSectionIndex ? 'forward' : 'backward');
    setActiveSection(nextId);
  };

  const goToNextSection = () => {
    if (!isLastSection) {
      setSectionDirection('forward');
      setActiveSection(sections[currentSectionIndex + 1].id);
    }
  };
  const goToPrevSection = () => {
    if (!isFirstSection) {
      setSectionDirection('backward');
      setActiveSection(sections[currentSectionIndex - 1].id);
    }
  };

  if (!isLoaded || !meeting) {
    return (
      <div className="w-full max-w-5xl mx-auto py-4">
        <RouteLoadingView title="Carregando ata sacramental..." variant="detail" />
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-4 md:pb-24 gap-3.5 max-w-5xl mx-auto w-full min-w-0">
      {/* CABEÇALHO */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <button 
            onClick={() => router.push(`/unidade/atas/${meeting.id}`)}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors shrink-0"
            title="Voltar para ata"
            aria-label="Voltar para ata"
          >
            <MaterialSymbol name="arrow_back" size={24} />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface truncate">
              Editar Ata Sacramental
            </h1>
            <p className="typography-caption text-on-surface-variant truncate">
              {formatAtaDate(meeting.date)} • {meeting.groupName || unitName}
            </p>
          </div>
        </div>

        <PrimaryButton
          onClick={handleSave}
          disabled={isSubmitting}
          isLoading={isSubmitting}
          iconLeft="check"
          className="h-9 px-3.5 text-xs font-semibold shadow-sm shrink-0"
        >
          Salvar
        </PrimaryButton>
      </div>

      {/* SELEÇÃO PARA AUTO-PREENCHER COM ATA ANTERIOR */}
      {pastAtas.length > 0 && (
        <Card className="p-4 bg-primary/5 border border-primary/20 rounded-2xl shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="auto_fix_high" size={22} />
              </div>
              <div>
                <p className="text-sm font-bold text-on-surface">Auto-preencher com dados da ata anterior</p>
                <p className="text-xs text-on-surface-variant">Copie participantes, dirigentes e hinos de reuniões anteriores</p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                className="bg-surface border border-outline-variant rounded-xl px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-primary w-full sm:w-60 cursor-pointer shadow-sm"
                onChange={(e) => {
                  if (e.target.value) {
                    handleAutoFillFromPrevious(e.target.value);
                    e.target.value = '';
                  }
                }}
                defaultValue=""
              >
                <option value="" disabled>Selecionar ata anterior...</option>
                {pastAtas.map(p => (
                  <option key={p.id} value={p.id}>
                    {formatAtaDate(p.date)} {p.groupName ? `(${p.groupName})` : ''} {p.isFastAndTestimony ? '(Jejum)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      )}

      {/* ABAS DE NAVEGAÇÃO MOBILE FIRST - ROLAGEM RIGIDAMENTE ISOLADA */}
      <div className="w-full max-w-full min-w-0 overflow-hidden">
        <div
          ref={sectionTabsRef}
          role="tablist"
          aria-label="Seções da ata sacramental"
          className="relative flex items-center gap-1.5 overflow-x-auto py-1 px-1 w-full rounded-2xl bg-surface-container-low border border-outline-variant/30 overscroll-x-contain [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          <span
            ref={sectionPillRef}
            aria-hidden="true"
            className={cn(
              "t-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-primary shadow-xs",
              !tabsMounted && "opacity-0"
            )}
          />
          {sections.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-tab-active={isActive ? 'true' : 'false'}
                onClick={() => selectSection(sec.id)}
                className={cn(
                  "relative z-10 flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer select-none",
                  isActive
                    ? cn("text-on-primary font-bold", !tabsMounted && "bg-primary shadow-xs")
                    : "text-on-surface-variant hover:text-on-surface font-medium"
                )}
              >
                <MaterialSymbol name={sec.icon} size={16} />
                <span>{sec.shortTitle}</span>
                {sec.hasData && !isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* CONTEÚDO DA SEÇÃO ATIVA */}
      <Card className="p-5 sm:p-6 shadow-sm border border-outline-variant/30 overflow-visible">
        <StepTransition stepKey={activeSection} direction={sectionDirection}>
        {/* ABA 1: INFORMAÇÕES (SEM TIPO DE UNIDADE E SEM TÍTULO OFICIAL) */}
        {activeSection === 'info' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <MaterialSymbol name="info" size={18} className="text-primary" />
              Informações da Reunião
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input 
                label="Data" 
                value={meeting.date ? formatAtaDate(meeting.date) : ''} 
                readOnly 
                disabled
              />
              <Input 
                label="Horário da Reunião" 
                value={time} 
                onChange={e => setTime(e.target.value)} 
                placeholder="Ex: 09:00" 
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <MemberAutocomplete 
                label="Presidida por" 
                value={presidedBy} 
                onChange={(v, id) => { setPresidedBy(v); setPresidedById(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome de quem preside" 
              />
              <MemberAutocomplete 
                label="Dirigida por" 
                value={conductedBy} 
                onChange={(v, id) => { setConductedBy(v); setConductedById(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome de quem dirige" 
              />
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-3 p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/40 cursor-pointer hover:bg-surface-container transition">
                <input 
                  type="checkbox" 
                  checked={isFastAndTestimony} 
                  onChange={(e) => setIsFastAndTestimony(e.target.checked)}
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary mt-0.5"
                />
                <div>
                  <span className="text-sm font-bold text-on-surface block">Domingo de Jejum e Testemunho</span>
                  <span className="text-xs text-on-surface-variant block mt-0.5">Altera a seção de mensagens para testemunhos voluntários.</span>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* ABA 2: ABERTURA */}
        {activeSection === 'opening' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <MaterialSymbol name="door_open" size={18} className="text-primary" />
              Abertura
            </h3>
            <TextArea 
              label="Boas-vindas e reconhecimentos" 
              value={welcomeAndAcknowledgments} 
              onChange={e => setWelcomeAndAcknowledgments(e.target.value)} 
              rows={2} 
              placeholder="Ex: Reconhecemos a presença do Presidente de Estaca..."
            />
            <TextArea 
              label="Anúncios" 
              value={announcements} 
              onChange={e => setAnnouncements(e.target.value)} 
              rows={2} 
              placeholder="Ex: Reunião de liderança no sábado às 19:00..."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <MemberAutocomplete 
                label="Regente" 
                value={chorister} 
                onChange={(v, id) => { setChorister(v); setChoristerId(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome do regente" 
              />
              <MemberAutocomplete 
                label="Pianista / Organista" 
                value={organist} 
                onChange={(v, id) => { setOrganist(v); setOrganistId(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome do organista" 
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <HymnSelector 
                label="Hino de Abertura" 
                titleValue={openingHymn} 
                numberValue={openingHymnNumber} 
                hymnIdValue={openingHymnId} 
                onChange={(title, num, id) => { setOpeningHymn(title); setOpeningHymnNumber(num); setOpeningHymnId(id); }} 
              />
              <MemberAutocomplete 
                label="Primeira Oração" 
                value={openingPrayer} 
                onChange={(v, id) => { setOpeningPrayer(v); setOpeningPrayerId(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome de quem fará a oração" 
              />
            </div>
          </div>
        )}

        {/* ABA 3: ASSUNTOS DA ALA E ESTACA (COM BUSCA DE CHAMADOS ATUAIS E MODELOS EXPANDÍVEIS) */}
        {activeSection === 'affairs' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <MaterialSymbol name="assignment" size={18} className="text-primary" />
              Assuntos da Ala e Estaca
            </h3>

            {/* BOTÃO SWITCH: MODO DE EXIBIÇÃO DE ASSUNTOS NA ATA */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/40 bg-surface-container-low/70">
              <Switch
                checked={simplifiedAffairs}
                onChange={(e) => setSimplifiedAffairs(e.target.checked)}
                label={simplifiedAffairs ? 'Modo Simplificado' : 'Modo Completo (Padrão)'}
                description={
                  simplifiedAffairs
                    ? 'Exibe na ata apenas o nome e o chamado.'
                    : 'Exibe a ata com frases de apoio para leitura no púlpito.'
                }
              />
            </div>

            {/* PONTO 1: DESOBRIGAÇÕES */}
            <div className="space-y-3 p-3.5 sm:p-4 bg-surface-container-low rounded-xl border border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface block">1. Desobrigações ({releases.length})</span>
                  <span className="text-xs text-on-surface-variant">Pesquise membros e seus chamados atuais</span>
                </div>
                <SecondaryButton 
                  onClick={() => setReleases([...releases, { id: generateId(), person: '', calling: '' }])}
                  className="text-xs py-1.5 px-3 min-h-[36px] self-start sm:self-auto"
                  iconLeft="add"
                >
                  Adicionar
                </SecondaryButton>
              </div>
              {releases.length === 0 && (
                <p className="text-xs text-on-surface-variant italic">Nenhuma desobrigação nesta reunião.</p>
              )}
              {releases.map((rel, idx) => (
                <div key={rel.id} className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">#{idx + 1}</span>
                    <button 
                      onClick={() => setReleases(releases.filter(r => r.id !== rel.id))} 
                      className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1"
                    >
                      <MaterialSymbol name="delete" size={16} />
                      Remover
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <MemberAutocomplete 
                      label="Pessoa" 
                      value={rel.person} 
                      onChange={(v, id, g) => {
                        setReleases((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, person: v, personId: id, gender: g } : item
                          )
                        );
                      }} 
                      onSelectMemberWithCalling={(m, calling) => {
                        if (calling) {
                          setReleases((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, calling } : item
                            )
                          );
                        }
                      }}
                      members={members} 
                      callingsMap={callingsMap}
                      placeholder="Pesquisar por nome ou chamado..." 
                    />
                    <CallingAutocomplete 
                      label="Chamado a ser desobrigado" 
                      value={rel.calling} 
                      onChange={(title) => {
                        const updated = [...releases];
                        updated[idx] = { ...updated[idx], calling: title };
                        setReleases(updated);
                      }} 
                      callings={unitCallings}
                      placeholder="Pesquisar chamado atual..." 
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* PONTO 2: APOIOS */}
            <div className="space-y-3 p-3.5 sm:p-4 bg-surface-container-low rounded-xl border border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface block">2. Apoios ({sustainings.length})</span>
                  <span className="text-xs text-on-surface-variant">Pesquise membros e novos chamados propostos</span>
                </div>
                <SecondaryButton 
                  onClick={() => setSustainings([...sustainings, { id: generateId(), person: '', calling: '' }])}
                  className="text-xs py-1.5 px-3 min-h-[36px] self-start sm:self-auto"
                  iconLeft="add"
                >
                  Adicionar
                </SecondaryButton>
              </div>
              {sustainings.length === 0 && (
                <p className="text-xs text-on-surface-variant italic">Nenhum apoio nesta reunião.</p>
              )}
              {sustainings.map((sust, idx) => (
                <div key={sust.id} className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">#{idx + 1}</span>
                    <button 
                      onClick={() => setSustainings(sustainings.filter(s => s.id !== sust.id))} 
                      className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1"
                    >
                      <MaterialSymbol name="delete" size={16} />
                      Remover
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <MemberAutocomplete 
                      label="Pessoa" 
                      value={sust.person} 
                      onChange={(v, id, g) => {
                        const updated = [...sustainings];
                        updated[idx] = { ...updated[idx], person: v, personId: id, gender: g };
                        setSustainings(updated);
                      }} 
                      members={members} 
                      callingsMap={callingsMap}
                      placeholder="Pesquisar nome do membro..." 
                    />
                    <CallingAutocomplete 
                      label="Novo chamado" 
                      value={sust.calling} 
                      onChange={(title) => {
                        const updated = [...sustainings];
                        updated[idx] = { ...updated[idx], calling: title };
                        setSustainings(updated);
                      }} 
                      callings={unitCallings}
                      placeholder="Pesquisar chamado..." 
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* PONTO 3: ORDENAÇÕES */}
            <div className="space-y-3 p-3.5 sm:p-4 bg-surface-container-low rounded-xl border border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface block">3. Ordenações ao Sacerdócio Aarônico ({ordinations.length})</span>
                  <span className="text-xs text-on-surface-variant">Pesquise rapazes e irmãos da unidade</span>
                </div>
                <SecondaryButton 
                  onClick={() => setOrdinations([...ordinations, { id: generateId(), name: '', office: 'Diácono' }])}
                  className="text-xs py-1.5 px-3 min-h-[36px] self-start sm:self-auto"
                  iconLeft="add"
                >
                  Adicionar
                </SecondaryButton>
              </div>
              {ordinations.length === 0 && (
                <p className="text-xs text-on-surface-variant italic">Nenhuma ordenação nesta reunião.</p>
              )}
              {ordinations.map((ord, idx) => (
                <div key={ord.id} className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">#{idx + 1}</span>
                    <button 
                      onClick={() => setOrdinations(ordinations.filter(o => o.id !== ord.id))} 
                      className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1"
                    >
                      <MaterialSymbol name="delete" size={16} />
                      Remover
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <MemberAutocomplete 
                      label="Nome" 
                      value={ord.name} 
                      onChange={(v, id) => {
                        const updated = [...ordinations];
                        updated[idx] = { ...updated[idx], name: v, nameId: id };
                        setOrdinations(updated);
                      }} 
                      members={members} 
                      callingsMap={callingsMap}
                      placeholder="Pesquisar nome..." 
                    />
                    <Select 
                      label="Ofício" 
                      value={ord.office} 
                      onChange={e => {
                        const updated = [...ordinations];
                        updated[idx] = { ...updated[idx], office: e.target.value };
                        setOrdinations(updated);
                      }}
                      options={[
                        { value: 'Diácono', label: 'Diácono' },
                        { value: 'Mestre', label: 'Mestre' },
                        { value: 'Sacerdote', label: 'Sacerdote' }
                      ]} 
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* PONTO 4: BOAS-VINDAS */}
            <div className="space-y-3 p-3.5 sm:p-4 bg-surface-container-low rounded-xl border border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface block">
                    4. Boas-vindas a Novos Membros ({welcomes.length})
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Mudanças recentes e recém-conversos
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1 sm:pt-0">
                  <button 
                    type="button" 
                    onClick={() => setShowTemplatesModal(true)} 
                    className="text-xs text-primary hover:underline font-bold flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    <MaterialSymbol name="tune" size={16} />
                    Modelos de frases
                  </button>
                  <SecondaryButton 
                    onClick={() => {
                      const newId = generateId();
                      const defaultWel = { id: newId, personFamily: '', type: 'mudanca' as const, quantity: 'uma_pessoa' as const, gender: 'M' as const, finalGeneratedText: '' };
                      if (welcomeTemplates) {
                        defaultWel.finalGeneratedText = computeWelcomeText(defaultWel, welcomeTemplates);
                      }
                      setWelcomes([...welcomes, defaultWel]);
                    }}
                    className="text-xs py-1.5 px-3 min-h-[36px]"
                    iconLeft="add"
                  >
                    Adicionar
                  </SecondaryButton>
                </div>
              </div>
              {welcomes.length === 0 && (
                <p className="text-xs text-on-surface-variant italic">Nenhuma pessoa ou família para dar boas-vindas.</p>
              )}
              {welcomes.map((wel, idx) => (
                <div key={wel.id} className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">#{idx + 1}</span>
                    <button 
                      onClick={() => setWelcomes(welcomes.filter(w => w.id !== wel.id))} 
                      className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1"
                    >
                      <MaterialSymbol name="delete" size={16} />
                      Remover
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <MemberAutocomplete 
                        label="Pessoa ou Família" 
                        value={wel.personFamily} 
                        onChange={(v, id, g) => {
                          const updated = [...welcomes];
                          const detectedGender = g === 'F' ? 'F' : g === 'M' ? 'M' : (updated[idx].gender || 'M');
                          const newWel = { ...updated[idx], personFamily: v, personFamilyId: id, gender: detectedGender };
                          if (welcomeTemplates && (!updated[idx].finalGeneratedText || updated[idx].finalGeneratedText === computeWelcomeText(updated[idx], welcomeTemplates))) {
                            newWel.finalGeneratedText = computeWelcomeText(newWel, welcomeTemplates);
                          }
                          updated[idx] = newWel;
                          setWelcomes(updated);
                        }} 
                        members={members} 
                        callingsMap={callingsMap}
                        placeholder="Ex: Família Silva ou João da Costa" 
                      />
                    </div>
                    <Select 
                      label="Categoria" 
                      value={wel.type} 
                      onChange={e => {
                        const updated = [...welcomes];
                        const newWel = { ...updated[idx], type: e.target.value as any };
                        if (welcomeTemplates && (!updated[idx].finalGeneratedText || updated[idx].finalGeneratedText === computeWelcomeText(updated[idx], welcomeTemplates))) {
                          newWel.finalGeneratedText = computeWelcomeText(newWel, welcomeTemplates);
                        }
                        updated[idx] = newWel;
                        setWelcomes(updated);
                      }}
                      options={[
                        { value: 'mudanca', label: 'Mudança para a Ala' },
                        { value: 'novo_membro', label: 'Recém-Converso (Batismo)' }
                      ]} 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Select 
                      label="Quantidade" 
                      value={wel.quantity || 'uma_pessoa'} 
                      onChange={e => {
                        const updated = [...welcomes];
                        const newWel = { ...updated[idx], quantity: e.target.value as any };
                        if (welcomeTemplates && (!updated[idx].finalGeneratedText || updated[idx].finalGeneratedText === computeWelcomeText(updated[idx], welcomeTemplates))) {
                          newWel.finalGeneratedText = computeWelcomeText(newWel, welcomeTemplates);
                        }
                        updated[idx] = newWel;
                        setWelcomes(updated);
                      }}
                      options={[
                        { value: 'uma_pessoa', label: 'Uma pessoa' },
                        { value: 'mais_pessoas', label: 'Mais de uma pessoa' },
                        { value: 'familia', label: 'Família' }
                      ]} 
                    />
                    <Select 
                      label="Gênero / Grupo" 
                      value={wel.gender || 'M'} 
                      onChange={e => {
                        const updated = [...welcomes];
                        const newWel = { ...updated[idx], gender: e.target.value as any };
                        if (welcomeTemplates && (!updated[idx].finalGeneratedText || updated[idx].finalGeneratedText === computeWelcomeText(updated[idx], welcomeTemplates))) {
                          newWel.finalGeneratedText = computeWelcomeText(newWel, welcomeTemplates);
                        }
                        updated[idx] = newWel;
                        setWelcomes(updated);
                      }}
                      options={[
                        { value: 'M', label: 'Masculino (Irmão)' },
                        { value: 'F', label: 'Feminino (Irmã)' },
                        { value: 'grupo', label: 'Irmãos e Irmãs' },
                        { value: 'familia', label: 'Família' }
                      ]} 
                    />
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                        <MaterialSymbol name="campaign" size={16} className="text-primary" />
                        Frase de Boas-Vindas a ser lida no púlpito:
                      </label>
                      {welcomeTemplates && (
                        <button
                          type="button"
                          onClick={() => {
                            const defaultText = computeWelcomeText(wel, welcomeTemplates);
                            const updated = [...welcomes];
                            updated[idx] = { ...updated[idx], finalGeneratedText: defaultText };
                            setWelcomes(updated);
                          }}
                          className="text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                          title="Restaurar frase padrão sugerida pelo modelo"
                        >
                          Restaurar frase padrão
                        </button>
                      )}
                    </div>
                    <TextArea
                      value={wel.finalGeneratedText !== undefined ? wel.finalGeneratedText : (welcomeTemplates ? computeWelcomeText(wel, welcomeTemplates) : '')}
                      onChange={(e) => {
                        const updated = [...welcomes];
                        updated[idx] = { ...updated[idx], finalGeneratedText: e.target.value };
                        setWelcomes(updated);
                      }}
                      rows={2}
                      className="text-xs sm:text-sm font-medium"
                      placeholder="Gostaríamos de dar as boas-vindas ao irmão..."
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABA 4: SACRAMENTO (ÍCONE DE PÃO) */}
        {activeSection === 'sacrament' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <MaterialSymbol name="bakery_dining" size={20} className="text-primary" />
              Sacramento
            </h3>
            <p className="text-xs text-on-surface-variant">
              Selecione o hino que será cantado pela congregação antes da bênção e distribuição do sacramento.
            </p>
            <HymnSelector 
              label="Hino Sacramental" 
              titleValue={sacramentHymn} 
              numberValue={sacramentHymnNumber} 
              hymnIdValue={sacramentHymnId} 
              onChange={(title, num, id) => { setSacramentHymn(title); setSacramentHymnNumber(num); setSacramentHymnId(id); }} 
            />
          </div>
        )}

        {/* ABA 5: MENSAGENS / TESTEMUNHOS */}
        {activeSection === 'messages' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
                <MaterialSymbol name={isFastAndTestimony ? "record_voice_over" : "menu_book"} size={18} className="text-primary" />
                {isFastAndTestimony ? `Testemunhos da Congregação (${messages.length})` : `Mensagens do Evangelho (${messages.length})`}
              </h3>
              <SecondaryButton 
                onClick={() => setMessages([...messages, { id: generateId(), person: '', type: isFastAndTestimony ? 'testemunho' : 'mensagem', theme: '', expectedTime: '' }])}
                className="text-xs py-1.5 px-3 min-h-[36px]"
                iconLeft="add"
              >
                Adicionar
              </SecondaryButton>
            </div>

            {messages.length === 0 && (
              <p className="text-xs text-on-surface-variant italic">
                {isFastAndTestimony 
                  ? 'Reunião de jejum e testemunho: os testemunhos são voluntários durante a reunião.' 
                  : 'Nenhum discursante cadastrado ainda.'}
              </p>
            )}

            {messages.map((msg, idx) => (
              <div key={msg.id} className="p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary">#{idx + 1}</span>
                  <button 
                    onClick={() => setMessages(messages.filter(m => m.id !== msg.id))} 
                    className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    Remover
                  </button>
                </div>
                {isFastAndTestimony ? (
                  <MemberAutocomplete 
                    label="Nome" 
                    value={msg.person} 
                    onChange={(v, id) => {
                      const updated = [...messages];
                      updated[idx] = { ...updated[idx], person: v, personId: id, type: 'testemunho', theme: '', expectedTime: '' };
                      setMessages(updated);
                    }} 
                    members={members} 
                    callingsMap={callingsMap}
                    placeholder="Nome de quem prestou testemunho" 
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <MemberAutocomplete 
                        label="Pessoa" 
                        value={msg.person} 
                        onChange={(v, id) => {
                          const updated = [...messages];
                          updated[idx] = { ...updated[idx], person: v, personId: id };
                          setMessages(updated);
                        }} 
                        members={members} 
                        callingsMap={callingsMap}
                        placeholder="Nome do discursante" 
                      />
                      <Select 
                        label="Tipo" 
                        value={msg.type} 
                        onChange={e => {
                          const updated = [...messages];
                          updated[idx] = { ...updated[idx], type: e.target.value as any };
                          setMessages(updated);
                        }}
                        options={[
                          { value: 'mensagem', label: 'Mensagem do Evangelho' },
                          { value: 'testemunho', label: 'Testemunho' }
                        ]} 
                      />
                    </div>
                    {msg.type !== 'testemunho' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input 
                          label="Tema (opcional)" 
                          value={msg.theme || ''} 
                          onChange={e => {
                            const updated = [...messages];
                            updated[idx] = { ...updated[idx], theme: e.target.value };
                            setMessages(updated);
                          }} 
                          placeholder="Ex: Fé em Jesus Cristo" 
                        />
                        <Input 
                          type="number"
                          min="1"
                          max="60"
                          label="Tempo previsto (minutos)" 
                          value={msg.expectedTime ? msg.expectedTime.replace(/\D/g, '') : ''} 
                          onChange={e => {
                            const updated = [...messages];
                            updated[idx] = { ...updated[idx], expectedTime: e.target.value.replace(/\D/g, '') };
                            setMessages(updated);
                          }} 
                          placeholder="Ex: 10" 
                          helperText="Apenas o número de minutos"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}

            {/* HINO ESPECIAL COM ESCOLHA DE POSIÇÃO DINÂMICA */}
            {!isFastAndTestimony && (
              <div className="pt-4 border-t border-outline-variant/30 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface block">
                  Música Intermediária Especial
                </span>
                
                {messages.length > 0 && (
                  <Select 
                    label="Posição: tocar após qual discurso?" 
                    value={specialHymnAfterMessageIndex.toString()} 
                    onChange={e => setSpecialHymnAfterMessageIndex(Number(e.target.value))}
                    options={[
                      ...messages.map((m, i) => ({
                        value: i.toString(),
                        label: `Após o ${i + 1}º discurso (${m.person || 'Discursante ' + (i + 1)})`
                      })),
                      { value: '-1', label: 'Antes de todos os discursos' }
                    ]}
                  />
                )}

                <HymnSelector 
                  label="Hino especial (se houver)" 
                  titleValue={specialHymn} 
                  numberValue={specialHymnNumber} 
                  hymnIdValue={specialHymnId} 
                  onChange={(title, num, id) => { setSpecialHymn(title); setSpecialHymnNumber(num); setSpecialHymnId(id); }} 
                />
              </div>
            )}
          </div>
        )}

        {/* ABA 6: ENCERRAMENTO */}
        {activeSection === 'closing' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <MaterialSymbol name="task_alt" size={18} className="text-primary" />
              Encerramento
            </h3>
            <TextArea 
              label="Última Mensagem / Testemunho de Encerramento (opcional)" 
              value={closingMessage} 
              onChange={e => setClosingMessage(e.target.value)} 
              rows={2} 
              placeholder="Palavras finais, agradecimentos ou testemunho do bispado..." 
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <HymnSelector 
                label="Hino de Encerramento" 
                titleValue={closingHymn} 
                numberValue={closingHymnNumber} 
                hymnIdValue={closingHymnId} 
                onChange={(title, num, id) => { setClosingHymn(title); setClosingHymnNumber(num); setClosingHymnId(id); }} 
              />
              <MemberAutocomplete 
                label="Última Oração" 
                value={closingPrayer} 
                onChange={(v, id) => { setClosingPrayer(v); setClosingPrayerId(id); }} 
                members={members} 
                callingsMap={callingsMap}
                placeholder="Nome de quem fará a oração" 
              />
            </div>
          </div>
        )}
        </StepTransition>
      </Card>

      {/* BARRA DE AÇÃO INFERIOR (CARD NO MOBILE AO FINAL DO CONTEÚDO, FIXA NO DESKTOP) */}
      <div className="w-full rounded-xl bg-surface border border-outline-variant/30 shadow-sm p-3.5 md:fixed md:bottom-0 md:left-0 md:right-0 md:z-40 md:rounded-none md:bg-surface/95 md:backdrop-blur-md md:border-x-0 md:border-b-0 md:border-t md:p-4 md:shadow-lg">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* LADO ESQUERDO: CANCELAR E SALVAR LADO A LADO */}
          <div className="flex items-center gap-2">
            <SecondaryButton 
              onClick={() => router.push(`/unidade/atas/${meeting.id}`)} 
              disabled={isSubmitting} 
              className="px-3.5 sm:px-4 text-xs font-semibold justify-center min-h-[44px] md:h-10"
            >
              Cancelar
            </SecondaryButton>
            <PrimaryButton 
              onClick={handleSave} 
              disabled={isSubmitting}
              isLoading={isSubmitting}
              iconLeft="check" 
              className="px-4 sm:px-5 text-xs font-semibold justify-center min-h-[44px] md:h-10 shadow-sm"
            >
              Salvar ata
            </PrimaryButton>
          </div>

          {/* LADO DIREITO: NAVEGAÇÃO DE PASSOS (ANTERIOR / PRÓXIMO) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {!isFirstSection && (
              <SecondaryButton 
                onClick={goToPrevSection} 
                disabled={isSubmitting} 
                iconLeft="chevron_left" 
                className="px-3 min-w-[44px] min-h-[44px] md:h-10 justify-center text-xs"
              >
                <span className="hidden sm:inline">Anterior</span>
              </SecondaryButton>
            )}
            {!isLastSection && (
              <SecondaryButton 
                onClick={goToNextSection} 
                disabled={isSubmitting} 
                iconRight="chevron_right" 
                className="px-3 min-w-[44px] min-h-[44px] md:h-10 justify-center text-xs bg-surface-container-high"
              >
                <span className="hidden sm:inline">Próximo</span>
              </SecondaryButton>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM SHEET: MODELOS DE FRASES DE BOAS-VINDAS */}
      <AppBottomSheet
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        title="Modelos de Frases de Boas-Vindas"
        subtitle="Personalize as frases lidas no púlpito"
        bodyClassName="hide-scrollbar"
        className="md:max-w-2xl"
        actions={
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
            <SecondaryButton
              onClick={() => setShowTemplatesModal(false)}
              className="flex-1 sm:flex-none min-h-[44px]"
            >
              Cancelar
            </SecondaryButton>
            <PrimaryButton
              onClick={handleSaveTemplates}
              iconLeft="check"
              className="flex-1 sm:flex-none min-h-[44px]"
            >
              Salvar modelos
            </PrimaryButton>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Seletor segmentado de categoria (elimina accordions e rolagens aninhadas) */}
          <div
            role="tablist"
            aria-label="Categoria de boas-vindas"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-surface-container-low border border-outline-variant/40"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTemplateCategory === 'mudanca'}
              onClick={() => setActiveTemplateCategory('mudanca')}
              className={cn(
                'flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm transition-all cursor-pointer',
                activeTemplateCategory === 'mudanca'
                  ? 'bg-primary text-on-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface font-medium'
              )}
            >
              <MaterialSymbol name="move_down" size={18} />
              <span className="truncate">Mudança para a Ala</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTemplateCategory === 'converso'}
              onClick={() => setActiveTemplateCategory('converso')}
              className={cn(
                'flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm transition-all cursor-pointer',
                activeTemplateCategory === 'converso'
                  ? 'bg-primary text-on-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface font-medium'
              )}
            >
              <MaterialSymbol name="person_add" size={18} />
              <span className="truncate">Recém-Conversos</span>
            </button>
          </div>

          {/* Dica de variável */}
          <div className="rounded-xl bg-info-container text-on-info-container px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
            <div className="w-7 h-7 rounded-full bg-surface/80 flex items-center justify-center shrink-0">
              <MaterialSymbol name="info" size={16} />
            </div>
            <p className="leading-relaxed pt-0.5">
              Use <strong>[Nome]</strong> (ou <strong>[Nomes]</strong> no plural) onde deve entrar o nome da pessoa ou família.
            </p>
          </div>

          {welcomeTemplates && activeTemplateCategory === 'mudanca' && (
            <div className="space-y-3" role="tabpanel" aria-label="Mudança para a Ala">
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Pessoa Masculina (Irmão)"
                  value={welcomeTemplates.maleTemplate}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, maleTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Pessoa Feminina (Irmã)"
                  value={welcomeTemplates.femaleTemplate}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, femaleTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Mais de uma Pessoa"
                  value={welcomeTemplates.pluralTemplate}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, pluralTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Família"
                  value={welcomeTemplates.familyTemplate}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, familyTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Frase após apresentação (pedido de apoio)"
                  value={welcomeTemplates.supportTemplate}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, supportTemplate: e.target.value })}
                />
              </div>
            </div>
          )}

          {welcomeTemplates && activeTemplateCategory === 'converso' && (
            <div className="space-y-3" role="tabpanel" aria-label="Recém-Conversos">
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Pessoa Masculina (Irmão batizado)"
                  value={welcomeTemplates.convertMaleTemplate || ''}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, convertMaleTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Pessoa Feminina (Irmã batizada)"
                  value={welcomeTemplates.convertFemaleTemplate || ''}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, convertFemaleTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Mais de uma Pessoa"
                  value={welcomeTemplates.convertPluralTemplate || ''}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, convertPluralTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Família"
                  value={welcomeTemplates.convertFamilyTemplate || ''}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, convertFamilyTemplate: e.target.value })}
                />
              </div>
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5">
                <TextArea
                  autoGrow
                  label="Frase após apresentação (pedido de apoio)"
                  value={welcomeTemplates.convertSupportTemplate || ''}
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, convertSupportTemplate: e.target.value })}
                />
              </div>
            </div>
          )}
        </div>
      </AppBottomSheet>
    </div>
  );
}

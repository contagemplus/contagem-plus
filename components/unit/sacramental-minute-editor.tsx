'use client';

import React, { useEffect, useState } from 'react';
import {
  AppBottomSheet,
  Card,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  TextArea,
} from '@/components/design-system';
import type { SacramentalMeetingRecord, Member } from '@/lib/types';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { generateId } from '@/lib/utils/id';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { WelcomeMemberTemplatesService, SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import { MemberAutocomplete } from './member-autocomplete';
import { HymnSelector } from './hymn-selector';
import type { WelcomeMemberTemplates } from '@/lib/types';

interface SacramentalMinuteEditorProps {
  meeting: SacramentalMeetingRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (meetingId: string, changes: Partial<SacramentalMeetingRecord>) => void;
  isLoading?: boolean;
}

type MinuteEditorSection = 'info' | 'opening' | 'affairs' | 'sacrament' | 'messages' | 'closing';

export function SacramentalMinuteEditor({
  meeting,
  isOpen,
  onClose,
  onSave,
  isLoading = false,
}: SacramentalMinuteEditorProps) {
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
  }[]>([]);

  // Aba 4: Sacramento
  const [sacramentHymn, setSacramentHymn] = useState('');
  const [sacramentHymnId, setSacramentHymnId] = useState<string | undefined>();
  const [sacramentHymnNumber, setSacramentHymnNumber] = useState<number | undefined>();

  // Aba 5: Mensagens do Evangelho
  const [messages, setMessages] = useState<{ id: string; person: string; personId?: string; type: 'mensagem' | 'testemunho'; theme?: string; expectedTime?: string; }[]>([]);
  const [specialHymn, setSpecialHymn] = useState('');
  const [specialHymnId, setSpecialHymnId] = useState<string | undefined>();
  const [specialHymnNumber, setSpecialHymnNumber] = useState<number | undefined>();

  // Aba 6: Encerramento
  const [closingMessage, setClosingMessage] = useState('');
  const [closingHymn, setClosingHymn] = useState('');
  const [closingHymnId, setClosingHymnId] = useState<string | undefined>();
  const [closingHymnNumber, setClosingHymnNumber] = useState<number | undefined>();
  const [closingPrayer, setClosingPrayer] = useState('');
  const [closingPrayerId, setClosingPrayerId] = useState<string | undefined>();

  // Navegação de abas
  const [activeSection, setActiveSection] = useState<MinuteEditorSection>('info');

  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [welcomeTemplates, setWelcomeTemplates] = useState<WelcomeMemberTemplates | null>(null);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);

  useEffect(() => {
    if (user?.unitId) {
      const dbMembers = db.getMembers(user.unitId);
      if (dbMembers) setMembers(dbMembers);
      
      const templates = WelcomeMemberTemplatesService.get(user.unitId);
      setWelcomeTemplates(templates);
    }
  }, [user?.unitId]);

  useEffect(() => {
    if (isOpen && meeting) {
      setTime(meeting.time || '');

      let currentUnitType: 'ala' | 'ramo' = meeting.unitType || 'ala';
      let currentUnitName = meeting.unitName || '';

      if (user?.unitId) {
        const profile = db.getUnitProfile(user.unitId);
        const unit = db.getUnit(user.unitId);
        if (!meeting.unitType) {
          if (profile?.unitType === 'ramo' || (!profile?.unitType && unit?.name?.toLowerCase().startsWith('ramo'))) {
            currentUnitType = 'ramo';
          } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit?.name?.toLowerCase().startsWith('ala'))) {
            currentUnitType = 'ala';
          }
        }
        if (!currentUnitName) {
          const rawName = unit?.name || '';
          const cleanName = rawName.replace(/^(ala|ramo)\s+/i, '').trim();
          const typeLabel = currentUnitType === 'ramo' ? 'Ramo' : 'Ala';
          currentUnitName = cleanName ? `${typeLabel} ${cleanName}` : (rawName || typeLabel);
        }
      }

      setUnitType(currentUnitType);
      setUnitName(currentUnitName);
      setPresidedBy(meeting.presidedBy || '');
      setPresidedById(meeting.presidedById);
      setConductedBy(meeting.conductedBy || '');
      setConductedById(meeting.conductedById);
      setIsFastAndTestimony(meeting.isFastAndTestimony || false);

      setWelcomeAndAcknowledgments(meeting.welcomeAndAcknowledgments || '');
      setAnnouncements(meeting.announcements || '');
      setChorister(meeting.chorister || '');
      setChoristerId(meeting.choristerId);
      setOrganist(meeting.organist || '');
      setOrganistId(meeting.organistId);
      setOpeningHymn(meeting.openingHymn || '');
      setOpeningHymnId(meeting.openingHymnId);
      setOpeningHymnNumber(meeting.openingHymnNumber);
      setOpeningPrayer(meeting.openingPrayer || '');
      setOpeningPrayerId(meeting.openingPrayerId);

      setReleases(meeting.releases || []);
      setSustainings(meeting.sustainings || []);
      setOrdinations(meeting.ordinations || []);
      setWelcomes(meeting.welcomes || []);

      setSacramentHymn(meeting.sacramentHymn || '');
      setSacramentHymnId(meeting.sacramentHymnId);
      setSacramentHymnNumber(meeting.sacramentHymnNumber);

      setMessages(meeting.messages || []);
      setSpecialHymn(meeting.specialHymn || '');
      setSpecialHymnId(meeting.specialHymnId);
      setSpecialHymnNumber(meeting.specialHymnNumber);

      setClosingMessage(meeting.closingMessage || '');
      setClosingHymn(meeting.closingHymn || '');
      setClosingHymnId(meeting.closingHymnId);
      setClosingHymnNumber(meeting.closingHymnNumber);
      setClosingPrayer(meeting.closingPrayer || '');
      setClosingPrayerId(meeting.closingPrayerId);

      setActiveSection('info');
    }
  }, [isOpen, meeting, user?.unitId]);

  const handleSaveTemplates = () => {
    if (welcomeTemplates) {
      WelcomeMemberTemplatesService.save(welcomeTemplates);
      setShowTemplatesModal(false);
    }
  };

  const computeWelcomeText = (
    w: { personFamily: string; type: 'mudanca' | 'novo_membro'; quantity?: 'uma_pessoa' | 'mais_pessoas' | 'familia'; gender?: 'M' | 'F' | 'grupo' | 'familia' },
    templates: WelcomeMemberTemplates
  ) => {
    if (!w.personFamily) return '';
    let tmpl = templates.maleTemplate;
    if (w.quantity === 'familia' || w.gender === 'familia') {
      tmpl = templates.familyTemplate;
    } else if (w.quantity === 'mais_pessoas' || w.gender === 'grupo') {
      tmpl = templates.pluralTemplate;
    } else if (w.gender === 'F') {
      tmpl = templates.femaleTemplate;
    }
    return tmpl.replace(/\[Nomes?\]/i, w.personFamily);
  };

  const handleSave = () => {
    if (!meeting || isSubmitting) return;
    setIsSubmitting(true);
    
    try {
      // Compute welcomes
      const processedWelcomes = welcomes.map(w => {
        let finalGeneratedText = '';
        let templateUsed = '';
        if (welcomeTemplates) {
          finalGeneratedText = computeWelcomeText(w, welcomeTemplates);
          if (w.quantity === 'familia' || w.gender === 'familia') templateUsed = 'family';
          else if (w.quantity === 'mais_pessoas' || w.gender === 'grupo') templateUsed = 'plural';
          else if (w.gender === 'F') templateUsed = 'female';
          else templateUsed = 'male';
        }
        return { ...w, templateUsed, finalGeneratedText };
      });

      const changes: Partial<SacramentalMeetingRecord> = {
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
        welcomeSupportText: welcomeTemplates?.supportTemplate || "Estamos felizes em recebê-los. Aqueles que desejarem demonstrar apoio, manifestem-se.",
        sacramentHymn,
        sacramentHymnId,
        sacramentHymnNumber,
        messages,
        specialHymn,
        specialHymnId,
        specialHymnNumber,
        closingMessage,
        closingHymn,
        closingHymnId,
        closingHymnNumber,
        closingPrayer,
        closingPrayerId,
        updatedAt: new Date().toISOString()
      };
      onSave(meeting.id, changes);
    } finally {
      setIsSubmitting(false);
    }
  };

  const sections: { id: MinuteEditorSection; title: string; shortTitle: string; icon: string; hasData: boolean }[] = [
    { id: 'info', title: '1. Informações', shortTitle: '1. Info', icon: 'info', hasData: Boolean(presidedBy || conductedBy || time) },
    { id: 'opening', title: '2. Abertura', shortTitle: '2. Abertura', icon: 'door_open', hasData: Boolean(openingHymn || openingPrayer || chorister || organist) },
    { id: 'affairs', title: '3. Assuntos da Ala e Estaca', shortTitle: '3. Assuntos', icon: 'assignment', hasData: Boolean(releases.length || sustainings.length || ordinations.length || welcomes.length) },
    { id: 'sacrament', title: '4. Sacramento', shortTitle: '4. Sacramento', icon: 'local_dining', hasData: Boolean(sacramentHymn) },
    { id: 'messages', title: isFastAndTestimony ? '5. Testemunhos' : '5. Mensagens do Evangelho', shortTitle: isFastAndTestimony ? '5. Testemunhos' : '5. Mensagens', icon: isFastAndTestimony ? 'record_voice_over' : 'menu_book', hasData: Boolean(messages.length || specialHymn) },
    { id: 'closing', title: '6. Encerramento', shortTitle: '6. Fim', icon: 'task_alt', hasData: Boolean(closingHymn || closingPrayer || closingMessage) },
  ];

  const currentSectionIndex = sections.findIndex(s => s.id === activeSection);
  const isFirstSection = currentSectionIndex === 0;
  const isLastSection = currentSectionIndex === sections.length - 1;

  const goToNextSection = () => {
    if (!isLastSection) setActiveSection(sections[currentSectionIndex + 1].id);
  };
  const goToPrevSection = () => {
    if (!isFirstSection) setActiveSection(sections[currentSectionIndex - 1].id);
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={meeting ? `${SacramentalMinutesService.getUnitMeetingTitle({ unitName, unitType })} - ${format(parseISO(meeting.date.includes('T') ? meeting.date : `${meeting.date}T12:00:00`), "dd 'de' MMMM", { locale: ptBR })}` : 'Editor da Ata Sacramental'}
      actions={
        <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
          <div className="w-full sm:w-1/3 flex justify-start order-2 sm:order-1">
            <SecondaryButton onClick={onClose} disabled={isLoading || isSubmitting} className="w-full sm:w-auto min-w-[110px] justify-center">
              Cancelar
            </SecondaryButton>
          </div>
          <div className="w-full sm:w-1/3 flex items-center justify-center gap-2 order-1 sm:order-2">
            {!isFirstSection ? (
              <SecondaryButton onClick={goToPrevSection} disabled={isLoading || isSubmitting} iconLeft="chevron_left" className="flex-1 sm:w-28 justify-center text-xs">
                Anterior
              </SecondaryButton>
            ) : <div className="flex-1 sm:w-28 hidden sm:block" />}
            {!isLastSection && (
              <PrimaryButton onClick={goToNextSection} disabled={isLoading || isSubmitting} iconRight="chevron_right" className="flex-1 sm:w-28 justify-center text-xs">
                Próximo
              </PrimaryButton>
            )}
          </div>
          <div className="w-full sm:w-1/3 flex justify-end order-3">
            <PrimaryButton 
              onClick={handleSave} 
              isLoading={isLoading || isSubmitting} 
              disabled={isLoading || isSubmitting} 
              iconLeft="check" 
              className="w-full sm:w-auto min-w-[130px] justify-center"
            >
              Salvar ata
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        <div className="space-y-2">
          <div className="flex border-b border-outline-variant/30 overflow-x-auto pb-3.5 mb-2 gap-1.5 -mx-2 px-2 scrollbar-none">
            {sections.map(sec => {
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`min-h-10 px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap transition flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-management text-white shadow-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  <MaterialSymbol name={sec.icon} size={16} />
                  <span className="sm:hidden">{sec.shortTitle}</span>
                  <span className="hidden sm:inline">{sec.title}</span>
                  {sec.hasData && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-primary'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ABA 1: Informações */}
        {activeSection === 'info' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="info" size={18} />
              Informações da Reunião
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input 
                label="Data" 
                value={meeting?.date ? format(parseISO(meeting.date.includes('T') ? meeting.date : `${meeting.date}T12:00:00`), "dd 'de' MMMM 'de' yyyy", { locale: ptBR }) : ''} 
                readOnly 
              />
              <Input label="Horário" value={time} onChange={e => setTime(e.target.value)} placeholder="Ex: 09:00" />
              <Input 
                label="Tipo de unidade" 
                value={unitType === 'ramo' ? 'Ramo' : 'Ala'} 
                readOnly 
                disabled 
                helperText="Definido no cadastro da unidade"
              />
              <Input 
                label="Unidade" 
                value={unitName} 
                readOnly 
                disabled 
                helperText="Identificação automática"
              />
              <div className="sm:col-span-2 p-3 bg-surface-container-lowest border border-outline-variant/30 rounded-xl">
                <span className="text-[11px] uppercase tracking-wider font-bold text-on-surface-variant block mb-0.5">
                  Título oficial
                </span>
                <p className="text-sm font-semibold text-management">
                  {SacramentalMinutesService.getUnitMeetingTitle({ unitName, unitType })}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <MemberAutocomplete label="Presidida por" value={presidedBy} onChange={(v, id) => { setPresidedBy(v); setPresidedById(id); }} members={members} placeholder="Nome de quem preside" />
              <MemberAutocomplete label="Dirigida por" value={conductedBy} onChange={(v, id) => { setConductedBy(v); setConductedById(id); }} members={members} placeholder="Nome de quem dirige" />
            </div>
            <div className="pt-2">
              <label className="flex items-center gap-3 p-3 bg-surface-container-low rounded-xl border border-outline-variant/40 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={isFastAndTestimony} 
                  onChange={(e) => setIsFastAndTestimony(e.target.checked)}
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
                <div>
                  <span className="text-sm font-bold text-on-surface block">Domingo de Jejum e Testemunho</span>
                  <span className="text-xs text-on-surface-variant block">Altera a seção de mensagens para testemunhos.</span>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* ABA 2: Abertura */}
        {activeSection === 'opening' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="door_open" size={18} />
              Abertura
            </h3>
            <TextArea 
              label="Boas-vindas e reconhecimentos" 
              value={welcomeAndAcknowledgments} 
              onChange={e => setWelcomeAndAcknowledgments(e.target.value)} 
              rows={2} 
            />
            <TextArea 
              label="Anúncios" 
              value={announcements} 
              onChange={e => setAnnouncements(e.target.value)} 
              rows={2} 
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <MemberAutocomplete label="Regente" value={chorister} onChange={(v, id) => { setChorister(v); setChoristerId(id); }} members={members} />
              <MemberAutocomplete label="Pianista/Organista" value={organist} onChange={(v, id) => { setOrganist(v); setOrganistId(id); }} members={members} />
              <HymnSelector label="Hino de abertura" titleValue={openingHymn} numberValue={openingHymnNumber} hymnIdValue={openingHymnId} onChange={(title, number, id) => { setOpeningHymn(title); setOpeningHymnNumber(number); setOpeningHymnId(id); }} />
              <MemberAutocomplete label="Oração de abertura" value={openingPrayer} onChange={(v, id) => { setOpeningPrayer(v); setOpeningPrayerId(id); }} members={members} />
            </div>
          </div>
        )}

        {/* ABA 3: Assuntos da Ala e Estaca */}
        {activeSection === 'affairs' && (
          <div className="space-y-6">
            
            {/* Bloco 1: Desobrigações */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  1. Desobrigações ({releases.length})
                </h3>
                <SecondaryButton iconLeft="add" onClick={() => setReleases([...releases, { id: generateId(), person: '', calling: '' }])}>
                  Adicionar
                </SecondaryButton>
              </div>
              {releases.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1 px-1">Nenhuma desobrigação nesta reunião.</p>
              ) : (
                <div className="space-y-2">
                  {releases.map((r, i) => (
                    <Card key={r.id} className="p-4 bg-surface-container-low border border-outline-variant/40 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MemberAutocomplete label="Pessoa" value={r.person} onChange={(v, id, gender) => {
                          const copy = [...releases]; copy[i].person = v; copy[i].personId = id; copy[i].gender = gender; setReleases(copy);
                        }} members={members} />
                        <Input label="Chamado" value={r.calling} onChange={e => {
                          const copy = [...releases]; copy[i].calling = e.target.value; setReleases(copy);
                        }} placeholder="Ex: Professor da Escola Dominical" />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-outline-variant/30 text-xs">
                        <span className="text-on-surface-variant italic">
                          {r.person ? `Texto: "${r.gender === 'F' ? `${r.person} está sendo desobrigada como ${r.calling || '...'}.` : `${r.person} está sendo desobrigado como ${r.calling || '...'}.`}"` : 'Preencha a pessoa para visualizar a frase gerada'}
                        </span>
                        <button onClick={() => setReleases(releases.filter(x => x.id !== r.id))} className="text-error font-semibold hover:underline self-end sm:self-auto">
                          Remover
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Bloco 2: Apoios */}
            <div className="space-y-3 pt-4 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  2. Apoios ({sustainings.length})
                </h3>
                <SecondaryButton iconLeft="add" onClick={() => setSustainings([...sustainings, { id: generateId(), person: '', calling: '' }])}>
                  Adicionar
                </SecondaryButton>
              </div>
              {sustainings.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1 px-1">Nenhum apoio nesta reunião.</p>
              ) : (
                <div className="space-y-2">
                  {sustainings.map((s, i) => (
                    <Card key={s.id} className="p-4 bg-surface-container-low border border-outline-variant/40 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MemberAutocomplete label="Pessoa" value={s.person} onChange={(v, id, gender) => {
                          const copy = [...sustainings]; copy[i].person = v; copy[i].personId = id; copy[i].gender = gender; setSustainings(copy);
                        }} members={members} />
                        <Input label="Chamado" value={s.calling} onChange={e => {
                          const copy = [...sustainings]; copy[i].calling = e.target.value; setSustainings(copy);
                        }} placeholder="Ex: Presidente da Sociedade de Socorro" />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-outline-variant/30 text-xs">
                        <span className="text-on-surface-variant italic">
                          {s.person ? `Texto: "${s.gender === 'F' ? `${s.person} foi chamada para servir como ${s.calling || '...'}.` : `${s.person} foi chamado para servir como ${s.calling || '...'}.`}"` : 'Preencha a pessoa para visualizar a frase gerada'}
                        </span>
                        <button onClick={() => setSustainings(sustainings.filter(x => x.id !== s.id))} className="text-error font-semibold hover:underline self-end sm:self-auto">
                          Remover
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Bloco 3: Ordenações ao Sacerdócio Aarônico */}
            <div className="space-y-3 pt-4 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  3. Ordenações ao Sacerdócio Aarônico ({ordinations.length})
                </h3>
                <SecondaryButton iconLeft="add" onClick={() => setOrdinations([...ordinations, { id: generateId(), name: '', office: '' }])}>
                  Adicionar
                </SecondaryButton>
              </div>
              {ordinations.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1 px-1">Nenhuma ordenação prevista para esta reunião.</p>
              ) : (
                <div className="space-y-2">
                  {ordinations.map((o, i) => (
                    <Card key={o.id} className="p-4 bg-surface-container-low border border-outline-variant/40 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MemberAutocomplete label="Nome" value={o.name} onChange={(v, id) => {
                          const copy = [...ordinations]; copy[i].name = v; copy[i].nameId = id; setOrdinations(copy);
                        }} members={members} />
                        <Select label="Ofício" value={o.office} onChange={e => {
                          const copy = [...ordinations]; copy[i].office = e.target.value; setOrdinations(copy);
                        }} options={[{value:'', label:'Selecione um ofício'}, {value:'Diácono', label:'Diácono'}, {value:'Mestre', label:'Mestre'}, {value:'Sacerdote', label:'Sacerdote'}]} />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-outline-variant/30 text-xs">
                        <span className="text-on-surface-variant italic">
                          {o.name ? `Texto: "É proposto que ${o.name} receba o Sacerdócio Aarônico e seja ordenado ao ofício de ${o.office || '...' }."` : 'Preencha o nome e selecione o ofício'}
                        </span>
                        <button onClick={() => setOrdinations(ordinations.filter(x => x.id !== o.id))} className="text-error font-semibold hover:underline self-end sm:self-auto">
                          Remover
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Bloco 4: Boas-vindas a novos membros */}
            <div className="space-y-3 pt-4 border-t border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  4. Boas-vindas a novos membros ({welcomes.length})
                </h3>
                <div className="flex gap-2">
                  <SecondaryButton iconLeft="settings" onClick={() => setShowTemplatesModal(true)} className="text-xs">
                    Modelos de frases
                  </SecondaryButton>
                  <SecondaryButton iconLeft="add" onClick={() => setWelcomes([...welcomes, { id: generateId(), personFamily: '', type: 'mudanca', quantity: 'uma_pessoa', gender: 'M' }])} className="text-xs">
                    Adicionar
                  </SecondaryButton>
                </div>
              </div>
              {welcomes.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1 px-1">Nenhum novo membro ou mudança para dar boas-vindas.</p>
              ) : (
                <div className="space-y-2">
                  {welcomes.map((w, i) => (
                    <Card key={w.id} className="p-4 bg-surface-container-low border border-outline-variant/40 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MemberAutocomplete label="Pessoa/Família" value={w.personFamily} onChange={(v, id, gender) => {
                          const copy = [...welcomes]; copy[i].personFamily = v; copy[i].personFamilyId = id;
                          if (gender === 'F') copy[i].gender = 'F';
                          else if (gender === 'M') copy[i].gender = 'M';
                          setWelcomes(copy);
                        }} members={members} placeholder="Nome do membro ou família" />
                        <Select label="Tipo" value={w.type} onChange={e => {
                          const copy = [...welcomes]; copy[i].type = e.target.value as any; setWelcomes(copy);
                        }} options={[{value:'mudanca', label:'Mudança para a ala'}, {value:'novo_membro', label:'Novo membro da Igreja (batizado)'}]} />
                        <Select label="Quantidade" value={w.quantity || 'uma_pessoa'} onChange={e => {
                          const copy = [...welcomes]; copy[i].quantity = e.target.value as any; setWelcomes(copy);
                        }} options={[{value:'uma_pessoa', label:'Uma pessoa'}, {value:'mais_pessoas', label:'Mais de uma pessoa'}, {value:'familia', label:'Família'}]} />
                        <Select label="Sexo / Categoria" value={w.gender || 'M'} onChange={e => {
                          const copy = [...welcomes]; copy[i].gender = e.target.value as any; setWelcomes(copy);
                        }} options={[{value:'M', label:'Masculino'}, {value:'F', label:'Feminino'}, {value:'grupo', label:'Grupo de pessoas'}, {value:'familia', label:'Família'}]} />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-outline-variant/30 text-xs">
                        <span className="text-on-surface-variant italic">
                          {w.personFamily ? `Texto: "${welcomeTemplates ? computeWelcomeText(w, welcomeTemplates) : `${w.personFamily}`}"` : 'Preencha o nome para visualizar a mensagem de boas-vindas'}
                        </span>
                        <button onClick={() => setWelcomes(welcomes.filter(x => x.id !== w.id))} className="text-error font-semibold hover:underline self-end sm:self-auto">
                          Remover
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ABA 4: Sacramento */}
        {activeSection === 'sacrament' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="local_dining" size={18} />
              Sacramento
            </h3>
            <p className="text-xs text-on-surface-variant">Selecione o hino sacramental a ser cantado pela congregação antes da ordenança.</p>
            <HymnSelector label="Hino sacramental" titleValue={sacramentHymn} numberValue={sacramentHymnNumber} hymnIdValue={sacramentHymnId} onChange={(title, number, id) => { setSacramentHymn(title); setSacramentHymnNumber(number); setSacramentHymnId(id); }} />
          </div>
        )}

        {/* ABA 5: Mensagens do Evangelho / Testemunhos */}
        {activeSection === 'messages' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  <MaterialSymbol name={isFastAndTestimony ? "record_voice_over" : "menu_book"} size={18} />
                  {isFastAndTestimony ? "Testemunhos" : "Mensagens do Evangelho"} ({messages.length})
                </h3>
                <SecondaryButton iconLeft="add" onClick={() => setMessages([...messages, { id: generateId(), person: '', type: isFastAndTestimony ? 'testemunho' : 'mensagem' }])}>
                  Adicionar
                </SecondaryButton>
              </div>

              {isFastAndTestimony && (
                <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 text-xs text-on-surface-variant flex items-center gap-2">
                  <MaterialSymbol name="info" size={18} className="text-primary shrink-0" />
                  <span>Neste domingo de jejum, os testemunhos são prestados espontaneamente pela congregação. Adicione aqui os nomes para registro histórico.</span>
                </div>
              )}

              {messages.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic py-1 px-1">
                  {isFastAndTestimony ? 'Nenhum testemunho registrado antecipadamente.' : 'Nenhuma mensagem cadastrada para esta reunião.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {messages.map((m, i) => (
                    <Card key={m.id} className="p-4 bg-surface-container-low border border-outline-variant/40 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MemberAutocomplete label="Pessoa" value={m.person} onChange={(v, id) => {
                          const copy = [...messages]; copy[i].person = v; copy[i].personId = id; setMessages(copy);
                        }} members={members} placeholder="Nome do discursante" />
                        
                        {!isFastAndTestimony && (
                          <>
                            <Select label="Tipo" value={m.type} onChange={e => {
                              const copy = [...messages]; copy[i].type = e.target.value as any; setMessages(copy);
                            }} options={[{value:'mensagem', label:'Mensagem do Evangelho'}, {value:'testemunho', label:'Testemunho'}]} />
                            <Input label="Tema opcional" value={m.theme || ''} onChange={e => {
                              const copy = [...messages]; copy[i].theme = e.target.value; setMessages(copy);
                            }} placeholder="Ex: Fé em Jesus Cristo" />
                            <Input label="Tempo previsto" value={m.expectedTime || ''} onChange={e => {
                              const copy = [...messages]; copy[i].expectedTime = e.target.value; setMessages(copy);
                            }} placeholder="Ex: 10 minutos" />
                          </>
                        )}
                      </div>
                      <div className="flex justify-end pt-1 border-t border-outline-variant/30">
                        <button onClick={() => setMessages(messages.filter(x => x.id !== m.id))} className="text-xs text-error font-semibold hover:underline">
                          Remover
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
            
            {!isFastAndTestimony && (
              <div className="pt-4 border-t border-outline-variant/30 space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant block">Música Intermediária Especial</span>
                <HymnSelector label="Hino especial (se houver)" titleValue={specialHymn} numberValue={specialHymnNumber} hymnIdValue={specialHymnId} onChange={(title, number, id) => { setSpecialHymn(title); setSpecialHymnNumber(number); setSpecialHymnId(id); }} />
              </div>
            )}
          </div>
        )}

        {/* ABA 6: Encerramento */}
        {activeSection === 'closing' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="close" size={18} />
              Encerramento
            </h3>
            <TextArea label="Última mensagem/testemunho (opcional)" value={closingMessage} onChange={e => setClosingMessage(e.target.value)} rows={2} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <HymnSelector label="Último hino" titleValue={closingHymn} numberValue={closingHymnNumber} hymnIdValue={closingHymnId} onChange={(title, number, id) => { setClosingHymn(title); setClosingHymnNumber(number); setClosingHymnId(id); }} />
              <MemberAutocomplete label="Oração de encerramento" value={closingPrayer} onChange={(v, id) => { setClosingPrayer(v); setClosingPrayerId(id); }} members={members} />
            </div>
          </div>
        )}

      </div>

      <AppBottomSheet
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        title="Configuração das frases de boas-vindas"
        actions={
          <div className="flex gap-2 w-full justify-end">
            <SecondaryButton onClick={() => setShowTemplatesModal(false)}>Cancelar</SecondaryButton>
            <PrimaryButton onClick={handleSaveTemplates}>Salvar frases</PrimaryButton>
          </div>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-sm text-on-surface-variant">
            Edite os modelos utilizados para a leitura de boas-vindas na reunião sacramental. 
            Use <strong>[Nome]</strong> ou <strong>[Nomes]</strong> onde o sistema deverá inserir os nomes registrados.
          </p>
          {welcomeTemplates && (
            <div className="space-y-4">
              <TextArea 
                label="Pessoa masculina" 
                value={welcomeTemplates.maleTemplate} 
                onChange={e => setWelcomeTemplates({ ...welcomeTemplates, maleTemplate: e.target.value })} 
                rows={2} 
              />
              <TextArea 
                label="Pessoa feminina" 
                value={welcomeTemplates.femaleTemplate} 
                onChange={e => setWelcomeTemplates({ ...welcomeTemplates, femaleTemplate: e.target.value })} 
                rows={2} 
              />
              <TextArea 
                label="Mais de uma pessoa" 
                value={welcomeTemplates.pluralTemplate} 
                onChange={e => setWelcomeTemplates({ ...welcomeTemplates, pluralTemplate: e.target.value })} 
                rows={2} 
              />
              <TextArea 
                label="Família" 
                value={welcomeTemplates.familyTemplate} 
                onChange={e => setWelcomeTemplates({ ...welcomeTemplates, familyTemplate: e.target.value })} 
                rows={2} 
              />
              <div className="pt-4 border-t border-outline-variant/40">
                <TextArea 
                  label="Frase após apresentação (apoio)" 
                  value={welcomeTemplates.supportTemplate} 
                  onChange={e => setWelcomeTemplates({ ...welcomeTemplates, supportTemplate: e.target.value })} 
                  rows={2} 
                />
              </div>
            </div>
          )}
        </div>
      </AppBottomSheet>
    </AppBottomSheet>
  );
}

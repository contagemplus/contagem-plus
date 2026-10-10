"use client";

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord } from '@/lib/types';
import { PageHeader, PrimaryButton, MaterialSymbol, SecondaryButton, StatusChip, EmptyState, AppDialog, toast } from '@/components/design-system';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { AnimatePresence, motion } from 'motion/react';
// Lazy loaded PDF exporter to avoid bundling massive @react-pdf/renderer on client load
// import { downloadSacramentalAtaPdf } from '@/lib/export/pdf';

function formatAtaDate(dateStr: string) {
  try {
    const safeStr = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
    return format(parseISO(safeStr), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  } catch {
    return dateStr;
  }
}

function formatMinutesShort(expectedTime?: string) {
  if (!expectedTime) return null;
  const numMatch = expectedTime.match(/\d+/);
  if (numMatch) {
    const val = parseInt(numMatch[0], 10);
    if (val <= 0) return null;
    return `${val} min.`;
  }
  const cleaned = expectedTime.replace(/minutos?/i, 'min.').trim();
  if (!cleaned || cleaned === '0' || cleaned === '0 min.' || cleaned === '0 min') return null;
  return cleaned;
}

function parseHymnInfo(num?: string | number | null, name?: string | null) {
  let resolvedNumber = num ? String(num).trim() : '';
  let resolvedTitle = name ? String(name).trim() : '';
  
  if (!resolvedNumber && resolvedTitle) {
    const match = resolvedTitle.match(/^(?:n[º°.]?\s*)?(\d+)\s*[-–—]\s*(.*)$/i);
    if (match) {
      resolvedNumber = match[1];
      resolvedTitle = match[2].trim();
    }
  }
  return { number: resolvedNumber, title: resolvedTitle };
}

function HymnDisplay({ 
  number, 
  title, 
  isPulpit = false 
}: { 
  number?: string | number | null; 
  title?: string | null; 
  isPulpit?: boolean;
}) {
  const { number: resolvedNum, title: resolvedTitle } = parseHymnInfo(number, title);

  if (!resolvedNum && !resolvedTitle) {
    return <span className="text-slate-400 italic font-normal text-sm">—</span>;
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {resolvedNum && (
        <span 
          className={`inline-flex items-center font-black rounded-lg bg-teal-50 text-teal-800 border border-teal-200/80 shrink-0 ${
            isPulpit ? 'px-3 py-1 text-sm font-black' : 'px-2.5 py-0.5 text-xs sm:text-sm font-bold'
          }`}
        >
          <MaterialSymbol name="music_note" size={isPulpit ? 18 : 15} className="mr-1 text-teal-700" />
          Nº {resolvedNum}
        </span>
      )}
      {resolvedTitle && (
        <span 
          className={`font-bold text-slate-900 leading-snug ${
            isPulpit ? 'text-lg sm:text-xl font-black' : 'text-base sm:text-lg font-bold'
          }`}
        >
          {resolvedTitle}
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
      className={`group bg-white rounded-2xl border transition-all duration-300 p-4 sm:p-6 cursor-pointer select-text ${
        isFocused
          ? 'border-teal-600 ring-4 ring-teal-500/15 shadow-md opacity-100'
          : isFaded
          ? 'border-slate-200/60 opacity-35 hover:opacity-75 shadow-none grayscale-[20%]'
          : 'border-slate-200/80 shadow-xs hover:border-slate-300 hover:shadow-sm opacity-100'
      }`}
    >
      <div className="flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg font-black flex items-center justify-center shrink-0 transition-colors ${
              isFocused
                ? 'bg-teal-700 text-white'
                : 'bg-teal-50 text-teal-800'
            } ${isPulpitMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'}`}
          >
            {number}
          </span>
          <h2
            className={`font-bold tracking-tight text-management ${
              isPulpitMode ? 'text-xl sm:text-2xl font-black' : 'text-lg sm:text-xl'
            }`}
          >
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isFocused ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
              <MaterialSymbol name="visibility" size={13} />
              <span className="hidden sm:inline">Etapa focada</span>
              <span className="sm:hidden">Foco</span>
            </span>
          ) : (
            <span className="text-[11px] font-medium text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center gap-1">
              <MaterialSymbol name="ads_click" size={13} />
              <span>Focar etapa</span>
            </span>
          )}
        </div>
      </div>

      <div>
        {children}
      </div>
    </section>
  );
}

export default function AtaDetalhesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const routeParams = useParams();
  const ataId = typeof routeParams?.id === 'string' ? routeParams.id : Array.isArray(routeParams?.id) ? routeParams.id[0] : '';
  
  const [ata, setAta] = useState<SacramentalMeetingRecord | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isPdfMenuOpen, setIsPdfMenuOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [isPulpitMode, setIsPulpitMode] = useState(false);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target as Node)) {
        setIsActionsMenuOpen(false);
      }
    }
    if (isActionsMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isActionsMenuOpen]);
  
  useEffect(() => {
    if (user?.unitId && ataId) {
      const found = SacramentalMinutesService.getById(user.unitId, ataId);
      setAta(found || null);
      setIsLoaded(true);
    }
  }, [user, ataId]);

  useEffect(() => {
    if (isLoaded && ata && searchParams.get('edit') === 'true') {
      router.replace(`/unidade/atas/${ata.id}/editar`);
    }
  }, [isLoaded, ata, searchParams, router]);

  const handleExportPdf = async (mode: 'standard' | 'simplified') => {
    if (!ata || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setIsPdfMenuOpen(false);
    const toastId = toast.loading("Gerando PDF...");
    try {
      const { downloadSacramentalAtaPdf } = await import('@/lib/export/pdf');
      await downloadSacramentalAtaPdf(ata, mode);
      toast.dismiss(toastId);
      toast.success("PDF baixado com sucesso!", { duration: 2500 });
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      toast.dismiss(toastId);
      toast.error("Erro ao gerar PDF. Tente novamente.", { duration: 3000 });
    } finally {
      setIsGeneratingPdf(false);
      toast.dismiss(toastId);
    }
  };

  const handleDelete = () => {
    if (ata) {
      SacramentalMinutesService.delete(ata.id);
      setIsDeleteDialogOpen(false);
      router.push('/unidade/atas');
    }
  };

  const handleToggleFocus = (sectionId: string) => {
    setActiveSectionId(prev => (prev === sectionId ? null : sectionId));
  };

  const isMinuteEmpty = useMemo(() => {
    if (!ata) return true;
    return !ata.presidedBy && 
      !ata.conductedBy && 
      !ata.openingHymn && 
      !ata.openingPrayer && 
      !ata.sacramentHymn && 
      (!ata.messages || ata.messages.length === 0);
  }, [ata]);

  if (!user) return null;

  if (isLoaded && !ata) {
    return (
      <div className="flex flex-col gap-6 p-4 max-w-3xl mx-auto w-full">
        <EmptyState
          icon="description"
          title="Ata não encontrada"
          description="A ata sacramental solicitada não foi encontrada ou foi removida."
          action={
            <PrimaryButton onClick={() => router.push('/unidade/atas')} iconLeft="arrow_back">
              Voltar para atas sacramentais
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  if (!ata) return null;

  const meetingFormalTitle = SacramentalMinutesService.getUnitMeetingTitle(ata);

  const hasAssuntos = Boolean(ata.releases?.length || ata.sustainings?.length || ata.ordinations?.length || ata.welcomes?.length);
  const hasMusicaEspecial = Boolean(!ata.isFastAndTestimony && ata.specialHymn);

  let stepCounter = 1;
  const stepInfo = stepCounter++;
  const stepAbertura = stepCounter++;
  const stepAssuntos = hasAssuntos ? stepCounter++ : null;
  const stepSacramento = stepCounter++;
  const stepMensagens = stepCounter++;
  const stepMusica = hasMusicaEspecial ? stepCounter++ : null;
  const stepEncerramento = stepCounter++;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3.5 sm:space-y-5 pb-16 min-w-0">
      
      {/* BARRA SUPERIOR DE AÇÕES */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <button 
          onClick={() => router.push('/unidade/atas')}
          className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors text-sm font-medium shrink-0"
          title="Voltar para atas"
          aria-label="Voltar para atas"
        >
          <MaterialSymbol name="arrow_back" size={20} />
          <span className="hidden sm:inline">Voltar para atas</span>
          <span className="sm:hidden">Atas</span>
        </button>
        
        <div className="flex items-center gap-2">
          {/* BOTÃO MODO PÚLPITO */}
          <button
            type="button"
            onClick={() => setIsPulpitMode(prev => !prev)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold transition-all border shrink-0 ${
              isPulpitMode
                ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50'
            }`}
            title={isPulpitMode ? "Desativar modo púlpito" : "Ativar modo púlpito (leitura ampliada)"}
          >
            <MaterialSymbol name={isPulpitMode ? "record_voice_over" : "podium"} size={17} />
            <span>Púlpito</span>
            {isPulpitMode && <span className="w-1.5 h-1.5 rounded-full bg-teal-300 animate-pulse" />}
          </button>

          {/* BOTÃO PDF */}
          <SecondaryButton 
            iconLeft="picture_as_pdf" 
            onClick={() => setIsPdfMenuOpen(true)}
            className="h-9 px-3 text-xs font-semibold bg-white shrink-0"
          >
            PDF
          </SecondaryButton>

          {/* MENU SUSPENSO DE AÇÕES (3 PONTINHOS) - EDITAR E REMOVER */}
          <div className="relative" ref={actionsMenuRef}>
            <button
              type="button"
              onClick={() => setIsActionsMenuOpen(prev => !prev)}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-white border border-slate-200/90 text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0 shadow-xs cursor-pointer"
              title="Mais opções"
              aria-label="Mais opções"
            >
              <MaterialSymbol name="more_vert" size={20} />
            </button>

            <AnimatePresence>
              {isActionsMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 6 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute right-0 top-full mt-1.5 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50 flex flex-col py-1.5 ring-1 ring-black/5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      router.push(`/unidade/atas/${ata.id}/editar`);
                    }}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors w-full text-left cursor-pointer"
                  >
                    <MaterialSymbol name="edit" size={18} className="text-slate-500" />
                    <span>Editar ata</span>
                  </button>

                  <div className="h-px bg-slate-100 my-1 mx-2" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setIsDeleteDialogOpen(true);
                    }}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors w-full text-left cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={18} className="text-red-500" />
                    <span>Remover ata</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* BANNER INFORMATIVO DO MODO PÚLPITO (SE ATIVO) */}
      {isPulpitMode && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-teal-800 text-white text-xs sm:text-sm font-medium shadow-sm">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="record_voice_over" size={18} className="text-teal-200 shrink-0" />
            <span><strong>Modo Púlpito ativado:</strong> texto ampliado. Toque em qualquer card para focar na etapa atual.</span>
          </div>
          <button
            onClick={() => setIsPulpitMode(false)}
            className="text-[11px] font-bold uppercase tracking-wider text-teal-200 hover:text-white underline shrink-0"
          >
            Sair
          </button>
        </div>
      )}

      {/* CABEÇALHO DO DOCUMENTO (CARD INDEPENDENTE DE IDENTIFICAÇÃO) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {ata.isFastAndTestimony && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200/70">
                Domingo de Jejum e Testemunho
              </span>
            )}
          </div>

          {activeSectionId && (
            <button
              onClick={() => setActiveSectionId(null)}
              className="text-xs font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200/70 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1"
            >
              <MaterialSymbol name="filter_list_off" size={14} />
              Mostrar todas as etapas
            </button>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-black text-management tracking-tight">
          Reunião Sacramental
        </h1>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-500 font-medium">
          <span className="font-bold text-slate-900">
            {meetingFormalTitle}
          </span>
          <span className="text-slate-300">•</span>
          <span>{formatAtaDate(ata.date)}</span>
          {ata.time && (
            <>
              <span className="text-slate-300">•</span>
              <span>{ata.time}</span>
            </>
          )}
        </div>
      </div>

      {isMinuteEmpty && (
        <div className="p-4 bg-teal-50/80 border border-teal-200/90 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-800">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center shrink-0 mt-0.5">
              <MaterialSymbol name="edit_note" size={20} className="text-teal-700" />
            </div>
            <div>
              <p className="font-bold text-sm text-management">Esta ata ainda não foi preenchida</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Clique no botão de edição para cadastrar participantes, discursos, hinos e assuntos da reunião.
              </p>
            </div>
          </div>
          <PrimaryButton onClick={() => router.push(`/unidade/atas/${ata.id}/editar`)} iconLeft="edit" className="shrink-0 text-xs">
            Preencher dados
          </PrimaryButton>
        </div>
      )}

      {/* CARD 1: INFORMAÇÕES DA REUNIÃO */}
      <SectionCard
        id="info"
        number={stepInfo}
        title="Informações da Reunião"
        activeSectionId={activeSectionId}
        onToggleFocus={handleToggleFocus}
        isPulpitMode={isPulpitMode}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 gap-x-8">
          <div className="space-y-0.5">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
              Presidida por
            </span>
            <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
              {ata.presidedBy || '—'}
            </p>
          </div>

          <div className="space-y-0.5">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
              Dirigida por
            </span>
            <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
              {ata.conductedBy || '—'}
            </p>
          </div>
        </div>
      </SectionCard>

      {/* CARD 2: ABERTURA */}
      <SectionCard
        id="abertura"
        number={stepAbertura}
        title="Abertura"
        activeSectionId={activeSectionId}
        onToggleFocus={handleToggleFocus}
        isPulpitMode={isPulpitMode}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 gap-x-8">
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Hino de Abertura
              </span>
              <HymnDisplay
                number={ata.openingHymnNumber}
                title={ata.openingHymn}
                isPulpit={isPulpitMode}
              />
            </div>

            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Oração de Abertura
              </span>
              <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.openingPrayer || '—'}
              </p>
            </div>

            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Regente
              </span>
              <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.chorister || '—'}
              </p>
            </div>

            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Pianista / Organista
              </span>
              <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.organist || '—'}
              </p>
            </div>
          </div>

          {ata.welcomeAndAcknowledgments && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Boas-vindas e Reconhecimentos
              </span>
              <p className={`text-slate-800 whitespace-pre-wrap leading-relaxed border-l-3 border-teal-500 pl-3 py-1 ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                {ata.welcomeAndAcknowledgments}
              </p>
            </div>
          )}

          {ata.announcements && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Anúncios
              </span>
              <p className={`text-slate-800 whitespace-pre-wrap leading-relaxed border-l-3 border-teal-500 pl-3 py-1 ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                {ata.announcements}
              </p>
            </div>
          )}
        </div>
      </SectionCard>

      {/* CARD 3: ASSUNTOS DA ALA E DA ESTACA (SEM CARDS ANINHADOS) */}
      {hasAssuntos && (
        <SectionCard
          id="assuntos"
          number={stepAssuntos!}
          title="Assuntos da Ala e da Estaca"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-6 divide-y divide-slate-100">
            {/* DESOBRIGAÇÕES */}
            {ata.releases && ata.releases.length > 0 && (
              <div className="space-y-2 first:pt-0 pt-5">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  Desobrigações
                </h3>
                <ul className="space-y-2 pt-0.5">
                  {ata.releases.map(r => (
                    <li key={r.id} className={`text-slate-800 flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                      <span className="text-teal-600 font-bold shrink-0 mt-0.5">•</span>
                      {ata.simplifiedAffairs ? (
                        <span>
                          <strong className="font-bold text-slate-900">{r.person}</strong> — {r.calling}
                        </span>
                      ) : (
                        <span>
                          <strong className="font-bold text-slate-900">{r.person}</strong>{' '}
                          está sendo {r.gender === 'F' ? 'desobrigada' : 'desobrigado'} como{' '}
                          <strong className="font-bold text-slate-900">{r.calling}</strong>.
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {!ata.simplifiedAffairs && (
                  <div className={`mt-2 p-2.5 sm:p-3 rounded-lg bg-teal-50/70 border-l-4 border-teal-600 text-slate-800 italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold text-slate-950' : 'text-sm sm:text-base font-medium'}`}>
                    &ldquo;Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.&rdquo;
                  </div>
                )}
              </div>
            )}

            {/* APOIOS */}
            {ata.sustainings && ata.sustainings.length > 0 && (
              <div className="space-y-2 first:pt-0 pt-5">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  Apoios
                </h3>
                <ul className="space-y-2 pt-0.5">
                  {ata.sustainings.map(s => (
                    <li key={s.id} className={`text-slate-800 flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                      <span className="text-teal-600 font-bold shrink-0 mt-0.5">•</span>
                      {ata.simplifiedAffairs ? (
                        <span>
                          <strong className="font-bold text-slate-900">{s.person}</strong> — {s.calling}
                        </span>
                      ) : (
                        <span>
                          <strong className="font-bold text-slate-900">{s.person}</strong>{' '}
                          foi {s.gender === 'F' ? 'chamada' : 'chamado'} para servir como{' '}
                          <strong className="font-bold text-slate-900">{s.calling}</strong>.
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {!ata.simplifiedAffairs && (
                  <div className={`mt-2 p-2.5 sm:p-3 rounded-lg bg-teal-50/70 border-l-4 border-teal-600 text-slate-800 italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold text-slate-950' : 'text-sm sm:text-base font-medium'}`}>
                    &ldquo;Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.&rdquo;
                  </div>
                )}
              </div>
            )}

            {/* ORDENAÇÕES */}
            {ata.ordinations && ata.ordinations.length > 0 && (
              <div className="space-y-2 first:pt-0 pt-5">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  Ordenações ao Sacerdócio Aarônico
                </h3>
                <ul className="space-y-2 pt-0.5">
                  {ata.ordinations.map(o => (
                    <li key={o.id} className={`text-slate-800 flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                      <span className="text-teal-600 font-bold shrink-0 mt-0.5">•</span>
                      {ata.simplifiedAffairs ? (
                        <span>
                          <strong className="font-bold text-slate-900">{o.name}</strong> — {o.office}
                        </span>
                      ) : (
                        <span>
                          É proposto que <strong className="font-bold text-slate-900">{o.name}</strong> receba o Sacerdócio Aarônico e seja ordenado ao ofício de <strong className="font-bold text-slate-900">{o.office}</strong>.
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {!ata.simplifiedAffairs && (
                  <div className={`mt-2 p-2.5 sm:p-3 rounded-lg bg-teal-50/70 border-l-4 border-teal-600 text-slate-800 italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold text-slate-950' : 'text-sm sm:text-base font-medium'}`}>
                    &ldquo;Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.&rdquo;
                  </div>
                )}
              </div>
            )}

            {/* BOAS-VINDAS */}
            {ata.welcomes && ata.welcomes.length > 0 && (
              <div className="space-y-2 first:pt-0 pt-5">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  Boas-vindas a Novos Membros
                </h3>
                <ul className="space-y-2 pt-0.5">
                  {ata.welcomes.map(w => {
                    if (ata.simplifiedAffairs) {
                      const category = w.type === 'novo_membro' ? 'Recém-Converso (Batismo)' : 'Mudança para a Ala';
                      return (
                        <li key={w.id} className={`text-slate-800 flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                          <span className="text-teal-600 font-bold shrink-0 mt-0.5">•</span>
                          <span>
                            <strong className="font-bold text-slate-900">{w.personFamily}</strong> — {category}
                          </span>
                        </li>
                      );
                    }

                    const text = w.finalGeneratedText || `${w.personFamily} (${w.type === 'novo_membro' ? 'Novo membro' : 'Mudança'})`;
                    const hasName = w.personFamily && text.includes(w.personFamily);
                    return (
                      <li key={w.id} className={`text-slate-800 flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                        <span className="text-teal-600 font-bold shrink-0 mt-0.5">•</span>
                        {hasName ? (
                          <span>
                            {text.split(w.personFamily).map((part, i, arr) => (
                              <React.Fragment key={i}>
                                {part}
                                {i < arr.length - 1 && <strong className="font-bold text-slate-900">{w.personFamily}</strong>}
                              </React.Fragment>
                            ))}
                          </span>
                        ) : (
                          <span>{text}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {!ata.simplifiedAffairs && (
                  <div className={`mt-2 p-2.5 sm:p-3 rounded-lg bg-teal-50/70 border-l-4 border-teal-600 text-slate-800 italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold text-slate-950' : 'text-sm sm:text-base font-medium'}`}>
                    &ldquo;{ata.welcomeSupportText || 'Aqueles que desejarem demonstrar apoio, manifestem-se.'}&rdquo;
                  </div>
                )}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* CARD 4: SACRAMENTO */}
      <SectionCard
        id="sacramento"
        number={stepSacramento}
        title="Sacramento"
        activeSectionId={activeSectionId}
        onToggleFocus={handleToggleFocus}
        isPulpitMode={isPulpitMode}
      >
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
            Hino Sacramental
          </span>
          <HymnDisplay
            number={ata.sacramentHymnNumber}
            title={ata.sacramentHymn}
            isPulpit={isPulpitMode}
          />
        </div>
      </SectionCard>

      {/* CARD 5: MENSAGENS DO EVANGELHO / TESTEMUNHOS (SEM CARDS ANINHADOS) */}
      <SectionCard
        id="mensagens"
        number={stepMensagens}
        title={ata.isFastAndTestimony ? "Testemunhos" : "Mensagens do Evangelho"}
        activeSectionId={activeSectionId}
        onToggleFocus={handleToggleFocus}
        isPulpitMode={isPulpitMode}
      >
        {ata.messages && ata.messages.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {ata.messages.map((m, idx) => {
              const formattedMinutes = formatMinutesShort(m.expectedTime);

              const showSpecialHymnAfterThis = !ata.isFastAndTestimony && 
                Boolean(ata.specialHymn) && 
                ((ata.specialHymnAfterMessageIndex ?? 0) === idx || 
                 ((ata.specialHymnAfterMessageIndex ?? 0) >= (ata.messages?.length ?? 0) && idx === (ata.messages?.length ?? 0) - 1));

              return (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  {/* LINHA 1: NOME DA PESSOA COM BADGE DO ÍNDICE */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-900 font-black text-xs flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <h4 className={`font-bold text-slate-900 truncate ${isPulpitMode ? 'text-xl sm:text-2xl font-black' : 'text-base sm:text-lg'}`}>
                        {m.person || 'Discursante a definir'}
                      </h4>
                    </div>

                    {formattedMinutes && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                        {formattedMinutes}
                      </span>
                    )}
                  </div>

                  {/* LINHA 2: TIPO E TEMA */}
                  <div className="pl-7 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px] uppercase tracking-wide">
                      {m.type === 'testemunho' ? 'Testemunho' : 'Discurso'}
                    </span>
                    {!ata.isFastAndTestimony && m.theme && (
                      <span className={`text-slate-800 ${isPulpitMode ? 'text-base font-semibold' : 'text-sm'}`}>
                        <strong className="text-slate-900 font-bold mr-1">Tema:</strong>
                        {m.theme}
                      </span>
                    )}
                  </div>

                  {/* MÚSICA INTERMEDIÁRIA (SE HOUVER APÓS ESTE DISCURSO) */}
                  {showSpecialHymnAfterThis && (
                    <div className="mt-3 pt-3 border-t border-slate-100 pl-7 space-y-1">
                      <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800 block">
                        Música Especial / Intermediária
                      </span>
                      <HymnDisplay
                        number={ata.specialHymnNumber}
                        title={ata.specialHymn}
                        isPulpit={isPulpitMode}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-base text-slate-500 italic">
            {ata.isFastAndTestimony ? 'Nenhum testemunho registrado antecipadamente.' : 'Nenhuma mensagem registrada.'}
          </p>
        )}
      </SectionCard>

      {/* CARD 6: MÚSICA ESPECIAL (SE NÃO FOI MOSTRADA DENTRO DAS MENSAGENS) */}
      {hasMusicaEspecial && ata.specialHymnAfterMessageIndex === -1 && (
        <SectionCard
          id="musica"
          number={stepMusica!}
          title="Música Especial"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-1">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
              Hino Especial (Apresentação antes dos discursos)
            </span>
            <HymnDisplay
              number={ata.specialHymnNumber}
              title={ata.specialHymn}
              isPulpit={isPulpitMode}
            />
          </div>
        </SectionCard>
      )}

      {/* CARD 7: ENCERRAMENTO */}
      <SectionCard
        id="encerramento"
        number={stepEncerramento}
        title="Encerramento"
        activeSectionId={activeSectionId}
        onToggleFocus={handleToggleFocus}
        isPulpitMode={isPulpitMode}
      >
        <div className="space-y-4">
          {ata.closingMessage && (
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Última Mensagem / Testemunho
              </span>
              <p className={`text-slate-800 whitespace-pre-wrap leading-relaxed border-l-3 border-teal-500 pl-3 py-1 ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                {ata.closingMessage}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 gap-x-8">
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Último Hino
              </span>
              <HymnDisplay
                number={ata.closingHymnNumber}
                title={ata.closingHymn}
                isPulpit={isPulpitMode}
              />
            </div>

            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 block">
                Oração de Encerramento
              </span>
              <p className={`font-bold text-slate-900 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.closingPrayer || '—'}
              </p>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* MODAL DE SELEÇÃO DE PDF (EXPORTAÇÃO EDITORIAL A4) */}
      <AppBottomSheet
        isOpen={isPdfMenuOpen}
        onClose={() => setIsPdfMenuOpen(false)}
        title="Exportar PDF da Reunião (A4)"
      >
        <div className="flex flex-col gap-3 py-2">
          {/* OPÇÃO 1: MODELO PADRÃO */}
          <button 
            type="button"
            className="flex items-center gap-3.5 p-3.5 rounded-2xl border border-outline-variant/60 hover:bg-surface-container-low transition-all text-left group cursor-pointer"
            onClick={() => handleExportPdf('standard')}
            disabled={isGeneratingPdf}
          >
            <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0 border border-teal-200/70 group-hover:scale-105 transition-transform">
              <MaterialSymbol name="description" size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-management text-sm sm:text-base">Modelo Padrão</p>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Layout completo para impressão.
              </p>
            </div>
          </button>
          
          {/* OPÇÃO 2: MODELO SIMPLIFICADO */}
          <button 
            type="button"
            className="flex items-center gap-3.5 p-3.5 rounded-2xl border border-outline-variant/60 hover:bg-surface-container-low transition-all text-left group cursor-pointer"
            onClick={() => handleExportPdf('simplified')}
            disabled={isGeneratingPdf}
          >
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-900 flex items-center justify-center shrink-0 border border-amber-200/70 group-hover:scale-105 transition-transform">
              <MaterialSymbol name="record_voice_over" size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-management text-sm sm:text-base">Modelo Simplificado</p>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Fonte ampliada para leitura no púlpito.
              </p>
            </div>
          </button>
        </div>
      </AppBottomSheet>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      <AppDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        title="Excluir Ata Sacramental"
      >
        <div className="space-y-4">
          <p className="typography-body text-on-surface-variant">
            Tem certeza de que deseja excluir a ata de <strong>{formatAtaDate(ata.date)}</strong>? Esta ação é irreversível.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <SecondaryButton onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </SecondaryButton>
            <button
              onClick={handleDelete}
              className="px-4 py-2.5 rounded-xl font-bold text-sm bg-error text-on-error hover:bg-error/90 transition-colors flex items-center gap-2"
            >
              <MaterialSymbol name="delete" size={18} />
              Excluir ata
            </button>
          </div>
        </div>
      </AppDialog>
    </div>
  );
}
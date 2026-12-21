"use client";

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { SacramentalMinutesService, formatAtaDate } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord } from '@/lib/types';
import { PrimaryButton, MaterialSymbol, SecondaryButton, EmptyState, AppDialog, toast, FadeIn, SlideUp } from '@/components/design-system';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { AnimatePresence, motion } from 'motion/react';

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
    return <span className="text-on-surface-variant italic font-normal text-sm">—</span>;
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {resolvedNum && (
        <span 
          className={`inline-flex items-center font-bold rounded-lg bg-primary-container text-primary-hover border border-primary/20 shrink-0 ${
            isPulpit ? 'px-3 py-1 text-sm font-extrabold' : 'px-2.5 py-0.5 text-xs sm:text-sm'
          }`}
        >
          <MaterialSymbol name="music_note" size={isPulpit ? 18 : 15} className="mr-1 text-primary" />
          Nº {resolvedNum}
        </span>
      )}
      {resolvedTitle && (
        <span 
          className={`font-bold text-on-surface leading-snug ${
            isPulpit ? 'text-lg sm:text-xl font-extrabold' : 'text-base sm:text-lg'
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
      className={`group bg-surface rounded-2xl border transition-all duration-300 p-4 sm:p-6 cursor-pointer select-text ${
        isFocused
          ? 'border-primary ring-4 ring-primary/15 shadow-md opacity-100'
          : isFaded
          ? 'border-outline-variant/30 opacity-35 hover:opacity-75 shadow-none grayscale-[20%]'
          : 'border-surface-container/60 shadow-card hover:border-outline-variant hover:shadow-sm opacity-100'
      }`}
    >
      <div className="flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg font-extrabold flex items-center justify-center shrink-0 transition-colors ${
              isFocused
                ? 'bg-primary text-on-primary'
                : 'bg-primary-container text-primary font-bold'
            } ${isPulpitMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'}`}
          >
            {number}
          </span>
          <h2
            className={`font-bold tracking-tight text-on-surface ${
              isPulpitMode ? 'text-xl sm:text-2xl font-extrabold' : 'text-lg sm:text-xl'
            }`}
          >
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isFocused ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary-container border border-primary/20 px-2 py-0.5 rounded-full">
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
      <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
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
  const hasMessages = Boolean(ata.messages && ata.messages.length > 0);
  const showStandaloneMusicaBefore = hasMusicaEspecial && ata.specialHymnAfterMessageIndex === -1;
  const showStandaloneMusicaAfter = hasMusicaEspecial && !showStandaloneMusicaBefore && !hasMessages;

  let stepCounter = 1;
  const stepInfo = stepCounter++;
  const stepAbertura = stepCounter++;
  const stepAssuntos = hasAssuntos ? stepCounter++ : null;
  const stepSacramento = stepCounter++;
  const stepMusicaBefore = showStandaloneMusicaBefore ? stepCounter++ : null;
  const stepMensagens = stepCounter++;
  const stepMusicaAfter = showStandaloneMusicaAfter ? stepCounter++ : null;
  const stepEncerramento = stepCounter++;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full min-w-0">
      
      {/* BARRA SUPERIOR DE AÇÕES APP-FIRST */}
      <FadeIn delay={0.05}>
        <div className="flex items-center justify-between gap-2 pt-1">
          <button 
            type="button"
            onClick={() => router.push('/unidade/atas')}
            className="inline-flex items-center gap-1.5 py-2 px-3 rounded-xl bg-surface hover:bg-surface-container border border-outline-variant/40 text-on-surface-variant hover:text-on-surface transition-colors text-xs sm:text-sm font-semibold shrink-0 shadow-xs"
            title="Voltar para atas"
            aria-label="Voltar para atas"
          >
            <MaterialSymbol name="arrow_back" size={18} />
            <span className="hidden sm:inline">Voltar para atas</span>
            <span className="sm:hidden">Atas</span>
          </button>
          
          <div className="flex items-center gap-2">
            {/* BOTÃO MODO PÚLPITO */}
            <button
              type="button"
              onClick={() => setIsPulpitMode(prev => !prev)}
              className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all border shrink-0 cursor-pointer ${
                isPulpitMode
                  ? 'bg-primary text-on-primary border-primary shadow-xs'
                  : 'bg-surface text-on-surface border-outline-variant/60 hover:bg-surface-container-low'
              }`}
              title={isPulpitMode ? "Desativar modo púlpito" : "Ativar modo púlpito (leitura ampliada)"}
            >
              <MaterialSymbol name={isPulpitMode ? "record_voice_over" : "podium"} size={18} />
              <span>Púlpito</span>
              {isPulpitMode && <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />}
            </button>

            {/* BOTÃO PDF */}
            <SecondaryButton 
              iconLeft="picture_as_pdf" 
              onClick={() => setIsPdfMenuOpen(true)}
              className="h-10 px-3.5 text-xs sm:text-sm font-semibold shrink-0"
            >
              PDF
            </SecondaryButton>

            {/* MENU SUSPENSO DE AÇÕES */}
            <div className="relative" ref={actionsMenuRef}>
              <button
                type="button"
                onClick={() => setIsActionsMenuOpen(prev => !prev)}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface border border-outline-variant/60 text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors shrink-0 shadow-xs cursor-pointer"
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
                    className="absolute right-0 top-full mt-1.5 w-44 bg-surface rounded-2xl shadow-floating border border-outline-variant/30 overflow-hidden z-50 flex flex-col py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsActionsMenuOpen(false);
                        router.push(`/unidade/atas/${ata.id}/editar`);
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors w-full text-left cursor-pointer"
                    >
                      <MaterialSymbol name="edit" size={18} className="text-primary" />
                      <span>Editar ata</span>
                    </button>

                    <div className="h-px bg-outline-variant/20 my-1 mx-2" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsActionsMenuOpen(false);
                        setIsDeleteDialogOpen(true);
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-error hover:bg-error-container/20 transition-colors w-full text-left cursor-pointer"
                    >
                      <MaterialSymbol name="delete" size={18} />
                      <span>Remover ata</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </FadeIn>

      {/* BANNER DO MODO PÚLPITO (SE ATIVO) */}
      {isPulpitMode && (
        <SlideUp delay={0.05}>
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-primary text-on-primary text-xs sm:text-sm font-medium shadow-xs">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="record_voice_over" size={18} className="shrink-0" />
              <span><strong>Modo Púlpito ativado:</strong> leitura ampliada. Toque em qualquer card para focar na etapa atual.</span>
            </div>
            <button
              onClick={() => setIsPulpitMode(false)}
              className="text-[11px] font-bold uppercase tracking-wider text-on-primary hover:underline shrink-0 cursor-pointer"
            >
              Sair
            </button>
          </div>
        </SlideUp>
      )}

      {/* CABEÇALHO DO DOCUMENTO */}
      <SlideUp delay={0.1}>
        <div className="bg-surface rounded-2xl border border-surface-container/60 p-4 sm:p-6 shadow-card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {ata.isFastAndTestimony && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200">
                  Domingo de Jejum e Testemunho
                </span>
              )}
            </div>

            {activeSectionId && (
              <button
                onClick={() => setActiveSectionId(null)}
                className="text-xs font-semibold text-primary hover:text-primary-hover bg-primary-container border border-primary/20 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <MaterialSymbol name="filter_list_off" size={14} />
                Mostrar todas as etapas
              </button>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            Reunião Sacramental
          </h1>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            <span className="font-bold text-on-surface">
              {meetingFormalTitle}
            </span>
            <span className="text-outline-variant/60">•</span>
            <span>{formatAtaDate(ata.date)}</span>
            {ata.time && (
              <>
                <span className="text-outline-variant/60">•</span>
                <span>{ata.time}</span>
              </>
            )}
          </div>
        </div>
      </SlideUp>

      {/* BANNER DE ATA NÃO PREENCHIDA */}
      {isMinuteEmpty && (
        <SlideUp delay={0.15}>
          <div className="p-4 bg-primary-container/20 border border-primary-container/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-on-surface shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0 mt-0.5">
                <MaterialSymbol name="edit_note" size={22} />
              </div>
              <div>
                <p className="font-bold text-sm text-on-surface">Esta ata ainda não foi preenchida</p>
                <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                  Clique no botão de edição para cadastrar participantes, discursos, hinos e assuntos da reunião.
                </p>
              </div>
            </div>
            <PrimaryButton 
              onClick={() => router.push(`/unidade/atas/${ata.id}/editar`)} 
              iconLeft="edit" 
              className="shrink-0 text-xs justify-center"
            >
              Preencher dados
            </PrimaryButton>
          </div>
        </SlideUp>
      )}

      {/* CARD 1: INFORMAÇÕES DA REUNIÃO */}
      <SlideUp delay={0.2}>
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
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                Presidida por
              </span>
              <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.presidedBy || '—'}
              </p>
            </div>

            <div className="space-y-0.5">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                Dirigida por
              </span>
              <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                {ata.conductedBy || '—'}
              </p>
            </div>
          </div>
        </SectionCard>
      </SlideUp>

      {/* CARD 2: ABERTURA */}
      <SlideUp delay={0.25}>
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
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Hino de Abertura
                </span>
                <HymnDisplay
                  number={ata.openingHymnNumber}
                  title={ata.openingHymn}
                  isPulpit={isPulpitMode}
                />
              </div>

              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Oração de Abertura
                </span>
                <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                  {ata.openingPrayer || '—'}
                </p>
              </div>

              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Regente
                </span>
                <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                  {ata.chorister || '—'}
                </p>
              </div>

              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Pianista / Organista
                </span>
                <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                  {ata.organist || '—'}
                </p>
              </div>
            </div>

            {ata.welcomeAndAcknowledgments && (
              <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Boas-vindas e Reconhecimentos
                </span>
                <p className={`text-on-surface whitespace-pre-wrap leading-relaxed border-l-2 border-primary bg-primary-container/15 pl-3 py-1.5 rounded-r-xl ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                  {ata.welcomeAndAcknowledgments}
                </p>
              </div>
            )}

            {ata.announcements && (
              <div className="pt-2 border-t border-outline-variant/20 space-y-1">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Anúncios
                </span>
                <p className={`text-on-surface whitespace-pre-wrap leading-relaxed border-l-2 border-primary bg-primary-container/15 pl-3 py-1.5 rounded-r-xl ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                  {ata.announcements}
                </p>
              </div>
            )}
          </div>
        </SectionCard>
      </SlideUp>

      {/* CARD 3: ASSUNTOS DA ALA E DA ESTACA */}
      {hasAssuntos && (
        <SlideUp delay={0.3}>
          <SectionCard
            id="assuntos"
            number={stepAssuntos!}
            title="Assuntos da Ala e da Estaca"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-6 divide-y divide-outline-variant/20">
              {/* DESOBRIGAÇÕES */}
              {ata.releases && ata.releases.length > 0 && (
                <div className="space-y-2 first:pt-0 pt-5">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    Desobrigações
                  </h3>
                  <ul className="space-y-2 pt-0.5">
                    {ata.releases.map(r => (
                      <li key={r.id} className={`text-on-surface flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                        <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                        {ata.simplifiedAffairs ? (
                          <span>
                            <strong className="font-bold text-on-surface">{r.person}</strong> — {r.calling}
                          </span>
                        ) : (
                          <span>
                            <strong className="font-bold text-on-surface">{r.person}</strong>{' '}
                            está sendo {r.gender === 'F' ? 'desobrigada' : 'desobrigado'} como{' '}
                            <strong className="font-bold text-on-surface">{r.calling}</strong>.
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!ata.simplifiedAffairs && (
                    <div className={`mt-2 p-3 sm:p-3.5 rounded-r-xl border-l-2 border-primary bg-primary-container/15 text-on-surface italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-sm sm:text-base font-medium'}`}>
                      &ldquo;Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.&rdquo;
                    </div>
                  )}
                </div>
              )}

              {/* APOIOS */}
              {ata.sustainings && ata.sustainings.length > 0 && (
                <div className="space-y-2 first:pt-0 pt-5">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    Apoios
                  </h3>
                  <ul className="space-y-2 pt-0.5">
                    {ata.sustainings.map(s => (
                      <li key={s.id} className={`text-on-surface flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                        <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                        {ata.simplifiedAffairs ? (
                          <span>
                            <strong className="font-bold text-on-surface">{s.person}</strong> — {s.calling}
                          </span>
                        ) : (
                          <span>
                            <strong className="font-bold text-on-surface">{s.person}</strong>{' '}
                            foi {s.gender === 'F' ? 'chamada' : 'chamado'} para servir como{' '}
                            <strong className="font-bold text-on-surface">{s.calling}</strong>.
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!ata.simplifiedAffairs && (
                    <div className={`mt-2 p-3 sm:p-3.5 rounded-r-xl border-l-2 border-primary bg-primary-container/15 text-on-surface italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-sm sm:text-base font-medium'}`}>
                      &ldquo;Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.&rdquo;
                    </div>
                  )}
                </div>
              )}

              {/* ORDENAÇÕES */}
              {ata.ordinations && ata.ordinations.length > 0 && (
                <div className="space-y-2 first:pt-0 pt-5">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    Ordenações ao Sacerdócio Aarônico
                  </h3>
                  <ul className="space-y-2 pt-0.5">
                    {ata.ordinations.map(o => (
                      <li key={o.id} className={`text-on-surface flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                        <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                        {ata.simplifiedAffairs ? (
                          <span>
                            <strong className="font-bold text-on-surface">{o.name}</strong> — {o.office}
                          </span>
                        ) : (
                          <span>
                            É proposto que <strong className="font-bold text-on-surface">{o.name}</strong> receba o Sacerdócio Aarônico e seja ordenado ao ofício de <strong className="font-bold text-on-surface">{o.office}</strong>.
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!ata.simplifiedAffairs && (
                    <div className={`mt-2 p-3 sm:p-3.5 rounded-r-xl border-l-2 border-primary bg-primary-container/15 text-on-surface italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-sm sm:text-base font-medium'}`}>
                      &ldquo;Os que forem a favor, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.&rdquo;
                    </div>
                  )}
                </div>
              )}

              {/* BOAS-VINDAS */}
              {ata.welcomes && ata.welcomes.length > 0 && (
                <div className="space-y-2 first:pt-0 pt-5">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    Boas-vindas a Novos Membros
                  </h3>
                  <ul className="space-y-2 pt-0.5">
                    {ata.welcomes.map(w => {
                      if (ata.simplifiedAffairs) {
                        const category = w.type === 'novo_membro' ? 'Recém-Converso (Batismo)' : 'Mudança para a Ala';
                        return (
                          <li key={w.id} className={`text-on-surface flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                            <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                            <span>
                              <strong className="font-bold text-on-surface">{w.personFamily}</strong> — {category}
                            </span>
                          </li>
                        );
                      }

                      const text = w.finalGeneratedText || `${w.personFamily} (${w.type === 'novo_membro' ? 'Novo membro' : 'Mudança'})`;
                      const hasName = w.personFamily && text.includes(w.personFamily);
                      return (
                        <li key={w.id} className={`text-on-surface flex items-start gap-2.5 ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'}`}>
                          <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                          {hasName ? (
                            <span>
                              {text.split(w.personFamily).map((part, i, arr) => (
                                <React.Fragment key={i}>
                                  {part}
                                  {i < arr.length - 1 && <strong className="font-bold text-on-surface">{w.personFamily}</strong>}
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
                    <div className={`mt-2 p-3 sm:p-3.5 rounded-r-xl border-l-2 border-primary bg-primary-container/15 text-on-surface italic leading-relaxed ${isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-sm sm:text-base font-medium'}`}>
                      &ldquo;{ata.welcomeSupportText || 'Aqueles que desejarem demonstrar apoio, manifestem-se.'}&rdquo;
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>
        </SlideUp>
      )}

      {/* CARD 4: SACRAMENTO */}
      <SlideUp delay={0.35}>
        <SectionCard
          id="sacramento"
          number={stepSacramento}
          title="Sacramento"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="space-y-1">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
              Hino Sacramental
            </span>
            <HymnDisplay
              number={ata.sacramentHymnNumber}
              title={ata.sacramentHymn}
              isPulpit={isPulpitMode}
            />
          </div>
        </SectionCard>
      </SlideUp>

      {/* CARD MÚSICA ESPECIAL (ANTES DOS DISCURSOS) */}
      {showStandaloneMusicaBefore && (
        <SlideUp delay={0.38}>
          <SectionCard
            id="musica"
            number={stepMusicaBefore!}
            title="Música Especial"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                Hino Especial (Apresentação antes dos discursos)
              </span>
              <HymnDisplay
                number={ata.specialHymnNumber}
                title={ata.specialHymn}
                isPulpit={isPulpitMode}
              />
            </div>
          </SectionCard>
        </SlideUp>
      )}

      {/* CARD 5: MENSAGENS DO EVANGELHO / TESTEMUNHOS */}
      <SlideUp delay={0.4}>
        <SectionCard
          id="mensagens"
          number={stepMensagens}
          title={ata.isFastAndTestimony ? "Testemunhos" : "Mensagens do Evangelho"}
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          {ata.messages && ata.messages.length > 0 ? (
            <div className="divide-y divide-outline-variant/20">
              {ata.messages.map((m, idx) => {
                const formattedMinutes = formatMinutesShort(m.expectedTime);

                const showSpecialHymnAfterThis = !ata.isFastAndTestimony && 
                  Boolean(ata.specialHymn) && 
                  ((ata.specialHymnAfterMessageIndex ?? 0) === idx || 
                   ((ata.specialHymnAfterMessageIndex ?? 0) >= (ata.messages?.length ?? 0) && idx === (ata.messages?.length ?? 0) - 1));

                return (
                  <div key={m.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    {/* LINHA 1: NOME DA PESSOA COM BADGE DO ÍNDICE */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-primary-container text-primary font-extrabold text-xs flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <h4 className={`font-bold text-on-surface truncate ${isPulpitMode ? 'text-xl sm:text-2xl font-black' : 'text-base sm:text-lg'}`}>
                          {m.person || 'Discursante a definir'}
                        </h4>
                      </div>

                      {formattedMinutes && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant shrink-0">
                          {formattedMinutes}
                        </span>
                      )}
                    </div>

                    {/* LINHA 2: TIPO E TEMA */}
                    <div className="pl-8 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-on-surface-variant">
                      <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface font-semibold text-[11px] uppercase tracking-wide">
                        {m.type === 'testemunho' ? 'Testemunho' : 'Discurso'}
                      </span>
                      {!ata.isFastAndTestimony && m.theme && (
                        <span className={`text-on-surface ${isPulpitMode ? 'text-base font-semibold' : 'text-sm'}`}>
                          <strong className="text-on-surface font-bold mr-1">Tema:</strong>
                          {m.theme}
                        </span>
                      )}
                    </div>

                    {/* MÚSICA INTERMEDIÁRIA (SE HOUVER APÓS ESTE DISCURSO) */}
                    {showSpecialHymnAfterThis && (
                      <div className="mt-3 pt-3 border-t border-outline-variant/20 pl-8 space-y-1">
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary block">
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
            <p className="text-base text-on-surface-variant italic">
              {ata.isFastAndTestimony ? 'Nenhum testemunho registrado antecipadamente.' : 'Nenhuma mensagem registrada.'}
            </p>
          )}
        </SectionCard>
      </SlideUp>

      {/* CARD 6: MÚSICA ESPECIAL (QUANDO NÃO HÁ DISCURSOS REGISTRADOS PARA POSICIONAMENTO INTERMEDIÁRIO) */}
      {showStandaloneMusicaAfter && (
        <SlideUp delay={0.45}>
          <SectionCard
            id="musica"
            number={stepMusicaAfter!}
            title="Música Especial"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                Hino Especial / Intermediário
              </span>
              <HymnDisplay
                number={ata.specialHymnNumber}
                title={ata.specialHymn}
                isPulpit={isPulpitMode}
              />
            </div>
          </SectionCard>
        </SlideUp>
      )}

      {/* CARD 7: ENCERRAMENTO */}
      <SlideUp delay={0.5}>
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
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Última Mensagem / Testemunho
                </span>
                <p className={`text-on-surface whitespace-pre-wrap leading-relaxed border-l-2 border-primary bg-primary-container/15 pl-3 py-1.5 rounded-r-xl ${isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-base'}`}>
                  {ata.closingMessage}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 gap-x-8">
              <div className="space-y-1">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Último Hino
                </span>
                <HymnDisplay
                  number={ata.closingHymnNumber}
                  title={ata.closingHymn}
                  isPulpit={isPulpitMode}
                />
              </div>

              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant block">
                  Oração de Encerramento
                </span>
                <p className={`font-bold text-on-surface ${isPulpitMode ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'}`}>
                  {ata.closingPrayer || '—'}
                </p>
              </div>
            </div>
          </div>
        </SectionCard>
      </SlideUp>

      {/* MODAL DE SELEÇÃO DE PDF */}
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
            <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0 border border-primary/20 group-hover:scale-105 transition-transform">
              <MaterialSymbol name="description" size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-on-surface text-sm sm:text-base">Modelo Padrão</p>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Layout completo para impressão e arquivo da unidade.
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
            <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0 border border-primary/20 group-hover:scale-105 transition-transform">
              <MaterialSymbol name="record_voice_over" size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-on-surface text-sm sm:text-base">Modelo Simplificado</p>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Tipografia ampliada para leitura no púlpito.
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
              className="px-4 py-2.5 rounded-xl font-bold text-sm bg-error text-on-error hover:bg-error/90 transition-colors flex items-center gap-2 cursor-pointer"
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
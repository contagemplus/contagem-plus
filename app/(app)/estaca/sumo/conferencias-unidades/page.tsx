'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  AppDialog,
  toast,
  EmptyState,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { copyToClipboard } from '@/lib/utils';
import {
  getUnitConferencesGroupedByMonth,
  getAvailableConferenceYears,
  MonthConferenceGroup,
  UnitConferenceDetails,
} from '@/lib/services/unit-conferences';

export default function ConferenciasUnidadesPage() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedConference, setSelectedConference] = useState<UnitConferenceDetails | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const availableYears = useMemo(() => {
    if (!mounted) return [new Date().getFullYear()];
    return getAvailableConferenceYears(stakeId);
  }, [mounted, stakeId]);

  const monthGroups: MonthConferenceGroup[] = useMemo(() => {
    if (!mounted) return [];
    return getUnitConferencesGroupedByMonth(stakeId, selectedYear);
  }, [mounted, stakeId, selectedYear]);

  const handleCopyLink = async (url: string) => {
    const success = await copyToClipboard(url);
    if (success) {
      toast.success('Link de transmissão copiado para a área de transferência!');
    } else {
      toast.error('Não foi possível copiar o link.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* 1. Navegação e Cabeçalho */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
              id="title-conferencias-unidades"
            >
              Conferências das Unidades
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Consulte as datas, horários, locais e líderes das conferências anuais das alas e ramos.
            </p>
          </div>

          <Link href="/estaca/sumo/conferencias-unidades/editar" className="shrink-0 self-start sm:self-auto">
            <PrimaryButton type="button" id="btn-gerenciar-conferencias" className="shadow-sm">
              <MaterialSymbol name="edit_calendar" size={18} />
              <span>Gerenciar Conferências</span>
            </PrimaryButton>
          </Link>
        </div>
      </div>

      {/* 2. Filtro de Ano */}
      <section aria-label="Filtro de Ano" className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant pr-1">
          Ano:
        </span>
        <div className="inline-flex p-1 bg-surface-container rounded-xl border border-outline-variant/30 gap-1">
          {availableYears.map(year => {
            const isSelected = year === selectedYear;
            return (
              <button
                key={year}
                type="button"
                onClick={() => setSelectedYear(year)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-management text-on-management shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                }`}
              >
                {year}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Lista de Meses com Conferências Agendadas */}
      <section aria-label="Meses com Conferências" className="space-y-6">
        {monthGroups.length === 0 ? (
          <Card className="p-8 sm:p-12 text-center border border-outline-variant/30 rounded-3xl">
            <EmptyState
              icon="event_busy"
              title={`Nenhuma conferência agendada em ${selectedYear}`}
              description="Ainda não existem conferências de alas ou ramos cadastradas para este ano. Utilize o botão acima para programar as datas."
            />
            <div className="mt-6 flex justify-center">
              <Link href="/estaca/sumo/conferencias-unidades/editar">
                <PrimaryButton type="button">
                  <MaterialSymbol name="add" size={18} />
                  <span>Agendar Primeira Conferência</span>
                </PrimaryButton>
              </Link>
            </div>
          </Card>
        ) : (
          monthGroups.map(group => (
            <Card
              key={`${group.year}-${group.month}`}
              className="p-5 sm:p-6 border border-outline-variant/30 rounded-3xl bg-surface-container-lowest shadow-sm space-y-4"
            >
              {/* Cabeçalho do Mês */}
              <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-management/10 text-management flex items-center justify-center font-bold">
                    <MaterialSymbol name="calendar_month" size={18} />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                      {group.monthName} de {group.year}
                    </h2>
                  </div>
                </div>

                <span className="text-xs font-semibold text-on-surface-variant px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant/30">
                  {group.conferences.length} {group.conferences.length === 1 ? 'conferência' : 'conferências'}
                </span>
              </div>

              {/* Grid de Unidades dentro do Mês */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {group.conferences.map(conf => (
                  <div
                    key={conf.conference.id}
                    onClick={() => setSelectedConference(conf)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedConference(conf);
                      }
                    }}
                    className="group p-4 rounded-2xl border border-outline-variant/30 hover:border-management/60 hover:bg-surface-container-low transition-all cursor-pointer flex flex-col justify-between space-y-3 bg-surface text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management shadow-xs"
                    id={`card-conf-${conf.conference.id}`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-management bg-management/10 px-2 py-0.5 rounded-md">
                          {conf.unit.name.toLowerCase().includes('ramo') ? 'Ramo' : 'Ala'}
                        </span>
                        <div className="flex items-center gap-1 text-xs text-on-surface-variant font-medium">
                          <MaterialSymbol name="schedule" size={15} className="text-management" />
                          <span>{conf.meetingTime}</span>
                        </div>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-on-surface group-hover:text-management transition-colors">
                        {conf.unit.name}
                      </h3>

                      <p className="text-xs sm:text-sm text-on-surface-variant flex items-center gap-1.5">
                        <MaterialSymbol name="event" size={16} className="shrink-0 text-on-surface-variant" />
                        <span>{conf.fullDisplayDate}</span>
                      </p>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs text-on-surface-variant group-hover:text-management transition-colors">
                      <span className="font-medium">Ver detalhes e bispado</span>
                      <MaterialSymbol
                        name="arrow_forward"
                        size={16}
                        className="transition-transform group-hover:translate-x-1"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))
        )}
      </section>

      {/* 4. Modal / Popup de Detalhes da Unidade */}
      {selectedConference && (
        <AppDialog
          isOpen={Boolean(selectedConference)}
          onClose={() => setSelectedConference(null)}
          title={selectedConference.unit.name}
        >
          <div className="space-y-5 text-left pt-1">
            {/* Tag da Unidade e Data */}
            <div className="bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/30 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-management uppercase tracking-wider block">
                  Conferência da Unidade · {selectedYear}
                </span>
                <span className="text-sm sm:text-base font-bold text-on-surface">
                  {selectedConference.fullDisplayDate}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-on-surface-variant block">Horário</span>
                <span className="text-sm sm:text-base font-bold text-management">
                  {selectedConference.meetingTime}
                </span>
              </div>
            </div>

            {/* Local da Reunião */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={16} className="text-management" />
                Local da Reunião
              </span>
              <p className="text-sm text-on-surface bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/20 leading-relaxed">
                {selectedConference.locationText}
              </p>
              {selectedConference.mapUrl && (
                <div className="pt-1">
                  <a
                    href={selectedConference.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <MaterialSymbol name="map" size={15} />
                    <span>Abrir localização no Google Maps</span>
                  </a>
                </div>
              )}
            </div>

            {/* Link de Transmissão (se houver) */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="videocam" size={16} className="text-management" />
                Transmissão Online
              </span>
              {selectedConference.onlineUrl ? (
                <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/20 space-y-2">
                  <p className="text-xs text-on-surface-variant font-mono break-all line-clamp-2">
                    {selectedConference.onlineUrl}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={selectedConference.onlineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-management/10 text-management hover:bg-management/20 transition-colors"
                    >
                      <MaterialSymbol name="open_in_new" size={15} />
                      <span>Acessar Transmissão</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(selectedConference.onlineUrl!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant/30"
                    >
                      <MaterialSymbol name="content_copy" size={14} />
                      <span>Copiar link</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant italic p-2.5 bg-surface-container-low rounded-xl">
                  Nenhum link de transmissão online cadastrado para esta unidade.
                </p>
              )}
            </div>

            {/* Líderes do Bispado / Presidência com WhatsApp */}
            <div className="space-y-2.5 pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="diversity_3" size={16} className="text-management" />
                Liderança da Unidade (Bispado / Presidência)
              </span>

              {selectedConference.bishopricLeaders.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic p-3 bg-surface-container-low rounded-xl">
                  Nenhum líder registrado no perfil desta unidade.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedConference.bishopricLeaders.map((leader, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-outline-variant/20 bg-surface-container-lowest flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-management uppercase tracking-wider block">
                          {leader.role}
                        </span>
                        <span className="text-sm font-bold text-on-surface truncate block">
                          {leader.name}
                        </span>
                        {leader.formattedPhone ? (
                          <span className="text-xs text-on-surface-variant font-mono">
                            {leader.formattedPhone}
                          </span>
                        ) : (
                          <span className="text-xs text-on-surface-variant/70 italic">
                            Telefone não informado
                          </span>
                        )}
                      </div>

                      {leader.whatsappUrl ? (
                        <a
                          href={leader.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs shrink-0 transition-colors"
                          title={`Abrir conversa no WhatsApp com ${leader.name}`}
                        >
                          <MaterialSymbol name="chat" size={15} />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-on-surface-variant/60 font-medium px-2 py-1 rounded bg-surface-container">
                          Sem WhatsApp
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ações no Rodapé do Dialog */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
              <SecondaryButton type="button" onClick={() => setSelectedConference(null)}>
                Fechar
              </SecondaryButton>
              <Link href="/estaca/sumo/conferencias-unidades/editar">
                <PrimaryButton type="button">
                  <MaterialSymbol name="edit" size={16} />
                  <span>Editar Conferências</span>
                </PrimaryButton>
              </Link>
            </div>
          </div>
        </AppDialog>
      )}
    </div>
  );
}

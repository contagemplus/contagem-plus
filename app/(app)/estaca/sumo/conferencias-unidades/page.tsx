'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AppBottomSheet,
  BackButton,
  Card,
  ContactActionButton,
  EmptyState,
  FilterChip,
  IconBadge,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  StatusChip,
  toast,
  type StatusChipVariant,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { db } from '@/lib/storage';
import { copyToClipboard } from '@/lib/utils';
import {
  getAvailableConferenceYears,
  getUnitConferenceDateStatus,
  getUnitConferencesGroupedByMonth,
  MonthConferenceGroup,
  UnitConferenceDetails,
} from '@/lib/services/unit-conferences';

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getConferenceCardStatusBadge(
  dateIso: string,
  todayIso: string
): { label: string; variant: StatusChipVariant; icon: string } {
  const status = getUnitConferenceDateStatus(dateIso, todayIso);
  if (status === 'today') {
    return { label: 'Hoje', variant: 'info', icon: 'today' };
  }
  if (status === 'past') {
    return { label: 'Realizada', variant: 'success', icon: 'check_circle' };
  }

  // Verifica se falta <= 14 dias
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [cy, cm, cd] = dateIso.split('-').map(Number);
  const diffDays = Math.round(
    (new Date(cy, cm - 1, cd).getTime() - new Date(ty, tm - 1, td).getTime()) /
      (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 14) {
    return { label: 'Em breve', variant: 'warning', icon: 'schedule' };
  }
  return { label: 'Agendada', variant: 'primary', icon: 'event_available' };
}

export default function ConferenciasUnidadesPage() {
  const { stake, units: stakeUnits } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const canEdit = useMemo(() => {
    void dbTick;
    return Boolean(
      user && canEditStakeModuleCard(user, 'conselho', 'conferencias_unidades', stakeId)
    );
  }, [user, stakeId, dbTick]);

  const [mounted, setMounted] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedConference, setSelectedConference] =
    useState<UnitConferenceDetails | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const availableYears = useMemo(() => {
    void dbTick;
    if (!mounted) return [new Date().getFullYear()];
    return getAvailableConferenceYears(stakeId);
  }, [mounted, stakeId, dbTick]);

  const monthGroups: MonthConferenceGroup[] = useMemo(() => {
    void dbTick;
    if (!mounted) return [];
    return getUnitConferencesGroupedByMonth(stakeId, selectedYear);
  }, [mounted, stakeId, selectedYear, dbTick]);

  const coverageSummary = useMemo(() => {
    void dbTick;
    if (!mounted) return { scheduledUnits: 0, totalUnits: 0 };
    const activeUnits = (
      stakeUnits && stakeUnits.length > 0 ? stakeUnits : db.getUnitsByStake(stakeId)
    ).filter((u) => u.active !== false);
    const scheduledUnitIds = new Set<string>();
    for (const g of monthGroups) {
      for (const c of g.conferences) {
        scheduledUnitIds.add(c.unit.id);
      }
    }
    return {
      scheduledUnits: scheduledUnitIds.size,
      totalUnits: activeUnits.length,
    };
  }, [mounted, stakeUnits, stakeId, monthGroups, dbTick]);

  const handleCopyLink = async (url: string) => {
    const success = await copyToClipboard(url);
    if (success) {
      toast.success('Link de transmissão copiado para a área de transferência!');
    } else {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const todayIso = getLocalTodayIso();

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto min-w-0">
      {/* 1. Navegação e Cabeçalho */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/30">
          <div className="min-w-0">
            <h1
              className="typography-headline text-on-surface"
              id="title-conferencias-unidades"
            >
              Conferências das Unidades
            </h1>
            <p className="typography-body-sm text-on-surface-variant mt-0.5">
              Consulte datas, horários, locais e contatos do bispado das conferências anuais.
            </p>
          </div>

          {canEdit && (
            <Link
              href="/estaca/sumo/conferencias-unidades/editar"
              className="shrink-0 w-full sm:w-auto no-underline"
            >
              <PrimaryButton
                type="button"
                id="btn-gerenciar-conferencias"
                iconLeft="edit_calendar"
                className="w-full sm:w-auto"
              >
                Gerenciar Conferências
              </PrimaryButton>
            </Link>
          )}
        </div>
      </div>

      {!mounted ? (
        <RouteLoadingView title="Carregando conferências das unidades..." variant="list" />
      ) : (
        <>

      {/* Aviso discreto no modo consulta */}
      {!canEdit && (
        <div
          role="status"
          className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border/70 text-xs font-medium"
        >
          <MaterialSymbol name="info" size={18} className="shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Visualização em modo consulta. Alterações no calendário de conferências das unidades são feitas pela Presidência ou Secretários.
          </span>
        </div>
      )}

      {/* 2. Filtro de Ano + Resumo de Cobertura */}
      <section
        aria-label="Filtro de Ano e Cobertura"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant pr-1 shrink-0">
            Ano:
          </span>
          {availableYears.map((year) => (
            <FilterChip
              key={year}
              label={String(year)}
              isSelected={year === selectedYear}
              onClick={() => setSelectedYear(year)}
              className="min-h-[44px]"
            />
          ))}
        </div>

        {coverageSummary.totalUnits > 0 && (
          <StatusChip
            size="md"
            variant={
              coverageSummary.scheduledUnits >= coverageSummary.totalUnits
                ? 'success'
                : 'neutral'
            }
            icon="domain"
            label={`${coverageSummary.scheduledUnits} de ${coverageSummary.totalUnits} unidades em ${selectedYear}`}
            className="self-start sm:self-auto"
          />
        )}
      </section>

      {/* 3. Lista de Meses com Conferências Agendadas */}
      <section aria-label="Meses com Conferências" className="space-y-4">
        {monthGroups.length === 0 ? (
          <EmptyState
            icon="event_busy"
            title={`Nenhuma conferência agendada em ${selectedYear}`}
            description={
              canEdit
                ? 'Ainda não existem conferências de alas ou ramos cadastradas para este ano. Utilize o botão abaixo para programar as datas.'
                : 'Ainda não existem conferências de alas ou ramos cadastradas para este ano.'
            }
            action={
              canEdit ? (
                <Link href="/estaca/sumo/conferencias-unidades/editar" className="no-underline">
                  <PrimaryButton type="button" iconLeft="add">
                    Agendar Primeira Conferência
                  </PrimaryButton>
                </Link>
              ) : undefined
            }
          />
        ) : (
          monthGroups.map((group) => (
            <Card
              key={`${group.year}-${group.month}`}
              className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface shadow-xs space-y-4"
            >
              {/* Cabeçalho do Mês */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/25 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconBadge icon="calendar_month" variant="management" size="sm" />
                  <h2 className="typography-title text-on-surface font-bold">
                    {group.monthName} de {group.year}
                  </h2>
                </div>

                <StatusChip
                  size="sm"
                  variant="neutral"
                  label={`${group.conferences.length} ${
                    group.conferences.length === 1 ? 'conferência' : 'conferências'
                  }`}
                />
              </div>

              {/* Grid de Unidades dentro do Mês */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.conferences.map((conf) => {
                  const isRamo = conf.unit.name.toLowerCase().includes('ramo');
                  const statusBadge = getConferenceCardStatusBadge(
                    conf.conference.date,
                    todayIso
                  );

                  return (
                    <button
                      key={conf.conference.id}
                      type="button"
                      onClick={() => setSelectedConference(conf)}
                      className="group p-4 rounded-2xl border border-outline-variant/40 hover:border-management/60 hover:bg-surface-container-low/50 transition-all cursor-pointer flex flex-col justify-between gap-3 bg-surface text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management shadow-2xs w-full"
                      id={`card-conf-${conf.conference.id}`}
                    >
                      <div className="space-y-2 w-full">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusChip
                              size="sm"
                              variant="info"
                              label={isRamo ? 'Ramo' : 'Ala'}
                            />
                            <StatusChip
                              size="sm"
                              variant={statusBadge.variant}
                              icon={statusBadge.icon}
                              label={statusBadge.label}
                            />
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-on-surface-variant font-semibold tabular-nums">
                            <MaterialSymbol
                              name="schedule"
                              size={16}
                              className="text-management"
                            />
                            <span>{conf.meetingTime}</span>
                          </span>
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-on-surface group-hover:text-management transition-colors">
                          {conf.unit.name}
                        </h3>

                        <p className="text-xs sm:text-sm text-on-surface-variant flex items-center gap-1.5">
                          <MaterialSymbol
                            name="event"
                            size={16}
                            className="shrink-0 text-on-surface-variant"
                          />
                          <span>{conf.fullDisplayDate}</span>
                        </p>

                        {conf.conference.notes && (
                          <p className="text-xs text-on-surface-variant line-clamp-2 bg-surface-container-low/60 px-2.5 py-1.5 rounded-lg border border-outline-variant/25">
                            {conf.conference.notes}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-management w-full">
                        <span>Ver detalhes e bispado</span>
                        <MaterialSymbol
                          name="chevron_right"
                          size={20}
                          className="group-hover:translate-x-0.5 transition-transform"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          ))
        )}
      </section>

      {/* 4. Bottom Sheet Adaptativo de Detalhes da Unidade */}
      <AppBottomSheet
        isOpen={Boolean(selectedConference)}
        onClose={() => setSelectedConference(null)}
        title={selectedConference?.unit.name || 'Detalhes da Conferência'}
        subtitle={
          selectedConference
            ? `${selectedConference.fullDisplayDate} · ${selectedConference.meetingTime}`
            : undefined
        }
        actions={
          selectedConference ? (
            <>
              <SecondaryButton
                type="button"
                onClick={() => setSelectedConference(null)}
                className="flex-1 sm:flex-initial"
              >
                Fechar
              </SecondaryButton>
              {canEdit && (
                <Link
                  href="/estaca/sumo/conferencias-unidades/editar"
                  className="flex-1 sm:flex-initial no-underline"
                >
                  <PrimaryButton type="button" iconLeft="edit" className="w-full">
                    Editar Conferências
                  </PrimaryButton>
                </Link>
              )}
            </>
          ) : undefined
        }
      >
        {selectedConference && (
          <div className="space-y-4 text-left">
            {/* Resumo Data e Horário */}
            <div className="bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/30 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="typography-caption font-bold text-management uppercase tracking-wider block">
                  Conferência da Unidade · {selectedYear}
                </span>
                <span className="text-sm sm:text-base font-bold text-on-surface block">
                  {selectedConference.fullDisplayDate}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="typography-caption text-on-surface-variant block">Horário</span>
                <span className="text-sm sm:text-base font-bold text-management tabular-nums">
                  {selectedConference.meetingTime}
                </span>
              </div>
            </div>

            {/* Observações / Detalhes da Programação (se houver) */}
            {selectedConference.conference.notes && (
              <div className="space-y-1.5">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                  <MaterialSymbol name="notes" size={16} className="text-management" />
                  Observações da Programação
                </span>
                <p className="text-sm text-on-surface bg-info-container/50 p-3 rounded-xl border border-info-border/70 leading-relaxed whitespace-pre-wrap">
                  {selectedConference.conference.notes}
                </p>
              </div>
            )}

            {/* Local da Reunião */}
            <div className="space-y-1.5">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={16} className="text-management" />
                Local da Reunião
              </span>
              <p className="text-sm text-on-surface bg-surface-container-low/50 p-3 rounded-xl border border-outline-variant/25 leading-relaxed">
                {selectedConference.locationText}
              </p>
              {selectedConference.mapUrl && (
                <a
                  href={selectedConference.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-bold bg-info-container text-on-info-container border border-info-border/70 hover:opacity-90 no-underline"
                >
                  <MaterialSymbol name="map" size={16} />
                  <span>Abrir no Google Maps</span>
                </a>
              )}
            </div>

            {/* Link de Transmissão (se houver) */}
            <div className="space-y-1.5">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="videocam" size={16} className="text-management" />
                Transmissão Online
              </span>
              {selectedConference.onlineUrl ? (
                <div className="p-3 bg-surface-container-low/50 rounded-xl border border-outline-variant/25 space-y-2.5">
                  <p className="text-xs text-on-surface-variant font-mono break-all line-clamp-2">
                    {selectedConference.onlineUrl}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={selectedConference.onlineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold bg-management-container text-on-management-container border border-management/25 hover:opacity-90 no-underline flex-1 sm:flex-initial"
                    >
                      <MaterialSymbol name="open_in_new" size={16} />
                      <span>Acessar Transmissão</span>
                    </a>
                    <SecondaryButton
                      type="button"
                      onClick={() => handleCopyLink(selectedConference.onlineUrl!)}
                      iconLeft="content_copy"
                      className="px-3.5 text-xs flex-1 sm:flex-initial"
                    >
                      Copiar link
                    </SecondaryButton>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant italic p-3 bg-surface-container-low rounded-xl border border-outline-variant/20">
                  Nenhum link de transmissão online cadastrado para esta unidade.
                </p>
              )}
            </div>

            {/* Líderes do Bispado / Presidência com ContactActionButton */}
            <div className="space-y-2.5 pt-1">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="diversity_3" size={16} className="text-management" />
                Liderança da Unidade (Bispado / Presidência)
              </span>

              {selectedConference.bishopricLeaders.length === 0 ? (
                <p className="text-xs text-on-surface-variant italic p-3 bg-surface-container-low rounded-xl border border-outline-variant/20">
                  Nenhum líder registrado no perfil desta unidade.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedConference.bishopricLeaders.map((leader, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-outline-variant/30 bg-surface flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-management block">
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
                          <span className="text-xs text-on-surface-variant italic">
                            Telefone não informado
                          </span>
                        )}
                      </div>

                      {leader.phone ? (
                        <ContactActionButton
                          phone={leader.phone}
                          label="WhatsApp"
                          className="min-h-[44px]"
                        />
                      ) : (
                        <StatusChip size="sm" variant="neutral" label="Sem telefone" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AppBottomSheet>
        </>
      )}
    </div>
  );
}

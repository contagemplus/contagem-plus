'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  PrimaryButton,
  MaterialSymbol,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { db } from '@/lib/storage';
import {
  MONTH_NAMES_PT,
  MonthSpeakingSchedule,
  getSpeakingSchedulesForFilter,
  formatFourthSundayDatePtBR,
} from '@/lib/services/stake-schedules';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';

type FilterMode = 'next_2_months' | 'all_year' | 'by_month';

export default function StakeSpeakingSchedulesPage() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;

  const currentDeviceDate = useMemo(() => new Date(), []);
  const currentYear = currentDeviceDate.getFullYear();
  const currentMonth = currentDeviceDate.getMonth() + 1; // 1-12

  const [filterMode, setFilterMode] = useState<FilterMode>('next_2_months');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [schedules, setSchedules] = useState<MonthSpeakingSchedule[]>([]);

  const loadSchedules = useCallback(() => {
    const list = getSpeakingSchedulesForFilter(stakeId, filterMode, {
      year: selectedYear,
      month: selectedMonth,
    });
    setSchedules(list);
  }, [stakeId, filterMode, selectedYear, selectedMonth]);

  useEffect(() => {
    loadSchedules();

    const unsubscribe = db.subscribe(() => {
      loadSchedules();
    });
    return () => unsubscribe();
  }, [loadSchedules]);

  // Anos disponíveis para navegação
  const availableYears = useMemo(() => {
    return [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];
  }, [currentYear]);

  // Próximo mês com cálculo de transição de ano
  const nextMonthInfo = useMemo(() => {
    let nextM = currentMonth + 1;
    let nextY = currentYear;
    if (nextM > 12) {
      nextM = 1;
      nextY = currentYear + 1;
    }
    return {
      month: nextM,
      year: nextY,
      monthName: MONTH_NAMES_PT[nextM - 1],
    };
  }, [currentMonth, currentYear]);

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto px-1 sm:px-0 pb-16">
      {/* 1. TOPO: Retorno */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo" />
      </div>

      {/* 2. CABEÇALHO */}
      <header className="space-y-2.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          Oradores de 4° Domingo
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          Revezamento mensal dos líderes da Estaca para discursar nas unidades no quarto domingo de cada mês.
        </p>

        {/* Botão Editar Escala ABAIXO do subtítulo */}
        <div className="pt-1">
          <Link href="/estaca/sumo/escalas/editar" className="no-underline inline-block">
            <PrimaryButton iconLeft="edit" className="min-h-[44px] px-4 sm:px-5 text-xs sm:text-sm font-bold shadow-sm">
              <span>Editar escala</span>
            </PrimaryButton>
          </Link>
        </div>
      </header>

      {/* 3. BARRA DE FILTROS (100% responsiva para telas a partir de 360px) */}
      <Card className="p-3.5 sm:p-5 border border-outline-variant/30 space-y-3.5 rounded-2xl bg-surface-container-lowest">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Filtro de visualização
            </span>
            <p className="text-xs text-on-surface-variant/90 font-medium">
              {filterMode === 'next_2_months' && (
                <>
                  Exibindo os 2 próximos meses:{' '}
                  <strong className="text-management font-bold">
                    {MONTH_NAMES_PT[currentMonth - 1]} ({currentYear})
                  </strong>{' '}
                  e{' '}
                  <strong className="text-management font-bold">
                    {nextMonthInfo.monthName} ({nextMonthInfo.year})
                  </strong>
                </>
              )}
              {filterMode === 'all_year' && (
                <>
                  Exibindo todos os 12 meses do ano de{' '}
                  <strong className="text-management font-bold">{selectedYear}</strong>
                </>
              )}
              {filterMode === 'by_month' && (
                <>
                  Exibindo apenas{' '}
                  <strong className="text-management font-bold">
                    {MONTH_NAMES_PT[selectedMonth - 1]} de {selectedYear}
                  </strong>
                </>
              )}
            </p>
          </div>

          {/* Botões seletores de Modo com touch-target >= 44px */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-surface-container-low rounded-xl border border-outline-variant/20 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setFilterMode('next_2_months')}
              className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs font-bold transition-all text-center flex items-center justify-center select-none ${
                filterMode === 'next_2_months'
                  ? 'bg-management text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
              }`}
            >
              Próximos 2 meses
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('all_year')}
              className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs font-bold transition-all text-center flex items-center justify-center select-none ${
                filterMode === 'all_year'
                  ? 'bg-management text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
              }`}
            >
              Ano todo
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('by_month')}
              className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs font-bold transition-all text-center flex items-center justify-center select-none ${
                filterMode === 'by_month'
                  ? 'bg-management text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
              }`}
            >
              Por mês
            </button>
          </div>
        </div>

        {/* Controles contextuais de Ano e Mês (anti auto-zoom no iOS: text-sm) */}
        {filterMode !== 'next_2_months' && (
          <div className="pt-3 border-t border-outline-variant/20 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label htmlFor="filter-year" className="text-xs font-bold text-on-surface-variant shrink-0">
                Ano:
              </label>
              <select
                id="filter-year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="flex-1 sm:flex-initial min-h-[44px] px-3.5 py-2 text-sm font-bold bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-on-surface focus:outline-none focus:ring-2 focus:ring-management/30"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            {filterMode === 'by_month' && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <label htmlFor="filter-month" className="text-xs font-bold text-on-surface-variant shrink-0">
                  Mês:
                </label>
                <select
                  id="filter-month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="flex-1 sm:flex-initial min-h-[44px] px-3.5 py-2 text-sm font-bold bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-on-surface focus:outline-none focus:ring-2 focus:ring-management/30"
                >
                  {MONTH_NAMES_PT.map((mName, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 4. LISTA DE MESES */}
      <div className="space-y-5 sm:space-y-6">
        {schedules.map((schedule) => {
          const isGeneralConference = schedule.specialType === 'general_conference';
          const isStakeConference = schedule.specialType === 'stake_conference';
          const isSpecialMonth = isGeneralConference || isStakeConference;

          return (
            <Card
              key={`${schedule.year}_${schedule.month}`}
              className="p-4 sm:p-6 border border-outline-variant/25 shadow-sm space-y-4 sm:space-y-5 rounded-2xl bg-surface-container-lowest"
            >
              {/* Cabeçalho do Card do Mês */}
              <div className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-outline-variant/20">
                <h2 className="text-xl sm:text-2xl font-black text-on-surface capitalize tracking-tight">
                  {formatFourthSundayDatePtBR(schedule.date, false)}
                </h2>
              </div>

              {/* Se o mês for Conferência Geral ou Conferência da Estaca */}
              {isSpecialMonth ? (
                <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                      isGeneralConference
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                        : 'bg-purple-100 text-purple-900 dark:bg-purple-950/70 dark:text-purple-300'
                    }`}
                  >
                    <MaterialSymbol
                      name={isGeneralConference ? 'public' : 'diversity_3'}
                      size={24}
                    />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-on-surface">
                      {isGeneralConference ? 'Mês de Conferência Geral' : 'Mês de Conferência da Estaca'}
                    </h3>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                      {isGeneralConference
                        ? 'Neste mês não há oradores de 4º domingo em nenhuma ala devido à transmissão da Conferência Geral da Igreja.'
                        : 'Neste mês não há oradores de 4º domingo em nenhuma ala devido às sessões da Conferência da Estaca.'}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Seção do Tema do Discurso */}
                  <div className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/25 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                        <MaterialSymbol name="menu_book" size={16} className="text-management" />
                        {schedule.topics && schedule.topics.length > 1
                          ? 'Temas dos Discursos'
                          : 'Tema do Discurso'}
                      </span>
                    </div>

                    {(!schedule.topics || schedule.topics.length === 0) ? (
                      <p className="text-xs sm:text-sm text-on-surface-variant italic">
                        Tema: <span className="font-normal">(tema não escolhido)</span>
                      </p>
                    ) : (
                      <div className="space-y-2 pt-0.5">
                        {schedule.topics.map((t, idx) => (
                          <div
                            key={t.id || idx}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xs"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <span className="text-[11px] font-semibold text-on-surface-variant block">
                                {schedule.topics.length > 1 ? `Tema ${idx + 1}:` : 'Tema oficial:'}
                              </span>
                              <p className="text-sm font-bold text-on-surface break-words">
                                {t.title || '(tema não escolhido)'}
                              </p>
                              {t.notes && (
                                <p className="text-xs text-on-surface-variant mt-0.5">{t.notes}</p>
                              )}
                            </div>

                            {/* Botão com Link do Discurso com touch target >= 44px */}
                            {t.link && t.link.trim() ? (
                              <a
                                href={t.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-management bg-management/10 hover:bg-management/20 active:scale-[0.98] transition-all border border-management/20 no-underline shrink-0 w-full sm:w-auto"
                              >
                                <MaterialSymbol name="open_in_new" size={16} />
                                <span>Acessar discurso</span>
                              </a>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Visualização Adaptativa: Cards no Mobile (<640px) e Tabela no Desktop (>=640px) */}
                  <div className="space-y-2">
                    {/* Visualização Mobile: Cards individuais em lista com alta legibilidade */}
                    <div className="block sm:hidden space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant pl-1 block">
                        Designação por Unidade
                      </span>
                      <div className="space-y-2">
                        {schedule.assignments.map((assign) => (
                          <div
                            key={assign.unitId}
                            className="p-3.5 rounded-xl bg-surface-container-low/50 border border-outline-variant/20 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-on-surface flex items-center gap-1.5">
                                <MaterialSymbol name="church" size={16} className="text-primary/70 shrink-0" />
                                {assign.unitName}
                              </span>
                            </div>

                            <div className="pt-1">
                              {assign.isWardConference ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                  <MaterialSymbol name="event_busy" size={14} />
                                  Conferência da Ala (Sem orador da Estaca)
                                </span>
                              ) : assign.speakerName && assign.speakerName.trim() ? (
                                <div className="space-y-0.5">
                                  <span className="font-bold text-sm text-on-surface flex items-center gap-1.5">
                                    <MaterialSymbol
                                      name="person"
                                      size={16}
                                      className="text-management shrink-0"
                                    />
                                    {assign.speakerName}
                                  </span>
                                  {assign.speakerRole && (
                                    <span className="text-xs text-on-surface-variant block pl-5">
                                      {assign.speakerRole}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="italic text-xs text-on-surface-variant font-normal pl-1 block">
                                  (a definir)
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Visualização Desktop (>=640px): Tabela estruturada clássica */}
                    <div className="hidden sm:block overflow-x-auto rounded-xl border border-outline-variant/25">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="bg-surface-container-low border-b border-outline-variant/25 text-on-surface-variant font-bold">
                            <th className="py-3 px-4 w-1/2">Unidade</th>
                            <th className="py-3 px-4 w-1/2">Orador</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/15">
                          {schedule.assignments.map((assign) => (
                            <tr
                              key={assign.unitId}
                              className="hover:bg-surface-container-low/40 transition-colors"
                            >
                              <td className="py-3 px-4 font-semibold text-on-surface">
                                {assign.unitName}
                              </td>
                              <td className="py-3 px-4">
                                {assign.isWardConference ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                    <MaterialSymbol name="event_busy" size={14} />
                                    Conferência da Ala (Sem orador da Estaca)
                                  </span>
                                ) : assign.speakerName && assign.speakerName.trim() ? (
                                  <div className="space-y-0.5">
                                    <span className="font-bold text-on-surface flex items-center gap-1.5">
                                      <MaterialSymbol
                                        name="person"
                                        size={16}
                                        className="text-management shrink-0"
                                      />
                                      {assign.speakerName}
                                    </span>
                                    {assign.speakerRole && (
                                      <span className="text-xs text-on-surface-variant block pl-5">
                                        {assign.speakerRole}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="italic text-on-surface-variant font-normal">
                                    (a definir)
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

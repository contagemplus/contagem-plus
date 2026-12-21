'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  Input,
  MaterialSymbol,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  MONTH_NAMES_PT,
  MonthSpeakingSchedule,
  StakeLeadershipSpeakerOption,
  UnitSpeakingAssignmentItem,
  getMonthSpeakingSchedule,
  saveMonthSpeakingSchedule,
  getStakeLeadershipSpeakers,
  getDefaultMonthSpecialType,
  getDefaultSpecialTypeDescription,
  formatFourthSundayDatePtBR,
} from '@/lib/services/stake-schedules';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import { StakeScheduleTopic } from '@/lib/types';
import { StakeSpeakerSearchInput } from '@/components/stake/council/stake-speaker-search-input';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';

export default function EditStakeSpeakingSchedulePage() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;

  const currentDeviceDate = useMemo(() => new Date(), []);
  const currentYear = currentDeviceDate.getFullYear();
  const currentMonth = currentDeviceDate.getMonth() + 1; // 1-12

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [schedule, setSchedule] = useState<MonthSpeakingSchedule | null>(null);
  const [availableSpeakers, setAvailableSpeakers] = useState<StakeLeadershipSpeakerOption[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Carrega os oradores disponíveis da página Liderança da Estaca
  const loadSpeakers = useCallback(() => {
    const list = getStakeLeadershipSpeakers(stakeId);
    setAvailableSpeakers(list);
  }, [stakeId]);

  // Carrega a programação do mês selecionado
  const loadMonthData = useCallback(() => {
    const data = getMonthSpeakingSchedule(stakeId, selectedYear, selectedMonth);
    setSchedule(JSON.parse(JSON.stringify(data)));
  }, [stakeId, selectedYear, selectedMonth]);

  useEffect(() => {
    loadSpeakers();
    loadMonthData();
  }, [loadSpeakers, loadMonthData]);

  // Anos disponíveis
  const availableYears = useMemo(() => {
    return [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];
  }, [currentYear]);

  // Atualiza um campo raiz do schedule
  const updateScheduleField = <K extends keyof MonthSpeakingSchedule>(
    field: K,
    value: MonthSpeakingSchedule[K]
  ) => {
    if (!schedule) return;
    setSchedule({ ...schedule, [field]: value });
  };

  // Altera a particularidade do mês
  const handleSpecialTypeChange = (type: MonthSpeakingSchedule['specialType']) => {
    if (!schedule) return;
    const desc = getDefaultSpecialTypeDescription(type);
    setSchedule({
      ...schedule,
      specialType: type,
      specialDescription: desc,
    });
  };

  // Manipulação de Temas
  const handleAddTopic = () => {
    if (!schedule) return;
    const newTopic: StakeScheduleTopic = {
      id: `topic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      link: '',
    };
    setSchedule({
      ...schedule,
      topics: [...(schedule.topics || []), newTopic],
    });
  };

  const handleUpdateTopic = (
    index: number,
    field: 'title' | 'link' | 'notes',
    value: string
  ) => {
    if (!schedule || !schedule.topics) return;
    const updated = [...schedule.topics];
    updated[index] = { ...updated[index], [field]: value };
    setSchedule({ ...schedule, topics: updated });
  };

  const handleRemoveTopic = (index: number) => {
    if (!schedule || !schedule.topics) return;
    const updated = schedule.topics.filter((_, idx) => idx !== index);
    setSchedule({ ...schedule, topics: updated });
  };

  // Manipulação de Designação de Unidade
  const handleUpdateAssignment = (
    unitId: string,
    patch: Partial<UnitSpeakingAssignmentItem>
  ) => {
    if (!schedule) return;
    const updated = schedule.assignments.map((item) => {
      if (item.unitId === unitId) {
        return { ...item, ...patch };
      }
      return item;
    });
    setSchedule({ ...schedule, assignments: updated });
  };

  // Salvar no banco e storage
  const handleSave = () => {
    if (!schedule) return;
    setIsSaving(true);
    try {
      saveMonthSpeakingSchedule(stakeId, schedule);
      toast.success(
        `Programação de ${schedule.monthName} de ${schedule.year} salva com sucesso!`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar programação.');
    } finally {
      setIsSaving(false);
    }
  };

  // Restaurar padrões canônicos para este mês
  const handleResetDefaults = () => {
    const defaultType = getDefaultMonthSpecialType(selectedMonth);
    const desc = getDefaultSpecialTypeDescription(defaultType);
    if (!schedule) return;

    setSchedule({
      ...schedule,
      specialType: defaultType,
      specialDescription: desc,
      topics: [],
      assignments: schedule.assignments.map((a) => ({
        ...a,
        speakerName: '',
        isWardConference: false,
      })),
    });
    toast.success('Padrões do guia restaurados para este mês.');
  };

  if (!schedule) {
    return (
      <CouncilEditGuard cardId="escalas" backHref="/estaca/sumo/escalas">
        {null}
      </CouncilEditGuard>
    );
  }

  return (
    <CouncilEditGuard cardId="escalas" backHref="/estaca/sumo/escalas">
      <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto px-1 sm:px-0 pb-16">
      {/* 1. TOPO: Retorno e Ações Principais (Mobile First) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <BackButton href="/estaca/sumo/escalas" />

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <SecondaryButton
            iconLeft="restore"
            onClick={handleResetDefaults}
            className="min-h-[44px] justify-center text-xs sm:text-sm font-semibold"
            title="Restaurar predefinições deste mês"
          >
            <span className="hidden sm:inline">Restaurar padrões</span>
            <span className="sm:hidden">Restaurar</span>
          </SecondaryButton>

          <PrimaryButton
            iconLeft="save"
            onClick={handleSave}
            disabled={isSaving}
            className="min-h-[44px] justify-center text-xs sm:text-sm font-bold shadow-sm"
          >
            {isSaving ? 'Salvando...' : 'Salvar'}
          </PrimaryButton>
        </div>
      </div>

      {/* 2. CABEÇALHO */}
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          Editar Oradores de 4° Domingo
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          Configure a escala de discursos, temas oficiais, links e particularidades para cada mês do ano.
        </p>
      </header>

      {/* 3. SELETOR DE MÊS E ANO */}
      <Card className="p-3.5 sm:p-5 border border-outline-variant/30 space-y-3.5 rounded-2xl bg-surface-container-lowest">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-xs font-bold uppercase tracking-wider text-management">
              Navegação Mensal
            </span>
            <p className="text-xs text-on-surface-variant">
              Toque no mês desejado para editar seus temas e oradores.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <label htmlFor="edit-year" className="text-xs font-bold text-on-surface-variant">
              Ano selecionado:
            </label>
            <select
              id="edit-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="min-h-[44px] px-3.5 py-2 text-sm font-bold bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-on-surface focus:outline-none focus:ring-2 focus:ring-management/30"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Grade de Meses (Pills adaptados para toque ágil em smartphones) */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 pt-1">
          {MONTH_NAMES_PT.map((mName, idx) => {
            const mNumber = idx + 1;
            const isSelected = selectedMonth === mNumber;
            const isGC = mNumber === 4 || mNumber === 10;
            const isSC = mNumber === 5 || mNumber === 11;

            return (
              <button
                key={mNumber}
                type="button"
                onClick={() => setSelectedMonth(mNumber)}
                className={`min-h-[52px] flex flex-col items-center justify-center p-2 rounded-xl border text-xs font-bold transition-all text-center select-none active:scale-[0.98] ${
                  isSelected
                    ? 'bg-management text-white border-management shadow-sm ring-2 ring-management/40'
                    : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface border-outline-variant/25'
                }`}
              >
                <span className="leading-tight">{mName}</span>
                {isGC && (
                  <span
                    className={`text-[10px] mt-0.5 font-medium ${
                      isSelected ? 'text-white/90' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    Conf. Geral
                  </span>
                )}
                {isSC && (
                  <span
                    className={`text-[10px] mt-0.5 font-medium ${
                      isSelected ? 'text-white/90' : 'text-purple-600 dark:text-purple-400'
                    }`}
                  >
                    Conf. Estaca
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* 4. FORMULÁRIO DO MÊS SELECIONADO */}
      <div className="space-y-5 sm:space-y-6">
        {/* Card 1: Data e Particularidade do Mês */}
        <Card className="p-4 sm:p-6 border border-outline-variant/30 space-y-4 rounded-2xl bg-surface-container-lowest">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/20">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                {schedule.monthName} de {schedule.year}
              </h2>
              <p className="text-xs text-on-surface-variant">
                4º Domingo calculado:{' '}
                <strong className="text-on-surface font-bold">
                  {formatFourthSundayDatePtBR(schedule.date, true)}
                </strong>
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label htmlFor="schedule-date" className="text-xs font-bold text-on-surface-variant shrink-0">
                Data do 4º Domingo:
              </label>
              <input
                id="schedule-date"
                type="date"
                value={schedule.date}
                onChange={(e) => updateScheduleField('date', e.target.value)}
                className="flex-1 sm:flex-initial min-h-[44px] px-3 py-2 text-sm font-semibold bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-on-surface"
              />
            </div>
          </div>

          {/* Particularidade do Mês (Grade de cards selecionáveis com touch >= 44px) */}
          <div className="space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant block">
              Particularidade do Mês
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => handleSpecialTypeChange('none')}
                className={`min-h-[58px] p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all select-none active:scale-[0.99] ${
                  schedule.specialType === 'none'
                    ? 'bg-management/10 border-management text-on-surface ring-2 ring-management/40'
                    : 'bg-surface-container-lowest border-outline-variant/30 text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <MaterialSymbol
                  name="check_circle"
                  size={20}
                  className={`shrink-0 mt-0.5 ${schedule.specialType === 'none' ? 'text-management' : 'text-on-surface-variant'}`}
                />
                <div className="space-y-0.5">
                  <strong className="text-xs font-bold block">Normal</strong>
                  <span className="text-[11px] text-on-surface-variant block leading-tight">
                    Discursos normais de 4º domingo em todas as unidades.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSpecialTypeChange('general_conference')}
                className={`min-h-[58px] p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all select-none active:scale-[0.99] ${
                  schedule.specialType === 'general_conference'
                    ? 'bg-amber-500/10 border-amber-500 text-on-surface ring-2 ring-amber-500/40'
                    : 'bg-surface-container-lowest border-outline-variant/30 text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <MaterialSymbol
                  name="public"
                  size={20}
                  className={`shrink-0 mt-0.5 ${
                    schedule.specialType === 'general_conference'
                      ? 'text-amber-600'
                      : 'text-on-surface-variant'
                  }`}
                />
                <div className="space-y-0.5">
                  <strong className="text-xs font-bold block">Conferência Geral</strong>
                  <span className="text-[11px] text-on-surface-variant block leading-tight">
                    Sem discursos em nenhuma ala (Padrão meses 4 e 10).
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSpecialTypeChange('stake_conference')}
                className={`min-h-[58px] p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all select-none active:scale-[0.99] ${
                  schedule.specialType === 'stake_conference'
                    ? 'bg-purple-500/10 border-purple-500 text-on-surface ring-2 ring-purple-500/40'
                    : 'bg-surface-container-lowest border-outline-variant/30 text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <MaterialSymbol
                  name="diversity_3"
                  size={20}
                  className={`shrink-0 mt-0.5 ${
                    schedule.specialType === 'stake_conference'
                      ? 'text-purple-600'
                      : 'text-on-surface-variant'
                  }`}
                />
                <div className="space-y-0.5">
                  <strong className="text-xs font-bold block">Conferência da Estaca</strong>
                  <span className="text-[11px] text-on-surface-variant block leading-tight">
                    Sem discursos em nenhuma ala (Padrão meses 5 e 11).
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSpecialTypeChange('custom')}
                className={`min-h-[58px] p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all select-none active:scale-[0.99] ${
                  schedule.specialType === 'custom'
                    ? 'bg-blue-500/10 border-blue-500 text-on-surface ring-2 ring-blue-500/40'
                    : 'bg-surface-container-lowest border-outline-variant/30 text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <MaterialSymbol
                  name="event_note"
                  size={20}
                  className={`shrink-0 mt-0.5 ${
                    schedule.specialType === 'custom' ? 'text-blue-600' : 'text-on-surface-variant'
                  }`}
                />
                <div className="space-y-0.5">
                  <strong className="text-xs font-bold block">Personalizado</strong>
                  <span className="text-[11px] text-on-surface-variant block leading-tight">
                    Outro evento especial da liderança da Estaca.
                  </span>
                </div>
              </button>
            </div>

            {/* Aviso informativo se o mês não tiver discursos */}
            {(schedule.specialType === 'general_conference' ||
              schedule.specialType === 'stake_conference') && (
              <div className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 flex items-center gap-3 text-xs sm:text-sm text-on-surface-variant">
                <MaterialSymbol name="info" size={22} className="text-management shrink-0" />
                <span>
                  Neste mês está configurado{' '}
                  <strong className="text-on-surface font-bold">
                    {schedule.specialType === 'general_conference'
                      ? 'Conferência Geral'
                      : 'Conferência da Estaca'}
                  </strong>
                  . Na visualização dos membros, será informado que não haverá oradores de 4º
                  domingo nas unidades.
                </span>
              </div>
            )}
          </div>
        </Card>

        {/* Card 2: Temas dos Discursos do Mês (se não for conferência geral ou estaca) */}
        {schedule.specialType !== 'general_conference' &&
          schedule.specialType !== 'stake_conference' && (
            <Card className="p-4 sm:p-6 border border-outline-variant/30 space-y-4 rounded-2xl bg-surface-container-lowest">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                    <MaterialSymbol name="menu_book" size={18} className="text-management" />
                    Temas dos Discursos do Mês
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Adicione um ou mais temas que os líderes abordarão. Se não houver tema definido,
                    será exibido <em>(tema não escolhido)</em>. Se não houver link, o botão não será exibido.
                  </p>
                </div>

                <SecondaryButton
                  iconLeft="add"
                  onClick={handleAddTopic}
                  className="min-h-[44px] text-xs font-bold self-start sm:self-auto w-full sm:w-auto justify-center"
                >
                  Adicionar tema
                </SecondaryButton>
              </div>

              {(!schedule.topics || schedule.topics.length === 0) ? (
                <div className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/20 text-center space-y-2.5">
                  <p className="text-xs sm:text-sm text-on-surface-variant italic">
                    Nenhum tema configurado para este mês. Será exibido &quot;(tema não escolhido)&quot;.
                  </p>
                  <SecondaryButton iconLeft="add" onClick={handleAddTopic} className="min-h-[44px] text-xs font-semibold mx-auto">
                    Adicionar primeiro tema
                  </SecondaryButton>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {schedule.topics.map((t, idx) => (
                    <div
                      key={t.id || idx}
                      className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/25 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-management">
                          Tema {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTopic(idx)}
                          className="min-h-[44px] px-3 py-1.5 text-xs text-error hover:bg-error/10 active:scale-95 rounded-lg transition-all inline-flex items-center gap-1 font-semibold"
                        >
                          <MaterialSymbol name="delete" size={16} />
                          <span>Remover</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Título / Nome do Tema"
                          value={t.title || ''}
                          onChange={(e: any) =>
                            handleUpdateTopic(idx, 'title', e.target.value)
                          }
                          placeholder="Ex: Vinde a Cristo, Fortalecer a Família..."
                          className="text-sm"
                        />
                        <Input
                          label="Link para o discurso (opcional)"
                          value={t.link || ''}
                          onChange={(e: any) =>
                            handleUpdateTopic(idx, 'link', e.target.value)
                          }
                          placeholder="https://www.churchofjesuschrist.org/..."
                          className="text-sm"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

        {/* Card 3: Designação de Oradores por Unidade */}
        {schedule.specialType !== 'general_conference' &&
          schedule.specialType !== 'stake_conference' && (
            <Card className="p-4 sm:p-6 border border-outline-variant/30 space-y-4 rounded-2xl bg-surface-container-lowest">
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                  <MaterialSymbol name="groups" size={18} className="text-management" />
                  Oradores por Unidade
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Defina o líder da Estaca responsável por cada unidade. Caso a unidade tenha{' '}
                  <strong>Conferência da Ala</strong> neste mês, marque a opção correspondente — a
                  conferência da unidade é individual e não afeta as demais alas.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                {schedule.assignments.map((assign) => (
                  <div
                    key={assign.unitId}
                    className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low/50 border border-outline-variant/25 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    {/* Identificação da Unidade e Checkbox Conferência da Ala (Touch target >= 44px) */}
                    <div className="space-y-1.5 md:min-w-[220px]">
                      <h4 className="text-sm sm:text-base font-bold text-on-surface flex items-center gap-1.5">
                        <MaterialSymbol name="church" size={16} className="text-primary/70 shrink-0" />
                        {assign.unitName}
                      </h4>

                      <label className="min-h-[44px] inline-flex items-center gap-2.5 px-2 py-1 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer select-none -ml-2">
                        <input
                          type="checkbox"
                          checked={assign.isWardConference}
                          onChange={(e) =>
                            handleUpdateAssignment(assign.unitId, {
                              isWardConference: e.target.checked,
                            })
                          }
                          className="w-4 h-4 rounded border-outline-variant text-management focus:ring-management/30"
                        />
                        <span className="text-xs font-semibold text-on-surface-variant">
                          Conferência da Ala neste mês
                        </span>
                      </label>
                    </div>

                    {/* Seleção de Orador (anti-zoom text-sm, min-h-[48px]) */}
                    <div className="flex-1 md:max-w-md w-full">
                      {assign.isWardConference ? (
                        <div className="min-h-[44px] p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
                          <MaterialSymbol name="event_busy" size={16} className="shrink-0" />
                          <span>Conferência da Ala — Sem orador da Estaca</span>
                        </div>
                      ) : (
                        <StakeSpeakerSearchInput
                          id={`speaker-${assign.unitId}`}
                          label="Orador designado:"
                          value={assign.speakerName || ''}
                          speakerRole={assign.speakerRole}
                          availableSpeakers={availableSpeakers}
                          onChange={(name, leaderId, role) => {
                            handleUpdateAssignment(assign.unitId, {
                              speakerName: name,
                              speakerLeaderId: leaderId,
                              speakerRole: role,
                            });
                          }}
                          placeholder="Pesquisar líder ou digitar nome..."
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

        {/* 5. RODAPÉ COM AÇÕES DE SALVAMENTO */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-outline-variant/20">
          <Link href="/estaca/sumo/escalas" className="no-underline w-full sm:w-auto">
            <SecondaryButton className="w-full justify-center min-h-[48px] text-xs sm:text-sm font-semibold">
              Ver escala de oradores
            </SecondaryButton>
          </Link>

          <PrimaryButton
            iconLeft="save"
            onClick={handleSave}
            disabled={isSaving}
            className="w-full sm:w-auto justify-center min-h-[48px] text-xs sm:text-sm font-bold shadow-sm"
          >
            {isSaving ? 'Salvando...' : 'Salvar programação deste mês'}
          </PrimaryButton>
        </div>
      </div>
      </div>
    </CouncilEditGuard>
  );
}

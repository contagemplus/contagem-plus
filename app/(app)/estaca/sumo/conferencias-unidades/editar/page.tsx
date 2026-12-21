'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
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
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { db } from '@/lib/storage';
import { UnitConference } from '@/lib/types';
import {
  deleteUnitConference,
  getAvailableConferenceYears,
  getUnitProfileSummaryForConference,
  isSundayIsoDate,
  saveUnitConference,
  UnitProfileSummary,
} from '@/lib/services/unit-conferences';

function formatBrDate(dateIso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    const [y, m, d] = dateIso.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateIso;
}

export default function GerenciarConferenciasUnidadesPage() {
  const { stake, units } = useStakeScope();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [listYearFilter, setListYearFilter] = useState<number>(new Date().getFullYear());

  // Campos do formulário
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [time, setTime] = useState<string>('');
  const [customLocation, setCustomLocation] = useState<string>('');
  const [customOnlineUrl, setCustomOnlineUrl] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  // Exclusão
  const [conferenceToDelete, setConferenceToDelete] = useState<UnitConference | null>(null);

  // Acessibilidade IDs
  const unitSelectId = useId();
  const dateInputId = useId();
  const timeInputId = useId();
  const locationInputId = useId();
  const onlineUrlInputId = useId();
  const notesInputId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  const conferencias = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted) return [];
    const list = db.getUnitConferences(stakeId).slice();
    list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return list;
  }, [mounted, stakeId, refreshKey, dbTick]);

  const availableYears = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted) return [new Date().getFullYear()];
    return getAvailableConferenceYears(stakeId);
  }, [mounted, stakeId, refreshKey, dbTick]);

  // Lista de unidades ativas da Estaca ordenadas alfabeticamente
  const activeUnits = useMemo(() => {
    void dbTick;
    const raw = units && units.length > 0 ? units : db.getUnitsByStake(stakeId);
    return raw
      .filter((u) => u.active !== false)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [units, stakeId, dbTick]);

  const unitSummary: UnitProfileSummary | null = useMemo(() => {
    void dbTick;
    if (!selectedUnitId) return null;
    return getUnitProfileSummaryForConference(selectedUnitId);
  }, [selectedUnitId, dbTick]);

  const isDateNonSunday = Boolean(date && !isSundayIsoDate(date));

  const duplicateUnitInSameYear = useMemo(() => {
    if (!selectedUnitId || !date || !/^\d{4}/.test(date)) return null;
    const yearPrefix = date.slice(0, 4);
    return (
      conferencias.find(
        (c) =>
          c.unitId === selectedUnitId &&
          c.id !== editingId &&
          (c.date || '').startsWith(yearPrefix)
      ) || null
    );
  }, [conferencias, selectedUnitId, date, editingId]);

  const filteredConferencias = useMemo(() => {
    return conferencias.filter((c) => (c.date || '').startsWith(`${listYearFilter}-`));
  }, [conferencias, listYearFilter]);

  const unscheduledUnitsForYear = useMemo(() => {
    const scheduledIds = new Set(filteredConferencias.map((c) => c.unitId));
    return activeUnits.filter((u) => !scheduledIds.has(u.id));
  }, [activeUnits, filteredConferencias]);

  // Ao selecionar a unidade fora do modo de edição, preenche sugestão do perfil sem vazar dados da unidade anterior
  const handleUnitChange = useCallback(
    (newUnitId: string) => {
      setSelectedUnitId(newUnitId);
      if (!newUnitId) {
        if (!editingId) {
          setTime('');
          setCustomOnlineUrl('');
        }
        return;
      }

      if (!editingId) {
        const summary = getUnitProfileSummaryForConference(newUnitId);
        setTime(summary.meetingTime || '');
        setCustomOnlineUrl(summary.onlineUrl || '');
      }
    },
    [editingId]
  );

  const handleEdit = (conf: UnitConference) => {
    setEditingId(conf.id);
    setSelectedUnitId(conf.unitId);
    setDate(conf.date);
    setTime(conf.time || '');
    setCustomLocation(conf.customLocation || '');
    setCustomOnlineUrl(conf.customOnlineUrl || '');
    setNotes(conf.notes || '');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setSelectedUnitId('');
    setDate('');
    setTime('');
    setCustomLocation('');
    setCustomOnlineUrl('');
    setNotes('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUnitId) {
      toast.error('Selecione uma unidade.');
      return;
    }

    if (!date) {
      toast.error('Informe a data da conferência.');
      return;
    }

    if (!isSundayIsoDate(date)) {
      toast.error('A conferência da unidade deve ser agendada em um domingo.');
      return;
    }

    setIsSaving(true);
    try {
      const saved = saveUnitConference({
        id: editingId || undefined,
        stakeId,
        unitId: selectedUnitId,
        date,
        time: time.trim() || undefined,
        customLocation: customLocation.trim() || undefined,
        customOnlineUrl: customOnlineUrl.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      const savedYear = parseInt((saved.date || '').slice(0, 4), 10);
      if (!isNaN(savedYear)) {
        setListYearFilter(savedYear);
      }

      toast.success(
        editingId
          ? 'Conferência da unidade atualizada!'
          : 'Conferência agendada com sucesso!'
      );
      handleCancelEdit();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível salvar a conferência.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!conferenceToDelete) return;
    try {
      deleteUnitConference(conferenceToDelete.id);
      toast.success('Conferência removida com sucesso.');
      if (editingId === conferenceToDelete.id) {
        handleCancelEdit();
      }
      setConferenceToDelete(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível remover a conferência.');
    }
  };

  const getUnitName = (unitId: string) => {
    const u = activeUnits.find((unit) => unit.id === unitId) || db.getUnit(unitId);
    return u?.name || 'Unidade';
  };

  if (!mounted) {
    return (
      <CouncilEditGuard
        cardId="conferencias_unidades"
        backHref="/estaca/sumo/conferencias-unidades"
      >
        <div className="flex flex-col pb-8 gap-4 w-full max-w-4xl mx-auto">
          <div className="pt-1">
            <BackButton href="/estaca/sumo/conferencias-unidades" />
          </div>
          <RouteLoadingView title="Carregando gerenciador de conferências..." variant="detail" />
        </div>
      </CouncilEditGuard>
    );
  }

  return (
    <CouncilEditGuard
      cardId="conferencias_unidades"
      backHref="/estaca/sumo/conferencias-unidades"
    >
      <div className="flex flex-col pb-8 gap-4 w-full max-w-4xl mx-auto min-w-0">
        {/* 1. Navegação Superior */}
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/sumo/conferencias-unidades" />
          <div className="pb-3 border-b border-outline-variant/30 space-y-1">
            <h1 className="typography-headline text-on-surface" id="title-gerenciar-conferencias">
              Gerenciar Conferências das Unidades
            </h1>
            <p className="typography-body-sm text-on-surface-variant">
              Programe os domingos das conferências das alas e ramos e valide os dados sincronizados do perfil.
            </p>
          </div>
        </div>

        {/* 2. Formulário de Cadastro e Edição */}
        <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-outline-variant/25 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <IconBadge
                icon={editingId ? 'edit' : 'add'}
                variant="management"
                size="sm"
              />
              <h2 className="typography-title text-on-surface font-bold">
                {editingId
                  ? 'Editar Conferência de Unidade'
                  : 'Agendar Nova Conferência de Unidade'}
              </h2>
            </div>

            {editingId && (
              <SecondaryButton
                type="button"
                onClick={handleCancelEdit}
                className="w-full sm:w-auto text-xs"
              >
                Cancelar edição
              </SecondaryButton>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Campo Unidade */}
            <div className="space-y-1.5">
              <label htmlFor={unitSelectId} className="block text-sm font-medium text-on-surface">
                Unidade (Ala ou Ramo) <span className="text-error">*</span>
              </label>
              <Select
                id={unitSelectId}
                value={selectedUnitId}
                onChange={(e) => handleUnitChange(e.target.value)}
                required
              >
                <option value="">Selecione uma unidade da Estaca...</option>
                {activeUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
              </Select>
            </div>

            {/* Resumo dos dados do perfil da unidade selecionada */}
            {unitSummary && (
              <div
                className="p-3.5 sm:p-4 rounded-2xl border border-management/25 bg-management-soft space-y-3"
                id="resumo-dados-unidade-selecionada"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-management/20 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MaterialSymbol
                      name="preview"
                      size={18}
                      className="text-management shrink-0"
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-management">
                      Perfil da Unidade (Exibido nos Detalhes e na Base da Unidade)
                    </span>
                  </div>
                  <Link
                    href={`/estaca/gestao/unidades/${unitSummary.unitId}`}
                    target="_blank"
                    className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 min-h-[36px]"
                  >
                    <span>Abrir perfil</span>
                    <MaterialSymbol name="open_in_new" size={14} />
                  </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Local e Horário */}
                  <div className="space-y-2 p-3 rounded-xl bg-surface border border-outline-variant/25">
                    <div>
                      <span className="text-on-surface-variant font-medium block">
                        Horário da Sacramental:
                      </span>
                      <span className="text-on-surface font-bold text-sm">
                        {unitSummary.meetingTime || 'Não informado'}
                      </span>
                    </div>

                    <div>
                      <span className="text-on-surface-variant font-medium block">
                        Local / Endereço:
                      </span>
                      <span className="text-on-surface leading-relaxed block">
                        {unitSummary.locationText}
                      </span>
                    </div>

                    <div>
                      <span className="text-on-surface-variant font-medium block">
                        Link de Transmissão Padrão:
                      </span>
                      <span className="text-on-surface font-mono break-all block">
                        {unitSummary.onlineUrl || 'Nenhum cadastrado'}
                      </span>
                    </div>
                  </div>

                  {/* Líderes com telefone */}
                  <div className="space-y-2 p-3 rounded-xl bg-surface border border-outline-variant/25">
                    <span className="text-on-surface-variant font-medium block">
                      Líderes do Bispado / Presidência:
                    </span>
                    {unitSummary.bishopricLeaders.length === 0 ? (
                      <span className="text-on-surface-variant italic block">
                        Nenhum líder cadastrado no perfil desta unidade.
                      </span>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {unitSummary.bishopricLeaders.map((leader, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-semibold text-on-surface">
                                {leader.name}
                              </span>
                              <span className="text-on-surface-variant ml-1">
                                ({leader.role})
                              </span>
                            </div>
                            {leader.formattedPhone ? (
                              <StatusChip
                                size="sm"
                                variant="success"
                                label={leader.formattedPhone}
                              />
                            ) : (
                              <StatusChip
                                size="sm"
                                variant="warning"
                                label="Sem telefone"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {(!unitSummary.hasCompleteAddress || !unitSummary.hasLeadersWithPhone) && (
                  <div className="p-2.5 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs flex items-start gap-2">
                    <MaterialSymbol name="info" size={16} className="shrink-0 mt-0.5" />
                    <span>
                      <strong>Dica:</strong> Para que os líderes visualizem o endereço completo e o botão direto de WhatsApp, mantenha telefones e endereço atualizados na Gestão de Unidades.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Linha com Data e Horário da Conferência */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor={dateInputId} className="block text-sm font-medium text-on-surface">
                  Data da Conferência (Domingo) <span className="text-error">*</span>
                </label>
                <Input
                  id={dateInputId}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={timeInputId} className="block text-sm font-medium text-on-surface">
                  Horário da Reunião
                </label>
                <Input
                  id={timeInputId}
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>

            {/* Alertas de validação em tempo real */}
            {isDateNonSunday && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-error-container text-on-error-container border border-error-border text-xs flex items-start gap-2"
              >
                <MaterialSymbol name="event_busy" size={18} className="shrink-0 mt-0.5" />
                <span>
                  A data selecionada ({formatBrDate(date)}) não cai em um domingo. Selecione o domingo correspondente à Conferência da Unidade.
                </span>
              </div>
            )}

            {duplicateUnitInSameYear && (
              <div
                role="status"
                className="p-3 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs flex items-start gap-2"
              >
                <MaterialSymbol name="warning" size={18} className="shrink-0 mt-0.5" />
                <span>
                  Esta unidade já possui uma conferência agendada em{' '}
                  <strong>{formatBrDate(duplicateUnitInSameYear.date)}</strong> neste ano. Caso queira apenas alterar a data, edite o registro existente na lista abaixo.
                </span>
              </div>
            )}

            {/* Local Personalizado (opcional) */}
            <div className="space-y-1.5">
              <label
                htmlFor={locationInputId}
                className="block text-sm font-medium text-on-surface"
              >
                Local Personalizado (Opcional)
              </label>
              <Input
                id={locationInputId}
                type="text"
                placeholder="Ex: Capela da Sede da Estaca (caso ocorra fora da capela da unidade)"
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
              />
              <span className="text-xs text-on-surface-variant block">
                Se deixar em branco, utiliza automaticamente o endereço cadastrado no perfil da unidade.
              </span>
            </div>

            {/* Link de Transmissão Online (opcional) */}
            <div className="space-y-1.5">
              <label
                htmlFor={onlineUrlInputId}
                className="block text-sm font-medium text-on-surface"
              >
                Link de Transmissão da Conferência (Opcional)
              </label>
              <Input
                id={onlineUrlInputId}
                type="url"
                placeholder="Ex: https://zoom.us/j/... ou https://youtube.com/..."
                value={customOnlineUrl}
                onChange={(e) => setCustomOnlineUrl(e.target.value)}
              />
              <span className="text-xs text-on-surface-variant block">
                Se deixar em branco, o Contagem+ utilizará o link padrão configurado no perfil da unidade.
              </span>
            </div>

            {/* Observações */}
            <TextArea
              id={notesInputId}
              label="Observações ou Detalhes da Programação (Opcional)"
              autoGrow
              placeholder="Ex: Reunião de liderança às 08:00, Reunião sacramental às 09:00"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            {/* Botões do Formulário */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
              {editingId && (
                <SecondaryButton
                  type="button"
                  onClick={handleCancelEdit}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </SecondaryButton>
              )}
              <PrimaryButton
                type="submit"
                disabled={isSaving || isDateNonSunday}
                iconLeft={editingId ? 'check' : 'add'}
                id="btn-salvar-conferencia"
                className="w-full sm:w-auto"
              >
                {editingId ? 'Salvar Alterações' : 'Agendar Conferência'}
              </PrimaryButton>
            </div>
          </form>
        </Card>

        {/* 3. Lista de Conferências Cadastradas + Cobertura por Ano */}
        <section aria-label="Conferências Cadastradas" className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="typography-title text-on-surface font-bold">
              Conferências Programadas ({filteredConferencias.length})
            </h2>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {availableYears.map((year) => (
                <FilterChip
                  key={year}
                  label={String(year)}
                  isSelected={year === listYearFilter}
                  onClick={() => setListYearFilter(year)}
                  className="min-h-[44px]"
                />
              ))}
            </div>
          </div>

          {unscheduledUnitsForYear.length > 0 && (
            <Card className="p-3.5 bg-surface-container-low/60 border border-outline-variant/30 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface">
                  Unidades ainda sem conferência em {listYearFilter} ({unscheduledUnitsForYear.length})
                </span>
                <span className="text-xs text-on-surface-variant">
                  Toque para selecionar no formulário acima
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {unscheduledUnitsForYear.map((u) => (
                  <FilterChip
                    key={u.id}
                    label={u.name}
                    isSelected={selectedUnitId === u.id}
                    onClick={() => {
                      handleUnitChange(u.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[44px]"
                  />
                ))}
              </div>
            </Card>
          )}

          {filteredConferencias.length === 0 ? (
            <EmptyState
              icon="event_note"
              title={`Nenhuma conferência programada em ${listYearFilter}`}
              description="Utilize o formulário acima para agendar as conferências das alas e ramos."
            />
          ) : (
            <div className="space-y-2.5">
              {filteredConferencias.map((conf) => {
                const unitName = getUnitName(conf.unitId);
                const displayDate = formatBrDate(conf.date);
                const isCurrentlyEditing = editingId === conf.id;
                const isRamo = unitName.toLowerCase().includes('ramo');

                return (
                  <Card
                    key={conf.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                      isCurrentlyEditing
                        ? 'border-management bg-management-soft'
                        : 'border-outline-variant/40 bg-surface'
                    }`}
                    id={`item-conf-${conf.id}`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusChip
                          size="sm"
                          variant="info"
                          label={isRamo ? 'Ramo' : 'Ala'}
                        />
                        <h3 className="text-base font-bold text-on-surface truncate">
                          {unitName}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                        <span className="flex items-center gap-1 font-medium">
                          <MaterialSymbol name="event" size={16} />
                          {displayDate}
                        </span>
                        {conf.time && (
                          <span className="flex items-center gap-1">
                            <MaterialSymbol name="schedule" size={16} />
                            {conf.time}
                          </span>
                        )}
                        {conf.customOnlineUrl && (
                          <StatusChip
                            size="sm"
                            variant="primary"
                            icon="videocam"
                            label="Com transmissão"
                          />
                        )}
                      </div>

                      {conf.notes && (
                        <p className="text-xs text-on-surface-variant line-clamp-2">
                          {conf.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      <SecondaryButton
                        type="button"
                        onClick={() => handleEdit(conf)}
                        iconLeft="edit"
                        className="text-xs px-3.5"
                      >
                        Editar
                      </SecondaryButton>

                      <IconButton
                        type="button"
                        icon="delete"
                        aria-label={`Excluir conferência de ${unitName}`}
                        onClick={() => setConferenceToDelete(conf)}
                        className="text-error"
                      />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Diálogo de Confirmação de Exclusão */}
        <ConfirmDialog
          isOpen={Boolean(conferenceToDelete)}
          title="Excluir Conferência da Unidade"
          description={`Tem certeza de que deseja remover a conferência da unidade "${
            conferenceToDelete ? getUnitName(conferenceToDelete.unitId) : ''
          }"?`}
          confirmText="Sim, excluir"
          cancelText="Cancelar"
          isDestructive={true}
          onConfirm={handleConfirmDelete}
          onCancel={() => setConferenceToDelete(null)}
        />
      </div>
    </CouncilEditGuard>
  );
}

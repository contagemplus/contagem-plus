'use client';

import React, { useState, useEffect, useMemo, useId } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  Input,
  Select,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  ConfirmDialog,
  toast,
  EmptyState,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { db } from '@/lib/storage';
import { UnitConference } from '@/lib/types';
import {
  getUnitProfileSummaryForConference,
  saveUnitConference,
  deleteUnitConference,
  UnitProfileSummary,
} from '@/lib/services/unit-conferences';

export default function GerenciarConferenciasUnidadesPage() {
  const { stake, units } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [conferencias, setConferencias] = useState<UnitConference[]>([]);

  // Campos do formulário
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [time, setTime] = useState<string>('');
  const [customOnlineUrl, setCustomOnlineUrl] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  // Exclusão
  const [conferenceToDelete, setConferenceToDelete] = useState<UnitConference | null>(null);

  // Acessibilidade IDs
  const unitSelectId = useId();
  const dateInputId = useId();
  const timeInputId = useId();
  const onlineUrlInputId = useId();
  const notesInputId = useId();

  const loadData = React.useCallback(() => {
    const list = db.getUnitConferences(stakeId);
    // Ordenar por data
    list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    setConferencias(list);
  }, [stakeId]);

  useEffect(() => {
    setMounted(true);
    loadData();
  }, [loadData]);

  // Lista de unidades ativas da Estaca
  const activeUnits = useMemo(() => {
    const raw = units && units.length > 0 ? units : db.getUnitsByStake(stakeId);
    return raw.filter(u => u.active !== false);
  }, [units, stakeId]);

  // Resumo dos dados do perfil da unidade selecionada para validação em tempo real
  const unitSummary: UnitProfileSummary | null = useMemo(() => {
    if (!selectedUnitId) return null;
    return getUnitProfileSummaryForConference(selectedUnitId);
  }, [selectedUnitId]);

  // Ao selecionar a unidade, sugerir automaticamente o horário e o link de transmissão do perfil
  const handleUnitChange = (newUnitId: string) => {
    setSelectedUnitId(newUnitId);
    if (!newUnitId) return;

    const summary = getUnitProfileSummaryForConference(newUnitId);
    if (!time && summary.meetingTime) {
      setTime(summary.meetingTime);
    }
    if (!customOnlineUrl && summary.onlineUrl) {
      setCustomOnlineUrl(summary.onlineUrl);
    }
  };

  const handleEdit = (conf: UnitConference) => {
    setEditingId(conf.id);
    setSelectedUnitId(conf.unitId);
    setDate(conf.date);
    setTime(conf.time || '');
    setCustomOnlineUrl(conf.customOnlineUrl || '');
    setNotes(conf.notes || '');

    // Rolar suavemente para o formulário
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setSelectedUnitId('');
    setDate('');
    setTime('');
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

    setIsSaving(true);
    try {
      saveUnitConference({
        id: editingId || undefined,
        stakeId,
        unitId: selectedUnitId,
        date,
        time: time.trim() || undefined,
        customOnlineUrl: customOnlineUrl.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      toast.success(editingId ? 'Conferência da unidade atualizada!' : 'Conferência agendada com sucesso!');
      handleCancelEdit();
      loadData();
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
      setConferenceToDelete(null);
      if (editingId === conferenceToDelete.id) {
        handleCancelEdit();
      }
      loadData();
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível remover a conferência.');
    }
  };

  const getUnitName = (unitId: string) => {
    const u = activeUnits.find(unit => unit.id === unitId) || db.getUnit(unitId);
    return u?.name || 'Unidade';
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-16">
      {/* 1. Navegação Superior */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/conferencias-unidades" />
        <h1
          className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
          id="title-gerenciar-conferencias"
        >
          Gerenciar Conferências das Unidades
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Cadastre as datas das conferências anuais das alas e ramos e verifique se as informações de perfil e liderança estão atualizadas.
        </p>
      </div>

      {/* 2. Formulário de Cadastro e Edição */}
      <Card className="p-5 sm:p-7 border border-outline-variant/30 rounded-3xl bg-surface-container-lowest shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-management/10 text-management flex items-center justify-center font-bold">
              <MaterialSymbol name={editingId ? 'edit' : 'add'} size={18} />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-on-surface">
              {editingId ? 'Editar Conferência de Unidade' : 'Agendar Nova Conferência de Unidade'}
            </h2>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="text-xs font-semibold text-on-surface-variant hover:text-on-surface underline cursor-pointer"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Campo Unidade */}
          <div className="space-y-1.5">
            <label htmlFor={unitSelectId} className="block text-sm font-semibold text-on-surface">
              Unidade (Ala ou Ramo) *
            </label>
            <Select
              id={unitSelectId}
              value={selectedUnitId}
              onChange={e => handleUnitChange(e.target.value)}
              required
            >
              <option value="">Selecione uma unidade da Estaca...</option>
              {activeUnits.map(unit => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </Select>
          </div>

          {/* ========================================================================= */}
          {/* RESUMO DOS DADOS DA UNIDADE (REQUISITO FUNDAMENTAL)                       */}
          {/* Mostra ao líder exatamente o que vai aparecer no popup de visualização   */}
          {/* ========================================================================= */}
          {unitSummary && (
            <div
              className="p-4 sm:p-5 rounded-2xl border border-management/25 bg-management/5 space-y-3.5 animate-in fade-in zoom-in-95 duration-150"
              id="resumo-dados-unidade-selecionada"
            >
              <div className="flex items-center justify-between gap-2 border-b border-management/15 pb-2">
                <div className="flex items-center gap-2">
                  <MaterialSymbol name="preview" size={18} className="text-management" />
                  <span className="text-xs font-bold uppercase tracking-wider text-management">
                    Resumo do Perfil da Unidade (Exibido no Popup)
                  </span>
                </div>
                <Link
                  href={`/estaca/gestao/unidades/${unitSummary.unitId}`}
                  target="_blank"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  <span>Abrir perfil</span>
                  <MaterialSymbol name="open_in_new" size={13} />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {/* Local e Horário */}
                <div className="space-y-2 p-3 rounded-xl bg-surface border border-outline-variant/20">
                  <div>
                    <span className="text-on-surface-variant font-medium block">Horário da Sacramental:</span>
                    <span className="text-on-surface font-bold text-sm">
                      {unitSummary.meetingTime || 'Não informado'}
                    </span>
                  </div>

                  <div>
                    <span className="text-on-surface-variant font-medium block">Local / Endereço:</span>
                    <span className="text-on-surface leading-relaxed block">
                      {unitSummary.locationText}
                    </span>
                  </div>

                  <div>
                    <span className="text-on-surface-variant font-medium block">Link de Transmissão Padrão:</span>
                    <span className="text-on-surface font-mono break-all block">
                      {unitSummary.onlineUrl || 'Nenhum cadastrado'}
                    </span>
                  </div>
                </div>

                {/* Líderes com WhatsApp */}
                <div className="space-y-2 p-3 rounded-xl bg-surface border border-outline-variant/20">
                  <span className="text-on-surface-variant font-medium block">
                    Líderes do Bispado / Presidência:
                  </span>
                  {unitSummary.bishopricLeaders.length === 0 ? (
                    <span className="text-on-surface-variant/70 italic block">
                      Nenhum líder cadastrado no perfil desta unidade.
                    </span>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {unitSummary.bishopricLeaders.map((leader, i) => (
                        <div key={i} className="flex items-center justify-between gap-1 text-[11px]">
                          <div className="truncate">
                            <span className="font-semibold text-on-surface">{leader.name}</span>
                            <span className="text-on-surface-variant ml-1">({leader.role})</span>
                          </div>
                          {leader.formattedPhone ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
                              {leader.formattedPhone} (Zap)
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 italic shrink-0">
                              Sem telefone
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Alerta de dados incompletos */}
              {(!unitSummary.hasCompleteAddress || !unitSummary.hasLeadersWithPhone) && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <MaterialSymbol name="info" size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    <strong>Dica:</strong> Para que os líderes visualizem o endereço completo e o botão direto de WhatsApp no popup, mantenha os telefones e endereço cadastrados na página de Gestão de Unidades.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Linha com Data e Horário da Conferência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor={dateInputId} className="block text-sm font-semibold text-on-surface">
                Data da Conferência *
              </label>
              <Input
                id={dateInputId}
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={timeInputId} className="block text-sm font-semibold text-on-surface">
                Horário da Reunião
              </label>
              <Input
                id={timeInputId}
                type="text"
                placeholder="Ex: 09:00 ou 10:00"
                value={time}
                onChange={e => setTime(e.target.value)}
              />
            </div>
          </div>

          {/* Link de Transmissão Online (opcional) */}
          <div className="space-y-1.5">
            <label htmlFor={onlineUrlInputId} className="block text-sm font-semibold text-on-surface">
              Link de Transmissão da Conferência (Opcional)
            </label>
            <Input
              id={onlineUrlInputId}
              type="url"
              placeholder="Ex: https://zoom.us/j/... ou https://youtube.com/..."
              value={customOnlineUrl}
              onChange={e => setCustomOnlineUrl(e.target.value)}
            />
            <span className="text-xs text-on-surface-variant block">
              Se deixar em branco, o Contagem+ utilizará o link padrão configurado no perfil da unidade.
            </span>
          </div>

          {/* Observações */}
          <div className="space-y-1.5">
            <label htmlFor={notesInputId} className="block text-sm font-semibold text-on-surface">
              Observações ou Detalhes da Programação (Opcional)
            </label>
            <Input
              id={notesInputId}
              type="text"
              placeholder="Ex: Reunião de liderança às 08:00, Reunião geral às 09:00"
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </div>

          {/* Botões do Formulário */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {editingId && (
              <SecondaryButton type="button" onClick={handleCancelEdit}>
                Cancelar
              </SecondaryButton>
            )}
            <PrimaryButton type="submit" disabled={isSaving} id="btn-salvar-conferencia">
              <MaterialSymbol name={editingId ? 'check' : 'add'} size={18} />
              <span>{editingId ? 'Salvar Alterações' : 'Agendar Conferência'}</span>
            </PrimaryButton>
          </div>
        </form>
      </Card>

      {/* 3. Lista de Conferências Cadastradas */}
      <section aria-label="Conferências Cadastradas" className="space-y-3.5">
        <h2 className="text-lg font-bold text-on-surface">
          Conferências Programadas ({conferencias.length})
        </h2>

        {conferencias.length === 0 ? (
          <Card className="p-8 text-center border border-outline-variant/30 rounded-2xl">
            <EmptyState
              icon="event_note"
              title="Nenhuma conferência programada"
              description="Utilize o formulário acima para agendar as conferências das alas e ramos."
            />
          </Card>
        ) : (
          <div className="space-y-2.5">
            {conferencias.map(conf => {
              const unitName = getUnitName(conf.unitId);
              let displayDate = conf.date;
              if (/^\d{4}-\d{2}-\d{2}$/.test(conf.date)) {
                const [y, m, d] = conf.date.split('-');
                displayDate = `${d}/${m}/${y}`;
              }

              const isCurrentlyEditing = editingId === conf.id;

              return (
                <Card
                  key={conf.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    isCurrentlyEditing
                      ? 'border-management bg-management/5'
                      : 'border-outline-variant/30 bg-surface-container-lowest'
                  }`}
                  id={`item-conf-${conf.id}`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-management bg-management/10 px-2 py-0.5 rounded">
                        {unitName.toLowerCase().includes('ramo') ? 'Ramo' : 'Ala'}
                      </span>
                      <h3 className="text-base font-bold text-on-surface">{unitName}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                      <span className="flex items-center gap-1 font-medium">
                        <MaterialSymbol name="event" size={15} />
                        {displayDate}
                      </span>
                      {conf.time && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="schedule" size={15} />
                          {conf.time}
                        </span>
                      )}
                      {conf.customOnlineUrl && (
                        <span className="flex items-center gap-1 text-primary">
                          <MaterialSymbol name="videocam" size={15} />
                          Com transmissão
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <SecondaryButton
                      type="button"
                      onClick={() => handleEdit(conf)}
                      className="text-xs px-3 py-1.5"
                    >
                      <MaterialSymbol name="edit" size={16} />
                      <span>Editar</span>
                    </SecondaryButton>

                    <button
                      type="button"
                      onClick={() => setConferenceToDelete(conf)}
                      className="p-2 text-error hover:bg-error/10 rounded-xl transition-colors cursor-pointer"
                      title="Excluir conferência"
                    >
                      <MaterialSymbol name="delete" size={18} />
                    </button>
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
  );
}

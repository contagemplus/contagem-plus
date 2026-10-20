'use client';

import React, { useState, useEffect } from 'react';
import {
  AppBottomSheet,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  Switch,
  toast,
} from '@/components/design-system';
import {
  getDefaultCouncilMeetingUrl,
  getStakeCouncilRegularSchedule,
  saveDefaultCouncilMeetingUrl,
  saveStakeCouncilRegularSchedule,
  DEFAULT_COUNCIL_REGULAR_SCHEDULE,
} from '@/lib/services/stake-council';
import type { CouncilMeetingScheduleItem } from '@/lib/types';
import { cn, copyToClipboard } from '@/lib/utils';

interface CouncilHeaderScheduleWidgetProps {
  stakeId: string;
  canEdit?: boolean;
}

export function CouncilHeaderScheduleWidget({
  stakeId,
  canEdit = true,
}: CouncilHeaderScheduleWidgetProps) {
  const [scheduleItems, setScheduleItems] = useState<CouncilMeetingScheduleItem[]>(
    DEFAULT_COUNCIL_REGULAR_SCHEDULE
  );
  const [defaultUrl, setDefaultUrl] = useState('');
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Drafts for Bottom Sheet editing
  const [draftSchedule, setDraftSchedule] = useState<CouncilMeetingScheduleItem[]>(
    DEFAULT_COUNCIL_REGULAR_SCHEDULE
  );
  const [draftUrl, setDraftUrl] = useState('');

  const loadData = () => {
    if (stakeId) {
      const items = getStakeCouncilRegularSchedule(stakeId);
      setScheduleItems(items);
      setDraftSchedule(items.map((it) => ({ ...it })));

      const currentUrl = getDefaultCouncilMeetingUrl(stakeId);
      setDefaultUrl(currentUrl || '');
      setDraftUrl(currentUrl || '');
    }
  };

  useEffect(() => {
    loadData();
  }, [stakeId]);

  const handleOpenSheet = () => {
    if (!canEdit) return;
    loadData();
    setIsSheetOpen(true);
  };

  const handleSaveAll = () => {
    if (!stakeId) return;

    saveStakeCouncilRegularSchedule(stakeId, draftSchedule);
    saveDefaultCouncilMeetingUrl(stakeId, draftUrl.trim());

    setScheduleItems(draftSchedule.map((it) => ({ ...it })));
    setDefaultUrl(draftUrl.trim());
    setIsSheetOpen(false);
    toast.success('Programação e link padrão salvos com sucesso!');
  };

  const handleCopyUrl = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!defaultUrl) return;
    const success = await copyToClipboard(defaultUrl);
    if (success) {
      toast.info('Link de transmissão copiado!');
    } else {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const updateDraftItem = (
    sundayNumber: number,
    field: keyof CouncilMeetingScheduleItem,
    value: any
  ) => {
    setDraftSchedule((prev) => {
      const copy = [...prev];
      const index = copy.findIndex((it) => it.sunday === sundayNumber);
      if (index >= 0) {
        copy[index] = { ...copy[index], [field]: value };
        if (field === 'hasMeeting' && !value) {
          copy[index].description = 'Sem reunião';
        }
      }
      return copy;
    });
  };

  // Helper para obter item por domingo (1 a 4)
  const getItem = (sundayNumber: number) => {
    return (
      scheduleItems.find((it) => it.sunday === sundayNumber) || {
        sunday: sundayNumber,
        hasMeeting: false,
        time: '06:30',
        format: 'online' as const,
      }
    );
  };

  return (
    <>
      <div
        onClick={handleOpenSheet}
        className={cn(
          "w-full bg-surface border border-outline-variant/60 rounded-2xl p-3 sm:p-4 shadow-xs space-y-3 transition-all",
          canEdit && "cursor-pointer hover:border-primary/50 hover:shadow-sm group"
        )}
        title={canEdit ? 'Clique para editar a programação e o link padrão' : undefined}
      >
        {/* Top bar do widget com indicador de edição */}
        {canEdit && (
          <div className="flex items-center justify-between text-xs pb-1 border-b border-outline-variant/20">
            <span className="font-semibold text-on-surface-variant flex items-center gap-1.5">
              <MaterialSymbol name="calendar_month" size={16} className="text-primary" />
              Programação Regular do Sumo Conselho
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:text-primary-hover transition-colors">
              <MaterialSymbol name="edit" size={14} />
              <span>Editar</span>
            </span>
          </div>
        )}

        {/* 1. Grade de Horários Padrões por Domingo: 4 blocos */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {[1, 2, 3, 4].map((sunday) => {
            const item = getItem(sunday);
            const isOnline = item.format === 'online';
            const isPresent = item.format === 'in_person';

            return (
              <div
                key={`sunday-display-${sunday}`}
                className={cn(
                  "flex flex-col justify-center items-center text-center p-2.5 rounded-xl border gap-0.5 min-w-0 transition-colors",
                  !item.hasMeeting
                    ? "bg-surface-container-low/60 border-outline-variant/30"
                    : isOnline
                    ? "bg-primary/5 border-primary/20"
                    : "bg-amber-500/5 border-amber-500/20"
                )}
              >
                <span className="text-xs font-bold text-on-surface whitespace-nowrap">
                  {sunday}º Domingo
                </span>
                <span
                  className={cn(
                    "text-xs whitespace-nowrap",
                    !item.hasMeeting
                      ? "font-medium text-on-surface-variant/80"
                      : isOnline
                      ? "font-bold text-primary"
                      : "font-bold text-amber-700 dark:text-amber-400"
                  )}
                >
                  {item.hasMeeting
                    ? `${item.time || '06:30'} · ${isPresent ? 'Presencial' : 'Online'}`
                    : 'Sem reunião'}
                </span>
              </div>
            );
          })}
        </div>

        {/* 2. Link de Transmissão Padrão */}
        <div className="pt-2.5 border-t border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-on-surface-variant min-w-0">
            <MaterialSymbol name="link" size={16} className="text-primary shrink-0" />
            <span className="font-semibold text-on-surface">Link de transmissão padrão:</span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 min-w-0 w-full sm:w-auto">
            <div className="min-w-0 truncate">
              {defaultUrl ? (
                <span
                  className="text-primary font-medium truncate block max-w-[220px] sm:max-w-[280px]"
                  title={defaultUrl}
                >
                  {defaultUrl}
                </span>
              ) : (
                <span className="italic text-on-surface-variant/70">Nenhum link configurado</span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {defaultUrl && (
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  title="Copiar link"
                  className="p-1.5 text-on-surface-variant hover:text-primary rounded-md hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <MaterialSymbol name="content_copy" size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Bottom Sheet para Edição Completa da Programação e Link */}
      <AppBottomSheet
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        title="Programação do Sumo Conselho"
      >
        <div className="space-y-5 py-2">
          {/* Seção dos 4 Domingos */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <MaterialSymbol name="event_repeat" size={16} className="text-primary" />
              Programação dos Domingos do Mês
            </h4>

            <div className="space-y-3">
              {[1, 2, 3, 4].map((sunday) => {
                const currentDraft =
                  draftSchedule.find((it) => it.sunday === sunday) || {
                    sunday,
                    hasMeeting: false,
                    time: '06:30',
                    format: 'online' as const,
                  };

                return (
                  <div
                    key={`draft-sunday-${sunday}`}
                    className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-low/50 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-extrabold">
                          {sunday}
                        </span>
                        <span className="text-sm font-bold text-on-surface">
                          {sunday}º Domingo
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-on-surface-variant">Possui reunião:</span>
                        <Switch
                          checked={currentDraft.hasMeeting}
                          onChange={(e) =>
                            updateDraftItem(sunday, 'hasMeeting', e.target.checked)
                          }
                        />
                      </div>
                    </div>

                    {currentDraft.hasMeeting && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-outline-variant/20">
                        <Input
                          label="Horário"
                          type="time"
                          value={currentDraft.time || '06:30'}
                          onChange={(e) =>
                            updateDraftItem(sunday, 'time', e.target.value)
                          }
                        />

                        <Select
                          label="Formato"
                          value={currentDraft.format || 'online'}
                          onChange={(e) =>
                            updateDraftItem(sunday, 'format', e.target.value)
                          }
                          options={[
                            { label: 'Online', value: 'online' },
                            { label: 'Presencial', value: 'in_person' },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Seção Link Padrão de Transmissão */}
          <div className="space-y-2 pt-2 border-t border-outline-variant/20">
            <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <MaterialSymbol name="videocam" size={16} className="text-primary" />
              Transmissão Padrão
            </h4>

            <Input
              label="Link Padrão da Transmissão"
              type="url"
              placeholder="https://zoom.us/..."
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              helperText="Usado para autopreencher automaticamente novas atas em reuniões online."
            />
          </div>

          {/* Botões de Ação do Bottom Sheet */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/30">
            <SecondaryButton onClick={() => setIsSheetOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton onClick={handleSaveAll} iconLeft="check">
              Salvar Programação
            </PrimaryButton>
          </div>
        </div>
      </AppBottomSheet>
    </>
  );
}

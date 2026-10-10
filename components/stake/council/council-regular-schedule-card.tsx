'use client';

import React, { useState } from 'react';
import {
  AppBottomSheet,
  Card,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  toast,
} from '@/components/design-system';
import type { CouncilMeetingFormat, CouncilMeetingScheduleItem } from '@/lib/types';
import {
  DEFAULT_COUNCIL_REGULAR_SCHEDULE,
  getStakeCouncilRegularSchedule,
  saveStakeCouncilRegularSchedule,
} from '@/lib/services/stake-council';

interface CouncilRegularScheduleCardProps {
  stakeId: string;
  canEdit: boolean;
  onUpdated?: () => void;
}

/**
 * Normaliza e deduplica os itens da programação semanal para garantir exatamente
 * os domingos de 1 a 4, sem duplicatas do 4º domingo.
 */
function normalizeScheduleItems(rawItems: CouncilMeetingScheduleItem[]): CouncilMeetingScheduleItem[] {
  const map = new Map<number, CouncilMeetingScheduleItem>();
  for (const def of DEFAULT_COUNCIL_REGULAR_SCHEDULE) {
    map.set(def.sunday, { ...def });
  }
  for (const item of rawItems) {
    if (item.sunday >= 1 && item.sunday <= 4) {
      map.set(item.sunday, { ...item });
    }
  }
  return [1, 2, 3, 4].map(s => map.get(s)!);
}

export function CouncilRegularScheduleCard({
  stakeId,
  canEdit,
  onUpdated,
}: CouncilRegularScheduleCardProps) {
  const [items, setItems] = useState<CouncilMeetingScheduleItem[]>(() =>
    normalizeScheduleItems(getStakeCouncilRegularSchedule(stakeId))
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<CouncilMeetingScheduleItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const startEditing = () => {
    setEditDraft(normalizeScheduleItems(items));
    setIsEditing(true);
  };

  const handleDraftChange = (
    index: number,
    field: keyof CouncilMeetingScheduleItem,
    value: any
  ) => {
    setEditDraft(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      if (field === 'hasMeeting' && !value) {
        next[index].time = undefined;
        next[index].format = undefined;
        next[index].description = next[index].reason || 'Sem reunião';
      } else if (field === 'hasMeeting' && value && !next[index].time) {
        next[index].time = '06:30';
        next[index].format = 'online';
        next[index].description = undefined;
        next[index].reason = undefined;
      }
      return next;
    });
  };

  const handleSave = () => {
    setIsSaving(true);
    try {
      const cleanDraft = normalizeScheduleItems(editDraft);
      saveStakeCouncilRegularSchedule(stakeId, cleanDraft);
      setItems(cleanDraft);
      setIsEditing(false);
      toast.success('Programação de reuniões atualizada com sucesso.');
      onUpdated?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a programação.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const sundayOrdinal = (sunday: number) => `${sunday}º domingo`;

  return (
    <>
      <Card className="p-4 sm:p-5 border border-outline-variant/30 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-management/10 text-management">
              <MaterialSymbol name="calendar_month" size={20} />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">
                Programação das reuniões
              </h2>
              <p className="text-xs text-on-surface-variant">
                Padrão regular semanal do Sumo Conselho
              </p>
            </div>
          </div>
          {canEdit && (
            <SecondaryButton
              iconLeft="edit_calendar"
              onClick={startEditing}
              className="w-full sm:w-auto text-xs py-1.5 px-3 min-h-9"
            >
              Editar programação
            </SecondaryButton>
          )}
        </div>

        {/* Layout compacto informativo (reduzindo rolagem vertical) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-0.5">
          {items.map(item => {
            const hasMeeting = item.hasMeeting;
            const motive = item.reason || (item.description && item.description !== 'Sem reunião' ? item.description : undefined);

            return (
              <div
                key={`regular-schedule-sunday-${item.sunday}`}
                className={`rounded-xl px-3.5 py-2.5 border transition-colors flex items-center justify-between gap-2 ${
                  hasMeeting
                    ? 'border-management/20 bg-surface-container-lowest'
                    : 'border-outline-variant/20 bg-surface-container-low/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-management uppercase tracking-wider block">
                    {sundayOrdinal(item.sunday)}
                  </span>
                  <div className="text-xs text-on-surface-variant font-medium mt-0.5 truncate">
                    {hasMeeting ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                        <MaterialSymbol name="schedule" size={14} className="text-management shrink-0" />
                        <span>{item.time || '06:30'}</span>
                      </span>
                    ) : (
                      <span className="italic text-on-surface-variant text-[11px] truncate block">
                        Sem reunião{motive ? ` — ${motive}` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap ${
                    hasMeeting
                      ? 'bg-management/10 text-management'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {hasMeeting ? (item.format === 'online' ? 'Online' : 'Presencial') : 'Sem reunião'}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Sheet para edição da programação */}
      <AppBottomSheet
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        title="Editar programação das reuniões regulares"
        actions={
          <>
            <SecondaryButton onClick={() => setIsEditing(false)}>Cancelar</SecondaryButton>
            <PrimaryButton onClick={handleSave} isLoading={isSaving}>
              Salvar programação
            </PrimaryButton>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Defina o padrão semanal das reuniões regulares do Sumo Conselho. Essa programação fica
            fixa na visão do Conselho para consulta da liderança.
          </p>

          <div className="space-y-3">
            {editDraft.map((item, index) => (
              <div
                key={`draft-sunday-${item.sunday}`}
                className="rounded-2xl border border-outline-variant/40 p-4 space-y-3 bg-surface-container-low"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-management">
                    {sundayOrdinal(item.sunday)}
                  </h3>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-on-surface">
                    <input
                      type="checkbox"
                      checked={item.hasMeeting}
                      onChange={e =>
                        handleDraftChange(index, 'hasMeeting', e.target.checked)
                      }
                      className="h-4 w-4 rounded border-outline-variant text-management focus:ring-management"
                    />
                    <span>Com reunião</span>
                  </label>
                </div>

                {item.hasMeeting ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <Input
                      label="Horário"
                      type="time"
                      value={item.time || ''}
                      onChange={e => handleDraftChange(index, 'time', e.target.value)}
                    />
                    <Select
                      label="Formato"
                      value={item.format || 'online'}
                      onChange={e =>
                        handleDraftChange(
                          index,
                          'format',
                          e.target.value as CouncilMeetingFormat
                        )
                      }
                      options={[
                        { value: 'online', label: 'Online' },
                        { value: 'in_person', label: 'Presencial' },
                      ]}
                    />
                    {item.format === 'in_person' && (
                      <div className="sm:col-span-2">
                        <Input
                          label="Local padrão (opcional)"
                          value={item.locationOrUrl || ''}
                          onChange={e =>
                            handleDraftChange(index, 'locationOrUrl', e.target.value)
                          }
                          placeholder="Ex: Centro da Estaca"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <Input
                      label="Motivo (opcional)"
                      value={item.reason || (item.description && item.description !== 'Sem reunião' ? item.description : '')}
                      onChange={e => {
                        const val = e.target.value;
                        handleDraftChange(index, 'reason', val);
                        handleDraftChange(index, 'description', val ? val : 'Sem reunião');
                      }}
                      placeholder="Ex: Conferência da Estaca, Feriado ou Reunião suspensa"
                      helperText="Opcional. Se preenchido, será exibido no card de programação."
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </AppBottomSheet>
    </>
  );
}

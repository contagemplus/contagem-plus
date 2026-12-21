'use client';

import React, { useId, useState } from 'react';
import {
  Card,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
} from '@/components/design-system';
import type { WardResponsibleDirectory } from '@/lib/services/missionary-guided-service';
import type { MissionaryMeetingParticipant, Unit } from '@/lib/types';
import { ResponsibleSearchPicker } from './responsible-search-picker';

export interface MissionaryInfoSectionProps {
  unit: Unit;
  availableUnits: Unit[];
  selectedUnitId: string;
  onSelectUnitId: (unitId: string) => void;
  date: string;
  onChangeDate: (date: string) => void;
  time: string;
  onChangeTime: (time: string) => void;
  format: 'presencial' | 'online';
  onChangeFormat: (format: 'presencial' | 'online') => void;
  locationOrLink: string;
  onChangeLocationOrLink: (value: string) => void;
  participants: MissionaryMeetingParticipant[];
  onChangeParticipants: (participants: MissionaryMeetingParticipant[]) => void;
  responsibleDirectory?: WardResponsibleDirectory;
}

export function MissionaryInfoSection({
  unit,
  availableUnits,
  selectedUnitId,
  onSelectUnitId,
  date,
  onChangeDate,
  time,
  onChangeTime,
  format,
  onChangeFormat,
  locationOrLink,
  onChangeLocationOrLink,
  participants,
  onChangeParticipants,
  responsibleDirectory,
}: MissionaryInfoSectionProps) {
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantMemberId, setNewParticipantMemberId] = useState<string | undefined>(undefined);
  const [newParticipantRole, setNewParticipantRole] = useState('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  const unitIdField = useId();
  const dateField = useId();
  const timeField = useId();
  const locationField = useId();

  const handleTogglePresent = (index: number) => {
    const updated = [...participants];
    updated[index] = {
      ...updated[index],
      present: !updated[index].present,
    };
    onChangeParticipants(updated);
  };

  const handleMarkAllPresent = () => {
    const allPresent = participants.every(p => p.present);
    const updated = participants.map(p => ({ ...p, present: !allPresent }));
    onChangeParticipants(updated);
  };

  const handleAddCustomParticipant = () => {
    if (!newParticipantName.trim()) return;
    onChangeParticipants([
      ...participants,
      {
        memberId: newParticipantMemberId,
        name: newParticipantName.trim(),
        callingTitle: newParticipantRole.trim() || 'Participante',
        present: true,
      },
    ]);
    setNewParticipantName('');
    setNewParticipantMemberId(undefined);
    setNewParticipantRole('');
    setIsAddingCustom(false);
  };

  const presentCount = participants.filter(p => p.present).length;
  const allChecked = participants.length > 0 && participants.every(p => p.present);

  return (
    <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-6 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-bold shrink-0">
              1
            </span>
            <span>Informações da Reunião</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Data, horário, formato e participantes presentes na coordenação
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Unidade */}
        <div className="space-y-1.5">
          <label htmlFor={unitIdField} className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Unidade
          </label>
          {availableUnits.length > 1 ? (
            <Select
              id={unitIdField}
              value={selectedUnitId}
              onChange={e => onSelectUnitId(e.target.value)}
              options={availableUnits.map(u => ({ value: u.id, label: u.name }))}
            />
          ) : (
            <div className="min-h-[44px] px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center">
              <span className="font-bold text-sm text-on-surface">{unit.name}</span>
            </div>
          )}
        </div>

        {/* Data */}
        <div className="space-y-1.5">
          <label htmlFor={dateField} className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Data
          </label>
          <Input
            id={dateField}
            type="date"
            value={date}
            onChange={e => onChangeDate(e.target.value)}
          />
        </div>

        {/* Horário */}
        <div className="space-y-1.5">
          <label htmlFor={timeField} className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Horário
          </label>
          <Input
            id={timeField}
            type="time"
            value={time}
            onChange={e => onChangeTime(e.target.value)}
          />
        </div>

        {/* Formato: Presencial ou Online */}
        <div className="space-y-1.5">
          <span className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Formato
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Formato da reunião">
            <button
              type="button"
              aria-pressed={format === 'presencial'}
              onClick={() => onChangeFormat('presencial')}
              className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 ${
                format === 'presencial'
                  ? 'bg-primary text-on-primary border-primary shadow-2xs'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/50 hover:bg-surface-container'
              }`}
            >
              <MaterialSymbol name="location_on" size={16} />
              <span>Presencial</span>
            </button>
            <button
              type="button"
              aria-pressed={format === 'online'}
              onClick={() => onChangeFormat('online')}
              className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 ${
                format === 'online'
                  ? 'bg-primary text-on-primary border-primary shadow-2xs'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/50 hover:bg-surface-container'
              }`}
            >
              <MaterialSymbol name="videocam" size={16} />
              <span>Online</span>
            </button>
          </div>
        </div>
      </div>

      {/* Local ou Link */}
      <div className="space-y-1.5">
        <label htmlFor={locationField} className="text-xs font-bold text-on-surface block uppercase tracking-wider">
          {format === 'presencial' ? 'Local da reunião' : 'Link de transmissão (Zoom, Meet, etc.)'}
        </label>
        <Input
          id={locationField}
          placeholder={
            format === 'presencial'
              ? 'Ex: Sala do Bispado na capela'
              : 'https://meet.google.com/...'
          }
          value={locationOrLink}
          onChange={e => onChangeLocationOrLink(e.target.value)}
        />
      </div>

      {/* Participantes Presentes */}
      <div className="space-y-3 pt-2 border-t border-outline-variant/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              Participantes Presentes ({presentCount}/{participants.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Toque no participante para confirmar presença na reunião (Manual Geral 23.4)
            </p>
          </div>
          <button
            type="button"
            onClick={handleMarkAllPresent}
            className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-xl text-xs text-primary hover:bg-primary-container font-bold transition cursor-pointer self-start sm:self-auto"
          >
            {allChecked ? 'Desmarcar todos' : 'Marcar todos presentes'}
          </button>
        </div>

        {/* Grade de cartões acessíveis de participantes rápidos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {participants.map((p, index) => (
            <button
              key={index}
              type="button"
              aria-pressed={p.present}
              onClick={() => handleTogglePresent(index)}
              className={`p-3 min-h-[56px] rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 select-none text-left active:scale-98 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                p.present
                  ? 'bg-success-container/60 border-success-border text-on-surface'
                  : 'bg-surface-container-low border-outline-variant/50 text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className={`text-sm truncate font-bold ${p.present ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                  {p.name}
                </p>
                <p className="text-xs text-on-surface-variant truncate">
                  {p.callingTitle || 'Liderança'}
                </p>
              </div>

              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  p.present
                    ? 'bg-success text-on-success shadow-2xs'
                    : 'bg-neutral-container text-on-neutral-container border border-neutral-border'
                }`}
              >
                <MaterialSymbol name={p.present ? 'check' : 'person'} size={16} />
              </div>
            </button>
          ))}
        </div>

        {/* Adicionar participante avulso */}
        {!isAddingCustom ? (
          <button
            type="button"
            onClick={() => setIsAddingCustom(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs text-primary font-bold border border-primary/25 bg-primary-container/40 hover:bg-primary-container transition cursor-pointer"
          >
            <MaterialSymbol name="person_add" size={18} />
            <span>Adicionar outro participante</span>
          </button>
        ) : (
          <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/40 space-y-3">
            <span className="text-xs font-bold text-on-surface block">Adicionar participante da ala</span>
            <ResponsibleSearchPicker
              label="Buscar membro ou chamado"
              value={newParticipantName}
              selectedMemberId={newParticipantMemberId}
              onChange={(pickedName, pickedMemberId, secondary) => {
                setNewParticipantName(pickedName);
                setNewParticipantMemberId(pickedMemberId);
                if (!newParticipantRole.trim() && secondary) {
                  setNewParticipantRole(secondary);
                }
              }}
              directory={responsibleDirectory}
              placeholder="Digite nome do membro ou chamado da ala..."
              allowClear
            />
            <Input
              label="Função ou chamado na reunião"
              placeholder="Ex.: Jovem, Missionário de Ala..."
              value={newParticipantRole}
              onChange={e => setNewParticipantRole(e.target.value)}
            />
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
              <SecondaryButton
                onClick={() => setIsAddingCustom(false)}
                className="w-full sm:w-auto text-xs min-h-[44px] px-4 justify-center"
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton
                onClick={handleAddCustomParticipant}
                className="w-full sm:w-auto text-xs min-h-[44px] px-4 font-bold justify-center"
              >
                Adicionar e marcar presente
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

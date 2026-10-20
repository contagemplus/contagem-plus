'use client';

import React, { useState } from 'react';
import {
  Card,
  Input,
  MaterialSymbol,
  SecondaryButton,
  Select,
} from '@/components/design-system';
import type { MissionaryMeetingParticipant, Unit } from '@/lib/types';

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
}: MissionaryInfoSectionProps) {
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantRole, setNewParticipantRole] = useState('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);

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
        name: newParticipantName.trim(),
        callingTitle: newParticipantRole.trim() || 'Participante',
        present: true,
      },
    ]);
    setNewParticipantName('');
    setNewParticipantRole('');
    setIsAddingCustom(false);
  };

  const presentCount = participants.filter(p => p.present).length;

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-6 rounded-2xl">
      <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-management text-white flex items-center justify-center text-xs font-bold">
              1
            </span>
            <span>Informações da Reunião</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Data, horário, formato e líderes presentes na coordenação
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Unidade */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Unidade
          </label>
          {availableUnits.length > 1 ? (
            <Select
              value={selectedUnitId}
              onChange={e => onSelectUnitId(e.target.value)}
              options={availableUnits.map(u => ({ value: u.id, label: u.name }))}
            />
          ) : (
            <div className="min-h-11 px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex items-center">
              <span className="font-bold text-sm text-on-surface">{unit.name}</span>
            </div>
          )}
        </div>

        {/* Data */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Data
          </label>
          <Input
            type="date"
            value={date}
            onChange={e => onChangeDate(e.target.value)}
          />
        </div>

        {/* Horário */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Horário
          </label>
          <Input
            type="time"
            value={time}
            onChange={e => onChangeTime(e.target.value)}
          />
        </div>

        {/* Formato: Presencial ou Online */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface block uppercase tracking-wider">
            Formato
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeFormat('presencial')}
              className={`min-h-11 px-2 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 ${
                format === 'presencial'
                  ? 'bg-management text-white border-management shadow-2xs'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container'
              }`}
            >
              <MaterialSymbol name="location_on" size={16} />
              Presencial
            </button>
            <button
              type="button"
              onClick={() => onChangeFormat('online')}
              className={`min-h-11 px-2 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 ${
                format === 'online'
                  ? 'bg-management text-white border-management shadow-2xs'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container'
              }`}
            >
              <MaterialSymbol name="videocam" size={16} />
              Online
            </button>
          </div>
        </div>
      </div>

      {/* Local ou Link */}
      <div className="space-y-1">
        <label className="text-xs font-bold text-on-surface block uppercase tracking-wider">
          {format === 'presencial' ? 'Local da reunião' : 'Link de transmissão (Zoom, Meet, etc.)'}
        </label>
        <Input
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
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              Participantes Presentes ({presentCount}/{participants.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Toque no participante para marcar presença na reunião
            </p>
          </div>
          <button
            type="button"
            onClick={handleMarkAllPresent}
            className="text-xs text-management hover:text-management/80 font-bold px-2 py-1 rounded-lg hover:bg-management/10 transition cursor-pointer"
          >
            {participants.every(p => p.present) ? 'Desmarcar todos' : 'Marcar todos presentes'}
          </button>
        </div>

        {/* Grade de cartões de participantes rápidos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {participants.map((p, index) => (
            <div
              key={index}
              onClick={() => handleTogglePresent(index)}
              className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 select-none active:scale-98 ${
                p.present
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-on-surface'
                  : 'bg-surface-container-low/70 border-outline-variant/30 text-on-surface-variant hover:bg-surface-container'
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
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  p.present
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-surface-container border border-outline-variant/50 text-outline-variant'
                }`}
              >
                <MaterialSymbol name={p.present ? 'check' : 'person'} size={16} />
              </div>
            </div>
          ))}
        </div>

        {/* Adicionar participante avulso */}
        {!isAddingCustom ? (
          <button
            type="button"
            onClick={() => setIsAddingCustom(true)}
            className="inline-flex items-center gap-1.5 text-xs text-management hover:text-management/80 font-bold px-3 py-1.5 rounded-lg border border-management/30 hover:bg-management/10 transition cursor-pointer"
          >
            <MaterialSymbol name="person_add" size={16} />
            <span>+ Adicionar outro participante</span>
          </button>
        ) : (
          <div className="bg-surface-container-low p-3 rounded-xl border border-outline-variant/30 space-y-2">
            <span className="text-xs font-bold text-on-surface block">Novo participante</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                placeholder="Nome da pessoa..."
                value={newParticipantName}
                onChange={e => setNewParticipantName(e.target.value)}
                autoFocus
              />
              <Input
                placeholder="Função ou chamado (ex: Jovem, Missionário)..."
                value={newParticipantRole}
                onChange={e => setNewParticipantRole(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <SecondaryButton onClick={() => setIsAddingCustom(false)} className="text-xs min-h-9 px-3">
                Cancelar
              </SecondaryButton>
              <button
                type="button"
                onClick={handleAddCustomParticipant}
                className="px-4 py-2 bg-management text-white text-xs font-bold rounded-xl shadow-2xs hover:bg-management/90 cursor-pointer"
              >
                Adicionar e marcar presente
              </button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

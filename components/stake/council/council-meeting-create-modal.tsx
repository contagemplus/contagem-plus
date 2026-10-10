'use client';

import React, { useEffect, useState } from 'react';
import {
  AppBottomSheet,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
} from '@/components/design-system';
import type { CouncilMeetingFormat } from '@/lib/types';

export interface CouncilMeetingInitialFormData {
  meetingId?: string;
  date: string;
  time: string;
  format: CouncilMeetingFormat;
  location: string;
  onlineUrl: string;
  topics: string[];
}

interface CouncilMeetingCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: CouncilMeetingInitialFormData) => void;
  isLoading?: boolean;
  initialData?: Partial<CouncilMeetingInitialFormData> | null;
}

export function CouncilMeetingCreateModal({
  isOpen,
  onClose,
  onSave,
  isLoading = false,
  initialData,
}: CouncilMeetingCreateModalProps) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('06:30');
  const [format, setFormat] = useState<CouncilMeetingFormat>('online');
  const [location, setLocation] = useState('Centro da Estaca');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [topics, setTopics] = useState<string[]>(['']);

  useEffect(() => {
    if (isOpen) {
      setDate(initialData?.date || '');
      setTime(initialData?.time || '06:30');
      setFormat(initialData?.format || (initialData?.onlineUrl ? 'online' : initialData?.location ? 'in_person' : 'online'));
      setLocation(initialData?.location || (initialData?.format === 'in_person' ? 'Centro da Estaca' : ''));
      setOnlineUrl(initialData?.onlineUrl || '');
      const initialTopics = initialData?.topics && initialData.topics.length > 0
        ? [...initialData.topics]
        : [''];
      setTopics(initialTopics);
    }
  }, [isOpen, initialData]);

  const handleAddTopic = () => {
    setTopics(prev => [...prev, '']);
  };

  const handleUpdateTopic = (index: number, value: string) => {
    setTopics(prev => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleRemoveTopic = (index: number) => {
    setTopics(prev => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
  };

  const handleSave = () => {
    if (!date) return;
    const cleanTopics = topics.map(t => t.trim()).filter(Boolean);
    onSave({
      meetingId: initialData?.meetingId,
      date,
      time,
      format,
      location: format === 'in_person' ? location : '',
      onlineUrl: format === 'online' ? onlineUrl : '',
      topics: cleanTopics,
    });
  };

  const isEditing = Boolean(initialData?.meetingId);

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Editar programação da reunião' : 'Agendar reunião do Sumo Conselho'}
      actions={
        <>
          <SecondaryButton onClick={onClose}>Cancelar</SecondaryButton>
          <PrimaryButton onClick={handleSave} isLoading={isLoading} disabled={!date}>
            {isEditing ? 'Salvar alterações' : 'Agendar reunião'}
          </PrimaryButton>
        </>
      }
    >
      <div className="space-y-4 py-2">
        <p className="text-xs sm:text-sm text-on-surface-variant">
          {isEditing
            ? 'Atualize a data, formato e os assuntos programados para esta reunião.'
            : 'Preencha as informações básicas e os assuntos programados da reunião. Informações de ata, orações e mensagens serão registradas após a realização da reunião.'}
        </p>

        {/* 1. Data e Horário */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Data da reunião"
            type="date"
            required
            value={date}
            onChange={e => setDate(e.target.value)}
          />
          <Input
            label="Horário"
            type="time"
            value={time}
            onChange={e => setTime(e.target.value)}
          />
        </div>

        {/* 2. Formato */}
        <Select
          label="Formato da reunião"
          value={format}
          onChange={e => setFormat(e.target.value as CouncilMeetingFormat)}
          options={[
            { value: 'online', label: 'Online' },
            { value: 'in_person', label: 'Presencial' },
          ]}
        />

        {/* 3. Link ou Local condicional */}
        {format === 'online' ? (
          <Input
            label="Link da reunião"
            type="url"
            value={onlineUrl}
            onChange={e => setOnlineUrl(e.target.value)}
            placeholder="https://zoom.us/..."
            helperText="Insira o link para os participantes entrarem diretamente."
          />
        ) : (
          <Input
            label="Local"
            value={location}
            onChange={e => setLocation(e.target.value)}
            placeholder="Ex: Centro da Estaca - Sala do Sumo Conselho"
            helperText="Indique a sala ou capela onde o conselho se reunirá."
          />
        )}

        {/* 4. Assuntos programados */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-on-surface">
              Assuntos programados
            </label>
            <button
              type="button"
              onClick={handleAddTopic}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              Adicionar assunto
            </button>
          </div>

          <div className="space-y-2">
            {topics.map((topic, index) => (
              <div key={`topic-input-${index}`} className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-xs font-bold text-management">
                  {index + 1}
                </span>
                <div className="flex-1">
                  <Input
                    value={topic}
                    onChange={e => handleUpdateTopic(index, e.target.value)}
                    placeholder={`Assunto ${index + 1}`}
                  />
                </div>
                {topics.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTopic(index)}
                    aria-label={`Remover assunto ${index + 1}`}
                    className="p-2 text-on-surface-variant hover:text-error transition cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <p className="text-xs text-on-surface-variant">
            Você pode adicionar quantos assuntos forem necessários para a programação da reunião.
          </p>
        </div>
      </div>
    </AppBottomSheet>
  );
}

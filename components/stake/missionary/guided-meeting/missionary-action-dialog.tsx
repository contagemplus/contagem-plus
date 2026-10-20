'use client';

import React, { useState, useEffect } from 'react';
import {
  AppDialog,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  TextArea,
  toast,
} from '@/components/design-system';
import {
  QUICK_ACTION_SUGGESTIONS,
  QUICK_HOW_SUGGESTIONS,
  QUICK_WHEN_SUGGESTIONS,
} from '@/lib/services/missionary-guided-service';
import type { MissionaryCoordinationAction, MissionaryMeetingParticipant } from '@/lib/types';

export interface MissionaryActionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAction: (actionData: Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'>) => void;
  availableParticipants: MissionaryMeetingParticipant[];
  initialData?: Partial<MissionaryCoordinationAction> | null;
}

export function MissionaryActionDialog({
  isOpen,
  onClose,
  onSaveAction,
  availableParticipants,
  initialData,
}: MissionaryActionDialogProps) {
  const [what, setWhat] = useState('');
  const [customWhat, setCustomWhat] = useState('');
  const [who, setWho] = useState('');
  const [customWho, setCustomWho] = useState('');
  const [how, setHow] = useState<string>('Visita presencial no lar');
  const [when, setWhen] = useState<string>('Até o próximo domingo');
  const [customDate, setCustomDate] = useState('');
  const [whoFollowsUp, setWhoFollowsUp] = useState('');
  const [relatedPersonName, setRelatedPersonName] = useState('');
  const [relatedCategory, setRelatedCategory] = useState<'amigo' | 'novo_membro' | 'retornando' | 'geral'>('geral');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (initialData) {
      if (initialData.what) {
        if (QUICK_ACTION_SUGGESTIONS.includes(initialData.what as any)) {
          setWhat(initialData.what);
          setCustomWhat('');
        } else {
          setWhat('Outro');
          setCustomWhat(initialData.what);
        }
      } else {
        setWhat(QUICK_ACTION_SUGGESTIONS[0]);
        setCustomWhat('');
      }

      setWho(initialData.who || availableParticipants[0]?.name || '');
      setCustomWho('');
      setHow(initialData.how || QUICK_HOW_SUGGESTIONS[0]);
      setWhen(initialData.when || QUICK_WHEN_SUGGESTIONS[1]);
      setWhoFollowsUp(initialData.whoFollowsUp || availableParticipants[0]?.name || '');
      setRelatedPersonName(initialData.relatedPersonName || '');
      setRelatedCategory(initialData.relatedCategory || 'geral');
      setNotes(initialData.notes || '');
    } else {
      setWhat(QUICK_ACTION_SUGGESTIONS[0]);
      setCustomWhat('');
      setWho(availableParticipants[0]?.name || '');
      setCustomWho('');
      setHow(QUICK_HOW_SUGGESTIONS[0]);
      setWhen(QUICK_WHEN_SUGGESTIONS[1]);
      setCustomDate('');
      setWhoFollowsUp(availableParticipants[0]?.name || '');
      setRelatedPersonName('');
      setRelatedCategory('geral');
      setNotes('');
    }
  }, [initialData, availableParticipants, isOpen]);

  const handleSave = () => {
    const finalWhat = what === 'Outro' ? customWhat.trim() : what.trim();
    const finalWho = who === 'Outro' ? customWho.trim() : who.trim();
    const finalWhen = when === 'Data personalizada' ? customDate.trim() : when.trim();

    if (!finalWhat) {
      toast.error('Informe a ação que será realizada.');
      return;
    }
    if (!finalWho) {
      toast.error('Informe o responsável pela execução.');
      return;
    }

    onSaveAction({
      what: finalWhat,
      who: finalWho,
      how,
      when: finalWhen || 'Até o próximo domingo',
      whoFollowsUp: whoFollowsUp || undefined,
      relatedPersonId: initialData?.relatedPersonId,
      relatedPersonName: relatedPersonName.trim() || undefined,
      relatedCategory,
      status: initialData?.status || 'planned',
      outcome: initialData?.outcome,
      notes: notes.trim() || undefined,
    });

    toast.success('Designação adicionada.');
    onClose();
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      title={initialData?.id ? 'Editar Designação' : 'Adicionar Designação'}
      className="max-w-lg"
    >
      <div className="space-y-4 pt-1 text-xs sm:text-sm">
        {/* Pessoa Relacionada (Informativo se já vier preenchido) */}
        {relatedPersonName && (
          <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="person" size={18} className="text-primary" />
              <div>
                <span className="text-[11px] uppercase tracking-wider font-bold text-primary block">
                  Pessoa Relacionada
                </span>
                <span className="font-semibold text-on-surface text-sm">{relatedPersonName}</span>
              </div>
            </div>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
              {relatedCategory === 'amigo' ? 'Amigo da Igreja' : relatedCategory === 'novo_membro' ? 'Recém-Batizado' : 'Acompanhamento'}
            </span>
          </div>
        )}

        {/* 1. O quê: Seleção rápida de ações comuns */}
        <div className="space-y-1.5">
          <label className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            1. O que será realizado? *
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ACTION_SUGGESTIONS.slice(0, 6).map(action => (
              <button
                key={action}
                type="button"
                onClick={() => {
                  setWhat(action);
                  setCustomWhat('');
                }}
                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer text-left ${
                  what === action
                    ? 'bg-management text-white border-management shadow-2xs font-bold'
                    : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
                }`}
              >
                {action}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWhat('Outro')}
              className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                what === 'Outro'
                  ? 'bg-management text-white border-management shadow-2xs font-bold'
                  : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
              }`}
            >
              + Outra ação personalizada
            </button>
          </div>

          {what === 'Outro' && (
            <div className="pt-1.5">
              <Input
                placeholder="Descreva a ação a ser realizada..."
                value={customWhat}
                onChange={e => setCustomWhat(e.target.value)}
                autoFocus
              />
            </div>
          )}
        </div>

        {/* 2. Quem: Responsável */}
        <div className="space-y-1.5">
          <label className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            2. Quem é o responsável? *
          </label>
          <Select
            value={who}
            onChange={e => setWho(e.target.value)}
            options={[
              ...availableParticipants.map(p => ({
                value: p.name,
                label: p.callingTitle ? `${p.name} (${p.callingTitle})` : p.name,
              })),
              { value: 'Missionários de Tempo Integral', label: 'Missionários de Tempo Integral' },
              { value: 'Líder da Obra Missionária', label: 'Líder da Obra Missionária' },
              { value: 'Presidência do Quórum de Élderes', label: 'Presidência do Quórum de Élderes' },
              { value: 'Presidência da Sociedade de Socorro', label: 'Presidência da Sociedade de Socorro' },
              { value: 'Outro', label: 'Outro responsável...' },
            ]}
          />
          {who === 'Outro' && (
            <Input
              placeholder="Nome do responsável..."
              value={customWho}
              onChange={e => setCustomWho(e.target.value)}
              className="mt-1.5"
            />
          )}
        </div>

        {/* 3. Como: Forma de realização */}
        <div className="space-y-1.5">
          <label className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            3. Como será realizado?
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_HOW_SUGGESTIONS.map(item => (
              <button
                key={item}
                type="button"
                onClick={() => setHow(item)}
                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                  how === item
                    ? 'bg-primary/10 text-primary border-primary font-bold'
                    : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* 4. Quando: Prazo */}
        <div className="space-y-1.5">
          <label className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            4. Quando será concluído? (Prazo)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_WHEN_SUGGESTIONS.map(item => (
              <button
                key={item}
                type="button"
                onClick={() => setWhen(item)}
                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                  when === item
                    ? 'bg-primary/10 text-primary border-primary font-bold'
                    : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
                }`}
              >
                {item}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWhen('Data personalizada')}
              className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                when === 'Data personalizada'
                  ? 'bg-primary/10 text-primary border-primary font-bold'
                  : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
              }`}
            >
              📅 Escolher data
            </button>
          </div>
          {when === 'Data personalizada' && (
            <Input
              type="date"
              value={customDate}
              onChange={e => setCustomDate(e.target.value)}
              className="mt-1.5"
            />
          )}
        </div>

        {/* 5. Quem Acompanha */}
        <div className="space-y-1.5">
          <label className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            5. Quem fará o acompanhamento?
          </label>
          <Select
            value={whoFollowsUp}
            onChange={e => setWhoFollowsUp(e.target.value)}
            options={[
              ...availableParticipants.map(p => ({
                value: p.name,
                label: p.callingTitle ? `${p.name} (${p.callingTitle})` : p.name,
              })),
              { value: 'Líder da Obra Missionária', label: 'Líder da Obra Missionária' },
              { value: 'Sumo Conselheiro designado', label: 'Sumo Conselheiro designado' },
            ]}
          />
        </div>

        {/* 6. Anotações opcionais */}
        <div className="space-y-1">
          <label className="text-xs text-on-surface-variant block">
            Anotações breves (opcional)
          </label>
          <TextArea
            rows={2}
            placeholder="Detalhes práticos ou encaminhamentos..."
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </div>

        {/* Botões de Ação */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-3 border-t border-outline-variant/20">
          <SecondaryButton onClick={onClose} className="w-full sm:w-auto min-h-11 justify-center">
            Cancelar
          </SecondaryButton>
          <PrimaryButton onClick={handleSave} className="w-full sm:w-auto min-h-11 justify-center font-bold">
            {initialData?.id ? 'Atualizar ação' : 'Adicionar ação'}
          </PrimaryButton>
        </div>
      </div>
    </AppDialog>
  );
}

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AppBottomSheet,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  StatusChip,
  TextArea,
  toast,
} from '@/components/design-system';
import {
  getContextualActionSuggestions,
  getContextualHowSuggestions,
  QUICK_WHEN_SUGGESTIONS,
  resolvePersonLanguage,
  type GuidedEligiblePerson,
  type WardResponsibleDirectory,
} from '@/lib/services/missionary-guided-service';
import { generateId } from '@/lib/utils';
import type { MissionaryCoordinationAction, MissionaryMeetingParticipant } from '@/lib/types';
import { ResponsibleSearchPicker } from './responsible-search-picker';

export interface MissionaryActionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAction: (
    actionData: Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => void;
  availableParticipants: MissionaryMeetingParticipant[];
  initialData?: (Partial<MissionaryCoordinationAction> & { topicKey?: string }) | null;
  eligiblePeople?: GuidedEligiblePerson[];
  responsibleDirectory?: WardResponsibleDirectory;
}

export function MissionaryActionDialog({
  isOpen,
  onClose,
  onSaveAction,
  availableParticipants,
  initialData,
  eligiblePeople = [],
  responsibleDirectory,
}: MissionaryActionDialogProps) {
  const [what, setWhat] = useState('');
  const [customWhat, setCustomWhat] = useState('');
  const [who, setWho] = useState('');
  const [whoId, setWhoId] = useState<string | undefined>(undefined);
  const [how, setHow] = useState<string>('Visita presencial no lar');
  const [customHow, setCustomHow] = useState('');
  const [when, setWhen] = useState<string>('Até o próximo domingo');
  const [customDate, setCustomDate] = useState('');
  const [whoFollowsUp, setWhoFollowsUp] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | undefined>(undefined);
  const [relatedPersonName, setRelatedPersonName] = useState('');
  const [relatedCategory, setRelatedCategory] = useState<'amigo' | 'novo_membro' | 'retornando' | 'geral'>('geral');
  const [notes, setNotes] = useState('');

  const isPersonLocked = Boolean(initialData?.relatedPersonId);

  const activePerson = useMemo(() => {
    const targetId = selectedPersonId || initialData?.relatedPersonId;
    if (!targetId) return undefined;
    return eligiblePeople.find(p => p.id === targetId);
  }, [eligiblePeople, selectedPersonId, initialData?.relatedPersonId]);

  const personLang = useMemo(
    () => resolvePersonLanguage(activePerson),
    [activePerson]
  );

  // Ações sugeridas contextualmente baseadas no tópico, nome e perfil (gênero/idade)
  const displayedSuggestedActions = useMemo(() => {
    const base = getContextualActionSuggestions(
      initialData?.topicKey,
      initialData?.relatedPersonName || relatedPersonName,
      activePerson ? { gender: activePerson.gender, ageGroup: activePerson.ageGroup } : undefined
    );
    const result: string[] = [];
    const seen = new Set<string>();

    const initialWhatTrimmed = initialData?.what?.trim();
    if (initialWhatTrimmed && initialWhatTrimmed !== 'Outro') {
      const lowerInit = initialWhatTrimmed.toLowerCase();
      const matchedInBase = base.find(b => b.trim().toLowerCase() === lowerInit);
      if (!matchedInBase) {
        result.push(initialWhatTrimmed);
        seen.add(lowerInit);
      }
    }

    for (const item of base) {
      const trimmed = item.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    }

    return result;
  }, [initialData?.topicKey, initialData?.what, initialData?.relatedPersonName, relatedPersonName, activePerson]);

  // Opções de "Como" contextuais baseadas na ação atual
  const suggestedHowOptions = useMemo(() => {
    return getContextualHowSuggestions(what === 'Outro' ? customWhat : what);
  }, [what, customWhat]);

  // Opções para o campo "Quem é o responsável" (sem duplicar Líder da Missão da Ala / Obra Missionária)
  const whoOptions = useMemo(() => {
    const hasUnitMissionLeader = availableParticipants.some(p => {
      const t = (p.callingTitle || '').toLowerCase();
      return t.includes('missão da ala') || t.includes('missao da ala') || t.includes('obra missionária') || t.includes('obra missionaria');
    });

    const rawOptions = [
      ...availableParticipants.map(p => ({
        value: p.name,
        label: p.callingTitle ? `${p.name} (${p.callingTitle})` : p.name,
      })),
      { value: 'Missionários de Tempo Integral', label: 'Missionários de Tempo Integral' },
      ...(hasUnitMissionLeader
        ? []
        : [{ value: 'Líder de Missão da Ala', label: 'Líder de Missão da Ala' }]),
      { value: 'Missionários da Ala', label: 'Missionários da Ala' },
      { value: 'Bispado (Agendamento / Entrevista)', label: 'Bispado (Agendamento / Entrevista)' },
      { value: 'Presidência do Quórum de Élderes', label: 'Presidência do Quórum de Élderes' },
      { value: 'Presidência da Sociedade de Socorro', label: 'Presidência da Sociedade de Socorro' },
      {
        value: 'Líder / Consultor de Templo e História da Família',
        label: 'Líder / Consultor de Templo e História da Família',
      },
      { value: 'Secretário da Ala (Registros / NRM)', label: 'Secretário da Ala (Registros / NRM)' },
      { value: 'Presidência da Primária', label: 'Presidência da Primária' },
      { value: 'Liderança dos Rapazes / Quórum do Sacerdócio Aarônico', label: 'Liderança dos Rapazes / Quórum do Sacerdócio Aarônico' },
      { value: 'Presidência das Moças', label: 'Presidência das Moças' },
      { value: 'Liderança do Seminário', label: 'Liderança do Seminário' },
      { value: 'Representante do Instituto', label: 'Representante do Instituto' },
      { value: personLang.ministeringTitle, label: personLang.ministeringTitle },
      { value: 'Sumo Conselheiro designado', label: 'Sumo Conselheiro designado' },
    ];

    const seen = new Set<string>();
    const unique: Array<{ value: string; label: string }> = [];

    for (const opt of rawOptions) {
      const key = opt.value.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(opt);
      }
    }

    unique.push({ value: 'Outro', label: 'Outro responsável...' });
    return unique;
  }, [availableParticipants, personLang.ministeringTitle]);

  // Opções para o campo "Quem fará o acompanhamento"
  const whoFollowsUpOptions = useMemo(() => {
    const hasUnitMissionLeader = availableParticipants.some(p => {
      const t = (p.callingTitle || '').toLowerCase();
      return t.includes('missão da ala') || t.includes('missao da ala') || t.includes('obra missionária') || t.includes('obra missionaria');
    });

    const rawOptions = [
      ...availableParticipants.map(p => ({
        value: p.name,
        label: p.callingTitle ? `${p.name} (${p.callingTitle})` : p.name,
      })),
      ...(hasUnitMissionLeader
        ? []
        : [{ value: 'Líder de Missão da Ala', label: 'Líder de Missão da Ala' }]),
      { value: 'Sumo Conselheiro designado', label: 'Sumo Conselheiro designado' },
      { value: 'Presidência do Quórum de Élderes', label: 'Presidência do Quórum de Élderes' },
      { value: 'Presidência da Sociedade de Socorro', label: 'Presidência da Sociedade de Socorro' },
    ];

    const seen = new Set<string>();
    const unique: Array<{ value: string; label: string }> = [];

    for (const opt of rawOptions) {
      const key = opt.value.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(opt);
      }
    }

    return unique;
  }, [availableParticipants]);

  const categoryEligiblePeople = useMemo(() => {
    if (relatedCategory === 'geral') return [];
    return eligiblePeople.filter(p => p.category === relatedCategory);
  }, [eligiblePeople, relatedCategory]);

  useEffect(() => {
    const defaultWho = whoOptions[0]?.value || '';
    const defaultFollowUp = whoFollowsUpOptions[0]?.value || '';
    const targetPerson = initialData?.relatedPersonId
      ? eligiblePeople.find(p => p.id === initialData.relatedPersonId)
      : undefined;
    const initLang = resolvePersonLanguage(targetPerson);
    const initialBaseActions = getContextualActionSuggestions(
      initialData?.topicKey,
      initialData?.relatedPersonName,
      targetPerson ? { gender: targetPerson.gender, ageGroup: targetPerson.ageGroup } : undefined
    );

    if (initialData) {
      let resolvedWhat = '';
      if (initialData.what && initialData.what.trim() && initialData.what.trim() !== 'Outro') {
        const trimmedInit = initialData.what.trim();
        const lowerInit = trimmedInit.toLowerCase();
        const matchedInBase = initialBaseActions.find(b => b.trim().toLowerCase() === lowerInit);
        resolvedWhat = matchedInBase ? matchedInBase.trim() : trimmedInit;
        setWhat(resolvedWhat);
        setCustomWhat('');
      } else if (initialData.what?.trim() === 'Outro') {
        setWhat('Outro');
        setCustomWhat('');
      } else if (initialBaseActions.length > 0) {
        resolvedWhat = initialBaseActions[0];
        setWhat(initialBaseActions[0]);
        setCustomWhat('');
      } else {
        setWhat('Outro');
        setCustomWhat('');
      }

      if (initialData.who) {
        setWho(initialData.who);
        setWhoId(initialData.whoId);
      } else {
        const lowerWhat = (initialData.what || initialBaseActions[0] || '').toLowerCase();
        if (lowerWhat.includes('seminário') || lowerWhat.includes('seminario')) {
          setWho('Liderança do Seminário');
        } else if (lowerWhat.includes('instituto')) {
          setWho('Representante do Instituto');
        } else if (lowerWhat.includes('sumo')) {
          setWho('Sumo Conselheiro designado');
        } else if (lowerWhat.includes('bispado') || lowerWhat.includes('bispo') || lowerWhat.includes('dízimo') || lowerWhat.includes('dizimo')) {
          setWho('Bispado (Agendamento / Entrevista)');
        } else if (lowerWhat.includes('familysearch') || lowerWhat.includes('cartão') || lowerWhat.includes('cartao') || lowerWhat.includes('história da família') || lowerWhat.includes('historia da familia')) {
          setWho('Líder / Consultor de Templo e História da Família');
        } else if (lowerWhat.includes('nrm') || lowerWhat.includes('secretário') || lowerWhat.includes('secretario')) {
          setWho('Secretário da Ala (Registros / NRM)');
        } else if (lowerWhat.includes('primária') || lowerWhat.includes('primaria')) {
          setWho('Presidência da Primária');
        } else if (lowerWhat.includes('rapazes') || lowerWhat.includes('diácon') || lowerWhat.includes('mestre') || lowerWhat.includes('sacerdote')) {
          setWho('Liderança dos Rapazes / Quórum do Sacerdócio Aarônico');
        } else if (lowerWhat.includes('moças') || lowerWhat.includes('mocas')) {
          setWho('Presidência das Moças');
        } else if (lowerWhat.includes('ministrador')) {
          setWho(initLang.ministeringTitle);
        } else if (lowerWhat.includes('sociedade de socorro')) {
          setWho('Presidência da Sociedade de Socorro');
        } else if (lowerWhat.includes('élderes') || lowerWhat.includes('elderes')) {
          setWho('Presidência do Quórum de Élderes');
        } else if (lowerWhat.includes('missionários') || lowerWhat.includes('missionarios') || lowerWhat.includes('lição') || lowerWhat.includes('licao')) {
          setWho('Missionários de Tempo Integral');
        } else {
          setWho(defaultWho);
        }
        setWhoId(undefined);
      }

      const initialSuggestedHowOptions = getContextualHowSuggestions(resolvedWhat);
      const initialHow = initialData.how || (initialSuggestedHowOptions[0] || 'Visita presencial no lar');
      setHow(initialHow);
      setCustomHow('');

      setWhen(initialData.when || 'Até o próximo domingo');
      setCustomDate('');
      setWhoFollowsUp(initialData.whoFollowsUp || defaultFollowUp);
      setSelectedPersonId(initialData.relatedPersonId);
      setRelatedPersonName(initialData.relatedPersonName || '');
      setRelatedCategory(initialData.relatedCategory || 'geral');
      setNotes(initialData.notes || '');
    } else {
      const initialWhat = initialBaseActions[0] || '';
      const initialSuggestedHowOptions = getContextualHowSuggestions(initialWhat);
      setWhat(initialWhat);
      setCustomWhat('');
      setWho(defaultWho);
      setWhoId(undefined);
      setHow(initialSuggestedHowOptions[0] || 'Visita presencial no lar');
      setCustomHow('');
      setWhen('Até o próximo domingo');
      setCustomDate('');
      setWhoFollowsUp(defaultFollowUp);
      setSelectedPersonId(undefined);
      setRelatedPersonName('');
      setRelatedCategory('geral');
      setNotes('');
    }
  }, [initialData, whoOptions, whoFollowsUpOptions, isOpen, eligiblePeople]);

  const handleSelectAction = (actionChoice: string) => {
    setWhat(actionChoice);
    setCustomWhat('');

    const howOpts = getContextualHowSuggestions(actionChoice);
    if (howOpts.length > 0 && !customHow) {
      setHow(howOpts[0]);
    }

    const lower = actionChoice.toLowerCase();
    if (lower.includes('seminário') || lower.includes('seminario')) {
      setWho('Liderança do Seminário');
      setWhoId(undefined);
    } else if (lower.includes('instituto')) {
      setWho('Representante do Instituto');
      setWhoId(undefined);
    } else if (lower.includes('sumo') && who !== 'Sumo Conselheiro designado') {
      setWho('Sumo Conselheiro designado');
      setWhoId(undefined);
    } else if (lower.includes('bispado') || lower.includes('bispo') || lower.includes('dízimo') || lower.includes('dizimo')) {
      setWho('Bispado (Agendamento / Entrevista)');
      setWhoId(undefined);
    } else if (
      lower.includes('familysearch') ||
      lower.includes('cartão') ||
      lower.includes('cartao') ||
      lower.includes('história da família') ||
      lower.includes('historia da familia')
    ) {
      setWho('Líder / Consultor de Templo e História da Família');
      setWhoId(undefined);
    } else if (lower.includes('nrm') || lower.includes('secretário') || lower.includes('secretario')) {
      setWho('Secretário da Ala (Registros / NRM)');
      setWhoId(undefined);
    } else if (lower.includes('sociedade de socorro') && who !== 'Presidência da Sociedade de Socorro') {
      setWho('Presidência da Sociedade de Socorro');
      setWhoId(undefined);
    } else if ((lower.includes('élderes') || lower.includes('elderes')) && who !== 'Presidência do Quórum de Élderes') {
      setWho('Presidência do Quórum de Élderes');
      setWhoId(undefined);
    } else if (lower.includes('missionários de tempo integral') && who !== 'Missionários de Tempo Integral') {
      setWho('Missionários de Tempo Integral');
      setWhoId(undefined);
    }
  };

  const handleSave = () => {
    const finalWhat = what === 'Outro' ? customWhat.trim() : what.trim();
    const finalWho = who.trim();
    const finalHow = how === 'Outro' ? customHow.trim() : how.trim();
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
      id: initialData?.id || generateId(),
      topicKey: initialData?.topicKey,
      what: finalWhat,
      who: finalWho,
      whoId,
      how: finalHow || undefined,
      when: finalWhen || 'Até o próximo domingo',
      whoFollowsUp: whoFollowsUp || undefined,
      relatedPersonId: selectedPersonId || initialData?.relatedPersonId,
      relatedPersonName: relatedPersonName.trim() || undefined,
      relatedCategory,
      status: initialData?.status || 'planned',
      outcome: initialData?.outcome,
      notes: notes.trim() || undefined,
    });

    toast.success(initialData?.id ? 'Designação atualizada!' : 'Designação registrada com sucesso!');
    onClose();
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={initialData?.id ? 'Editar Designação' : 'Adicionar Designação'}
      subtitle={
        isPersonLocked
          ? `Acompanhamento de ${relatedPersonName}`
          : 'Defina a ação, o responsável, como será feita e o prazo'
      }
      actions={
        <div className="w-full flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <SecondaryButton
            onClick={onClose}
            className="w-full sm:w-auto text-xs min-h-[44px] justify-center"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            onClick={handleSave}
            iconLeft="check"
            className="w-full sm:w-auto text-xs sm:text-sm font-bold min-h-[44px] justify-center shadow-xs"
          >
            {initialData?.id ? 'Salvar Alterações' : 'Salvar Designação'}
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Bloco de Pessoa / Finalidade da Ação */}
        {isPersonLocked ? (
          <div className="bg-primary-container border border-primary/25 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="person" size={18} />
              </span>
              <div className="min-w-0">
                <span className="text-xs font-bold text-on-primary-container block">
                  Acompanhamento de
                </span>
                <span className="font-bold text-on-surface text-sm truncate block">{relatedPersonName}</span>
              </div>
            </div>
            <StatusChip
              size="sm"
              variant={
                relatedCategory === 'amigo'
                  ? 'friend'
                  : relatedCategory === 'novo_membro'
                    ? 'new-member'
                    : 'attention'
              }
              label={
                relatedCategory === 'amigo'
                  ? 'Amigo da Igreja'
                  : relatedCategory === 'novo_membro'
                    ? 'Recém-Batizado'
                    : 'Apoio e Retorno'
              }
            />
          </div>
        ) : (
          <div className="space-y-2 p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/30">
            <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
              Finalidade da Ação
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'geral', label: 'Ação Geral', icon: 'hub' },
                { key: 'amigo', label: 'Amigo da Igreja', icon: 'favorite' },
                { key: 'novo_membro', label: 'Recém-Batizado', icon: 'water_drop' },
                { key: 'retornando', label: 'Apoio / Retorno', icon: 'volunteer_activism' },
              ].map(cat => {
                const isSelected = relatedCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setRelatedCategory(cat.key as any);
                      if (cat.key === 'geral') {
                        setSelectedPersonId(undefined);
                        setRelatedPersonName('');
                      }
                    }}
                    className={`p-2 min-h-[52px] rounded-xl border text-center transition flex flex-col items-center justify-center gap-1 cursor-pointer select-none active:scale-95 ${isSelected
                        ? 'bg-primary-container border-primary text-on-primary-container font-bold'
                        : 'bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface'
                      }`}
                  >
                    <MaterialSymbol name={cat.icon} size={18} />
                    <span className="text-xs leading-tight">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {relatedCategory !== 'geral' && categoryEligiblePeople.length > 0 && (
              <div className="pt-1.5 space-y-1">
                <Select
                  label="Selecione a pessoa relacionada"
                  value={selectedPersonId || ''}
                  onChange={e => {
                    const pId = e.target.value;
                    setSelectedPersonId(pId);
                    const found = categoryEligiblePeople.find(p => p.id === pId);
                    if (found) {
                      setRelatedPersonName(found.fullName);
                    } else {
                      setRelatedPersonName('');
                    }
                  }}
                  options={[
                    { value: '', label: '-- Selecionar pessoa --' },
                    ...categoryEligiblePeople.map(p => ({
                      value: p.id,
                      label: p.fullName,
                    })),
                  ]}
                />
              </div>
            )}
          </div>
        )}

        {/* 1. O que será realizado (Ação) */}
        <div className="space-y-2">
          <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            1. O que será realizado? *
          </span>
          <div className="flex flex-wrap gap-2">
            {displayedSuggestedActions.map(action => {
              const isSel = what === action;
              return (
                <button
                  key={action}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => handleSelectAction(action)}
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer text-left select-none active:scale-95 ${isSel
                      ? 'bg-primary text-on-primary border-primary shadow-2xs font-bold'
                      : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                    }`}
                >
                  {isSel && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                  <span>{action}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={what === 'Outro'}
              onClick={() => {
                setWhat('Outro');
                if (!customWhat && what && what !== 'Outro') {
                  setCustomWhat(what);
                }
              }}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${what === 'Outro'
                  ? 'bg-primary text-on-primary border-primary shadow-2xs font-bold'
                  : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                }`}
            >
              <MaterialSymbol name="edit" size={15} className="shrink-0" />
              <span>Outra ação personalizada</span>
            </button>
          </div>

          {what === 'Outro' && (
            <div className="pt-1">
              <Input
                placeholder="Descreva a ação a ser realizada..."
                value={customWhat}
                onChange={e => setCustomWhat(e.target.value)}
                autoFocus
              />
            </div>
          )}
        </div>

        {/* 2. Quem é o responsável (busca por membro, chamado ou atalho) */}
        <ResponsibleSearchPicker
          label="2. Quem é o responsável? *"
          value={who}
          selectedMemberId={whoId}
          onChange={(nextName, nextId) => {
            setWho(nextName);
            setWhoId(nextId);
          }}
          quickParticipants={availableParticipants}
          directory={responsibleDirectory}
          standardRoles={whoOptions.filter(o => o.value !== 'Outro').map(o => o.value)}
          placeholder="Buscar membro da ala, chamado ou digitar responsável..."
        />

        {/* 3. Como será realizado */}
        <div className="space-y-2">
          <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            3. Como será realizado?
          </span>
          <div className="flex flex-wrap gap-2">
            {suggestedHowOptions.map(item => {
              const isSel = how === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => setHow(item)}
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${isSel
                      ? 'bg-primary-container text-on-primary-container border-primary font-bold shadow-2xs'
                      : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                    }`}
                >
                  {isSel && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                  <span>{item}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={how === 'Outro'}
              onClick={() => setHow('Outro')}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${how === 'Outro'
                  ? 'bg-primary-container text-on-primary-container border-primary font-bold shadow-2xs'
                  : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                }`}
            >
              <span>Outro modo</span>
            </button>
          </div>
          {how === 'Outro' && (
            <Input
              placeholder="Como será executado..."
              value={customHow}
              onChange={e => setCustomHow(e.target.value)}
              className="mt-1.5"
            />
          )}
        </div>

        {/* 4. Quando será concluído (Prazo) */}
        <div className="space-y-2">
          <span className="font-bold text-on-surface block text-xs uppercase tracking-wider">
            4. Quando será concluído? (Prazo)
          </span>
          <div className="flex flex-wrap gap-2">
            {QUICK_WHEN_SUGGESTIONS.map(item => {
              const isSel = when === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => setWhen(item)}
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${isSel
                      ? 'bg-primary-container text-on-primary-container border-primary font-bold shadow-2xs'
                      : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                    }`}
                >
                  {isSel && <MaterialSymbol name="check" size={15} className="shrink-0" />}
                  <span>{item}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={when === 'Data personalizada'}
              onClick={() => setWhen('Data personalizada')}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[44px] rounded-xl border font-semibold transition cursor-pointer select-none active:scale-95 ${when === 'Data personalizada'
                  ? 'bg-primary-container text-on-primary-container border-primary font-bold shadow-2xs'
                  : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                }`}
            >
              <MaterialSymbol name="calendar_month" size={16} className="shrink-0" />
              <span>Escolher data</span>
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
        <ResponsibleSearchPicker
          label="5. Quem fará o acompanhamento?"
          value={whoFollowsUp}
          onChange={nextName => setWhoFollowsUp(nextName)}
          quickParticipants={availableParticipants}
          directory={responsibleDirectory}
          standardRoles={whoFollowsUpOptions.map(o => o.value)}
          placeholder="Buscar quem acompanhará ou deixar padrão..."
          allowClear
        />

        {/* 6. Anotações opcionais */}
        <TextArea
          label="Anotações práticas breves (opcional)"
          rows={2}
          placeholder="Detalhes ou encaminhamentos administrativos..."
          value={notes}
          onChange={e => setNotes(e.target.value)}
        />
      </div>
    </AppBottomSheet>
  );
}

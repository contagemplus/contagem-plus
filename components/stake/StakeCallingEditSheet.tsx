'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AppBottomSheet,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  MaterialSymbol,
  Card,
} from '@/components/design-system';
import { StakeMemberAutocomplete } from './stake-member-autocomplete';
import { CallingAutocomplete } from '@/components/unit/calling-autocomplete';
import { Member, Unit, UnitCalling } from '@/lib/types';
import { generateId } from '@/lib/utils/id';
import { formatBrazilianPersonName, formatCallingTitle } from '@/lib/utils/name-formatting';
import {
  adjustCallingTitleGender,
} from '@/lib/services/callings';
import {
  OFFICIAL_STAKE_CALLING_TEMPLATES,
  getStakeOrganizationIcon,
} from '@/lib/services/stake-leadership-callings';

interface StakeCallingEditSheetProps {
  isOpen: boolean;
  onClose: () => void;
  calling: UnitCalling | null;
  mode: 'edit' | 'create';
  allCallings: UnitCalling[];
  allMembers: Member[];
  units: Unit[];
  stakeId: string;
  onSave: (calling: UnitCalling, insertBelowCallingId?: string) => void;
  onDelete?: (callingId: string) => void;
}

function normLookup(val?: string): string {
  return (val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function StakeCallingEditSheet({
  isOpen,
  onClose,
  calling,
  mode,
  allCallings,
  allMembers,
  units,
  stakeId,
  onSave,
  onDelete,
}: StakeCallingEditSheetProps) {
  const [topic, setTopic] = useState('');
  const [customTopicName, setCustomTopicName] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [customSubtopicName, setCustomSubtopicName] = useState('');
  const [title, setTitle] = useState('');
  const [insertBelowCalling, setInsertBelowCalling] = useState<UnitCalling | null>(null);

  const [memberId, setMemberId] = useState<string | undefined>(undefined);
  const [memberName, setMemberName] = useState('');
  const [memberUnitId, setMemberUnitId] = useState<string | undefined>(undefined);
  const [memberUnitName, setMemberUnitName] = useState<string | undefined>(undefined);
  const [memberGender, setMemberGender] = useState<'M' | 'F' | undefined>(undefined);
  const [dateAssigned, setDateAssigned] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lista de tópicos disponíveis da Estaca (deduplicados sem diferenciar maiúsculas/minúsculas)
  const availableTopics = useMemo(() => {
    const byNorm = new Map<string, string>();
    for (const t of OFFICIAL_STAKE_CALLING_TEMPLATES) {
      const key = normLookup(t.topic);
      if (!byNorm.has(key)) byNorm.set(key, t.topic);
    }
    for (const c of allCallings) {
      if (c.organization) {
        const key = normLookup(c.organization);
        if (!byNorm.has(key)) byNorm.set(key, c.organization);
      }
    }
    return Array.from(byNorm.values());
  }, [allCallings]);

  // Lista de subtópicos para o tópico atual (deduplicados sem diferenciar maiúsculas/minúsculas)
  const availableSubtopics = useMemo(() => {
    const activeTopic = topic === '__novo__' ? customTopicName : topic;
    const normActiveTopic = normLookup(activeTopic);
    const byNorm = new Map<string, string>();
    for (const t of OFFICIAL_STAKE_CALLING_TEMPLATES) {
      if (normLookup(t.topic) === normActiveTopic && t.subtopic) {
        const key = normLookup(t.subtopic);
        if (!byNorm.has(key)) byNorm.set(key, t.subtopic);
      }
    }
    for (const c of allCallings) {
      if (normLookup(c.organization) === normActiveTopic && c.subtopic) {
        const key = normLookup(c.subtopic);
        if (!byNorm.has(key)) byNorm.set(key, c.subtopic);
      }
    }
    return Array.from(byNorm.values());
  }, [topic, customTopicName, allCallings]);

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && calling) {
        const rawOrg = calling.organization || 'Sociedade de Socorro';
        const matchedTopic =
          availableTopics.find((t) => normLookup(t) === normLookup(rawOrg)) || rawOrg;
        const topicSubsByNorm = new Map<string, string>();
        for (const t of OFFICIAL_STAKE_CALLING_TEMPLATES) {
          if (normLookup(t.topic) === normLookup(matchedTopic) && t.subtopic) {
            const key = normLookup(t.subtopic);
            if (!topicSubsByNorm.has(key)) topicSubsByNorm.set(key, t.subtopic);
          }
        }
        const matchedSubtopic = calling.subtopic
          ? topicSubsByNorm.get(normLookup(calling.subtopic)) || calling.subtopic
          : '';
        setTopic(matchedTopic);
        setCustomTopicName('');
        setSubtopic(matchedSubtopic);
        setCustomSubtopicName('');
        setTitle(calling.title);
        setInsertBelowCalling(null);
        setMemberId(calling.memberId);
        setMemberName(calling.memberName || '');
        setMemberUnitId(calling.memberUnitId);
        setMemberUnitName(calling.memberUnitName);
        setDateAssigned(calling.dateAssigned ? calling.dateAssigned.slice(0, 10) : '');

        if (calling.memberId) {
          const m = allMembers.find((item) => item.id === calling.memberId);
          setMemberGender(m?.gender as 'M' | 'F' | undefined);
          if (m?.unitId && !calling.memberUnitName) {
            const u = units.find((item) => item.id === m.unitId);
            setMemberUnitName(u?.name);
          }
        } else {
          setMemberGender(undefined);
        }
      } else {
        // Create mode
        const defaultTopic = availableTopics[0] || 'Sociedade de Socorro';
        setTopic(defaultTopic);
        setCustomTopicName('');
        setSubtopic('');
        setCustomSubtopicName('');
        setTitle('');
        setInsertBelowCalling(null);
        setMemberId(undefined);
        setMemberName('');
        setMemberUnitId(undefined);
        setMemberUnitName(undefined);
        setMemberGender(undefined);
        setDateAssigned('');
      }
      setError(null);
    }
  }, [isOpen, calling, mode, availableTopics, allMembers, units]);

  const handleMemberChange = (
    name: string,
    id?: string,
    unitId?: string,
    unitName?: string,
    gender?: string
  ) => {
    setMemberName(name);
    setMemberId(id);
    setMemberUnitId(unitId);
    setMemberUnitName(unitName);
    setMemberGender(gender === 'F' ? 'F' : gender === 'M' ? 'M' : undefined);
  };

  const handleSelectExistingCalling = (existing: UnitCalling) => {
    setInsertBelowCalling(existing);
    if (existing.organization) {
      setTopic(existing.organization);
    }
    setSubtopic(existing.subtopic || '');
  };

  const finalTopic = formatCallingTitle(topic === '__novo__' ? customTopicName : topic);
  const finalSubtopic = formatCallingTitle(subtopic === '__novo__' ? customSubtopicName : subtopic);

  // Título ajustado com gênero para visualização em tempo real
  const genderAdjustedTitle = useMemo(() => {
    if (!title) return '';
    return adjustCallingTitleGender(title, memberGender);
  }, [title, memberGender]);

  const handleSave = () => {
    if (!finalTopic) {
      setError('Por favor, selecione ou informe o Tópico.');
      return;
    }

    const finalTitle = formatCallingTitle(title);
    if (!finalTitle) {
      setError('Por favor, informe o nome do chamado.');
      return;
    }

    setIsSubmitting(true);
    const now = new Date().toISOString();
    const formattedMemberName = formatBrazilianPersonName(memberName);

    const savedCalling: UnitCalling = {
      id: calling?.id || `sc_${stakeId}_${generateId()}`,
      unitId: stakeId,
      organization: finalTopic,
      subtopic: finalSubtopic || undefined,
      title: finalTitle,
      memberId: formattedMemberName ? memberId : undefined,
      memberName: formattedMemberName ? formattedMemberName : undefined,
      memberUnitId: formattedMemberName ? memberUnitId : undefined,
      memberUnitName: formattedMemberName ? memberUnitName : undefined,
      dateAssigned: dateAssigned ? dateAssigned : undefined,
      order: calling?.order,
      // Se for create, é customizado (líder pode excluir). Se for edit, preserva isCustom (nunca promove oficial/undefined para custom).
      isCustom: mode === 'create' ? true : Boolean(calling?.isCustom),
      createdAt: calling?.createdAt || now,
      updatedAt: now,
    };

    try {
      onSave(savedCalling, insertBelowCalling?.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar chamado da Estaca.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!calling || !onDelete) return;
    if (confirm(`Tem certeza que deseja excluir o chamado personalizado "${calling.title}"?`)) {
      try {
        onDelete(calling.id);
        onClose();
      } catch (err: any) {
        setError(err?.message || 'Erro ao excluir chamado.');
      }
    }
  };

  const sheetTitle = mode === 'create' ? 'Novo Chamado da Estaca' : 'Editar Chamado da Estaca';
  const canDeleteCalling = mode === 'edit' && calling && calling.isCustom === true;

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={sheetTitle}
      actions={
        <div className="flex items-center justify-between w-full gap-3">
          {canDeleteCalling ? (
            <button
              type="button"
              onClick={handleDelete}
              className="text-xs sm:text-sm font-semibold text-error hover:text-error/80 px-2 py-2 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialSymbol name="delete" size={18} />
              <span>Excluir</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <SecondaryButton onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton onClick={handleSave} isLoading={isSubmitting}>
              Salvar
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {error && (
          <div className="p-3 rounded-xl bg-error-container/30 border border-error-container text-error text-sm flex items-center gap-2">
            <MaterialSymbol name="error" size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 1. SELEÇÃO DE TÓPICO */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Tópico da Estaca <span className="text-error">*</span>
          </label>
          <Select
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setSubtopic('');
            }}
          >
            {availableTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            <option value="__novo__">+ Criar outro tópico...</option>
          </Select>

          {topic === '__novo__' && (
            <Input
              label="Nome do novo tópico"
              placeholder="Ex: Jovens Adultos, Atividades, etc."
              value={customTopicName}
              onChange={(e) => setCustomTopicName(e.target.value)}
              onBlur={() => {
                if (customTopicName.trim()) {
                  setCustomTopicName(formatCallingTitle(customTopicName));
                }
              }}
              className="mt-1"
            />
          )}
        </div>

        {/* 2. SELEÇÃO DE SUBTÓPICO */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Subtópico <span className="text-xs font-normal text-on-surface-variant">(Opcional)</span>
          </label>
          <Select
            value={subtopic}
            onChange={(e) => setSubtopic(e.target.value)}
          >
            <option value="">Sem subtópico (Geral)</option>
            {availableSubtopics.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="__novo__">+ Criar outro subtópico...</option>
          </Select>

          {subtopic === '__novo__' && (
            <Input
              label="Nome do novo subtópico"
              placeholder="Ex: Secretárias, Serviço, etc."
              value={customSubtopicName}
              onChange={(e) => setCustomSubtopicName(e.target.value)}
              onBlur={() => {
                if (customSubtopicName.trim()) {
                  setCustomSubtopicName(formatCallingTitle(customSubtopicName));
                }
              }}
              className="mt-1"
            />
          )}
        </div>

        {/* 3. NOME DO CHAMADO */}
        <div className="flex flex-col gap-1">
          <CallingAutocomplete
            label="Nome do Chamado *"
            value={title}
            onChange={(v) => {
              setTitle(v);
              setInsertBelowCalling(null);
            }}
            onSelectExisting={handleSelectExistingCalling}
            callings={allCallings}
            selectedTopic={finalTopic}
            selectedSubtopic={finalSubtopic}
            placeholder="Ex: Presidente, Especialista de Armazenamento..."
            onBlur={() => {
              if (title.trim()) {
                setTitle(formatCallingTitle(title));
              }
            }}
          />

          {insertBelowCalling ? (
            <div className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 text-primary rounded-xl text-xs font-medium mt-1">
              <MaterialSymbol name="format_line_spacing" size={16} className="shrink-0" />
              <span>
                O novo chamado será inserido logo abaixo de: <strong>{insertBelowCalling.title}</strong>
              </span>
            </div>
          ) : mode === 'create' && title.trim() ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-low text-on-surface-variant rounded-xl text-xs mt-1">
              <MaterialSymbol name="south" size={14} className="shrink-0" />
              <span>Será adicionado ao final do {finalSubtopic ? 'subtópico' : 'tópico'}.</span>
            </div>
          ) : null}
        </div>

        {/* 4. PESSOA DESIGNADA (PESQUISA EM TODAS AS UNIDADES DA ESTACA) */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/30">
          <label className="text-sm font-semibold text-on-surface">
            Pessoa Designada
          </label>
          <StakeMemberAutocomplete
            value={memberName}
            selectedUnitName={memberUnitName}
            onChange={handleMemberChange}
            allMembers={allMembers}
            units={units}
            placeholder="Digite o nome do membro (busca em todas as unidades)..."
          />

          {/* Ajuste de Gênero Visual */}
          {memberName && genderAdjustedTitle && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-surface-container border border-outline-variant/40 text-xs">
              <MaterialSymbol
                name={memberGender === 'F' ? 'female' : memberGender === 'M' ? 'male' : 'person'}
                size={18}
                className={memberGender === 'F' ? 'text-pink-600' : 'text-blue-600'}
              />
              <div className="flex flex-col">
                <span className="font-semibold text-on-surface">
                  Ajustado ao gênero: {genderAdjustedTitle}
                </span>
                <span className="text-on-surface-variant text-[11px]">
                  {memberGender === 'F'
                    ? 'Gênero Feminino'
                    : memberGender === 'M'
                    ? 'Gênero Masculino'
                    : 'Gênero neutro'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 5. DATA DA DESIGNAÇÃO */}
        {memberName.trim() && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">
              Data do Apoio / Designação
            </label>
            <Input
              type="date"
              value={dateAssigned}
              onChange={(e) => setDateAssigned(e.target.value)}
              className="w-full"
            />
          </div>
        )}

        {/* 6. AVISOS DE CHAMADOS OFICIAIS vs PERSONALIZADOS */}
        {mode === 'edit' && calling && !calling.isCustom && (
          <div className="p-3 bg-surface-container-low rounded-xl text-xs text-on-surface-variant flex items-center gap-2 mt-2">
            <MaterialSymbol name="verified" size={18} className="text-primary shrink-0" />
            <span>
              <strong>Chamado oficial da Igreja:</strong> Não pode ser excluído, mas você pode alterar ou remover a pessoa designada a qualquer momento.
            </span>
          </div>
        )}

        {calling?.isCustom && mode === 'edit' && (
          <div className="p-2.5 bg-warning-container text-on-warning-container border border-warning-border rounded-xl text-xs flex items-center gap-1.5">
            <MaterialSymbol name="star" size={16} className="shrink-0" />
            <span>Chamado Personalizado: pode ser excluído pelo líder quando necessário.</span>
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
}

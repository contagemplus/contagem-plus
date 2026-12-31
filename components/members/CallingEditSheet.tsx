'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  AppBottomSheet, 
  PrimaryButton, 
  SecondaryButton, 
  Input, 
  Select,
  MaterialSymbol,
  Card
} from '@/components/design-system';
import { MemberAutocomplete } from '@/components/unit/member-autocomplete';
import { CallingAutocomplete, type CallingSuggestionItem } from '@/components/unit/calling-autocomplete';
import { Member, UnitCalling } from '@/lib/types';
import { generateId } from '@/lib/utils/id';
import { formatBrazilianPersonName, formatCallingTitle } from '@/lib/utils/name-formatting';
import { 
  getOrganizationIcon,
  getAvailableTopics,
  getAvailableSubtopicsForTopic,
  adjustCallingTitleGender,
  formatCallingTextForUnit,
  isSumoCallingTopic,
  resolveCanonicalCallingSubtopic,
} from '@/lib/services/callings';

interface CallingEditSheetProps {
  isOpen: boolean;
  onClose: () => void;
  calling: UnitCalling | null;
  mode: 'edit' | 'create';
  unitMembers: Member[];
  allCallings: UnitCalling[];
  unitId: string;
  isRamo?: boolean;
  onSave: (calling: UnitCalling, insertBelowCallingId?: string) => void;
  onDelete?: (callingId: string) => void;
}

export function CallingEditSheet({
  isOpen,
  onClose,
  calling,
  mode,
  unitMembers,
  allCallings,
  unitId,
  isRamo = false,
  onSave,
  onDelete
}: CallingEditSheetProps) {
  const [topic, setTopic] = useState('');
  const [customTopicName, setCustomTopicName] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [customSubtopicName, setCustomSubtopicName] = useState('');
  const [title, setTitle] = useState('');
  const [insertBelowCalling, setInsertBelowCalling] = useState<UnitCalling | null>(null);

  const [memberId, setMemberId] = useState<string | undefined>(undefined);
  const [memberName, setMemberName] = useState('');
  const [memberGender, setMemberGender] = useState<'M' | 'F' | undefined>(undefined);
  const [dateAssigned, setDateAssigned] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableTopics = useMemo(() => {
    return getAvailableTopics(allCallings, { excludeSumo: true });
  }, [allCallings]);

  const editableCallings = useMemo(() => {
    return allCallings.filter((c) => !isSumoCallingTopic(c.organization));
  }, [allCallings]);

  const availableSubtopics = useMemo(() => {
    const activeTopic = topic === '__novo__' ? customTopicName : topic;
    return getAvailableSubtopicsForTopic(activeTopic, editableCallings);
  }, [topic, customTopicName, editableCallings]);

  useEffect(() => {
    if (isOpen) {
      const norm = (val?: string) =>
        (val || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ');

      if (mode === 'edit' && calling) {
        const matchedTopic =
          availableTopics.find((t) => norm(t) === norm(calling.organization)) ||
          calling.organization;
        const topicSubtopics = getAvailableSubtopicsForTopic(matchedTopic, editableCallings);
        const matchedSubtopic = calling.subtopic
          ? topicSubtopics.find((s) => norm(s) === norm(calling.subtopic)) || calling.subtopic
          : '';
        setTopic(matchedTopic);
        setCustomTopicName('');
        setSubtopic(matchedSubtopic);
        setCustomSubtopicName('');
        setTitle(calling.title);
        setInsertBelowCalling(null);
        setMemberId(calling.memberId);
        setMemberName(calling.memberName || '');
        setDateAssigned(calling.dateAssigned ? calling.dateAssigned.slice(0, 10) : '');

        // Identifica gênero do membro atual se cadastrado
        if (calling.memberId) {
          const m = unitMembers.find(item => item.id === calling.memberId);
          setMemberGender(m?.gender as 'M' | 'F' | undefined);
        } else {
          setMemberGender(undefined);
        }
      } else {
        // Create mode
        const defaultTopic = availableTopics[0] || 'Bispado e Secretários';
        setTopic(defaultTopic);
        setCustomTopicName('');
        setSubtopic('');
        setCustomSubtopicName('');
        setTitle('');
        setInsertBelowCalling(null);
        setMemberId(undefined);
        setMemberName('');
        setMemberGender(undefined);
        setDateAssigned('');
      }
      setError(null);
    }
  }, [isOpen, calling, mode, availableTopics, editableCallings, unitMembers]);

  const handleMemberChange = (name: string, id?: string, gender?: string) => {
    setMemberName(name);
    setMemberId(id);
    setMemberGender(gender === 'F' ? 'F' : gender === 'M' ? 'M' : undefined);
  };

  const finalTopic = formatCallingTitle(topic === '__novo__' ? customTopicName : topic);
  const finalSubtopic = formatCallingTitle(subtopic === '__novo__' ? customSubtopicName : subtopic);

  const canonicalSubtopicInfo = useMemo(
    () => resolveCanonicalCallingSubtopic(finalTopic, title, isRamo),
    [finalTopic, title, isRamo]
  );

  const handleSelectSuggestion = (item: CallingSuggestionItem) => {
    const nextTopic = item.topic || finalTopic;
    if (item.topic) {
      setTopic(item.topic);
    }
    const inferred = resolveCanonicalCallingSubtopic(nextTopic, item.title, isRamo);
    const nextSub = item.subtopic || inferred.canonicalSubtopic || '';
    if (nextSub) {
      setSubtopic(nextSub);
      setCustomSubtopicName('');
    }
    setInsertBelowCalling(item.existingCalling ?? null);
    setError(null);
  };

  const handleSelectExistingCalling = (existing: UnitCalling) => {
    setInsertBelowCalling(existing);
    if (existing.organization) {
      setTopic(existing.organization);
    }
    const inferred = resolveCanonicalCallingSubtopic(
      existing.organization || finalTopic,
      existing.title,
      isRamo
    );
    setSubtopic(existing.subtopic || inferred.canonicalSubtopic || '');
  };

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

    if (isSumoCallingTopic(finalTopic)) {
      setError('Os membros do Sumo são sincronizados com a área da Estaca e não podem ser adicionados ou alterados nesta tela.');
      return;
    }

    const finalTitle = formatCallingTitle(title);
    if (!finalTitle) {
      setError('Por favor, informe o nome do chamado.');
      return;
    }

    const canonical = resolveCanonicalCallingSubtopic(finalTopic, finalTitle, isRamo);
    if (!finalSubtopic && canonical.canonicalSubtopic) {
      setSubtopic(canonical.canonicalSubtopic);
      setError(
        `O chamado "${finalTitle}" pertence ao subtópico "${canonical.canonicalSubtopic}" e não pode ser salvo sem subtópico.`
      );
      return;
    }
    if (!finalSubtopic && canonical.requiresSubtopic) {
      setError(`Selecione um subtópico para organizar o chamado "${finalTitle}".`);
      return;
    }

    const validInsertBelowId =
      insertBelowCalling &&
      (
        insertBelowCalling.subtopic ||
        resolveCanonicalCallingSubtopic(insertBelowCalling.organization, insertBelowCalling.title, isRamo).canonicalSubtopic ||
        ''
      ).toLowerCase() === (finalSubtopic || '').toLowerCase()
        ? insertBelowCalling.id
        : undefined;

    setIsSubmitting(true);
    const now = new Date().toISOString();
    const formattedMemberName = formatBrazilianPersonName(memberName);

    const isSameMember =
      mode === 'edit' &&
      Boolean(formattedMemberName) &&
      Boolean(
        (memberId && calling?.memberId === memberId) ||
          (!memberId &&
            calling?.memberName &&
            calling.memberName.trim().toLowerCase() === formattedMemberName.toLowerCase())
      );

    const isDynamicClassSubtopic =
      mode === 'edit' &&
      (finalTopic === 'Escola Dominical' || finalTopic === 'Primária') &&
      Boolean(finalSubtopic) &&
      (calling?.subtopic || '').trim().toLowerCase() === finalSubtopic.trim().toLowerCase();

    const savedCalling: UnitCalling = {
      id: calling?.id || `calling_${unitId}_${generateId()}`,
      unitId,
      organization: finalTopic,
      subtopic: finalSubtopic || undefined,
      title: finalTitle,
      memberId: formattedMemberName ? memberId : undefined,
      memberName: formattedMemberName ? formattedMemberName : undefined,
      designation:
        isSameMember || isDynamicClassSubtopic ? calling?.designation : undefined,
      dateAssigned: formattedMemberName && dateAssigned ? dateAssigned : undefined,
      order: calling?.order,
      // Se for create, é customizado (líder pode excluir). Se for edit, preserva isCustom (nunca promove oficial/undefined para custom).
      isCustom: mode === 'create' ? true : Boolean(calling?.isCustom),
      sameAsBispo: calling?.sameAsBispo ?? false,
      createdAt: calling?.createdAt || now,
      updatedAt: now,
    };

    try {
      onSave(savedCalling, validInsertBelowId);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar chamado.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!calling || !onDelete) return;
    if (confirm(`Tem certeza que deseja excluir o chamado "${calling.title}"?`)) {
      try {
        onDelete(calling.id);
        onClose();
      } catch (err: any) {
        setError(err?.message || 'Erro ao excluir chamado.');
      }
    }
  };

  const sheetTitle = mode === 'create' ? 'Novo Chamado' : 'Editar Chamado';
  const orgIcon = getOrganizationIcon(finalTopic);
  const isCallingLocked = calling?.sameAsBispo === true;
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
              className="text-xs sm:text-sm font-semibold text-error hover:text-error/80 px-2 py-2 transition-colors flex items-center gap-1.5"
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

        {/* Informação sobre chamado espelhado de Bispo */}
        {isCallingLocked && (
          <Card className="p-3.5 bg-primary-container/20 border border-primary-container/40">
            <div className="flex items-start gap-3">
              <MaterialSymbol name="info" size={20} className="text-primary shrink-0 mt-0.5" />
              <div className="text-xs text-on-surface leading-relaxed">
                <strong>Presidente do Quórum de Sacerdotes:</strong> Este chamado é preenchido automaticamente pelo 
                <strong> {isRamo ? 'Presidente do Ramo' : 'Bispo'}</strong>. Para alterar, altere a designação do 
                {isRamo ? ' Presidente do Ramo' : ' Bispo'} no tópico correspondente.
              </div>
            </div>
          </Card>
        )}

        {/* 1. SELEÇÃO DE TÓPICO */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Tópico (Organização) <span className="text-error">*</span>
          </label>
          <Select
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setSubtopic('');
            }}
            disabled={isCallingLocked}
          >
            {availableTopics.map((t) => (
              <option key={t} value={t}>
                {formatCallingTextForUnit(t, isRamo)}
              </option>
            ))}
            <option value="__novo__">+ Criar outro tópico...</option>
          </Select>

          {topic === '__novo__' && (
            <Input
              label="Nome do novo tópico"
              placeholder="Ex: Jovens, Dança, etc."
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
            Subtópico{' '}
            {canonicalSubtopicInfo.requiresSubtopic ? (
              <span className="text-error">*</span>
            ) : (
              <span className="text-xs font-normal text-on-surface-variant">(Opcional · ajuda a filtrar)</span>
            )}
          </label>
          <Select
            value={subtopic}
            onChange={(e) => {
              setSubtopic(e.target.value);
              setError(null);
            }}
            disabled={isCallingLocked}
          >
            <option value="" disabled={canonicalSubtopicInfo.requiresSubtopic}>
              {canonicalSubtopicInfo.requiresSubtopic
                ? 'Selecione um subtópico obrigatório...'
                : 'Todos / Sem subtópico (Geral)'}
            </option>
            {availableSubtopics.map((s) => (
              <option key={s} value={s}>
                {formatCallingTextForUnit(s, isRamo)}
              </option>
            ))}
            <option value="__novo__">+ Criar outro subtópico...</option>
          </Select>

          {canonicalSubtopicInfo.canonicalSubtopic && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-info-container text-on-info-container rounded-xl text-xs font-medium">
              <MaterialSymbol name="folder" size={16} className="shrink-0" />
              <span>
                Este chamado pertence ao subtópico{' '}
                <strong>{formatCallingTextForUnit(canonicalSubtopicInfo.canonicalSubtopic, isRamo)}</strong>.
              </span>
            </div>
          )}

          {subtopic === '__novo__' && (
            <Input
              label="Nome do novo subtópico"
              placeholder="Ex: Comitê de Música, Professores..."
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

        {/* 3. NOME DO CHAMADO (AUTOCOMPLETE ESTILO HINOS) */}
        <div className="flex flex-col gap-1">
          <CallingAutocomplete
            label="Nome do Chamado *"
            value={title}
            onChange={(v) => {
              setTitle(v);
              setInsertBelowCalling(null);
              const inferred = resolveCanonicalCallingSubtopic(finalTopic, v, isRamo);
              if (inferred.canonicalSubtopic && !subtopic) {
                setSubtopic(inferred.canonicalSubtopic);
                setCustomSubtopicName('');
              }
            }}
            onSelectSuggestion={handleSelectSuggestion}
            onSelectExisting={handleSelectExistingCalling}
            callings={editableCallings}
            excludeSumoTopics={true}
            isRamo={isRamo}
            selectedTopic={finalTopic}
            selectedSubtopic={finalSubtopic}
            placeholder="Ex: Secretário da Ala, Professor..."
            disabled={isCallingLocked}
            onBlur={() => {
              if (title.trim()) {
                const formatted = formatCallingTitle(title);
                setTitle(formatted);
                const inferred = resolveCanonicalCallingSubtopic(finalTopic, formatted, isRamo);
                if (inferred.canonicalSubtopic && !subtopic) {
                  setSubtopic(inferred.canonicalSubtopic);
                  setCustomSubtopicName('');
                }
              }
            }}
          />

          {/* Feedback de ordenação inteligente */}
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

        {/* 4. PESSOA DESIGNADA (COM AJUSTE DE GÊNERO EM TEMPO REAL) */}
        {!isCallingLocked && (
          <div className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/30">
            <label className="text-sm font-semibold text-on-surface">
              Pessoa Designada
            </label>
            <MemberAutocomplete
              value={memberName}
              onChange={handleMemberChange}
              members={unitMembers}
              placeholder="Digite o nome do membro da unidade..."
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
                    {memberGender === 'F' ? 'Gênero Feminino' : memberGender === 'M' ? 'Gênero Masculino' : 'Gênero neutro'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. DATA DA DESIGNAÇÃO */}
        {!isCallingLocked && memberName.trim() && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">
              Data da Designação
            </label>
            <Input
              type="date"
              value={dateAssigned}
              onChange={(e) => setDateAssigned(e.target.value)}
              className="w-full"
            />
          </div>
        )}

        {/* 6. AVISO SOBRE CHAMADOS OFICIAIS */}
        {mode === 'edit' && calling && !calling.isCustom && (
          <div className="p-3 bg-surface-container-low rounded-xl text-xs text-on-surface-variant flex items-center gap-2 mt-2">
            <MaterialSymbol name="verified" size={18} className="text-primary shrink-0" />
            <span>
              <strong>Chamado oficial da Igreja:</strong> Não pode ser excluído, mas você pode alterar ou remover a pessoa designada a qualquer momento.
            </span>
          </div>
        )}

        {calling?.isCustom && mode === 'edit' && (
          <div className="p-2.5 bg-warning-container text-on-warning-container border border-warning-border/70 rounded-xl text-xs flex items-center gap-1.5">
            <MaterialSymbol name="star" size={16} className="shrink-0" />
            <span>Chamado Personalizado: pode ser excluído pelo líder quando necessário.</span>
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
}

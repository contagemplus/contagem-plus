import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { FloatingDropdownPortal, Input, MaterialSymbol } from '@/components/design-system';
import { UnitCalling } from '@/lib/types';
import {
  OFFICIAL_CALLING_TEMPLATES,
  formatCallingTextForUnit,
  isSumoCallingTopic,
} from '@/lib/services/callings';
import { cn } from '@/lib/utils';

export interface CallingSuggestionItem {
  title: string;
  topic: string;
  subtopic?: string;
  existingCalling?: UnitCalling;
}

interface CallingAutocompleteProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectExisting?: (calling: UnitCalling) => void;
  onSelectSuggestion?: (item: CallingSuggestionItem) => void;
  callings?: UnitCalling[];
  isRamo?: boolean;
  selectedTopic?: string;
  selectedSubtopic?: string;
  placeholder?: string;
  id?: string;
  helperText?: string;
  disabled?: boolean;
  excludeSumoTopics?: boolean;
  onBlur?: () => void;
}

function normalizeText(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function CallingAutocomplete({
  label,
  value,
  onChange,
  onSelectExisting,
  onSelectSuggestion,
  callings = [],
  isRamo = false,
  selectedTopic,
  selectedSubtopic,
  placeholder = 'Digite para buscar ou criar...',
  id,
  helperText,
  disabled,
  excludeSumoTopics = false,
  onBlur,
}: CallingAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Combina chamados atuais da unidade com o catálogo canônico da Igreja
  const allSuggestions = useMemo(() => {
    const list: CallingSuggestionItem[] = [];
    const seen = new Set<string>();

    // 1. Chamados existentes na unidade (com id real)
    for (const c of callings) {
      if (excludeSumoTopics && isSumoCallingTopic(c.organization)) continue;
      if (c.title) {
        const displayTitle = formatCallingTextForUnit(c.title, isRamo);
        const key = `${displayTitle.toLowerCase()}:::${c.organization.toLowerCase()}:::${(c.subtopic || '').toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({
            title: displayTitle,
            topic: c.organization,
            subtopic: c.subtopic,
            existingCalling: c,
          });
        }
      }
    }

    // 2. Catálogo canônico da Igreja
    for (const t of OFFICIAL_CALLING_TEMPLATES) {
      if (excludeSumoTopics && isSumoCallingTopic(t.topic)) continue;
      const displayTitle = formatCallingTextForUnit(t.title, isRamo);
      const displayTopic = formatCallingTextForUnit(t.topic, isRamo);
      const key = `${displayTitle.toLowerCase()}:::${displayTopic.toLowerCase()}:::${(t.subtopic || '').toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          title: displayTitle,
          topic: displayTopic,
          subtopic: t.subtopic,
        });
      }
    }

    return list;
  }, [callings, isRamo, excludeSumoTopics]);

  const suggestions = useMemo(() => {
    const normTopic = normalizeText(selectedTopic);
    const normSubtopic =
      selectedSubtopic && selectedSubtopic !== '__novo__'
        ? normalizeText(selectedSubtopic)
        : '';

    const matchesSelectedScope = (item: CallingSuggestionItem) => {
      if (normTopic && normalizeText(item.topic) !== normTopic) {
        return false;
      }
      if (normSubtopic && normalizeText(item.subtopic) !== normSubtopic) {
        return false;
      }
      return true;
    };

    const scopedList = normSubtopic
      ? allSuggestions.filter(matchesSelectedScope)
      : allSuggestions;

    if (!value || !value.trim()) {
      if (normSubtopic || normTopic) {
        return scopedList
          .filter((item) => (!normTopic ? true : normalizeText(item.topic) === normTopic))
          .slice(0, 10);
      }
      return scopedList.slice(0, 8);
    }

    const query = normalizeText(value);

    return scopedList
      .filter(
        (item) =>
          normalizeText(item.title).includes(query) ||
          normalizeText(item.topic).includes(query) ||
          (item.subtopic && normalizeText(item.subtopic).includes(query)) ||
          (item.existingCalling?.memberName &&
            normalizeText(item.existingCalling.memberName).includes(query))
      )
      .slice(0, 10);
  }, [allSuggestions, value, selectedTopic, selectedSubtopic]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target))
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const handleCloseSuggestions = useCallback(() => {
    setShowSuggestions(false);
  }, []);

  const handleSelect = (item: CallingSuggestionItem) => {
    onChange(item.title);
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    }
    if (item.existingCalling && onSelectExisting) {
      onSelectExisting(item.existingCalling);
    }
    setShowSuggestions(false);
  };

  const hasSuggestions = showSuggestions && suggestions.length > 0;

  return (
    <div ref={containerRef} className={cn("relative w-full", hasSuggestions && "z-30")}>
      <Input
        label={label}
        placeholder={placeholder}
        value={value || ''}
        onChange={(e) => {
          onChange(e.target.value);
          setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        onBlur={onBlur}
        id={id}
        autoComplete="off"
        disabled={disabled}
        helperText={helperText}
        iconLeft={<MaterialSymbol name="badge" size={20} className="text-on-surface-variant" />}
        iconRight={
          value && !disabled ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onChange('');
                setShowSuggestions(false);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setShowSuggestions(false);
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors focus:outline-none cursor-pointer leading-none"
              title="Limpar chamado"
              aria-label="Limpar chamado"
            >
              <MaterialSymbol name="close" size={18} className="flex items-center justify-center leading-none" />
            </button>
          ) : undefined
        }
      />

      <FloatingDropdownPortal
        isOpen={hasSuggestions}
        anchorRef={containerRef}
        dropdownRef={dropdownRef}
        onRequestClose={handleCloseSuggestions}
        maxHeight={256}
        className="divide-y divide-outline-variant/30"
      >
        <div className="px-3 py-1.5 bg-surface-container-low text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
          Sugestões de chamados
        </div>

        {suggestions.map((item, idx) => (
          <button
            key={`${item.title}-${item.topic}-${item.subtopic || ''}-${idx}`}
            type="button"
            role="option"
            aria-selected={false}
            onMouseDown={(e) => {
              e.preventDefault();
              handleSelect(item);
            }}
            onClick={() => handleSelect(item)}
            className="w-full text-left px-3.5 py-2.5 hover:bg-surface-container-low transition-colors flex items-center justify-between gap-2 group cursor-pointer focus:bg-surface-container focus:outline-none"
          >
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-sm text-on-surface block truncate group-hover:text-primary transition-colors">
                {item.title}
              </span>
              <span className="text-xs text-on-surface-variant flex items-center gap-1.5 truncate mt-0.5">
                <span className="font-medium text-primary/80">{item.topic}</span>
                {item.subtopic && (
                  <>
                    <span>›</span>
                    <span>{item.subtopic}</span>
                  </>
                )}
                {item.existingCalling?.memberName && (
                  <span className="text-on-surface-variant/70 italic">
                    · Atual: {item.existingCalling.memberName}
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {item.existingCalling && (
                <span className="text-[10px] bg-primary/10 text-primary font-medium px-1.5 py-0.5 rounded">
                  Existente
                </span>
              )}
              <MaterialSymbol 
                name="subdirectory_arrow_right" 
                size={18} 
                className="text-on-surface-variant group-hover:text-primary transition-colors" 
              />
            </div>
          </button>
        ))}
      </FloatingDropdownPortal>
    </div>
  );
}

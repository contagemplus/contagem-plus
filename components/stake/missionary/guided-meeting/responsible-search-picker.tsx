'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MaterialSymbol } from '@/components/design-system';
import type { WardResponsibleDirectory } from '@/lib/services/missionary-guided-service';
import type { MissionaryMeetingParticipant } from '@/lib/types';

export interface ResponsiblePickerOption {
  key: string;
  group: 'calling' | 'member' | 'role';
  primaryText: string;
  secondaryText?: string;
  valueName: string;
  memberId?: string;
}

export interface ResponsibleSearchPickerProps {
  label: string;
  value: string;
  selectedMemberId?: string;
  onChange: (name: string, memberId?: string, secondaryTitle?: string) => void;
  quickParticipants?: MissionaryMeetingParticipant[];
  directory?: WardResponsibleDirectory;
  standardRoles?: string[];
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  inputId?: string;
}

function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ResponsibleSearchPicker({
  label,
  value,
  selectedMemberId,
  onChange,
  quickParticipants = [],
  directory,
  standardRoles = [],
  placeholder = 'Buscar membro, chamado ou digitar responsável...',
  allowClear = false,
  inputId,
}: ResponsibleSearchPickerProps) {
  const generatedId = useId();
  const resolvedInputId = inputId || generatedId;
  const listboxId = `${resolvedInputId}-listbox`;

  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && listboxRef.current) {
      listboxRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isOpen]);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const allOptions = useMemo<ResponsiblePickerOption[]>(() => {
    const list: ResponsiblePickerOption[] = [];
    const seenKeys = new Set<string>();

    for (const c of directory?.callings || []) {
      const display = c.memberName ? `${c.memberName} (${c.callingTitle})` : c.callingTitle;
      const dedupeKey = `c::${normalizeSearchText(display)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      list.push({
        key: `calling-${c.id}`,
        group: 'calling',
        primaryText: c.memberName ? `${c.memberName} · ${c.callingTitle}` : c.callingTitle,
        secondaryText: c.organization && c.organization !== c.callingTitle ? c.organization : 'Chamado da ala',
        valueName: c.memberName ? `${c.memberName} (${c.callingTitle})` : c.callingTitle,
        memberId: c.memberId,
      });
    }

    for (const m of directory?.members || []) {
      const dedupeKey = `m::${m.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      list.push({
        key: `member-${m.id}`,
        group: 'member',
        primaryText: m.fullName,
        secondaryText: m.organization || 'Membro da ala',
        valueName: m.fullName,
        memberId: m.id,
      });
    }

    for (const role of standardRoles) {
      const norm = normalizeSearchText(role);
      if (!norm) continue;
      const dedupeKey = `r::${norm}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      list.push({
        key: `role-${norm}`,
        group: 'role',
        primaryText: role,
        secondaryText: 'Organização / papel padrão',
        valueName: role,
      });
    }

    return list;
  }, [directory, standardRoles]);

  const filteredOptions = useMemo(() => {
    const normQuery = normalizeSearchText(searchTerm);
    if (!normQuery) {
      return allOptions.slice(0, 18);
    }
    return allOptions
      .filter(opt => {
        const hay = normalizeSearchText(`${opt.primaryText} ${opt.secondaryText || ''} ${opt.valueName}`);
        return hay.includes(normQuery);
      })
      .slice(0, 24);
  }, [allOptions, searchTerm]);

  const trimmedQuery = searchTerm.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return true;
    const normQ = normalizeSearchText(trimmedQuery);
    return filteredOptions.some(opt => normalizeSearchText(opt.valueName) === normQ);
  }, [filteredOptions, trimmedQuery]);

  const quickChipItems = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ label: string; valueName: string; memberId?: string; secondary?: string }> = [];
    for (const p of quickParticipants) {
      const key = normalizeSearchText(p.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      items.push({
        label: p.callingTitle ? `${p.name.split(' ')[0]} · ${p.callingTitle}` : p.name,
        valueName: p.name,
        memberId: p.memberId,
        secondary: p.callingTitle,
      });
      if (items.length >= 6) break;
    }
    return items;
  }, [quickParticipants]);

  const selectOption = (opt: ResponsiblePickerOption) => {
    onChange(opt.valueName, opt.memberId, opt.secondaryText);
    setSearchTerm('');
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const selectCustom = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    onChange(cleaned, undefined, undefined);
    setSearchTerm('');
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const totalCount = filteredOptions.length + (!hasExactMatch && trimmedQuery ? 1 : 0);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setHighlightedIndex(prev => (prev + 1 < totalCount ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setHighlightedIndex(prev => (prev - 1 >= 0 ? prev - 1 : Math.max(0, totalCount - 1)));
    } else if (e.key === 'Enter' && isOpen) {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        selectOption(filteredOptions[highlightedIndex]);
      } else if (!hasExactMatch && trimmedQuery) {
        selectCustom(trimmedQuery);
      } else if (filteredOptions.length === 1) {
        selectOption(filteredOptions[0]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchTerm('');
      setHighlightedIndex(-1);
    }
  };

  const inputValue = isOpen ? searchTerm : value;

  return (
    <div ref={containerRef} className="space-y-2">
      <label
        htmlFor={resolvedInputId}
        className="font-bold text-on-surface block text-xs uppercase tracking-wider"
      >
        {label}
      </label>

      {/* Atalhos de 1 toque para participantes presentes */}
      {quickChipItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atalhos de participantes">
          {quickChipItems.map(chip => {
            const isSelected =
              normalizeSearchText(value) === normalizeSearchText(chip.valueName) ||
              (selectedMemberId && chip.memberId && selectedMemberId === chip.memberId);
            return (
              <button
                key={chip.valueName}
                type="button"
                aria-pressed={Boolean(isSelected)}
                onClick={() => {
                  onChange(chip.valueName, chip.memberId, chip.secondary);
                  setIsOpen(false);
                  setSearchTerm('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-xl border text-xs font-semibold transition cursor-pointer select-none active:scale-95 ${
                  isSelected
                    ? 'bg-primary-container text-on-primary-container border-primary font-bold shadow-2xs'
                    : 'bg-surface hover:bg-surface-container-low text-on-surface border-outline-variant'
                }`}
              >
                {isSelected && <MaterialSymbol name="check" size={14} className="shrink-0" />}
                <span className="truncate max-w-[220px]">{chip.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Campo de busca / combobox */}
      <div className="relative flex items-center">
        <MaterialSymbol
          name="search"
          size={18}
          className="absolute left-3 text-on-surface-variant pointer-events-none"
        />
        <input
          id={resolvedInputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          placeholder={placeholder}
          value={inputValue}
          onFocus={() => {
            setIsOpen(true);
            setSearchTerm('');
            setHighlightedIndex(-1);
          }}
          onChange={e => {
            const nextVal = e.target.value;
            setSearchTerm(nextVal);
            if (!isOpen) setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[44px] pl-9 pr-20 py-2 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {(value || searchTerm) && (allowClear || isOpen) && (
            <button
              type="button"
              aria-label="Limpar busca de responsável"
              onClick={() => {
                setSearchTerm('');
                if (allowClear) {
                  onChange('', undefined, undefined);
                }
                setIsOpen(true);
              }}
              className="w-9 h-9 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low transition cursor-pointer"
            >
              <MaterialSymbol name="close" size={16} />
            </button>
          )}
          <button
            type="button"
            aria-label={isOpen ? 'Fechar lista de responsáveis' : 'Abrir lista de responsáveis'}
            onClick={() => {
              setIsOpen(prev => !prev);
              setSearchTerm('');
            }}
            className="w-9 h-9 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low transition cursor-pointer"
          >
            <MaterialSymbol name={isOpen ? 'expand_less' : 'expand_more'} size={18} />
          </button>
        </div>
      </div>

      {/* Lista pesquisável no fluxo normal (evita corte dentro de diálogos com scroll) */}
      {isOpen && (
        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="rounded-xl border border-outline-variant bg-surface-container-lowest shadow-xs max-h-52 overflow-y-auto overscroll-contain divide-y divide-outline-variant/20"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt, idx) => {
              const isCurrent = normalizeSearchText(value) === normalizeSearchText(opt.valueName);
              const isHighlighted = idx === highlightedIndex;
              const groupIcon =
                opt.group === 'calling'
                  ? 'badge'
                  : opt.group === 'member'
                    ? 'person'
                    : 'groups';
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  onMouseDown={e => {
                    e.preventDefault();
                    selectOption(opt);
                  }}
                  onClick={() => selectOption(opt)}
                  className={`w-full px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2.5 text-left transition cursor-pointer ${
                    isHighlighted
                      ? 'bg-primary-container/60 text-on-primary-container'
                      : isCurrent
                        ? 'bg-primary-container/50 text-on-primary-container'
                        : 'hover:bg-surface-container-low text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                      <MaterialSymbol name={groupIcon} size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold truncate">{opt.primaryText}</p>
                      {opt.secondaryText && (
                        <p className="text-xs text-on-surface-variant truncate">{opt.secondaryText}</p>
                      )}
                    </div>
                  </div>
                  {isCurrent && <MaterialSymbol name="check" size={16} className="text-primary shrink-0" />}
                </button>
              );
            })
          ) : (
            <div className="px-3 py-3 text-xs text-on-surface-variant">
              Nenhum membro ou chamado correspondente encontrado na ala.
            </div>
          )}

          {!hasExactMatch && trimmedQuery && (
            <button
              type="button"
              role="option"
              aria-selected={false}
              onMouseDown={e => {
                e.preventDefault();
                selectCustom(trimmedQuery);
              }}
              onClick={() => selectCustom(trimmedQuery)}
              className="w-full px-3 py-2.5 min-h-[44px] flex items-center gap-2 text-left bg-primary-container/40 hover:bg-primary-container text-on-primary-container font-bold text-xs cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="add" size={16} />
              </span>
              <span>Usar &ldquo;{trimmedQuery}&rdquo; como responsável</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Input, MaterialSymbol } from '@/components/design-system';
import { transitions } from '@/lib/design-system/motion';
import { Member, Unit } from '@/lib/types';
import { searchMembers } from '@/lib/utils/member-search';
import { cn } from '@/lib/utils';

interface StakeMemberAutocompleteProps {
  label?: string;
  value: string;
  selectedUnitName?: string;
  onChange: (
    memberName: string,
    memberId?: string,
    memberUnitId?: string,
    memberUnitName?: string,
    gender?: string
  ) => void;
  allMembers: Member[];
  units: Unit[];
  placeholder?: string;
  id?: string;
  helperText?: string;
  error?: string;
  disabled?: boolean;
}

export function StakeMemberAutocomplete({
  label,
  value,
  selectedUnitName,
  onChange,
  allMembers,
  units,
  placeholder = 'Buscar membro em todas as unidades...',
  id,
  helperText,
  error,
  disabled,
}: StakeMemberAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const unitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) {
      map.set(u.id, u.name);
    }
    return map;
  }, [units]);

  const suggestions = useMemo(() => {
    if (!value || !value.trim()) return [];
    return searchMembers(allMembers, value, 8);
  }, [allMembers, value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSelectMember = (member: Member) => {
    const unitName = member.unitId ? unitMap.get(member.unitId) || 'Unidade' : 'Estaca';
    onChange(member.fullName, member.id, member.unitId, unitName, member.gender);
    setShowSuggestions(false);
  };

  const handleClear = () => {
    onChange('', undefined, undefined, undefined, undefined);
    setShowSuggestions(false);
  };

  const hasSuggestions = showSuggestions && suggestions.length > 0;

  return (
    <div ref={containerRef} className={cn('relative w-full', hasSuggestions && 'z-40')}>
      <Input
        label={label}
        placeholder={placeholder}
        value={value || ''}
        onChange={(e) => {
          onChange(e.target.value, undefined, undefined, undefined, undefined);
          setShowSuggestions(true);
        }}
        onFocus={() => {
          if (value && value.trim().length > 0) {
            setShowSuggestions(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setShowSuggestions(false);
          }
        }}
        id={id}
        autoComplete="off"
        disabled={disabled}
        error={error}
        helperText={helperText}
        iconLeft={<MaterialSymbol name="search" size={20} className="text-on-surface-variant" />}
        iconRight={
          value && !disabled ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleClear();
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors focus:outline-none cursor-pointer leading-none"
              title="Limpar seleção"
              aria-label="Limpar seleção"
            >
              <MaterialSymbol name="close" size={18} className="flex items-center justify-center leading-none" />
            </button>
          ) : undefined
        }
      />

      {/* Sugestões flutuantes com nome e na linha de baixo a unidade referente */}
      <AnimatePresence>
        {hasSuggestions && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: prefersReducedMotion ? { duration: 0 } : transitions.dropdownEntry,
            }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { opacity: 0, scale: 0.99, transition: transitions.dropdownExit }
            }
            style={{ transformOrigin: 'top center' }}
            className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-surface border border-outline-variant rounded-xl shadow-floating overflow-hidden max-h-64 overflow-y-auto divide-y divide-outline-variant/30"
            role="listbox"
          >
            {suggestions.map((m) => {
              const unitName = m.unitId ? unitMap.get(m.unitId) || 'Unidade não identificada' : 'Estaca';
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-surface-container-low transition-colors focus:bg-surface-container-low focus:outline-none cursor-pointer flex flex-col gap-0.5"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectMember(m);
                  }}
                  onClick={() => {
                    handleSelectMember(m);
                  }}
                >
                  <span className="font-semibold text-sm text-on-surface">{m.fullName}</span>
                  <span className="text-xs text-on-surface-variant font-medium flex items-center gap-1">
                    <MaterialSymbol name="apartment" size={14} className="text-primary/70 shrink-0" />
                    <span>{unitName}</span>
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Indicador quando selecionado */}
      {value && selectedUnitName && !hasSuggestions && (
        <div className="mt-1 flex items-center gap-1 text-xs text-primary font-medium">
          <MaterialSymbol name="check_circle" size={14} className="text-emerald-600" />
          <span>Unidade: <strong>{selectedUnitName}</strong></span>
        </div>
      )}
    </div>
  );
}

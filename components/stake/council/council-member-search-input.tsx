'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Input, MaterialSymbol } from '@/components/design-system';
import { transitions } from '@/lib/design-system/motion';
import type { Member, Unit } from '@/lib/types';
import type { CouncilPotentialAttendee } from '@/lib/services/stake-council';
import { searchMembers } from '@/lib/utils/member-search';
import { cn } from '@/lib/utils';

export interface CouncilMemberSearchInputProps {
  label?: string;
  value: string;
  onChange: (
    name: string,
    memberId?: string,
    gender?: string,
    unitName?: string
  ) => void;
  allMembers?: Member[];
  occupiedLeaders?: CouncilPotentialAttendee[];
  units?: Unit[];
  placeholder?: string;
  priorityGroup?: 'presidencia' | 'sumo_conselho' | 'all';
  id?: string;
  helperText?: string;
  disabled?: boolean;
  className?: string;
}

export function CouncilMemberSearchInput({
  label,
  value,
  onChange,
  allMembers = [],
  occupiedLeaders = [],
  units = [],
  placeholder = 'Pesquisar nome ou digitar...',
  priorityGroup = 'all',
  id,
  helperText,
  disabled,
  className,
}: CouncilMemberSearchInputProps) {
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

  // Lista de sugestões calculadas com prioridade para líderes do conselho
  const suggestions = useMemo(() => {
    const query = (value || '').trim().toLowerCase();

    // 1. Filtra líderes ocupados do conselho
    const matchingLeaders = occupiedLeaders.filter((l) => {
      if (priorityGroup === 'presidencia' && l.group !== 'presidencia') return false;
      if (!query) return true;
      return (
        l.name.toLowerCase().includes(query) ||
        l.callingTitle.toLowerCase().includes(query)
      );
    });

    // Se não há query, exibe os principais líderes
    if (!query) {
      return {
        leaders: matchingLeaders.slice(0, 6),
        members: [],
      };
    }

    // 2. Filtra membros gerais de todas as unidades
    const matchingMembers = searchMembers(allMembers, query, 6).filter((m) => {
      // Evita duplicar se já estiver nos líderes
      return !matchingLeaders.some((l) => l.memberId === m.id);
    });

    return {
      leaders: matchingLeaders.slice(0, 5),
      members: matchingMembers.slice(0, 5),
    };
  }, [value, occupiedLeaders, allMembers, priorityGroup]);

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

  const handleSelectLeader = (leader: CouncilPotentialAttendee) => {
    const leaderMember = allMembers.find((m) => m.id === leader.memberId);
    onChange(leader.name, leader.memberId, leaderMember?.gender || 'M', leader.unitName);
    setShowSuggestions(false);
  };

  const handleSelectMember = (member: Member) => {
    const uName = member.unitId ? unitMap.get(member.unitId) || 'Unidade' : 'Estaca';
    onChange(member.fullName, member.id, member.gender, uName);
    setShowSuggestions(false);
  };

  const handleClear = () => {
    onChange('', undefined, undefined, undefined);
    setShowSuggestions(false);
  };

  const totalSuggestions =
    suggestions.leaders.length + suggestions.members.length;
  const hasSuggestions = showSuggestions && totalSuggestions > 0;

  return (
    <div ref={containerRef} className={cn('relative w-full', hasSuggestions && 'z-50', className)}>
      <Input
        label={label}
        placeholder={placeholder}
        value={value || ''}
        onChange={(e) => {
          onChange(e.target.value, undefined, undefined, undefined);
          setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        id={id}
        autoComplete="off"
        disabled={disabled}
        helperText={helperText}
        iconLeft={<MaterialSymbol name="person_search" size={20} className="text-on-surface-variant" />}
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
              className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors focus:outline-none cursor-pointer"
              title="Limpar campo"
              aria-label="Limpar campo"
            >
              <MaterialSymbol name="close" size={18} />
            </button>
          ) : undefined
        }
      />

      {/* Dropdown flutuante de sugestões */}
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
            className="absolute z-50 left-0 right-0 top-full mt-1 bg-surface border border-outline-variant/60 rounded-xl shadow-floating overflow-hidden max-h-64 overflow-y-auto divide-y divide-outline-variant/20"
            role="listbox"
          >
            {/* Seção 1: Líderes da Presidência e Sumo Conselho */}
            {suggestions.leaders.length > 0 && (
              <div>
                <div className="px-3 py-1 bg-surface-container-low text-[10px] font-bold uppercase tracking-wider text-primary">
                  Líderes do Conselho da Estaca
                </div>
                {suggestions.leaders.map((leader) => (
                  <button
                    key={`lead-${leader.memberId}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectLeader(leader);
                    }}
                    onClick={() => handleSelectLeader(leader)}
                    className="w-full text-left px-3 py-2 hover:bg-surface-container-low transition-colors cursor-pointer flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs sm:text-sm text-on-surface truncate">
                        {leader.name}
                      </span>
                      <span
                        className={cn(
                          'text-[10px] font-bold px-1.5 py-0.2 rounded shrink-0',
                          leader.group === 'presidencia'
                            ? 'bg-primary/10 text-primary border border-primary/20'
                            : 'bg-secondary-container/60 text-secondary border border-secondary/30'
                        )}
                      >
                        {leader.callingTitle}
                      </span>
                    </div>
                    {leader.unitName && (
                      <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
                        <MaterialSymbol name="apartment" size={13} className="text-primary/70 shrink-0" />
                        <span>{leader.unitName}</span>
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Seção 2: Membros das Unidades */}
            {suggestions.members.length > 0 && (
              <div>
                <div className="px-3 py-1 bg-surface-container-low text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Membros da Estaca
                </div>
                {suggestions.members.map((member) => {
                  const uName = member.unitId
                    ? unitMap.get(member.unitId) || 'Unidade'
                    : 'Estaca';
                  return (
                    <button
                      key={`mem-${member.id}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectMember(member);
                      }}
                      onClick={() => handleSelectMember(member)}
                      className="w-full text-left px-3 py-2 hover:bg-surface-container-low transition-colors cursor-pointer flex flex-col gap-0.5"
                    >
                      <span className="font-semibold text-xs sm:text-sm text-on-surface truncate">
                        {member.fullName}
                      </span>
                      <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
                        <MaterialSymbol name="apartment" size={13} className="text-primary/70 shrink-0" />
                        <span>{uName}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

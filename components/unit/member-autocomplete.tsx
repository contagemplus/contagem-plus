import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { FloatingDropdownPortal, Input, MaterialSymbol } from '@/components/design-system';
import { Member } from '@/lib/types';
import { searchMembers } from '@/lib/utils/member-search';
import { cn } from '@/lib/utils';

interface MemberAutocompleteProps {
  label?: string;
  value: string;
  onChange: (value: string, memberId?: string, gender?: string) => void;
  onSelectMemberWithCalling?: (member: Member, calling?: string) => void;
  members: Member[];
  callingsMap?: Map<string, string>;
  placeholder?: string;
  id?: string;
  helperText?: string;
  error?: string;
  disabled?: boolean;
}

export function MemberAutocomplete({
  label,
  value,
  onChange,
  onSelectMemberWithCalling,
  members,
  callingsMap,
  placeholder = 'Buscar membro por nome...',
  id,
  helperText,
  error,
  disabled
}: MemberAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    if (!value || !value.trim()) return [];
    const directMatches = searchMembers(members, value, 5);
    if (!callingsMap) return directMatches;

    const query = value.toLowerCase().trim();
    const callingMatches = members.filter(m => {
      if (directMatches.some(dm => dm.id === m.id)) return false;
      const calling = callingsMap.get(m.id);
      return calling && calling.toLowerCase().includes(query);
    });

    return [...directMatches, ...callingMatches].slice(0, 7);
  }, [members, value, callingsMap]);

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

  const handleSelectMember = (member: Member) => {
    const calling = callingsMap?.get(member.id);
    onChange(member.fullName, member.id, member.gender);
    if (onSelectMemberWithCalling) {
      onSelectMemberWithCalling(member, calling);
    }
    setShowSuggestions(false);
  };

  const handleClear = () => {
    onChange('', undefined, undefined);
    setShowSuggestions(false);
  };

  const hasSuggestions = showSuggestions && suggestions.length > 0;

  return (
    <div ref={containerRef} className={cn("relative w-full", hasSuggestions && "z-40")}>
      <Input
        label={label}
        placeholder={placeholder}
        value={value || ''}
        onChange={(e) => {
          onChange(e.target.value, undefined, undefined);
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
              title="Limpar pessoa"
              aria-label="Limpar pessoa"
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
        className="divide-y divide-outline-variant/30"
      >
        {suggestions.map((m) => (
          <button
            key={m.id}
            type="button"
            role="option"
            aria-selected={false}
            className="w-full text-left px-3.5 py-2.5 text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors focus:bg-surface-container-low focus:outline-none cursor-pointer flex flex-col gap-0.5"
            onMouseDown={(e) => {
              e.preventDefault();
              handleSelectMember(m);
            }}
            onClick={() => {
              handleSelectMember(m);
            }}
          >
            <span className="font-medium text-on-surface">{m.fullName}</span>
            {callingsMap?.get(m.id) ? (
              <span className="text-xs font-semibold text-primary block truncate">
                Chamado: {callingsMap.get(m.id)}
              </span>
            ) : m.attendanceGroup ? (
              <span className="text-xs text-on-surface-variant">{m.attendanceGroup}</span>
            ) : null}
          </button>
        ))}
      </FloatingDropdownPortal>
    </div>
  );
}

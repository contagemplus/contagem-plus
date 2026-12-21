import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { FloatingDropdownPortal, Input, MaterialSymbol } from '@/components/design-system';
import { Hymn } from '@/lib/types';
import { OFFICIAL_HYMNS } from '@/lib/data/hymns';
import { cn } from '@/lib/utils';

interface HymnSelectorProps {
  label: string;
  titleValue: string;
  numberValue?: number;
  hymnIdValue?: string;
  onChange: (title: string, number?: number, hymnId?: string) => void;
  placeholder?: string;
}

export function HymnSelector({
  label,
  titleValue,
  numberValue,
  hymnIdValue,
  onChange,
  placeholder = "Pesquisar hino"
}: HymnSelectorProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  // Internal state for the input text
  const [inputValue, setInputValue] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync internal text when props change
  useEffect(() => {
    if (numberValue && titleValue) {
      setInputValue(`${numberValue} | ${titleValue}`);
    } else {
      setInputValue(titleValue || '');
    }
  }, [titleValue, numberValue, hymnIdValue]);

  const suggestions = useMemo(() => {
    if (!inputValue || !inputValue.trim()) return [];
    const query = inputValue.toLowerCase().trim();
    
    // If it's a number search
    if (/^\d+$/.test(query)) {
      return OFFICIAL_HYMNS.filter(h => h.number.toString().startsWith(query)).slice(0, 10);
    }
    
    // Text search
    return OFFICIAL_HYMNS.filter(h => 
      h.title.toLowerCase().includes(query) || 
      h.number.toString() === query
    ).slice(0, 10);
  }, [inputValue]);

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

  const handleSelectHymn = (hymn: Hymn) => {
    onChange(hymn.title, hymn.number, hymn.id);
    setInputValue(`${hymn.number} | ${hymn.title}`);
    setShowSuggestions(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    onChange(val, undefined, undefined);
    setShowSuggestions(true);
  };

  const hasSuggestions = showSuggestions && suggestions.length > 0;

  return (
    <div ref={containerRef} className={cn("relative w-full", hasSuggestions && "z-40")}>
      <Input
        label={label}
        placeholder={placeholder}
        value={inputValue}
        onChange={handleChange}
        onFocus={() => {
          if (inputValue && inputValue.trim().length > 0) {
            setShowSuggestions(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setShowSuggestions(false);
          }
        }}
        autoComplete="off"
        iconLeft={<MaterialSymbol name="music_note" size={20} />}
        iconRight={
          inputValue ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setInputValue('');
                onChange('', undefined, undefined);
                setShowSuggestions(false);
              }}
              onClick={(e) => {
                e.stopPropagation();
                setInputValue('');
                onChange('', undefined, undefined);
                setShowSuggestions(false);
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors focus:outline-none cursor-pointer leading-none"
              title="Limpar hino"
              aria-label="Limpar hino"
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
        className="divide-y divide-surface-container-low"
      >
        {suggestions.map((h) => (
          <button
            key={h.id + h.collection}
            type="button"
            role="option"
            aria-selected={false}
            className="w-full text-left px-3.5 py-3 text-sm font-medium text-on-surface hover:bg-surface-container transition-colors focus:bg-surface-container focus:outline-none cursor-pointer flex flex-col gap-0.5"
            onMouseDown={(e) => {
              e.preventDefault();
              handleSelectHymn(h);
            }}
            onClick={() => {
              handleSelectHymn(h);
            }}
          >
            <div className="flex items-center gap-2">
              <span className="font-bold text-management">{h.number}</span>
              <span className="text-on-surface-variant font-black">|</span>
              <span className="font-semibold text-on-surface">{h.title}</span>
            </div>
            <span className="text-xs text-on-surface-variant flex items-center gap-1">
              <MaterialSymbol name="library_music" size={14} />
              {h.collection}
            </span>
          </button>
        ))}
      </FloatingDropdownPortal>
    </div>
  );
}

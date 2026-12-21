'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Input, MaterialSymbol } from '@/components/design-system';
import { transitions } from '@/lib/design-system/motion';
import { db } from '@/lib/storage';
import { OFFICIAL_STAKE_CALLING_TEMPLATES } from '@/lib/services/stake-leadership-callings';
import { cn } from '@/lib/utils';

export interface CouncilCallingSearchInputProps {
  label?: string;
  value: string;
  onChange: (callingTitle: string) => void;
  stakeId?: string;
  priorityCallings?: string[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

interface CallingSuggestion {
  title: string;
  category: string;
}

export function CouncilCallingSearchInput({
  label,
  value,
  onChange,
  stakeId,
  priorityCallings = [],
  placeholder = 'Pesquisar ou digitar chamado...',
  id,
  disabled,
  className,
}: CouncilCallingSearchInputProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  // Catálogo completo de chamados da Estaca para sugestão (não altera registros)
  const allSuggestions = useMemo<CallingSuggestion[]>(() => {
    const list: CallingSuggestion[] = [];
    const seen = new Set<string>();

    const add = (title: string, category: string) => {
      const trimmed = title.trim();
      if (!trimmed || seen.has(trimmed.toLowerCase())) return;
      seen.add(trimmed.toLowerCase());
      list.push({ title: trimmed, category });
    };

    // 1. Presidência e Sumo Conselho
    add('Membro do Sumo Conselho', 'Sumo Conselho');
    add('Presidente da Estaca', 'Presidência da Estaca');
    add('Primeiro Conselheiro na Presidência da Estaca', 'Presidência da Estaca');
    add('Segundo Conselheiro na Presidência da Estaca', 'Presidência da Estaca');
    add('Secretário da Estaca', 'Presidência da Estaca');
    add('Secretário Executivo da Estaca', 'Presidência da Estaca');
    add('Secretário Adjunto da Estaca', 'Presidência da Estaca');
    add('Patriarca', 'Patriarca');

    // 2. Chamados cadastrados no banco de dados da Estaca (se houver)
    if (stakeId) {
      try {
        const existingCallings = db.getStakeCallings(stakeId);
        for (const c of existingCallings) {
          if (c.title) {
            add(c.title, 'Liderança da Estaca');
          }
        }
      } catch {}
    }

    // 3. Modelos oficiais das organizações da Estaca
    for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
      const fullTitle =
        tpl.title.toLowerCase().includes(tpl.topic.toLowerCase()) ||
        tpl.topic === 'Patriarca' ||
        tpl.topic === 'Chamados Adicionais'
          ? tpl.title
          : `${tpl.title} (${tpl.topic})`;
      add(fullTitle, tpl.topic);
    }

    // 4. Chamados comuns de liderança das unidades
    add('Bispo', 'Bispado');
    add('Primeiro Conselheiro no Bispado', 'Bispado');
    add('Segundo Conselheiro no Bispado', 'Bispado');
    add('Secretário Executivo da Ala', 'Bispado');
    add('Secretário da Ala', 'Bispado');
    add('Presidente do Quórum de Élderes', 'Quórum de Élderes');
    add('Primeiro Conselheiro no Quórum de Élderes', 'Quórum de Élderes');
    add('Segundo Conselheiro no Quórum de Élderes', 'Quórum de Élderes');
    add('Presidente da Sociedade de Socorro da Ala', 'Sociedade de Socorro');
    add('Líder da Obra Missionária da Unidade', 'Obra Missionária');
    add('Líder de Templo e História da Família da Ala', 'Templo e História da Família');

    return list;
  }, [stakeId]);

  // Chamados atuais ocupados pelo membro selecionado (mostrados no topo para troca rápida)
  const matchingPriorityCallings = useMemo(() => {
    const clean = priorityCallings.map((t) => t.trim()).filter(Boolean);
    if (clean.length === 0) return [];
    const q = (value || '').trim().toLowerCase();
    // Se estiver vazio ou igual ao chamado autopreenchido, mostra todos os chamados atuais do membro
    const isExactMatch = clean.some((t) => t.toLowerCase() === q);
    if (!q || isExactMatch) return clean;
    return clean.filter((t) => t.toLowerCase().includes(q));
  }, [priorityCallings, value]);

  // Filtra sugestões conforme o texto digitado (evitando duplicar com os chamados atuais do membro)
  const filteredSuggestions = useMemo(() => {
    const prioritySet = new Set(matchingPriorityCallings.map((t) => t.toLowerCase()));
    const q = (value || '').trim().toLowerCase();
    const base = allSuggestions.filter((s) => !prioritySet.has(s.title.toLowerCase()));
    if (!q) {
      return base.slice(0, 10);
    }
    return base
      .filter(
        (s) =>
          s.title.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [value, allSuggestions, matchingPriorityCallings]);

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

  const handleSelect = (title: string) => {
    onChange(title);
    setShowSuggestions(false);
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <Input
        id={id}
        label={label}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (!showSuggestions) setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        placeholder={placeholder}
        disabled={disabled}
        iconLeft={
          <MaterialSymbol name="badge" size={18} className="text-on-surface-variant/70" />
        }
      />

      <AnimatePresence>
        {showSuggestions && !disabled && (matchingPriorityCallings.length > 0 || filteredSuggestions.length > 0) && (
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
            className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-lg py-1.5"
          >
            {matchingPriorityCallings.length > 0 && (
              <div>
                <div className="px-3 py-1 text-[10px] font-bold text-on-info-container bg-info-container/60 uppercase tracking-wider border-b border-outline-variant/15">
                  Chamados atuais deste membro
                </div>
                {matchingPriorityCallings.map((title, idx) => (
                  <button
                    key={`prio-${title}-${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(title);
                    }}
                    onClick={() => handleSelect(title)}
                    className="w-full text-left px-3 py-2 text-xs sm:text-sm hover:bg-surface-container-high transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-semibold text-on-surface">{title}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-info-container text-on-info-container shrink-0">
                      Chamado atual
                    </span>
                  </button>
                ))}
              </div>
            )}

            {filteredSuggestions.length > 0 && (
              <div>
                <div className="px-3 py-1 text-[10px] font-bold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/15">
                  Sugestões da Liderança da Estaca
                </div>
                {filteredSuggestions.map((item, idx) => (
                  <button
                    key={`${item.title}-${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(item.title);
                    }}
                    onClick={() => handleSelect(item.title)}
                    className="w-full text-left px-3 py-2 text-xs sm:text-sm hover:bg-surface-container-high transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-medium text-on-surface">{item.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant shrink-0">
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

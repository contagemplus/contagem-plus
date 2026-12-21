'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Input, MaterialSymbol } from '@/components/design-system';
import { transitions } from '@/lib/design-system/motion';
import { StakeLeadershipSpeakerOption } from '@/lib/services/stake-schedules';
import { cn } from '@/lib/utils';

export interface StakeSpeakerSearchInputProps {
  label?: string;
  value: string; // nome do orador
  speakerRole?: string;
  onChange: (name: string, leaderId?: string, role?: string) => void;
  availableSpeakers: StakeLeadershipSpeakerOption[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
}

export function StakeSpeakerSearchInput({
  label = 'Orador designado:',
  value,
  speakerRole,
  onChange,
  availableSpeakers,
  placeholder = 'Pesquisar líder da Estaca ou digitar nome...',
  id,
  disabled = false,
}: StakeSpeakerSearchInputProps) {
  const [query, setQuery] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  // Sincroniza query com value externo quando o value mudar (ex: ao trocar de mês ou restaurar)
  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Filtra as sugestões conforme a digitação
  const filteredSpeakers = useMemo(() => {
    const q = (query || '').trim().toLowerCase();
    if (!q) {
      return availableSpeakers;
    }
    return availableSpeakers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.organization.toLowerCase().includes(q)
    );
  }, [query, availableSpeakers]);

  const handleSelectSpeaker = (speaker: StakeLeadershipSpeakerOption) => {
    setQuery(speaker.name);
    onChange(speaker.name, speaker.id, `${speaker.role} (${speaker.organization})`);
    setIsOpen(false);
  };

  const handleSelectCustom = () => {
    const trimmed = query.trim();
    if (!trimmed) {
      handleClear();
      return;
    }
    onChange(trimmed, undefined, 'Orador convidado');
    setIsOpen(false);
  };

  const handleClear = () => {
    setQuery('');
    onChange('', undefined, undefined);
    setIsOpen(false);
  };

  const hasExactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    return availableSpeakers.some((s) => s.name.toLowerCase() === q);
  }, [query, availableSpeakers]);

  return (
    <div ref={containerRef} className="relative w-full space-y-1">
      {label && (
        <label
          htmlFor={id}
          className="text-[11px] font-bold text-on-surface-variant block uppercase tracking-wider"
        >
          {label}
        </label>
      )}

      <div className="relative">
        <Input
          id={id}
          type="text"
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (!val) {
              onChange('', undefined, undefined);
            }
            setIsOpen(true);
          }}
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (filteredSpeakers.length > 0) {
                handleSelectSpeaker(filteredSpeakers[0]);
              } else if (query.trim()) {
                handleSelectCustom();
              }
            }
          }}
          iconLeft={
            <MaterialSymbol
              name="search"
              size={18}
              className="text-on-surface-variant/70 shrink-0"
            />
          }
          iconRight={
            query ? (
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high active:scale-95 transition-all"
                aria-label="Limpar orador"
                title="Limpar orador"
              >
                <MaterialSymbol name="close" size={17} />
              </button>
            ) : undefined
          }
          className="text-sm bg-surface"
        />
      </div>

      {/* Subtítulo informativo da função quando há orador preenchido */}
      {value && speakerRole && (
        <span className="text-[11px] text-management font-semibold block pl-1 truncate">
          Função: {speakerRole}
        </span>
      )}

      {/* Dropdown de sugestões interativo com fundo 100% sólido e opaco */}
      <AnimatePresence>
        {isOpen && !disabled && (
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
            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-surface border border-outline-variant/60 rounded-2xl shadow-2xl max-h-72 overflow-y-auto divide-y divide-outline-variant/20"
          >
            {/* Opção Rápida: (a definir) */}
            <button
              type="button"
              onClick={handleClear}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-on-surface-variant bg-surface hover:bg-surface-container-low transition-colors flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="italic">(a definir - sem orador designado)</span>
              <MaterialSymbol name="remove_circle_outline" size={16} className="text-on-surface-variant/60" />
            </button>

            {/* Opção de orador digitado customizado se não coincidir exatamente */}
            {query.trim().length > 0 && !hasExactMatch && (
              <button
                type="button"
                onClick={handleSelectCustom}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs sm:text-sm font-bold text-management bg-surface hover:bg-management/10 transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="space-y-0.5 truncate">
                  <span className="block truncate">Usar &quot;{query.trim()}&quot;</span>
                  <span className="text-[11px] font-normal text-on-surface-variant block">
                    Registrar como orador convidado
                  </span>
                </div>
                <MaterialSymbol name="add_circle" size={18} className="text-management shrink-0" />
              </button>
            )}

            {/* Lista de Líderes Encontrados */}
            {filteredSpeakers.length > 0 ? (
              filteredSpeakers.map((speaker) => (
                <button
                  key={speaker.id}
                  type="button"
                  onClick={() => handleSelectSpeaker(speaker)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-left bg-surface hover:bg-surface-container-low transition-colors flex items-center justify-between gap-2 select-none group cursor-pointer"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <span className="text-xs sm:text-sm font-bold text-on-surface group-hover:text-primary transition-colors block truncate">
                      {speaker.name}
                    </span>
                    <span className="text-[11px] text-on-surface-variant block truncate">
                      {speaker.role} {speaker.unitName ? `· ${speaker.unitName}` : ''}
                    </span>
                  </div>

                  <span
                    className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border',
                      speaker.organization === 'Presidência da Estaca'
                        ? 'bg-primary/10 text-primary border-primary/20'
                        : speaker.organization === 'Sumo Conselho'
                        ? 'bg-management/10 text-management border-management/20'
                        : 'bg-surface-container-high text-on-surface-variant border-outline-variant/30'
                    )}
                  >
                    {speaker.organization}
                  </span>
                </button>
              ))
            ) : query.trim() ? (
              <div className="p-3 text-center text-xs text-on-surface-variant bg-surface italic">
                Nenhum líder cadastrado com esse nome. Toque acima para usar como orador convidado.
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

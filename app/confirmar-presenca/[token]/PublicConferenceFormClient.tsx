'use client';

import Image from 'next/image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Card,
  Checkbox,
  FloatingDropdownPortal,
  Input,
  MaterialSymbol,
  MatrixLoader,
  PrimaryButton,
  SecondaryButton,
  Select,
  TextArea,
} from '@/components/design-system';
import {
  fetchPublicConferenceForm,
  parseAndValidateBrazilianBirthDate,
  sanitizePublicHttpUrl,
  searchPublicFormMembers,
  submitPublicConferenceForm,
  suggestPublicOrganization,
  type PublicConferenceFormView,
} from '@/lib/services/conference-confirmation-forms';
import {
  buildConferenceThemeCssVars,
  clampImagePosition,
} from '@/lib/services/conference-form-theme';
import type {
  ConferenceConfirmationFormField,
  ConferenceFormSessionSnapshot,
} from '@/lib/types';
import { formatarMascaraData, formatBrazilianPersonName } from '@/lib/utils';
import { normalizeSearchString } from '@/lib/utils/member-search';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function formatSessionDateWithWeekdayBR(dateIso: string, startTime?: string): string {
  try {
    const parsed = parseISO(dateIso);
    const rawWeekday = format(parsed, 'EEEE', { locale: ptBR });
    const weekday = rawWeekday
      ? rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1)
      : '';
    const datePart = format(parsed, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    const timePart = startTime ? ` às ${startTime}` : '';
    return weekday ? `${weekday} · ${datePart}${timePart}` : `${datePart}${timePart}`;
  } catch {
    return `${dateIso}${startTime ? ` às ${startTime}` : ''}`;
  }
}

interface PublicPersonEntry {
  localId: string;
  selectedSessionIds: string[];
  answers: Record<string, string | string[]>;
  matchedMemberRef?: string;
}

function createInitialEntry(
  form: PublicConferenceFormView | null,
  preselectedUnit?: { fieldId: string; unitName: string },
  preselectedSessionIds?: string[]
): PublicPersonEntry {
  const defaultSessions = preselectedSessionIds
    ? [...preselectedSessionIds]
    : form && form.sessionsSnapshot.length === 1
    ? [form.sessionsSnapshot[0].id]
    : [];

  const answers: Record<string, string | string[]> = {};
  if (preselectedUnit && preselectedUnit.unitName) {
    answers[preselectedUnit.fieldId] = preselectedUnit.unitName;
  }

  return {
    localId: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    selectedSessionIds: defaultSessions,
    answers,
    matchedMemberRef: undefined,
  };
}

interface PersonEntrySectionProps {
  token: string;
  form: PublicConferenceFormView;
  entry: PublicPersonEntry;
  index: number;
  totalEntries: number;
  unitField?: ConferenceConfirmationFormField;
  fullNameField?: ConferenceConfirmationFormField;
  birthDateField?: ConferenceConfirmationFormField;
  orgField?: ConferenceConfirmationFormField;
  onUpdateEntry: (
    localId: string,
    updater: (prev: PublicPersonEntry) => PublicPersonEntry
  ) => void;
  onRemoveEntry: (localId: string) => void;
  sectionRef?: (el: HTMLDivElement | null) => void;
}

function PersonEntrySection({
  token,
  form,
  entry,
  index,
  totalEntries,
  unitField,
  fullNameField,
  birthDateField,
  orgField,
  onUpdateEntry,
  onRemoveEntry,
  sectionRef,
}: PersonEntrySectionProps) {
  const [nameSuggestions, setNameSuggestions] = useState<
    Array<{ ref: string; fullName: string }>
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingNames, setIsSearchingNames] = useState(false);

  const nameContainerRef = useRef<HTMLDivElement>(null);
  const nameDropdownRef = useRef<HTMLDivElement>(null);

  const selectedUnit = unitField
    ? String(entry.answers[unitField.id] || '').trim()
    : '';
  const isVisitorUnit =
    selectedUnit.toLowerCase() === 'visitante / outra unidade';
  const transmissionUnitSet = useMemo(
    () =>
      new Set(
        (form.transmissionUnitNames || [])
          .map((name) => normalizeSearchString(name))
          .filter(Boolean)
      ),
    [form.transmissionUnitNames]
  );
  const isSelectedUnitTransmission =
    Boolean(selectedUnit) &&
    !isVisitorUnit &&
    transmissionUnitSet.has(normalizeSearchString(selectedUnit));
  const currentNameQuery = fullNameField
    ? String(entry.answers[fullNameField.id] || '')
    : '';
  const currentBirthDate = birthDateField
    ? String(entry.answers[birthDateField.id] || '').trim()
    : '';

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (
        nameContainerRef.current &&
        !nameContainerRef.current.contains(target) &&
        (!nameDropdownRef.current || !nameDropdownRef.current.contains(target))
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

  // Debounce da busca de nomes conforme unidade selecionada
  useEffect(() => {
    if (
      form.status !== 'open' ||
      !selectedUnit ||
      isVisitorUnit ||
      entry.matchedMemberRef
    ) {
      setNameSuggestions([]);
      setIsSearchingNames(false);
      return;
    }

    const trimmed = currentNameQuery.trim();
    if (trimmed.length < 3) {
      setNameSuggestions([]);
      setIsSearchingNames(false);
      return;
    }

    let cancelled = false;
    setIsSearchingNames(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchPublicFormMembers(token, selectedUnit, trimmed);
        if (!cancelled) {
          setNameSuggestions(results);
        }
      } finally {
        if (!cancelled) {
          setIsSearchingNames(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.status, token, selectedUnit, isVisitorUnit, currentNameQuery, entry.matchedMemberRef]);

  // Sugestão automática de Organização ao preencher data de nascimento válida (10 dígitos)
  useEffect(() => {
    if (form.status !== 'open' || !orgField || currentBirthDate.length !== 10) {
      return;
    }
    const parsed = parseAndValidateBrazilianBirthDate(currentBirthDate);
    if (!parsed.valid) return;

    let cancelled = false;
    async function resolveOrg() {
      const suggested = await suggestPublicOrganization(
        token,
        currentBirthDate,
        entry.matchedMemberRef
      );
      if (cancelled || !suggested || !orgField) return;

      const options = orgField.options || [];
      const exactOrCaseMatch =
        options.find((opt) => opt.toLowerCase() === suggested.toLowerCase()) ||
        suggested;

      onUpdateEntry(entry.localId, (prev) => ({
        ...prev,
        answers: {
          ...prev.answers,
          [orgField.id]: exactOrCaseMatch,
        },
      }));
    }

    void resolveOrg();
    return () => {
      cancelled = true;
    };
  }, [
    form.status,
    token,
    currentBirthDate,
    entry.matchedMemberRef,
    entry.localId,
    orgField,
    onUpdateEntry,
  ]);

  const handleCloseSuggestions = useCallback(() => {
    setShowSuggestions(false);
  }, []);

  const toggleSession = (sessionId: string) => {
    onUpdateEntry(entry.localId, (prev) => ({
      ...prev,
      selectedSessionIds: prev.selectedSessionIds.includes(sessionId)
        ? prev.selectedSessionIds.filter((id) => id !== sessionId)
        : [...prev.selectedSessionIds, sessionId],
    }));
  };

  const toggleMultipleOption = (fieldId: string, option: string) => {
    onUpdateEntry(entry.localId, (prev) => {
      const current = Array.isArray(prev.answers[fieldId])
        ? (prev.answers[fieldId] as string[])
        : [];
      const next = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return {
        ...prev,
        answers: {
          ...prev.answers,
          [fieldId]: next,
        },
      };
    });
  };

  const handleSelectUnit = (fieldId: string, nextUnit: string) => {
    setNameSuggestions([]);
    setShowSuggestions(false);
    onUpdateEntry(entry.localId, (prev) => {
      const nextAnswers = { ...prev.answers, [fieldId]: nextUnit };
      if (fullNameField && !nextUnit) {
        nextAnswers[fullNameField.id] = '';
      }
      return {
        ...prev,
        matchedMemberRef: undefined,
        answers: nextAnswers,
      };
    });
  };

  const handleSelectSuggestedMember = (option: { ref: string; fullName: string }) => {
    if (!fullNameField) return;
    setNameSuggestions([]);
    setShowSuggestions(false);
    onUpdateEntry(entry.localId, (prev) => ({
      ...prev,
      matchedMemberRef: option.ref,
      answers: {
        ...prev.answers,
        [fullNameField.id]: option.fullName,
      },
    }));
  };

  const hasDropdownSuggestions =
    showSuggestions &&
    Boolean(selectedUnit) &&
    !isVisitorUnit &&
    !entry.matchedMemberRef &&
    (nameSuggestions.length > 0 ||
      (isSearchingNames && currentNameQuery.trim().length >= 3));

  return (
    <div ref={sectionRef} className="space-y-4">
      {totalEntries > 1 && (
        <div className="flex items-center justify-between gap-2 px-1 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-primary text-on-primary text-xs font-bold inline-flex items-center justify-center shrink-0">
              {index + 1}
            </span>
            <h2 className="text-sm sm:text-base font-bold text-on-surface">
              Pessoa {index + 1}
              {currentNameQuery.trim() ? ` · ${currentNameQuery.trim()}` : ''}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onRemoveEntry(entry.localId)}
            className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold text-on-error-container hover:bg-error-container/50 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="delete" size={16} />
            <span>Remover</span>
          </button>
        </div>
      )}

      {/* Seleção de Sessões (quando há mais de 1 sessão vinculada) */}
      {form.sessionsSnapshot.length > 1 && (
        <Card className="p-5 border border-outline-variant/40 bg-surface space-y-3">
          <div>
            <h3 className="text-base font-bold text-on-surface">
              Em qual(is) sessão(ões) participará?{' '}
              <span className="text-on-error-container">*</span>
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Marque todas as sessões em que estará presente.
            </p>
          </div>

          <div className="space-y-2.5">
            {form.sessionsSnapshot.map((session) => (
              <div
                key={session.id}
                className="p-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/40"
              >
                <Checkbox
                  checked={entry.selectedSessionIds.includes(session.id)}
                  onChange={() => toggleSession(session.id)}
                  label={session.title}
                  description={formatSessionDateWithWeekdayBR(session.date, session.startTime)}
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Perguntas */}
      {form.fields.map((field) => {
        const currentValue = entry.answers[field.id];
        const strValue = Array.isArray(currentValue)
          ? ''
          : String(currentValue || '');
        const arrValue = Array.isArray(currentValue) ? currentValue : [];

        const isUnitField = field.systemRole === 'unit';
        const isFullNameField = field.systemRole === 'full_name';
        const isBirthDateField =
          field.systemRole === 'birth_date' || field.type === 'birth_date';
        const isNameBlocked =
          isFullNameField && Boolean(unitField) && !selectedUnit;

        return (
          <Card
            key={`${entry.localId}_${field.id}`}
            className="p-5 border border-outline-variant/40 bg-surface space-y-3"
          >
            <label className="text-sm sm:text-base font-semibold text-on-surface block">
              {field.label}{' '}
              {field.required && (
                <span className="text-on-error-container" aria-hidden="true">
                  *
                </span>
              )}
            </label>

            {field.imageUrl && (
              <div className="rounded-xl overflow-hidden border border-outline-variant/30 bg-surface-container-low">
                <Image
                  src={field.imageUrl}
                  alt={field.label}
                  width={800}
                  height={450}
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  className="w-full h-auto max-h-64 object-contain"
                />
              </div>
            )}

            {isFullNameField ? (
              <div className="space-y-1.5">
                <div
                  ref={nameContainerRef}
                  data-autocomplete-field={!isVisitorUnit ? 'true' : undefined}
                  className="relative w-full"
                >
                  <Input
                    required={field.required}
                    disabled={isNameBlocked}
                    autoComplete="off"
                    autoCapitalize="words"
                    value={strValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdateEntry(entry.localId, (prev) => ({
                        ...prev,
                        matchedMemberRef: undefined,
                        answers: { ...prev.answers, [field.id]: val },
                      }));
                      setShowSuggestions(true);
                    }}
                    onBlur={() => {
                      if (!entry.matchedMemberRef && strValue.trim()) {
                        const formatted = formatBrazilianPersonName(strValue);
                        if (formatted !== strValue) {
                          onUpdateEntry(entry.localId, (prev) => ({
                            ...prev,
                            answers: { ...prev.answers, [field.id]: formatted },
                          }));
                        }
                      }
                    }}
                    onFocus={() => {
                      if (
                        !isNameBlocked &&
                        !entry.matchedMemberRef &&
                        strValue.trim().length >= 3
                      ) {
                        setShowSuggestions(true);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setShowSuggestions(false);
                      }
                    }}
                    placeholder={
                      isNameBlocked
                        ? 'Selecione primeiro a unidade...'
                        : field.placeholder || 'Digite seu nome completo'
                    }
                    iconRight={
                      strValue && !isNameBlocked ? (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setNameSuggestions([]);
                            setShowSuggestions(false);
                            onUpdateEntry(entry.localId, (prev) => ({
                              ...prev,
                              matchedMemberRef: undefined,
                              answers: { ...prev.answers, [field.id]: '' },
                            }));
                          }}
                          className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                          aria-label="Limpar nome"
                        >
                          <MaterialSymbol name="close" size={18} />
                        </button>
                      ) : undefined
                    }
                  />

                  <FloatingDropdownPortal
                    isOpen={hasDropdownSuggestions}
                    anchorRef={nameContainerRef}
                    dropdownRef={nameDropdownRef}
                    onRequestClose={handleCloseSuggestions}
                    className="divide-y divide-outline-variant/30"
                  >
                    {isSearchingNames && nameSuggestions.length === 0 ? (
                      <div className="px-3.5 py-3 text-xs text-on-surface-variant">
                        Buscando nomes na unidade...
                      </div>
                    ) : (
                      nameSuggestions.map((option) => (
                        <button
                          key={option.ref}
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="w-full text-left px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-on-surface hover:bg-surface-container-low focus:bg-surface-container-low focus:outline-none cursor-pointer flex items-center justify-between gap-2"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestedMember(option);
                          }}
                          onClick={() => {
                            handleSelectSuggestedMember(option);
                          }}
                        >
                          <span>{option.fullName}</span>
                        </button>
                      ))
                    )}
                  </FloatingDropdownPortal>
                </div>

                {isNameBlocked ? (
                  <p className="text-xs text-on-surface-variant">
                    Escolha primeiro a unidade para liberar o campo de nome.
                  </p>
                ) : !isVisitorUnit ? (
                  <p className="text-xs text-on-surface-variant">
                    Selecione entre os da lista se encontrar
                  </p>
                ) : null}
              </div>
            ) : isBirthDateField ? (
              <Input
                required={field.required}
                inputMode="numeric"
                maxLength={10}
                value={strValue}
                onChange={(e) => {
                  const masked = formatarMascaraData(e.target.value);
                  onUpdateEntry(entry.localId, (prev) => ({
                    ...prev,
                    answers: { ...prev.answers, [field.id]: masked },
                  }));
                }}
                placeholder={field.placeholder || 'DD/MM/AAAA'}
              />
            ) : field.type === 'short_text' ? (
              <Input
                required={field.required}
                value={strValue}
                onChange={(e) =>
                  onUpdateEntry(entry.localId, (prev) => ({
                    ...prev,
                    answers: { ...prev.answers, [field.id]: e.target.value },
                  }))
                }
                placeholder={field.placeholder || 'Sua resposta'}
              />
            ) : null}

            {field.type === 'paragraph' && (
              <TextArea
                required={field.required}
                rows={3}
                value={strValue}
                onChange={(e) =>
                  onUpdateEntry(entry.localId, (prev) => ({
                    ...prev,
                    answers: { ...prev.answers, [field.id]: e.target.value },
                  }))
                }
                placeholder={field.placeholder || 'Sua resposta'}
              />
            )}

            {field.type === 'select' && (
              <div className="space-y-2">
                <Select
                  required={field.required}
                  value={strValue}
                  onChange={(e) => {
                    if (isUnitField) {
                      handleSelectUnit(field.id, e.target.value);
                    } else {
                      onUpdateEntry(entry.localId, (prev) => ({
                        ...prev,
                        answers: { ...prev.answers, [field.id]: e.target.value },
                      }));
                    }
                  }}
                  options={[
                    { value: '', label: 'Selecione uma opção...' },
                    ...(field.options || []).map((opt) => ({
                      value: opt,
                      label: opt,
                    })),
                  ]}
                />

                {isUnitField && isSelectedUnitTransmission && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl bg-primary-container/50 border border-primary/20 px-3 py-2 text-xs text-on-primary-container"
                  >
                    <MaterialSymbol name="cast" size={16} className="shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      A sessão de domingo será transmitida na sua unidade ({selectedUnit}).
                    </p>
                  </div>
                )}
              </div>
            )}

            {field.type === 'single_choice' && (
              <div className="space-y-2">
                {(field.options || []).map((opt) => (
                  <label
                    key={opt}
                    className="flex items-center gap-3 p-3 min-h-[44px] rounded-xl bg-surface-container-low/60 border border-outline-variant/40 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name={`${entry.localId}_${field.id}`}
                      value={opt}
                      checked={strValue === opt}
                      onChange={() =>
                        onUpdateEntry(entry.localId, (prev) => ({
                          ...prev,
                          answers: { ...prev.answers, [field.id]: opt },
                        }))
                      }
                      className="w-4 h-4 accent-primary"
                    />
                    <span className="text-sm font-medium text-on-surface">{opt}</span>
                  </label>
                ))}
              </div>
            )}

            {field.type === 'multiple_choice' && (
              <div className="space-y-2">
                {(field.options || []).map((opt) => (
                  <div
                    key={opt}
                    className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40"
                  >
                    <Checkbox
                      checked={arrValue.includes(opt)}
                      onChange={() => toggleMultipleOption(field.id, opt)}
                      label={opt}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export interface PublicConferenceFormClientProps {
  token: string;
  initialForm: PublicConferenceFormView | null;
}

export function PublicConferenceFormClient({
  token,
  initialForm,
}: PublicConferenceFormClientProps) {
  const [loading, setLoading] = useState(!initialForm);
  const [form, setForm] = useState<PublicConferenceFormView | null>(initialForm);
  const [notFoundError, setNotFoundError] = useState(false);

  const [entries, setEntries] = useState<PublicPersonEntry[]>(() => [
    createInitialEntry(initialForm),
  ]);
  const [honeypotWebsite, setHoneypotWebsite] = useState('');

  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [confirmedPeople, setConfirmedPeople] = useState<
    Array<{ memberName: string; confirmedSessions: ConferenceFormSessionSnapshot[] }> | null
  >(null);

  const formRef = useRef<HTMLFormElement>(null);
  const activeFieldRef = useRef<HTMLElement | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);

  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingScrollIdRef = useRef<string | null>(null);

  // Fallback para testes offline no mesmo navegador usando localStorage
  useEffect(() => {
    if (initialForm) return;
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const loaded = await fetchPublicConferenceForm(token);
        if (!active) return;
        if (!loaded) {
          setNotFoundError(true);
        } else {
          setForm(loaded);
          setEntries([createInitialEntry(loaded)]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [token, initialForm]);

  useEffect(() => {
    if (!pendingScrollIdRef.current) return;
    const targetEl = sectionRefs.current.get(pendingScrollIdRef.current);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    pendingScrollIdRef.current = null;
  }, [entries]);

  // Alinhamento automático dos campos com o teclado virtual em dispositivos móveis
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isMobileEnv = () =>
      window.innerWidth < 768 ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches);

    const isEligibleControl = (el: HTMLElement | null): el is HTMLElement => {
      if (!el) return false;
      if (el.id === 'cf-website') return false;
      if (!formRef.current || !formRef.current.contains(el)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const type = (el as HTMLInputElement).type;
        return !['checkbox', 'radio', 'hidden', 'submit', 'button'].includes(type);
      }
      return false;
    };

    const alignFocusedField = (el: HTMLElement) => {
      if (!isMobileEnv() || !isEligibleControl(el)) return;
      const vv = window.visualViewport;
      const visibleHeight = vv ? vv.height : window.innerHeight;
      const viewportTop = vv ? vv.offsetTop : 0;
      const rect = el.getBoundingClientRect();

      const isAutocomplete = Boolean(el.closest('[data-autocomplete-field="true"]'));
      const bottomClearance = isAutocomplete
        ? Math.min(180, Math.max(96, Math.round(visibleHeight * 0.42)))
        : 28;
      const topClearance = viewportTop + 56;
      const targetBottom = viewportTop + visibleHeight - bottomClearance;

      if (rect.bottom > targetBottom) {
        const neededDown = rect.bottom - targetBottom;
        const maxDownWithoutHidingTop = Math.max(0, rect.top - topClearance);
        const delta = Math.min(neededDown, maxDownWithoutHidingTop);
        if (delta > 6) {
          window.scrollBy({ top: delta, behavior: 'smooth' });
        }
      } else if (rect.top < topClearance) {
        const deltaUp = rect.top - topClearance;
        if (deltaUp < -6) {
          window.scrollBy({ top: deltaUp, behavior: 'smooth' });
        }
      }
    };

    let timers: number[] = [];
    const clearPendingTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const updateKeyboardInset = () => {
      const vv = window.visualViewport;
      if (!vv || !isMobileEnv()) {
        setKeyboardInset(0);
        return;
      }
      const rawInset = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop)
      );
      setKeyboardInset(rawInset >= 80 ? rawInset : 0);
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!isEligibleControl(target)) return;
      activeFieldRef.current = target;
      clearPendingTimers();
      timers.push(window.setTimeout(() => alignFocusedField(target), 120));
      timers.push(window.setTimeout(() => alignFocusedField(target), 320));
    };

    const handleFocusOut = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && activeFieldRef.current === target) {
        activeFieldRef.current = null;
      }
      timers.push(window.setTimeout(updateKeyboardInset, 120));
    };

    const handleViewportResize = () => {
      updateKeyboardInset();
      const active = activeFieldRef.current;
      if (active && document.activeElement === active) {
        alignFocusedField(active);
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    window.visualViewport?.addEventListener('resize', handleViewportResize);

    return () => {
      clearPendingTimers();
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener('resize', handleViewportResize);
    };
  }, []);

  const unitField = useMemo(
    () => form?.fields.find((f) => f.systemRole === 'unit'),
    [form]
  );
  const fullNameField = useMemo(
    () => form?.fields.find((f) => f.systemRole === 'full_name'),
    [form]
  );
  const birthDateField = useMemo(
    () =>
      form?.fields.find(
        (f) => f.systemRole === 'birth_date' || f.type === 'birth_date'
      ),
    [form]
  );
  const orgField = useMemo(
    () => form?.fields.find((f) => f.systemRole === 'organization'),
    [form]
  );

  const handleUpdateEntry = useCallback(
    (localId: string, updater: (prev: PublicPersonEntry) => PublicPersonEntry) => {
      setEntries((prev) =>
        prev.map((item) => (item.localId === localId ? updater(item) : item))
      );
    },
    []
  );

  const handleRemoveEntry = useCallback((localId: string) => {
    setEntries((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item.localId !== localId)
    );
  }, []);

  const handleAddPerson = () => {
    if (!form || entries.length >= 15) return;
    const lastEntry = entries[entries.length - 1];
    const lastUnitName =
      unitField && lastEntry ? String(lastEntry.answers[unitField.id] || '').trim() : '';

    const newEntry = createInitialEntry(
      form,
      unitField && lastUnitName
        ? { fieldId: unitField.id, unitName: lastUnitName }
        : undefined,
      lastEntry?.selectedSessionIds
    );
    pendingScrollIdRef.current = newEntry.localId;
    setSubmitError('');
    setEntries((prev) => [...prev, newEntry]);
  };

  const handleClearForm = () => {
    setSubmitError('');
    setEntries([createInitialEntry(form)]);
  };

  const handleResetForAnother = () => {
    setConfirmedPeople(null);
    setSubmitError('');
    setEntries([createInitialEntry(form)]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || isSubmitting || submittingRef.current) return;
    setSubmitError('');

    if (unitField) {
      for (let i = 0; i < entries.length; i++) {
        const uVal = String(entries[i].answers[unitField.id] || '').trim();
        if (!uVal) {
          setSubmitError(
            entries.length > 1
              ? `Pessoa ${i + 1}: selecione primeiro a unidade.`
              : 'Selecione primeiro sua unidade.'
          );
          return;
        }
      }
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await submitPublicConferenceForm(token, {
        entries: entries.map((item) => ({
          selectedSessionIds: item.selectedSessionIds,
          answers: item.answers,
          matchedMemberRef: item.matchedMemberRef,
        })),
        website: honeypotWebsite || undefined,
      });

      if (!res.ok) {
        setSubmitError(
          res.error || 'Verifique os campos obrigatórios e tente novamente.'
        );
        return;
      }

      if (res.confirmedPeople && res.confirmedPeople.length > 0) {
        setConfirmedPeople(res.confirmedPeople);
      } else {
        setConfirmedPeople(
          entries.map((item) => ({
            memberName: fullNameField
              ? String(item.answers[fullNameField.id] || 'Participante')
              : 'Participante',
            confirmedSessions: form.sessionsSnapshot.filter((s) =>
              item.selectedSessionIds.includes(s.id)
            ),
          }))
        );
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const themeVars = useMemo(
    () => buildConferenceThemeCssVars(form?.themeColor, form?.themeBackgroundTone),
    [form?.themeColor, form?.themeBackgroundTone]
  );

  const headerImageStyle = useMemo(
    () =>
      form?.headerImageFit === 'contain'
        ? undefined
        : { objectPosition: `50% ${clampImagePosition(form?.headerImagePosition)}%` },
    [form?.headerImageFit, form?.headerImagePosition]
  );

  const headerImageClass =
    form?.headerImageFit === 'contain'
      ? 'w-full h-full object-contain'
      : 'w-full h-full object-cover';

  const safeLocationMapsUrl = useMemo(
    () => sanitizePublicHttpUrl(form?.locationMapsUrl),
    [form?.locationMapsUrl]
  );

  return (
    <div
      data-theme="estaca"
      style={themeVars as React.CSSProperties}
      className="min-h-dvh bg-background py-6 px-3 sm:px-4 flex flex-col items-center transition-colors"
    >
      <div
        className="w-full max-w-2xl space-y-4 pb-10"
        style={keyboardInset > 0 ? { paddingBottom: `${keyboardInset + 112}px` } : undefined}
      >
        {loading ? (
          <Card className="p-8 border border-outline-variant/40 bg-surface flex flex-col items-center gap-3 text-center">
            <MatrixLoader
              variant="scan"
              size="md"
              className="text-primary"
              label="Carregando formulário"
            />
            <p className="text-sm font-medium text-on-surface-variant">
              Carregando formulário de confirmação...
            </p>
          </Card>
        ) : notFoundError || !form ? (
          <Card className="p-6 sm:p-8 border border-outline-variant/40 border-t-[8px] border-t-primary bg-surface text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-warning-container text-on-warning-container mx-auto flex items-center justify-center">
              <MaterialSymbol name="link_off" size={24} />
            </div>
            <h1 className="text-xl font-bold text-on-surface">
              Formulário indisponível
            </h1>
            <p className="text-sm text-on-surface-variant max-w-md mx-auto">
              Este link não foi encontrado ou foi removido pela liderança da Estaca. Caso precise de ajuda, solicite um novo link aos líderes da sua unidade.
            </p>
          </Card>
        ) : form.status === 'closed' ? (
          <Card className="overflow-hidden border border-outline-variant/40 border-t-[8px] border-t-primary bg-surface">
            {form.headerImageUrl && (
              <div className="relative w-full aspect-[3/1] overflow-hidden border-b border-outline-variant/30 bg-surface-container-low">
                <Image
                  src={form.headerImageUrl}
                  alt={form.title}
                  fill
                  unoptimized
                  priority
                  fetchPriority="high"
                  decoding="async"
                  className={headerImageClass}
                  style={headerImageStyle}
                />
              </div>
            )}
            <div className="p-6 sm:p-8 space-y-3">
              <h1 className="text-2xl font-bold text-on-surface">{form.title}</h1>
              <div className="p-4 rounded-xl bg-neutral-container text-on-neutral-container text-sm font-medium flex items-start gap-2.5">
                <MaterialSymbol
                  name={form.isExpired ? 'event_busy' : 'lock'}
                  size={20}
                  className="shrink-0 mt-0.5"
                />
                <span>
                  {form.isExpired
                    ? 'Este link de confirmação foi desativado automaticamente após o encerramento da conferência e não aceita mais novas respostas.'
                    : 'Este formulário foi encerrado pela liderança e não está mais recebendo novas respostas.'}
                </span>
              </div>
            </div>
          </Card>
        ) : confirmedPeople ? (
          <Card className="p-6 sm:p-8 border border-outline-variant/40 border-t-[8px] border-t-primary bg-surface space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="check_circle" size={24} filled />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  {form.stakeName}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
                  {confirmedPeople.length > 1
                    ? `${confirmedPeople.length} presenças confirmadas!`
                    : 'Presença confirmada!'}
                </h1>
                <p className="text-sm text-on-surface-variant">
                  {form.confirmationMessage ||
                    'Sua confirmação de presença foi registrada com sucesso.'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {confirmedPeople.map((person, idx) => (
                <div
                  key={`${person.memberName}_${idx}`}
                  className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/40 space-y-2"
                >
                  <p className="text-sm font-bold text-on-surface">
                    {person.memberName}
                  </p>
                  {person.confirmedSessions.length > 0 && (
                    <div className="space-y-1.5">
                      {person.confirmedSessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-start gap-2 text-xs sm:text-sm text-on-surface"
                        >
                          <MaterialSymbol
                            name="event_available"
                            size={17}
                            className="text-on-success-container shrink-0 mt-0.5"
                          />
                          <div>
                            <span className="font-semibold block">{s.title}</span>
                            <span className="text-xs text-on-surface-variant block">
                              {formatSessionDateWithWeekdayBR(s.date, s.startTime)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleResetForAnother}
                className="min-h-[44px] text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Enviar outra confirmação
              </button>
            </div>
          </Card>
        ) : (
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
            {/* Campo honeypot oculto contra automações */}
            <div
              aria-hidden="true"
              className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none"
            >
              <label htmlFor="cf-website">Website</label>
              <input
                id="cf-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypotWebsite}
                onChange={(e) => setHoneypotWebsite(e.target.value)}
              />
            </div>

            {/* Cartão de Cabeçalho Estilo Google Forms */}
            <Card className="overflow-hidden border border-outline-variant/40 border-t-[8px] border-t-primary bg-surface">
              {form.headerImageUrl && (
                <div className="relative w-full aspect-[3/1] overflow-hidden border-b border-outline-variant/30 bg-surface-container-low">
                  <Image
                    src={form.headerImageUrl}
                    alt={form.title}
                    fill
                    unoptimized
                    priority
                    fetchPriority="high"
                    decoding="async"
                    className={headerImageClass}
                    style={headerImageStyle}
                  />
                </div>
              )}

              <div className="p-5 sm:p-6 space-y-3">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
                  {form.title}
                </h1>

                {form.description && (
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {form.description}
                  </p>
                )}

                {(form.locationAddress || safeLocationMapsUrl) && (
                  <div className="p-3.5 rounded-2xl bg-surface-container-low/80 border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <MaterialSymbol name="location_on" size={20} />
                      </span>
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant block">
                          Local
                        </span>
                        <p className="text-xs sm:text-sm font-semibold text-on-surface leading-snug break-words">
                          {form.locationAddress || 'Localização da Conferência'}
                        </p>
                      </div>
                    </div>

                    {safeLocationMapsUrl && (
                      <a
                        href={safeLocationMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-primary text-on-primary hover:bg-primary-hover transition-colors text-xs font-bold shrink-0 shadow-xs"
                      >
                        <span>Ver no Maps</span>
                        <MaterialSymbol name="directions" size={18} />
                      </a>
                    )}
                  </div>
                )}

                {form.sessionsSnapshot.length === 1 && (
                  <div className="p-3 rounded-xl bg-info-container/60 border border-info-border/50 text-xs sm:text-sm text-on-info-container flex items-start gap-2">
                    <MaterialSymbol name="event" size={18} className="shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-bold block">
                        {form.sessionsSnapshot[0].title}
                      </strong>
                      <span>
                        {formatSessionDateWithWeekdayBR(
                          form.sessionsSnapshot[0].date,
                          form.sessionsSnapshot[0].startTime
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-xs font-medium text-on-error-container pt-1">
                  * Indica pergunta obrigatória
                </p>
              </div>
            </Card>

            {/* Blocos de preenchimento por pessoa */}
            <div className="space-y-6">
              {entries.map((entry, idx) => (
                <PersonEntrySection
                  key={entry.localId}
                  token={token}
                  form={form}
                  entry={entry}
                  index={idx}
                  totalEntries={entries.length}
                  unitField={unitField}
                  fullNameField={fullNameField}
                  birthDateField={birthDateField}
                  orgField={orgField}
                  onUpdateEntry={handleUpdateEntry}
                  onRemoveEntry={handleRemoveEntry}
                  sectionRef={(el) => {
                    if (el) {
                      sectionRefs.current.set(entry.localId, el);
                    } else {
                      sectionRefs.current.delete(entry.localId);
                    }
                  }}
                />
              ))}
            </div>

            {submitError && (
              <div className="p-3.5 rounded-xl bg-error-container text-on-error-container border border-error-border text-sm font-medium flex items-start gap-2">
                <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Acrescentar mais uma pessoa (família / amigo) antes de Enviar e Limpar formulário */}
            <Card className="p-4 border border-dashed border-primary/40 bg-surface-container-low/50 space-y-2">
              <SecondaryButton
                type="button"
                iconLeft="person_add"
                disabled={entries.length >= 15 || isSubmitting}
                onClick={handleAddPerson}
                className="w-full min-h-[48px] justify-center font-semibold"
                id="btn-adicionar-pessoa-formulario"
              >
                Adicionar pessoa
              </SecondaryButton>
              <p className="text-xs text-on-surface-variant text-center leading-relaxed">
                Vai confirmar também para cônjuge, filho, parente ou amigo? Toque acima para adicionar mais uma pessoa antes de enviar.
              </p>
            </Card>

            <div
              role="note"
              className="rounded-xl border border-outline-variant/40 bg-surface-container-low/70 px-3.5 py-2.5 text-xs text-on-surface-variant leading-relaxed"
            >
              Privacidade: os dados informados serão usados exclusivamente pela liderança da Estaca para organizar a conferência. Aplicativo não oficial. Confirmações de menores de 18 anos devem ser preenchidas pelos pais ou responsáveis legais; para correção ou exclusão, contate a liderança da unidade.
            </div>

            {/* Botões finais: Enviar + Limpar formulário */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
              <PrimaryButton
                type="submit"
                isLoading={isSubmitting}
                iconLeft="send"
                className="w-full sm:w-auto min-h-[48px] px-6"
                id="btn-enviar-confirmacao-presenca"
              >
                {entries.length > 1
                  ? `Confirmar presença (${entries.length} pessoas)`
                  : 'Confirmar presença'}
              </PrimaryButton>

              <SecondaryButton
                type="button"
                iconLeft="restart_alt"
                disabled={isSubmitting}
                onClick={handleClearForm}
                className="w-full sm:w-auto min-h-[48px] px-5 justify-center"
                id="btn-limpar-formulario-conferencia"
              >
                Limpar formulário
              </SecondaryButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

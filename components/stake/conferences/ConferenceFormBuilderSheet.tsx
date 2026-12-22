'use client';

import Image from 'next/image';
import React, { useEffect, useRef, useState } from 'react';
import {
  AppBottomSheet,
  Checkbox,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  TextArea,
} from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import {
  compressAndUploadConferenceImage,
  createDefaultConferenceFormFields,
  ensureSystemConferenceFormFields,
  sanitizePublicHttpUrl,
  uploadConferenceHeaderImage,
  type SaveConferenceConfirmationFormInput,
} from '@/lib/services/conference-confirmation-forms';
import {
  CONFERENCE_HEADER_RECOMMENDED_SIZE,
  DEFAULT_CONFERENCE_BACKGROUND_TONE,
  DEFAULT_CONFERENCE_THEME_COLOR,
  GOOGLE_FORMS_THEME_PRESETS,
  buildConferenceThemeBackgroundOptions,
  clampImagePosition,
  normalizeHexColor,
  pickAccessibleOnPrimary,
  type ConferenceFormBackgroundTone,
  type ConferenceFormHeaderImageFit,
} from '@/lib/services/conference-form-theme';
import type {
  ConferenceConfirmationForm,
  ConferenceConfirmationFormField,
  ConferenceFormFieldSystemRole,
  ConferenceFormFieldType,
  StakeConferenceSession,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const FIELD_TYPE_OPTIONS: Array<{ value: ConferenceFormFieldType; label: string }> = [
  { value: 'short_text', label: 'Resposta curta' },
  { value: 'paragraph', label: 'Parágrafo' },
  { value: 'select', label: 'Lista suspensa' },
  { value: 'single_choice', label: 'Múltipla escolha (1 opção)' },
  { value: 'multiple_choice', label: 'Caixas de seleção (várias)' },
  { value: 'birth_date', label: 'Data de nascimento (DD/MM/AAAA)' },
];

const CUSTOM_FIELD_TYPE_OPTIONS = FIELD_TYPE_OPTIONS.filter((o) => o.value !== 'birth_date');

function getSystemRoleBadgeLabel(role: ConferenceFormFieldSystemRole): string {
  switch (role) {
    case 'unit':
      return 'Unidade (padrão)';
    case 'full_name':
      return 'Nome completo (padrão)';
    case 'birth_date':
      return 'Data de nascimento (padrão)';
    case 'organization':
      return 'Organização (padrão)';
  }
}

export interface ConferenceFormBuilderSheetProps {
  isOpen: boolean;
  onClose: () => void;
  stakeId: string;
  conferenceId: string;
  conferenceTitle: string;
  sessions: StakeConferenceSession[];
  unitNames: string[];
  editingForm?: ConferenceConfirmationForm | null;
  onSave: (input: SaveConferenceConfirmationFormInput) => Promise<void> | void;
}

function formatSessionDateShort(dateIso: string): string {
  try {
    return format(parseISO(dateIso), 'dd/MM/yyyy', { locale: ptBR });
  } catch {
    return dateIso;
  }
}

export function ConferenceFormBuilderSheet({
  isOpen,
  onClose,
  stakeId,
  conferenceId,
  conferenceTitle,
  sessions,
  unitNames,
  editingForm,
  onSave,
}: ConferenceFormBuilderSheetProps) {
  const { user } = useSafeAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [locationMapsUrl, setLocationMapsUrl] = useState('');
  const [headerImageUrl, setHeaderImageUrl] = useState<string | undefined>(undefined);
  const [headerOgImageUrl, setHeaderOgImageUrl] = useState<string | undefined>(undefined);
  const [headerImagePosition, setHeaderImagePosition] = useState<number>(50);
  const [headerImageFit, setHeaderImageFit] = useState<ConferenceFormHeaderImageFit>('cover');
  const [themeColor, setThemeColor] = useState<string>(DEFAULT_CONFERENCE_THEME_COLOR);
  const [customHexInput, setCustomHexInput] = useState<string>(DEFAULT_CONFERENCE_THEME_COLOR);
  const [themeBackgroundTone, setThemeBackgroundTone] = useState<ConferenceFormBackgroundTone>(
    DEFAULT_CONFERENCE_BACKGROUND_TONE
  );
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [fields, setFields] = useState<ConferenceConfirmationFormField[]>([]);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingHeader, setIsUploadingHeader] = useState(false);
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null);

  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const customColorPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsUploadingHeader(false);
    setUploadingFieldId(null);
    if (editingForm) {
      const normalizedColor = normalizeHexColor(editingForm.themeColor);
      setTitle(editingForm.title);
      setDescription(editingForm.description || '');
      setLocationAddress(editingForm.locationAddress || '');
      setLocationMapsUrl(editingForm.locationMapsUrl || '');
      setHeaderImageUrl(editingForm.headerImageUrl);
      setHeaderOgImageUrl(editingForm.headerOgImageUrl);
      setHeaderImagePosition(clampImagePosition(editingForm.headerImagePosition));
      setHeaderImageFit(editingForm.headerImageFit === 'contain' ? 'contain' : 'cover');
      setThemeColor(normalizedColor);
      setCustomHexInput(normalizedColor);
      setThemeBackgroundTone(
        editingForm.themeBackgroundTone || DEFAULT_CONFERENCE_BACKGROUND_TONE
      );
      setConfirmationMessage(
        editingForm.confirmationMessage ||
          'Sua confirmação de presença foi registrada com sucesso. Esperamos por você!'
      );
      setSelectedSessionIds(editingForm.sessionIds);
      setFields(ensureSystemConferenceFormFields(editingForm.fields, unitNames));
    } else {
      setTitle(`Confirmação de Presença — ${conferenceTitle}`);
      setDescription('Preencha seus dados abaixo para confirmar sua participação na Conferência da Estaca.');
      setLocationAddress('');
      setLocationMapsUrl('');
      setHeaderImageUrl(undefined);
      setHeaderOgImageUrl(undefined);
      setHeaderImagePosition(50);
      setHeaderImageFit('cover');
      setThemeColor(DEFAULT_CONFERENCE_THEME_COLOR);
      setCustomHexInput(DEFAULT_CONFERENCE_THEME_COLOR);
      setThemeBackgroundTone(DEFAULT_CONFERENCE_BACKGROUND_TONE);
      setConfirmationMessage('Sua confirmação de presença foi registrada com sucesso. Esperamos por você!');
      setSelectedSessionIds(sessions.map((s) => s.id));
      setFields(createDefaultConferenceFormFields(unitNames));
    }
  }, [isOpen, editingForm, conferenceTitle, sessions, unitNames]);

  const toggleSession = (sessionId: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [...prev, sessionId]
    );
  };

  const updateField = (index: number, patch: Partial<ConferenceConfirmationFormField>) => {
    setFields((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, ...patch };
        if (
          (next.type === 'select' || next.type === 'single_choice' || next.type === 'multiple_choice') &&
          (!next.options || next.options.length === 0)
        ) {
          next.options = ['Opção 1', 'Opção 2'];
        }
        return next;
      })
    );
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeField = (index: number) => {
    setFields((prev) => prev.filter((item, idx) => idx !== index || Boolean(item.systemRole)));
  };

  const addCustomField = () => {
    const id = `field_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setFields((prev) => [
      ...prev,
      {
        id,
        label: 'Nova pergunta',
        type: 'short_text',
        required: false,
        placeholder: 'Sua resposta',
      },
    ]);
  };

  const handleHeaderImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setIsUploadingHeader(true);
    try {
      const uploaded = await uploadConferenceHeaderImage(file, user, stakeId, {
        positionYPercent: headerImagePosition,
        fit: headerImageFit,
      });
      setHeaderImageUrl(uploaded.headerImageUrl);
      setHeaderOgImageUrl(uploaded.headerOgImageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem de topo.');
    } finally {
      setIsUploadingHeader(false);
    }
  };

  const handleFieldImageSelect = async (
    fieldIndex: number,
    fieldId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setUploadingFieldId(fieldId);
    try {
      const url = await compressAndUploadConferenceImage(file, user, stakeId);
      updateField(fieldIndex, { imageUrl: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem da pergunta.');
    } finally {
      setUploadingFieldId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Informe o título do formulário.');
      return;
    }
    if (selectedSessionIds.length === 0) {
      setError('Selecione pelo menos uma sessão da conferência.');
      return;
    }
    if (fields.some((f) => !f.label.trim())) {
      setError('Todas as perguntas precisam ter um texto válido.');
      return;
    }

    const rawMaps = locationMapsUrl.trim();
    const safeMapsUrl = rawMaps ? sanitizePublicHttpUrl(rawMaps) : undefined;
    if (rawMaps && !safeMapsUrl) {
      setError('Informe um link válido do Google Maps (ex.: https://maps.app.goo.gl/...).');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        id: editingForm?.id,
        stakeId,
        conferenceId,
        title: title.trim(),
        description: description.trim() || undefined,
        locationAddress: locationAddress.trim() || undefined,
        locationMapsUrl: safeMapsUrl,
        headerImageUrl,
        headerOgImageUrl: headerImageUrl ? headerOgImageUrl : undefined,
        headerImagePosition: headerImageUrl ? headerImagePosition : undefined,
        headerImageFit: headerImageUrl ? headerImageFit : undefined,
        themeColor,
        themeBackgroundTone,
        confirmationMessage: confirmationMessage.trim() || undefined,
        sessionIds: selectedSessionIds,
        fields,
        status: editingForm?.status || 'open',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o formulário.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={editingForm ? 'Editar formulário de presença' : 'Novo formulário de presença'}
      subtitle="Configure as sessões, imagens e perguntas do formulário público"
      className="md:max-w-2xl"
      actions={
        <div className="flex items-center gap-2.5 w-full">
          <SecondaryButton
            type="button"
            className="flex-1 min-h-[44px] justify-center"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            type="submit"
            form="form-builder-conference"
            className="flex-1 min-h-[44px] justify-center"
            isLoading={isSaving}
            iconLeft="save"
          >
            {editingForm ? 'Salvar formulário' : 'Criar formulário'}
          </PrimaryButton>
        </div>
      }
    >
      <form id="form-builder-conference" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-error-container text-on-error-container border border-error-border text-xs font-medium flex items-start gap-2">
            <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Bloco 1: Aparência, Imagem de Topo, Título e Descrição (Estilo Google Forms) */}
        <div
          className="rounded-2xl border border-outline-variant/40 bg-surface p-4 space-y-4 border-t-[6px]"
          style={{ borderTopColor: themeColor }}
        >
          {/* Seletor de Tema (estilo Google Forms: 12 cores + personalizada + 4 tons de fundo) */}
          <div className="space-y-3 pb-3 border-b border-outline-variant/30">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="palette" size={16} />
              </span>
              <div>
                <p className="text-xs font-bold text-on-surface">
                  Cor principal do formulário
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Define a faixa superior, botões e seleções na página pública (padrão Google Forms).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {GOOGLE_FORMS_THEME_PRESETS.map((preset) => {
                const isSelected = themeColor === preset.hex;
                const checkColor = pickAccessibleOnPrimary(preset.hex);
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => {
                      setThemeColor(preset.hex);
                      setCustomHexInput(preset.hex);
                    }}
                    title={preset.name}
                    aria-label={`Cor ${preset.name}`}
                    aria-pressed={isSelected}
                    className={cn(
                      'w-10 h-10 rounded-full inline-flex items-center justify-center transition-transform cursor-pointer border',
                      isSelected
                        ? 'scale-105 ring-2 ring-offset-2 ring-on-surface border-transparent'
                        : 'border-outline-variant/40 hover:scale-105'
                    )}
                    style={{ backgroundColor: preset.hex, color: checkColor }}
                  >
                    {isSelected && <MaterialSymbol name="check" size={18} />}
                  </button>
                );
              })}

              {/* Botão '+' para cor personalizada igual Google Forms */}
              <div className="relative inline-flex items-center gap-1.5">
                <input
                  ref={customColorPickerRef}
                  type="color"
                  value={themeColor}
                  onChange={(e) => {
                    const nextHex = normalizeHexColor(e.target.value);
                    setThemeColor(nextHex);
                    setCustomHexInput(nextHex);
                  }}
                  aria-label="Escolher cor personalizada"
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => customColorPickerRef.current?.click()}
                  title="Cor personalizada"
                  aria-label="Adicionar cor personalizada"
                  className={cn(
                    'w-10 h-10 rounded-full inline-flex items-center justify-center border border-dashed border-outline-variant text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors',
                    !GOOGLE_FORMS_THEME_PRESETS.some((p) => p.hex === themeColor) &&
                      'ring-2 ring-offset-2 ring-on-surface border-transparent'
                  )}
                  style={
                    !GOOGLE_FORMS_THEME_PRESETS.some((p) => p.hex === themeColor)
                      ? {
                          backgroundColor: themeColor,
                          color: pickAccessibleOnPrimary(themeColor),
                        }
                      : undefined
                  }
                >
                  <MaterialSymbol
                    name={
                      GOOGLE_FORMS_THEME_PRESETS.some((p) => p.hex === themeColor)
                        ? 'add'
                        : 'colorize'
                    }
                    size={18}
                  />
                </button>
                <input
                  type="text"
                  maxLength={7}
                  value={customHexInput}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setCustomHexInput(val);
                    if (/^#[0-9A-F]{6}$/.test(val.trim())) {
                      setThemeColor(val.trim());
                    }
                  }}
                  onBlur={() => setCustomHexInput(themeColor)}
                  aria-label="Código hexadecimal da cor"
                  className="w-[5.25rem] h-10 px-2 rounded-xl border border-outline-variant/60 bg-surface text-xs font-mono font-semibold text-on-surface uppercase focus:outline-none focus:border-primary"
                  placeholder="#004F92"
                />
              </div>
            </div>

            {/* 4 tons derivados de cor de fundo da página */}
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-semibold text-on-surface-variant">
                Cor de fundo da página
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {buildConferenceThemeBackgroundOptions(themeColor).map((bgOpt) => {
                  const isBgSelected = themeBackgroundTone === bgOpt.tone;
                  return (
                    <button
                      key={bgOpt.tone}
                      type="button"
                      onClick={() => setThemeBackgroundTone(bgOpt.tone)}
                      aria-pressed={isBgSelected}
                      className={cn(
                        'min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors',
                        isBgSelected
                          ? 'border-primary ring-1 ring-primary text-on-surface bg-surface'
                          : 'border-outline-variant/50 text-on-surface-variant bg-surface hover:bg-surface-container-low'
                      )}
                    >
                      <span
                        className="w-5 h-5 rounded-full border border-outline-variant/60 shrink-0 inline-flex items-center justify-center"
                        style={{ backgroundColor: bgOpt.hex }}
                      >
                        {isBgSelected && (
                          <MaterialSymbol name="check" size={12} className="text-on-surface" />
                        )}
                      </span>
                      <span>{bgOpt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Imagem de cabeçalho (Banner) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="image" size={16} />
                </span>
                <div>
                  <p className="text-xs font-bold text-on-surface">
                    Imagem de topo / cabeçalho (opcional)
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Exibida no topo do formulário e na prévia ao compartilhar no WhatsApp.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={headerFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleHeaderImageSelect(e)}
                />
                <SecondaryButton
                  type="button"
                  iconLeft="add_photo_alternate"
                  isLoading={isUploadingHeader}
                  onClick={() => headerFileInputRef.current?.click()}
                  className="text-xs min-h-[44px] px-3"
                >
                  {headerImageUrl ? 'Trocar imagem' : 'Adicionar imagem'}
                </SecondaryButton>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-[11px] font-semibold text-on-surface-variant">
                  <MaterialSymbol name="aspect_ratio" size={14} />
                  <span>Ideal: {CONFERENCE_HEADER_RECOMMENDED_SIZE}</span>
                </span>
                {headerImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderImageUrl(undefined);
                      setHeaderOgImageUrl(undefined);
                    }}
                    className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-error-container hover:bg-error-container/40 cursor-pointer"
                    aria-label="Remover imagem de topo"
                    title="Remover imagem de topo"
                  >
                    <MaterialSymbol name="delete" size={18} />
                  </button>
                )}
              </div>
            </div>

            {headerImageUrl && (
              <div className="space-y-2.5">
                <div className="relative w-full aspect-[3/1] rounded-xl overflow-hidden border border-outline-variant/40 bg-surface-container-low">
                  <Image
                    src={headerImageUrl}
                    alt="Prévia da imagem de topo do formulário"
                    fill
                    unoptimized
                    className={
                      headerImageFit === 'contain'
                        ? 'w-full h-full object-contain'
                        : 'w-full h-full object-cover'
                    }
                    style={
                      headerImageFit === 'cover'
                        ? { objectPosition: `50% ${headerImagePosition}%` }
                        : undefined
                    }
                  />
                </div>

                {/* Controles de enquadramento / posição da imagem de topo */}
                <div className="p-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface">
                      Enquadramento da imagem
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Topo', fit: 'cover' as const, pos: 0 },
                        { label: 'Centro', fit: 'cover' as const, pos: 50 },
                        { label: 'Base', fit: 'cover' as const, pos: 100 },
                        { label: 'Mostrar inteira', fit: 'contain' as const, pos: 50 },
                      ].map((opt) => {
                        const active =
                          opt.fit === 'contain'
                            ? headerImageFit === 'contain'
                            : headerImageFit === 'cover' && headerImagePosition === opt.pos;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => {
                              setHeaderImageFit(opt.fit);
                              if (opt.fit === 'cover') {
                                setHeaderImagePosition(opt.pos);
                              }
                            }}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer',
                              active
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-surface text-on-surface border-outline-variant/50 hover:bg-surface-container'
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {headerImageFit === 'cover' && (
                    <div className="flex items-center gap-3">
                      <label
                        htmlFor="header-image-pos-slider"
                        className="text-[11px] font-medium text-on-surface-variant shrink-0"
                      >
                        Ajuste vertical:
                      </label>
                      <input
                        id="header-image-pos-slider"
                        type="range"
                        min={0}
                        max={100}
                        value={headerImagePosition}
                        onChange={(e) => setHeaderImagePosition(Number(e.target.value))}
                        className="flex-1 accent-primary cursor-pointer"
                      />
                      <span className="text-xs font-bold tabular-nums text-on-surface w-10 text-right">
                        {headerImagePosition}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <Input
            label="Título do formulário"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Confirmação de Presença — Conferência da Estaca"
          />
          <TextArea
            label="Descrição / orientações aos membros (opcional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Orientações breves sobre horários, trajes ou chegada..."
          />
          <Input
            label="Endereço do local (opcional)"
            value={locationAddress}
            onChange={(e) => setLocationAddress(e.target.value)}
            placeholder="Ex: Rua Exemplo, 123 — Bairro, Cidade"
            iconLeft={<MaterialSymbol name="location_on" size={18} />}
          />
          <Input
            label="Link do Google Maps (opcional)"
            type="url"
            value={locationMapsUrl}
            onChange={(e) => setLocationMapsUrl(e.target.value)}
            placeholder="https://maps.app.goo.gl/..."
            iconLeft={<MaterialSymbol name="map" size={18} />}
            helperText="Se preenchido, aparece um botão clicável para abrir a localização no Google Maps."
          />
          <Input
            label="Mensagem exibida após enviar"
            value={confirmationMessage}
            onChange={(e) => setConfirmationMessage(e.target.value)}
            placeholder="Ex: Sua presença foi confirmada!"
          />
        </div>

        {/* Bloco 2: Sessões vinculadas */}
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="event_available" size={16} />
              </span>
              <h3 className="text-sm font-bold text-on-surface">
                Sessões incluídas neste formulário
              </h3>
            </div>
            <StatusChip
              size="sm"
              variant={selectedSessionIds.length > 1 ? 'info' : 'neutral'}
              label={
                selectedSessionIds.length > 1
                  ? `${selectedSessionIds.length} sessões (membro escolhe)`
                  : selectedSessionIds.length === 1
                  ? 'Sessão individual'
                  : 'Nenhuma selecionada'
              }
            />
          </div>

          <p className="text-xs text-on-surface-variant leading-relaxed">
            {selectedSessionIds.length > 1
              ? 'Como há mais de uma sessão selecionada, o formulário exibirá automaticamente caixas de seleção para o membro marcar em quais sessões estará presente.'
              : 'Selecione 1 sessão para formulário individual ou marque várias sessões para o membro escolher de qual(is) participará.'}
          </p>

          {sessions.length === 0 ? (
            <p className="text-xs font-medium text-on-warning-container bg-warning-container p-3 rounded-xl">
              Nenhuma sessão cadastrada nesta conferência ainda. Adicione uma sessão primeiro.
            </p>
          ) : (
            <div className="space-y-2">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="p-3 rounded-xl bg-surface border border-outline-variant/40"
                >
                  <Checkbox
                    checked={selectedSessionIds.includes(session.id)}
                    onChange={() => toggleSession(session.id)}
                    label={session.title}
                    description={`${formatSessionDateShort(session.date)}${session.startTime ? ` às ${session.startTime}` : ''}${session.location ? ` · ${session.location}` : ''}`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bloco 3: Perguntas (Estilo Google Forms) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-on-surface">
                Perguntas do formulário ({fields.length})
              </h3>
              <p className="text-xs text-on-surface-variant">
                Unidade, Nome completo, Data de nascimento e Organização já vêm prontos; você pode reordená-los e adicionar novas perguntas.
              </p>
            </div>
            <SecondaryButton
              type="button"
              iconLeft="add"
              onClick={addCustomField}
              className="text-xs min-h-[44px] px-3"
            >
              Adicionar pergunta
            </SecondaryButton>
          </div>

          <div className="space-y-3">
            {fields.map((field, idx) => {
              const hasOptions =
                field.type === 'select' ||
                field.type === 'single_choice' ||
                field.type === 'multiple_choice';
              const isSystemField = Boolean(field.systemRole);
              const isMandatorySystemField =
                field.systemRole === 'unit' ||
                field.systemRole === 'full_name' ||
                field.systemRole === 'birth_date';
              const isUploadingThisField = uploadingFieldId === field.id;

              return (
                <div
                  key={field.id}
                  className="p-3.5 rounded-2xl border border-outline-variant/40 bg-surface space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-on-surface-variant">
                        Pergunta {idx + 1}
                      </span>
                      {field.systemRole && (
                        <StatusChip
                          size="sm"
                          variant="info"
                          label={getSystemRoleBadgeLabel(field.systemRole)}
                        />
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveField(idx, -1)}
                        disabled={idx === 0}
                        className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
                        aria-label="Mover pergunta para cima"
                        title="Mover para cima"
                      >
                        <MaterialSymbol name="arrow_upward" size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(idx, 1)}
                        disabled={idx === fields.length - 1}
                        className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
                        aria-label="Mover pergunta para baixo"
                        title="Mover para baixo"
                      >
                        <MaterialSymbol name="arrow_downward" size={18} />
                      </button>
                      {!isSystemField && (
                        <button
                          type="button"
                          onClick={() => removeField(idx)}
                          className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-error-container hover:bg-error-container/50 cursor-pointer"
                          aria-label="Remover pergunta"
                          title="Remover pergunta"
                        >
                          <MaterialSymbol name="delete" size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <Input
                        label="Texto da pergunta"
                        required
                        value={field.label}
                        onChange={(e) => updateField(idx, { label: e.target.value })}
                        placeholder="Ex: Nome completo"
                      />
                    </div>
                    <Select
                      label="Tipo de resposta"
                      value={field.type}
                      disabled={isSystemField}
                      onChange={(e) =>
                        updateField(idx, { type: e.target.value as ConferenceFormFieldType })
                      }
                      options={isSystemField ? FIELD_TYPE_OPTIONS : CUSTOM_FIELD_TYPE_OPTIONS}
                    />
                  </div>

                  {hasOptions && (
                    <TextArea
                      label="Opções (uma por linha)"
                      rows={Math.min(5, Math.max(2, field.options?.length || 2))}
                      value={(field.options || []).join('\n')}
                      onChange={(e) =>
                        updateField(idx, {
                          options: e.target.value.split('\n'),
                        })
                      }
                      placeholder={'Opção 1\nOpção 2'}
                    />
                  )}

                  {/* Imagem opcional da pergunta */}
                  {field.imageUrl && (
                    <div className="rounded-xl overflow-hidden border border-outline-variant/40 bg-surface-container-low p-2 flex items-center justify-between gap-3">
                      <Image
                        src={field.imageUrl}
                        alt={`Imagem da pergunta ${field.label}`}
                        width={320}
                        height={180}
                        unoptimized
                        className="h-auto w-auto max-h-28 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => updateField(idx, { imageUrl: undefined })}
                        className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-error-container hover:bg-error-container/40 shrink-0 cursor-pointer"
                        aria-label="Remover imagem da pergunta"
                        title="Remover imagem"
                      >
                        <MaterialSymbol name="delete" size={18} />
                      </button>
                    </div>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <Checkbox
                      checked={field.required}
                      disabled={isMandatorySystemField}
                      onChange={(e) => updateField(idx, { required: e.target.checked })}
                      label={
                        isMandatorySystemField
                          ? 'Resposta obrigatória (fixo)'
                          : 'Resposta obrigatória'
                      }
                    />

                    <label className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-outline-variant/50 text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={isUploadingThisField}
                        onChange={(e) => void handleFieldImageSelect(idx, field.id, e)}
                      />
                      <MaterialSymbol name="add_photo_alternate" size={16} />
                      <span>
                        {isUploadingThisField
                          ? 'Enviando...'
                          : field.imageUrl
                          ? 'Trocar imagem'
                          : 'Imagem na pergunta'}
                      </span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </form>
    </AppBottomSheet>
  );
}

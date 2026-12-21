"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { SacramentalMinutesService, resolveAtaUnitDisplay } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord } from '@/lib/types';
import { Card, PrimaryButton, SecondaryButton, MaterialSymbol, Input, StatusChip, Switch, toast, FadeIn, SlideUp } from '@/components/design-system';
import { SubpageHeader } from '@/components/design-system/navigation/SubpageHeader';
import { format, isSunday, nextSunday, addDays, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { generateId } from '@/lib/utils/id';

export default function NovaAtaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetGroupId = searchParams.get('groupId') || undefined;
  const initialDate = searchParams.get('date');
  
  const upcomingSundays = useMemo(() => {
    const now = new Date();
    const firstSun = isSunday(now) ? startOfDay(now) : nextSunday(now);
    const secondSun = addDays(firstSun, 7);
    const thirdSun = addDays(firstSun, 14);
    return [
      { date: firstSun, str: format(firstSun, 'yyyy-MM-dd'), label: 'Próximo domingo' },
      { date: secondSun, str: format(secondSun, 'yyyy-MM-dd'), label: 'Domingo seguinte' },
      { date: thirdSun, str: format(thirdSun, 'yyyy-MM-dd'), label: 'Em 2 semanas' },
    ];
  }, []);

  const defaultDateStr = useMemo(() => {
    if (initialDate) return initialDate;
    const now = new Date();
    const firstSun = isSunday(now) ? startOfDay(now) : nextSunday(now);
    return format(firstSun, 'yyyy-MM-dd');
  }, [initialDate]);

  const [dateStr, setDateStr] = useState<string>(defaultDateStr);
  const [time, setTime] = useState<string>('');
  const [unitType, setUnitType] = useState<'ala' | 'ramo'>('ala');
  const [unitName, setUnitName] = useState<string>('');
  const [isFastAndTestimony, setIsFastAndTestimony] = useState<boolean>(() => {
    const parts = defaultDateStr.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return parts[2] <= 7;
    }
    const now = new Date();
    const firstSun = isSunday(now) ? startOfDay(now) : nextSunday(now);
    return firstSun.getDate() <= 7;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSelectDate = (selectedStr: string) => {
    setDateStr(selectedStr);
    if (!selectedStr) return;
    const parts = selectedStr.split('-').map(Number);
    if (parts.length === 3) {
      const dayOfMonth = parts[2];
      // 1st sunday of month is typically fast & testimony
      if (dayOfMonth <= 7) {
        setIsFastAndTestimony(true);
      } else {
        setIsFastAndTestimony(false);
      }
    }
  };

  useEffect(() => {
    if (user?.unitId) {
      const profile = db.getUnitProfile(user.unitId);
      const unit = db.getUnit(user.unitId);
      
      const { unitType: detectedType, fullUnitName: formattedName } = resolveAtaUnitDisplay(unit, profile);
      setUnitType(detectedType);

      if (targetGroupId) {
        const group = db.getGroup(targetGroupId);
        if (group) {
          setUnitName(group.name);
          if (group.time) {
            setTime(group.time);
          } else if (profile?.sacramentMeeting?.time) {
            setTime(profile.sacramentMeeting.time);
          }
          return;
        }
      }

      setUnitName(formattedName);

      if (profile?.sacramentMeeting?.time) {
        setTime(profile.sacramentMeeting.time);
      }
    }
  }, [user, targetGroupId]);

  const validation = useMemo(() => {
    if (!dateStr) return { isValid: false, message: 'Selecione uma data para a reunião.' };
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
      return { isValid: false, message: 'Data inválida.' };
    }
    const [y, m, d] = parts;
    const dateObj = new Date(y, m - 1, d, 12, 0, 0);
    
    if (!isSunday(dateObj)) {
      return { 
        isValid: false, 
        message: 'A data selecionada não é um domingo. Reuniões sacramentais ocorrem aos domingos.' 
      };
    }

    if (user?.unitId) {
      const existing = SacramentalMinutesService.getByDate(user.unitId, dateStr, targetGroupId || null);
      if (existing) {
        return { 
          isValid: false, 
          existingId: existing.id,
          message: 'Já existe uma ata sacramental cadastrada para este domingo.' 
        };
      }
    }

    return { isValid: true, message: null };
  }, [dateStr, user, targetGroupId]);

  const handleCreate = () => {
    if (!validation.isValid || !user?.unitId || isSubmitting) return;

    const existingNow = SacramentalMinutesService.getByDate(user.unitId, dateStr, targetGroupId || null);
    if (existingNow) {
      toast.error('Já existe uma ata sacramental cadastrada para este domingo.');
      router.push(`/unidade/atas/${existingNow.id}`);
      return;
    }

    try {
      setIsSubmitting(true);
      const group = targetGroupId ? db.getGroup(targetGroupId) : undefined;
      const newRecord: SacramentalMeetingRecord = {
        id: generateId(),
        unitId: user.unitId,
        groupId: targetGroupId,
        groupName: group?.name || (targetGroupId ? unitName : undefined),
        date: dateStr,
        time: time.trim() || undefined,
        unitType,
        unitName: unitName.trim() || undefined,
        isFastAndTestimony,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        releases: [],
        sustainings: [],
        ordinations: [],
        welcomes: [],
        messages: [],
      };

      SacramentalMinutesService.save(newRecord);
      toast.success('Ata sacramental criada com sucesso.');
      router.push(`/unidade/atas/${newRecord.id}`);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a ata. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      {/* Top Header App-First */}
      <FadeIn delay={0.05}>
        <SubpageHeader
          title="Registrar Nova Ata"
          subtitle="Escolha o domingo e os dados iniciais da reunião."
          backHref="/unidade/atas"
          backLabel="Voltar para atas"
          badge={targetGroupId && unitName ? <StatusChip label={unitName} variant="primary" size="sm" /> : undefined}
        />
      </FadeIn>

      <SlideUp delay={0.1}>
        <div className="w-full max-w-2xl mx-auto mt-1">
          <Card className="p-4 sm:p-6 shadow-card border border-surface-container/60">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreate();
              }}
              noValidate
              className="space-y-6"
            >
              {/* DATA DA REUNIÃO */}
              <fieldset className="space-y-3 border-0 p-0 m-0">
                <legend className="text-sm font-bold text-on-surface block">
                  1. Domingo da Reunião
                </legend>

                {/* Quick Sunday Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {upcomingSundays.map((sun) => {
                    const isSelected = dateStr === sun.str;
                    const existingAta = user?.unitId
                      ? SacramentalMinutesService.getByDate(user.unitId, sun.str, targetGroupId || null)
                      : undefined;
                    const isFirstSunday = sun.date.getDate() <= 7;

                    return (
                      <button
                        key={sun.str}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectDate(sun.str)}
                        className={`min-h-[56px] p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1.5 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isSelected
                            ? 'border-primary bg-primary-container/25 ring-2 ring-primary/35 shadow-xs'
                            : 'border-outline-variant/60 bg-surface hover:bg-surface-container-low text-on-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className={`text-xs font-semibold ${isSelected ? 'text-primary' : 'text-on-surface-variant'}`}>
                            {sun.label}
                          </span>
                          {isSelected && (
                            <MaterialSymbol name="check_circle" size={18} className="text-primary shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 flex-wrap w-full">
                          <span className="text-sm font-bold text-on-surface capitalize">
                            {format(sun.date, "dd 'de' MMM", { locale: ptBR })}
                          </span>
                          {existingAta ? (
                            <StatusChip label="Já criada" variant="success" size="sm" />
                          ) : isFirstSunday ? (
                            <span className="text-[11px] font-medium text-on-surface-variant">
                              1º dom · Jejum
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <label htmlFor="ata-date" className="text-xs text-on-surface-variant block mb-1.5 font-medium">
                    Ou selecione outra data
                  </label>
                  <input
                    id="ata-date"
                    name="date"
                    type="date"
                    aria-invalid={!validation.isValid || undefined}
                    aria-describedby={!validation.isValid ? 'ata-date-feedback' : undefined}
                    className="min-h-[48px] bg-surface border border-outline-variant/60 rounded-xl px-4 py-2.5 text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 w-full text-base sm:text-sm font-medium transition-colors"
                    value={dateStr}
                    onChange={(e) => handleSelectDate(e.target.value)}
                  />
                </div>

                {/* Validation Feedback */}
                {!validation.isValid && validation.message && (
                  <div
                    id="ata-date-feedback"
                    role="alert"
                    className={`p-3.5 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                      validation.existingId
                        ? 'bg-warning-container text-on-warning-container border-warning-border'
                        : 'bg-error-container text-on-error-container border-error-border'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-2">
                      <MaterialSymbol name={validation.existingId ? "warning" : "error"} size={18} className="shrink-0 mt-0.5 sm:mt-0" />
                      <span className="font-semibold leading-snug">{validation.message}</span>
                    </div>
                    {validation.existingId ? (
                      <button
                        type="button"
                        onClick={() => router.push(`/unidade/atas/${validation.existingId}`)}
                        className="min-h-[44px] px-3.5 py-2 bg-surface text-on-surface border border-warning-border rounded-xl font-bold text-xs hover:bg-surface-container-low shrink-0 w-full sm:w-auto transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Abrir ata existente
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectDate(upcomingSundays[0].str)}
                        className="min-h-[44px] px-3.5 py-2 bg-surface text-on-surface border border-error-border rounded-xl font-bold text-xs hover:bg-surface-container-low shrink-0 w-full sm:w-auto transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Usar próximo domingo
                      </button>
                    )}
                  </div>
                )}
              </fieldset>

              {/* 2. DADOS BÁSICOS DA REUNIÃO */}
              <fieldset className="pt-5 border-t border-outline-variant/30 space-y-4 border-x-0 border-b-0 p-0 m-0">
                <legend className="text-sm font-bold text-on-surface block pt-1">
                  2. Informações Básicas
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    type="time"
                    name="time"
                    label="Horário da Reunião"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    placeholder="Ex: 09:00"
                    className="h-12 text-base sm:text-sm"
                  />
                  <Input
                    name="unitName"
                    label="Unidade"
                    value={unitName}
                    readOnly
                    disabled
                    helperText={targetGroupId ? "Grupo vinculado" : "Identificação automática"}
                    className="h-12 text-base sm:text-sm"
                  />
                </div>

                {/* JEJUM E TESTEMUNHO */}
                <div className="pt-1 bg-surface-container-low rounded-xl border border-outline-variant/40 px-4 py-3">
                  <Switch
                    name="isFastAndTestimony"
                    label="Domingo de Jejum e Testemunho"
                    description="Geralmente ocorre no primeiro domingo do mês. Substitui os discursos preparados por testemunhos voluntários da congregação."
                    checked={isFastAndTestimony}
                    onCheckedChange={(checked) => setIsFastAndTestimony(checked)}
                  />
                </div>
              </fieldset>

              {/* BOTÕES DE AÇÃO (THUMB ZONE MOBILE-FIRST) */}
              <div className="pt-5 border-t border-outline-variant/30 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <SecondaryButton
                  type="button"
                  onClick={() => router.back()}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto justify-center"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  disabled={!validation.isValid || isSubmitting}
                  isLoading={isSubmitting}
                  iconRight="arrow_forward"
                  className="w-full sm:w-auto justify-center"
                >
                  Criar e abrir ata
                </PrimaryButton>
              </div>
            </form>
          </Card>
        </div>
      </SlideUp>
    </div>
  );
}

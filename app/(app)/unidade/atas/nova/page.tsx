"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import { SacramentalMeetingRecord } from '@/lib/types';
import { Card, PrimaryButton, SecondaryButton, MaterialSymbol, Input, toast, FadeIn, SlideUp } from '@/components/design-system';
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

  const [dateStr, setDateStr] = useState<string>(() => {
    if (initialDate) return initialDate;
    const now = new Date();
    const firstSun = isSunday(now) ? startOfDay(now) : nextSunday(now);
    return format(firstSun, 'yyyy-MM-dd');
  });
  const [time, setTime] = useState<string>('');
  const [unitType, setUnitType] = useState<'ala' | 'ramo'>('ala');
  const [unitName, setUnitName] = useState<string>('');
  const [isFastAndTestimony, setIsFastAndTestimony] = useState<boolean>(() => {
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
      
      let detectedType: 'ala' | 'ramo' = 'ala';
      if (profile?.unitType === 'ramo' || (!profile?.unitType && unit?.name?.toLowerCase().startsWith('ramo'))) {
        detectedType = 'ramo';
      } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit?.name?.toLowerCase().startsWith('ala'))) {
        detectedType = 'ala';
      }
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

      const rawName = unit?.name || '';
      const cleanName = rawName.replace(/^(ala|ramo)\s+/i, '').trim();
      const typeLabel = detectedType === 'ramo' ? 'Ramo' : 'Ala';
      const formattedName = cleanName ? `${typeLabel} ${cleanName}` : (rawName || typeLabel);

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
      toast.error('Não foi possível salvar a ata. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      {/* Top Header App-First */}
      <FadeIn delay={0.05}>
        <div className="flex items-center gap-3 pt-1">
          <button 
            type="button"
            onClick={() => router.back()}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface hover:bg-surface-container border border-outline-variant/40 text-on-surface-variant hover:text-on-surface transition-colors shrink-0 shadow-xs"
            title="Voltar"
            aria-label="Voltar"
          >
            <MaterialSymbol name="arrow_back" size={20} />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Registrar Nova Ata
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Selecione o domingo e os dados iniciais da reunião sacramental.
            </p>
          </div>
        </div>
      </FadeIn>

      <SlideUp delay={0.1}>
        <div className="w-full max-w-2xl mx-auto mt-2">
          <Card className="p-5 sm:p-6 space-y-6 shadow-card border border-surface-container/60">
            {/* DATA DA REUNIÃO */}
            <div className="space-y-3">
              <label className="text-sm font-bold text-on-surface block">
                1. Domingo da Reunião
              </label>
              
              {/* Quick Sunday Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {upcomingSundays.map((sun) => {
                  const isSelected = dateStr === sun.str;
                  return (
                    <button
                      key={sun.str}
                      type="button"
                      onClick={() => handleSelectDate(sun.str)}
                      className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 cursor-pointer select-none ${
                        isSelected 
                          ? 'border-primary bg-primary-container/20 ring-2 ring-primary/40 text-primary font-bold shadow-xs' 
                          : 'border-outline-variant/60 hover:bg-surface-container-low text-on-surface'
                      }`}
                    >
                      <span className={`text-[11px] uppercase font-bold ${isSelected ? 'text-primary' : 'text-on-surface-variant'}`}>
                        {sun.label}
                      </span>
                      <span className="text-sm font-bold text-on-surface">
                        {format(sun.date, "dd 'de' MMM", { locale: ptBR })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2">
                <span className="text-xs text-on-surface-variant block mb-1.5 font-medium">
                  Ou selecione outra data:
                </span>
                <input 
                  type="date"
                  className="bg-surface border border-outline-variant/60 rounded-xl px-4 py-2.5 text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 w-full text-sm font-medium transition-colors"
                  value={dateStr}
                  onChange={(e) => handleSelectDate(e.target.value)}
                />
              </div>

              {/* Validation Feedback */}
              {!validation.isValid && validation.message && (
                <div className={`p-3.5 rounded-xl text-xs flex items-center justify-between gap-3 ${
                  validation.existingId 
                    ? 'bg-attention-container text-attention-deep border border-attention/30'
                    : 'bg-error-container/40 text-on-error-container border border-error/20'
                }`}>
                  <div className="flex items-center gap-2">
                    <MaterialSymbol name={validation.existingId ? "warning" : "error"} size={18} className="shrink-0" />
                    <span className="font-medium">{validation.message}</span>
                  </div>
                  {validation.existingId && (
                    <button
                      type="button"
                      onClick={() => router.push(`/unidade/atas/${validation.existingId}`)}
                      className="px-3 py-1 bg-attention-deep text-white rounded-lg font-bold text-xs hover:opacity-90 shrink-0"
                    >
                      Abrir ata
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. DADOS BÁSICOS DA REUNIÃO */}
            <div className="pt-5 border-t border-outline-variant/30 space-y-4">
              <label className="text-sm font-bold text-on-surface block">
                2. Informações Básicas
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input 
                  label="Horário da Reunião"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  placeholder="Ex: 09:00"
                />
                <Input 
                  label="Unidade"
                  value={unitName}
                  readOnly
                  disabled
                  helperText={targetGroupId ? "Grupo vinculado" : "Identificação automática"}
                />
              </div>

              {/* JEJUM E TESTEMUNHO */}
              <div className="pt-1">
                <label className="flex items-start gap-3 p-3.5 bg-surface-container-low hover:bg-surface-container rounded-xl border border-outline-variant/40 cursor-pointer transition select-none">
                  <input 
                    type="checkbox" 
                    checked={isFastAndTestimony} 
                    onChange={(e) => setIsFastAndTestimony(e.target.checked)}
                    className="w-5 h-5 rounded border-outline text-primary accent-primary focus:ring-primary mt-0.5"
                  />
                  <div>
                    <span className="text-sm font-bold text-on-surface block">Domingo de Jejum e Testemunho</span>
                    <span className="text-xs text-on-surface-variant block mt-0.5 leading-relaxed">
                      Geralmente ocorre no primeiro domingo do mês. Substitui os discursos preparados por testemunhos voluntários da congregação.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* BOTÕES DE AÇÃO */}
            <div className="pt-6 border-t border-outline-variant/30 flex flex-col sm:flex-row items-center justify-end gap-3">
              <SecondaryButton 
                onClick={() => router.back()} 
                disabled={isSubmitting} 
                className="w-full sm:w-auto justify-center"
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton 
                onClick={handleCreate} 
                disabled={!validation.isValid || isSubmitting}
                isLoading={isSubmitting}
                iconRight="arrow_forward"
                className="w-full sm:w-auto justify-center"
              >
                Salvar ata
              </PrimaryButton>
            </div>
          </Card>
        </div>
      </SlideUp>
    </div>
  );
}

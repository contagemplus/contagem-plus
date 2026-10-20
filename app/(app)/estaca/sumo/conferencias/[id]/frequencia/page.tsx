'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  IconBadge,
  Input,
  Select,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getStakeConferenceDetail,
  saveStakeConferenceAttendance,
  applyStakeConferenceAttendanceDeltas,
  syncSundayConferenceAttendance,
  updateStakeConference,
  DEFAULT_UNIT_STICKER_COLORS,
  canManageStakeConference,
} from '@/lib/services/stake-conferences';
import { db } from '@/lib/storage';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { StakeConferenceSession, Unit } from '@/lib/types';

export default function ConferenceAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  const { stake, units: stakeUnits } = useStakeScope();
  const { user } = useAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Sessão Selecionada
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');

  // Contagens base registradas no banco para a sessão ativa { unitId: quantity }
  const [baseValues, setBaseValues] = useState<Record<string, number>>({});
  // Modificações/acréscimos realizados pelo líder neste dispositivo { unitId: delta }
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Modal de Configuração de Cores dos Adesivos
  const [colorModalOpen, setColorModalOpen] = useState(false);
  const [tempUnitColors, setTempUnitColors] = useState<Record<string, string>>({});

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = mounted ? canManageStakeConference(user) : true;

  const detail = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey]);

  const conference = detail?.conference;
  const allSessions = detail?.sessions || [];
  const attendances = detail?.attendances || [];
  const transmissions = detail?.transmissions || [];

  // Filtra as sessões formais (excluindo atividade cultural de abertura de sexta-feira)
  const formalSessions = useMemo(() => {
    return allSessions.filter((s) => s.type !== 'opening_event');
  }, [allSessions]);

  // Define sessão inicial
  useEffect(() => {
    if (formalSessions.length > 0 && !selectedSessionId) {
      // Prioriza a Sessão Geral se existir, senão a primeira
      const general = formalSessions.find((s) => s.type === 'general_session');
      setSelectedSessionId(general ? general.id : formalSessions[0].id);
    }
  }, [formalSessions, selectedSessionId]);

  const activeSession = useMemo(() => {
    return formalSessions.find((s) => s.id === selectedSessionId) || formalSessions[0];
  }, [formalSessions, selectedSessionId]);

  // Unidades ativas da estaca
  const activeUnits = useMemo(() => {
    if (stakeUnits && stakeUnits.length > 0) {
      return stakeUnits.filter((u) => u.active !== false);
    }
    return db.getUnits().filter((u) => u.active !== false);
  }, [stakeUnits]);

  // Transmissões mapeadas
  const transmissionMap = useMemo(() => {
    const map = new Map<string, boolean>();
    transmissions.forEach((t) => map.set(t.unitId, t.isTransmission));
    return map;
  }, [transmissions]);

  // Cores de adesivos configuradas para a conferência
  const unitColors = useMemo(() => {
    const map: Record<string, string> = { ...(conference?.unitColors || {}) };
    activeUnits.forEach((u, idx) => {
      if (!map[u.id]) {
        const option = DEFAULT_UNIT_STICKER_COLORS[idx % DEFAULT_UNIT_STICKER_COLORS.length];
        map[u.id] = option.name;
      }
    });
    return map;
  }, [conference?.unitColors, activeUnits]);

  // Carrega valores da sessão ativa
  useEffect(() => {
    if (activeSession) {
      const values: Record<string, number> = {};
      activeUnits.forEach((u) => {
        const item = attendances.find(
          (a) => a.sessionId === activeSession.id && a.unitId === u.id
        );
        values[u.id] = item?.quantity || 0;
      });
      setBaseValues(values);
      setDeltas({});
    }
  }, [activeSession, attendances, activeUnits]);

  // Valores atuais exibidos (base + modificação realizada neste dispositivo)
  const attendanceValues = useMemo(() => {
    const res: Record<string, number> = {};
    activeUnits.forEach((u) => {
      const base = baseValues[u.id] || 0;
      const delta = deltas[u.id] || 0;
      res[u.id] = Math.max(0, base + delta);
    });
    return res;
  }, [activeUnits, baseValues, deltas]);

  // Total da sessão atual em tempo real
  const currentSessionTotal = useMemo(() => {
    return Object.values(attendanceValues).reduce((sum, val) => sum + (Number(val) || 0), 0);
  }, [attendanceValues]);

  // Indica se existem modificações não salvas neste dispositivo
  const hasPendingModifications = useMemo(() => {
    return Object.values(deltas).some((d) => d !== 0);
  }, [deltas]);

  // Verifica se a sessão ativa é a Sessão Geral
  const isSundayGeneralSession = useMemo(() => {
    if (!activeSession) return false;
    const isTypeGeneral = activeSession.type === 'general_session';
    try {
      const [y, m, d] = activeSession.date.split('-').map(Number);
      const isSunday = new Date(y, m - 1, d).getDay() === 0;
      return isTypeGeneral || isSunday;
    } catch {
      return isTypeGeneral;
    }
  }, [activeSession]);

  const handleQuantityChange = (unitId: string, val: string) => {
    const base = baseValues[unitId] || 0;
    const num = Math.max(0, parseInt(val, 10) || 0);
    const newDelta = num - base;
    setDeltas((prev) => ({
      ...prev,
      [unitId]: newDelta,
    }));
  };

  const handleIncrement = (unitId: string, step: number) => {
    const current = (baseValues[unitId] || 0) + (deltas[unitId] || 0);
    if (step < 0 && current <= 0) return;
    setDeltas((prev) => ({
      ...prev,
      [unitId]: (prev[unitId] || 0) + step,
    }));
  };

  const handleSaveAttendance = () => {
    if (!conferenceId || !activeSession) return;
    setIsSaving(true);
    try {
      // Salva apenas as modificações (deltas) realizadas pelo líder neste dispositivo,
      // somando aos números mais recentes do banco caso múltiplos líderes estejam preenchendo simultaneamente!
      const activeDeltas: Record<string, number> = {};
      let totalModified = 0;
      for (const [unitId, delta] of Object.entries(deltas)) {
        if (delta !== 0) {
          activeDeltas[unitId] = delta;
          totalModified++;
        }
      }

      if (totalModified === 0) {
        toast.info('Nenhuma nova alteração pendente para salvar.');
        setIsSaving(false);
        return;
      }

      applyStakeConferenceAttendanceDeltas({
        conferenceId,
        sessionId: activeSession.id,
        deltas: activeDeltas,
      });

      // Sincronização dominical independente do dia da semana em que está sendo executada
      if (isSundayGeneralSession) {
        const syncResult = syncSundayConferenceAttendance(conferenceId, activeSession.id);
        toast.success(
          `Modificações somadas com sucesso e integradas à frequência dominical de ${syncResult.count} unidades!`
        );
      } else {
        toast.success(`Frequência da ${activeSession.title} somada e atualizada com sucesso!`);
      }

      setDeltas({});
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar frequência.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenColorModal = () => {
    setTempUnitColors({ ...unitColors });
    setColorModalOpen(true);
  };

  const handleSaveColors = () => {
    if (!conference) return;
    try {
      updateStakeConference({
        ...conference,
        unitColors: tempUnitColors,
      });
      toast.success('Cores dos adesivos atualizadas para esta conferência!');
      setColorModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error('Erro ao salvar cores.');
    }
  };

  const getColorMeta = (colorName: string) => {
    return (
      DEFAULT_UNIT_STICKER_COLORS.find(
        (c) => c.name.toLowerCase() === colorName.toLowerCase()
      ) || DEFAULT_UNIT_STICKER_COLORS[0]
    );
  };

  if (!mounted || !conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <Card className="p-8 text-center text-on-surface-variant text-sm">
          Carregando frequência...
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Topo da Página */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/20">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-management">
            {conference.title}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight mt-0.5">
            Frequência das Sessões
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Lançamento numérico por unidade com identificação por adesivos coloridos.
          </p>
        </div>

        {canManage && (
          <SecondaryButton
            type="button"
            onClick={handleOpenColorModal}
            iconLeft="palette"
            className="text-xs sm:text-sm font-semibold self-start sm:self-auto shrink-0"
          >
            Adesivos coloridos
          </SecondaryButton>
        )}
      </header>

      {/* Seletor de Sessões */}
      {formalSessions.length === 0 ? (
        <Card className="p-8 text-center border-dashed border-outline-variant/40 space-y-2">
          <p className="font-bold text-on-surface">Nenhuma sessão formal cadastrada</p>
          <p className="text-xs text-on-surface-variant">
            Cadastre as sessões na página da conferência antes de lançar a frequência.
          </p>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 pt-1" role="tablist">
            {formalSessions.map((sess) => {
              const isSelected = sess.id === selectedSessionId;
              const isSundayGeneral = sess.type === 'general_session';

              return (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => {
                    if (hasPendingModifications) {
                      if (window.confirm('Existem modificações não salvas neste dispositivo. Deseja trocar de sessão assim mesmo?')) {
                        setSelectedSessionId(sess.id);
                      }
                    } else {
                      setSelectedSessionId(sess.id);
                    }
                  }}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer border select-none',
                    isSelected
                      ? 'bg-management/15 text-management border-management/50 shadow-xs scale-100'
                      : 'bg-surface text-on-surface-variant border-outline-variant/30 hover:bg-surface-container-high hover:text-on-surface'
                  )}
                >
                  <MaterialSymbol
                    name={isSundayGeneral ? 'verified' : 'calendar_month'}
                    size={16}
                    className="text-management"
                  />
                  <span>{sess.title}</span>
                  {isSundayGeneral && (
                    <span
                      className={cn(
                        'text-[10px] px-1.5 py-0.2 rounded-full font-extrabold uppercase border',
                        isSelected ? 'bg-management/20 text-management border-management/30' : 'bg-management/10 text-management border-management/20'
                      )}
                    >
                      Dominical
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Banner Informativo de Integração Dominical */}
          {isSundayGeneralSession ? (
            <div className="p-3.5 sm:p-4 rounded-xl bg-success-container/40 border border-success/20 text-xs text-success-deep flex items-start gap-3">
              <IconBadge icon="sync" variant="success" size="sm" className="shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-sm text-success-deep">Integração Automática com a Frequência Dominical</p>
                <p className="leading-relaxed text-success-deep/90">
                  Ao salvar a contagem desta <strong>Sessão Geral</strong>, cada unidade receberá sua respectiva frequência no histórico dominical ({activeSession?.date}) identificada como <em>&ldquo;Conferência da Estaca&rdquo;</em>, sem gerar duplicidades.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 text-xs text-on-surface-variant flex items-center gap-2.5">
              <MaterialSymbol name="info" size={17} className="text-on-surface-variant shrink-0" />
              <span>
                A frequência desta sessão é arquivada exclusivamente no histórico da conferência e <strong>não</strong> interfere nas atas dominicais das unidades.
              </span>
            </div>
          )}

          {/* Card Resumo do Totalizador Geral da Sessão */}
          <Card className="p-4 sm:p-5 bg-surface border border-outline-variant/30 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Total de Participantes · {activeSession?.title}
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-management tabular-nums">
                {currentSessionTotal} <span className="text-sm font-semibold text-on-surface-variant">presentes</span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              {canManage && (
                <PrimaryButton
                  type="button"
                  onClick={handleSaveAttendance}
                  iconLeft="save"
                  disabled={isSaving}
                  className="font-bold text-sm sm:text-base px-5 py-2.5 shadow-sm active:scale-95"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Frequência'}
                </PrimaryButton>
              )}
            </div>
          </Card>

          {/* Grid / Tabela de Contagem por Unidade */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-on-surface-variant px-1">
              Contagem por Unidade
            </h2>

            <Card className="divide-y divide-outline-variant/20 bg-surface border border-outline-variant/30 overflow-hidden shadow-xs">
              {activeUnits.map((u) => {
                const isTransmission = transmissionMap.get(u.id) ?? false;
                const colorName = unitColors[u.id] || 'Azul';
                const colorMeta = getColorMeta(colorName);
                const count = attendanceValues[u.id] || 0;
                const delta = deltas[u.id] || 0;

                return (
                  <div
                    key={u.id}
                    className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-lowest/60 transition-colors"
                  >
                    {/* Identificação da Unidade e Adesivo */}
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Badge da Cor do Adesivo */}
                      <span
                        className={cn(
                          'w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 border shadow-2xs',
                          colorMeta.bgClass
                        )}
                        style={{ borderColor: colorMeta.hex }}
                        title={`Adesivo ${colorName}`}
                      >
                        <MaterialSymbol name="sell" size={14} />
                      </span>

                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-on-surface truncate">
                            {u.name}
                          </span>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0',
                              colorMeta.bgClass
                            )}
                          >
                            {colorName}
                          </span>
                        </div>

                        <span className="text-xs text-on-surface-variant flex items-center gap-1">
                          <MaterialSymbol
                            name={isTransmission ? 'tv' : 'domain'}
                            size={14}
                            className={isTransmission ? 'text-purple-800' : 'text-management'}
                          />
                          <span>{isTransmission ? 'Assistindo por transmissão na capela' : 'Presente na sede da estaca'}</span>
                        </span>
                      </div>
                    </div>

                    {/* Controle Numérico Mobile-First Centralizado */}
                    <div className="flex items-center justify-center sm:justify-end gap-2.5 sm:gap-3 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-outline-variant/15 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          disabled={count <= 0}
                          onClick={() => handleIncrement(u.id, -1)}
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-outline-variant/40 bg-surface hover:bg-surface-container-high active:scale-95 text-on-surface-variant hover:text-on-surface font-extrabold text-base sm:text-lg flex items-center justify-center transition-all cursor-pointer select-none shadow-2xs disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100"
                          title="Diminuir 1"
                          aria-label={`Diminuir 1 na unidade ${u.name}`}
                        >
                          -1
                        </button>
                      )}

                      <div className="relative w-24 sm:w-28">
                        <input
                          type="number"
                          min="0"
                          value={count === 0 ? '' : count}
                          placeholder="0"
                          disabled={!canManage}
                          onChange={(e) => handleQuantityChange(u.id, e.target.value)}
                          className="w-full h-11 sm:h-12 text-center font-black text-lg sm:text-xl tabular-nums px-3 rounded-full border border-outline-variant/40 bg-surface-container-lowest text-on-surface focus:border-management focus:ring-2 focus:ring-management/20 focus:outline-none transition-all disabled:opacity-80 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        {delta !== 0 && (
                          <span
                            className={cn(
                              'absolute -top-2 -right-1 text-[10px] font-black px-1.5 py-0.2 rounded-full border shadow-2xs pointer-events-none',
                              delta > 0
                                ? 'bg-success-container text-success-deep border-success/30'
                                : 'bg-error-container text-error border-error/30'
                            )}
                            title="Modificação a ser somada ao salvar"
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </span>
                        )}
                      </div>

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleIncrement(u.id, 1)}
                          className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-management/10 hover:bg-management/20 active:scale-95 text-management border border-management/30 font-black text-lg sm:text-xl flex items-center justify-center transition-all cursor-pointer select-none shadow-xs"
                          title="Adicionar 1"
                          aria-label={`Adicionar 1 na unidade ${u.name}`}
                        >
                          +1
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          </section>

          {/* Barra de Ação Flutuante/Inferior de Salvamento */}
          {canManage && hasPendingModifications && (
            <div className="p-3.5 rounded-2xl bg-surface border border-management/30 text-on-surface shadow-floating flex items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-management">
                <MaterialSymbol name="edit_note" size={20} className="text-management" />
                <span className="text-on-surface">Existem contagens modificadas neste dispositivo não salvas.</span>
              </div>
              <PrimaryButton
                type="button"
                onClick={handleSaveAttendance}
                disabled={isSaving}
                className="font-bold shrink-0 shadow-sm"
              >
                {isSaving ? 'Salvando...' : 'Salvar agora'}
              </PrimaryButton>
            </div>
          )}
        </>
      )}

      {/* DIÁLOGO: CONFIGURAR CORES DOS ADESIVOS POR UNIDADE */}
      <AppDialog
        isOpen={colorModalOpen}
        onClose={() => setColorModalOpen(false)}
        title="Configurar Cores dos Adesivos da Conferência"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs text-on-surface-variant">
            Atribua a cor do adesivo entregue aos participantes de cada unidade na entrada da conferência:
          </p>

          <div className="divide-y divide-outline-variant/20 max-h-80 overflow-y-auto pr-1">
            {activeUnits.map((u) => {
              const currentColor = tempUnitColors[u.id] || unitColors[u.id] || 'Azul';

              return (
                <div key={u.id} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="font-bold text-sm text-on-surface">{u.name}</span>
                  <div className="w-36">
                    <select
                      value={currentColor}
                      onChange={(e) =>
                        setTempUnitColors({
                          ...tempUnitColors,
                          [u.id]: e.target.value,
                        })
                      }
                      className="w-full text-xs font-bold p-1.5 rounded-lg border border-outline-variant/40 bg-surface text-on-surface focus:outline-none focus:border-management"
                    >
                      {DEFAULT_UNIT_STICKER_COLORS.map((col) => (
                        <option key={col.name} value={col.name}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
            <SecondaryButton type="button" onClick={() => setColorModalOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="button" onClick={handleSaveColors}>
              Salvar Cores
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>
    </div>
  );
}

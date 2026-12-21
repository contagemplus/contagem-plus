'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  toast,
} from '@/components/design-system';
import { SkeletonPage } from '@/components/design-system/skeletons';
import { useAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { db } from '@/lib/storage';
import { MemberSubnav } from '@/components/members/MemberSubnav';
import { MissionaryPlanningQualityCard } from '@/components/stake/missionary/missionary-planning-quality-card';
import { MissionaryQuickGuideSheet } from '@/components/stake/missionary/guided-meeting/missionary-quick-guide-sheet';
import {
  MONTH_NAMES,
  formatWeekdayDate,
  listMissionaryCoordinationMeetings,
  resolveStakeIdForUnit,
} from '@/lib/services/stake-mission-coordination';
import {
  discardGuidedMeetingDraft,
  getMissionaryQualityMetrics,
} from '@/lib/services/missionary-guided-service';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';

export default function UnitMissionCoordinationPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const dbTick = useDbSubscribe();

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [draftToDiscardId, setDraftToDiscardId] = useState<string | null>(null);
  const [isQuickGuideOpen, setIsQuickGuideOpen] = useState(false);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  useEffect(() => {
    setMounted(true);
  }, []);

  const unitId = user?.unitId;
  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);

  const unit = useMemo(() => {
    void dbTick;
    void refreshKey;
    if (!mounted || !unitId) return undefined;
    return db.getUnit(unitId);
  }, [mounted, unitId, dbTick, refreshKey]);

  const stakeId = useMemo(() => {
    void dbTick;
    void refreshKey;
    if (!mounted) return null;
    return resolveStakeIdForUnit(unitId, user || null);
  }, [mounted, unitId, user, dbTick, refreshKey]);

  const unitMeetings = useMemo(() => {
    void dbTick;
    void refreshKey;
    if (!mounted || !stakeId || !unitId) return [];
    return listMissionaryCoordinationMeetings(stakeId, user || null).filter(
      m => m.unitId === unitId
    );
  }, [mounted, stakeId, unitId, user, dbTick, refreshKey]);

  const openDrafts = useMemo(() => {
    return unitMeetings.filter(m => m.isDraft);
  }, [unitMeetings]);

  const qualityMetrics = useMemo(() => {
    void dbTick;
    void refreshKey;
    if (!mounted || !stakeId || !unitId) return null;
    return getMissionaryQualityMetrics(stakeId, selectedYear, selectedMonth, user || null);
  }, [mounted, stakeId, unitId, selectedYear, selectedMonth, user, dbTick, refreshKey]);

  const refresh = () => setRefreshKey(v => v + 1);

  const confirmDiscardDraft = () => {
    if (!stakeId || !draftToDiscardId) return;
    try {
      const ok = discardGuidedMeetingDraft(stakeId, draftToDiscardId, user || null);
      setDraftToDiscardId(null);
      if (ok) {
        toast.success('Rascunho descartado com sucesso.');
      } else {
        toast.error('Não foi possível descartar este rascunho.');
      }
      refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao descartar rascunho.');
    }
  };

  const monthOptions = MONTH_NAMES.map((name, idx) => ({
    value: String(idx + 1),
    label: name,
  }));

  const currentYearOptions = [
    { value: String(now.getFullYear() - 1), label: String(now.getFullYear() - 1) },
    { value: String(now.getFullYear()), label: String(now.getFullYear()) },
    { value: String(now.getFullYear() + 1), label: String(now.getFullYear() + 1) },
  ];

  if (isLoading || !mounted) {
    return <SkeletonPage />;
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      {/* Cabeçalho padrão /unidade/membros */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            {isMissionaryOnly ? 'Coordenação Missionária' : 'Membros'}
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 truncate">
            {isMissionaryOnly
              ? unit?.name || 'Coordenação Missionária Guiada'
              : `Coordenação Missionária${unit?.name ? ` — ${unit.name}` : ' da unidade'}`}
          </p>
        </div>
        <div className="shrink-0">
          <SecondaryButton
            iconLeft="menu_book"
            onClick={() => setIsQuickGuideOpen(true)}
            className="min-h-[44px] px-3 sm:px-4 text-xs font-semibold rounded-full"
          >
            Guia rápido
          </SecondaryButton>
        </div>
      </div>

      {/* Navegação de subseções de Membros */}
      {!isMissionaryOnly && <MemberSubnav activeSection="missao" />}

      {!unitId || !stakeId ? (
        <Card className="p-6 border border-outline-variant/30 bg-surface-container-lowest rounded-2xl">
          <EmptyState
            icon="info"
            title="Unidade não vinculada"
            description="Sua conta precisa estar associada a uma unidade vinculada a uma estaca para registrar reuniões de coordenação missionária."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Card Principal de Ação (1 toque no mobile) */}
          <section aria-label="Iniciar Coordenação Missionária Guiada">
            <Card className="p-4 sm:p-5 rounded-2xl border border-primary/25 bg-surface-container-lowest shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="assignment" size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-on-surface">
                    Coordenação Missionária Guiada
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Conduza a reunião da unidade, acompanhe pessoas pelo nome e registre designações em um fluxo rápido
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                {openDrafts.length > 0 && (
                  <SecondaryButton
                    iconLeft="add"
                    onClick={() =>
                      router.push(`/unidade/membros/missao/reuniao?unitId=${unitId}&mode=new`)
                    }
                    className="min-h-[44px] px-4 justify-center text-xs font-bold"
                  >
                    Nova reunião
                  </SecondaryButton>
                )}
                <PrimaryButton
                  iconLeft={openDrafts.length > 0 ? 'play_arrow' : 'assignment'}
                  onClick={() =>
                    router.push(
                      openDrafts.length > 0
                        ? `/unidade/membros/missao/reuniao?unitId=${unitId}&meetingId=${openDrafts[0].id}`
                        : `/unidade/membros/missao/reuniao?unitId=${unitId}`
                    )
                  }
                  className="w-full sm:w-auto px-5 min-h-[44px] justify-center text-xs sm:text-sm font-bold shadow-xs active:scale-95"
                >
                  {openDrafts.length > 0 ? 'Continuar rascunho' : '+ Iniciar reunião guiada'}
                </PrimaryButton>
              </div>
            </Card>
          </section>

          {/* Rascunho(s) privado(s) do usuário logado */}
          {openDrafts.length > 0 && (
            <section aria-label="Rascunhos em andamento" className="space-y-2.5">
              {openDrafts.map(draft => (
                <div
                  key={draft.id}
                  className="p-4 rounded-2xl bg-warning-container/40 text-on-surface border border-warning-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="edit_document" size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-on-surface">
                        Seu rascunho em aberto{unit?.name ? ` — ${unit.name}` : ''}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {formatWeekdayDate(draft.date) || draft.date.split('-').reverse().join('/')} · visível apenas na sua conta até finalizar
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDraftToDiscardId(draft.id)}
                      className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-xl border border-error-border bg-error-container/70 text-on-error-container hover:bg-error-container font-bold text-xs transition cursor-pointer select-none"
                    >
                      Descartar
                    </button>
                    <Link
                      href={`/unidade/membros/missao/reuniao?unitId=${draft.unitId}&meetingId=${draft.id}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-primary text-on-primary font-bold text-xs no-underline hover:opacity-95 transition shadow-2xs"
                    >
                      <MaterialSymbol name="play_arrow" size={16} />
                      <span>Continuar reunião</span>
                    </Link>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Qualidade do Planejamento (escopo exclusivo da Unidade) */}
          {qualityMetrics && (
            <MissionaryPlanningQualityCard
              metrics={qualityMetrics}
              monthName={MONTH_NAMES[selectedMonth - 1] || ''}
              scopeMode="unidade"
              headerControls={
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                  <div className="w-full sm:w-36">
                    <Select
                      aria-label="Selecionar mês"
                      value={String(selectedMonth)}
                      onChange={e => setSelectedMonth(Number(e.target.value))}
                      options={monthOptions}
                    />
                  </div>
                  <div className="w-full sm:w-28">
                    <Select
                      aria-label="Selecionar ano"
                      value={String(selectedYear)}
                      onChange={e => setSelectedYear(Number(e.target.value))}
                      options={currentYearOptions}
                    />
                  </div>
                </div>
              }
            />
          )}

          {/* Histórico de Reuniões da Unidade */}
          <section aria-label="Histórico de Reuniões da Unidade" className="space-y-3">
            <div>
              <h2 className="text-lg font-bold text-on-surface">Histórico de Reuniões</h2>
              <p className="text-xs text-on-surface-variant">
                Reuniões finalizadas de {unit?.name || 'sua unidade'} (sincronizadas com a Estaca) e seus rascunhos privados
              </p>
            </div>

            {unitMeetings.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {unitMeetings.map(m => {
                  const displayDate =
                    formatWeekdayDate(m.date) || m.date.split('-').reverse().join('/');
                  const participantsCount = m.participants?.filter(p => p.present).length || 0;
                  const peopleDiscussedCount = m.discussions?.length || 0;
                  const newActionsCount = m.newActionItemIds?.length || 0;

                  return (
                    <Link
                      key={m.id}
                      href={`/unidade/membros/missao/reuniao/${m.id}`}
                      className="no-underline p-4 border border-outline-variant/30 hover:border-primary/50 bg-surface-container-lowest flex flex-col justify-between gap-3 cursor-pointer transition-all shadow-2xs hover:shadow-xs rounded-2xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-on-surface text-base group-hover:text-primary transition-colors">
                              {unit?.name || 'Unidade'}
                            </h3>
                            <p className="text-xs text-on-surface-variant">
                              {m.weekNumber}ª semana do mês
                            </p>
                          </div>
                          {m.isDraft && (
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              <StatusChip size="sm" variant="warning" label="Rascunho" />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                          <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                            <MaterialSymbol name="calendar_today" size={14} className="text-primary" />
                            <span>{displayDate}</span>
                          </span>
                          {m.time && (
                            <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                              <MaterialSymbol name="schedule" size={14} className="text-primary" />
                              <span>{m.time}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {participantsCount > 0 && (
                            <StatusChip
                              size="sm"
                              variant="neutral"
                              label={`${participantsCount} ${participantsCount === 1 ? 'presente' : 'presentes'}`}
                            />
                          )}
                          {peopleDiscussedCount > 0 && (
                            <StatusChip
                              size="sm"
                              variant="primary"
                              label={`${peopleDiscussedCount} ${peopleDiscussedCount === 1 ? 'pessoa acompanhada' : 'pessoas acompanhadas'}`}
                            />
                          )}
                          {newActionsCount > 0 && (
                            <StatusChip
                              size="sm"
                              variant="success"
                              label={`${newActionsCount} ${newActionsCount === 1 ? 'meta definida' : 'metas definidas'}`}
                            />
                          )}
                        </div>

                        {m.notes && (
                          <p className="text-xs text-on-surface-variant bg-surface-container-low p-2 rounded-lg line-clamp-2 italic">
                            &quot;{m.notes}&quot;
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs">
                        <span className="text-xs text-on-surface-variant">
                          Lançado por: {m.createdBy || 'Liderança'}
                        </span>
                        <span className="font-semibold text-primary flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                          Ver ata e decisões →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Card className="p-6 border border-outline-variant/30 bg-surface-container-lowest text-center space-y-2 rounded-2xl">
                <div className="w-12 h-12 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                  <MaterialSymbol name="event_busy" size={24} />
                </div>
                <p className="text-sm font-semibold text-on-surface">Nenhuma reunião registrada</p>
                <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                  Toque em &quot;+ Iniciar reunião guiada&quot; acima para conduzir a reunião semanal e manter o histórico atualizado automaticamente na unidade e na estaca.
                </p>
              </Card>
            )}
          </section>
        </div>
      )}

      <MissionaryQuickGuideSheet
        isOpen={isQuickGuideOpen}
        onClose={() => setIsQuickGuideOpen(false)}
      />

      <ConfirmDialog
        isOpen={draftToDiscardId !== null}
        title="Descartar este rascunho?"
        description="As ações temporárias criadas neste rascunho serão removidas. Reuniões e designações já finalizadas permanecerão intactas."
        confirmText="Confirmar e descartar"
        cancelText="Cancelar"
        isDestructive
        onConfirm={confirmDiscardDraft}
        onCancel={() => setDraftToDiscardId(null)}
      />
    </div>
  );
}

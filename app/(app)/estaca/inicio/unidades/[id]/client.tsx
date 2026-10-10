'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  getStakeUnitAttendanceOverview,
  type StakeUnitAttendanceOverview,
} from '@/lib/services/stake-home';

export default function StakeUnitAttendanceDetailClient({ unitId }: { unitId: string }) {
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { overview, error } = useMemo(() => {
    if (!mounted || !unitId) {
      return { overview: null, error: null };
    }
    try {
      const data = getStakeUnitAttendanceOverview(unitId, {
        stakeId: stake?.id,
      });
      return { overview: data, error: null };
    } catch (err) {
      return {
        overview: null,
        error: err instanceof Error ? err.message : 'Não foi possível carregar a visão da unidade.',
      };
    }
  }, [mounted, unitId, stake?.id]);

  if (!mounted) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="h-6 w-48 bg-surface-container rounded-lg" />
        <div className="h-32 bg-surface-container rounded-2xl" />
        <div className="h-48 bg-surface-container rounded-2xl" />
      </div>
    );
  }

  // Tratamento seguro para erros de isolamento ou unidade inexistente
  if (error || !overview) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <Link
          href="/estaca/inicio"
          id="btn-back-error"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-management hover:underline"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar para o Início da Estaca</span>
        </Link>

        <Card className="p-6 sm:p-8 border-amber-200 bg-amber-50/40 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <MaterialSymbol name="info" size={28} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-on-surface">
              Visão não disponível
            </h2>
            <p className="text-sm text-on-surface-variant max-w-md mx-auto mt-1">
              {error || 'A unidade solicitada não foi encontrada ou não pertence à sua Estaca.'}
            </p>
          </div>
          <div>
            <Link
              href="/estaca/inicio"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-management text-white text-sm font-medium hover:bg-management/90 transition-colors"
            >
              <MaterialSymbol name="home" size={18} />
              <span>Retornar ao Início</span>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const { unit, latestAttendance, history, groups, futureActions } = overview;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 sm:space-y-8" id="unit-detail-view">
      {/* Navegação Superior */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          href="/estaca/inicio"
          id="btn-back-to-home"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-management hover:text-management/80 transition-colors"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar para o Início da Estaca</span>
        </Link>

        {/* Abas Administrativas de Navegação da Unidade */}
        <div className="inline-flex p-1 bg-surface-container rounded-xl border border-outline-variant/30 text-xs sm:text-sm font-medium">
          <span
            id="tab-unit-attendance"
            className="px-3.5 py-1.5 rounded-lg bg-surface text-management font-bold shadow-xs border border-outline-variant/20"
          >
            Frequência
          </span>
          <Link
            href={`/estaca/inicio/unidades/${unit.id}/perfil`}
            id="tab-unit-profile"
            className="px-3.5 py-1.5 rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Perfil da Unidade
          </Link>
        </div>
      </div>

      {/* CABEÇALHO DA UNIDADE */}
      <header
        id="unit-detail-header"
        className="rounded-2xl bg-surface border border-outline-variant/30 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-management/10 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name="apartment" size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
                  {unit.name}
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-management/10 text-management border border-management/20">
                  {unit.typeLabel}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Visão administrativa de frequência &bull; {stake?.name || 'Estaca Contagem'}
              </p>
            </div>
          </div>
        </div>

        {/* Informações da Unidade: Endereço, Horário e Liderança */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-outline-variant/20 text-xs sm:text-sm">
          {/* Endereço */}
          <div className="flex items-start gap-2.5 text-on-surface-variant">
            <div className="text-management shrink-0 mt-0.5">
              <MaterialSymbol name="location_on" size={18} />
            </div>
            <div>
              <span className="font-semibold text-on-surface block text-xs">Endereço</span>
              <span className="line-clamp-2">{unit.address}</span>
            </div>
          </div>

          {/* Horário Sacramental */}
          <div className="flex items-start gap-2.5 text-on-surface-variant">
            <div className="text-management shrink-0 mt-0.5">
              <MaterialSymbol name="church" size={18} />
            </div>
            <div>
              <span className="font-semibold text-on-surface block text-xs">Reunião Sacramental</span>
              <span>{unit.sacramentTime}</span>
            </div>
          </div>

          {/* Liderança */}
          <div className="flex items-start gap-2.5 text-on-surface-variant">
            <div className="text-management shrink-0 mt-0.5">
              <MaterialSymbol name="person" size={18} />
            </div>
            <div>
              <span className="font-semibold text-on-surface block text-xs">Liderança</span>
              {unit.leadership ? (
                <div>
                  <span className="font-medium text-on-surface">
                    {unit.leadership.leaderTitle}: {unit.leadership.leaderName}
                  </span>
                  {unit.leadership.counselors.length > 0 && (
                    <span className="text-[11px] text-on-surface-variant block mt-0.5">
                      {unit.leadership.counselors.map(c => `${c.title}: ${c.name}`).join(' • ')}
                    </span>
                  )}
                </div>
              ) : (
                <span>Liderança não informada</span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* SEÇÃO 1: Último lançamento de frequência */}
      <section id="section-latest-attendance">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="event_available" size={20} />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Último lançamento de frequência
              </h2>
            </div>

            {latestAttendance && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-on-surface-variant">
                  Domingo registrado: <strong>{latestAttendance.dateDisplay}</strong>
                </span>
                {latestAttendance.status === 'lancado' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <MaterialSymbol name="check_circle" size={15} />
                    <span>Lançado</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-container text-on-surface-variant border border-outline-variant/40">
                    <MaterialSymbol name="event_busy" size={15} />
                    <span>Não houve reunião</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {latestAttendance ? (
            latestAttendance.status === 'nao_houve_reuniao' ? (
              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-center text-sm text-on-surface-variant">
                Não houve reunião sacramental neste domingo registrado ({latestAttendance.dateDisplay}).
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* Presentes consolidados (membros) */}
                  <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                    <span className="text-xs text-on-surface-variant block font-medium">
                      Presentes consolidados
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-on-surface mt-1 block">
                      {latestAttendance.consolidatedPresentCount}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Membros deduplicados
                    </span>
                  </div>

                  {/* Visitantes */}
                  <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                    <span className="text-xs text-on-surface-variant block font-medium">
                      Visitantes
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-on-surface mt-1 block">
                      {latestAttendance.visitorsCount}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Amigos e visitantes
                    </span>
                  </div>

                  {/* Transmissão */}
                  <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30">
                    <span className="text-xs text-on-surface-variant block font-medium">
                      Transmissão
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-on-surface mt-1 block">
                      {latestAttendance.onlineCount}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Conexões online
                    </span>
                  </div>

                  {/* Participação Total */}
                  <div className="p-3.5 rounded-xl bg-management/5 border border-management/20">
                    <span className="text-xs text-management block font-semibold">
                      Participação total
                    </span>
                    <span className="text-xl sm:text-2xl font-extrabold text-management mt-1 block">
                      {latestAttendance.totalParticipation}
                    </span>
                    <span className="text-[11px] text-management/80">
                      Total da congregação
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-on-surface-variant/80 flex items-center gap-1.5">
                  <MaterialSymbol name="info" size={14} className="shrink-0" />
                  <span>
                    O cálculo consolida a congregação sem duplicar presenças de membros entre reuniões dominicais e grupos vinculados.
                  </span>
                </p>
              </div>
            )
          ) : (
            <div className="p-6 text-center text-sm text-on-surface-variant rounded-xl bg-surface-container-low">
              Nenhum lançamento de frequência registrado até o momento para esta unidade.
            </div>
          )}
        </Card>
      </section>

      {/* SEÇÃO 2: Histórico recente */}
      <section id="section-recent-history">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name="history" size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Histórico recente
              </h2>
              <p className="text-xs text-on-surface-variant">
                Acompanhamento dos últimos domingos registrados desta unidade
              </p>
            </div>
          </div>

          {history.length > 0 ? (
            <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/30 overflow-hidden bg-surface">
              {history.map((item) => {
                const isLancado = item.status === 'lancado';
                return (
                  <div
                    key={item.date}
                    className="flex items-center justify-between p-3.5 sm:px-4 hover:bg-surface-container-low/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-surface-container text-management flex items-center justify-center shrink-0">
                        <MaterialSymbol name="calendar_today" size={18} />
                      </div>
                      <div>
                        <p className="font-semibold text-sm sm:text-base text-on-surface">
                          {item.dateDisplay}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          {isLancado ? `Participação: ${item.participation}` : 'Não houve reunião sacramental'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isLancado ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <MaterialSymbol name="check_circle" size={15} />
                          <span>Lançado</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-container text-on-surface-variant border border-outline-variant/40">
                          <MaterialSymbol name="event_busy" size={15} />
                          <span>Não houve reunião</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 text-center text-sm text-on-surface-variant rounded-xl bg-surface-container-low">
              Nenhum histórico recente disponível para esta unidade.
            </div>
          )}
        </Card>
      </section>

      {/* SEÇÃO 3: Grupos vinculados */}
      <section id="section-linked-groups">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name="groups" size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Grupos vinculados
              </h2>
              <p className="text-xs text-on-surface-variant">
                Reuniões locais que funcionam como extensão desta unidade
              </p>
            </div>
          </div>

          {groups.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {groups.map((grp) => (
                <div
                  key={grp.id}
                  className="p-4 rounded-xl border border-outline-variant/30 bg-surface space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                      {grp.name}
                    </h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-management/10 text-management">
                      Extensão da {unit.typeLabel}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-on-surface-variant">
                    <div className="flex items-center gap-2">
                      <MaterialSymbol name="schedule" size={15} className="text-management" />
                      <span>{grp.dayOfWeek}s às {grp.time}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MaterialSymbol name="location_on" size={15} className="text-management" />
                      <span className="line-clamp-1">{grp.location}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 text-xs sm:text-sm text-on-surface-variant flex items-center gap-2.5">
              <MaterialSymbol name="info" size={18} className="text-management shrink-0" />
              <span>
                Esta unidade não possui grupos vinculados. Todas as reuniões sacramentais são realizadas na capela principal.
              </span>
            </div>
          )}
        </Card>
      </section>

      {/* SEÇÃO 4: Ações futuras (Preparação) */}
      <section id="section-future-actions" className="space-y-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface">
            Ações futuras
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Espaços preparados para expansão dos recursos de apoio administrativo
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {futureActions.map((action) => (
            <div
              key={action.id}
              className="p-4 rounded-xl border border-outline-variant/20 bg-surface opacity-80 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="w-8 h-8 rounded-lg bg-surface-container text-management flex items-center justify-center">
                  <MaterialSymbol name={action.icon as any} size={18} />
                </div>
                <span className="text-[11px] font-semibold text-on-surface-variant bg-surface-container px-2.5 py-0.5 rounded-full">
                  {action.statusText}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-on-surface">
                  {action.title}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {action.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

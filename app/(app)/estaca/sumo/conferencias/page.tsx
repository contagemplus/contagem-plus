'use client';

import React, { useState, useMemo, useEffect } from 'react';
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
  RouteLoadingView,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  getYearlyConferences,
  createConferenceWithStandardSessions,
  createStakeConference,
  canManageStakeConference,
} from '@/lib/services/stake-conferences';
import { db } from '@/lib/storage';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { StakeConference, StakeConferenceSession } from '@/lib/types';

export default function StakeConferencesHomePage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [refreshKey, setRefreshKey] = useState(0);

  // Limite futuro: avança dinamicamente conforme os anos avançam (+4 anos a frente)
  const maxYear = currentYear + 4;

  // Limite passado: permite visualizar anos anteriores caso tenha algum registro
  const minYear = useMemo(() => {
    if (!mounted || !stakeId) return currentYear - 2;
    const recordedYears = db.getStakeConferences(stakeId).map((c) => c.year).filter(Boolean);
    const minRecorded = recordedYears.length > 0 ? Math.min(...recordedYears) : currentYear;
    return Math.min(currentYear - 2, minRecorded);
  }, [mounted, stakeId, currentYear]);

  // Modal de Planejamento Inicial
  const [planningModalOpen, setPlanningModalOpen] = useState(false);
  const [planningMonth, setPlanningMonth] = useState<5 | 11>(11);
  const [planTheme, setPlanTheme] = useState('');
  const [planScripture, setPlanScripture] = useState('');
  const [planAuthority, setPlanAuthority] = useState('');
  const [planAuthorityRole, setPlanAuthorityRole] = useState('Setenta de Área');
  const [autoGenerateSessions, setAutoGenerateSessions] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = useMemo(() => {
    void dbTick;
    return user ? canManageStakeConference(user, stakeId) : true;
  }, [user, stakeId, dbTick]);

  // Carrega as conferências do ano
  const yearlyConferences = useMemo(() => {
    void refreshKey;
    if (!mounted || !stakeId) return null;
    return getYearlyConferences(stakeId, selectedYear);
  }, [mounted, stakeId, selectedYear, refreshKey]);

  // Lista de sessões de cada conferência para visualização no card
  const conferenceSessionsMap = useMemo(() => {
    void refreshKey;
    if (!mounted || !yearlyConferences) return new Map<string, StakeConferenceSession[]>();
    const map = new Map<string, StakeConferenceSession[]>();

    if (yearlyConferences.may.isPlanned) {
      const sess = db.getStakeConferenceSessions(yearlyConferences.may.id).sort((a, b) =>
        `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`)
      );
      map.set(yearlyConferences.may.id, sess);
    }
    if (yearlyConferences.november.isPlanned) {
      const sess = db.getStakeConferenceSessions(yearlyConferences.november.id).sort((a, b) =>
        `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`)
      );
      map.set(yearlyConferences.november.id, sess);
    }
    return map;
  }, [mounted, yearlyConferences, refreshKey]);

  // Anos disponíveis para o seletor (últimos 3 anos, atual e próximo)
  const availableYears = useMemo(() => {
    const list = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];
    return list.map((y) => ({ value: String(y), label: String(y) }));
  }, [currentYear]);

  const handleOpenPlanModal = (e: React.MouseEvent, month: 5 | 11) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canManage) return;
    setPlanningMonth(month);
    setPlanTheme('');
    setPlanScripture('');
    setPlanAuthority('');
    setPlanAuthorityRole('Setenta de Área');
    setAutoGenerateSessions(true);
    setPlanningModalOpen(true);
  };

  const handleConfirmPlanning = () => {
    if (!stakeId || !canManage) return;
    try {
      const monthName = planningMonth === 5 ? 'Maio' : 'Novembro';
      const input = {
        title: `Conferência da Estaca — ${monthName} de ${selectedYear}`,
        year: selectedYear,
        month: planningMonth,
        theme: planTheme.trim() || undefined,
        scripture: planScripture.trim() || undefined,
        presidingAuthority: planAuthority.trim() || undefined,
        presidingAuthorityRole: planAuthorityRole.trim() || undefined,
      };

      let created: StakeConference;
      if (autoGenerateSessions) {
        created = createConferenceWithStandardSessions(stakeId, input);
      } else {
        created = createStakeConference(stakeId, input);
      }

      toast.success(`Conferência de ${monthName} de ${selectedYear} planejada com sucesso!`);
      setPlanningModalOpen(false);
      setRefreshKey((k) => k + 1);
      router.push(`/estaca/sumo/conferencias/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao planejar conferência.');
    }
  };

  const renderConferenceCard = (conf: StakeConference, month: 5 | 11, label: string) => {
    const isPlanned = conf.isPlanned && conf.id && !conf.id.startsWith('virtual_');
    const sessions = isPlanned ? conferenceSessionsMap.get(conf.id) || [] : [];

    if (!isPlanned) {
      return (
        <Card
          key={`conf-unplanned-${month}`}
          className="p-5 sm:p-6 border border-outline-variant/30 bg-surface flex flex-col justify-between gap-4 transition-all"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg font-bold text-on-surface">
              Conferência da Estaca — {label} de {selectedYear}
            </h3>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-container-high text-on-surface-variant shrink-0">
              Não planejada
            </span>
          </div>

          <p className="text-sm text-on-surface-variant">
            Esta conferência ainda não possui informações cadastradas para o ano de {selectedYear}.
          </p>

          <div className="pt-2">
            {canManage ? (
              <PrimaryButton
                type="button"
                onClick={(e) => handleOpenPlanModal(e, month)}
                iconLeft="edit_calendar"
                className="w-full sm:w-auto font-semibold"
              >
                Planejar conferência
              </PrimaryButton>
            ) : (
              <span className="text-xs text-on-surface-variant italic">
                Aguardando planejamento pela liderança da Estaca.
              </span>
            )}
          </div>
        </Card>
      );
    }

    return (
      <Link
        key={conf.id}
        href={`/estaca/sumo/conferencias/${conf.id}`}
        className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
      >
        <Card className="p-5 sm:p-6 border border-outline-variant/40 bg-surface hover:border-management/50 hover:bg-surface-container-lowest/70 transition-all shadow-xs hover:shadow-md space-y-4 cursor-pointer">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg sm:text-xl font-bold text-on-surface group-hover:text-management transition-colors">
              {conf.title}
            </h3>
            <div className="shrink-0 text-on-surface-variant/60 group-hover:text-management group-hover:translate-x-0.5 transition-all">
              <MaterialSymbol name="chevron_right" size={24} />
            </div>
          </div>

          {/* Tema e Escritura */}
          {(conf.theme || conf.scripture) && (
            <div className="bg-surface-container-low/70 border border-outline-variant/20 rounded-xl p-3.5 space-y-1">
              {conf.theme && (
                <p className="font-bold text-sm sm:text-base text-on-surface">
                  &ldquo;{conf.theme}&rdquo;
                </p>
              )}
              {conf.scripture && (
                <p className="text-xs font-semibold text-management flex items-center gap-1.5">
                  <MaterialSymbol name="menu_book" size={15} />
                  <span>{conf.scripture}</span>
                </p>
              )}
            </div>
          )}

          {/* Programação sucinta das sessões */}
          <div className="space-y-2 pt-1 border-t border-outline-variant/20">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
              Programação
            </span>

            {sessions.length === 0 ? (
              <p className="text-xs text-on-surface-variant italic">
                Nenhuma sessão adicionada à programação.
              </p>
            ) : (
              <div className="space-y-1.5">
                {sessions.map((sess) => {
                  let formattedDate = sess.date;
                  try {
                    const parsed = parseISO(sess.date);
                    formattedDate = format(parsed, "dd/MM", { locale: ptBR });
                  } catch {
                    // Fallback para string pura
                  }

                  return (
                    <div
                      key={sess.id}
                      className="flex items-center justify-between text-xs sm:text-sm text-on-surface py-0.5"
                    >
                      <span className="font-medium truncate pr-2">{sess.title}</span>
                      <span className="shrink-0 font-bold text-on-surface-variant tabular-nums">
                        {formattedDate}
                        {sess.startTime ? `, ${sess.startTime}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </Link>
    );
  };

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo" />
      </div>

      {/* Cabeçalho da Página */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-outline-variant/20">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            Conferências da Estaca
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Planejamento semestral, sessões, designações, atas e contagem de frequência.
          </p>
        </div>

        {/* Seletor de Ano */}
        <div className="flex items-center gap-2 self-start sm:self-auto bg-surface p-1.5 rounded-xl border border-outline-variant/30 shadow-xs">
          <button
            type="button"
            disabled={selectedYear <= minYear}
            onClick={() => setSelectedYear((y) => Math.max(minYear, y - 1))}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            title="Ano anterior"
            aria-label="Ano anterior"
          >
            <MaterialSymbol name="chevron_left" size={20} />
          </button>
          <span className="font-bold text-sm sm:text-base text-management px-2 min-w-[50px] text-center tabular-nums">
            {selectedYear}
          </span>
          <button
            type="button"
            disabled={selectedYear >= maxYear}
            onClick={() => setSelectedYear((y) => Math.min(maxYear, y + 1))}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            title="Próximo ano"
            aria-label="Próximo ano"
          >
            <MaterialSymbol name="chevron_right" size={20} />
          </button>
        </div>
      </header>

      {/* Cards das Conferências (Maio e Novembro) */}
      <main className="space-y-4 pt-1">
        {yearlyConferences ? (
          <>
            {renderConferenceCard(yearlyConferences.may, 5, 'Maio')}
            {renderConferenceCard(yearlyConferences.november, 11, 'Novembro')}
          </>
        ) : (
          <RouteLoadingView title="Carregando conferências..." variant="detail" />
        )}
      </main>

      {/* DIÁLOGO: PLANEJAR CONFERÊNCIA */}
      {canManage && (
      <AppDialog
        isOpen={planningModalOpen}
        onClose={() => setPlanningModalOpen(false)}
        title={`Planejar Conferência de ${planningMonth === 5 ? 'Maio' : 'Novembro'} de ${selectedYear}`}
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <Input
            label="Tema Principal da Conferência"
            placeholder="Ex: Prosseguir com Firmeza em Cristo"
            value={planTheme}
            onChange={(e) => setPlanTheme(e.target.value)}
          />

          <Input
            label="Escritura de Referência"
            placeholder="Ex: 2 Néfi 31:20"
            value={planScripture}
            onChange={(e) => setPlanScripture(e.target.value)}
          />

          <Input
            label="Autoridade Presidente"
            placeholder="Ex: Élder Carlos A. Godoy ou Presidente da Estaca"
            value={planAuthority}
            onChange={(e) => setPlanAuthority(e.target.value)}
          />

          <Select
            label="Chamado"
            value={planAuthorityRole}
            onChange={(e) => setPlanAuthorityRole(e.target.value)}
            options={[
              { value: 'Presidente da Estaca', label: 'Presidente da Estaca' },
              { value: 'Setenta de Área', label: 'Setenta de Área' },
              { value: 'Autoridade Geral', label: 'Autoridade Geral' },
              { value: 'Conselheiro da Presidência da Estaca', label: 'Conselheiro da Presidência da Estaca' },
              { value: 'Líder Designado', label: 'Líder Designado' },
            ]}
          />

          {/* Opção de Sessões Padrão */}
          <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/30 flex items-start gap-3">
            <input
              type="checkbox"
              id="chk-auto-sessions"
              checked={autoGenerateSessions}
              onChange={(e) => setAutoGenerateSessions(e.target.checked)}
              className="mt-1 w-4 h-4 rounded text-management accent-management cursor-pointer"
            />
            <label htmlFor="chk-auto-sessions" className="text-xs text-on-surface cursor-pointer space-y-0.5">
              <span className="font-bold block">Adicionar sessões recomendadas do Manual Geral</span>
              <span className="text-on-surface-variant block">
                Cria automaticamente as 4 sessões típicas: Atividade de Abertura na Sexta, Liderança no Sábado 16h, Adultos no Sábado 19h e Sessão Geral no Domingo 10h.
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
            <SecondaryButton type="button" onClick={() => setPlanningModalOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="button" onClick={handleConfirmPlanning}>
              Salvar e Abrir
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>
      )}
    </div>
  );
}

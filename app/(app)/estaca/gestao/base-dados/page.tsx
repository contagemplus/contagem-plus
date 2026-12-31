"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BackButton,
  Card,
  FilterChip,
  Input,
  InsightCard,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from "@/components/design-system";
import { useSafeAuth } from "@/components/auth-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { formatLocalDate } from "@/lib/attendance-utils";
import { db } from "@/lib/storage";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { buildStakeUnifiedBackup } from "@/lib/services/local-backup";
import { canAccessStakeModuleCard, canEditStakeModuleCard } from "@/lib/services/account-permissions";
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  MAX_ACTIVITY_MEETINGS_WINDOW,
  MIN_ACTIVITY_MEETINGS_WINDOW,
  formatActivityWindowCriteria,
  getStakeIndicatorSettings,
  resetStakeIndicatorSettings,
  updateStakeIndicatorSettings,
} from "@/lib/services/stake-system-settings";

const PRESET_WINDOWS = [4, 8, 12, 16, 24] as const;

export default function BaseDadosBackupPage() {
  const { user } = useSafeAuth();
  const { stake, units } = useStakeScope();
  const dbTick = useDbSubscribe();

  const stakeId = stake?.id || CONTAGEM_STAKE_ID;
  const stakeName = stake?.name || "Estaca Contagem";
  const canEdit = useMemo(() => {
    void dbTick;
    return !user || canEditStakeModuleCard(user, "gestao", "base_dados_backup", stakeId);
  }, [user, stakeId, dbTick]);

  const savedSettings = useMemo(() => {
    void dbTick;
    return getStakeIndicatorSettings(stakeId);
  }, [stakeId, dbTick]);

  const [windowInput, setWindowInput] = useState<string>(
    String(savedSettings.activityMeetingsWindow)
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setWindowInput(String(savedSettings.activityMeetingsWindow));
  }, [savedSettings.activityMeetingsWindow]);

  const parsedWindow = Number(windowInput);
  const isValidWindow =
    windowInput.trim() !== "" &&
    Number.isFinite(parsedWindow) &&
    Number.isInteger(parsedWindow) &&
    parsedWindow >= MIN_ACTIVITY_MEETINGS_WINDOW &&
    parsedWindow <= MAX_ACTIVITY_MEETINGS_WINDOW;

  const previewWindow = isValidWindow
    ? parsedWindow
    : savedSettings.activityMeetingsWindow;

  const hasChanges =
    isValidWindow && parsedWindow !== savedSettings.activityMeetingsWindow;

  const systemSummary = useMemo(() => {
    void dbTick;
    const activeUnits = (units.length > 0 ? units : db.getUnitsByStake(stakeId)).filter(
      (u) => u.active !== false
    );
    const unitIds = new Set(activeUnits.map((u) => u.id));
    const membersCount = db
      .getMembers()
      .filter((m) => unitIds.has(m.unitId)).length;
    const sessionsCount = activeUnits.reduce(
      (acc, u) => acc + db.getAllSessionsForUnit(u.id).length,
      0
    );

    return {
      activeUnitsCount: activeUnits.length,
      membersCount,
      sessionsCount,
    };
  }, [units, stakeId, dbTick]);

  const handleStep = (delta: number) => {
    if (!canEdit) return;
    const base = isValidWindow
      ? parsedWindow
      : savedSettings.activityMeetingsWindow;
    const next = Math.min(
      MAX_ACTIVITY_MEETINGS_WINDOW,
      Math.max(MIN_ACTIVITY_MEETINGS_WINDOW, base + delta)
    );
    setWindowInput(String(next));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!isValidWindow) {
      toast.error(
        `Informe um número inteiro entre ${MIN_ACTIVITY_MEETINGS_WINDOW} e ${MAX_ACTIVITY_MEETINGS_WINDOW} domingos.`
      );
      return;
    }

    setIsSaving(true);
    try {
      updateStakeIndicatorSettings(stakeId, {
        activityMeetingsWindow: parsedWindow,
      });
      toast.success(
        `Critério atualizado para ${parsedWindow} ${
          parsedWindow === 1 ? "domingo" : "domingos"
        } nos indicadores.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar configurações dos indicadores.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (!canEdit) return;
    resetStakeIndicatorSettings(stakeId);
    setWindowInput(String(DEFAULT_ACTIVITY_MEETINGS_WINDOW));
    toast.success(
      `Critério restaurado para o padrão (${DEFAULT_ACTIVITY_MEETINGS_WINDOW} domingos).`
    );
  };

  const handleExportBackup = () => {
    if (typeof window === "undefined") return;
    if (user && !canEdit && !canAccessStakeModuleCard(user, "gestao", "base_dados_backup", stakeId)) {
      toast.error("Você não possui permissão para exportar o backup.");
      return;
    }
    try {
      const payload = buildStakeUnifiedBackup(stakeId);

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateTag = formatLocalDate(new Date());
      link.href = url;
      link.download = `contagem-plus-backup-${dateTag}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Backup JSON exportado com sucesso.");
    } catch {
      toast.error("Não foi possível exportar o backup no momento.");
    }
  };

  return (
    <GestaoModuleGuard
      cardId="base_dados_backup"
      requiredLevel="view"
      backHref="/estaca/gestao"
    >
      <div className="space-y-5 max-w-3xl mx-auto pb-12" id="base-dados-page">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/gestao" />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
              id="title-base-dados"
            >
              Base de Dados & Backup
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant mt-0.5 leading-relaxed">
              Parâmetros gerais dos indicadores e exportação de segurança da{" "}
              {stakeName}.
            </p>
          </div>

          {!canEdit && <StatusChip label="Somente visualização" variant="info" />}
        </div>
      </div>

      {/* 1. Configurações dos Indicadores */}
      <form onSubmit={handleSave}>
        <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-5">
          <div className="flex items-start gap-3.5 border-b border-outline-variant/25 pb-4">
            <div className="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <MaterialSymbol name="tune" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Configurações dos Indicadores
                </h2>
                <StatusChip
                  label={`Atual: ${savedSettings.activityMeetingsWindow} ${
                    savedSettings.activityMeetingsWindow === 1
                      ? "domingo"
                      : "domingos"
                  }`}
                  variant="info"
                  size="sm"
                />
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                Ajuste os parâmetros de cálculo aplicados nos painéis de
                Indicadores da Estaca, Unidades e relatórios exportados.
              </p>
            </div>
          </div>

          {/* Parâmetro: Janela de domingos para Ativo / Inativo */}
          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="input-activity-window"
                className="block text-sm font-bold text-on-surface"
              >
                Domingos para definir membro Ativo ou Inativo
              </label>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                Define quantas reuniões sacramentais recentes são consideradas para
                classificar membros novos como ativos ou inativos (padrão:{" "}
                <strong>{DEFAULT_ACTIVITY_MEETINGS_WINDOW} domingos</strong>).
              </p>
            </div>

            {/* Controle numérico + stepper */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                id="btn-activity-window-minus"
                onClick={() => handleStep(-1)}
                disabled={
                  !canEdit ||
                  (isValidWindow && parsedWindow <= MIN_ACTIVITY_MEETINGS_WINDOW)
                }
                aria-label="Diminuir quantidade de domingos"
                className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-outline-variant/50 bg-surface-container-low text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <MaterialSymbol name="remove" size={20} />
              </button>

              <div className="w-28">
                <Input
                  id="input-activity-window"
                  type="number"
                  min={MIN_ACTIVITY_MEETINGS_WINDOW}
                  max={MAX_ACTIVITY_MEETINGS_WINDOW}
                  step={1}
                  disabled={!canEdit}
                  value={windowInput}
                  onChange={(e) => setWindowInput(e.target.value)}
                  className="text-center font-bold text-base h-11"
                  aria-label="Quantidade de domingos para status ativo ou inativo"
                />
              </div>

              <button
                type="button"
                id="btn-activity-window-plus"
                onClick={() => handleStep(1)}
                disabled={
                  !canEdit ||
                  (isValidWindow && parsedWindow >= MAX_ACTIVITY_MEETINGS_WINDOW)
                }
                aria-label="Aumentar quantidade de domingos"
                className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-outline-variant/50 bg-surface-container-low text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <MaterialSymbol name="add" size={20} />
              </button>

              <span className="text-xs sm:text-sm font-medium text-on-surface-variant">
                {previewWindow === 1
                  ? "reunião sacramental recente"
                  : "reuniões sacramentais recentes"}{" "}
                ({MIN_ACTIVITY_MEETINGS_WINDOW} a {MAX_ACTIVITY_MEETINGS_WINDOW})
              </span>
            </div>

            {!isValidWindow && (
              <p className="text-xs font-semibold text-on-error-container bg-error-container px-3 py-2 rounded-xl">
                Informe um número inteiro entre {MIN_ACTIVITY_MEETINGS_WINDOW} e{" "}
                {MAX_ACTIVITY_MEETINGS_WINDOW} domingos.
              </p>
            )}

            {/* Atalhos rápidos */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {PRESET_WINDOWS.map((preset) => (
                <FilterChip
                  key={preset}
                  label={
                    preset === DEFAULT_ACTIVITY_MEETINGS_WINDOW
                      ? `${preset} domingos (Padrão)`
                      : `${preset} domingos`
                  }
                  isSelected={isValidWindow && parsedWindow === preset}
                  onClick={() => {
                    if (canEdit) setWindowInput(String(preset));
                  }}
                />
              ))}
            </div>

            {/* Pré-visualização da regra aplicada nos Indicadores */}
            <InsightCard
              intent="info"
              icon="info"
              title="Regra aplicada nos Indicadores"
              description={`• Ativos: ${formatActivityWindowCriteria(previewWindow)} pós-batismo. • Inativos: Sem presença pós-batismo registrada na janela.`}
            />
          </div>

          {canEdit && (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-outline-variant/25">
              <SecondaryButton
                type="button"
                id="btn-reset-indicator-settings"
                iconLeft="restart_alt"
                onClick={handleResetDefault}
                disabled={
                  savedSettings.activityMeetingsWindow ===
                    DEFAULT_ACTIVITY_MEETINGS_WINDOW &&
                  windowInput === String(DEFAULT_ACTIVITY_MEETINGS_WINDOW)
                }
                className="w-full sm:w-auto justify-center"
              >
                Restaurar padrão ({DEFAULT_ACTIVITY_MEETINGS_WINDOW})
              </SecondaryButton>

              <PrimaryButton
                type="submit"
                id="btn-save-indicator-settings"
                iconLeft="save"
                isLoading={isSaving}
                disabled={!isValidWindow || !hasChanges}
                className="w-full sm:w-auto justify-center"
              >
                Salvar alterações
              </PrimaryButton>
            </div>
          )}
        </Card>
      </form>

      {/* 2. Resumo e Backup dos Dados */}
      <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name="database" size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Backup da Base de Dados
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
              Exporte uma cópia local em JSON com as unidades, membros,
              frequências e configurações da estaca.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 text-center">
            <span className="text-lg sm:text-xl font-extrabold text-on-surface tabular-nums block">
              {systemSummary.activeUnitsCount}
            </span>
            <span className="text-[11px] font-medium text-on-surface-variant">
              Unidades ativas
            </span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 text-center">
            <span className="text-lg sm:text-xl font-extrabold text-on-surface tabular-nums block">
              {systemSummary.membersCount}
            </span>
            <span className="text-[11px] font-medium text-on-surface-variant">
              Membros
            </span>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 text-center">
            <span className="text-lg sm:text-xl font-extrabold text-on-surface tabular-nums block">
              {systemSummary.sessionsCount}
            </span>
            <span className="text-[11px] font-medium text-on-surface-variant">
              Reuniões
            </span>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <SecondaryButton
            type="button"
            id="btn-export-backup-json"
            iconLeft="download"
            onClick={handleExportBackup}
            className="w-full sm:w-auto justify-center"
          >
            Exportar backup (.json)
          </SecondaryButton>
        </div>
      </Card>

      {/* 3. Importação de Membros por Planilha */}
      {canEdit && (
        <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="upload_file" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Importação de Membros por Planilha
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                Envie uma planilha (.xlsx ou .csv) por ala com pré-visualização, ajuste
                automático de nomes/telefones e descarte de números inválidos antes de gravar.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Link
              href="/estaca/gestao/base-dados/importar"
              id="btn-open-spreadsheet-import"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-95 transition-opacity"
            >
              <MaterialSymbol name="upload_file" size={18} />
              Importar planilha
            </Link>
          </div>
        </Card>
      )}

      {/* 4. Importação de Chamados por Planilha */}
      {canEdit && (
        <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="assignment_ind" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Importação de Chamados por Planilha
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                Cruze a planilha de chamados da Estaca ou de uma ala/ramo com os chamados e
                membros já cadastrados, revisando vínculos, turmas por idade e datas de apoio
                antes de gravar.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Link
              href="/estaca/gestao/base-dados/importar-chamados"
              id="btn-open-callings-spreadsheet-import"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-95 transition-opacity"
            >
              <MaterialSymbol name="upload_file" size={18} />
              Importar chamados
            </Link>
          </div>
        </Card>
      )}
    </div>
    </GestaoModuleGuard>
  );
}

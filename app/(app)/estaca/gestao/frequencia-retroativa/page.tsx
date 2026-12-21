"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import Link from "next/link";
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  BackButton,
  StatusChip,
  toast,
} from "@/components/design-system";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useSafeAuth } from "@/components/auth-provider";
import { canEditStakeModuleCard } from "@/lib/services/account-permissions";
import { db } from "@/lib/storage";
import { copyToClipboard } from "@/lib/utils";
import {
  getPendingSundaysForUnit,
  createRetroactiveLink,
  listRetroactivePermissions,
  type PendingSundayOption,
  type GeneratedRetroactiveLinkResult,
  type RetroactivePermissionItem,
} from "@/lib/services/retroactive-attendance";

export default function FrequenciaRetroativaPage() {
  const { user } = useSafeAuth();
  const { stake, units } = useStakeScope();
  const stakeId = stake?.id || "s1";
  const canEdit = !user || canEditStakeModuleCard(user, "gestao", "frequencia_retroativa", stakeId);

  const stakeUnits = useMemo(() => {
    const list = units && units.length > 0 ? units : db.getUnitsByStake(stakeId);
    return list.filter((u) => u.active !== false);
  }, [units, stakeId]);

  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedSunday, setSelectedSunday] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [pendingSundays, setPendingSundays] = useState<PendingSundayOption[]>([]);
  const [generatedResult, setGeneratedResult] =
    useState<GeneratedRetroactiveLinkResult | null>(null);
  const [history, setHistory] = useState<RetroactivePermissionItem[]>([]);
  const [copied, setCopied] = useState(false);

  const unitSelectId = useId();
  const sundaySelectId = useId();
  const reasonInputId = useId();

  const refreshHistory = React.useCallback(() => {
    if (stakeId) {
      setHistory(listRetroactivePermissions(stakeId));
    }
  }, [stakeId]);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    if (!selectedUnitId) {
      setPendingSundays([]);
      setSelectedSunday("");
      return;
    }

    const pending = getPendingSundaysForUnit(selectedUnitId, 26);
    setPendingSundays(pending);

    if (pending.length > 0) {
      setSelectedSunday(pending[0].date);
    } else {
      setSelectedSunday("");
    }
  }, [selectedUnitId]);

  const handleGenerateLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      toast.error("Você possui apenas permissão de visualização nesta área.");
      return;
    }

    if (!selectedUnitId) {
      toast.error("Selecione uma unidade.");
      return;
    }

    if (!selectedSunday) {
      toast.error("Selecione o domingo.");
      return;
    }

    try {
      const originUrl = typeof window !== "undefined" ? window.location.origin : "";
      const result = createRetroactiveLink({
        stakeId,
        unitId: selectedUnitId,
        targetSunday: selectedSunday,
        reason: reason.trim() || "Autorizado pela Estaca",
        originUrl,
      });

      setGeneratedResult(result);
      setCopied(false);
      refreshHistory();
      toast.success("Link gerado com sucesso.");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao gerar link.");
    }
  };

  const handleCopyLink = async (urlToCopy?: string) => {
    const text = urlToCopy || generatedResult?.directUrl;
    if (!text) return;

    try {
      const success = await copyToClipboard(text);
      if (success) {
        setCopied(true);
        toast.success("Link copiado para a área de transferência.");
        setTimeout(() => setCopied(false), 2500);
      } else {
        toast.error("Não foi possível copiar o link.");
      }
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  const handleOpenWhatsapp = (directUrlToShare?: string, unitName?: string, sundayDisplay?: string) => {
    const url = directUrlToShare || generatedResult?.directUrl;
    if (!url) return;
    const name = unitName || generatedResult?.unit.name || "Unidade";
    const sunday = sundayDisplay || generatedResult?.targetSundayDisplay || "";
    const msg = `*Contagem+ | Frequência Retroativa*\n${name} · Domingo ${sunday}\n\nAcesse o link direto para realizar o lançamento:\n${url}`;
    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const handleResetForm = () => {
    setGeneratedResult(null);
    setReason("");
    setCopied(false);
  };

  return (
    <GestaoModuleGuard
      cardId="frequencia_retroativa"
      requiredLevel="view"
      backHref="/estaca/gestao"
    >
      <div className="space-y-5 max-w-2xl mx-auto pb-10">
      {/* Navegação e Cabeçalho */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/gestao" />
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
          Frequência Retroativa
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Gerar link de liberação para lançamento fora de domingo
        </p>
      </div>

      {/* Formulário */}
      {canEdit && (
      <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm">
        <form onSubmit={handleGenerateLink} className="space-y-4">
          {/* Unidade */}
          <div className="space-y-1.5">
            <label htmlFor={unitSelectId} className="block text-sm sm:text-base font-semibold text-on-surface">
              Unidade
            </label>
            <Select
              id={unitSelectId}
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full h-12 text-base rounded-xl"
            >
              <option value="">Selecione a unidade...</option>
              {stakeUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Domingo */}
          <div className="space-y-1.5">
            <label htmlFor={sundaySelectId} className="block text-sm sm:text-base font-semibold text-on-surface">
              Domingo Pendente
            </label>
            {!selectedUnitId ? (
              <Select id={sundaySelectId} disabled className="w-full h-12 text-base rounded-xl">
                <option value="">Selecione primeiro uma unidade...</option>
              </Select>
            ) : pendingSundays.length === 0 ? (
              <div className="p-3 rounded-xl bg-surface-container text-primary font-medium text-sm">
                Todas as frequências desta unidade estão em dia.
              </div>
            ) : (
              <Select
                id={sundaySelectId}
                value={selectedSunday}
                onChange={(e) => setSelectedSunday(e.target.value)}
                className="w-full h-12 text-base rounded-xl"
              >
                {pendingSundays.map((sun) => (
                  <option key={sun.date} value={sun.date}>
                    {sun.label}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {/* Motivo */}
          <div className="space-y-1.5">
            <label htmlFor={reasonInputId} className="block text-sm sm:text-base font-semibold text-on-surface">
              Motivo
            </label>
            <Input
              id={reasonInputId}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motivo do não lançamento no domingo..."
              className="w-full h-12 text-base rounded-xl"
            />
          </div>

          {/* Botão de Ação */}
          <div className="pt-2">
            <PrimaryButton
              type="submit"
              disabled={!selectedUnitId || !selectedSunday}
              className="w-full min-h-[48px] text-base font-semibold"
            >
              Gerar Link
            </PrimaryButton>
          </div>
        </form>
      </Card>
      )}

      {/* Link Gerado com Visual Melhorado */}
      {generatedResult && (
        <Card className="p-5 sm:p-6 border border-primary/40 bg-surface rounded-2xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-primary font-semibold text-base sm:text-lg">
              <MaterialSymbol name="check_circle" size={22} />
              <span>Link pronto para envio</span>
            </div>
            <button
              type="button"
              onClick={handleResetForm}
              className="text-sm text-on-surface-variant hover:text-on-surface font-medium underline"
            >
              Novo link
            </button>
          </div>

          {/* Identificação direta da unidade e data */}
          <div className="p-3 bg-surface-container rounded-xl text-sm font-medium text-on-surface">
            {generatedResult.unit.name} · Domingo {generatedResult.targetSundayDisplay}
          </div>

          {/* Caixa visual do link */}
          <div className="p-3 bg-surface-container-high/40 border border-outline-variant/30 rounded-xl flex items-center gap-2">
            <MaterialSymbol name="link" size={20} className="text-primary shrink-0" />
            <span className="text-xs sm:text-sm font-mono text-on-surface break-all select-all flex-1">
              {generatedResult.directUrl}
            </span>
          </div>

          {/* Botões de Ação */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <SecondaryButton
              type="button"
              onClick={() => handleCopyLink()}
              className="flex-1 min-h-[48px] text-base font-medium"
              iconLeft={copied ? "check" : "content_copy"}
            >
              {copied ? "Copiado!" : "Copiar Link"}
            </SecondaryButton>

            <PrimaryButton
              type="button"
              onClick={() => handleOpenWhatsapp()}
              className="flex-1 min-h-[48px] text-base font-semibold"
              iconLeft="share"
            >
              Partilhar no WhatsApp
            </PrimaryButton>
          </div>
        </Card>
      )}

      {/* Histórico com Tipografia Legível */}
      {history.length > 0 && (
        <Card className="p-5 border border-outline-variant/30 rounded-2xl shadow-sm space-y-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Liberações Recentes
          </h2>

          <div className="divide-y divide-outline-variant/20">
            {history.map((item) => {
              const origin = typeof window !== "undefined" ? window.location.origin : "";
              const directPath = `/unidade/frequencia/nova?date=${item.targetSunday}&retroativo=true&unitId=${encodeURIComponent(item.unitId)}&token=${item.token}`;
              const directUrl = origin ? `${origin}${directPath}` : directPath;
              const isInactiveLink = item.isCompleted || item.status === "used" || item.status === "expired" || item.isExpired;

              return (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold text-on-surface leading-snug">
                        {item.unitName} · {item.targetSundayDisplay}
                      </p>
                      {item.isCompleted || item.status === "used" ? (
                        <StatusChip size="sm" variant="success" label="Utilizado" />
                      ) : item.status === "expired" || item.isExpired ? (
                        <StatusChip size="sm" variant="error" label="Expirado" />
                      ) : (
                        <StatusChip size="sm" variant="info" label="Ativo (48h)" />
                      )}
                    </div>
                    <p className="text-sm text-on-surface-variant leading-normal">
                      {item.reason}
                    </p>
                  </div>

                  {!isInactiveLink && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(directUrl)}
                        className="p-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                        title="Copiar link"
                        aria-label="Copiar link"
                      >
                        <MaterialSymbol name="content_copy" size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsapp(directUrl, item.unitName, item.targetSundayDisplay)}
                        className="p-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                        title="Partilhar no WhatsApp"
                        aria-label="Partilhar no WhatsApp"
                      >
                        <MaterialSymbol name="share" size={20} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
    </GestaoModuleGuard>
  );
}

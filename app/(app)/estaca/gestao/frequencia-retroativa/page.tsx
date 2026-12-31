"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import { format } from "date-fns";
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
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { canEditStakeModuleCard } from "@/lib/services/account-permissions";
import { db } from "@/lib/storage";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";
import { copyToClipboard } from "@/lib/utils";
import { parseLocalDate } from "@/lib/utils/local-date";
import type { RetroactivePermission } from "@/lib/types";
import {
  getPendingSundaysForUnit,
  createRetroactiveLink,
  listRetroactivePermissions,
  revokeRetroactivePermission,
  type PendingSundayOption,
  type GeneratedRetroactiveLinkResult,
  type RetroactivePermissionItem,
} from "@/lib/services/retroactive-attendance";

export default function FrequenciaRetroativaPage() {
  const { user } = useSafeAuth();
  const { stake, units } = useStakeScope();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || "s1";
  const supabaseMode = isSupabaseBackendEnabled();
  const canEdit = !user || canEditStakeModuleCard(user, "gestao", "frequencia_retroativa", stakeId);

  const stakeUnits = useMemo(() => {
    void dbTick;
    const list = units && units.length > 0 ? units : db.getUnitsByStake(stakeId);
    return list.filter((u) => u.active !== false);
  }, [units, stakeId, dbTick]);

  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedSunday, setSelectedSunday] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [pendingSundays, setPendingSundays] = useState<PendingSundayOption[]>([]);
  const [generatedResult, setGeneratedResult] =
    useState<GeneratedRetroactiveLinkResult | null>(null);
  const [history, setHistory] = useState<RetroactivePermissionItem[]>([]);
  const [sessionTokens, setSessionTokens] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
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
  }, [refreshHistory, dbTick]);

  useEffect(() => {
    if (!supabaseMode || !stakeId) return;
    let cancelled = false;

    const loadServerHistory = async () => {
      try {
        const res = await fetch("/api/retroactive-permissions", {
          method: "GET",
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          permissions?: Array<{
            id: string;
            stakeId: string;
            unitId: string;
            targetSunday: string;
            reason: string;
            status: RetroactivePermission["status"];
            createdAt: string;
            expiresAt: string;
            usedAt?: string;
          }>;
        };
        if (cancelled || !Array.isArray(data.permissions)) return;

        for (const p of data.permissions) {
          const existing = db.getRetroactivePermissions().find((item) => item.id === p.id);
          db.saveRetroactivePermission({
            id: p.id,
            token: existing?.token || "",
            stakeId: p.stakeId,
            unitId: p.unitId,
            targetSunday: p.targetSunday,
            reason: p.reason,
            createdAt: p.createdAt,
            expiresAt: p.expiresAt,
            usedAt: p.usedAt,
            status: p.status,
          });
        }
        if (!cancelled) {
          refreshHistory();
        }
      } catch {
        // Silencia falha transitória mantendo o cache hidratado
      }
    };

    void loadServerHistory();
    return () => {
      cancelled = true;
    };
  }, [supabaseMode, stakeId, refreshHistory]);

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
  }, [selectedUnitId, dbTick]);

  const handleGenerateLink = async (e: React.FormEvent) => {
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

    setIsSubmitting(true);
    try {
      const originUrl = typeof window !== "undefined" ? window.location.origin : "";
      const normalizedReason = reason.trim() || "Autorizado pela Estaca";

      if (supabaseMode) {
        const res = await fetch("/api/retroactive-permissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            unitId: selectedUnitId,
            targetSunday: selectedSunday,
            reason: normalizedReason,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          token?: string;
          directPath?: string;
          permission?: {
            id: string;
            stakeId: string;
            unitId: string;
            unitName?: string;
            targetSunday: string;
            reason: string;
            status: RetroactivePermission["status"];
            createdAt: string;
            expiresAt: string;
          };
        };

        if (!res.ok || !data.permission || !data.token || !data.directPath) {
          throw new Error(data.error || "Não foi possível gerar o link no servidor.");
        }

        const unit =
          stakeUnits.find((u) => u.id === selectedUnitId) ||
          db.getUnit(selectedUnitId);
        if (!unit) {
          throw new Error("Unidade não encontrada.");
        }

        const savedPermission: RetroactivePermission = {
          id: data.permission.id,
          token: data.token,
          stakeId: data.permission.stakeId,
          unitId: data.permission.unitId,
          targetSunday: data.permission.targetSunday,
          reason: data.permission.reason,
          createdAt: data.permission.createdAt,
          expiresAt: data.permission.expiresAt,
          status: data.permission.status,
        };
        db.saveRetroactivePermission(savedPermission);
        setSessionTokens((prev) => ({
          ...prev,
          [savedPermission.id]: data.token!,
        }));

        const directUrl = originUrl ? `${originUrl}${data.directPath}` : data.directPath;
        const targetSundayDisplay = format(parseLocalDate(savedPermission.targetSunday), "dd/MM/yyyy");
        const whatsappMessageText = `*Contagem+ | Frequência Retroativa*\n${unit.name} · Domingo ${targetSundayDisplay}\n\nAcesse o link direto para realizar o lançamento:\n${directUrl}`;
        const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMessageText)}`;

        setGeneratedResult({
          permission: savedPermission,
          directUrl,
          whatsappUrl,
          whatsappMessageText,
          unit,
          targetSundayDisplay,
        });
        setCopied(false);
        refreshHistory();
        toast.success("Link gerado e salvo no servidor!");
        return;
      }

      const result = createRetroactiveLink({
        stakeId,
        unitId: selectedUnitId,
        targetSunday: selectedSunday,
        reason: normalizedReason,
        originUrl,
      });

      setSessionTokens((prev) => ({
        ...prev,
        [result.permission.id]: result.permission.token,
      }));
      setGeneratedResult(result);
      setCopied(false);
      refreshHistory();
      toast.success("Link gerado com sucesso.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar link.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (item: RetroactivePermissionItem) => {
    if (!canEdit) return;
    setRevokingId(item.id);
    try {
      if (supabaseMode) {
        const res = await fetch(`/api/retroactive-permissions/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "revoke" }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Não foi possível revogar a liberação.");
        }
      }

      revokeRetroactivePermission(item.id);
      if (generatedResult?.permission.id === item.id) {
        setGeneratedResult(null);
      }
      setSessionTokens((prev) => {
        if (!(item.id in prev)) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      refreshHistory();
      toast.success("Liberação revogada com sucesso.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao revogar liberação.";
      toast.error(msg);
    } finally {
      setRevokingId(null);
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

  const handleOpenWhatsapp = (
    directUrlToShare?: string,
    unitName?: string,
    sundayDisplay?: string
  ) => {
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
                <label
                  htmlFor={unitSelectId}
                  className="block text-sm sm:text-base font-semibold text-on-surface"
                >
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
                <label
                  htmlFor={sundaySelectId}
                  className="block text-sm sm:text-base font-semibold text-on-surface"
                >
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
                <label
                  htmlFor={reasonInputId}
                  className="block text-sm sm:text-base font-semibold text-on-surface"
                >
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
                  disabled={!selectedUnitId || !selectedSunday || isSubmitting}
                  className="w-full min-h-[48px] text-base font-semibold"
                >
                  {isSubmitting ? "Gerando link..." : "Gerar Link"}
                </PrimaryButton>
              </div>
            </form>
          </Card>
        )}

        {/* Link Gerado */}
        {generatedResult && (
          <Card className="p-5 sm:p-6 border border-primary/40 bg-surface rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-primary font-semibold text-base sm:text-lg">
                <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="check_circle" size={20} />
                </span>
                <span>Link pronto para envio</span>
              </div>
              <button
                type="button"
                onClick={handleResetForm}
                className="min-h-[44px] px-2 text-sm text-on-surface-variant hover:text-on-surface font-medium underline cursor-pointer"
              >
                Novo link
              </button>
            </div>

            <div className="p-3 bg-surface-container rounded-xl text-sm font-medium text-on-surface">
              {generatedResult.unit.name} · Domingo {generatedResult.targetSundayDisplay}
            </div>

            <div className="p-3 bg-surface-container-high/40 border border-outline-variant/30 rounded-xl flex items-center gap-2">
              <MaterialSymbol name="link" size={20} className="text-primary shrink-0" />
              <span className="text-xs sm:text-sm font-mono text-on-surface break-all select-all flex-1">
                {generatedResult.directUrl}
              </span>
            </div>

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

        {/* Histórico */}
        {history.length > 0 && (
          <Card className="p-5 border border-outline-variant/30 rounded-2xl shadow-sm space-y-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Liberações Recentes
            </h2>

            <div className="divide-y divide-outline-variant/20">
              {history.map((item) => {
                const origin = typeof window !== "undefined" ? window.location.origin : "";
                const rawToken = sessionTokens[item.id] || item.token || "";
                const hasShareableToken = Boolean(rawToken.trim());
                const directPath = `/unidade/frequencia/nova?date=${item.targetSunday}&retroativo=true&unitId=${encodeURIComponent(item.unitId)}&token=${encodeURIComponent(rawToken)}`;
                const directUrl = origin ? `${origin}${directPath}` : directPath;
                const isInactiveLink =
                  item.isCompleted ||
                  item.status === "used" ||
                  item.isExpired ||
                  item.status === "expired" ||
                  item.isRevoked ||
                  item.status === "revoked";

                return (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-on-surface leading-snug">
                          {item.unitName} · {item.targetSundayDisplay}
                        </p>
                        {item.isCompleted || item.status === "used" ? (
                          <StatusChip variant="success" label="Utilizado" />
                        ) : item.isRevoked || item.status === "revoked" ? (
                          <StatusChip variant="neutral" label="Revogado" />
                        ) : item.status === "expired" || item.isExpired ? (
                          <StatusChip variant="error" label="Expirado" />
                        ) : (
                          <StatusChip variant="info" label="Ativo (48h)" />
                        )}
                      </div>
                      <p className="text-sm text-on-surface-variant leading-normal">
                        {item.reason}
                      </p>
                      {!isInactiveLink && !hasShareableToken && (
                        <p className="text-xs text-on-surface-variant">
                          Token protegido no servidor — revogue ou gere novo link se precisar reenviar.
                        </p>
                      )}
                    </div>

                    {!isInactiveLink && (
                      <div className="flex items-center gap-1 shrink-0">
                        {hasShareableToken && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopyLink(directUrl)}
                              className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center cursor-pointer"
                              title="Copiar link"
                              aria-label="Copiar link"
                            >
                              <MaterialSymbol name="content_copy" size={20} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenWhatsapp(
                                  directUrl,
                                  item.unitName,
                                  item.targetSundayDisplay
                                )
                              }
                              className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center cursor-pointer"
                              title="Partilhar no WhatsApp"
                              aria-label="Partilhar no WhatsApp"
                            >
                              <MaterialSymbol name="share" size={20} />
                            </button>
                          </>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            disabled={revokingId === item.id}
                            onClick={() => handleRevoke(item)}
                            className="min-h-[44px] px-3 rounded-xl border border-error-border text-on-error-container hover:bg-error-container/60 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            title="Revogar liberação"
                          >
                            {revokingId === item.id ? "Revogando..." : "Revogar"}
                          </button>
                        )}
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

"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  AppDialog,
  Input,
  toast,
  BackButton,
  EmptyState,
} from "@/components/design-system";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { CriticalAreaDialog } from "@/components/stake/management/critical-area-dialog";
import { CONFIRMED_UNITS_SESSION_KEY, writeSessionFlag } from "@/lib/storage/keys";
import { db } from "@/lib/storage";
import { UnitReorganization, UnitReorganizationMemberSnapshot } from "@/lib/types";
import { downloadReorganizationExcel } from "@/lib/export/excel/reorganization-checklist";

export default function HistoricoReorganizacoesPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || "s1";

  // Controle de segurança da área crítica
  const [isGateOpen, setIsGateOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  useEffect(() => {
    try {
      const confirmed = sessionStorage.getItem(CONFIRMED_UNITS_SESSION_KEY);
      if (confirmed !== "true") {
        setIsGateOpen(true);
      } else {
        setIsVerified(true);
      }
    } catch {
      setIsVerified(true);
    }
  }, []);

  const handleGateConfirm = () => {
    writeSessionFlag(CONFIRMED_UNITS_SESSION_KEY, true);
    setIsGateOpen(false);
    setIsVerified(true);
  };

  const handleGateCancel = () => {
    setIsGateOpen(false);
    router.push("/estaca/gestao/unidades");
  };

  // Carregamento de Reorganizações
  const [refreshKey, setRefreshKey] = useState(0);
  const reloadData = useCallback(() => setRefreshKey((prev) => prev + 1), []);

  const completedReorganizations = useMemo(() => {
    void refreshKey;
    const all = db.getUnitReorganizations(stakeId);
    return all
      .filter((r) => r.status === "completed")
      .sort((a, b) => (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt));
  }, [stakeId, refreshKey]);

  // Modal de Detalhes
  const [selectedReorganization, setSelectedReorganization] = useState<UnitReorganization | null>(null);
  const [modalSearchQuery, setModalSearchQuery] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);

  const filteredSnapshots = useMemo(() => {
    if (!selectedReorganization?.transferredMembersSnapshot) return [];
    const list = selectedReorganization.transferredMembersSnapshot;
    if (!modalSearchQuery.trim()) return list;
    const q = modalSearchQuery.toLowerCase().trim();
    return list.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        (m.familyName && m.familyName.toLowerCase().includes(q)) ||
        m.sourceUnitName.toLowerCase().includes(q)
    );
  }, [selectedReorganization, modalSearchQuery]);

  const handleDownloadExcel = async (reorganization: UnitReorganization) => {
    try {
      setIsDownloading(true);
      await downloadReorganizationExcel(reorganization);
      toast.success("Planilha baixada com sucesso!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao baixar planilha.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <GestaoModuleGuard
      cardId="unidades_estaca"
      requiredLevel="view"
      backHref="/estaca/gestao/unidades"
    >
      <div className="space-y-6 max-w-5xl mx-auto pb-16">
      <CriticalAreaDialog
        isOpen={isGateOpen}
        onCancel={handleGateCancel}
        onConfirm={handleGateConfirm}
      />

      {/* Cabeçalho */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/gestao/unidades" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
              id="title-historico-reorganizacoes"
            >
              Histórico de Reorganizações de Unidades
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Consulte transferências em lote concluídas e emita as planilhas oficiais para conferência.
            </p>
          </div>
          <Link href="/estaca/gestao/unidades/reorganizar">
            <PrimaryButton type="button" className="shrink-0" id="btn-nova-reorganizacao">
              <MaterialSymbol name="swap_horiz" size={18} />
              <span>Nova Reorganização</span>
            </PrimaryButton>
          </Link>
        </div>
      </div>

      {/* Lista de Reorganizações Concluídas */}
      {completedReorganizations.length === 0 ? (
        <Card className="p-12 text-center border border-outline-variant/30 rounded-2xl shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
            <MaterialSymbol name="history_edu" size={32} />
          </div>
          <h2 className="text-lg font-bold text-on-surface">
            Nenhuma reorganização concluída até o momento
          </h2>
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Quando líderes da Estaca realizarem reorganizações de unidades em lote, elas serão listadas aqui com seus respectivos membros e opções de download.
          </p>
          <div className="mt-6">
            <Link href="/estaca/gestao/unidades/reorganizar">
              <PrimaryButton type="button">
                <span>Criar Primeira Reorganização</span>
              </PrimaryButton>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {completedReorganizations.map((reorg) => {
            const count = reorg.transferredMembersSnapshot?.length || reorg.selectedMemberIds.length;
            return (
              <Card
                key={reorg.id}
                className="p-5 border border-outline-variant/30 rounded-2xl shadow-sm hover:border-primary/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                      Destino: {reorg.destinationUnitName}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      Data Efetiva: <strong>{reorg.effectiveDate}</strong>
                    </span>
                    <span className="text-xs text-on-surface-variant">•</span>
                    <span className="text-xs text-on-surface-variant">
                      {count} membro(s) transferidos
                    </span>
                  </div>

                  <div className="text-xs text-on-surface-variant flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-on-surface">Unidades de Origem:</span>
                    {reorg.sourceUnitNames.map((name) => (
                      <span
                        key={name}
                        className="px-2 py-0.5 rounded-md bg-surface-container-low border border-outline-variant/30"
                      >
                        {name}
                      </span>
                    ))}
                  </div>

                  {reorg.notes && (
                    <p className="text-xs text-on-surface-variant italic line-clamp-1">
                      &ldquo;{reorg.notes}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-outline-variant/20">
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      setSelectedReorganization(reorg);
                      setModalSearchQuery("");
                    }}
                    className="text-xs"
                    id={`btn-detalhes-${reorg.id}`}
                  >
                    <MaterialSymbol name="visibility" size={16} />
                    <span>Ver Membros</span>
                  </SecondaryButton>
                  <PrimaryButton
                    type="button"
                    onClick={() => handleDownloadExcel(reorg)}
                    disabled={isDownloading}
                    className="text-xs"
                    id={`btn-download-excel-${reorg.id}`}
                  >
                    <MaterialSymbol name="download" size={16} />
                    <span>Planilha (.xlsx)</span>
                  </PrimaryButton>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL DE DETALHES COM LISTAGEM DE MEMBROS */}
      <AppDialog
        isOpen={Boolean(selectedReorganization)}
        onClose={() => setSelectedReorganization(null)}
        title={`Reorganização: ${selectedReorganization?.destinationUnitName}`}
        className="max-w-2xl"
      >
        {selectedReorganization && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs">
              <div>
                <div>
                  <strong>Data Efetiva:</strong> {selectedReorganization.effectiveDate}
                </div>
                <div>
                  <strong>Origens:</strong> {selectedReorganization.sourceUnitNames.join(", ")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-primary text-white font-bold text-xs">
                  {selectedReorganization.transferredMembersSnapshot?.length || 0} membros
                </span>
                <PrimaryButton
                  type="button"
                  onClick={() => handleDownloadExcel(selectedReorganization)}
                  disabled={isDownloading}
                  className="text-xs py-1.5"
                >
                  <MaterialSymbol name="download" size={16} />
                  <span>Baixar Excel</span>
                </PrimaryButton>
              </div>
            </div>

            {/* Busca no modal */}
            <div className="relative">
              <MaterialSymbol
                name="search"
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
              />
              <Input
                type="text"
                placeholder="Filtrar por nome ou família..."
                value={modalSearchQuery}
                onChange={(e) => setModalSearchQuery(e.target.value)}
                className="pl-9 w-full text-xs"
              />
            </div>

            {/* Lista dos membros */}
            <div className="max-h-96 overflow-y-auto space-y-2 pr-1 border border-outline-variant/20 rounded-xl p-2">
              {filteredSnapshots.length === 0 ? (
                <div className="py-8 text-center text-xs text-on-surface-variant">
                  Nenhum membro encontrado na busca.
                </div>
              ) : (
                filteredSnapshots.map((item, idx) => (
                  <div
                    key={item.memberId}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-surface border border-outline-variant/30 text-xs hover:bg-surface-container-low transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-on-surface-variant font-mono text-[11px] w-6">
                          #{idx + 1}
                        </span>
                        <strong className="text-on-surface truncate">{item.fullName}</strong>
                        {item.familyName && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-info-container text-on-info-container border border-info-border">
                            Família {item.familyName}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-on-surface-variant pl-8 mt-0.5">
                        De: {item.sourceUnitName} ➔ Para: {item.destinationUnitName}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2">
              <SecondaryButton type="button" onClick={() => setSelectedReorganization(null)}>
                Fechar
              </SecondaryButton>
            </div>
          </div>
        )}
      </AppDialog>
    </div>
    </GestaoModuleGuard>
  );
}

"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  AppDialog,
  Input,
  Select,
  ConfirmDialog,
  BackButton,
  useSlidingIndicator,
  toast,
} from "@/components/design-system";
import { cn } from "@/lib/utils";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { CriticalAreaDialog } from "@/components/stake/management/critical-area-dialog";
import { CONFIRMED_UNITS_SESSION_KEY, writeSessionFlag } from "@/lib/storage/keys";
import { listManagedUnits } from "@/lib/services/stake-management";
import { db } from "@/lib/storage";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { Member, UnitFamily } from "@/lib/types";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import { getMemberAgeSummary } from "@/lib/utils";
import {
  detectReorganizationFamilyIssues,
  getMissingFamilyMemberIds,
  detectReorganizationAccountIssues,
  saveReorganizationDraft,
  discardReorganizationDraft,
  executeUnitReorganization,
} from "@/lib/services/unit-reorganization";
import { downloadReorganizationExcel } from "@/lib/export/excel/reorganization-checklist";
import { normalizeDateOnly } from "@/lib/services/unit-history";
import { formatLocalDate } from "@/lib/attendance-utils";

interface AvailableMemberItem extends Member {
  unitName: string;
  familyName?: string;
  familyRole?: string;
}

export default function ReorganizarUnidadesPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || "s1";

  // Controle de segurança da área crítica
  const [isGateOpen, setIsGateOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  // Verificação inicial de confirmação de área crítica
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

  // -------------------------------------------------------------
  // DADOS DA ESTACA
  // -------------------------------------------------------------
  const [refreshKey, setRefreshKey] = useState(0);
  const reloadData = useCallback(() => setRefreshKey((prev) => prev + 1), []);

  const managedUnits = useMemo(() => {
    void refreshKey;
    return listManagedUnits(stakeId, { status: "all" });
  }, [stakeId, refreshKey]);

  const activeUnits = useMemo(() => {
    return managedUnits.filter((u) => u.unit.active !== false);
  }, [managedUnits]);

  // -------------------------------------------------------------
  // ESTADOS DA REORGANIZAÇÃO
  // -------------------------------------------------------------
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [destinationUnitId, setDestinationUnitId] = useState<string>("");
  const [sourceUnitIds, setSourceUnitIds] = useState<string[]>([]);
  const [effectiveDate, setEffectiveDate] = useState<string>(() => {
    return formatLocalDate(new Date());
  });
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [explicitFamilyIds, setExplicitFamilyIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<string>("");
  const [lastSavedDraftAt, setLastSavedDraftAt] = useState<string | null>(null);

  // Filtros visuais
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"members" | "families">("members");
  const viewModeTabsRef = useRef<HTMLDivElement>(null);
  const viewModePillRef = useSlidingIndicator(viewMode, viewModeTabsRef);
  const [viewTabsMounted, setViewTabsMounted] = useState(false);
  useEffect(() => {
    setViewTabsMounted(true);
  }, []);

  // Diálogos de confirmação
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showExecuteModal, setShowExecuteModal] = useState(false);
  const [showFamilyDecisionModal, setShowFamilyDecisionModal] = useState(false);
  const [familyDecisions, setFamilyDecisions] = useState<Record<string, { decision: 'SAME_HOUSEHOLD' | 'SEPARATE_HOUSEHOLD'; newLeaderId?: string }>>({});
  const [downloadExcelOnComplete, setDownloadExcelOnComplete] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);

  const dbTick = useDbSubscribe();

  // Carrega rascunho salvo ao iniciar (se existir)
  // Removido dbTick das dependências para evitar sobrescrever o trabalho atual do usuário 
  // sempre que o dbTick for acionado (ex: salvamento em background).
  useEffect(() => {
    const existingDraft = db.getActiveReorganizationDraft(stakeId);
    if (existingDraft) {
      setDraftId(existingDraft.id);
      setDestinationUnitId(existingDraft.destinationUnitId);
      setSourceUnitIds(existingDraft.sourceUnitIds);
      setEffectiveDate(existingDraft.effectiveDate);
      setSelectedMemberIds(existingDraft.selectedMemberIds);
      if (existingDraft.explicitFamilyIds) {
        setExplicitFamilyIds(existingDraft.explicitFamilyIds);
      }
      setNotes(existingDraft.notes || "");
      setLastSavedDraftAt(existingDraft.updatedAt);
      toast.info("Rascunho anterior de reorganização recuperado.");
    }
  }, [stakeId]);

  // -------------------------------------------------------------
  // LISTA DE MEMBROS DISPONÍVEIS DAS UNIDADES DE ORIGEM
  // -------------------------------------------------------------
  const availableMembers = useMemo(() => {
    void refreshKey;
    if (sourceUnitIds.length === 0) return [];
    const list: (Member & { unitName: string; familyName?: string; familyRole?: string })[] = [];

    for (const uid of sourceUnitIds) {
      const u = activeUnits.find((item) => item.unit.id === uid);
      const uName = u?.unit.name || "Unidade";
      const membersInUnit = db.getMembers(uid);
      const familiesInUnit = db.getFamilies(uid);

      for (const m of membersInUnit) {
        // Encontra família se houver
        let famName: string | undefined = undefined;
        let famRole: string | undefined = undefined;
        for (const fam of familiesInUnit) {
          const link = fam.members.find((l) => l.memberId === m.id);
          if (link) {
            famName = fam.name;
            famRole = link.role;
            break;
          }
        }

        list.push({
          ...m,
          unitName: uName,
          familyName: famName,
          familyRole: famRole,
        });
      }
    }

    return list;
  }, [sourceUnitIds, activeUnits, refreshKey]);

  // Famílias das unidades de origem
  const availableFamilies = useMemo(() => {
    void refreshKey;
    if (sourceUnitIds.length === 0) return [];
    const list: { family: UnitFamily; unitName: string }[] = [];
    for (const uid of sourceUnitIds) {
      const u = activeUnits.find((item) => item.unit.id === uid);
      const uName = u?.unit.name || "Unidade";
      const families = db.getFamilies(uid);
      for (const f of families) {
        list.push({ family: f, unitName: uName });
      }
    }
    return list;
  }, [sourceUnitIds, activeUnits, refreshKey]);

  // Filtragem por busca
  const filteredMembers = useMemo<AvailableMemberItem[]>(() => {
    if (!searchQuery.trim()) return availableMembers;
    return availableMembers.filter((m) => matchesNormalizedSearch(m.fullName, searchQuery));
  }, [availableMembers, searchQuery]);

  // -------------------------------------------------------------
  // ANÁLISES EM TEMPO REAL: FAMÍLIAS & CONTAS
  // -------------------------------------------------------------
  const familyIssues = useMemo(() => {
    void refreshKey;
    return detectReorganizationFamilyIssues(selectedMemberIds, sourceUnitIds);
  }, [selectedMemberIds, sourceUnitIds, refreshKey]);

  const accountIssues = useMemo(() => {
    void refreshKey;
    if (!destinationUnitId) return [];
    return detectReorganizationAccountIssues(selectedMemberIds, destinationUnitId);
  }, [selectedMemberIds, destinationUnitId, refreshKey]);

  const blockingAccountIssues = useMemo(() => {
    return accountIssues.filter((i) => i.status === "blocks_execution");
  }, [accountIssues]);

  const preservedStakeAccountIssues = useMemo(() => {
    return accountIssues.filter((i) => i.status === "preserved_stake");
  }, [accountIssues]);

  // -------------------------------------------------------------
  // CONTADORES E SELEÇÃO
  // -------------------------------------------------------------
  const selectedCountsByUnit = useMemo(() => {
    const counts = new Map<string, number>();
    for (const uid of sourceUnitIds) {
      counts.set(uid, 0);
    }
    for (const mid of selectedMemberIds) {
      const m = availableMembers.find((item) => item.id === mid);
      if (m && counts.has(m.unitId)) {
        counts.set(m.unitId, (counts.get(m.unitId) || 0) + 1);
      }
    }
    return counts;
  }, [selectedMemberIds, availableMembers, sourceUnitIds]);

  const explicitFamilySummary = useMemo(() => {
    let explicitFamilyMemberCount = 0;
    const explicitFamiliesList: UnitFamily[] = [];

    for (const famId of explicitFamilyIds) {
      const fam = db.getFamily(famId);
      if (fam && sourceUnitIds.includes(fam.unitId)) {
        const allSelected = (fam.members || []).every((m) => selectedMemberIds.includes(m.memberId));
        if (allSelected) {
          explicitFamiliesList.push(fam);
          explicitFamilyMemberCount += fam.members.length;
        }
      }
    }

    const individualMemberCount = Math.max(0, selectedMemberIds.length - explicitFamilyMemberCount);

    return {
      explicitFamiliesList,
      explicitFamilyMemberCount,
      individualMemberCount,
    };
  }, [explicitFamilyIds, sourceUnitIds, selectedMemberIds]);

  const handleToggleMember = (memberId: string) => {
    setSelectedMemberIds((prev) => {
      const isCurrentlySelected = prev.includes(memberId);
      if (isCurrentlySelected) {
        // Se o integrante estiver sendo desmarcado, cancela a transferência familiar completa se a família estiver marcada
        for (const uid of sourceUnitIds) {
          const fam = db.getFamilyForMember(uid, memberId);
          if (fam && explicitFamilyIds.includes(fam.id)) {
            setExplicitFamilyIds((curr) => curr.filter((id) => id !== fam.id));
            toast.info(`A transferência de família completa da família ${fam.name} foi desfeita porque um integrante foi desmarcado.`);
            break;
          }
        }
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const handleToggleFamily = (family: UnitFamily) => {
    const famMemberIds = family.members.map((m) => m.memberId);
    const allSelected = famMemberIds.every((id) => selectedMemberIds.includes(id));
    const isExplicit = explicitFamilyIds.includes(family.id);

    if (allSelected && isExplicit) {
      // Desmarca todos da família e remove intenção explícita
      setExplicitFamilyIds((prev) => prev.filter((id) => id !== family.id));
      setSelectedMemberIds((prev) => prev.filter((id) => !famMemberIds.includes(id)));
    } else {
      // Marca todos da família com ação explícita de transferência familiar completa
      setExplicitFamilyIds((prev) => Array.from(new Set([...prev, family.id])));
      setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...famMemberIds])));
      toast.success(`Família ${family.name} selecionada para transferência familiar completa.`);
    }
  };

  const handleIncludeMissingFamilyMembers = (familyId?: string) => {
    const missing = getMissingFamilyMemberIds(familyIssues, familyId);
    if (missing.length === 0) return;
    if (familyId) {
      setExplicitFamilyIds((prev) => Array.from(new Set([...prev, familyId])));
    } else {
      const allIssueFamilyIds = familyIssues.map((issue) => issue.familyId);
      setExplicitFamilyIds((prev) => Array.from(new Set([...prev, ...allIssueFamilyIds])));
    }
    setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...missing])));
    toast.success(`${missing.length} familiar(es) incluído(s) para transferência familiar completa.`);
  };

  const handleToggleSourceUnit = (unitId: string) => {
    setSourceUnitIds((prev) => {
      if (prev.includes(unitId)) {
        // Remove da lista de origens e desmarca membros e famílias daquela unidade
        const remaining = prev.filter((id) => id !== unitId);
        const membersOfUnit = db.getMembers(unitId).map((m) => m.id);
        const familiesOfUnit = db.getFamilies(unitId).map((f) => f.id);
        setSelectedMemberIds((current) => current.filter((id) => !membersOfUnit.includes(id)));
        setExplicitFamilyIds((current) => current.filter((id) => !familiesOfUnit.includes(id)));
        return remaining;
      }
      return [...prev, unitId];
    });
  };

  // -------------------------------------------------------------
  // OPERAÇÕES DE RASCUNHO E EXECUÇÃO
  // -------------------------------------------------------------
  const handleSaveDraft = () => {
    if (!destinationUnitId) {
      toast.error("Selecione a unidade de destino antes de salvar rascunho.");
      return;
    }
    try {
      const draft = saveReorganizationDraft({
        id: draftId,
        stakeId,
        destinationUnitId,
        sourceUnitIds,
        effectiveDate,
        selectedMemberIds,
        explicitFamilyIds,
        notes,
      });
      setDraftId(draft.id);
      setLastSavedDraftAt(draft.updatedAt);
      toast.success("Rascunho de reorganização salvo com sucesso!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar rascunho.");
    }
  };

  const handleConfirmDiscard = () => {
    if (draftId) {
      discardReorganizationDraft(draftId);
    }
    setDraftId(undefined);
    setDestinationUnitId("");
    setSourceUnitIds([]);
    setSelectedMemberIds([]);
    setExplicitFamilyIds([]);
    setNotes("");
    setLastSavedDraftAt(null);
    setShowDiscardConfirm(false);
    toast.success("Rascunho descartado.");
    reloadData();
  };

  const handleExecuteReorganization = async () => {
    if (blockingAccountIssues.length > 0) {
      toast.error("Existem contas de unidade bloqueando a reorganização. Ajuste-as antes.");
      return;
    }

    setIsExecuting(true);
    try {
      const result = executeUnitReorganization({
        draftId,
        stakeId,
        destinationUnitId,
        sourceUnitIds,
        effectiveDate,
        selectedMemberIds,
        explicitFamilyIds,
        partialFamilyDecisions: Object.entries(familyDecisions).map(([familyId, val]) => ({
          familyId,
          decision: val.decision,
          newLeaderId: val.newLeaderId
        })),
        notes,
      });

      if (downloadExcelOnComplete) {
        try {
          await downloadReorganizationExcel(result.reorganization);
        } catch {
          console.error("Erro ao gerar planilha automática.");
        }
      }

      toast.success(
        `Reorganização concluída! ${result.transferredCount} membros transferidos com sucesso.`
      );
      setShowExecuteModal(false);
      router.push("/estaca/gestao/unidades/reorganizacoes");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao executar reorganização.");
      setIsExecuting(false);
    }
  };

  return (
    <GestaoModuleGuard
      cardId="unidades_estaca"
      requiredLevel="edit"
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
              id="title-reorganizar-unidades"
            >
              Reorganizar Unidades em Lote
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Transfira congregações ou famílias de múltiplas origens para uma unidade de destino com total integridade histórica.
            </p>
          </div>
          {lastSavedDraftAt && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0 self-start sm:self-auto">
              <MaterialSymbol name="draft" size={16} />
              <span>Rascunho salvo</span>
            </div>
          )}
        </div>
      </div>

      {/* ETAPA 1: CONFIGURAÇÃO DE DESTINO, ORIGEM E DATA */}
      <Card className="p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-6">
        <div className="flex items-center gap-3 border-b border-outline-variant/20 pb-4">
          <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="tune" size={22} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              1. Definição de Destino e Unidades de Origem
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Escolha a unidade recebedora e as unidades que cederão congregações ou famílias.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Unidade de Destino */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-on-surface">
              Unidade de Destino (Recebedora) *
            </label>
            <Select
              value={destinationUnitId}
              onChange={(e) => {
                const nextDest = e.target.value;
                setDestinationUnitId(nextDest);
                // Remove de origens se estivesse marcada
                if (sourceUnitIds.includes(nextDest)) {
                  handleToggleSourceUnit(nextDest);
                }
              }}
              id="select-unidade-destino"
              className="w-full"
            >
              <option value="">Selecione a unidade de destino...</option>
              {activeUnits.map((u) => (
                <option key={u.unit.id} value={u.unit.id}>
                  {u.unit.name} ({u.unitType ? (u.unitType === "ala" ? "Ala" : "Ramo") : "Unidade"})
                </option>
              ))}
            </Select>
            <p className="text-xs text-on-surface-variant">
              Unidade que receberá os novos membros e famílias.
            </p>
          </div>

          {/* Data Efetiva */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-on-surface">
              Data Efetiva da Mudança *
            </label>
            <Input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              id="input-data-efetiva"
              className="w-full"
            />
            <p className="text-xs text-on-surface-variant">
              Frequências passadas anteriores a esta data continuam registradas na unidade de origem.
            </p>
          </div>
        </div>

        {/* Unidades de Origem (Múltipla Seleção) */}
        <div className="space-y-2 pt-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-on-surface">
            Unidades de Origem (Selecione uma ou mais) *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {activeUnits
              .filter((u) => u.unit.id !== destinationUnitId)
              .map((u) => {
                const isChecked = sourceUnitIds.includes(u.unit.id);
                return (
                  <button
                    key={u.unit.id}
                    type="button"
                    onClick={() => handleToggleSourceUnit(u.unit.id)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                      isChecked
                        ? "bg-primary/10 border-primary text-on-surface ring-1 ring-primary"
                        : "bg-surface border-outline-variant/30 text-on-surface hover:bg-surface-container-low"
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                        isChecked
                          ? "bg-primary border-primary text-white"
                          : "border-outline-variant bg-surface"
                      }`}
                    >
                      {isChecked && <MaterialSymbol name="check" size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{u.unit.name}</div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {db.getMembers(u.unit.id).length} membros cadastrados
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>
          {sourceUnitIds.length === 0 && (
            <p className="text-xs text-amber-600 font-medium pt-1">
              Selecione pelo menos uma unidade de origem para carregar os membros.
            </p>
          )}
        </div>
      </Card>

      {/* ETAPA 2: SELEÇÃO DE MEMBROS E FAMÍLIAS */}
      {sourceUnitIds.length > 0 && (
        <Card className="p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-outline-variant/20 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="person_search" size={22} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  2. Seleção de Membros e Famílias
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  {availableMembers.length} pessoas disponíveis nas unidades de origem selecionadas.
                </p>
              </div>
            </div>

            {/* Alternância de Modo de Visualização com pílula deslizante */}
            <div
              ref={viewModeTabsRef}
              role="tablist"
              aria-label="Modo de exibição dos membros"
              className="relative inline-flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/30 self-start sm:self-auto"
            >
              <span
                ref={viewModePillRef}
                aria-hidden="true"
                className={cn(
                  "t-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-surface shadow-sm",
                  !viewTabsMounted && "opacity-0"
                )}
              />
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "members"}
                data-tab-active={viewMode === "members" ? "true" : "false"}
                onClick={() => setViewMode("members")}
                className={cn(
                  "relative z-10 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
                  viewMode === "members"
                    ? cn("text-primary", !viewTabsMounted && "bg-surface shadow-sm")
                    : "text-on-surface-variant hover:text-on-surface"
                )}
                id="btn-view-membros"
              >
                Por Membro
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "families"}
                data-tab-active={viewMode === "families" ? "true" : "false"}
                onClick={() => setViewMode("families")}
                className={cn(
                  "relative z-10 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
                  viewMode === "families"
                    ? cn("text-primary", !viewTabsMounted && "bg-surface shadow-sm")
                    : "text-on-surface-variant hover:text-on-surface"
                )}
                id="btn-view-familias"
              >
                Agrupado por Família
              </button>
            </div>
          </div>

          {/* Painel de Contadores e Resumo */}
          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-on-surface">
                  Total Selecionado:
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary text-white">
                  {selectedMemberIds.length} de {availableMembers.length}
                </span>
              </div>

              {/* Botões de Ação Rápida */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMemberIds(availableMembers.map((m) => m.id))}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Selecionar todos ({availableMembers.length})
                </button>
                <span className="text-outline-variant">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMemberIds([]);
                    setExplicitFamilyIds([]);
                  }}
                  className="text-xs font-semibold text-on-surface-variant hover:underline"
                >
                  Limpar seleção
                </button>
              </div>
            </div>

            {/* Detalhamento por unidade de origem */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-outline-variant/20">
              <span className="text-xs text-on-surface-variant font-medium">Por origem:</span>
              {sourceUnitIds.map((uid) => {
                const u = activeUnits.find((item) => item.unit.id === uid);
                const count = selectedCountsByUnit.get(uid) || 0;
                return (
                  <span
                    key={uid}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-surface border border-outline-variant/30 font-medium text-on-surface"
                  >
                    <span>{u?.unit.name}:</span>
                    <strong className="text-primary font-bold">{count}</strong>
                  </span>
                );
              })}
            </div>
          </div>

          {/* ALERTA DE FAMÍLIAS PARCIALMENTE SELECIONADAS */}
          {familyIssues.length > 0 && (
            <div className="p-4 rounded-xl bg-warning-container border border-warning-border text-on-warning-container space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <MaterialSymbol name="warning" size={20} className="text-on-warning-container shrink-0" />
                  <span>
                    Atenção: {familyIssues.length} família(s) estão com seleção parcial
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleIncludeMissingFamilyMembers()}
                  className="px-3 py-1.5 min-h-[44px] rounded-lg text-xs font-bold bg-warning text-on-warning hover:opacity-90 transition-opacity shrink-0 shadow-sm cursor-pointer"
                  id="btn-incluir-todas-familias"
                >
                  Incluir todos os familiares ausentes (+{getMissingFamilyMemberIds(familyIssues).length})
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {familyIssues.map((issue) => (
                  <div
                    key={issue.familyId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-surface border border-warning-border text-xs"
                  >
                    <div>
                      <span className="font-bold text-on-surface">
                        Família {issue.familyName} ({issue.unitName}):
                      </span>{" "}
                      <span className="text-on-surface-variant">
                        {issue.selectedMemberIds.length} de {issue.totalMembersCount} selecionados.
                      </span>{" "}
                      <span className="text-on-warning-container font-medium">
                        Faltam: {issue.missingMembers.map((m) => m.fullName).join(", ")}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleIncludeMissingFamilyMembers(issue.familyId)}
                      className="text-xs font-bold text-on-warning-container hover:underline shrink-0 text-left sm:text-right min-h-[44px] cursor-pointer"
                    >
                      + Incluir restante da família
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Barra de Pesquisa */}
          <div className="relative">
            <MaterialSymbol
              name="search"
              size={20}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
            <Input
              type="text"
              placeholder="Buscar por nome do membro..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 w-full"
              id="input-busca-membros-reorganizacao"
            />
          </div>

          {/* MODO 1: VISUALIZAÇÃO POR MEMBRO */}
          {viewMode === "members" && (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {filteredMembers.length === 0 ? (
                <div className="py-12 text-center text-sm text-on-surface-variant">
                  Nenhum membro encontrado com os filtros atuais.
                </div>
              ) : (
                filteredMembers.map((m) => {
                  const isChecked = selectedMemberIds.includes(m.id);
                  const ageSummary = getMemberAgeSummary(m);
                  return (
                    <div
                      key={m.id}
                      onClick={() => handleToggleMember(m.id)}
                      className={`flex items-center gap-3.5 p-3 rounded-xl border transition-all cursor-pointer ${
                        isChecked
                          ? "bg-primary/5 border-primary/40 shadow-xs"
                          : "bg-surface border-outline-variant/30 hover:bg-surface-container-low"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}} // tratado no wrapper onClick
                        className="w-4 h-4 rounded text-primary border-outline-variant focus:ring-primary shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-on-surface truncate">
                            {m.fullName}
                          </span>
                          {m.isFriendOfChurch && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-warning-container text-on-warning-container border border-warning-border">
                              Amigo da Igreja
                            </span>
                          )}
                          {m.familyName && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-info-container text-on-info-container border border-info-border">
                              Família {m.familyName} {m.familyRole && `(${m.familyRole})`}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-on-surface-variant mt-0.5">
                          <span>{m.attendanceGroup || "Geral"}</span>
                          <span>•</span>
                          <span>{m.unitName}</span>
                          {ageSummary.hasFullDate && (
                            <>
                              <span>•</span>
                              <span>{ageSummary.primaryDisplay}</span>
                            </>
                          )}
                          {m.gender && (
                            <>
                              <span>•</span>
                              <span>{m.gender === "M" ? "Masc" : "Fem"}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* MODO 2: VISUALIZAÇÃO POR FAMÍLIA */}
          {viewMode === "families" && (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {availableFamilies.length === 0 ? (
                <div className="py-12 text-center text-sm text-on-surface-variant">
                  Nenhuma família cadastrada nas unidades de origem selecionadas.
                </div>
              ) : (
                availableFamilies.map(({ family, unitName }) => {
                  const famMemberIds = family.members.map((m) => m.memberId);
                  const selectedInThisFamily = famMemberIds.filter((id) =>
                    selectedMemberIds.includes(id)
                  );
                  const isAllSelected = selectedInThisFamily.length === famMemberIds.length;
                  const isExplicit = explicitFamilyIds.includes(family.id);
                  const isPartial =
                    selectedInThisFamily.length > 0 && selectedInThisFamily.length < famMemberIds.length;

                  return (
                    <Card
                      key={family.id}
                      className={`p-4 border rounded-xl transition-all ${
                        isAllSelected && isExplicit
                          ? "border-primary/60 bg-primary/5 shadow-xs"
                          : isAllSelected && !isExplicit
                          ? "border-amber-500/40 bg-surface"
                          : isPartial
                          ? "border-amber-500/40 bg-amber-500/5"
                          : "border-outline-variant/30 bg-surface"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isAllSelected && isExplicit}
                            ref={(input) => {
                              if (input) {
                                input.indeterminate = isPartial || (isAllSelected && !isExplicit);
                              }
                            }}
                            onChange={() => handleToggleFamily(family)}
                            className="w-4 h-4 rounded text-primary border-outline-variant focus:ring-primary shrink-0"
                          />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-on-surface">
                                Família {family.name}
                              </h3>
                              <span className="text-xs text-on-surface-variant">
                                ({unitName})
                              </span>
                              {isAllSelected && isExplicit && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                                  Família Completa
                                </span>
                              )}
                              {isAllSelected && !isExplicit && (
                                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-warning-container text-on-warning-container border border-warning-border">
                                  Integrantes Individuais
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              {selectedInThisFamily.length} de {family.members.length} membro(s) selecionados
                              {isAllSelected && isExplicit && " • Migra junta mantendo composição e papéis"}
                              {isAllSelected && !isExplicit && " • Chegarão sem vínculo familiar"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isAllSelected && !isExplicit && (
                            <button
                              type="button"
                              onClick={() => {
                                setExplicitFamilyIds((prev) => Array.from(new Set([...prev, family.id])));
                                toast.success(`Família ${family.name} definida para transferência de família completa.`);
                              }}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              + Transferir como Família Completa
                            </button>
                          )}
                          {isPartial && (
                            <button
                              type="button"
                              onClick={() => handleIncludeMissingFamilyMembers(family.id)}
                              className="text-xs font-bold text-on-warning-container hover:underline min-h-[44px] cursor-pointer"
                            >
                              + Incluir restante da família
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Lista de membros desta família */}
                      <div className="mt-3 pl-7 space-y-1.5 border-t border-outline-variant/20 pt-2.5">
                        {family.members.map((link) => {
                          const m = db.getMember(link.memberId);
                          if (!m) return null;
                          const isMSelected = selectedMemberIds.includes(m.id);
                          return (
                            <div
                              key={link.memberId}
                              onClick={() => handleToggleMember(m.id)}
                              className="flex items-center justify-between p-1.5 rounded-lg hover:bg-surface-container-low cursor-pointer text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={isMSelected}
                                  onChange={() => {}}
                                  className="w-3.5 h-3.5 rounded text-primary border-outline-variant focus:ring-primary"
                                />
                                <span className="font-semibold text-on-surface">
                                  {m.fullName}
                                </span>
                                <span className="text-on-surface-variant capitalize">
                                  ({link.role})
                                </span>
                              </div>
                              <span className="text-[11px] text-on-surface-variant">
                                {m.attendanceGroup || "Geral"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          )}
        </Card>
      )}

      {/* ETAPA 3: AVISOS DE CONTAS DE USUÁRIO */}
      {selectedMemberIds.length > 0 && destinationUnitId && (
        <>
          {blockingAccountIssues.length > 0 && (
            <Card className="p-5 border border-error-border bg-error-container rounded-2xl space-y-3">
              <div className="flex items-start gap-3">
                <MaterialSymbol name="lock" size={24} className="text-on-error-container shrink-0" />
                <div className="space-y-1 flex-1">
                  <h3 className="text-sm font-bold text-on-error-container">
                    Ação Bloqueada: {blockingAccountIssues.length} membro(s) possuem contas com privilégios na unidade de origem
                  </h3>
                  <p className="text-xs text-on-error-container leading-relaxed">
                    Para resguardar a segurança dos dados da unidade anterior, os acessos administrativos de liderança não podem migrar automaticamente para outra unidade. Trate essas contas em Gerenciamento de Contas antes de concluir a reorganização.
                  </p>
                  <div className="pt-2 space-y-1.5">
                    {blockingAccountIssues.map((issue) => (
                      <div
                        key={issue.accountId}
                        className="flex items-center justify-between p-2 rounded-lg bg-surface/90 border border-red-500/20 text-xs"
                      >
                        <div>
                          <strong className="text-on-surface">{issue.memberName}</strong>{" "}
                          <span className="text-on-surface-variant">
                            (@{issue.username}) • {issue.callingTitle} • {issue.unitName}
                          </span>
                        </div>
                        <Link
                          href="/estaca/gestao/contas"
                          target="_blank"
                          className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                        >
                          <span>Gerenciar Conta</span>
                          <MaterialSymbol name="open_in_new" size={14} />
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {preservedStakeAccountIssues.length > 0 && (
            <Card className="p-4 border border-info-border bg-info-container rounded-2xl flex items-start gap-3">
              <MaterialSymbol name="info" size={22} className="text-on-info-container shrink-0" />
              <div className="text-xs text-on-info-container space-y-1">
                <div className="font-bold">
                  {preservedStakeAccountIssues.length} membro(s) possuem acesso administrativo à Estaca
                </div>
                <p className="text-on-info-container">
                  Os privilégios de acesso na Estaca serão preservados integralmente. Apenas a unidade de residência do membro será atualizada no cadastro.
                </p>
              </div>
            </Card>
          )}
        </>
      )}

      {/* OBSERVAÇÕES E NOTAS */}
      {selectedMemberIds.length > 0 && (
        <Card className="p-5 border border-outline-variant/30 rounded-2xl space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-on-surface">
            Notas ou Justificativa da Reorganização (Opcional)
          </label>
          <Input
            type="text"
            placeholder="Ex: Reorganização das fronteiras deliberada na Conferência de Estaca de Outubro/2026."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            id="input-notas-reorganizacao"
          />
        </Card>
      )}

      {/* BARRA FIXA / FINAL DE AÇÕES */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-outline-variant/30">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {draftId && (
            <SecondaryButton
              type="button"
              onClick={() => setShowDiscardConfirm(true)}
              className="text-xs text-red-600 hover:text-red-700 w-full sm:w-auto"
              id="btn-descartar-rascunho"
            >
              <MaterialSymbol name="delete" size={18} />
              <span>Descartar Rascunho</span>
            </SecondaryButton>
          )}
          <SecondaryButton
            type="button"
            onClick={handleSaveDraft}
            className="w-full sm:w-auto text-xs"
            id="btn-salvar-rascunho"
          >
            <MaterialSymbol name="save" size={18} />
            <span>Salvar Rascunho</span>
          </SecondaryButton>
        </div>

        <PrimaryButton
          type="button"
          onClick={() => {
            if (familyIssues.length > 0) {
              setShowFamilyDecisionModal(true);
            } else {
              setShowExecuteModal(true);
            }
          }}
          disabled={
            !destinationUnitId ||
            selectedMemberIds.length === 0 ||
            blockingAccountIssues.length > 0
          }
          className="w-full sm:w-auto"
          id="btn-revisar-concluir"
        >
          <MaterialSymbol name="done_all" size={20} />
          <span>Revisar e Concluir ({selectedMemberIds.length} membros)</span>
        </PrimaryButton>
      </div>

      {/* DIÁLOGO: DESCARTAR RASCUNHO */}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Descartar Rascunho"
        description="Tem certeza que deseja descartar este rascunho de reorganização? Todos os dados preenchidos serão perdidos."
        confirmText="Sim, Descartar"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setShowDiscardConfirm(false)}
      />

      {/* MODAL DE RESOLUÇÃO DE FAMÍLIAS DIVIDIDAS */}
      <AppDialog
        isOpen={showFamilyDecisionModal}
        onClose={() => setShowFamilyDecisionModal(false)}
        title="Resolução de Famílias Divididas"
        className="max-w-2xl"
      >
        <div className="space-y-6">
          <div className="p-4 bg-warning-container text-on-warning-container rounded-xl border border-warning-border">
            <h3 className="font-bold flex items-center gap-2 mb-2">
              <MaterialSymbol name="info" size={20} className="text-on-warning-container" />
              Transferência Parcial de Integrantes Familiares
            </h3>
            <p className="text-sm">
              Algumas famílias possuem integrantes selecionados para transferência e outros que permanecerão na unidade de origem.
              Conforme as regras do Contagem+, os integrantes transferidos serão desvinculados da família na unidade de origem e chegarão à nova unidade sem vínculo familiar (não existe família compartilhada entre unidades). A família de origem permanecerá com os integrantes restantes.
            </p>
          </div>

          <div className="space-y-5 max-h-[50vh] overflow-y-auto pr-2">
            {familyIssues.map((issue) => {
              // Verifica se o líder atual foi selecionado para sair
              const family = db.getFamily(issue.familyId);
              const leaderIsLeaving = Boolean(family?.leaderMemberId && selectedMemberIds.includes(family.leaderMemberId));
              // Candidatos a novo líder: membros que FICAM na família original
              const remainingMembers = family ? family.members.filter(link => !selectedMemberIds.includes(link.memberId)) : [];
              const remainingMembersDetails = remainingMembers.map(link => db.getMember(link.memberId)).filter(Boolean);

              return (
                <Card key={issue.familyId} className="p-4 border border-outline-variant/30 bg-surface-container-low rounded-xl">
                  <div className="mb-3">
                    <h4 className="font-bold text-on-surface">Família {issue.familyName}</h4>
                    <p className="text-xs text-on-surface-variant">
                      Transferindo {issue.selectedMemberIds.length} membro(s). Permanece(m) {issue.missingMembers.length} membro(s) na {issue.unitName}.
                    </p>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg border border-outline-variant/40 bg-surface text-xs text-on-surface-variant space-y-1">
                      <div className="font-semibold text-on-surface">Desvinculação Automática dos Membros Transferidos</div>
                      <div>Os integrantes transferidos serão removidos desta família e chegarão à nova unidade sem vínculo familiar. A família na {issue.unitName} será preservada com todos os integrantes restantes.</div>
                    </div>

                    {leaderIsLeaving && remainingMembersDetails.length > 0 && (
                      <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg animate-in fade-in slide-in-from-top-2">
                        <label className="block text-xs font-bold text-primary mb-2">
                          O Responsável Familiar será transferido. Quem será o novo responsável para quem fica na {issue.unitName}?
                        </label>
                        {remainingMembersDetails.length === 1 ? (
                          <div className="text-sm font-medium text-on-surface bg-surface border border-outline-variant/30 p-2 rounded flex items-center gap-2">
                            <MaterialSymbol name="person" size={16} className="text-on-surface-variant" />
                            {remainingMembersDetails[0]?.fullName} assumirá automaticamente (responsável único).
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <Select
                              className="w-full text-sm"
                              value={familyDecisions[issue.familyId]?.newLeaderId || ""}
                              onChange={(e) => setFamilyDecisions(prev => ({
                                ...prev,
                                [issue.familyId]: { decision: 'SEPARATE_HOUSEHOLD', newLeaderId: e.target.value }
                              }))}
                            >
                              <option value="">(Deixar em aberto / vago para definição posterior)</option>
                              {remainingMembersDetails.map(m => (
                                <option key={m!.id} value={m!.id}>{m!.fullName}</option>
                              ))}
                            </Select>
                            <p className="text-[11px] text-on-surface-variant">
                              Se não selecionado, a posição de responsável familiar ficará em aberto sem atribuição arbitrária.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <SecondaryButton onClick={() => setShowFamilyDecisionModal(false)}>Cancelar</SecondaryButton>
            <PrimaryButton 
              onClick={() => {
                setShowFamilyDecisionModal(false);
                setShowExecuteModal(true);
              }}
            >
              Confirmar e Prosseguir
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      {/* MODAL DE CONFIRMAÇÃO E EXECUÇÃO FINAL */}
      <AppDialog
        isOpen={showExecuteModal}
        onClose={() => !isExecuting && setShowExecuteModal(false)}
        title="Confirmar Reorganização de Unidades"
        className="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Confira o resumo da reorganização antes de aplicar as transferências de forma definitiva na base da Estaca:
          </p>

          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Unidade de Destino:</span>
              <strong className="text-on-surface text-right">
                {activeUnits.find((u) => u.unit.id === destinationUnitId)?.unit.name}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Unidades de Origem:</span>
              <strong className="text-on-surface text-right">
                {sourceUnitIds
                  .map((uid) => activeUnits.find((u) => u.unit.id === uid)?.unit.name)
                  .join(", ")}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Data Efetiva:</span>
              <strong className="text-on-surface">{effectiveDate}</strong>
            </div>
            <div className="flex justify-between border-t border-outline-variant/20 pt-2 font-bold text-sm">
              <span className="text-on-surface">Total de Membros:</span>
              <span className="text-primary">{selectedMemberIds.length} membros</span>
            </div>
            <div className="flex justify-between text-xs text-on-surface-variant pt-1 border-t border-outline-variant/10">
              <span>Transferências Individuais:</span>
              <span className="font-semibold text-on-surface">{explicitFamilySummary.individualMemberCount} membro(s)</span>
            </div>
            <div className="flex justify-between text-xs text-on-surface-variant">
              <span>Famílias Completas (Grupo):</span>
              <span className="font-semibold text-primary">{explicitFamilySummary.explicitFamiliesList.length} família(s) ({explicitFamilySummary.explicitFamilyMemberCount} membros)</span>
            </div>
          </div>

          {/* Opção para download automático da planilha de conferência */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-outline-variant/30 bg-surface cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={downloadExcelOnComplete}
              onChange={(e) => setDownloadExcelOnComplete(e.target.checked)}
              className="w-4 h-4 rounded text-primary border-outline-variant focus:ring-primary"
            />
            <span className="font-semibold text-on-surface">
              Baixar planilha oficial para conferência (.xlsx) ao concluir
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-3">
            <SecondaryButton
              type="button"
              onClick={() => setShowExecuteModal(false)}
              disabled={isExecuting}
            >
              Voltar
            </SecondaryButton>
            <PrimaryButton
              type="button"
              onClick={handleExecuteReorganization}
              disabled={isExecuting}
              id="btn-confirmar-execucao-final"
            >
              {isExecuting ? (
                <span>Executando...</span>
              ) : (
                <>
                  <MaterialSymbol name="check_circle" size={18} />
                  <span>Confirmar e Executar</span>
                </>
              )}
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>
    </div>
    </GestaoModuleGuard>
  );
}
